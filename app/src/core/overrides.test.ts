// The dashboard edit mode's layer: Rob's numbers swap in by the same key the dashboard carries, and are off unless something sets them.

import { afterEach, describe, expect, it } from 'vitest';
import { actionEffectKeys, cleanEffects, effectRows, senseRows } from './effect-rows.ts';
import { NEARBY, setEffectOverrides, withOverrides } from './overrides.ts';
import { tickFountainSound } from './things/fountain.ts';
import { BOREDOM, TIREDNESS } from './base.ts';
import { defaultGenome } from './genome.ts';
import { CLASSES, DRIVES } from './types.ts';
import { KIND_DEFS, affordanceFor } from './world.ts';
import { affordanceFor as inPlay } from './things/affordance.ts';
import { createSim, restShare, step, whyNoSleep } from './sim.ts';
import { applyEffect } from './effects.ts';
import type { KindName, WorldObject } from './types.ts';

afterEach(() => setEffectOverrides({}));

const ball = { kind: 'ball', cls: CLASSES.indexOf(KIND_DEFS.ball.classFor('')), state: '' } as WorldObject;

describe('effect overrides', () => {
  it('the page lists each effect once, and every row has a key', () => {
    const rows = effectRows();
    expect(rows.length).toBeGreaterThan(100);
    expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
  });

  it('with none set, the affordance is the game\'s own object', () => {
    const a = affordanceFor(defaultGenome(), 'hit', ball);
    expect(withOverrides(a, 'ball', '', 'hit')).toBe(a);
  });

  it('swaps in one number and leaves the rest', () => {
    const g = defaultGenome();
    const a = affordanceFor(g, 'hit', ball)!;
    const key = 'Ball|whacked the ball|boredom|drives';
    expect(effectRows().some((r) => r.key === key)).toBe(true);
    setEffectOverrides({ [key]: -0.9 });
    const b = withOverrides(a, 'ball', '', 'hit')!;
    expect(b.drives?.boredom).toBe(-0.9);
    expect(b.drives?.distress).toBe(a.drives?.distress);
    expect(a.drives?.boredom).toBe(-0.2);
  });

  it('save accepts known keys in range, and nothing else', () => {
    const key = effectRows()[0].key;
    expect(cleanEffects({ [key]: 0.5 })).toEqual({ [key]: 0.5 });
    expect(() => cleanEffects({ nope: 0.5 })).toThrow();
    expect(() => cleanEffects({ [key]: 5 })).toThrow();
    expect(() => cleanEffects({ [key]: Number.NaN })).toThrow();
    expect(() => cleanEffects({ [key]: '0.5' })).toThrow();
  });

  it('a feeling the action doesn\'t have yet can be set: in the go for a one-off, a second for something that lasts', () => {
    const g = defaultGenome();
    const hit = affordanceFor(g, 'hit', ball)!;
    expect(hit.drives?.loneliness).toBeUndefined();
    const oneOff = 'Ball|whacked the ball|loneliness|drives';
    expect(actionEffectKeys().get(oneOff)).toBe(0);
    setEffectOverrides({ [oneOff]: -0.3 });
    const b = withOverrides(hit, 'ball', '', 'hit')!;
    expect(b.drives?.loneliness).toBe(-0.3);
    expect(b.drives?.boredom).toBe(hit.drives?.boredom);
    expect(b.drivesPerSec).toBeUndefined();

    const bed = { kind: 'bed', cls: CLASSES.indexOf(KIND_DEFS.bed.classFor('')), state: '' } as WorldObject;
    const sleep = affordanceFor(g, 'sleep', bed)!;
    expect(sleep.drivesPerSec).toBeTruthy();
    expect(sleep.drives).toBeUndefined();
    const lasting = 'Bed|slept on the bed|boredom|drivesPerSec';
    expect(actionEffectKeys().has(lasting)).toBe(true);
    setEffectOverrides({ [lasting]: -0.02 });
    const c = withOverrides(sleep, 'bed', '', 'sleep')!;
    expect(c.drivesPerSec?.boredom).toBe(-0.02);
    expect(c.drivesPerSec?.tiredness).toBe(sleep.drivesPerSec?.tiredness);
    expect(c.drives).toBeUndefined();
  });

  it('a feeling set on an action with neither field goes in the go', () => {
    const nothing = { note: 'poked it' } as Parameters<typeof withOverrides>[0];
    setEffectOverrides({ 'Ball|poked it|fear|drives': 0.1 });
    expect(withOverrides(nothing, 'ball', '', 'push')!.drives).toEqual({ fear: 0.1 });
  });

  it('changes in play: the new feeling moves when the critter does it', () => {
    const s = createSim(1, defaultGenome(), 'full');
    const me = s.critters[0];
    const obj = s.objects.find((o) => o.kind === 'ball')!;
    const d = DRIVES.indexOf('loneliness');
    setEffectOverrides({ 'Ball|whacked the ball|loneliness|drives': -0.4 });
    me.chem.drives[d] = 0.8;
    applyEffect(s, me, 'hit', obj, inPlay(s, me, 'hit', obj)!, []);
    expect(me.chem.drives[d]).toBeLessThan(0.5);
    setEffectOverrides({});
    me.chem.drives[d] = 0.8;
    applyEffect(s, me, 'hit', obj, inPlay(s, me, 'hit', obj)!, []);
    expect(me.chem.drives[d]).toBeGreaterThan(0.75);
  });

  it('0 means none: the feeling is taken out, and an action that eased only that isn\'t judged as easing nothing', () => {
    const g = defaultGenome();
    const hit = affordanceFor(g, 'hit', ball)!;
    setEffectOverrides({ 'Ball|whacked the ball|boredom|drives': 0 });
    const b = withOverrides(hit, 'ball', '', 'hit')!;
    expect('boredom' in (b.drives ?? {})).toBe(false);
    expect(b.drives?.distress).toBe(hit.drives?.distress);

    const apple = { kind: 'food', cls: CLASSES.indexOf(KIND_DEFS.food.classFor('')), state: '' } as WorldObject;
    const eat = affordanceFor(g, 'eat', apple)!;
    expect(eat.ifNoRelief).toBeTruthy();
    const eased = Object.entries(eat.drives ?? {}).filter(([, v]) => v < 0).map(([d]) => d);
    expect(eased.length).toBeGreaterThan(0);
    setEffectOverrides(Object.fromEntries(eased.map((d) => [`Apple|${eat.note}|${d}|drives`, 0])));
    const none = withOverrides(eat, 'food', '', 'eat')!;
    expect(Object.values(none.drives ?? {}).some((v) => v < 0)).toBe(false);
    expect(none.ifNoRelief).toBeUndefined();
  });

  it('save accepts a new-feeling key, and still refuses unknown ones', () => {
    const key = 'Ball|whacked the ball|loneliness|drives';
    expect(effectRows().some((r) => r.key === key)).toBe(false);
    expect(cleanEffects({ [key]: -0.3 })).toEqual({ [key]: -0.3 });
    expect(() => cleanEffects({ 'Ball|whacked the ball|loneliness|drivesPerSec': -0.3 })).toThrow();
    expect(() => cleanEffects({ 'Ball|whacked the ball|nonsense|drives': 0.3 })).toThrow();
    expect(() => cleanEffects({ [key]: 3 })).toThrow();
  });

  it('every action of every thing has all seven feelings as keys', () => {
    const keys = actionEffectKeys();
    for (const d of ['hunger', 'tiredness', 'boredom', 'loneliness', 'distress', 'pain', 'fear']) expect(keys.has(`Ball|whacked the ball|${d}|drives`)).toBe(true);
    for (const r of effectRows().filter((x) => x.field === 'drives' || x.field === 'drivesPerSec')) expect(keys.has(r.key)).toBe(true);
  });
});

