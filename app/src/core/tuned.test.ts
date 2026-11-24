// TU: tuned to one critter (taps, Snap, Wag, words), and following by liking.

import { describe, expect, it } from 'vitest';
import { CLASSES, VERBS, TICK_HZ } from './types.ts';
import type { SimState } from './types.ts';
import { CRITTER } from './others.ts';
import { canDo } from './action.ts';
import { likedPull, visibility } from './sight.ts';
import { thingOfClass } from './others.ts';
import { createSim, addCritter, run, step } from './sim.ts';
import { noDeath, ticks } from './testkit.ts';

const BALL = CLASSES.indexOf('ball');
const COME = VERBS.indexOf('come');

function pair(seed: number): SimState {
  const s = createSim(seed, noDeath(), 'full');
  run(s, ticks(5));
  addCritter(s);
  return s;
}

/** Both awake and near the ball, on the floor, with nothing on their minds. */
function byBall(s: SimState): void {
  const ball = s.objects.find((o) => o.kind === 'ball')!;
  s.critters.forEach((c, i) => {
    c.pet.x = ball.x + (i === 0 ? -20 : 20);
    c.pet.perch = -1;
    c.pet.up = 0;
    c.pet.asleep = false;
    c.brain.pointed.fill(0);
    c.brain.shown.fill(0);
    c.brain.heardNoun.fill(0);
    c.brain.heardVerb.fill(0);
  });
}

describe('TU: your gestures reach the critter you are tuned to', () => {
  it('a tap on a thing points the selected critter at it, and not the other', () => {
    const s = pair(3);
    byBall(s);
    s.selected = 1;
    step(s, [{ type: 'point', cls: BALL }]);
    expect(s.critters[1].brain.pointed[BALL]).toBeGreaterThan(0.5);
    expect(s.critters[0].brain.pointed[BALL]).toBe(0);
  });

  it('a lone critter gets the tap as before', () => {
    const s = createSim(3, noDeath(), 'full');
    run(s, ticks(5));
    step(s, [{ type: 'point', cls: BALL }]);
    expect(s.critters[0].brain.pointed[BALL]).toBeGreaterThan(0.5);
  });

  it('holding a thing up shows it to the selected critter only', () => {
    const s = pair(4);
    byBall(s);
    s.selected = 0;
    const ball = s.objects.find((o) => o.kind === 'ball')!;
    step(s, [{ type: 'hold', id: ball.id, x: ball.x + 1 }]);
    expect(s.critters[0].brain.shown[BALL]).toBe(1);
    expect(s.critters[1].brain.shown[BALL]).toBe(0);
  });

  it('tapping a critter no longer calls the other over, but it can still learn the name', () => {
    const s = pair(5);
    byBall(s);
    step(s, [{ type: 'select', who: 1 }]);
    const a = s.critters[0];
    expect(a.brain.pointed[CRITTER]).toBeGreaterThan(0);
    // The tap on the other is for its ears: the pull it would have had on the eye is gone.
    a.social.affinity = a.genome.social.pullFrom;
    run(s, 1);
    expect(a.brain.attentionScores[CRITTER]).toBeLessThan(1);
    expect(visibility(s, a, thingOfClass(s, a, CRITTER)!)).toBe(0);
  });

  it('a word reaches the selected one; the other overhears it and nothing is called for', () => {
    const s = pair(6);
    byBall(s);
    s.selected = 0;
    const [a, b] = s.critters;
    const ev = step(s, [{ type: 'say', text: 'zork' }]);
    const heard = ev.filter((e) => e.type === 'heard');
    expect(heard.filter((e) => !e.overheard).map((e) => e.who)).toEqual([a.id]);
    expect(heard.filter((e) => e.overheard).map((e) => e.who)).toEqual([b.id]);
    expect(Math.max(...b.brain.heardVerb, ...b.brain.heardNoun)).toBe(0);
  });
});

describe('TU: Snap and Wag', () => {
  it('Snap points and calls "come", for the selected critter alone', () => {
    const s = pair(7);
    byBall(s);
    s.selected = 0;
    step(s, [{ type: 'snap', cls: BALL }]);
    expect(s.critters[0].brain.heardVerb[COME]).toBeGreaterThan(0.5);
    expect(s.critters[0].brain.pointed[BALL]).toBeGreaterThan(0.5);
    expect(s.critters[1].brain.heardVerb[COME]).toBe(0);
  });

  it('Snap on something out of its sight calls nothing', () => {
    const s = pair(8);
    byBall(s);
    s.selected = 0;
    s.critters[0].pet.x = 10;
    const ball = s.objects.find((o) => o.kind === 'ball')!;
    ball.x = 330;
    step(s, [{ type: 'snap', cls: BALL }]);
    expect(s.critters[0].brain.heardVerb[COME]).toBe(0);
  });

  it('Wag leaves a lesson about that thing for the selected one, and no pull', () => {
    const s = pair(9);
    byBall(s);
    s.selected = 1;
    const [a, b] = s.critters;
    const ev = step(s, [{ type: 'point', cls: BALL }, { type: 'wag', cls: BALL }]);
    void ev;
    expect(b.lang.aim.cls).toBe(BALL);
    expect(b.lang.aim.amount).toBeGreaterThan(0);
    expect(b.brain.pointed[BALL]).toBe(0);
    expect(a.lang.aim.cls).toBe(-1);
    const after = run(s, Math.round(1 * TICK_HZ));
    expect(after.some((e) => e.type === 'punishment' && e.source.includes('ball') && e.who === b.id)).toBe(true);
  });
});

describe('TU: following by liking (Rob, 11/24)', () => {
  it('the other pulls on its eye as much as it likes it', () => {
    const s = pair(10);
    const a = s.critters[0];
    a.social.affinity = a.genome.social.pullFrom;
    expect(likedPull(a)).toBe(0);
    a.social.affinity = a.genome.social.pullFull;
    expect(likedPull(a)).toBeCloseTo(1);
    a.social.affinity = 1;
    expect(likedPull(a)).toBe(a.genome.social.pullMost);
  });

  it('one it does not like, it will not go to by itself; told to, it will', () => {
    const s = pair(11);
    byBall(s);
    const a = s.critters[0];
    a.pet.attention = CRITTER;
    a.pet.holding = -1;
    a.social.affinity = a.genome.social.followFrom - 0.01;
    expect(canDo(s, a, COME)).toBe(false);
    a.brain.heardVerb[COME] = 1;
    expect(canDo(s, a, COME)).toBe(true);
    a.brain.heardVerb[COME] = 0;
    a.social.affinity = 0.9;
    expect(canDo(s, a, COME)).toBe(true);
  });
});
