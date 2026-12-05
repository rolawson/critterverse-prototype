// EM: the numbers that sat in the genome, editable from the dashboard's edit mode: what you do (a pat, a scolding,
// your voice), the other critter's company and the new rule that close by its loneliness does not build up, how fast each
// feeling builds up by itself, and the death clock. Each is read through the overrides at the point of use, so a critter
// already alive (or loaded from a save) uses it and clearing it brings the game's own number back.

import { afterEach, describe, expect, it } from 'vitest';
import { feelingBalance, feelingEffects } from './balance.ts';
import { tickChemistry } from './chemistry.ts';
import { actionEffectKeys, buildUpRows, cleanEffects, companyRows, deathRows, effectRows, emRows, knownEffectKeys } from './effect-rows.ts';
import { defaultGenome } from './genome.ts';
import { setHarmDial } from './harm.ts';
import { closeTo } from './others.ts';
import { buildUpShare, touchOther, tickSocial } from './pair.ts';
import { setEffectOverrides, withOverrides } from './overrides.ts';
import { addCritter, createSim, deserialize, serialize, step } from './sim.ts';
import { ticks } from './testkit.ts';
import { CLASSES, DRIVES, TICK_HZ } from './types.ts';
import type { Critter, DriveName, SimEvent, SimState, WorldObject } from './types.ts';
import { KIND_DEFS, affordanceFor } from './world.ts';

afterEach(() => {
  setEffectOverrides({});
  setHarmDial(1);
});

const level = (me: Critter, d: DriveName): number => me.chem.drives[DRIVES.indexOf(d)];
const setLevel = (me: Critter, d: DriveName, v: number): void => {
  me.chem.drives[DRIVES.indexOf(d)] = v;
};
/** A one-critter room with every feeling at 0.5 (well under the low line, so nothing else stirs). */
function middling(seed = 3): SimState {
  const s = createSim(seed, undefined, 'full');
  for (const d of DRIVES) setLevel(s.critters[0], d, 0.5);
  return s;
}
/** How far each feeling moved in one tick that carries `commands`, against the same tick with none. */
function moved(commands: Parameters<typeof step>[1], prep: (s: SimState) => void = () => {}): Record<DriveName, number> {
  const a = middling();
  const b = middling();
  prep(a);
  prep(b);
  step(a, commands);
  step(b, []);
  return Object.fromEntries(DRIVES.map((d) => [d, level(b.critters[0], d) - level(a.critters[0], d)])) as Record<DriveName, number>;
}
// (To 4 places: upset climbs a little by itself above 0.3, and affinity moves a hair in a tick.)
const near = (x: number, y: number): void => expect(x).toBeCloseTo(y, 4);

