import { describe, it, expect } from "vitest";
import { showLength } from "../src/project.js";
const key = (t) => ({ t, position: { x: 0, y: 1, z: t }, target: { x: 0, y: 1, z: t + 5 } });
describe("showLength", () => {
  it("is the end of the last clip, whatever the camera does", () => expect(showLength([{ end: 4 }, { end: 12 }], { enabled: true, keys: [key(0), key(60)] })).toBe(12));
  it("is the camera's last key when nothing else plays", () => expect(showLength([], { enabled: true, keys: [key(0), key(115)] })).toBe(115));
  it("is one second with neither, or with the camera track off", () => { expect(showLength([], null)).toBe(1); expect(showLength([], { enabled: false, keys: [key(0), key(9)] })).toBe(1); });
});
