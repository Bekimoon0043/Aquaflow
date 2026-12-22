import { describe, expect, it } from "vitest";
import zlib from "node:zlib";
import { createZip } from "../zipStore.js";
import { convertModelFiles, unzipFiles, MODEL_EXTENSIONS } from "../modelImport.js";
import { IMPORT_ACCEPT, unsupportedAdvice, noModelMessage, importMessage } from "../modelImportText.js";
import {
  sniffPicture, makeFileIndex, findFile, parseMtlMap, parseMtlPbr, cleanMtl, phongToPbr, textureRole, nameKey, groupTextureSets, textureSetFor,
  heightToNormal, looksLikeNormalMap, flipGreen, packOrm, alphaStats, mergeAlpha, toneMapFloat, decodeDds, parseGlb, buildGlb, replaceGlbImages, specGlossToMetalRough,
  srgbToLinear, linearToSrgb, asWritten, glowFromFile, blenderDae,
} from "../modelImportMaps.js";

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
  it("reads a file picked in the browser, which has a bytes() method of its own", async () => {
    const zip = new Uint8Array(createZip([{ name: "set/stone.png", data: new Uint8Array(8) }])); let read = 0;
    const picked = { name: "set.zip", size: zip.length, bytes: async () => zip, arrayBuffer: async () => { read++; return zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength); } };
    await expect(convertModelFiles([picked])).rejects.toThrow(/No 3D model/); expect(read).toBe(1);
  });
});

const grey = (w, h, f) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = f(x, y), o = (y * w + x) * 4; d[o] = d[o + 1] = d[o + 2] = v; d[o + 3] = 255; } return d; };

describe("model import: words", () => {
  it("names the program and the export to use for files only that program opens", async () => {
    expect(unsupportedAdvice("C:\\work\\Villa.skp")).toMatch(/^Villa\.skp is a SketchUp file\. AquaFlow cannot open it directly\. In SketchUp use File, Export.*(\.glb|\.dae)/);
    expect(unsupportedAdvice("tower.max")).toMatch(/3ds Max.*FBX.*Embed Media/);
    expect(unsupportedAdvice("scene.blend")).toMatch(/Blender.*glTF Binary \(\.glb\)/);
    expect(unsupportedAdvice("hall.rvt")).toMatch(/Revit.*FBX/);
    expect(unsupportedAdvice("logo.c4d")).toMatch(/Cinema 4D.*FBX/);
    expect(unsupportedAdvice("plan.dwg")).toMatch(/AutoCAD.*FBXEXPORT/);
    expect(unsupportedAdvice("part.STEP")).toMatch(/STEP file.*OBJ, STL or glTF/);
    expect(unsupportedAdvice("building.ifc")).toMatch(/IFC/);
    expect(unsupportedAdvice("wall.png")).toBeNull(); expect(unsupportedAdvice("statue.fbx")).toBeNull();
    await expect(convertModelFiles([{ name: "Villa.skp", bytes: new Uint8Array(8) }, { name: "wall.png", bytes: new Uint8Array(8) }])).rejects.toThrow(/SketchUp file.*Export/);
    expect(noModelMessage(["a.png", "b.txt"])).toMatch(/No 3D model among the files/);
  });
  it("offers every model, picture and side file type in the file dialog", () => {
    for (const e of [".glb", ".gltf", ".fbx", ".obj", ".dae", ".3ds", ".3dm", ".kmz", ".wrl", ".lwo", ".amf", ".zip", ".mtl", ".bin", ".tga", ".tif", ".tiff", ".dds", ".exr", ".hdr", ".ktx2", ".webp"]) expect(IMPORT_ACCEPT.split(",")).toContain(e);
    for (const e of ["3dm", "kmz", "wrl", "lwo", "amf"]) expect(MODEL_EXTENSIONS).toContain(e);
  });
  it("says in plain words what arrived", () => {
    const text = importMessage({ name: "Villa", report: { format: "fbx", converted: true, materials: 12, textures: 9, unit: "cm", unitFrom: "file", size: { x: 24.5, y: 9.6, z: 18.25 }, missingTextures: ["wall_d.tga", "roof.jpg", "glass.png", "door.png", "lamp.png"], notes: ["2 lights in the file were left out. Light the model with the Light tool."] } });
    expect(text).toBe("Villa is ready. Read from .fbx, 12 materials, 9 pictures inside. Size 24.5 × 18.3 m, 9.6 m high, read as centimetres. 5 pictures were not found: wall_d.tga, roof.jpg, glass.png and 2 more. Use Import a folder and pick the folder that holds the model and its pictures. 2 lights in the file were left out. Light the model with the Light tool. Drag it into the 3D view.");
    expect(text).not.toMatch(/ - |—|–/);
    expect(importMessage({ name: "Rock", report: { format: "stl", converted: true, materials: 1, textures: 0, unit: "mm", unitFrom: "size", size: { x: 2, y: 3.4, z: 2 }, missingTextures: [] } }))
      .toBe("Rock is ready. Read from .stl, 1 material, no pictures. Size 2 × 2 m, 3.4 m high, read as millimetres judging by its size. Drag it into the 3D view.");
    expect(importMessage({ name: "Chair", report: { format: "glb", converted: false, materials: 2, textures: 1, missingTextures: [] } })).toBe("Chair is ready. Read from .glb, 2 materials, 1 picture inside. Drag it into the 3D view.");
    expect(importMessage({ name: "One", report: { format: "obj", converted: true, materials: 1, textures: 0, missingTextures: ["a.png"] } })).toMatch(/1 picture was not found: a\.png\./);
  });
});