describe('EM: what you do (a pat, a scolding, your voice)', () => {
  it('the game\'s own numbers are what they were, with no overrides', () => {
    // (BT: a pat soothes sore and bored too and no longer tired; a scolding eases tired; your voice, said to it,
    // soothes lonely, bored, tired, scared and upset. Everything here is at 0.5, above the teaching floor's 0.3.)
    const m = moved([{ type: 'pat' }]);
    near(m.loneliness, 0.25);
    near(m.tiredness, 0);
    near(m.fear, 0.15);
    near(m.distress, 0.04);
    near(m.pain, 0.08);
    near(m.boredom, 0.05);
    near(m.hunger, 0);
    const sc = moved([{ type: 'scold' }]);
    near(sc.distress, -0.25);
    near(sc.tiredness, 0.05);
    const v = moved([{ type: 'say', text: 'hello' }]);
    near(v.loneliness, 0.04);
    near(v.boredom, 0.04);
    near(v.tiredness, 0.03);
    near(v.fear, 0.03);
    near(v.distress, 0.03);
    near(v.pain, 0);
  });

  it('the keys are the action format, any feeling can be added, and the save keeps them in -2 to 2', () => {
    const rows = new Map(effectRows().map((r) => [r.key, r.given]));
    expect(rows.get('You|a pat|loneliness|drives')).toBeCloseTo(-0.25);
    // (BT: a pat no longer eases tiredness, so it has no row; it soothes sore and bored.)
    expect(rows.get('You|a pat|tiredness|drives')).toBeUndefined();
    expect(rows.get('You|a pat|pain|drives')).toBeCloseTo(-0.08);
    expect(rows.get('You|a pat|boredom|drives')).toBeCloseTo(-0.05);
    expect(rows.get('You|a scolding|tiredness|drives')).toBeCloseTo(-0.05);
    expect(rows.get('You|your voice (anything you say)|boredom|drives')).toBeCloseTo(-0.04);
    expect(rows.get('You|a pat|fear|drives')).toBeCloseTo(-0.15);
    expect(rows.get('You|a pat|distress|drives')).toBeCloseTo(-0.04);
    expect(rows.get('You|a scolding|distress|drives')).toBeCloseTo(0.25);
    expect(rows.get('You|your voice (anything you say)|loneliness|drives')).toBeCloseTo(-0.04);
    const more = actionEffectKeys();
    for (const how of ['a pat', 'a scolding', 'your voice (anything you say)']) for (const d of DRIVES) expect(more.has(`You|${how}|${d}|drives`), `${how} ${d}`).toBe(true);
    expect(cleanEffects({ 'You|a pat|pain|drives': -0.3 })).toEqual({ 'You|a pat|pain|drives': -0.3 });
    expect(() => cleanEffects({ 'You|a pat|pain|drives': 3 })).toThrow();
  });

  it('a pat takes the tuned numbers: loneliness still rewards, another feeling is added quietly, 0 takes one away', () => {
    setEffectOverrides({ 'You|a pat|loneliness|drives': -0.4, 'You|a pat|hunger|drives': -0.2, 'You|a pat|tiredness|drives': 0, 'You|a pat|boredom|drives': 0.1 });
    const m = moved([{ type: 'pat' }]);
    near(m.loneliness, 0.4);
    near(m.hunger, 0.2);
    near(m.tiredness, 0);
    near(m.boredom, -0.1);
    near(m.fear, 0.15);
    // (The reward is the loneliness it eased, as before: the more it eases, the more it teaches.)
    const a = middling();
    step(a, [{ type: 'pat' }]);
    setEffectOverrides({});
    const b = middling();
    step(b, [{ type: 'pat' }]);
    expect(a.critters[0].chem.reward).toBeGreaterThan(b.critters[0].chem.reward);
  });

  it('a scolding takes the tuned numbers: upset still punishes, the rest is quiet', () => {
    setEffectOverrides({ 'You|a scolding|distress|drives': 0.5, 'You|a scolding|fear|drives': -0.1 });
    const sc = moved([{ type: 'scold' }]);
    expect(sc.distress).toBeCloseTo(-0.5, 3); // (upset climbs on by itself from 0.5, a hair each tick)
    near(sc.fear, 0.1);
    const a = middling();
    step(a, [{ type: 'scold' }]);
    setEffectOverrides({});
    const b = middling();
    step(b, [{ type: 'scold' }]);
    expect(a.critters[0].chem.punishment).toBeGreaterThan(b.critters[0].chem.punishment);
  });

  it('what you say takes the tuned numbers, for words meant for it and words it only overhears', () => {
    setEffectOverrides({ 'You|your voice (anything you say)|loneliness|drives': -0.15, 'You|your voice (anything you say)|boredom|drives': -0.05 });
    const v = moved([{ type: 'say', text: 'hello' }]);
    near(v.loneliness, 0.15);
    near(v.boredom, 0.05);
  });

  it('a critter loaded from a save uses them too, and clearing them brings the game\'s own back', () => {
    const s = middling();
    const saved = serialize(s);
    setEffectOverrides({ 'You|a pat|loneliness|drives': -0.45 });
    const loaded = deserialize(saved);
    const control = deserialize(saved);
    step(loaded, [{ type: 'pat' }]);
    step(control, []);
    near(level(control.critters[0], 'loneliness') - level(loaded.critters[0], 'loneliness'), 0.45);
    setEffectOverrides({});
    near(moved([{ type: 'pat' }]).loneliness, 0.25);
  });

  it('is in balance.ts\'s rows as the game\'s own numbers, still not counted', () => {
    const rows = feelingEffects().filter((e) => e.who === 'you' && ['a pat', 'a scolding', 'your voice (anything you say)'].includes(e.how));
    // (BT: a pat 5, a scolding 2, your voice 5; was 4, 1 and 1.)
    expect(rows.length).toBe(12);
    for (const r of rows) {
      expect(r.key, r.how).toBe(`You|${r.how}|${r.feeling}|drives`);
      expect(r.counted).toBe(false);
    }
  });
});

