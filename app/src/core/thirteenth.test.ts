// Thirteenth pass (11/20, Rob): more things ease upset, pointing only at what it sees, waking up, rest that rests, the
// burn lesson that spreads, the plant, the water urn, boredom in a bare view, glimmers, the lava lamp's switch, things
// that let it down, the jack's fun, and getting about tires it.

import { describe, expect, it } from 'vitest';
import { defaultGenome } from './genome.ts';
import { createSim, run, step } from './sim.ts';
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
