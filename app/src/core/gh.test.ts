// GH (Rob, 11/29, after playing GF): "being near the fire should increase hot. I should be able to adjust that in the
// dashboard", and "pouring water on critter should decrease scared and upset. I should be able to adjust that in the
// dashboard".

import { afterEach, describe, expect, it } from 'vitest';
import { createSim, step } from './sim.ts';
import { noDeath } from './testkit.ts';
import { HOT, airAt, airFor, bodyTrait, cauldronHeatShare, fireShare, heatOf, tickBodyHeat } from './heat.ts';
import { fireLeft, lightCauldron, putOutCauldron, tickFire } from './things/fire.ts';
import { pourCan, pourCalm } from './living/can.ts';
import { setEffectOverrides } from './overrides.ts';
import { cleanEffects, effectRows } from './effect-rows.ts';
import { DRIVES, TICK_HZ } from './types.ts';
import type { SimState, WorldObject } from './types.ts';

const FEAR = DRIVES.indexOf('fear');
const UPSET = DRIVES.indexOf('distress');
const thing = (s: SimState, kind: string): WorldObject => s.objects.find((o) => o.kind === kind && o.present)!;

/** The Hearth with one critter, every other flame out, and the cauldron's fire lit, full and its pot at its hottest. */
function byTheFire(): { s: SimState; pot: WorldObject } {
  const s = createSim(1, noDeath(), 'hearth');
  step(s, [{ type: 'add' }]);
  for (const o of s.objects) if (o.kind === 'torch' || o.kind === 'candle') o.state = 'out';
  const pot = thing(s, 'cauldron');
  lightCauldron(s, pot);
  pot.warmth = 1;
  return { s, pot };
}

/** The air this many steps from the pot's middle, on the floor. */
const airOff = (s: SimState, pot: WorldObject, d: number): number => airAt(s, s.critters[0].genome, pot.x + d, 0, -1, pot.z ?? 0);

afterEach(() => setEffectOverrides({}));

describe("GH 1: the cauldron's heat follows its fire", () => {
  it('by how much fire is left: all of it fresh, about a third as embers', () => {
    const { s, pot } = byTheFire();
    const g = s.critters[0].genome;
    const burn = g.heat.cauldronBurnSec * TICK_HZ;
    expect(fireLeft(s, pot)).toBe(1);
    expect(fireShare(g, pot, s)).toBe(1);
    expect(heatOf(g, pot, s)!.strength).toBeCloseTo(g.heat.cauldronHeat);
    pot.burnsOutAt = s.tick + burn / 2;
    expect(fireShare(g, pot, s)).toBeCloseTo(g.heat.fireEmbers + (1 - g.heat.fireEmbers) / 2);
    pot.burnsOutAt = s.tick + 1;
    expect(fireShare(g, pot, s)).toBeCloseTo(g.heat.fireEmbers, 2);
    expect(g.heat.fireEmbers).toBeCloseTo(1 / 3);
    // (The air by it goes down with the fire.)
    const fresh = byTheFire();
    const half = byTheFire();
    half.pot.burnsOutAt = half.s.tick + burn / 2;
    expect(airOff(half.s, half.pot, 13)).toBeLessThan(airOff(fresh.s, fresh.pot, 13));
  });

  it("once it is out, only the pot's leftover warmth, and soon none", () => {
    const { s, pot } = byTheFire();
    const g = s.critters[0].genome;
    putOutCauldron(s, pot, 'doused', []);
    expect(cauldronHeatShare(g, pot, s)).toBeCloseTo(g.heat.potWarmShare);
    expect(airOff(s, pot, 13)).toBeLessThan(g.heat.bandHigh);
    for (let i = 0; i < 8 * 60 * TICK_HZ; i++) tickFire(s, []);
    expect(pot.state).toBe('out');
    expect(airOff(s, pot, 13) - g.heat.roomAir).toBeLessThan(0.02);
  });

  it('a pot the fan has chilled still cools the air (HC)', () => {
    const { s, pot } = byTheFire();
    const g = s.critters[0].genome;
    putOutCauldron(s, pot, 'doused', []);
    pot.warmth = 0;
    expect(cauldronHeatShare(g, pot, s)).toBe(-1);
    expect(airOff(s, pot, 0)).toBeCloseTo(g.heat.roomAir - g.heat.cauldronHeat);
    expect(airOff(s, pot, 13)).toBeLessThan(g.heat.roomAir);
  });

  it('a critter standing 13 steps from the lit, full fire goes hot within a minute', () => {
    const { s, pot } = byTheFire();
    const me = s.critters[0];
    me.pet.x = pot.x + 13;
    me.pet.z = pot.z ?? 0;
    me.pet.up = 0;
    me.pet.temp = 0.5;
    let hotAt = -1;
    for (let i = 0; i < 60 * TICK_HZ && hotAt < 0; i++) {
      lightCauldron(s, pot);
      tickBodyHeat(s, me);
      if (bodyTrait(me) === HOT) hotAt = i / TICK_HZ;
    }
    expect(hotAt).toBeGreaterThan(0);
    expect(hotAt).toBeLessThan(60);
    // (Without the fire's faster warming it drifts only at the plain pace: a minute there was 0.03 before GH.)
    expect(airFor(s, me)).toBeGreaterThan(me.genome.heat.bandHigh);
  });

  it("Rob's strength and range for it change it (the Temperature tab's Cauldron|heat rows)", () => {
    const { s, pot } = byTheFire();
    const g = s.critters[0].genome;
    const at13 = airOff(s, pot, 13);
    setEffectOverrides({ 'Cauldron|heat|strength': 0.2 });
    expect(heatOf(g, pot, s)!.strength).toBeCloseTo(0.2);
    expect(airOff(s, pot, 0)).toBeCloseTo(g.heat.roomAir + 0.2);
    expect(airOff(s, pot, 13)).toBeLessThan(at13);
    setEffectOverrides({ 'Cauldron|heat|range': 12 });
    expect(airOff(s, pot, 13)).toBeCloseTo(g.heat.roomAir);
    setEffectOverrides({ 'Cauldron|heat|range': 60 });
    expect(airOff(s, pot, 13)).toBeGreaterThan(at13);
    // (And the faster warming by it goes with them: no heat, none.)
    setEffectOverrides({ 'Cauldron|heat|strength': 0 });
    const me = s.critters[0];
    me.pet.x = pot.x + 13;
    me.pet.z = pot.z ?? 0;
    me.pet.temp = 0.5;
    for (let i = 0; i < 60 * TICK_HZ; i++) tickBodyHeat(s, me);
    expect(me.pet.temp).toBeCloseTo(0.5, 3);
  });
});

