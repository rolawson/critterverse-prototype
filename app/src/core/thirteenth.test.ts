// Thirteenth pass (11/20, Rob): more things ease upset, pointing only at what it sees, waking up, rest that rests, the
// burn lesson that spreads, the plant, the water urn, boredom in a bare view, glimmers, the lava lamp's switch, things
// that let it down, the jack's fun, and getting about tires it. And section 7's yuck lesson for "eat" (Rob's yes, 11/20).

import { describe, expect, it } from 'vitest';
import { ATT, DEC, attentionInputLabels, attentionInputs, decisionInputLabels, decisionInputs } from './brain.ts';
import { thingCard } from './describe.ts';
import { defaultGenome } from './genome.ts';
import { describeInput, inspect } from './inspect.ts';
import { asOneCritterSave, boredomPace, canDo, createSim, quietForSleep, visibility, deserialize, deserializeWithNotes, dollBeside, plantGrowRate, restShare, run, serialize, step, thingsInView, upgradeLayout } from './sim.ts';
import { feelingBalance } from './balance.ts';
import { appleInstead, dollBy, noWidening, runUntil, ticks, preH3Layout } from './testkit.ts';
import type { Critter, Layout, SimEvent, SimState } from './types.ts';
import { CLASSES, DRIVES, VERBS, currentLayout } from './types.ts';
import { CLASS_DEFS, PLANT_STAGES, ROOMS, plantFlowerMin, plantStageSec, underWindow } from './world.ts';

const D = (n: string) => DRIVES.indexOf(n as (typeof DRIVES)[number]);
const V = (n: string) => VERBS.indexOf(n as (typeof VERBS)[number]);
const C = (n: string) => CLASSES.indexOf(n as (typeof CLASSES)[number]);
const thing = (s: SimState, kind: string) => s.objects.find((o) => o.kind === kind)!;

function startDoing(s: SimState, cls: string, verb: string): void {
  s.critters[0].pet.previousAction = s.critters[0].pet.action;
  s.critters[0].pet.attention = C(cls);
  s.critters[0].pet.action = V(verb);
  s.critters[0].brain.redecideAt = -1;
  s.critters[0].pet.phase = 'approach';
  s.critters[0].pet.phaseTicks = 0;
  s.critters[0].pet.effectDone = false;
  s.critters[0].pet.actionStartedAt = s.tick;
}

function doUntilEffect(s: SimState, cls: string, verb: string, sec = 15): SimEvent[] {
  startDoing(s, cls, verb);
  const ev: SimEvent[] = [];
  runUntil(s, () => ev.some((e) => e.type === 'effect' && e.verb === verb), ticks(sec), ev);
  return ev;
}

/** A genome whose "wait" lasts a minute, so a test can keep the pet standing still and watch one thing. */
function stillGenome() {
  const g = defaultGenome();
  g.body.actSeconds.wait = 60;
  return g;
}

/** Keep the pet where it is, doing nothing (it needs `stillGenome`), so a test can watch one thing. */
function holdStill(s: SimState): void {
  s.critters[0].pet.attention = C('bed');
  s.critters[0].pet.action = V('wait');
  s.critters[0].pet.phase = 'act';
  s.critters[0].pet.phaseTicks = 0;
  s.critters[0].pet.effectDone = true;
  s.critters[0].brain.redecideAt = -1;
}

describe('more things ease upset, a little (section 2)', () => {
  it('the apple, the ball and your hand each ease upset a go, as rewards', () => {
    const g = defaultGenome();
    for (const [cls, verb, amount] of [
      ['food', 'eat', g.world.appleCalm],
      ['ball', 'push', g.world.ballCalm],
      ['ball', 'hit', g.world.ballCalm],
    ] as const) {
      const s = createSim(3, undefined, 'full');
      // (H2a: the apple put back by the soup; the full room has the loaf, whose bite calms a third as much.)
      appleInstead(s);
      s.critters[0].chem.drives[D('distress')] = 0.5;
      s.critters[0].chem.drives[D('hunger')] = 0.6;
      const before = s.critters[0].chem.drives[D('distress')];
      const ev = doUntilEffect(s, cls, verb);
      expect(ev.some((e) => e.type === 'reward' && e.source.length > 0), `${verb} ${cls}`).toBe(true);
      // (Upset climbs a little by itself above 0.3 while it walks over.)
      expect(s.critters[0].chem.drives[D('distress')], `${verb} ${cls}`).toBeLessThan(before - amount * 0.5);
    }
    const s = createSim(3, undefined, 'full');
    step(s, [{ type: 'hand', x: s.critters[0].pet.x + 3 }]);
    s.critters[0].chem.drives[D('distress')] = 0.5;
    doUntilEffect(s, 'hand', 'push');
    expect(s.critters[0].chem.drives[D('distress')]).toBeLessThan(0.5 - g.world.handCalm * 0.5);
  });

  it('resting or sleeping on the bed and watching the lava lamp ease upset a second', () => {
    const g = defaultGenome();
    const s = createSim(3, undefined, 'full');
    s.critters[0].chem.drives[D('distress')] = 0.2;
    s.critters[0].chem.drives[D('tiredness')] = 0.5;
    startDoing(s, 'bed', 'rest');
    runUntil(s, () => s.critters[0].pet.phase === 'act', ticks(10));
    const at = s.critters[0].chem.drives[D('distress')];
    run(s, ticks(2));
    expect(s.critters[0].chem.drives[D('distress')]).toBeCloseTo(at - 2 * g.world.bedCalmPerSec, 3);
  });

  it('a pat eases upset quietly, and the candle’s glow does too', () => {
    const g = defaultGenome();
    const s = createSim(3, stillGenome(), 'full');
    // (BT: a pat soothes no lower than the teaching floor, so this starts above it: 0.5, was 0.2.)
    s.critters[0].chem.drives[D('distress')] = 0.5;
    holdStill(s);
    step(s, [{ type: 'pat' }]);
    expect(s.critters[0].chem.drives[D('distress')]).toBeCloseTo(0.5 - g.chem.patUpsetRelief, 3);
    // In the glow: within its light, past where it keeps it awake.
    const t = createSim(3, stillGenome(), 'full');
    const candle = thing(t, 'candle');
    step(t, [{ type: 'toggle', id: candle.id }]);
    t.critters[0].pet.x = candle.x - 20;
    t.critters[0].chem.drives[D('distress')] = 0.2;
    holdStill(t);
    run(t, ticks(10));
    expect(t.critters[0].chem.drives[D('distress')]).toBeCloseTo(0.2 - 10 * g.world.candleGlowCalmPerSec, 3);
  });
});

describe('pointing only at what it can see (section 3)', () => {
  it('a tap on a thing out of its sight points at nothing, takes back an earlier point, and says so', () => {
    const s = preH3Layout(createSim(2, undefined, 'full'));
    s.critters[0].pet.x = thing(s, 'bed').x;
    const near = C('doll');
    step(s, [{ type: 'point', cls: near }]);
    expect(s.critters[0].brain.pointed[near]).toBeGreaterThan(0.9);
    const far = thing(s, 'jambox');
    const ev = step(s, [{ type: 'point', cls: far.cls }]);
    expect(s.critters[0].brain.pointed.every((p) => p === 0)).toBe(true);
    expect(ev.some((e) => e.type === 'unseen' && e.kind === 'jambox')).toBe(true);
    // Its button still works from anywhere.
    step(s, [{ type: 'toggle', id: far.id }]);
    expect(far.state).toBe('playing');
  });

  it('from the platform it sees the whole room, so a tap anywhere points', () => {
    const s = createSim(2, undefined, 'full');
    const platform = thing(s, 'platform');
    s.critters[0].pet.perch = platform.id;
    s.critters[0].pet.x = platform.x;
    step(s, [{ type: 'point', cls: C('bed') }]);
    expect(s.critters[0].brain.pointed[C("bed")]).toBeGreaterThan(0.9);
  });
});