/** Two critters side by side (close) or far apart, standing still: the first one's loneliness is what we watch. */
function pair(close: boolean): SimState {
  const s = createSim(5, undefined, 'full');
  addCritter(s);
  const [a, b] = s.critters;
  b.pet.x = close ? a.pet.x + 10 : a.pet.x + 150;
  a.pet.perch = -1;
  b.pet.perch = -1;
  for (const c of s.critters) setLevel(c, 'loneliness', 0.4);
  return s;
}
/** Only the body's clockwork, for a minute, with the company rule fed in as sim.ts does (nothing else acts on the feeling). */
function clockwork(s: SimState, sec: number): number {
  const a = s.critters[0];
  for (let i = 0; i < sec * TICK_HZ; i++) tickChemistry(a, buildUpShare(s, a));
  return level(a, 'loneliness');
}

describe('EM: close by, its loneliness does not build up at all', () => {
  it('stays exactly flat for a minute, at the game\'s dial and at 75%, liked or not', () => {
    for (const dial of [1, 0.75]) {
      for (const affinity of [0, 0.5, 1]) {
        setHarmDial(dial);
        const s = pair(true);
        expect(closeTo(s.critters[0], s.critters[1])).toBe(true);
        s.critters[0].social.affinity = affinity;
        expect(clockwork(s, 60), `harm ${dial}, affinity ${affinity}`).toBe(0.4);
      }
    }
  });

  it('apart, or alone, it builds up as it did', () => {
    for (const dial of [1, 0.75]) {
      setHarmDial(dial);
      const s = pair(false);
      expect(buildUpShare(s, s.critters[0])).toBe(1);
      const rate = defaultGenome().chem.drives.loneliness.driftPerSec;
      expect(clockwork(s, 60)).toBeCloseTo(0.4 + rate * 60 * dial, 6);
    }
    setHarmDial(1);
    const alone = createSim(5, undefined, 'full');
    expect(buildUpShare(alone, alone.critters[0])).toBe(1);
  });

  it('is flat through the whole sim for two sleeping critters kept close, and a pat still lowers it', () => {
    for (const dial of [1, 0.75]) {
      setHarmDial(dial);
      const s = pair(true);
      for (const c of s.critters) {
        c.pet.asleep = true;
        c.pet.wakeAt = 1e9;
      }
      for (let i = 0; i < ticks(60); i++) {
        step(s);
        if (!(closeTo(s.critters[0], s.critters[1]))) throw new Error('they drifted apart');
      }
      expect(level(s.critters[0], 'loneliness'), `harm ${dial}`).toBeLessThanOrEqual(0.4);
      expect(level(s.critters[0], 'loneliness')).toBeGreaterThan(0.39);
    }
    setHarmDial(1);
    const s = pair(true);
    s.selected = 0;
    const before = level(s.critters[0], 'loneliness');
    step(s, [{ type: 'pat' }]);
    expect(before - level(s.critters[0], 'loneliness')).toBeGreaterThan(0.2);
  });

  it('can be set to a share: 0% means company does not slow it, 50% halves it (key Company|buildUpCancelled)', () => {
    const rate = defaultGenome().chem.drives.loneliness.driftPerSec;
    setEffectOverrides({ 'Company|buildUpCancelled': 0 });
    expect(clockwork(pair(true), 60)).toBeCloseTo(0.4 + rate * 60, 6);
    setEffectOverrides({ 'Company|buildUpCancelled': 0.5 });
    expect(clockwork(pair(true), 60)).toBeCloseTo(0.4 + rate * 30, 6);
    setEffectOverrides({});
    expect(clockwork(pair(true), 60)).toBe(0.4);
    expect(emRows().find((r) => r.key === 'Company|buildUpCancelled')?.given).toBe(1);
    expect(cleanEffects({ 'Company|buildUpCancelled': 0.25 })).toEqual({ 'Company|buildUpCancelled': 0.25 });
    expect(() => cleanEffects({ 'Company|buildUpCancelled': 1.5 })).toThrow();
  });

  it('tickSocial leaves loneliness alone (the build-up is cut in tickChemistry)', () => {
    const s = pair(true);
    tickSocial(s, s.critters[0], []);
    expect(level(s.critters[0], 'loneliness')).toBe(0.4);
  });
});

