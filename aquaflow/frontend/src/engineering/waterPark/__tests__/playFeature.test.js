import { describe, expect, it } from "vitest";
import * as THREE from "three";
import {
  PLAY_ITEMS, PLAY_CATEGORIES, PLAY_NOZZLE_TYPE, normalizePlayFeature, playFeatureOf, buildPlayFeature, playFixtures, withPlayFixtures,
  playOutletsAt, playJetOf, playFeatureSummary, bucketTip, bucketFill, emitterFlowLpm, playFeatureSpec, paletteOf,
} from "../playFeature.js";
import { playFeatureObject, partGeometry, SLIDE_MATERIAL, SLIDE_WATER_MATERIAL } from "../../../components/preview/playFeatures.js";
import { PLAY_ITEM_BY_ID } from "../catalog.js";
import { nozzleKind } from "../../../show/generator/fountainDesign.js";
import { roleOf } from "../../../fx/easyDesigner.js";
import { showJets } from "../../../components/panels/designer/easy/sceneData.js";
import { outletsOf } from "../../../components/panels/designer/easy/EasyScene.js";
import { SceneGraph } from "../../../components/preview/editor/sceneGraph.js";
import { importSiteModels, graphToSiteModels, graphToEngineeringFixtures, importEngineeringFixtures } from "../../../components/preview/editor/fixtureBridge.js";

const D2R = Math.PI / 180;

