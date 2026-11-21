// Thirteenth pass (11/20, Rob): more things ease upset, pointing only at what it sees, waking up, rest that rests, the
// burn lesson that spreads, the plant, the water urn, boredom in a bare view, glimmers, the lava lamp's switch, things
// that let it down, the jack's fun, and getting about tires it.

import { describe, expect, it } from 'vitest';
import { DEC } from './brain.ts';
import { defaultGenome } from './genome.ts';
import { createSim, deserialize, dollBeside, restShare, run, serialize, step } from './sim.ts';
import { runUntil, ticks } from './testkit.ts';
import type { SimEvent, SimState } from './types.ts';
import { CLASSES, DRIVES, VERBS } from './types.ts';

const D = (n: string) => DRIVES.indexOf(n as (typeof DRIVES)[number]);
const V = (n: string) => VERBS.indexOf(n as (typeof VERBS)[number]);
const C = (n: string) => CLASSES.indexOf(n as (typeof CLASSES)[number]);
const thing = (s: SimState, kind: string) => s.objects.find((o) => o.kind === kind)!;

function startDoing(s: SimState, cls: string, verb: string): void {
  s.pet.previousAction = s.pet.action;
  s.pet.attention = C(cls);
  s.pet.action = V(verb);
  s.brain.redecideAt = -1;
  s.pet.phase = 'approach';
  s.pet.phaseTicks = 0;
  s.pet.effectDone = false;
  s.pet.actionStartedAt = s.tick;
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
  s.pet.attention = C('bed');
  s.pet.action = V('wait');
  s.pet.phase = 'act';
  s.pet.phaseTicks = 0;
  s.pet.effectDone = true;
  s.brain.redecideAt = -1;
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
      s.chem.drives[D('distress')] = 0.5;
      s.chem.drives[D('hunger')] = 0.6;
      const before = s.chem.drives[D('distress')];
      const ev = doUntilEffect(s, cls, verb);
      expect(ev.some((e) => e.type === 'reward' && e.source.length > 0), `${verb} ${cls}`).toBe(true);
      // (Upset climbs a little by itself above 0.3 while it walks over.)
      expect(s.chem.drives[D('distress')], `${verb} ${cls}`).toBeLessThan(before - amount * 0.5);
    }
    const s = createSim(3, undefined, 'full');
    step(s, [{ type: 'hand', x: s.pet.x + 3 }]);
    s.chem.drives[D('distress')] = 0.5;
    doUntilEffect(s, 'hand', 'push');
    expect(s.chem.drives[D('distress')]).toBeLessThan(0.5 - g.world.handCalm * 0.5);
  });

  it('resting or sleeping on the bed and watching the lava lamp ease upset a second', () => {
    const g = defaultGenome();
    const s = createSim(3, undefined, 'full');
    s.chem.drives[D('distress')] = 0.2;
    s.chem.drives[D('tiredness')] = 0.5;
    startDoing(s, 'bed', 'rest');
    runUntil(s, () => s.pet.phase === 'act', ticks(10));
    const at = s.chem.drives[D('distress')];
    run(s, ticks(2));
    expect(s.chem.drives[D('distress')]).toBeCloseTo(at - 2 * g.world.bedCalmPerSec, 3);
  });

  it('a pat eases upset quietly, and the candle’s glow does too', () => {
    const g = defaultGenome();
    const s = createSim(3, stillGenome(), 'full');
    s.chem.drives[D('distress')] = 0.2;
    holdStill(s);
    step(s, [{ type: 'pat' }]);
    expect(s.chem.drives[D('distress')]).toBeCloseTo(0.2 - g.chem.patUpsetRelief, 6);
    // In the glow: within its light, beyond its reach.
    const t = createSim(3, stillGenome(), 'full');
    const candle = thing(t, 'candle');
    step(t, [{ type: 'toggle', id: candle.id }]);
    t.pet.x = candle.x - 20;
    t.chem.drives[D('distress')] = 0.2;
    holdStill(t);
    run(t, ticks(10));
    expect(t.chem.drives[D('distress')]).toBeCloseTo(0.2 - 10 * g.world.candleGlowCalmPerSec, 3);
  });
});

describe('pointing only at what it can see (section 3)', () => {
  it('a tap on a thing out of its sight points at nothing, takes back an earlier point, and says so', () => {
    const s = createSim(2, undefined, 'full');
    s.pet.x = thing(s, 'bed').x;
    const near = C('doll');
    step(s, [{ type: 'point', cls: near }]);
    expect(s.brain.pointed[near]).toBeGreaterThan(0.9);
    const far = thing(s, 'jambox');
    const ev = step(s, [{ type: 'point', cls: far.cls }]);
    expect(s.brain.pointed.every((p) => p === 0)).toBe(true);
    expect(ev.some((e) => e.type === 'unseen' && e.kind === 'jambox')).toBe(true);
    // Its button still works from anywhere.
    step(s, [{ type: 'toggle', id: far.id }]);
    expect(far.state).toBe('playing');
  });

  it('from the platform it sees the whole room, so a tap anywhere points', () => {
    const s = createSim(2, undefined, 'full');
    const platform = thing(s, 'platform');
    s.pet.perch = platform.id;
    s.pet.x = platform.x;
    step(s, [{ type: 'point', cls: C('bed') }]);
    expect(s.brain.pointed[C("bed")]).toBeGreaterThan(0.9);
  });
});

/** A pet fast asleep on the bed, tired enough to sleep a good while. */
function asleepOnBed(seed: number, g = defaultGenome()): SimState {
  const s = createSim(seed, g, 'full');
  s.chem.drives[D('tiredness')] = 0.9;
  startDoing(s, 'bed', 'sleep');
  runUntil(s, () => s.pet.asleep, ticks(20));
  return s;
}