describe('EM: the other critter\'s company', () => {
  it('its actions and the nuzzled one\'s relief are rows with the game\'s numbers', () => {
    const rows = new Map(companyRows().map((r) => [r.key, r.given]));
    expect(rows.get('The other critter|came to the other critter|loneliness|drives')).toBeCloseTo(-0.05);
    expect(rows.get('The other critter|nuzzled the other critter|loneliness|drives')).toBeCloseTo(-0.12);
    expect(rows.get('The other critter|nuzzled by the other critter|loneliness|drives')).toBeCloseTo(-0.12);
    expect(rows.get('The other critter|a stranger close by|fear|drivesPerSec')).toBeCloseTo(0.01);
    expect(rows.get('Company|strangerFearMax')).toBeCloseTo(0.25);
    const known = knownEffectKeys();
    for (const k of rows.keys()) expect(known.has(k), k).toBe(true);
    // Any of the seven can be added to its two actions and to what the nuzzled one feels.
    const more = actionEffectKeys();
    for (const d of DRIVES) for (const how of ['came to the other critter', 'nuzzled the other critter', 'nuzzled by the other critter']) expect(more.has(`The other critter|${how}|${d}|drives`), `${how} ${d}`).toBe(true);
  });

  it('its two actions take the tuned numbers, and a feeling added to one', () => {
    const s = createSim(7, undefined, 'full');
    addCritter(s);
    const other = { kind: 'critter', cls: CLASSES.indexOf(KIND_DEFS.critter.classFor('')), state: '' } as WorldObject;
    const a = affordanceFor(s.critters[0].genome, 'come', other)!;
    setEffectOverrides({ 'The other critter|came to the other critter|loneliness|drives': -0.2, 'The other critter|came to the other critter|boredom|drives': -0.1 });
    const b = withOverrides(a, 'critter', '', 'come')!;
    expect(b.drives?.loneliness).toBe(-0.2);
    expect(b.drives?.boredom).toBe(-0.1);
    expect(b.floors).toEqual(a.floors);
    setEffectOverrides({});
    expect(withOverrides(a, 'critter', '', 'come')).toBe(a);
  });

  it('the nuzzled one\'s relief is the tuned number, above the floor that stays', () => {
    for (const [overrides, eased] of [[{}, 0.12], [{ 'The other critter|nuzzled by the other critter|loneliness|drives': -0.3 }, 0.3]] as const) {
      setEffectOverrides(overrides);
      const s = createSim(7, undefined, 'full');
      addCritter(s);
      const [me, other] = s.critters;
      setLevel(other, 'loneliness', 0.8);
      touchOther(s, me, other, 'nuzzle', 0, [] as SimEvent[]);
      near(0.8 - level(other, 'loneliness'), eased);
      // (The floor, `comfortAbove` 0.4, is not for edit mode to move: it eases nothing below it.)
      setLevel(other, 'loneliness', 0.41);
      touchOther(s, me, other, 'nuzzle', 0, [] as SimEvent[]);
      expect(level(other, 'loneliness')).toBeGreaterThanOrEqual(0.4 - 1e-9);
    }
  });

  it('a stranger\'s fear is the tuned rate and most, on critters already alive', () => {
    const g = defaultGenome().social;
    const fear = (): number => {
      const s = pair(true);
      const a = s.critters[0];
      a.social.affinity = 0;
      a.pet.asleep = false;
      setLevel(a, 'fear', 0);
      tickSocial(s, a, []);
      return level(a, 'fear');
    };
    near(fear(), g.strangerFearPerSec / TICK_HZ);
    setEffectOverrides({ 'The other critter|a stranger close by|fear|drivesPerSec': 0.05 });
    near(fear(), 0.05 / TICK_HZ);
    setEffectOverrides({ 'Company|strangerFearMax': 0.0001 });
    expect(fear()).toBeLessThanOrEqual(0.0001 + 1e-12);
    expect(() => cleanEffects({ 'The other critter|a stranger close by|fear|drivesPerSec': -0.1 })).toThrow();
  });
});