describe("model import: finding pictures", () => {
  const files = ["Villa/villa.fbx", "Villa/textures/Wall.png", "Villa/textures/roof tiles.JPG", "Villa/maps/wall.png", "Villa/villa.bin", "Villa/textures/door.tga", "Villa/textures/door.png"].map((name) => ({ name }));
  const index = makeFileIndex(files), find = (asked) => findFile(index, asked)?.name ?? null;
  it("finds a picture whatever folder, letter case, PC or file type the model expected", () => {
    expect(find("textures/Wall.png")).toBe("Villa/textures/Wall.png");                      // same name, the folder agrees
    expect(find("maps\\wall.png")).toBe("Villa/maps/wall.png");                             // the folder decides between two files of one name
    expect(find("C:\\Users\\artist\\Desktop\\job\\ROOF TILES.jpg")).toBe("Villa/textures/roof tiles.JPG");   // the path of another PC
    expect(find("textures/roof%20tiles.jpg")).toBe("Villa/textures/roof tiles.JPG");        // written as a web address
    expect(find("roof tiles.tif")).toBe("Villa/textures/roof tiles.JPG");                   // another picture type than the user has
    expect(find("door.dds")).toBe("Villa/textures/door.png");                               // several candidates: PNG first
    expect(find("door.tga")).toBe("Villa/textures/door.tga");                               // the named type when it is there
    expect(find("villa.bin")).toBe("Villa/villa.bin");
    expect(find("gone.png")).toBeNull(); expect(find("villa.mtl")).toBeNull(); expect(find("wall.bin")).toBeNull();   // only pictures may differ in type
  });
  it("tells a picture's real type from its first bytes", () => {
    const b = (head, name) => sniffPicture(new Uint8Array([...head, ...new Array(16).fill(0)]), name);
    expect(b([0x89, 0x50, 0x4e, 0x47], "x.jpg")).toBe("png"); expect(b([0xff, 0xd8, 0xff, 0xe0], "x.png")).toBe("jpeg");
    expect(b([0x44, 0x44, 0x53, 0x20])).toBe("dds"); expect(b([0x49, 0x49, 42, 0])).toBe("tiff"); expect(b([0x4d, 0x4d, 0, 42])).toBe("tiff");
    expect(b([0x76, 0x2f, 0x31, 0x01])).toBe("exr"); expect(b([..."#?RADIANCE"].map((c) => c.charCodeAt(0)))).toBe("hdr"); expect(b([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30])).toBe("ktx2");
    expect(b([0x42, 0x4d], "x.bmp")).toBe("bmp"); expect(b([0, 0, 2, 0], "wall.TGA")).toBe("tga"); expect(b([0, 0, 2, 0], "wall.xyz")).toBeNull();
  });
});

