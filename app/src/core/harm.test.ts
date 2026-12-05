// The harm dial (roadmap pass HD): every rise of a feeling lands at the dial's share; nothing else changes.
import { afterEach, describe, expect, it } from 'vitest';
import { feelingBalance, feelingEffects } from './balance.ts';
import { driftDrive, raiseDrive, reduceDrive, tickChemistry } from './chemistry.ts';
import { cleanEffects, effectRows, harmRow, knownEffectKeys } from './effect-rows.ts';
import { defaultGenome } from './genome.ts';
import { HARM, HARM_KEY, HARM_MAX, HARM_MIN, harmDial, harmFrom, setHarmDial } from './harm.ts';
import { createSim, step } from './sim.ts';
import { DRIVES, TICK_HZ } from './types.ts';

afterEach(() => setHarmDial(1));

const room = (seed = 1) => {
  const s = createSim(seed, defaultGenome(), 'full');
  return { s, me: s.critters[0] };
};
const PAIN = DRIVES.indexOf('pain');
const HUNGER = DRIVES.indexOf('hunger');

describe('the harm dial', () => {
  it('is off until something sets it, so the tests run on the game’s own numbers', () => {
    expect(harmDial()).toBe(1);
  });

  it('takes the game’s setting or the tuned one, and refuses nonsense', () => {
    expect(harmFrom({})).toBe(HARM);
    expect(harmFrom({ [HARM_KEY]: 0.5 })).toBe(0.5);
    for (const bad of [NaN, Infinity, 0, -1, HARM_MIN - 0.01, HARM_MAX + 0.01]) {
      expect(harmFrom({ [HARM_KEY]: bad })).toBe(HARM);
      setHarmDial(bad);
      expect(harmDial()).toBe(1);
    }
  });

  it('lands a share of a hurt, and the hurt still teaches in full', () => {
    const go = (dial: number) => {
      const { s, me } = room();
      setHarmDial(dial);
      me.chem.drives[PAIN] = 0.1;
      const released = raiseDrive(s, me, PAIN, 0.2, 'a test');
      return { level: me.chem.drives[PAIN], released };
    };
    const full = go(1);
    const soft = go(0.75);
    expect(full.level).toBeCloseTo(0.3);
    expect(soft.level).toBeCloseTo(0.25);
    expect(soft.released).toBeCloseTo(full.released);
  });

  it('never passes the top, at any setting', () => {
    for (const dial of [0.25, 0.75, 1, 1.5]) {
      const { s, me } = room();
      setHarmDial(dial);
      me.chem.drives[PAIN] = 0.95;
      raiseDrive(s, me, PAIN, 0.4, 'a test');
      expect(me.chem.drives[PAIN]).toBeLessThanOrEqual(1);
    }
  });

  it('leaves what eases a feeling as it is', () => {
    const { s, me } = room();
    setHarmDial(0.5);
    me.chem.drives[HUNGER] = 0.8;
    reduceDrive(s, me, HUNGER, 0.3, 'a test');
    expect(me.chem.drives[HUNGER]).toBeCloseTo(0.5);
    driftDrive(me, HUNGER, -0.2);
    expect(me.chem.drives[HUNGER]).toBeCloseTo(0.3);
    driftDrive(me, HUNGER, 0.2);
    expect(me.chem.drives[HUNGER]).toBeCloseTo(0.4);
  });

  it('scales what builds by itself, and the climb once one is set off', () => {
    const go = (dial: number) => {
      const { me } = room();
      setHarmDial(dial);
      me.chem.drives.fill(0);
      me.chem.drives[PAIN] = 0.5;
      me.chem.drives[HUNGER] = 0.2;
      for (let i = 0; i < TICK_HZ; i++) tickChemistry(me);
      return { pain: me.chem.drives[PAIN] - 0.5, hunger: me.chem.drives[HUNGER] - 0.2 };
    };
    const full = go(1);
    const soft = go(0.5);
    expect(full.hunger).toBeGreaterThan(0);
    expect(soft.hunger / full.hunger).toBeCloseTo(0.5, 2);
    expect(soft.pain / full.pain).toBeCloseTo(0.5, 1);
  });

  it('gives the same run twice, and another run when it is set', () => {
    const run = (dial: number) => {
      setHarmDial(dial);
      const { s } = room(7);
      for (let t = 0; t < TICK_HZ * 60; t++) step(s, []);
      return s.critters[0].chem.drives.slice();
    };
    expect(run(0.75)).toEqual(run(0.75));
    const soft = run(0.75);
    const full = run(1);
    expect(soft).not.toEqual(full);
  });

  it('is saved with the tuned effects: one known key, in its own limits', () => {
    expect(harmRow()).toEqual({ key: HARM_KEY, given: HARM });
    expect(knownEffectKeys().has(HARM_KEY)).toBe(true);
    expect(effectRows().some((r) => r.key === HARM_KEY)).toBe(false);
    expect(cleanEffects({ [HARM_KEY]: 0.5 })).toEqual({ [HARM_KEY]: 0.5 });
    expect(() => cleanEffects({ [HARM_KEY]: 2 })).toThrow(/Out of range/);
    expect(() => cleanEffects({ [HARM_KEY]: 0 })).toThrow(/Out of range/);
  });

  it('is in the balance score: the raised side and the build-up, with the rows as they were', () => {
    const before = feelingBalance();
    const rows = JSON.stringify(feelingEffects());
    setHarmDial(0.5);
    const after = feelingBalance();
    for (let i = 0; i < DRIVES.length; i++) {
      // (Sleep comes round less often as tiredness builds slower, so what it eases can only fall.)
      expect(after[i].eased).toBeLessThanOrEqual(before[i].eased + 1e-6);
      if (before[i].raised > 0) expect(after[i].raised).toBeLessThan(before[i].raised);
    }
    const hunger = DRIVES.indexOf('hunger');
    expect(after[hunger].topRaiser).toBe(before[hunger].topRaiser);
    expect(after[hunger].natural).toBeCloseTo(before[hunger].natural / 2, 3);
    // (The rows the dashboard's edit mode changes stay the game's own numbers.)
    const stripped = (x: string) => JSON.parse(x).map((e: { often: number; oftenWhy: string }) => ({ ...e, often: 0, oftenWhy: '' }));
    expect(stripped(JSON.stringify(feelingEffects()))).toEqual(stripped(rows));
  });
});
