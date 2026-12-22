import { describe, it, expect } from "vitest";
import useEngineeringStore, { unknownKeysOf } from "../../store/engineeringStore";
import { normalizeEngineeringProject } from "../../engineering/engineeringProject";
import { collectAssetRefs, buildAssetManifest, packagedMemberName } from "../assetManifest";
import { createAssetResolver } from "../projectPersistence";
import { PROJECT_CONTENT_KEYS } from "../autosavePolicy";

const screen = { id: "screen-1", type: "led_screen", version: 1, shape: "flat", widthM: 8, heightM: 4, origin: { x: 1, y: 2, z: 3 }, content: { source: "media", mediaId: "media:abc" } };
const media = { id: "media:abc", name: "Night", kind: "video", mime: "video/mp4", width: 1920, height: 1080, duration: 12, size: 3 };

describe("screens and media in the project file", () => {
  it("screens and the media list come back after save and open; a key a newer Studio wrote is kept", () => {
    const store = useEngineeringStore.getState();
    store.loadProject({ name: "Tower", media_surfaces: [screen], media_library: [media], future_feature: { a: 1 } });
    const s = useEngineeringStore.getState();
    expect(s.mediaSurfaces).toEqual([screen]);
    expect(s.mediaLibrary).toEqual([media]);
    const payload = s.getProjectPayload();
    expect(payload.media_surfaces).toEqual([screen]);
    expect(payload.media_library).toEqual([media]);
    expect(payload.future_feature).toEqual({ a: 1 });
    // Reopening the saved payload keeps all of it.
    store.loadProject(JSON.parse(JSON.stringify(payload)));
    const again = useEngineeringStore.getState().getProjectPayload();
    expect(again.media_surfaces).toEqual([screen]); expect(again.future_feature).toEqual({ a: 1 });
    // A project without screens has none (nothing new is drawn).
    store.loadProject({ name: "Old" });
    expect(useEngineeringStore.getState().mediaSurfaces).toEqual([]);
    expect(useEngineeringStore.getState().getProjectPayload().future_feature).toBeUndefined();
  });

  it("known keys and their old spellings are not treated as unknown", () => {
    expect(unknownKeysOf(normalizeEngineeringProject({ waterFeatures: [], siteModels: [], mediaSurfaces: [screen], x_new: 1 }))).toEqual({ x_new: 1 });
    expect(normalizeEngineeringProject({ mediaSurfaces: [screen] }).media_surfaces).toEqual([screen]);
    expect(PROJECT_CONTENT_KEYS.engineering).toEqual(expect.arrayContaining(["mediaSurfaces", "mediaLibrary"]));
  });

  it("the media are assets of the project: hashed from this PC's library, packaged, restored from a package", async () => {
    const data = { engineering: { media_library: [media, { id: "custom:not-media" }] } };
    const refs = collectAssetRefs(data);
    expect(refs).toEqual([expect.objectContaining({ id: "media:abc", role: "media", source: "library", type: "video/mp4", locator: { mediaId: "media:abc" } })]);
    const bytes = new Uint8Array([1, 2, 3]);
    const manifest = await buildAssetManifest(data, { readLibrary: async (ref) => (ref.role === "media" ? bytes : null) });
    expect(manifest.assets[0]).toMatchObject({ id: "media:abc", size: 3 });
    expect(manifest.assets[0].sha256).toMatch(/^[0-9a-f]{64}$/);
    const missing = await buildAssetManifest(data, { readLibrary: async () => null });
    expect(missing.assets[0].note).toMatch(/Media is not in this PC's library/);
    // Opening the package on another PC: the bytes go back into the media library under the same id.
    const asset = { ...manifest.assets[0], packaged: packagedMemberName(manifest.assets[0]) };
    const restored = [];
    const resolve = createAssetResolver({ packageFiles: new Map([[asset.packaged, bytes]]), bridge: null, readLibrary: async () => null,
      restoreModel: async () => { throw new Error("not a model"); }, restoreMedia: async (a, b) => restored.push([a.id, b.length]) });
    const hit = await resolve(asset);
    expect(hit).toMatchObject({ found: true, via: "package", sha256: manifest.assets[0].sha256 });
    expect(restored).toEqual([["media:abc", 3]]);
  });
});
