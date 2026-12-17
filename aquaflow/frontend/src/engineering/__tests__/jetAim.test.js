import { describe, expect, it } from 'vitest';
import { aimIntoPool, aimNewJets, isJumpingJet, jetLanding, landsInPool, setJetThrow, throwOfJet, turnJet } from '../jetAim';

// The leaning pool of a real project whose jets came from CAD with rotation 0.
const pool = { id: 'b', outer: [[0.004, -6.91], [1.11, 0], [4.07, -0.47], [2.97, -7.39]].map(([x, y]) => ({ x, y })), holes: [] };
const jet = (x, y, more = {}) => ({ id: `${x}`, type: 'nozzle_jumping_jet', x, y, z: 0, rotation: 0, engineering: { jetHeightM: 4.08, pressureBar: 2, flowLpm: 30 }, ...more });
const row = [jet(3.1, -0.73), jet(2.41, -0.6), jet(1.71, -0.5)];

describe('jumping jet direction', () => {
  it('turns the jets into the pool, parallel, landing in the water', () => {
    expect(landsInPool(row[0], [pool])).toBe(false);
    const aimed = row.map(f => aimIntoPool(f, [pool]));
    for (const f of aimed) { expect(landsInPool(f, [pool])).toBe(true); expect(f.rotation).toBeCloseTo(aimed[0].rotation, 1); }
    expect(aimed[0].rotation).toBeGreaterThan(250); expect(aimed[0].rotation).toBeLessThan(270);
  });
  it('turning and throw are exact', () => {
    const f = setJetThrow(turnJet(row[0], -90), 3);
    expect(f.rotation).toBe(270); expect(throwOfJet(f)).toBeCloseTo(3, 2);
    expect(jetLanding(f).x).toBeCloseTo(3.1, 3); expect(jetLanding(f).y).toBeCloseTo(-3.73, 2);
  });
  it('leaves jets alone that someone turned, or that already land in the water, and other nozzles', () => {
    const turned = turnJet(row[0], 10), geyser = { ...row[0], type: 'nozzle_geyser' };
    expect(aimNewJets([turned, geyser], [pool])).toEqual([turned, geyser]);
    expect(isJumpingJet(geyser)).toBe(false);
    expect(aimNewJets(row, [pool]).every(f => landsInPool(f, [pool]))).toBe(true);
    expect(aimNewJets(row, [])).toEqual(row);
  });
});