/** A pet fast asleep on the bed, tired enough to sleep a good while. */
function asleepOnBed(seed: number, g = defaultGenome()): SimState {
  const s = createSim(seed, g, 'full');
  s.critters[0].chem.drives[D('tiredness')] = 0.9;
  startDoing(s, 'bed', 'sleep');
  runUntil(s, () => s.critters[0].pet.asleep, ticks(20));
  return s;
}

describe('waking up (section 4)', () => {
  it('one pat doesn’t wake it; three within five seconds do, and each eases tiredness', () => {
    const s = asleepOnBed(5);
    expect(s.critters[0].pet.asleep).toBe(true);
    const t0 = s.critters[0].chem.drives[D('tiredness')];
    step(s, [{ type: 'pat' }]);
    run(s, ticks(1));
    expect(s.critters[0].pet.asleep).toBe(true);
    expect(s.critters[0].chem.drives[D('tiredness')]).toBeLessThan(t0 - 0.05);
    // A second pat long after the first: still asleep.
    run(s, ticks(6));
    step(s, [{ type: 'pat' }]);
    run(s, ticks(1));
    expect(s.critters[0].pet.asleep).toBe(true);
    // Two more, quickly: three within five seconds.
    step(s, [{ type: 'pat' }]);
    run(s, ticks(1));
    const ev = step(s, [{ type: 'pat' }]);
    expect(ev.some((e) => e.type === 'sleep' && !e.asleep && e.by === 'you')).toBe(true);
    expect(s.critters[0].pet.asleep).toBe(false);
  });

  it('the jambox turned on within its sight wakes it; out of its sight it doesn’t', () => {
    const s = asleepOnBed(5);
    const box = thing(s, 'jambox');
    step(s, [{ type: 'toggle', id: box.id }]);
    expect(s.critters[0].pet.asleep).toBe(true);
    step(s, [{ type: 'toggle', id: box.id }]);
    step(s, [{ type: 'move', id: box.id, x: s.critters[0].pet.x + 30 }]);
    const ev = step(s, [{ type: 'toggle', id: box.id }]);
    expect(ev.some((e) => e.type === 'sleep' && !e.asleep)).toBe(true);
  });

  it('the doll squeezed wakes it, and the squeak’s fright clears tiredness', () => {
    const s = asleepOnBed(5);
    const t0 = s.critters[0].chem.drives[D('tiredness')];
    dollBy(s);
    const ev = step(s, [{ type: 'toggle', id: thing(s, 'doll').id }]);
    expect(ev.some((e) => e.type === 'sleep' && !e.asleep)).toBe(true);
    const g = defaultGenome().world;
    expect(s.critters[0].chem.drives[D('tiredness')]).toBeLessThan(t0 - g.squeakWakes - 0.8 * g.squeakFright * g.frightWakes);
  });

  it('a lit candle nearby spoils sleep: half the rate, and the sleep lasts no longer', () => {
    const g = defaultGenome();
    const a = asleepOnBed(5);
    const b = asleepOnBed(5);
    const candle = thing(b, 'candle');
    step(b, [{ type: 'move', id: candle.id, x: b.critters[0].pet.x + 5 }, { type: 'toggle', id: candle.id }]);
    run(a, 1);
    expect(restShare(b, b.critters[0])).toBe(g.world.candleSleepShare);
    expect(b.critters[0].pet.wakeAt).toBe(a.critters[0].pet.wakeAt);
    const ta = a.critters[0].chem.drives[D('tiredness')];
    const tb = b.critters[0].chem.drives[D('tiredness')];
    run(a, ticks(5));
    run(b, ticks(5));
    const eased = (ta - a.critters[0].chem.drives[D('tiredness')]);
    const easedLit = (tb - b.critters[0].chem.drives[D('tiredness')]);
    expect(easedLit).toBeLessThan(eased * 0.6);
    expect(easedLit).toBeGreaterThan(eased * 0.3);
  });
});

describe('rest and sleep rest it more (section 5)', () => {
  it('sleeping on the bed with the doll beside it is the best sleep, and a shorter one', () => {
    const g = defaultGenome();
    const plain = asleepOnBed(6);
    const s = preH3Layout(createSim(6, undefined, 'full'));
    const bed = thing(s, 'bed');
    step(s, [{ type: 'move', id: thing(s, 'doll').id, x: bed.x + 4 }]);
    s.critters[0].chem.drives[D('tiredness')] = 0.9;
    startDoing(s, 'bed', 'sleep');
    runUntil(s, () => s.critters[0].pet.asleep, ticks(20));
    expect(dollBeside(s, s.critters[0])).toBe(true);
    const t = s.critters[0].chem.drives[D('tiredness')];
    run(s, ticks(2));
    expect(t - s.critters[0].chem.drives[D('tiredness')]).toBeCloseTo(2 * g.world.sleepBedDollPerSec, 2);
    expect(s.critters[0].pet.wakeAt - s.tick).toBeLessThanOrEqual(plain.critters[0].pet.wakeAt - plain.tick);
  });

  it('the new rates, in order: bed with the doll, bed, by the doll, anywhere else; rest in bed, rest anywhere', () => {
    const w = defaultGenome().world;
    expect(w.sleepBedDollPerSec).toBeGreaterThan(w.sleepBedPerSec);
    expect(w.sleepBedPerSec).toBeGreaterThan(w.sleepDollPerSec);
    expect(w.sleepDollPerSec).toBeGreaterThan(w.sleepFloorPerSec);
    expect(w.sleepFloorPerSec).toBeGreaterThanOrEqual(w.bedRestPerSec);
    expect(w.bedRestPerSec).toBeGreaterThan(w.floorRestPerSec);
    // The jambox's tiredness relief stays below the bed's.
    expect(w.jamTiredPerSec).toBeLessThan(w.sleepBedPerSec);
  });

  it('a fright clears tiredness quietly: the jack’s pop', () => {
    const g = defaultGenome();
    const s = createSim(4, undefined, 'full');
    s.critters[0].chem.drives[D('tiredness')] = 0.7;
    s.critters[0].chem.drives[D('fear')] = 0;
    doUntilEffect(s, 'jack', 'push');
    expect(s.critters[0].chem.drives[D('tiredness')]).toBeLessThan(0.7 - g.world.jackFright * g.world.frightWakes + 0.05);
  });

  it('a pet saved by the twelfth-pass build sleeps at today’s rates, with no pats counted', () => {
    const s = createSim(4, undefined, 'full');
    const old = asOneCritterSave(s);
    old.version = 11;
    delete old.pet.patsAsleep;
    old.genome.world.sleepBedPerSec = 0.03;
    const loaded = deserialize(JSON.stringify(old));
    expect(loaded.version).toBe(20);
    expect(loaded.critters[0].pet.patsAsleep).toEqual([]);
    expect(loaded.critters[0].genome.world.sleepBedPerSec).toBe(defaultGenome().world.sleepBedPerSec);
  });
});

