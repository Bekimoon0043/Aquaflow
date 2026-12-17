# Firmware requirements from the hardware release review (LC-C24, LC-C60)

| | |
|---|---|
| Document ID | LCP-FW-REQ-01 |
| Version | P2 |
| Date | 2026-12-17 |
| Responsible role | Firmware engineer (AI-assisted draft, not reviewed) |
| Status | PROPOSED. No firmware exists and nothing is TESTED |
| Requirements | HW-121 to HW-140 |
| Related | LCP-DP-002, LCP-DP-003, DECISIONS_PENDING.md (DP-10), 05_Engineering_Calcs/ |
| Revision history | P2: first issue |

These are the requirements that the P2 hardware depends on. The complete firmware specification is later work.

## Network access

| ID | Requirement | Check |
|---|---|---|
| FW-01 | A new unit, and a unit after a factory reset, has Modbus TCP writing **off**. Reading works. | Write FC05, FC06, FC15 and FC16 to a new unit: exception reply, no output changes |
| FW-02 | Only LC-Link (paired, TLS) can switch Modbus writing on. Modbus itself and the web page cannot. | Try both paths |
| FW-03 | Writing needs an allow-list of at least one IP address. An empty list means no writing. | Write from an address that is not on the list: refused and logged |
| FW-04 | Every change of this setting goes to the event log with time, user and address. | Read the log |
| FW-05 | Outputs follow a Modbus write only when the unit is in RUN and armed. | Test in STOP and disarmed |
| FW-06 | If the Modbus master is silent longer than a set time (default 1 s, PROPOSED), outputs under its control go to their safe state. | Pull the network cable |
| FW-07 | Modbus TCP has no encryption and no login. The manual and LC Studio say so when writing is switched on. | Review |

An IP address can be faked. The allow-list limits mistakes and casual access; it does not replace a separate control network.

## Outputs and start-up

| ID | Requirement | Check |
|---|---|---|
| FW-10 | RUN_OK goes high only after the self-test, a valid program and correct board ID. | Start with a wrong board ID |
| FW-11 | All output registers are set to off before RUN_OK goes high. | Scope on all outputs |
| FW-12 | The watchdog is served from the scan task only, never from an interrupt. | Block the scan task: outputs off |
| FW-13 | LC-C24T: the sum of the loads on 2L+ is limited to 6 A. The load of Q1.0 and Q1.1 comes from the configuration, because the hardware cannot measure it (DP-12). | Configuration check; load test T-04 |

## Power fail

| ID | Requirement | Check |
|---|---|---|
| FW-20 | PFAIL_N starts the close-out: FRAM image first, then the log. Budget 12.7 ms, target below 20 ms. | Measure on EVT (T-09) |
| FW-21 | The retentive image has two copies, a counter and a CRC, so a broken write leaves the old copy valid. | Cut power at random times |

## Inputs and LEDs

| ID | Requirement | Check |
|---|---|---|
| FW-30 | Analog current mode: above 23 mA for 10 ms switch the burden off, report the fault, try again every second. | Apply 24 V in current mode |
| FW-31 | Counter modes are offered per input pair: one A/B encoder or two single counters. Four A/B encoders cannot be selected. | Configuration test |
| FW-32 | The two LED groups are dimmed in antiphase at 50 % duty or less. | Measure the 5 V rail |