describe("model import: .mtl", () => {
  it("reads a map line with options and a file name that holds spaces", () => {
    expect(parseMtlMap("-clamp on -s 2 3 1 -o 0.25 0.5 0 photo with space.jpg")).toEqual({ file: "photo with space.jpg", scale: [2, 3], offset: [0.25, 0.5], clamp: true });
    expect(parseMtlMap("-bm 0.7 -imfchan l bump map.png")).toMatchObject({ file: "bump map.png", bump: 0.7, channel: "l" });
    expect(parseMtlMap("-s 4 4 wall.png")).toMatchObject({ file: "wall.png", scale: [4, 4] });
    expect(parseMtlMap("C:\\maps\\wall-01.png").file).toBe("C:\\maps\\wall-01.png");
    expect(parseMtlMap("-mm 0 1 -blendu on 2048.png").file).toBe("2048.png");
  });
  it("reads the PBR lines three's reader skips", () => {
    const { materials, blender } = parseMtlPbr("# Blender 4.2.1 LTS MTL File: 'None'\nnewmtl Steel Plate\nKd 0.8 0.8 0.85\nNs 250\nPr 0.15\nPm 1.0\nKe 0.2 0.1 0\nNi 1.45\nd 0.5\nillum 3\nKa 1 1 1\nTf 1 1 1\nmap_Pr -s 2 2 rough.png\nmap_Pm metal.png\nmap_Ke glow.png\nnorm -bm 0.5 nrm.png\nbump height.png\nmap_d mask.png\nmap_refl m.png\nnewmtl Other\nPr 0.9\n");
    expect(blender).toBe(true); expect(Object.keys(materials)).toEqual(["Steel Plate", "Other"]);
    const m = materials["Steel Plate"];
    expect(m).toMatchObject({ pr: 0.15, pm: 1, ni: 1.45, d: 0.5, ns: 250, illum: 3, ke: [0.2, 0.1, 0], ka: [1, 1, 1], tf: [1, 1, 1] });
    expect(m.map_pr).toMatchObject({ file: "rough.png", scale: [2, 2] }); expect(m.map_pm.file).toBe("metal.png"); expect(m.map_ke.file).toBe("glow.png");
    expect(m.norm).toMatchObject({ file: "nrm.png", bump: 0.5 }); expect(m.map_bump.file).toBe("height.png"); expect(m.map_d.file).toBe("mask.png"); expect(m.refl.file).toBe("m.png");
    expect(materials.Other.pr).toBe(0.9); expect(parseMtlPbr("# Exported by SomeCAD\nnewmtl a\n").blender).toBe(false);
  });
  it("hands three's reader map lines it understands", () => {
    const out = cleanMtl("newmtl a\nKd 1 1 1\nmap_Kd -clamp on -s 2 3 1 -o 0.25 0.5 0 photo with space.jpg\nmap_Bump -bm 1.5 -imfchan l dome.png\nmap_Ks plain.png");
    expect(out.split("\n")).toEqual(["newmtl a", "Kd 1 1 1", "map_Kd -s 2 3 1 -o 0.25 0.5 0 photo with space.jpg", "map_Bump -bm 1.5 dome.png", "map_Ks plain.png"]);
  });
});