describe('what a thing gives off (senses)', () => {
  // A full room, a thing switched on, the critter at x; the thing placed `gap` steps away from it.
  const setup = (kind: KindName, gap: number) => {
    const s = createSim(1, undefined, 'full');
    const o = s.objects.find((x) => x.kind === kind)!;
    step(s, [{ type: 'toggle', id: o.id }]);
    const me = s.critters[0];
    me.genome.body.sleepNeedsQuiet = Math.max(me.genome.body.sleepNeedsQuiet, 1);
    o.x = me.pet.x + gap;
    return { s, me, o };
  };

  it("a lamp's range changes where it will nod off, and the page lists the row", () => {
    expect(senseRows().some((r) => r.key === 'Lava lamp|light|range' && r.given === 35)).toBe(true);
    const { s, me } = setup('lamp', 50); // beyond 35 steps
    expect(whyNoSleep(s, me, me.pet.x)).not.toBe('lamp');
    setEffectOverrides({ 'Lava lamp|light|range': 60 });
    expect(whyNoSleep(s, me, me.pet.x)).toBe('lamp');
    setEffectOverrides({ 'Lava lamp|light|range': 10 });
    s.objects.find((x) => x.kind === 'lamp')!.x = me.pet.x + 20;
    expect(whyNoSleep(s, me, me.pet.x)).not.toBe('lamp');
  });

  it("a lamp's rest share changes how fast tiredness eases there", () => {
    const { s, me } = setup('lamp', 10);
    expect(restShare(s, me)).toBeCloseTo(me.genome.world.lampSleepShare);
    setEffectOverrides({ 'Lava lamp|light|restShare': 0.8 });
    expect(restShare(s, me)).toBeCloseTo(0.8);
  });

  it("a jambox's keep-awake distance changes the keep-awake zone", () => {
    const { s, me } = setup('jambox', 45); // beyond jamNearRange 30
    expect(whyNoSleep(s, me, me.pet.x)).not.toBe('jambox');
    setEffectOverrides({ 'Jambox|sound|keepsAwake': 60 });
    expect(whyNoSleep(s, me, me.pet.x)).toBe('jambox');
  });

  it("the save refuses numbers out of range and keys the game doesn't have", () => {
    expect(cleanEffects({ 'Lava lamp|light|range': 230, 'Lava lamp|light|restShare': 1 })).toEqual({ 'Lava lamp|light|range': 230, 'Lava lamp|light|restShare': 1 });
    expect(() => cleanEffects({ 'Lava lamp|light|range': 231 })).toThrow(/Out of range/);
    expect(() => cleanEffects({ 'Lava lamp|light|range': -5 })).toThrow(/Out of range/);
    expect(() => cleanEffects({ 'Lava lamp|light|restShare': 1.5 })).toThrow(/Out of range/);
    expect(() => cleanEffects({ 'Ball|light|range': 10 })).toThrow(/Not an effect/);
  });
});