describe('GH 2: a pour on a critter calms it', () => {
  const pourOn = (by: 'you' | 'critter'): { before: number[]; after: number[]; g: ReturnType<typeof createSim>['critters'][0]['genome'] } => {
    const s = createSim(1, noDeath(), 'hearth');
    step(s, [{ type: 'add' }]);
    const me = s.critters[0];
    const can = thing(s, 'can');
    can.state = 'full';
    me.pet.x = 60;
    me.pet.z = 130;
    me.chem.drives[FEAR] = 0.5;
    me.chem.drives[UPSET] = 0.5;
    const before = [...me.chem.drives];
    if (by === 'you') pourCan(s, can, 61, 130, 'you');
    else pourCan(s, can, 61, 130, s.critters[1].id);
    return { before, after: [...me.chem.drives], g: me.genome };
  };

  it('eases its fear and upset by as much as a pat does, poured by you or by another critter', () => {
    for (const by of ['you', 'critter'] as const) {
      const { before, after, g } = pourOn(by);
      expect(before[FEAR] - after[FEAR], by).toBeCloseTo(g.chem.patFearRelief);
      expect(before[UPSET] - after[UPSET], by).toBeCloseTo(g.chem.patUpsetRelief);
    }
  });

  it("the water command does it too, and Rob's numbers change it (Watering can|poured on it)", () => {
    setEffectOverrides({ 'Watering can|poured on it|fear|nearby': -0.3, 'Watering can|poured on it|distress|nearby': -0.2 });
    const { before, after } = pourOn('you');
    expect(before[FEAR] - after[FEAR]).toBeCloseTo(0.3);
    expect(before[UPSET] - after[UPSET]).toBeCloseTo(0.2);
    setEffectOverrides({ 'Watering can|poured on it|fear|nearby': 0 });
    expect(pourCalm(createSim(1).critters[0].genome).fear).toBeUndefined();
    setEffectOverrides({});
    // (Rows of the dashboard's edit mode, under the watering can, with the game's own numbers; the save takes them.)
    const rows = effectRows().filter((r) => r.source === 'Watering can' && r.how === 'poured on it');
    expect(rows.map((r) => [r.feeling, r.field, r.given])).toEqual([
      ['distress', 'nearby', -createSim(1).critters[0].genome.chem.patUpsetRelief],
      ['fear', 'nearby', -createSim(1).critters[0].genome.chem.patFearRelief],
    ].sort((a, b) => DRIVES.indexOf(a[0] as never) - DRIVES.indexOf(b[0] as never)));
    expect(cleanEffects({ 'Watering can|poured on it|fear|nearby': -0.3 })).toEqual({ 'Watering can|poured on it|fear|nearby': -0.3 });
    const s = createSim(1, noDeath(), 'hearth');
    const me = s.critters[0];
    const can = thing(s, 'can');
    can.state = 'full';
    me.pet.x = 60;
    me.pet.z = 130;
    me.chem.drives[FEAR] = 0.5;
    step(s, [{ type: 'water', x: 61, z: 130 }]);
    expect(0.5 - me.chem.drives[FEAR]).toBeCloseTo(me.genome.chem.patFearRelief, 2);
  });
});