describe("model import: old shading to roughness and metal", () => {
  it("undoes Blender's own rule exactly", () => {
    expect(phongToPbr({ shininess: 250, specular: [0.21, 0.21, 0.21], writer: "blender-obj", range: 1000 })).toEqual({ roughness: 0.5, metalness: 0 });   // Ns 250 is a plain roughness 0.5
    expect(phongToPbr({ shininess: 25, specular: [0.21, 0.21, 0.21], reflectivity: 0, writer: "blender-fbx" })).toEqual({ roughness: 0.5, metalness: 0 });
    const chrome = phongToPbr({ shininess: 72.25, reflectivity: 1, writer: "blender-fbx" }); expect(chrome.roughness).toBeCloseTo(0.15, 5); expect(chrome.metalness).toBe(1);
  });
  it("keeps ordinary materials of other programs at 0.5 or rougher and never guesses metal", () => {
    const ordinary = [
      { shininess: 250, specular: [0.21, 0.21, 0.21], range: 1000 },      // an .mtl with Ns 250, Ks 0.5
      { shininess: 250, specular: [1, 1, 1], range: 1000 },               // bright highlight, modest exponent
      { shininess: 900, specular: [0.21, 0.21, 0.21], range: 1000 },      // high exponent, ordinary highlight
      { shininess: 96.08, specular: [0.21, 0.21, 0.21], range: 1000 },
      { shininess: 30, specular: [0.0056, 0.0056, 0.0056] },              // three's stand-in values when the file says nothing
      { shininess: 20, specular: [0.21, 0.21, 0.21] },                    // Maya's default Phong
      { shininess: 100, specular: [0.05, 0.05, 0.05], reflectivity: 1 },  // FBX default reflection factor is not metal
      { shininess: 2, specular: [0.8, 0.8, 0.8] },
    ];
    for (const m of ordinary) { const r = phongToPbr(m); expect(r.roughness, JSON.stringify(m)).toBeGreaterThanOrEqual(0.5); expect(r.metalness).toBe(0); }
    expect(phongToPbr({ shininess: 800, specular: [0, 0, 0], range: 1000 }).roughness).toBe(1);          // no highlight colour: matt
    expect(phongToPbr({ lambert: true }).roughness).toBeGreaterThanOrEqual(0.8); expect(phongToPbr({}).roughness).toBeGreaterThanOrEqual(0.8);
  });
  it("lets only a clearly polished surface go below 0.5", () => {
    const polished = phongToPbr({ shininess: 900, specular: [0.79, 0.79, 0.79], range: 1000 });
    expect(polished.roughness).toBeLessThan(0.3); expect(polished.roughness).toBeGreaterThanOrEqual(0.12); expect(polished.metalness).toBe(0);
    expect(phongToPbr({ shininess: 80, specular: [0.9, 0.9, 0.9] }).roughness).toBeLessThan(0.5);
  });
  it("brings old specular and glossiness glTF materials to roughness and metal", () => {
    const N = "KHR_materials_pbrSpecularGlossiness", json = { extensionsUsed: [N, "KHR_texture_transform"], extensionsRequired: [N], materials: [
      { name: "paint", extensions: { [N]: { diffuseFactor: [0.7, 0.2, 0.2, 1], specularFactor: [0.2, 0.2, 0.2], glossinessFactor: 0.3, diffuseTexture: { index: 4 } } } },
      { name: "gold", extensions: { [N]: { diffuseFactor: [0.02, 0.02, 0.02, 1], specularFactor: [0.9, 0.7, 0.3], glossinessFactor: 0.85 } } },
      { name: "mapped", extensions: { [N]: { diffuseTexture: { index: 1 }, specularGlossinessTexture: { index: 2 }, glossinessFactor: 0.8 }, KHR_materials_emissive_strength: { emissiveStrength: 2 } } },
      { name: "silent", extensions: { [N]: {} } }, { name: "modern", pbrMetallicRoughness: { roughnessFactor: 0.4 } }] };
    expect(specGlossToMetalRough(json)).toBe(4);
    expect(json.materials[0].pbrMetallicRoughness).toEqual({ baseColorFactor: [0.7, 0.2, 0.2, 1], metallicFactor: 0, roughnessFactor: 0.7, baseColorTexture: { index: 4 } });
    expect(json.materials[1].pbrMetallicRoughness).toMatchObject({ baseColorFactor: [0.9, 0.7, 0.3, 1], metallicFactor: 1 }); expect(json.materials[1].pbrMetallicRoughness.roughnessFactor).toBeCloseTo(0.15, 5);
    expect(json.materials[2].pbrMetallicRoughness).toMatchObject({ metallicFactor: 0, roughnessFactor: 1, baseColorTexture: { index: 1 } }); expect(json.materials[2].extras.aquaflowGloss).toEqual({ texture: 2, factor: 0.8 });
    expect(json.materials[2].extensions).toEqual({ KHR_materials_emissive_strength: { emissiveStrength: 2 } }); expect(json.materials[0].extensions).toBeUndefined();
    expect(json.materials[3].pbrMetallicRoughness).toMatchObject({ metallicFactor: 0, roughnessFactor: 0.5 });   // nothing stated is not a mirror
    expect(json.materials[4].pbrMetallicRoughness).toEqual({ roughnessFactor: 0.4 });
    expect(json.extensionsUsed).toEqual(["KHR_texture_transform"]); expect(json.extensionsRequired).toBeUndefined();
  });
});