describe('learning to leave the lit candle alone (section 6)', () => {
  const weight = (s: SimState, input: number, verb: string): number => s.critters[0].brain.decision.inhFast[input * VERBS.length + V(verb)];
  const burn = (spread: number) => {
    const g = defaultGenome();
    g.brain.painSpreads = spread;
    const s = createSim(7, g, 'full');
    const candle = thing(s, 'candle');
    step(s, [{ type: 'toggle', id: candle.id }]);
    s.critters[0].chem.drives[D('hunger')] = 0.5;
    const lit = C('lit candle');
    const before = { see: weight(s, DEC.see + lit, 'eat'), pair: weight(s, DEC.pair + D('hunger') * CLASSES.length + lit, 'grab'), ball: weight(s, DEC.see + C('ball'), 'eat'), bias: weight(s, DEC.bias, 'eat') };
    doUntilEffect(s, 'lit candle', 'push');
    return { s, lit, before };
  };

  it('a burn from pushing it holds back biting and grabbing it too, but not biting anything else', () => {
    const { s, lit, before } = burn(1);
    expect(weight(s, DEC.see + lit, 'eat')).toBeGreaterThan(before.see + 0.1);
    expect(weight(s, DEC.pair + D('hunger') * CLASSES.length + lit, 'grab')).toBeGreaterThan(before.pair + 0.05);
    expect(weight(s, DEC.see + C('ball'), 'eat')).toBeCloseTo(before.ball, 6);
    expect(weight(s, DEC.bias, 'eat')).toBeCloseTo(before.bias, 1);
    // Nor the unlit candle, which it tells apart.
    expect(weight(s, DEC.see + C('candle'), 'eat')).toBeCloseTo(0, 6);
  });

  it('with painSpreads 0 the lesson stays with the one action, as before', () => {
    const { s, lit, before } = burn(0);
    expect(weight(s, DEC.see + lit, 'eat')).toBeCloseTo(before.see, 6);
  });
});

/** Put the plant at a stage (the class follows: "plant in flower" only in flower). */
function plantAt(s: SimState, stage: string): SimState['objects'][number] {
  const p = thing(s, 'plant');
  p.state = stage;
  p.cls = C(stage === 'flower' ? 'plant in flower' : 'plant');
  return p;
}

/** The critter puts down what it is holding, here, by itself (the "drop" action). */
function critterPutsDown(s: SimState, kind: string, x: number): SimEvent[] {
  const o = thing(s, kind);
  s.critters[0].pet.x = x;
  s.critters[0].pet.perch = -1;
  s.critters[0].pet.holding = o.id;
  o.x = x;
  o.on = -1;
  return doUntilEffect(s, CLASSES[o.cls], 'drop', 5);
}

describe('a plant that grows (section 8)', () => {
  it('five stages, each half again as long as the one before: about 16 minutes from sprout to flower', () => {
    const g = defaultGenome();
    expect([...PLANT_STAGES]).toEqual(['sprout', 'seedling', 'leafy', 'bud', 'flower']);
    expect([0, 1, 2, 3].map((i) => plantStageSec(g, i) / 60)).toEqual([2, 3, 4.5, 6.75]);
    expect(plantFlowerMin(g)).toBeCloseTo(16.25, 5);
    const s = createSim(2, undefined, 'full');
    expect(thing(s, 'plant').state).toBe('sprout');
  });

  it('the windows are part of the room; the plant starts a short drag from one, and grows twice as fast under one', () => {
    expect(ROOMS.full.windows).toEqual([[42, 58], [116, 133], [191, 205]]);
    const s = preH3Layout(createSim(2, stillGenome(), 'full'));
    const plant = thing(s, 'plant');
    expect(underWindow('full', plant.x)).toBe(-1);
    const nearest = Math.min(...ROOMS.full.windows.map(([a, b]) => Math.min(Math.abs(plant.x - a), Math.abs(plant.x - b))));
    expect(nearest).toBeLessThanOrEqual(25);
    expect(plantGrowRate(s, plant)).toBe(1);
    plant.x = 120;
    expect(plantGrowRate(s, plant)).toBe(2);
    // Under the window, the first stage (2 minutes) takes one.
    holdStill(s);
    run(s, ticks(58));
    expect(plant.state).toBe('sprout');
    const ev = run(s, ticks(4));
    expect(plant.state).toBe('seedling');
    expect(ev.some((e) => e.type === 'grew' && e.stage === 'seedling')).toBe(true);
  });

  it('looking at it eases upset and loneliness, more the bigger it is; in flower it catches the eye a little', () => {
    const g = defaultGenome();
    const look = (cls: 'plant' | 'plant in flower', stage: string) => {
      const a = CLASS_DEFS[cls].affordances.look;
      return (typeof a === 'function' ? a(g, stage) : a)!.drivesPerSec!;
    };
    const upset = ['sprout', 'seedling', 'leafy', 'bud'].map((st) => look('plant', st).distress!);
    expect(upset.map((v) => Math.round(v * 1000) / 1000)).toEqual([-0.003, -0.006, -0.009, -0.012]);
    // (Company: 0.08 a second in flower since 11/21, was 0.01. Rob: company it can find alone.)
    const company = defaultGenome().world.plantLookCompanyPerSec;
    expect(look('plant', 'sprout').loneliness).toBeCloseTo(-company * 0.2, 6);
    expect(look('plant in flower', 'flower').distress).toBeCloseTo(-0.015, 6);
    expect(look('plant in flower', 'flower').loneliness).toBeCloseTo(-company, 6);
    // (Its colour catches the eye; a plant not in flower gives off nothing: its `senses`, 11/21.)
    expect(CLASS_DEFS['plant in flower'].senses?.colour?.(g)).toBe(0.08);
    expect(CLASS_DEFS.plant.senses).toBeUndefined();
  });

  it('eaten while low, the flower eases each low feeling at once (a reward), then cures it for a minute, and the plant is cut back', () => {
    // (Seed 3, was 2: since H1 seed 2 walks over to the soup by the cauldron and knocks it over within the 20 s, which
    // upsets it more than the cure eases. Seeds 3 to 8 pass but 7.)
    const s = createSim(3, undefined, 'full');
    const plant = plantAt(s, 'flower');
    s.critters[0].pet.x = plant.x + 3;
    s.critters[0].chem.drives[D('distress')] = 0.95;
    s.critters[0].pet.low[D('distress')] = 1;
    const ev = doUntilEffect(s, 'plant in flower', 'eat');
    expect(ev.some((e) => e.type === 'effect' && e.note.includes('feels better'))).toBe(true);
    expect(ev.some((e) => e.type === 'reward')).toBe(true);
    expect(plant.state).toBe('sprout');
    expect(CLASSES[plant.cls]).toBe('plant');
    const afterBite = s.critters[0].chem.drives[D('distress')];
    expect(afterBite).toBeLessThan(0.95 - 0.04);
    expect(s.critters[0].pet.cureUntil).toBeGreaterThan(s.tick);
    // The cure runs on quietly: about 0.01 a second, no lower than 0.6.
    const quiet: SimEvent[] = [];
    for (let i = 0; i < ticks(20); i++) quiet.push(...step(s));
    expect(s.critters[0].chem.drives[D('distress')]).toBeLessThan(afterBite - 0.12);
    run(s, ticks(45));
    expect(s.critters[0].pet.cureUntil).toBe(-1);
  });

  it('eaten while well, the flower is bitter (upset +0.04), and the plant is cut back anyway', () => {
    const s = createSim(2, undefined, 'full');
    const plant = plantAt(s, 'flower');
    s.critters[0].pet.x = plant.x + 3;
    s.critters[0].chem.drives[D('distress')] = 0.1;
    const ev = doUntilEffect(s, 'plant in flower', 'eat');
    expect(ev.some((e) => e.type === 'effect' && e.note.includes('bitter'))).toBe(true);
    expect(ev.some((e) => e.type === 'punishment')).toBe(true);
    expect(plant.state).toBe('sprout');
    expect(s.critters[0].pet.cureUntil).toBe(-1);
  });

  it('bitten before it flowers, it is leafy and bitter, and the plant is not harmed', () => {
    const s = createSim(2, undefined, 'full');
    const plant = plantAt(s, 'leafy');
    s.critters[0].pet.x = plant.x + 3;
    s.critters[0].chem.drives[D('distress')] = 0.1;
    const ev = doUntilEffect(s, 'plant', 'eat');
    expect(ev.some((e) => e.type === 'effect' && e.note.includes('bit the plant'))).toBe(true);
    expect(plant.state).toBe('leafy');
  });

  it('the critter can push the pot about but not pick it up', () => {
    const s = createSim(2, undefined, 'full');
    const plant = thing(s, 'plant');
    s.critters[0].pet.x = plant.x + 3;
    s.critters[0].pet.attention = plant.cls;
    expect(canDo(s, s.critters[0], V('push'))).toBe(true);
    expect(canDo(s, s.critters[0], V('grab'))).toBe(false);
    expect(canDo(s, s.critters[0], V('carry'))).toBe(false);
    const was = plant.x;
    doUntilEffect(s, 'plant', 'push');
    expect(plant.x).not.toBe(was);
  });
});