describe('nearby effects', () => {
  const fountainTick = (): { tired: number; bored: number } => {
    const s = createSim(1, undefined, 'full');
    const f = s.objects.find((x) => x.kind === 'fountain')!;
    const me = s.critters[0];
    f.present = true;
    f.x = me.pet.x + 10;
    me.pet.asleep = false;
    me.chem.drives[TIREDNESS] = 0.5;
    me.chem.drives[BOREDOM] = 0.5;
    tickFountainSound(s, me);
    return { tired: me.chem.drives[TIREDNESS] - 0.5, bored: me.chem.drives[BOREDOM] - 0.5 };
  };
  const KEY = 'Fountain|hearing the fountain|tiredness|nearby';

  it('the game\'s own rows carry the key and number, and every nearby effect is a row balance.ts lists', () => {
    const rows = effectRows();
    expect(rows.find((r) => r.key === KEY)?.given).toBe(defaultGenome().world.fountainDrowsyPerSec);
    for (const [source, how] of Object.values(NEARBY)) expect(rows.some((r) => r.source === source && r.how === how), how).toBe(true);
  });

  it('a scaled fountain drowsiness is the new number, kept fading with use', () => {
    const base = fountainTick().tired;
    expect(base).toBeGreaterThan(0);
    setEffectOverrides({ [KEY]: defaultGenome().world.fountainDrowsyPerSec * 3 });
    expect(fountainTick().tired).toBeCloseTo(base * 3, 8);
  });

  it('a feeling added to a nearby effect works while it acts, and 0 takes a feeling away', () => {
    expect(fountainTick().bored).toBe(0);
    setEffectOverrides({ 'Fountain|hearing the fountain|boredom|nearby': -0.01 });
    expect(fountainTick().bored).toBeLessThan(0);
    setEffectOverrides({ [KEY]: 0 });
    expect(fountainTick().tired).toBe(0);
  });

  it('the fountain\'s distance is editable', () => {
    expect(senseRows().find((r) => r.key === 'Fountain|nearby|range')?.given).toBe(defaultGenome().world.fountainSoundRange);
    const s = createSim(1, undefined, 'full');
    const f = s.objects.find((x) => x.kind === 'fountain')!;
    const me = s.critters[0];
    f.present = true;
    f.x = me.pet.x + 50;
    me.pet.asleep = false;
    me.chem.drives[TIREDNESS] = 0.5;
    tickFountainSound(s, me);
    expect(me.chem.drives[TIREDNESS]).toBe(0.5);
    setEffectOverrides({ 'Fountain|nearby|range': 60 });
    tickFountainSound(s, me);
    expect(me.chem.drives[TIREDNESS]).toBeGreaterThan(0.5);
  });

  it('the save accepts nearby keys in range and refuses the rest', () => {
    expect(cleanEffects({ [KEY]: 0.01, 'Fountain|nearby|range': 60, 'Doll|a squeak (you press it, or it squeezes the doll)|boredom|nearby': -0.1 })[KEY]).toBe(0.01);
    expect(() => cleanEffects({ [KEY]: 5 })).toThrow(/Out of range/);
    expect(() => cleanEffects({ 'Fountain|nearby|range': 300 })).toThrow(/Out of range/);
    expect(() => cleanEffects({ 'Ball|hearing the fountain|tiredness|nearby': 0.1 })).toThrow(/Not an effect/);
  });
});
