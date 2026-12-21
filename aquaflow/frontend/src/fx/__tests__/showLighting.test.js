import { describe, expect, it } from 'vitest';
import { crownFade, fallVanish, showLampLevels, showLightExposure } from '../../components/panels/designer/easy/EasyScene';

describe('crown spray after the apex', () => {
  const vy = 9.81 * 2;                       // apex 2 s after leaving the nozzle
  it('every drop is visible on the way up', () => {
    expect(crownFade(1.9, vy, 1)).toBe(1);
  });
  it('a vertical jet’s crown drops fade away within 0.6 s of the apex', () => {
    expect(crownFade(2.3, vy, 1)).toBeCloseTo(0.5, 6);
    expect(crownFade(2.6, vy, 1)).toBe(0);
    expect(crownFade(4, vy, 1)).toBe(0);
  });
  it('the drops that fall back stay visible down to the lake', () => {
    expect(crownFade(3.5, vy, 1, true)).toBe(1);
  });
  it('an angled arc stays a coherent stream and falls back whole', () => {
    expect(crownFade(3.5, vy, Math.cos(Math.PI / 4))).toBeGreaterThan(0.95);   // 45° rainbow jet
    expect(crownFade(3.5, vy, Math.cos(Math.PI / 3))).toBe(1);                 // 60° arc
    expect(crownFade(2.6, vy, Math.cos(0.4))).toBeGreaterThan(0); // slightly tilted: partly fades
  });
});

describe('swing nozzle with its falling water hidden', () => {
  const vy = 9.81 * 2;                       // apex 2 s after leaving the nozzle
  it('is whole on the way up', () => {
    expect(fallVanish(1.99, vy, true)).toBe(1);
  });
  it('dissolves within 0.35 s of the apex', () => {
    expect(fallVanish(2.175, vy, true)).toBeCloseTo(0.5, 6);
    expect(fallVanish(2.35, vy, true)).toBe(0);
    expect(fallVanish(4, vy, true)).toBe(0);
  });
  it('a spread drop vanishes a little earlier or later', () => {
    expect(fallVanish(2.3, vy, true, 0.6)).toBe(0);
    expect(fallVanish(2.3, vy, true, 1.4)).toBeGreaterThan(0);
  });
  it('leaves the water alone when not hidden', () => {
    expect(fallVanish(4, vy, false)).toBe(1);
  });
});

describe('Studio standalone light rendering', () => {
  it('an off lamp emits no lens or pool light', () => {
    expect(showLampLevels(0, 0, 4)).toMatchObject({ pool: 0, lens: 0 });
  });

  it('a lamp is clearly visible with every water jet off', () => {
    const light = showLampLevels(1, 0, 4);
    expect(light.pool).toBeGreaterThan(0.25);
    expect(light.lens).toBeGreaterThan(1.5);
    expect(light.radius).toBeGreaterThan(1.8);
    expect(light.lensSize).toBeGreaterThan(0.6);
  });

  it('running water strengthens the existing pool glow without changing its full-water level', () => {
    const dry = showLampLevels(1, 0, 8), wet = showLampLevels(1, 1, 8);
    expect(wet.pool).toBeGreaterThan(dry.pool);
    expect(wet.lens).toBeGreaterThan(dry.lens);
    expect(wet.pool).toBeCloseTo(0.8 + 0.012 * 8, 6);
  });

  it('lens and pool brightness follow the light level', () => {
    const dim = showLampLevels(0.3, 0, 4), bright = showLampLevels(0.9, 0, 4);
    expect(bright.lens / dim.lens).toBeCloseTo(3, 6);
    expect(bright.pool / dim.pool).toBeCloseTo(3, 6);
  });
});


describe('Studio dense-light exposure', () => {
  const pool = { shape: 'poly', points: [{ x: -20, z: -10 }, { x: 20, z: -10 }, { x: 20, z: 0 },
    ...Array.from({ length: 33 }, (_, i) => ({ x: 20 * Math.cos(i / 32 * Math.PI), z: 10 * Math.sin(i / 32 * Math.PI) })).slice(1), { x: -20, z: -10 }] };

  it('reduces accumulated light when many lamps share a small pool', () => {
    const result = showLightExposure(pool, 1679);
    expect(result.area).toBeCloseTo(713.6548490545938, 6);
    expect(result.density).toBeCloseTo(1679 / 713.6548490545938, 5);
    expect(result.poolScale).toBeLessThan(0.2);
    expect(result.lensScale).toBeGreaterThanOrEqual(0.35);
  });

  it('does not suppress sparse fountain lighting', () => {
    expect(showLightExposure(pool, 12)).toMatchObject({ poolScale: 1, lensScale: 1 });
    expect(showLightExposure(pool, 0)).toMatchObject({ poolScale: 1, lensScale: 1 });
  });
});