describe('a glass urn of water (section 9)', () => {
  // (H2b, TE18: tepid water only fills, with its small calm; cold water eases tiredness too, and warm tires it a little.
  // The urn starts tepid, as the fountain's water is.)
  it('a drink eases hunger, upset and fright (cold water tiredness too), and uses one of its three drinks', () => {
    const g = defaultGenome();
    const s = createSim(2, undefined, 'full');
    const urn = thing(s, 'urn');
    expect(s.urn.drinks).toBe(3);
    s.critters[0].pet.x = urn.x + 3;
    for (const d of ['hunger', 'tiredness', 'distress', 'fear']) s.critters[0].chem.drives[D(d)] = 0.7;
    const ev = doUntilEffect(s, 'water', 'eat');
    expect(ev.some((e) => e.type === 'effect' && e.note === 'drank the water')).toBe(true);
    expect(s.critters[0].chem.drives[D('hunger')]).toBeLessThan(0.7 - g.world.waterFill + 0.03);
    expect(s.critters[0].chem.drives[D('tiredness')]).toBeGreaterThan(0.7 - 0.05);
    expect(s.critters[0].chem.drives[D('distress')]).toBeLessThan(0.7 - g.world.waterCalm + 0.01);
    expect(s.urn.drinks).toBe(2);
    // Cold, it refreshes as all water did before H2b.
    urn.temp = 0.1;
    s.critters[0].chem.drives[D('hunger')] = 0.7;
    const cold = doUntilEffect(s, 'water', 'eat');
    expect(cold.some((e) => e.type === 'effect' && e.note === 'drank the cold water (refreshing)')).toBe(true);
    expect(s.critters[0].chem.drives[D('tiredness')]).toBeLessThan(0.7 - g.world.waterRefresh + 0.05);
    s.urn.drinks = 2;
    // Two more drinks empty it; it is the empty urn to the brain then, and stays so.
    for (let i = 0; i < 2; i++) {
      s.critters[0].chem.drives[D('hunger')] = 0.7;
      doUntilEffect(s, 'water', 'eat');
    }
    expect(s.urn.drinks).toBe(0);
    expect(urn.state).toBe('empty');
    expect(CLASSES[urn.cls]).toBe('empty urn');
    run(s, ticks(30));
    expect(urn.state).toBe('empty');
  });

  it('refilled with its button whenever it isn’t full', () => {
    const s = createSim(2, undefined, 'full');
    const urn = thing(s, 'urn');
    expect(step(s, [{ type: 'toggle', id: urn.id }]).some((e) => e.type === 'toggled')).toBe(false);
    s.urn.drinks = 1;
    const ev = step(s, [{ type: 'toggle', id: urn.id }]);
    expect(ev.some((e) => e.type === 'toggled' && e.kind === 'urn')).toBe(true);
    expect(s.urn.drinks).toBe(3);
    expect(urn.state).toBe('full');
  });

  it('knocked over, it spills it all, with no upset', () => {
    const s = createSim(2, undefined, 'full');
    const urn = thing(s, 'urn');
    s.critters[0].pet.x = urn.x + 3;
    s.critters[0].chem.drives[D('distress')] = 0.1;
    const ev = doUntilEffect(s, 'water', 'hit');
    expect(s.urn.drinks).toBe(0);
    expect(urn.state).toBe('empty');
    expect(ev.some((e) => e.type === 'punishment')).toBe(false);
  });

  it('dragged by the plant, it waters it: twice as fast for 5 minutes; watering again restarts the 5 minutes', () => {
    const s = preH3Layout(createSim(2, stillGenome(), 'full'));
    holdStill(s);
    const urn = thing(s, 'urn');
    const plant = thing(s, 'plant');
    const ev = step(s, [{ type: 'move', id: urn.id, x: plant.x + 4 }]);
    expect(ev.some((e) => e.type === 'watered' && e.by === 'you')).toBe(true);
    expect(ev.some((e) => e.type === 'glimmer' && e.pair === 'water and plant' && e.paid === 0)).toBe(true);
    expect(s.urn.drinks).toBe(2);
    expect(plantGrowRate(s, plant)).toBe(2);
    expect(s.plant.wateredUntil - s.tick).toBe(ticks(300) - 1);
    run(s, ticks(100));
    step(s, [{ type: 'move', id: urn.id, x: plant.x - 4 }]);
    expect(s.plant.wateredUntil - s.tick).toBe(ticks(300) - 1);
    // Out of reach, it waters nothing; empty, it waters nothing.
    const far = step(s, [{ type: 'move', id: urn.id, x: plant.x + 30 }]);
    expect(far.some((e) => e.type === 'watered')).toBe(false);
    s.urn.drinks = 0;
    urn.state = 'empty';
    urn.cls = C('empty urn');
    expect(step(s, [{ type: 'move', id: urn.id, x: plant.x + 4 }]).some((e) => e.type === 'watered')).toBe(false);
  });

  it('it can be picked up and carried; thrown, it spills where it lands', () => {
    const s = createSim(2, undefined, 'full');
    const urn = thing(s, 'urn');
    s.critters[0].pet.x = urn.x + 3;
    doUntilEffect(s, 'water', 'grab');
    expect(s.critters[0].pet.holding).toBe(urn.id);
    const ev = doUntilEffect(s, 'water', 'throw');
    expect(ev.some((e) => e.type === 'thrown' && e.kind === 'urn')).toBe(true);
    expect(s.urn.drinks).toBe(3);
    // It spills once it lands and stops rolling, or when it is picked up while it still rolls.
    runUntil(s, () => urn.vx === 0 || s.critters[0].pet.holding === urn.id, ticks(10));
    if (urn.vx !== 0) step(s, [{ type: 'hold', id: urn.id, x: urn.x }]);
    else step(s);
    expect(s.urn.drinks).toBe(0);
    expect(urn.state).toBe('empty');
  });
});