describe("model import: colours and glow", () => {
  const near = (got, want) => got.forEach((v, i) => expect(v).toBeCloseTo(want[i], 4));
  it("gives a Blender file's colours back as Blender wrote them, after the reader darkened them", () => {
    // What three's readers make of Blender's salmon red 0.7 0.2 0.2, chrome 0.8 0.8 0.85, glass 0.8 0.9 1 and sign 0.02.
    near([0.7, 0.2, 0.2].map(srgbToLinear), [0.448, 0.0331, 0.0331]);
    near(asWritten([0.7, 0.2, 0.2].map(srgbToLinear)), [0.7, 0.2, 0.2]);
    near(asWritten([0.8, 0.8, 0.85].map(srgbToLinear)), [0.8, 0.8, 0.85]);
    near(asWritten([0.8, 0.9, 1].map(srgbToLinear)), [0.8, 0.9, 1]);
    near(asWritten([0.02, 0.02, 0.02].map(srgbToLinear)), [0.02, 0.02, 0.02]);
    near(asWritten([0, 1, -0.2]), [0, 1, 0]);
    for (const v of [0, 0.001, 0.0031308, 0.02, 0.5, 1, 5]) expect(srgbToLinear(linearToSrgb(v))).toBeCloseTo(v, 6);
  });
  it("knows a COLLADA file that Blender wrote", () => {
    expect(blenderDae('<?xml version="1.0"?><COLLADA><asset><contributor><authoring_tool>Blender 4.2.1 LTS commit date:2024-08-19</authoring_tool></contributor></asset>')).toBe(true);
    expect(blenderDae("<COLLADA><asset><contributor><authoring_tool>SketchUp 23.0.367</authoring_tool></contributor></asset>")).toBe(false);
    expect(blenderDae("<COLLADA><asset><contributor><authoring_tool>OpenCOLLADA for 3ds Max;  Version: 1.6</authoring_tool><comments>made for Blender users</comments></contributor></asset>")).toBe(false);
    expect(blenderDae("")).toBe(false);
  });
  it("takes a glow above 1 as colour and strength", () => {
    // Blender: Emission Color 1 0.5 0.1, Strength 5, written as Ke 5 2.5 0.5. The glTF route gives 1 0.5 0.1 at strength 5.
    const blender = glowFromFile(parseMtlPbr("# Blender 4.2.1 LTS MTL File\nnewmtl Glow\nKe 5.000000 2.500000 0.500000\n").materials.Glow.ke, true);
    near(blender.color, [1, 0.5, 0.1]); expect(blender.intensity).toBe(5);
    // Below 1 Blender has folded the strength into the colour, as its glTF writer does: 0.2 0.6 1 at strength 0.5.
    const dim = glowFromFile([0.1, 0.3, 0.5], true); near(dim.color, [0.1, 0.3, 0.5]); expect(dim.intensity).toBe(1);
    // Another program: its numbers stay sRGB, only the strength is taken out so the colour is a colour again.
    const other = glowFromFile([4, 2, 0], false); near(other.color, [1, srgbToLinear(0.5), 0]); expect(other.intensity).toBe(4);
    const plain = glowFromFile([1, 0.2, 0.2], false); near(plain.color, [1, srgbToLinear(0.2), srgbToLinear(0.2)]); expect(plain.intensity).toBe(1);
  });
});