describe('waking up (section 4)', () => {
  it('one pat doesn’t wake it; three within five seconds do, and each eases tiredness', () => {
    const s = asleepOnBed(5);
    expect(s.pet.asleep).toBe(true);
    const t0 = s.chem.drives[D('tiredness')];
    step(s, [{ type: 'pat' }]);
    run(s, ticks(1));
    expect(s.pet.asleep).toBe(true);
    expect(s.chem.drives[D('tiredness')]).toBeLessThan(t0 - 0.05);
    // A second pat long after the first: still asleep.
    run(s, ticks(6));
    step(s, [{ type: 'pat' }]);
    run(s, ticks(1));
    expect(s.pet.asleep).toBe(true);
    // Two more, quickly: three within five seconds.
    step(s, [{ type: 'pat' }]);
    run(s, ticks(1));
    const ev = step(s, [{ type: 'pat' }]);
    expect(ev.some((e) => e.type === 'sleep' && !e.asleep && e.by === 'you')).toBe(true);
    expect(s.pet.asleep).toBe(false);
  });

  it('the jambox turned on within its sight wakes it; out of its sight it doesn’t', () => {
    const s = asleepOnBed(5);
    const box = thing(s, 'jambox');
    step(s, [{ type: 'toggle', id: box.id }]);
    expect(s.pet.asleep).toBe(true);
    step(s, [{ type: 'toggle', id: box.id }]);
    step(s, [{ type: 'move', id: box.id, x: s.pet.x + 30 }]);
    const ev = step(s, [{ type: 'toggle', id: box.id }]);
    expect(ev.some((e) => e.type === 'sleep' && !e.asleep)).toBe(true);
  });

  it('the doll squeezed wakes it, and the squeak’s fright clears tiredness', () => {
    const s = asleepOnBed(5);
    const t0 = s.chem.drives[D('tiredness')];
    const ev = step(s, [{ type: 'toggle', id: thing(s, 'doll').id }]);
    expect(ev.some((e) => e.type === 'sleep' && !e.asleep)).toBe(true);
    const g = defaultGenome().world;
    expect(s.chem.drives[D('tiredness')]).toBeLessThan(t0 - g.squeakWakes - 0.8 * g.squeakFright * g.frightWakes);
  });

  it('a lit candle nearby spoils sleep: half the rate, and the sleep lasts no longer', () => {
    const g = defaultGenome();
    const a = asleepOnBed(5);
    const b = asleepOnBed(5);
    const candle = thing(b, 'candle');
    step(b, [{ type: 'move', id: candle.id, x: b.pet.x + 20 }, { type: 'toggle', id: candle.id }]);
    run(a, 1);
    expect(restShare(b)).toBe(g.world.candleSleepShare);
    expect(b.pet.wakeAt).toBe(a.pet.wakeAt);
    const ta = a.chem.drives[D('tiredness')];
    const tb = b.chem.drives[D('tiredness')];
    run(a, ticks(5));
    run(b, ticks(5));
    const eased = (ta - a.chem.drives[D('tiredness')]);
    const easedLit = (tb - b.chem.drives[D('tiredness')]);
    // (The glow also makes it a little drowsy.)
    expect(easedLit).toBeLessThan(eased * 0.6);
    expect(easedLit).toBeGreaterThan(eased * 0.3);
  });
});

describe('rest and sleep rest it more (section 5)', () => {
  it('sleeping on the bed with the doll beside it is the best sleep, and a shorter one', () => {
    const g = defaultGenome();
    const plain = asleepOnBed(6);
    const s = createSim(6, undefined, 'full');
    const bed = thing(s, 'bed');
    step(s, [{ type: 'move', id: thing(s, 'doll').id, x: bed.x + 4 }]);
    s.chem.drives[D('tiredness')] = 0.9;
    startDoing(s, 'bed', 'sleep');
    runUntil(s, () => s.pet.asleep, ticks(20));
    expect(dollBeside(s)).toBe(true);
    const t = s.chem.drives[D('tiredness')];
    run(s, ticks(2));
    expect(t - s.chem.drives[D('tiredness')]).toBeCloseTo(2 * g.world.sleepBedDollPerSec, 2);
    expect(s.pet.wakeAt - s.tick).toBeLessThanOrEqual(plain.pet.wakeAt - plain.tick);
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
    s.chem.drives[D('tiredness')] = 0.7;
    s.chem.drives[D('fear')] = 0;
    doUntilEffect(s, 'jack', 'push');
    expect(s.chem.drives[D('tiredness')]).toBeLessThan(0.7 - g.world.jackFright * g.world.frightWakes + 0.05);
  });

  it('a pet saved by the twelfth-pass build sleeps at today’s rates, with no pats counted', () => {
    const s = createSim(4, undefined, 'full');
    const old = JSON.parse(serialize(s));
    old.version = 11;
    delete old.pet.patsAsleep;
    old.genome.world.sleepBedPerSec = 0.03;
    const loaded = deserialize(JSON.stringify(old));
    expect(loaded.version).toBe(12);
    expect(loaded.pet.patsAsleep).toEqual([]);
    expect(loaded.genome.world.sleepBedPerSec).toBe(defaultGenome().world.sleepBedPerSec);
  });
});

describe('learning to leave the lit candle alone (section 6)', () => {
  const weight = (s: SimState, input: number, verb: string): number => s.brain.decision.inhFast[input * VERBS.length + V(verb)];
  const burn = (spread: number) => {
    const g = defaultGenome();
    g.brain.painSpreads = spread;
    const s = createSim(7, g, 'full');
    const candle = thing(s, 'candle');
    step(s, [{ type: 'toggle', id: candle.id }]);
    s.chem.drives[D('hunger')] = 0.5;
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