describe('glimmers: things that go together (section 11)', () => {
  it('the critter putting the doll by the bed pays boredom 0.1 at once; then not again until they’ve been apart 2 minutes', () => {
    const g = defaultGenome();
    const s = createSim(2, undefined, 'full');
    const bed = thing(s, 'bed');
    s.critters[0].chem.drives[D('boredom')] = 0.5;
    const ev = critterPutsDown(s, 'doll', bed.x + 4);
    const shine = ev.find((e) => e.type === 'glimmer');
    expect(shine).toMatchObject({ pair: 'doll and bed', by: 'it' });
    expect(shine && shine.type === 'glimmer' && shine.paid).toBeCloseTo(g.world.glimmerPay, 5);
    expect(ev.some((e) => e.type === 'reward' && e.source === 'a glimmer')).toBe(true);
    expect(s.glimmer.shows.length).toBe(1);
    // At once again: nothing.
    const again = critterPutsDown(s, 'doll', bed.x + 2);
    expect(again.some((e) => e.type === 'glimmer')).toBe(false);
    // Apart for 2 minutes, it is ready again, and pays a little less (it got used to it, and forgot some).
    thing(s, 'doll').x = bed.x + 40;
    s.critters[0].pet.holding = -1;
    holdStill(s);
    for (let i = 0; i < ticks(125); i++) {
      thing(s, 'doll').x = bed.x + 40;
      step(s);
    }
    expect(s.glimmer.dollBedArmed).toBe(true);
    s.critters[0].chem.drives[D('boredom')] = 0.5;
    const later = critterPutsDown(s, 'doll', bed.x + 4).find((e) => e.type === 'glimmer');
    const paid = later && later.type === 'glimmer' ? later.paid : 0;
    expect(paid).toBeLessThan(g.world.glimmerPay);
    expect(paid).toBeGreaterThan(g.world.glimmerPay * g.mind.getsUsed);
  });

  it('when you make a pair, it glimmers and catches the eye but pays nothing', () => {
    const s = createSim(2, stillGenome(), 'full');
    holdStill(s);
    const bed = thing(s, 'bed');
    const doll = thing(s, 'doll');
    const ev = step(s, [{ type: 'move', id: doll.id, x: bed.x + 4 }]);
    expect(ev.some((e) => e.type === 'glimmer' && e.pair === 'doll and bed' && e.by === 'you' && e.paid === 0)).toBe(true);
    expect(ev.some((e) => e.type === 'reward')).toBe(false);
    expect(s.glimmer.dollBedArmed).toBe(true);
  });

  it('the critter watering the plant pays only when the plant wasn’t watered already', () => {
    const s = createSim(2, undefined, 'full');
    const plant = thing(s, 'plant');
    s.critters[0].chem.drives[D('boredom')] = 0.5;
    const first = critterPutsDown(s, 'urn', plant.x + 3);
    expect(first.some((e) => e.type === 'watered' && e.by === 'it')).toBe(true);
    expect(first.some((e) => e.type === 'glimmer' && e.pair === 'water and plant' && e.paid > 0)).toBe(true);
    const second = critterPutsDown(s, 'urn', plant.x + 2);
    expect(second.some((e) => e.type === 'watered')).toBe(true);
    expect(second.some((e) => e.type === 'glimmer')).toBe(false);
  });

  it('the plant under a window glimmers there for you, and pays nothing', () => {
    const s = createSim(2, stillGenome(), 'full');
    holdStill(s);
    const plant = thing(s, 'plant');
    const ev = step(s, [{ type: 'move', id: plant.id, x: 120 }]);
    expect(ev.some((e) => e.type === 'glimmer' && e.pair === 'plant and window' && e.paid === 0)).toBe(true);
    expect(s.glimmer.shows.at(-1)?.window).toBe(1);
  });

  it('with the glimmer pay at 0 it still glimmers, and pays nothing', () => {
    const g = defaultGenome();
    g.world.glimmerPay = 0;
    const s = createSim(2, g, 'full');
    const ev = critterPutsDown(s, 'doll', thing(s, 'bed').x + 4);
    expect(ev.some((e) => e.type === 'glimmer' && e.paid === 0)).toBe(true);
    expect(ev.some((e) => e.type === 'reward' && e.source === 'a glimmer')).toBe(false);
  });

  it('both layers know what it holds: "holding: X", as strong as seeing a thing', () => {
    const s = createSim(2, undefined, 'full');
    const doll = thing(s, 'doll');
    s.critters[0].pet.holding = doll.id;
    const att = attentionInputs(s, s.critters[0]);
    const dec = decisionInputs(s, s.critters[0]);
    expect(attentionInputLabels()[ATT.hold + C('doll')]).toBe('holding:doll');
    expect(decisionInputLabels()[DEC.hold + C('doll')]).toBe('holding:doll');
    expect(att[ATT.hold + C('doll')]).toBe(s.critters[0].genome.brain.seeActivity);
    expect(dec[DEC.hold + C('doll')]).toBe(s.critters[0].genome.brain.seeActivity);
    expect(att[ATT.hold + C('bed')]).toBe(0);
    expect(describeInput('holding:doll')).toContain('holding the doll');
  });
});

describe('fitting them in (sections 8, 9 and 11)', () => {
  const LAYOUT_V11: Layout = {
    ...currentLayout(),
    classes: CLASSES.filter((c) => !['plant', 'plant in flower', 'water', 'empty urn'].includes(c)),
    holds: undefined,
  };

  /** A save as the twelfth-pass build wrote it: no plant or urn, no glimmers, no "holding: X" inputs. */
  function asVersion11Save(s: SimState): string {
    const copy = JSON.parse(serialize(s)) as SimState;
    copy.objects = copy.objects.filter((o) => o.kind !== 'plant' && o.kind !== 'urn');
    upgradeLayout(copy, currentLayout(), LAYOUT_V11);
    const known = new Set<string>([...LAYOUT_V11.classes, ...LAYOUT_V11.verbs, ...LAYOUT_V11.drives, ...LAYOUT_V11.states, 'bias']);
    const names = (label: string): string[] => (label === 'bias' ? [] : label.split('+').map((p) => p.slice(p.indexOf(':') + 1)));
    copy.critters[0].genome.brain.instincts = copy.critters[0].genome.brain.instincts.filter((g) => [...names(g.input), g.output].every((n) => known.has(n)));
    const old = asOneCritterSave(copy);
    old.version = 11;
    delete old.plant;
    delete old.urn;
    delete old.glimmer;
    const pet = old.pet as Partial<Critter['pet']>;
    delete pet.patsAsleep;
    delete pet.cureUntil;
    delete pet.cureDrives;
    return JSON.stringify(old);
  }

  it('an old save gets the plant (a sprout) and the urn (full), and the brain gains the four things and the holding inputs at zero', () => {
    const s = createSim(5, undefined, 'full');
    run(s, ticks(20));
    const { state: loaded, notes } = deserializeWithNotes(asVersion11Save(s));
    expect(loaded.version).toBe(20);
    expect(notes.addedThings).toEqual(expect.arrayContaining(['plant', 'urn']));
    expect(thing(loaded, 'plant').state).toBe('sprout');
    expect(thing(loaded, 'urn').state).toBe('full');
    expect(loaded.urn.drinks).toBe(3);
    expect(Object.keys(loaded.critters[0].pet.used).filter((k) => k.startsWith('a glimmer'))).toEqual([]);
    expect(loaded.layout.holds).toBe(true);
    const labels = decisionInputLabels();
    for (let i = 0; i < labels.length; i++) {
      if (!labels[i].startsWith('holding:')) continue;
      for (let o = 0; o < VERBS.length; o++) expect(loaded.critters[0].brain.decision.excSlow[i * VERBS.length + o]).toBe(0);
    }
    // Each new thing has the usual instinct: hear its word, look at it.
    for (const c of ['plant', 'plant in flower', 'water', 'empty urn']) {
      expect(loaded.critters[0].genome.brain.instincts.some((g) => g.input === `hear:${c}` && g.output === c)).toBe(true);
    }
    // And it runs on.
    run(loaded, ticks(30));
  });

  it('both new things have info cards with their numbers', () => {
    const g = defaultGenome();
    const plant = thingCard(g, 'plant');
    const urn = thingCard(g, 'urn');
    expect(JSON.stringify(plant)).toContain('0.015');
    expect(JSON.stringify(urn)).toContain('0.38');
  });
});

