import { describe, expect, it, vi } from "vitest";
import { isBackendUrl, makeAuthFetch } from "../apiAuth";
import { withTokenQuery } from "../../config";

const ORIGIN = "http://127.0.0.1:8000";

describe("apiAuth", () => {
  it("recognises backend URLs only", () => {
    expect(isBackendUrl(`${ORIGIN}/api/health`, ORIGIN)).toBe(true);
    expect(isBackendUrl("/api/shows", ORIGIN)).toBe(true);
    expect(isBackendUrl("http://127.0.0.1:80000/api", ORIGIN)).toBe(false);
    expect(isBackendUrl("https://cdn.example.com/x.js", ORIGIN)).toBe(false);
    expect(isBackendUrl("", ORIGIN)).toBe(false);
  });

  it("adds the token header to backend requests and nothing else", async () => {
    const base = vi.fn(async () => ({ ok: true }));
    const f = makeAuthFetch(base, "s3cret", ORIGIN);
    await f(`${ORIGIN}/api/plc/`, { method: "POST", headers: { Accept: "application/json" } });
    const sent = base.mock.calls[0][1].headers;
    expect(sent.get("X-AquaFlow-Token")).toBe("s3cret");
    expect(sent.get("Accept")).toBe("application/json");

    await f("https://elsewhere.example.com/data.json");
    expect(base.mock.calls[1][1]?.headers).toBeUndefined();
  });

  it("is a pass-through when no token is configured", () => {
    const base = vi.fn();
    expect(makeAuthFetch(base, "", ORIGIN)).toBe(base);
  });

  it("puts the token on the WebSocket URL", () => {
    expect(withTokenQuery("ws://127.0.0.1:8000/ws", "a b")).toBe("ws://127.0.0.1:8000/ws?token=a%20b");
    expect(withTokenQuery("ws://h/ws?x=1", "t")).toBe("ws://h/ws?x=1&token=t");
    expect(withTokenQuery("ws://h/ws", "")).toBe("ws://h/ws");
  });
});