describe("model import: texture sets by file name", () => {
  it("reads what a picture is from the usual naming styles", () => {
    const cases = { "Wall_BaseColor.png": ["color", "wall"], "wall_albedo.jpg": ["color", "wall"], "Wall_Base_Color.tga": ["color", "wall"], "wall_d.tga": ["color", "wall"], "brick_wall_diff_2k.jpg": ["color", "brickwall"], "Bricks076_2K-JPG_Color.jpg": ["color", "bricks076"],
      "Wall_Normal.png": ["normal", "wall"], "brick_wall_nor_gl_2k.exr": ["normal", "brickwall"], "wall_n.tga": ["normal", "wall"], "Wall_Roughness.png": ["roughness", "wall"], "wall_rough_4k.jpg": ["roughness", "wall"],
      "Wall_Glossiness.png": ["gloss", "wall"], "Wall_Metallic.png": ["metal", "wall"], "wall_metalness.png": ["metal", "wall"], "rusty_metal_rough_2k.jpg": ["roughness", "rustymetal"], "Metal032_2K_Roughness.jpg": ["roughness", "metal032"],
      "Wall_AO.png": ["ao", "wall"], "Wall_AmbientOcclusion.png": ["ao", "wall"], "wall_ambient_occlusion.png": ["ao", "wall"], "Wall_ORM.png": ["orm", "wall"], "brick_wall_arm_2k.jpg": ["orm", "brickwall"], "Wall_OcclusionRoughnessMetallic.png": ["orm", "wall"],
      "Wall_metallicRoughness.png": ["mr", "wall"], "Wall_Emissive.png": ["emissive", "wall"], "wall_emission.jpg": ["emissive", "wall"], "Wall_Opacity.png": ["opacity", "wall"], "Wall_Alpha.png": ["opacity", "wall"],
      "Wall_Height.png": ["height", "wall"], "wall_disp_2k.png": ["height", "wall"], "Wall_Displacement.tif": ["height", "wall"], "wall_01_Normal.png": ["normal", "wall01"], "BaseColor.png": ["color", ""], "wallAO.png": ["ao", "wall"] };
    for (const [name, [role, key]] of Object.entries(cases)) expect(textureRole(name), name).toMatchObject({ role, key });
    expect(textureRole("Wall_NormalDX.png")).toMatchObject({ role: "normal", dx: true }); expect(textureRole("Bricks076_2K-JPG_NormalDX.jpg")).toMatchObject({ role: "normal", key: "bricks076", dx: true });
    expect(textureRole("wall_Normal_DirectX.png")).toMatchObject({ role: "normal", key: "wall", dx: true }); expect(textureRole("Wall_NormalGL.png")).toMatchObject({ role: "normal", key: "wall", dx: false }); expect(textureRole("wall_nor_dx_2k.jpg").dx).toBe(true);
    for (const name of ["facade.jpg", "red.png", "IMG_2041.JPG", "building.fbx"]) expect(textureRole(name), name).toBeNull();
    expect(nameKey("Material.001")).toBe("material"); expect(nameKey("Brick Wall_02")).toBe("brickwall02");
  });
  it("groups pictures into sets and gives a material the set of its name or of its colour picture", () => {
    const sets = groupTextureSets(["tex/Wall_BaseColor.png", "tex/Wall_NormalDX.png", "tex/Wall_NormalGL.png", "tex/Wall_Roughness.png", "tex/Wall_Metallic.png", "tex/Wall_AO.png", "tex/Wall_Height.png", "tex/Wall_Specular.png", "roof_nor_gl_1k.jpg", "roof_arm_1k.jpg", "villa.fbx", "plain.jpg"]);
    expect([...sets.keys()].sort()).toEqual(["roof", "wall"]);
    expect(sets.get("wall")).toEqual({ color: "tex/Wall_BaseColor.png", normal: "tex/Wall_NormalGL.png", normalDx: false, roughness: "tex/Wall_Roughness.png", metal: "tex/Wall_Metallic.png", ao: "tex/Wall_AO.png", height: "tex/Wall_Height.png" });
    expect(groupTextureSets(["a_NormalDX.png"]).get("a")).toEqual({ normal: "a_NormalDX.png", normalDx: true });
    expect(textureSetFor(sets, { materialName: "Wall" }).key).toBe("wall"); expect(textureSetFor(sets, { materialName: "wall.001" }).key).toBe("wall");
    expect(textureSetFor(sets, { materialName: "Material", colourFile: "roof_diff_1k.jpg" }).key).toBe("roof");      // by the colour picture's name
    expect(textureSetFor(sets, { materialName: "Door" })).toBeNull(); expect(textureSetFor(sets, { materialName: "Door", onlyMaterial: true })).toBeNull();   // two sets: no guessing
    const one = groupTextureSets(["Statue_BaseColor.png", "Statue_Normal.png"]);
    expect(textureSetFor(one, { materialName: "Material.001" })).toBeNull(); expect(textureSetFor(one, { materialName: "Material.001", onlyMaterial: true }).key).toBe("statue");   // one material, one set
  });
});

