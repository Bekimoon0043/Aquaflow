import { describe, expect, it } from "vitest";
import zlib from "node:zlib";
import { createZip } from "../zipStore.js";
import { convertModelFiles, unzipFiles, MODEL_EXTENSIONS } from "../modelImport.js";

/** A one-file .zip whose entry is deflated (method 8), the way most zip tools write it. */
function deflatedZip(name, data) {
  const n = new TextEncoder().encode(name), raw = zlib.deflateRawSync(data), crc = zlib.crc32 ? zlib.crc32(data) : 0;
  const loc = Buffer.alloc(30); loc.writeUInt32LE(0x04034b50, 0); loc.writeUInt16LE(20, 4); loc.writeUInt16LE(8, 8); loc.writeUInt32LE(crc, 14); loc.writeUInt32LE(raw.length, 18); loc.writeUInt32LE(data.length, 22); loc.writeUInt16LE(n.length, 26);
  const cen = Buffer.alloc(46); cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(8, 10); cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(raw.length, 20); cen.writeUInt32LE(data.length, 24); cen.writeUInt16LE(n.length, 28);
  const body = Buffer.concat([loc, n, raw]), dir = Buffer.concat([cen, n]), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(body.length, 16);
  return new Uint8Array(Buffer.concat([body, dir, end]));
}

describe("model import", () => {
  it("reads stored and deflated .zip files", async () => {
    const obj = new TextEncoder().encode("v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n");
    const stored = await unzipFiles(createZip([{ name: "set/model.obj", data: obj }, { name: "set/model.mtl", data: "newmtl a\n" }]));
    expect(stored.map((f) => f.name)).toEqual(["set/model.obj", "set/model.mtl"]); expect(Array.from(stored[0].bytes)).toEqual(Array.from(obj));
    const deflated = await unzipFiles(deflatedZip("model.obj", Buffer.from(obj)));
    expect(new TextDecoder().decode(deflated[0].bytes)).toBe(new TextDecoder().decode(obj));
  });
  it("says what it can read when no model is among the files", async () => {
    await expect(convertModelFiles([{ name: "stone.png", bytes: new Uint8Array(8) }])).rejects.toThrow(/No 3D model/);
    expect(MODEL_EXTENSIONS).toEqual(expect.arrayContaining(["fbx", "obj", "dae", "3ds", "stl", "ply", "gltf", "glb"]));
  });
  it("refuses a damaged zip in words", async () => { await expect(unzipFiles(new Uint8Array(40))).rejects.toThrow(/damaged/); });
});