describe('boredom builds faster in a bare view (section 10)', () => {
  it('seeing 10 things or more, its own rate; seeing none, twice as fast; a straight line between; asleep, its own rate', () => {
    const s = preH3Layout(createSim(2, undefined, 'full'));
    // From the middle it sees all it lives among: 12 things. (H2a: 13 when the apple was by the soup; the loaf is at the
    // far end, by the bread box.)
    s.critters[0].pet.x = 115;
    expect(thingsInView(s, s.critters[0])).toBe(12);
    expect(boredomPace(s, s.critters[0])).toBe(1);
    // By the bed it sees 6 (not the far end; since H1 the soup is out there, by the cauldron, and since H2a the loaf, by
    // the bread box; H1 alone counted 7 with the apple at 58): 1.4 times as fast.
    s.critters[0].pet.x = thing(s, 'bed').x;
    expect(thingsInView(s, s.critters[0])).toBe(6);
    expect(boredomPace(s, s.critters[0])).toBeCloseTo(1.4, 6);
    // Up on the platform, everything.
    s.critters[0].pet.perch = thing(s, 'platform').id;
    expect(boredomPace(s, s.critters[0])).toBe(1);
    s.critters[0].pet.perch = -1;
    // Asleep, as before.
    s.critters[0].pet.asleep = true;
    expect(boredomPace(s, s.critters[0])).toBe(1);
    s.critters[0].pet.asleep = false;
    // The small classic room: 3 things, 1.7 times as fast. Nothing in sight: twice.
    const c = createSim(2);
    expect(thingsInView(c, c.critters[0])).toBe(3);
    expect(boredomPace(c, c.critters[0])).toBeCloseTo(1.7, 6);
    for (const o of c.objects) o.present = false;
    expect(boredomPace(c, c.critters[0])).toBe(2);
  });

  it('it really builds that much faster, quietly (no punishment)', () => {
    const g = stillGenome();
    const rate = (room: 'full' | 'classic', x: number): number => {
      const s = createSim(2, g, room);
      s.critters[0].pet.x = x;
      holdStill(s);
      s.critters[0].chem.drives[D('boredom')] = 0.2;
      run(s, ticks(10));
      return (s.critters[0].chem.drives[D('boredom')] - 0.2) / 10;
    };
    const busy = rate('full', 115);
    const bare = rate('classic', createSim(2).critters[0].pet.x);
    expect(busy).toBeCloseTo(g.chem.drives.boredom.driftPerSec, 4);
    expect(bare / busy).toBeCloseTo(1.7, 1);
  });

  it('the balance score draws two build-up lines for Bored: a full view and a bare one', () => {
    const bored = feelingBalance().find((b) => b.feeling === 'boredom')!;
    expect(bored.curveBare?.length).toBe(bored.curve.length);
    expect(bored.lowInMinBare).toBeLessThan(bored.lowInMin);
    expect(bored.bareTimes).toBe(2);
    expect(bored.bareBusyAt).toBe(10);
    expect(feelingBalance().find((b) => b.feeling === 'hunger')!.curveBare).toBeUndefined();
  });
});

describe('the lava lamp turns on and off (section 12)', () => {
  it('a new room’s lamp starts off: no blobs, no catch, and looking at it is an ordinary look', () => {
    const g = defaultGenome();
    const s = createSim(2, undefined, 'full');
    const lamp = thing(s, 'lamp');
    expect(lamp.state).toBe('off');
    expect(CLASSES[lamp.cls]).toBe('lamp');
    expect(CLASS_DEFS.lamp.senses).toBeUndefined();
    expect(CLASS_DEFS.lamp.affordances.look).toBeUndefined();
    expect(CLASS_DEFS['glowing lamp'].senses?.light?.(g).glow).toBe(g.world.lampDrawsEye);
  });

  it('its button switches it on (catching the eye as the blobs start) and off', () => {
    const s = createSim(2, stillGenome(), 'full');
    holdStill(s);
    const lamp = thing(s, 'lamp');
    const before = visibility(s, s.critters[0], lamp);
    const ev = step(s, [{ type: 'toggle', id: lamp.id }]);
    expect(lamp.state).toBe('on');
    expect(CLASSES[lamp.cls]).toBe('glowing lamp');
    expect(ev.some((e) => e.type === 'toggled' && e.kind === 'lamp' && e.state === 'on' && e.by === 'you')).toBe(true);
    expect(visibility(s, s.critters[0], lamp) - before).toBeGreaterThan(s.critters[0].genome.world.lampOnCatch * 0.9 + s.critters[0].genome.world.lampDrawsEye * 0.9);
    step(s, [{ type: 'toggle', id: lamp.id }]);
    expect(lamp.state).toBe('off');
  });

  it('the critter switches it by pushing or hitting it, with no fun of its own', () => {
    const s = preH3Layout(createSim(2, undefined, 'full'));
    const lamp = thing(s, 'lamp');
    s.critters[0].pet.x = lamp.x + 3;
    s.critters[0].chem.drives[D('boredom')] = 0.5;
    const on = doUntilEffect(s, 'lamp', 'push');
    expect(lamp.state).toBe('on');
    expect(on.some((e) => e.type === 'toggled' && e.by === 'it')).toBe(true);
    expect(on.some((e) => e.type === 'reward' && e.source.includes('lava lamp'))).toBe(false);
    doUntilEffect(s, 'glowing lamp', 'hit');
    expect(lamp.state).toBe('off');
  });

  it('on, watching it eases boredom and upset as before', () => {
    const g = defaultGenome();
    const look = CLASS_DEFS['glowing lamp'].affordances.look;
    const a = typeof look === 'function' ? look(g) : look;
    expect(a?.drivesPerSec?.boredom).toBe(-g.world.lampLookPerSec);
    expect(a?.drivesPerSec?.distress).toBe(-g.world.lampCalmPerSec);
  });

  it('its light: things near it catch the eye more, and rest and sleep within 35 steps go at a third of the rate', () => {
    // (11/22: the lamp also widens its sight, and the eye's reach with it: set aside here, as wl.test.ts tests it.)
    const s = preH3Layout(createSim(2, noWidening(stillGenome()), 'full'));
    holdStill(s);
    const lamp = thing(s, 'lamp');
    const doll = thing(s, 'doll');
    const bed = thing(s, 'bed');
    expect(lamp.x - bed.x).toBe(31);
    s.critters[0].pet.x = bed.x;
    const dollBefore = visibility(s, s.critters[0], doll);
    expect(restShare(s, s.critters[0])).toBe(1);
    step(s, [{ type: 'toggle', id: lamp.id }]);
    const near = 1 - Math.abs(lamp.x - doll.x) / s.critters[0].genome.world.lampLightRange;
    expect(visibility(s, s.critters[0], doll) - dollBefore).toBeCloseTo(s.critters[0].genome.world.lampLightPull * near, 6);
    expect(restShare(s, s.critters[0])).toBe(s.critters[0].genome.world.lampSleepShare);
    // Out of its light, rest is as good as ever.
    s.critters[0].pet.x = lamp.x + 40;
    expect(restShare(s, s.critters[0])).toBe(1);
    // Where the candle's light and the lamp's overlap, the stronger counts (the lamp's, for rest; for the eye, the larger pull).
    const candle = thing(s, 'candle');
    candle.x = lamp.x + 5;
    candle.state = 'lit';
    candle.cls = C('lit candle');
    s.critters[0].pet.x = lamp.x + 2;
    expect(restShare(s, s.critters[0])).toBe(Math.min(s.critters[0].genome.world.lampSleepShare, s.critters[0].genome.world.candleSleepShare));
  });

  it('it doesn’t make it drowsy', () => {
    const run10 = (on: boolean): number => {
      const s = createSim(2, stillGenome(), 'full');
      const lamp = thing(s, 'lamp');
      s.critters[0].pet.x = lamp.x + 10;
      holdStill(s);
      if (on) step(s, [{ type: 'toggle', id: lamp.id }]);
      s.critters[0].chem.drives[D('tiredness')] = 0.2;
      run(s, ticks(10));
      return s.critters[0].chem.drives[D('tiredness')];
    };
    expect(run10(true)).toBeCloseTo(run10(false), 6);
  });

  it('an old save’s lamp comes in off, with a notice', () => {
    const s = createSim(4, undefined, 'full');
    const old = JSON.parse(serialize(s));
    for (const o of old.objects) if (o.kind === 'lamp') o.state = '';
    const { state, notes } = deserializeWithNotes(JSON.stringify(old));
    expect(thing(state, 'lamp').state).toBe('off');
    expect(notes.lampOff).toBe(true);
    expect(deserializeWithNotes(serialize(createSim(4, undefined, 'full'))).notes.lampOff).toBe(false);
  });
});