describe('EM: how fast each feeling builds up by itself', () => {
  it('has a row for each of the seven, with the genes\' number, from 0 up', () => {
    const rows = buildUpRows();
    expect(rows.map((r) => r.key)).toEqual(DRIVES.map((d) => `Build-up|${d}`));
    const g = defaultGenome().chem.drives;
    for (const [i, d] of DRIVES.entries()) expect(rows[i].given).toBe(g[d].driftPerSec);
    expect(cleanEffects({ 'Build-up|hunger': 0.01, 'Build-up|fear': 0.002 })).toEqual({ 'Build-up|hunger': 0.01, 'Build-up|fear': 0.002 });
    expect(() => cleanEffects({ 'Build-up|hunger': -0.001 })).toThrow();
    expect(() => cleanEffects({ 'Build-up|hunger': 0.06 })).toThrow();
  });

  it('is the number the game uses, on a critter already alive and one loaded from a save, and clearing it restores', () => {
    const rate = (me: Critter, d: DriveName): number => {
      const before = level(me, d);
      tickChemistry(me);
      return (level(me, d) - before) * TICK_HZ;
    };
    const s = middling();
    const me = s.critters[0];
    expect(rate(me, 'hunger')).toBeCloseTo(0.004, 8);
    setEffectOverrides({ 'Build-up|hunger': 0.012, 'Build-up|fear': 0.003, 'Build-up|loneliness': 0 });
    expect(rate(me, 'hunger')).toBeCloseTo(0.012, 8);
    expect(rate(me, 'fear')).toBeCloseTo(0.003, 8);
    expect(rate(me, 'loneliness')).toBe(0);
    const loaded = deserialize(serialize(s)).critters[0];
    expect(rate(loaded, 'hunger')).toBeCloseTo(0.012, 8);
    expect(me.genome.chem.drives.hunger.driftPerSec).toBe(0.004);
    setEffectOverrides({});
    expect(rate(me, 'hunger')).toBeCloseTo(0.004, 8);
  });

  it('is scaled by the harm dial like the gene\'s own, and the balance rows (and so the dashboard and measure) follow it', () => {
    setHarmDial(0.5);
    setEffectOverrides({ 'Build-up|hunger': 0.01 });
    const me = middling().critters[0];
    const before = level(me, 'hunger');
    tickChemistry(me);
    near((level(me, 'hunger') - before) * TICK_HZ, 0.005);
    setHarmDial(1);
    const own = feelingEffects().find((e) => e.who === 'itself' && e.feeling === 'hunger' && e.how === 'builds up over a minute')!;
    near(own.amount, 0.6);
    const hunger = feelingBalance().find((b) => b.feeling === 'hunger')!;
    near(hunger.natural, 0.6);
    setEffectOverrides({});
    near(feelingEffects().find((e) => e.who === 'itself' && e.feeling === 'hunger' && e.how === 'builds up over a minute')!.amount, 0.24);
  });
});

describe('EM: the death clock', () => {
  it('has two rows, with limits (0.5 to 1, 30 to 1800 s)', () => {
    const g = defaultGenome().low;
    expect(deathRows().map((r) => [r.key, r.given])).toEqual([['Death clock|deathAt', g.deathAt], ['Death clock|deathAfterSec', g.deathAfterSec]]);
    expect(cleanEffects({ 'Death clock|deathAt': 0.9, 'Death clock|deathAfterSec': 60 })).toEqual({ 'Death clock|deathAt': 0.9, 'Death clock|deathAfterSec': 60 });
    expect(() => cleanEffects({ 'Death clock|deathAt': 0.4 })).toThrow();
    expect(() => cleanEffects({ 'Death clock|deathAt': 1.1 })).toThrow();
    expect(() => cleanEffects({ 'Death clock|deathAfterSec': 20 })).toThrow();
    expect(() => cleanEffects({ 'Death clock|deathAfterSec': 2000 })).toThrow();
  });

  /** Starve it (keep hunger up) and say how many seconds until it dies, up to `max`. */
  function secondsToDie(s: SimState, at: number, max: number): number | null {
    for (let i = 0; i < ticks(max); i++) {
      setLevel(s.critters[0], 'hunger', at);
      step(s);
      if (s.critters[0].pet.dead) return i / TICK_HZ;
    }
    return null;
  }

  it('how long it takes is the tuned number, for a critter already alive and one loaded from a save', () => {
    const s = createSim(2, undefined, 'full');
    const saved = serialize(s);
    expect(secondsToDie(s, 1, 60)).toBeNull();
    setEffectOverrides({ 'Death clock|deathAfterSec': 30 });
    const t = secondsToDie(deserialize(saved), 1, 60);
    expect(t).not.toBeNull();
    expect(t as number).toBeGreaterThan(28);
    expect(t as number).toBeLessThan(33);
    setEffectOverrides({});
    expect(secondsToDie(deserialize(saved), 1, 60)).toBeNull();
  });

  it('the level it counts from is the tuned number', () => {
    expect(secondsToDie(createSim(2, undefined, 'full'), 0.8, 45)).toBeNull();
    setEffectOverrides({ 'Death clock|deathAt': 0.75, 'Death clock|deathAfterSec': 30 });
    const t = secondsToDie(createSim(2, undefined, 'full'), 0.8, 45);
    expect(t).not.toBeNull();
    expect(t as number).toBeLessThan(33);
  });
});
