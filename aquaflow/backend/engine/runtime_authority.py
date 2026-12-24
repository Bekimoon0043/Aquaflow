"""
runtime_authority.py — AF-HUB-006B single runtime output authority.

Before this, "stop all hardware output" was SPLIT across several entry points that each
halted a different, incomplete subset of the output actors:

    WS emergency_stop   → safety + show_engine.stop_playback + device_manager.emergency_stop
                          (device_manager has no emergency_stop → AttributeError mid-E-stop;
                           the protocol bus was only zeroed indirectly; hardware_output missed)
    REST /emergency-stop→ hardware_output.blackout_all ONLY (show loop + protocol bus keep running!)
    REST /dmx/blackout  → hardware_output.blackout_all ONLY
    REST /safety/estop  → safety kernel trip ONLY

So which hardware actually stopped depended on which button the operator hit — a real
safety hole. RuntimeAuthority is the ONE coordinator: emergency_stop()/blackout() fan out
to EVERY registered output subsystem in a safe, fault-tolerant order, so a single call
guarantees all outputs reach a safe state and one failing subsystem never prevents the
others from stopping.

Registration-based (no hard imports) so it stays dependency-light and unit-testable; the
app registers the real singletons in app_state / the lifespan.
"""
from __future__ import annotations

import inspect
import logging
import time

logger = logging.getLogger(__name__)