// (Section 13's let-down is a disappointment since 11/21, Rob: its tests are in disappointment.test.ts.)

describe('the jack-in-the-box is scary and fun, and a little company (section 14)', () => {
  function pop(s: SimState): SimEvent[] {
    const jack = thing(s, 'jack');
    jack.state = 'shut';
    jack.cls = C('jack');
    s.critters[0].pet.x = jack.x + 3;
    return doUntilEffect(s, 'jack', 'push');
  }

  it('the pop frightens and upsets it as before, and eases boredom 0.15 and loneliness 0.05', () => {
    const g = defaultGenome();
    const s = createSim(2, undefined, 'full');
    s.critters[0].chem.drives[D('boredom')] = 0.6;
    s.critters[0].chem.drives[D('loneliness')] = 0.6;
    s.critters[0].chem.drives[D('fear')] = 0;
    s.critters[0].chem.drives[D('distress')] = 0;
    pop(s);
    expect(s.critters[0].chem.drives[D('fear')]).toBeCloseTo(g.world.jackFright, 2);
    // (LK: and the fright upsets it too, by `chem.upsetWithHurt` of it.)
    expect(s.critters[0].chem.drives[D('distress')]).toBeCloseTo(g.world.jackUpset + g.chem.upsetWithHurt * g.world.jackFright, 2);
    expect(s.critters[0].chem.drives[D('boredom')]).toBeLessThan(0.6 - g.world.jackFun + 0.02);
    expect(s.critters[0].chem.drives[D('loneliness')]).toBeLessThan(0.6 - g.world.jackCompany + 0.01);
    expect(s.critters[0].pet.used['the jack popping']).toBe(1);
  });

  // (Since 11/21 by the mind's one rule: 75% a repeat, forgotten by half every 90 s. It was 80% for the jack.)
  it('it gets used to the fright and the fun: each pop 75% of the one before, half of that forgotten every 90 s', () => {
    const g = defaultGenome();
    const s = createSim(2, undefined, 'full');
    s.critters[0].chem.drives[D('fear')] = 0;
    pop(s);
    s.critters[0].chem.drives[D('fear')] = 0;
    pop(s);
    expect(s.critters[0].chem.drives[D('fear')]).toBeCloseTo(g.world.jackFright * g.mind.getsUsed, 2);
    expect(s.critters[0].pet.used['the jack popping']).toBeCloseTo(2, 1);
    // 90 seconds: half of it forgotten.
    const before = s.critters[0].pet.used['the jack popping'];
    run(s, ticks(90));
    expect(s.critters[0].pet.used['the jack popping']).toBeCloseTo(before / 2, 1);
  });

  it('boinging the open jack eases boredom 0.05 and loneliness 0.03', () => {
    const g = defaultGenome();
    const s = createSim(2, undefined, 'full');
    const jack = thing(s, 'jack');
    jack.state = 'open';
    jack.cls = C('open jack');
    s.critters[0].pet.x = jack.x + 3;
    s.critters[0].chem.drives[D('boredom')] = 0.6;
    s.critters[0].chem.drives[D('loneliness')] = 0.6;
    const ev = doUntilEffect(s, 'open jack', 'push');
    expect(ev.some((e) => e.type === 'reward')).toBe(true);
    expect(s.critters[0].chem.drives[D('boredom')]).toBeLessThan(0.6 - g.world.jackBoingFun + 0.02);
    expect(s.critters[0].chem.drives[D('loneliness')]).toBeLessThan(0.6 - g.world.jackBoingCompany + 0.01);
  });

  it('an old save isn’t used to it yet, or carries over what it was used to', () => {
    const old = JSON.parse(serialize(createSim(4, undefined, 'full')));
    delete old.critters[0].pet.used;
    expect(deserialize(JSON.stringify(old)).critters[0].pet.used['the jack popping']).toBeUndefined();
    old.critters[0].pet.jackHabit = 1.5;
    expect(deserialize(JSON.stringify(old)).critters[0].pet.used['the jack popping']).toBe(1.5);
  });
});

describe('getting about tires it (section 15)', () => {
  it('walking twice as tiring; carrying a little more on top; picking up +0.01; each jump and climb +0.03', () => {
    const g = defaultGenome();
    // (Since 11/21 the body's effort rows, through its converter: the same amounts.)
    const tire = (effort: number): number => effort * g.body.tirePerEffort;
    // (HC, 11/23: walking half of that again, and a plain jump light.)
    expect(tire(g.body.walkEffortPerUnit)).toBeCloseTo(0.0001, 10);
    expect(tire(g.body.effort.jump)).toBeCloseTo(0.0045, 10);
    expect(tire(g.body.effort.climb)).toBeCloseTo(0.03, 10);
    expect(tire(g.body.effort.grab)).toBeCloseTo(0.01, 10);
    expect(tire(g.body.carryEffortPerUnit)).toBeCloseTo(0.0001, 10);
    // Walking 20 steps, empty-pawed and then carrying.
    const walk = (holding: boolean): number => {
      const s = preH3Layout(createSim(2, stillGenome(), 'full'));
      s.critters[0].pet.x = 60;
      const ball = thing(s, 'ball');
      if (holding) s.critters[0].pet.holding = ball.id;
      s.critters[0].chem.drives[D('tiredness')] = 0.2;
      startDoing(s, 'jambox', 'come');
      const from = s.critters[0].pet.x;
      for (let i = 0; i < ticks(2); i++) step(s);
      const walked = Math.abs(s.critters[0].pet.x - from);
      return (s.critters[0].chem.drives[D('tiredness')] - 0.2 - g.chem.drives.tiredness.driftPerSec * 2) / walked;
    };
    expect(walk(false)).toBeCloseTo(tire(g.body.walkEffortPerUnit), 5);
    expect(walk(true)).toBeCloseTo(tire(g.body.walkEffortPerUnit + g.body.carryEffortPerUnit), 5);
    // Picking the ball up.
    const s = preH3Layout(createSim(2, undefined, 'full'));
    s.critters[0].pet.x = thing(s, 'ball').x + 3;
    s.critters[0].chem.drives[D('tiredness')] = 0.2;
    doUntilEffect(s, 'ball', 'grab');
    expect(s.critters[0].chem.drives[D('tiredness')]).toBeGreaterThan(0.2 + tire(g.body.effort.grab) - 0.001);
  });

  it('a pet saved before gets today’s walking and exercise numbers (the body\'s effort rows since 11/21)', () => {
    const old = asOneCritterSave(createSim(4, undefined, 'full'));
    old.version = 11;
    delete old.genome.body.effort;
    delete old.genome.body.walkEffortPerUnit;
    delete old.genome.body.tirePerEffort;
    old.genome.body.walkTirePerUnit = 0.0001;
    old.genome.body.exerciseTire = 0.005;
    delete old.pet.patsAsleep;
    const loaded = deserialize(JSON.stringify(old));
    const g = defaultGenome();
    expect(loaded.critters[0].genome.body.effort).toEqual(g.body.effort);
    expect(loaded.critters[0].genome.body.walkEffortPerUnit).toBe(g.body.walkEffortPerUnit);
    expect(loaded.critters[0].genome.body.tirePerEffort).toBe(g.body.tirePerEffort);
    expect('walkTirePerUnit' in loaded.critters[0].genome.body).toBe(false);
  });
});