describe("the water play catalogue", () => {
  it("has the supplier's spraying series and every item in a known category with a unique id", () => {
    expect(PLAY_ITEMS.length).toBeGreaterThanOrEqual(60);
    const ids = new Set(PLAY_ITEMS.map((i) => i.id));
    expect(ids.size).toBe(PLAY_ITEMS.length);
    const cats = new Set(PLAY_CATEGORIES.map((c) => c.id));
    for (const item of PLAY_ITEMS) {
      expect(cats.has(item.cat), item.id).toBe(true);
      expect(item.colors.length, item.id).toBe(4);
    }
    for (const id of ["rainbow_spray", "cloud_arch", "rain_mushroom", "rattle_tumble_bucket", "six_bucket_spray", "octopus_slide", "water_umbrella", "rotating_frog", "strawberry", "swordfish_spray"]) expect(ids.has(id), id).toBe(true);
  });

  it.each(PLAY_ITEMS.map((i) => [i.id]))("%s builds: parts with real geometry, emitters with outlets in range", (id) => {
    const f = buildPlayFeature({ item: id }), dry = PLAY_ITEM_BY_ID.get(id).dry;
    expect(f.parts.length).toBeGreaterThan(0);
    if (dry) expect(f.emitters.length).toBe(0); else expect(f.emitters.length).toBeGreaterThan(0);
    for (const p of f.parts) {
      expect(p.c, `${id} ${p.t}`).toMatch(/^#[0-9a-f]{6}$/);
      const g = partGeometry(THREE, p);
      expect(g, `${id} ${p.t}`).toBeTruthy();
      const pos = g.attributes.position.array;
      expect(pos.length).toBeGreaterThan(8);
      for (const v of pos) expect(Number.isFinite(v), `${id} ${p.t}`).toBe(true);
      g.computeBoundingBox();
      // pool equipment is set in the pool's wall, under the deck; slide towers stand up to 10 m
      const item = PLAY_ITEM_BY_ID.get(id);
      expect(g.boundingBox.min.y, `${id} ${p.t} below the ground`).toBeGreaterThan(item.cat === "pools" ? -2.5 : -0.5);
      expect(g.boundingBox.max.y, `${id} ${p.t}`).toBeLessThan(item.cat === "slides" ? 10.5 : 8);
    }
    for (const e of f.emitters) {
      expect(e.H).toBeGreaterThan(0);
      expect(e.outlets.length).toBeGreaterThan(0);
      for (const o of e.outlets) {
        expect(o.p.every(Number.isFinite), `${id} ${e.key}`).toBe(true);
        expect(o.th).toBeGreaterThanOrEqual(0); expect(o.th).toBeLessThanOrEqual(180);
        expect(Number.isFinite(o.az)).toBe(true);
      }
      if (e.spin) expect(f.moves.some((m) => m.key === e.spin && m.kind === "spin")).toBe(true);
    }
    for (const m of f.moves) if (m.kind === "tip") expect(f.emitters.some((e) => e.key === m.emitter && e.role === "dump")).toBe(true);
    const s = playFeatureSummary({ item: id });
    if (!dry) { expect(s.flowLpm).toBeGreaterThan(0); expect(s.heightM).toBeGreaterThan(0); }
  });

  it("matches the quoted heights to within a fifth", () => {
    const quoted = { cloud_arch: 2.1, umbrella_rattles: 3.1, rain_mushroom: 2.3, rattle_tumble_bucket: 3.95, water_mill: 4.3, octopus_slide: 3.8, water_umbrella: 2.98, high_rotate_spray: 3.0, six_bucket_spray: 4.0, bell_spray_b: 3.1 };
    for (const [id, H] of Object.entries(quoted)) expect(Math.abs(playFeatureSummary({ item: id }).heightM - H) / H, id).toBeLessThan(0.2);
  });
});

describe("a placed play feature", () => {
  it("keeps only what is valid", () => {
    expect(normalizePlayFeature({ item: "nope" })).toBeNull();
    expect(normalizePlayFeature({ item: "rain_mushroom", colors: ["#FF0000", "red"], power: 9 })).toEqual({ item: "rain_mushroom", colors: ["#ff0000", null], power: 1.5 });
    expect(playFeatureOf({ assetId: "x", playFeature: { item: "rain_mushroom" } })).toBeNull();
    expect(paletteOf({ item: "rain_mushroom", colors: ["#123456"] })[0]).toBe("#123456");
    expect(playFeatureSpec("rain_mushroom", 2)).toEqual({ type: "model", name: "Rain Mushroom 2", props: { playFeature: { item: "rain_mushroom" } } });
  });

  it("brings one nozzle per emitter, where it stands and turned as it is", () => {
    const models = [{ id: "m1", name: "Mushroom", transform: { position: { x: 3, y: 0, z: -2 }, rotation: { x: 0, y: -90, z: 0 }, scale: 1 }, props: { playFeature: { item: "rain_mushroom" } } },
      { id: "b1", name: "Bucket", transform: { position: { x: 0, y: 0.2, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 2 }, props: { playFeature: { item: "rattle_tumble_bucket" } } }];
    const fx = playFixtures(models, { cx: 10, cy: 5 });
    const m = fx.find((f) => f.id === "m1~curtain");
    expect(m).toMatchObject({ type: PLAY_NOZZLE_TYPE, x: 13, y: 3, z: 0, rotation: 90, locked: true });
    expect(m.engineering.playOutlets).toHaveLength(26);
    expect(roleOf(m)).toBe("nozzle");
    expect(nozzleKind(m).id).toBe("jet");                   // not a "ring" for the word Mushroom
    const dump = fx.find((f) => f.id === "b1~bucket-dump");
    expect(dump.engineering.playRole).toBe("dump");
    expect(dump.z).toBe(0.2);
    // Twice the size: outlets twice as far, design height twice as high.
    const one = playFixtures([{ ...models[1], transform: { ...models[1].transform, scale: 1 } }]).find((f) => f.id === "b1~bucket-dump");
    expect(dump.engineering.playOutlets[0].y).toBeCloseTo(one.engineering.playOutlets[0].y * 2, 3);
    expect(dump.engineering.jetHeightM).toBeCloseTo(one.engineering.jetHeightM * 2, 3);
  });

  it("keeps what the designer added to a nozzle and drops the nozzles of a removed feature", () => {
    const models = [{ id: "m1", name: "Mushroom", transform: { position: { x: 0, y: 0, z: 0 } }, props: { playFeature: { item: "rain_mushroom" } } }];
    const first = withPlayFixtures([{ id: "pump", type: "pump_inline_vfd_pump_2_2kw", engineering: {} }], models);
    const edited = first.map((f) => (f.id === "m1~curtain" ? { ...f, zone: "toddlers", engineering: { ...f.engineering, pumpId: "pump" } } : f));
    const again = withPlayFixtures(edited, models);
    expect(again.find((f) => f.id === "m1~curtain")).toMatchObject({ zone: "toddlers", engineering: { pumpId: "pump" } });
    expect(withPlayFixtures(again, []).map((f) => f.id)).toEqual(["pump"]);
  });

  it("throws water from each outlet's place on the body, turned with the feature, and spins a rotating head", () => {
    const [f] = playFixtures([{ id: "w", transform: { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: -90, z: 0 } }, props: { playFeature: { item: "water_cannon" } } }]);
    const play = playJetOf(f), [o] = playOutletsAt(play, 0, f.rotation * D2R);
    // The cannon points along +x in its own frame; turned 90° in plan it points along world +z.
    expect(o.dx).toBeCloseTo(0, 3); expect(o.dz).toBeCloseTo(0.48, 2); expect(o.dy).toBeCloseTo(1.11, 2);
    expect(Math.cos(o.ph)).toBeCloseTo(0, 3); expect(Math.sin(o.ph)).toBeCloseTo(1, 3);
    expect(o.th).toBeCloseTo(78 * D2R, 4);
    const [g] = playFixtures([{ id: "h", transform: { position: { x: 0, y: 0, z: 0 } }, props: { playFeature: { item: "high_rotate_spray" } } }]);
    const p = playJetOf(g), quarter = 60 / p.spin.rpm / 4;
    const a = playOutletsAt(p, 0, 0)[0], b = playOutletsAt(p, quarter, 0)[0];
    expect(b.ph - a.ph).toBeCloseTo(Math.PI / 2, 4);
    expect(Math.hypot(b.dx, b.dz)).toBeCloseTo(Math.hypot(a.dx, a.dz), 4);
    // The renderers' shared outlet function and the show jets see the same thing.
    const [jet] = showJets([g]);
    expect(jet.play).toBeTruthy(); expect(jet.swing).toBe(false);
    expect(outletsOf(jet, quarter, 0)).toEqual(playOutletsAt(p, quarter, 0));
  });

  it("tips a bucket while its dump runs and fills it again after", () => {
    const level = (t) => (t >= 10 && t < 12 ? 1 : 0);
    expect(bucketTip(level, 5)).toBe(0);
    expect(bucketTip(level, 11.5)).toBe(1);
    expect(bucketTip(level, 12.2)).toBeGreaterThan(0);
    expect(bucketTip(level, 13)).toBe(0);
    expect(bucketFill(level, 13, 20)).toBeLessThan(0.1);
    expect(bucketFill(level, 22, 20)).toBeGreaterThan(0.4);
    expect(bucketFill(null, 3)).toBeCloseTo(0.85);
  });

  it("counts a bucket's flow as the pipe that fills it", () => {
    const f = buildPlayFeature({ item: "rattle_tumble_bucket" }), dump = f.emitters.find((e) => e.role === "dump"), move = f.moves[0];
    const lpm = emitterFlowLpm(dump, move);
    expect(lpm).toBeGreaterThan(100); expect(lpm).toBeLessThan(1000);
  });
});

describe("the 3D body", () => {
  it("builds every item, with a pivot per moving part and water in its buckets", () => {
    for (const item of PLAY_ITEMS) {
      const g = playFeatureObject(THREE, { item: item.id }, "n1");
      let meshes = 0; g.traverse((o) => { if (o.isMesh) meshes += 1; });
      expect(meshes, item.id).toBeGreaterThan(0);
    }
    const g = playFeatureObject(THREE, { item: "rattle_tumble_bucket" }, "n1");
    expect(g.userData.moving).toBe(true);
    const pivot = g.children.find((c) => c.name === "tip bucket");
    g.userData.animate(11, (id, t) => (id === "n1~bucket-dump" && t > 10 && t < 12 ? 1 : 0));
    expect(pivot.rotation.x).toBeCloseTo(130 * D2R, 3);
    g.userData.animate(20, () => 0);
    expect(pivot.rotation.x).toBe(0);
  });

  it("runs a sheet of water down every slide, in the bottom of the trough, with materials a project can pick", () => {
    const g = playFeatureObject(THREE, { item: "body_slide_tower" }, "n1");
    const named = (n) => { const out = []; g.traverse((o) => { if (o.isMesh && o.material.name === n) out.push(o); }); return out; };
    const [trough] = named(SLIDE_MATERIAL), [water] = named(SLIDE_WATER_MATERIAL);
    expect(trough).toBeTruthy(); expect(water).toBeTruthy();
    trough.geometry.computeBoundingBox(); water.geometry.computeBoundingBox();
    const tb = trough.geometry.boundingBox, wb = water.geometry.boundingBox;
    // inside the trough, and no higher up its walls than a few centimetres over its floor
    expect(tb.containsBox(wb)).toBe(true);
    expect(wb.max.y).toBeLessThan(tb.max.y);
    expect(named("play painted FRP").length).toBeGreaterThan(0);
    // items without slides have no slide water
    const n = []; playFeatureObject(THREE, { item: "rain_mushroom" }, "n2").traverse((o) => { if (o.isMesh && o.material.name === SLIDE_WATER_MATERIAL) n.push(o); });
    expect(n).toHaveLength(0);
  });

  it("is saved with the site models and its nozzles are rebuilt from the 3D scene, never edited on their own", () => {
    const graph = new SceneGraph();
    importSiteModels(graph, [{ id: "pf1", name: "Rain Mushroom", type: "model", transform: { position: { x: 2, y: 0, z: 1 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1 }, props: { playFeature: { item: "rain_mushroom", colors: ["#00ff00"] } } }]);
    const saved = graphToSiteModels(graph);
    expect(saved).toHaveLength(1);
    expect(saved[0].props.playFeature).toEqual({ item: "rain_mushroom", colors: ["#00ff00"] });
    const fixtures = graphToEngineeringFixtures(graph, []);
    expect(fixtures.map((f) => f.id)).toEqual(["pf1~curtain"]);
    expect(fixtures[0]).toMatchObject({ x: 2, y: 1 });
    // Opening the project again: the derived nozzle does not become a node of its own.
    const g2 = new SceneGraph();
    importEngineeringFixtures(g2, fixtures);
    expect(g2.count()).toBe(0);
  });
});

import { playProgram } from "../playProgram.js";
import { compileStudio, inventory, readStudio } from "../../../show/showModel.js";

describe("the day program of a splash pad", () => {
  const site = ["rain_mushroom", "floor_jet_ring", "floor_jet", "rattle_tumble_bucket", "high_rotate_spray", "frog_prince", "mist_ring", "six_bucket_spray"]
    .map((item, i) => ({ id: `pf${i}`, name: item, transform: { position: { x: i * 3, y: 0, z: 0 } }, props: { playFeature: { item } } }));
  const fixtures = playFixtures(site);

  it("plays every play nozzle and compiles to clips without issues", () => {
    const p = playProgram(fixtures, { duration: 180 });
    expect(p.summary.buckets).toBe(7);
    const studio = { ...readStudio({}), groups: p.groups, recipes: p.recipes, markers: p.markers };
    const { clips, issues } = compileStudio(studio, inventory(fixtures));
    expect(issues).toEqual([]);
    const played = new Set(clips.map((c) => c.fixtureId));
    for (const f of fixtures) expect(played.has(f.id), f.id).toBe(true);
    expect(Math.max(...clips.map((c) => c.startTime + c.duration))).toBeLessThanOrEqual(180);
  });

  it("never dumps a bucket before it has filled again", () => {
    const p = playProgram(fixtures, { duration: 300 });
    for (const g of p.groups.filter((x) => x.id.startsWith("play-bucket-"))) {
      const f = fixtures.find((x) => x.id === g.memberFixtureIds[0]);
      const fill = buildPlayFeature({ item: f.engineering.playItem }).moves.find((m) => m.emitter === f.engineering.playEmitter).fillS;
      const starts = p.recipes.filter((r) => r.groupId === g.id).map((r) => r.start).sort((a, b) => a - b);
      expect(starts.length).toBeGreaterThan(1);
      for (let i = 1; i < starts.length; i++) expect(starts[i] - starts[i - 1], g.name).toBeGreaterThanOrEqual(fill);
    }
  });
});

describe("park furniture", () => {
  it("brings no water and no nozzles", () => {
    for (const item of PLAY_ITEMS.filter((i) => i.cat === "park")) {
      const site = [{ id: `f-${item.id}`, type: "model", transform: { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: 1 }, props: { playFeature: { item: item.id } } }];
      expect(playFixtures(site, { cx: 0, cy: 0 })).toHaveLength(0);
    }
  });

  it("draws a shade sail as one smooth cloth through its four mast tops", () => {
    const sail = buildPlayFeature({ item: "shade_sail" }).parts.find((p) => p.t === "sheet");
    const g = partGeometry(THREE, sail); g.computeBoundingBox();
    expect(g.boundingBox.max.y).toBeCloseTo(4.2, 1);
    expect(g.boundingBox.min.y).toBeLessThan(3.0);
    expect(g.index.count).toBe(2 * 16 * 16 * 6);
  });
});