describe("model import: pixels", () => {
  it("turns a height map into a normal map, red to the right and green up the picture", () => {
    const flat = heightToNormal(grey(4, 4, () => 128), 4, 4); expect([...flat.slice(0, 4)]).toEqual([128, 128, 255, 255]);
    const rampRight = heightToNormal(grey(8, 8, (x) => x * 30), 8, 8), mid = (4 * 8 + 4) * 4;          // rising to the right: the surface leans left
    expect(rampRight[mid]).toBeLessThan(110); expect(Math.abs(rampRight[mid + 1] - 128)).toBeLessThanOrEqual(1); expect(rampRight[mid + 2]).toBeGreaterThan(128);
    const rampDown = heightToNormal(grey(8, 8, (x, y) => y * 30), 8, 8);                                // higher towards the bottom of the picture: leans up
    expect(rampDown[mid + 1]).toBeGreaterThan(146); expect(Math.abs(rampDown[mid] - 128)).toBeLessThanOrEqual(1);
    const soft = heightToNormal(grey(8, 8, (x) => x * 30), 8, 8, 0.25); expect(soft[mid]).toBeGreaterThan(rampRight[mid]);   // less strength, less lean
    for (let p = 0; p < rampRight.length; p += 4) { const v = [rampRight[p] / 127.5 - 1, rampRight[p + 1] / 127.5 - 1, rampRight[p + 2] / 127.5 - 1]; expect(Math.hypot(...v)).toBeCloseTo(1, 1); }
  });
  it("knows a normal map from a height map", () => {
    const normal = new Uint8ClampedArray(64 * 4); for (let p = 0; p < normal.length; p += 4) { normal[p] = 120 + (p % 16); normal[p + 1] = 130 - (p % 12); normal[p + 2] = 245; normal[p + 3] = 255; }
    expect(looksLikeNormalMap(normal)).toBe(true); expect(looksLikeNormalMap(grey(8, 8, (x, y) => x * 20 + y * 10))).toBe(false); expect(looksLikeNormalMap(grey(8, 8, () => 240))).toBe(false);
    const sky = new Uint8ClampedArray(64 * 4); for (let p = 0; p < sky.length; p += 4) { sky[p] = 30; sky[p + 1] = 60; sky[p + 2] = 230; sky[p + 3] = 255; } expect(looksLikeNormalMap(sky)).toBe(false);
  });
  it("turns a DirectX normal map over, packs occlusion / roughness / metal, and merges an opacity mask", () => {
    expect([...flipGreen(new Uint8ClampedArray([10, 200, 250, 255]))]).toEqual([10, 55, 250, 255]);
    const px = (v) => new Uint8ClampedArray([v, v, v, 255]);
    expect([...packOrm(1, 1, { ao: px(100), rough: px(60), metal: px(255) })]).toEqual([100, 60, 255, 255]);
    expect([...packOrm(1, 1, { gloss: px(200) })]).toEqual([255, 55, 255, 255]);                         // glossiness is the inverse of roughness; nothing known stays neutral
    expect(packOrm(1, 1, { spec: px(255), baseRoughness: 0.6 })[1]).toBe(153); expect(packOrm(1, 1, { spec: px(0), baseRoughness: 0.6 })[1]).toBe(255);   // a specular map: bright is as smooth as the material, dark is matt
    expect([...mergeAlpha(new Uint8ClampedArray([10, 20, 30, 255]), px(64), 1, 1)]).toEqual([10, 20, 30, 64]);       // a grey mask: its brightness
    expect([...mergeAlpha(null, new Uint8ClampedArray([90, 90, 90, 12]), 1, 1)]).toEqual([255, 255, 255, 12]);    // a mask with its own alpha: that alpha
    const leaf = new Uint8ClampedArray(400); for (let i = 0; i < 100; i++) leaf[i * 4 + 3] = i < 40 ? 0 : 255;
    expect(alphaStats(leaf)).toMatchObject({ any: true, cutout: true }); expect(alphaStats(grey(4, 4, () => 9))).toMatchObject({ any: false, cutout: false });
    const smoke = new Uint8ClampedArray(400); for (let i = 0; i < 100; i++) smoke[i * 4 + 3] = i * 2.5; expect(alphaStats(smoke)).toMatchObject({ any: true, cutout: false });
  });
  it("brings HDR values into 8 bits", () => {
    const low = toneMapFloat(new Float32Array([0, 0.5, 1, 1]), 1, 1, 4); expect([...low]).toEqual([0, 188, 255, 255]);                 // inside 0 to 1: plain sRGB
    const high = toneMapFloat(new Float32Array([0.18, 0.18, 0.18, 4, 4, 4, NaN, -1, 0, 0, 0, 0]), 4, 1, 3);
    expect(high[4]).toBe(255); expect(high[0]).toBeGreaterThan(80); expect(high[0]).toBeLessThan(140); expect([...high.slice(8, 12)]).toEqual([0, 0, 0, 255]); expect(high[3]).toBe(255);
  });
  it("decodes DDS blocks and plain DDS pixels", () => {
    const head = (w, h, flags, fourCC, bits = 0, masks = [0, 0, 0, 0]) => { const b = new Uint8Array(128), v = new DataView(b.buffer); v.setUint32(0, 0x20534444, true); v.setUint32(4, 124, true); v.setUint32(12, h, true); v.setUint32(16, w, true); v.setUint32(76, 32, true); v.setUint32(80, flags, true); [...fourCC].forEach((c, i) => { b[84 + i] = c.charCodeAt(0); }); v.setUint32(88, bits, true); masks.forEach((m, i) => v.setUint32(92 + i * 4, m, true)); return b; };
    // DXT1: colour 0 red (0xF800), colour 1 blue (0x001F), first row picks 0 0 1 1, the rest colour 0.
    const dxt1 = decodeDds(new Uint8Array([...head(4, 4, 4, "DXT1"), 0x00, 0xf8, 0x1f, 0x00, 0b01010000, 0, 0, 0]));
    expect(dxt1.width).toBe(4); expect([...dxt1.data.slice(0, 4)]).toEqual([255, 0, 0, 255]); expect([...dxt1.data.slice(8, 12)]).toEqual([0, 0, 255, 255]); expect([...dxt1.data.slice(16, 20)]).toEqual([255, 0, 0, 255]);
    // DXT5: alpha ends 255 and 0, every pixel picks end 1 (index 1 → 0) except the first (index 0 → 255).
    const dxt5 = decodeDds(new Uint8Array([...head(4, 4, 4, "DXT5"), 255, 0, 0b01001000, 0b10010010, 0b00100100, 0b01001001, 0b10010010, 0b00100100, 0x00, 0xf8, 0x1f, 0x00, 0, 0, 0, 0]));
    expect(dxt5.data[3]).toBe(255); expect(dxt5.data[7]).toBe(0); expect([...dxt5.data.slice(0, 3)]).toEqual([255, 0, 0]);
    // Plain 32 bit BGRA.
    const raw = decodeDds(new Uint8Array([...head(2, 1, 0x41, "\0\0\0\0", 32, [0xff0000, 0xff00, 0xff, 0xff000000]), 30, 20, 10, 128, 3, 2, 1, 255]));
    expect([...raw.data]).toEqual([10, 20, 30, 128, 1, 2, 3, 255]);
    expect(() => decodeDds(new Uint8Array(200))).toThrow(/damaged/); expect(() => decodeDds(new Uint8Array([...head(4, 4, 4, "BC7X"), ...new Array(16).fill(0)]))).toThrow(/Save it as PNG or TGA/);
  });
});