class RuntimeAuthority:
    def __init__(self):
        self._safety = None
        self._show_engine = None
        self._protocol_bus = None
        self._hardware_output = None
        self._device_manager = None
        self._siemens_sites = None
        self._vfd = None
        self._usb_lights = None
        self._pixel_output = None
        self._last_trip: dict | None = None
        self._last_recovery: dict | None = None

    def register(self, *, safety=None, show_engine=None, protocol_bus=None,
                 hardware_output=None, device_manager=None, siemens_sites=None,
                 vfd=None, usb_lights=None, pixel_output=None) -> "RuntimeAuthority":
        """Register output actors. Idempotent; only non-None args overwrite."""
        if safety is not None:
            self._safety = safety
        if show_engine is not None:
            self._show_engine = show_engine
        if protocol_bus is not None:
            self._protocol_bus = protocol_bus
        if hardware_output is not None:
            self._hardware_output = hardware_output
        if device_manager is not None:
            self._device_manager = device_manager
        if siemens_sites is not None:
            self._siemens_sites = siemens_sites
        if vfd is not None:
            self._vfd = vfd
        if usb_lights is not None:
            self._usb_lights = usb_lights
        if pixel_output is not None:
            self._pixel_output = pixel_output
        return self

    async def _invoke(self, results: dict, name: str, target, method: str, *args,
                      **kwargs) -> None:
        """Call one subsystem's safe-state method, tolerating absence/failure so the
        remaining subsystems still get stopped."""
        if target is None:
            results[name] = "unregistered"
            return
        fn = getattr(target, method, None)
        if fn is None:
            results[name] = f"skipped (no {method})"
            return
        try:
            r = fn(*args, **kwargs)
            if inspect.isawaitable(r):
                await r
            results[name] = "ok"
        except Exception as exc:  # never let one subsystem block the rest
            results[name] = f"error: {exc}"
            logger.error("RuntimeAuthority: %s.%s failed: %s", name, method, exc)

    async def emergency_stop(self, source: str = "operator") -> dict:
        """Trip EVERY output subsystem to a safe state, in a safe order."""
        results: dict = {}
        # 1. latch the safety permit off first so nothing can re-emit
        await self._invoke(results, "safety", self._safety, "emergency_stop", source)
        # 2. halt the show playback loop (stops generating output commands)
        await self._invoke(results, "show_engine", self._show_engine, "emergency_stop")
        # 3. zero the protocol-bus drivers (Art-Net / DMX / Modbus)
        await self._invoke(results, "protocol_bus", self._protocol_bus, "emergency_stop")
        # 4. zero the hardware output manager
        await self._invoke(results, "hardware_output", self._hardware_output, "blackout_all")
        if self._usb_lights is not None:
            await self._invoke(results, "usb_lights", self._usb_lights, "emergency_stop")
        if self._pixel_output is not None:
            await self._invoke(results, "pixel_output", self._pixel_output, "emergency_stop")
        # 5. best-effort device-manager safe stop (no-op if it exposes no E-stop —
        #    this is what previously crashed the WS handler with AttributeError)
        await self._invoke(results, "device_manager", self._device_manager, "emergency_stop")
        # 6. VFD speed reference to zero + enable cleared, awaited here as part of the
        #    trip. (Before, this only ran from a fire-and-forget safety-state callback,
        #    so the trip could report complete before the VFD stop was even attempted.)
        if self._vfd is not None:
            await self._invoke(results, "vfd", self._vfd, "stop", user=f"estop:{source}")
        # Preserve existing actors' stop latency if the new PLC is unreachable.
        if self._siemens_sites is not None:
            await self._invoke(results, "siemens_sites", self._siemens_sites, "emergency_stop")
        trip = {"kind": "emergency_stop", "source": source, "at": time.time(), "results": results}
        self._last_trip = trip
        logger.critical("RuntimeAuthority EMERGENCY STOP by %s → %s", source, results)
        return trip

    async def blackout(self, source: str = "operator") -> dict:
        """Zero the physical outputs without latching the safety kernel or stopping the
        show engine — used by the plain DMX/blackout controls."""
        results: dict = {}
        await self._invoke(results, "protocol_bus", self._protocol_bus, "blackout")
        await self._invoke(results, "hardware_output", self._hardware_output, "blackout_all")
        if self._usb_lights is not None:
            await self._invoke(results, "usb_lights", self._usb_lights, "blackout")
        if self._pixel_output is not None:
            await self._invoke(results, "pixel_output", self._pixel_output, "blackout")
        if self._siemens_sites is not None:
            await self._invoke(results, "siemens_sites", self._siemens_sites, "blackout")
        trip = {"kind": "blackout", "source": source, "at": time.time(), "results": results}
        self._last_trip = trip
        return trip

    async def recover(self, source: str = "operator") -> dict:
        """Coordinated recovery — the counterpart to emergency_stop(). Attempt to clear
        faults and return the runtime to a safe idle state, but ONLY when the blocking
        conditions have cleared. A refused recovery reports exactly WHY (never a silent
        no-op) so the operator knows what to fix before re-arming (AF-HUB-007C)."""
        result: dict = {"kind": "recover", "source": source, "at": time.time(),
                        "recovered": False, "state": None, "blocked_by": []}
        safety = self._safety
        if safety is None:
            result["blocked_by"] = ["safety kernel not registered"]
            self._last_recovery = result
            return result
        try:
            blockers = list(safety.recovery_blockers()) if hasattr(safety, "recovery_blockers") else []
        except Exception as exc:
            blockers = [f"blocker check failed: {exc}"]
        if blockers:
            result["blocked_by"] = blockers
        else:
            try:
                ok = bool(safety.reset_faults())
                result["recovered"] = ok
                if not ok:
                    result["blocked_by"] = ["fault reset refused by safety kernel"]
            except Exception as exc:
                result["blocked_by"] = [f"reset failed: {exc}"]
        try:
            state = safety.get_status().get("state")
            result["state"] = getattr(state, "value", str(state))  # plain 'SAFE_IDLE', not the enum repr
        except Exception:  # pragma: no cover - defensive
            pass
        self._last_recovery = result
        logger.warning("RuntimeAuthority RECOVER by %s → recovered=%s blocked_by=%s",
                       source, result["recovered"], result["blocked_by"])
        return result

    def get_status(self) -> dict:
        return {
            "registered": {
                "safety": self._safety is not None,
                "show_engine": self._show_engine is not None,
                "protocol_bus": self._protocol_bus is not None,
                "hardware_output": self._hardware_output is not None,
                "device_manager": self._device_manager is not None,
                "siemens_sites": self._siemens_sites is not None,
                "vfd": self._vfd is not None,
            },
            "last_trip": self._last_trip,
            "last_recovery": self._last_recovery,
        }


# The one shared authority. Actors are registered in app_state (core singletons) and the
# application lifespan (safety kernel + hardware output).
runtime_authority = RuntimeAuthority()