describe('a yuck teaches "not that", not "don\'t eat" (section 7, Rob\'s yes 11/20)', () => {
  const weight = (s: SimState, input: number, verb: string): number => s.critters[0].brain.decision.inhFast[input * VERBS.length + V(verb)];
  const biteBall = (lesson: number) => {
    const g = defaultGenome();
    g.world.yuckLesson = lesson;
    // (NP's own lesson for a try that eased nothing is off here, so only the yuck's is measured: both teach the same cells.)
    g.mind.unpaidLesson = 0;
    const s = createSim(7, g, 'full');
    s.critters[0].chem.drives[D('hunger')] = 0.5;
    doUntilEffect(s, 'ball', 'eat');
    return s;
  };

  it('holds back biting the ball, and not eating as such, with no more upset than the bite', () => {
    const on = biteBall(6);
    const off = biteBall(0);
    expect(on.critters[0].chem.yuck).toBeGreaterThan(0);
    expect(off.critters[0].chem.yuck).toBe(0);
    // The bite's upset is the same either way: the lesson changes no feeling.
    expect(on.critters[0].chem.drives[D('distress')]).toBeCloseTo(off.critters[0].chem.drives[D('distress')], 6);
    run(on, ticks(1));
    run(off, ticks(1));
    expect(weight(on, DEC.see + C('ball'), 'eat')).toBeGreaterThan(weight(off, DEC.see + C('ball'), 'eat') + 0.05);
    expect(weight(on, DEC.pair + D('hunger') * CLASSES.length + C('ball'), 'eat')).toBeGreaterThan(weight(off, DEC.pair + D('hunger') * CLASSES.length + C('ball'), 'eat'));
    // Hunger itself, and the bias, aren't reached: it still eats when hungry.
    expect(weight(on, DEC.feel + D('hunger'), 'eat')).toBeCloseTo(weight(off, DEC.feel + D('hunger'), 'eat'), 6);
    expect(weight(on, DEC.bias, 'eat')).toBeCloseTo(weight(off, DEC.bias, 'eat'), 6);
    // And it wears off like punishment: half in one punishment half-life.
    const peak = on.critters[0].chem.yuck;
    run(on, ticks(on.critters[0].genome.chem.punishmentHalfLifeSec));
    expect(on.critters[0].chem.yuck).toBeCloseTo(peak / 2, 3);
  });

  it('is on the sixteen yucks, not on food, the tummy ache or the flower', () => {
    const g = defaultGenome();
    const yucks: string[] = [];
    for (const [cls, def] of Object.entries(CLASS_DEFS)) {
      for (const [verb, a] of Object.entries(def.affordances)) {
        const aff = typeof a === 'function' ? a(g, cls === 'plant' ? 'leafy' : '') : a;
        if (aff?.yuck) yucks.push(`${verb} ${cls}`);
      }
    }
    // (Fifteen since H1: biting the unlit torch. H2a: and the bread box and the ice box, bitten.)
    // (HT: and the stool, the bench, the lantern lit or out, the jar empty or glowing, bitten: 23.)
    // (HT slice 2: and the sweet melon, small or whole, bitten: hard rind. 25.)
    expect(yucks.length).toBe(25);
    for (const y of ['eat ball', 'eat bed', 'hit bed', 'eat glowing lamp', 'eat plant', 'eat bread box', 'eat ice box']) expect(yucks).toContain(y);
    for (const n of ['eat food', 'eat plant in flower', 'eat water']) expect(yucks).not.toContain(n);
  });

  it('says so on the info card, and an old save loads with no lesson under way', () => {
    expect(thingCard(defaultGenome(), 'ball').lines.some((l) => l.includes('leave this thing alone'))).toBe(true);
    const s = biteBall(6);
    const saved = JSON.parse(serialize(s));
    delete saved.critters[0].chem.yuck;
    const back = deserialize(JSON.stringify(saved));
    expect(back.critters[0].chem.yuck).toBe(0);
  });
});

describe('by itself it only goes to sleep somewhere dark and quiet (Rob, 11/20)', () => {
  const tiredByTheBed = (g = defaultGenome()) => {
    const s = preH3Layout(createSim(3, g, 'full'));
    s.critters[0].chem.drives[D('tiredness')] = 0.8;
    s.critters[0].pet.attention = C('bed');
    return s;
  };

  it('not on the bed while the lava lamp is on, unless it is told "sleep"', () => {
    const s = tiredByTheBed();
    expect(canDo(s, s.critters[0], V('sleep'))).toBe(true);
    step(s, [{ type: 'toggle', id: thing(s, 'lamp').id }]);
    expect(thing(s, 'lamp').state).toBe('on');
    expect(canDo(s, s.critters[0], V('sleep'))).toBe(false);
    s.critters[0].brain.heardVerb[V('sleep')] = 1;
    expect(canDo(s, s.critters[0], V('sleep'))).toBe(true);
  });

  it('not close to the lit candle, by the music, or near a window', () => {
    const s = createSim(3, undefined, 'full');
    const w = s.critters[0].genome.world;
    const candle = thing(s, 'candle');
    const jambox = thing(s, 'jambox');
    // (The urn and the plant, between two windows, with nothing on: a fine spot. So are 8 steps from the candle and 6
    // from the jambox, while they are off.)
    const byCandle = candle.x - 8;
    const byJambox = jambox.x - 6;
    for (const x of [90, byCandle, byJambox]) expect(quietForSleep(s, s.critters[0], x), `${x}`).toBe(true);
    step(s, [{ type: 'toggle', id: candle.id }]);
    expect(8).toBeLessThan(w.candleWakesWithin);
    // (SL: 20 steps off, in its light, is fine.)
    expect(quietForSleep(s, s.critters[0], candle.x - 20)).toBe(true);
    expect(quietForSleep(s, s.critters[0], byCandle)).toBe(false);
    step(s, [{ type: 'toggle', id: jambox.id }]);
    expect(jambox.state).toBe('playing');
    expect(quietForSleep(s, s.critters[0], byJambox)).toBe(false);
    expect(quietForSleep(s, s.critters[0], 90)).toBe(true);
    // The windows, and a few steps either side.
    const [lo, hi] = ROOMS.full.windows[0];
    expect(quietForSleep(s, s.critters[0], (lo + hi) / 2)).toBe(false);
    expect(quietForSleep(s, s.critters[0], hi + s.critters[0].genome.body.sleepWindowNear)).toBe(false);
    expect(quietForSleep(s, s.critters[0], hi + s.critters[0].genome.body.sleepWindowNear + 1)).toBe(true);
  });

  it('tells the player what keeps it off the bed', () => {
    const s = preH3Layout(createSim(3, undefined, 'full'));
    expect(inspect(s, s.critters[0]).bedKeptAwakeBy).toBe(null);
    step(s, [{ type: 'toggle', id: thing(s, 'lamp').id }]);
    expect(inspect(s, s.critters[0]).bedKeptAwakeBy).toBe('lamp');
  });

  it('anywhere with sleepNeedsQuiet 0, as before; says so on the cards; old saves get the rule', () => {
    const g = defaultGenome();
    g.body.sleepNeedsQuiet = 0;
    const s = tiredByTheBed(g);
    step(s, [{ type: 'toggle', id: thing(s, 'lamp').id }]);
    expect(canDo(s, s.critters[0], V('sleep'))).toBe(true);
    expect(quietForSleep(s, s.critters[0], ROOMS.full.windows[0][0])).toBe(true);
    for (const kind of ['bed', 'lamp', 'candle', 'jambox'] as const) {
      expect(thingCard(defaultGenome(), kind).lines.some((l) => /by itself/.test(l) && /go(es)? to sleep/.test(l)), kind).toBe(true);
    }
    const saved = JSON.parse(serialize(preH3Layout(createSim(3, undefined, 'full'))));
    delete saved.critters[0].genome.body.sleepNeedsQuiet;
    delete saved.critters[0].genome.body.sleepWindowNear;
    const back = deserialize(JSON.stringify(saved));
    expect(back.critters[0].genome.body.sleepNeedsQuiet).toBe(1);
    expect(back.critters[0].genome.body.sleepWindowNear).toBe(5);
  });
});