describe("model import: GLB", () => {
  it("swaps pictures inside a GLB and keeps the other data in place", () => {
    const bin = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 9, 9, 0, 21, 22, 23, 24, 25, 0, 0, 0]);
    const json = { asset: { version: "2.0" }, buffers: [{ byteLength: 20 }], bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 8 }, { buffer: 0, byteOffset: 8, byteLength: 3 }, { buffer: 0, byteOffset: 12, byteLength: 5 }], images: [{ bufferView: 1, mimeType: "image/png" }, { bufferView: 2, mimeType: "image/png" }] };
    const glb = buildGlb(json, bin); expect(new DataView(glb).getUint32(8, true)).toBe(glb.byteLength); expect(glb.byteLength % 4).toBe(0);
    expect(parseGlb(glb).json).toEqual(json); expect([...parseGlb(glb).bin]).toEqual([...bin]);
    const out = parseGlb(replaceGlbImages(glb, new Map([[0, { bytes: new Uint8Array([71, 72, 73, 74, 75, 76, 77]), mimeType: "image/jpeg" }]])));
    expect(out.json.images).toEqual([{ bufferView: 1, mimeType: "image/jpeg" }, { bufferView: 2, mimeType: "image/png" }]);
    expect(out.json.bufferViews).toEqual([{ buffer: 0, byteOffset: 0, byteLength: 8 }, { buffer: 0, byteOffset: 8, byteLength: 7 }, { buffer: 0, byteOffset: 16, byteLength: 5 }]);
    expect([...out.bin.slice(0, 8)]).toEqual([1, 2, 3, 4, 5, 6, 7, 8]); expect([...out.bin.slice(8, 15)]).toEqual([71, 72, 73, 74, 75, 76, 77]); expect([...out.bin.slice(16, 21)]).toEqual([21, 22, 23, 24, 25]);
    expect(out.json.buffers[0].byteLength).toBe(out.bin.length); expect(() => parseGlb(new Uint8Array(40))).toThrow(/not a \.glb/);
  });
  it("writes the UV set of the roughness and metal picture the way glTF names it", () => {
    const mat = (t) => ({ pbrMetallicRoughness: { metallicRoughnessTexture: t } });
    const glb = buildGlb({ asset: { version: "2.0" }, materials: [mat({ index: 0, channel: 1 }), mat({ index: 1, channel: 0 }), mat({ index: 2, texCoord: 1 }), {}] }, new Uint8Array(0));
    expect(parseGlb(replaceGlbImages(glb, new Map())).json.materials).toEqual([mat({ index: 0, texCoord: 1 }), mat({ index: 1 }), mat({ index: 2, texCoord: 1 }), {}]);
  });
});
