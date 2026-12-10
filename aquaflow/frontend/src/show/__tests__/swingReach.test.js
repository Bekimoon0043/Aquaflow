import { describe, expect, it } from 'vitest';
import { landingPoint, outsideCount, swingInside } from '../patterns/swingReach';
import { cleanMotion, motionPoint } from '../patterns/motionPatterns';

const pool = [{ id: 'a', outer: [{ x: 0, y: 0 }, { x: 14, y: 0 }, { x: 14, y: 8 }, { x: 0, y: 8 }], holes: [] }];
const row = (h = 4, y = 4) => Array.from({ length: 8 }, (_, i) => ({ id: `n${i}`, type: 'motion_nozzle_1d_tilt_motor', x: 3.5 + i, y, engineering: { jetHeightM: h, angleRangeDeg: 120 } }));
const swing = cleanMotion({ axes: 1, amplitudeDeg: 35 }), field = { kind: 'custom', shape: 'sine', path: 'together', period: 5, low: 90, high: 90 };

describe('water that lands outside the pool', () => {
  it('a 45° jet of 4 m lands 8 m away, turned with the nozzle, and not beyond its swing limit', () => {
    const [n] = row();
    expect(landingPoint(n, 0, 0, 1)).toEqual({ x: 3.5, y: 4 });
    expect(landingPoint(n, 45, 0, 1).x).toBeCloseTo(11.5, 5);
    expect(landingPoint({ ...n, rotation: 90 }, 45, 0, 1).y).toBeCloseTo(12, 5);
    expect(landingPoint(n, 89, 0, 1)).toEqual(landingPoint(n, 60, 0, 1));
  });
  it('counts the nozzles and finds the largest swing that stays inside', () => {
    expect(outsideCount(swing, field, row(), pool)).toBeGreaterThan(0);
    const inside = swingInside(swing, field, row(), pool);
    expect(outsideCount(inside, field, row(), pool)).toBe(0);
    expect(inside.amplitudeDeg).toBeGreaterThan(10); expect(inside.amplitudeDeg).toBeLessThan(35);
  });
  it('low water is fine as it is, and without a pool nothing is said', () => {
    expect(outsideCount(swing, field, row(0.5), pool)).toBe(0);
    expect(outsideCount(swing, field, row(), [])).toBe(0);
  });
  it('gives no swing for tall jets at the edge', () => {
    expect(swingInside(swing, field, row(40).map(n => ({ ...n, x: n.x - 3.4 })), pool)).toBeNull();
  });
});

it('a 3D head turns both ways', () => {
  const roll = extra => motionPoint({ axes: 3, rollMode: 'spin', rollRpm: 30, ...extra }, field, { i: 0, n: 1, p: 0, s: 0 }, 1).roll;
  expect(roll({})).toBe(180);
  expect(roll({ rollDirection: -1 })).toBe(-180);
  expect(roll({ rollDirection: -1, rollRpm: -30 })).toBe(-180); // as the pattern creator saves it
});
