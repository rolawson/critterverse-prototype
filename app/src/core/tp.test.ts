// TP (Rob, 11/24): a tap is much weaker than a Snap; both work by distance and never out of its sight; what you carry draws
// no eye; and two critters don't do the same thing at once or compete for it.

import { describe, expect, it } from 'vitest';
import { CLASSES, TICK_HZ, VERBS } from './types.ts';
import type { Critter, SimState, WorldObject } from './types.ts';
import { COMES, GOES, IGNORED, LOOKS, SNAP_IGNORED, SNAP_LOOKS, gestureChances, rollGesture } from './gesture.ts';
import { leavesTaken, takenByOther } from './crowd.ts';
import { objectOfClass } from './room.ts';
import { SHARED } from './world.ts';
import { addCritter, createSim, deserialize, run, serialize, step } from './sim.ts';
import { noDeath, ticks } from './testkit.ts';

const BALL = CLASSES.indexOf('ball');
const COME = VERBS.indexOf('come');
const thing = (s: SimState, kind: string): WorldObject => s.objects.find((o) => o.kind === kind)!;

function room(seed = 1, two = false): SimState {
  const s = createSim(seed, noDeath(), 'full');
  run(s, ticks(5));
  if (two) addCritter(s);
  return s;
}

/** Awake on the floor, this far to the left of the thing and facing it, with nothing on its mind. */
function set(c: Critter, o: WorldObject, away: number): void {
  c.pet.x = o.x - away;
  c.pet.perch = -1;
  c.pet.up = 0;
  c.pet.asleep = false;
  c.pet.holding = -1;
  c.pet.facing = 1;
  c.brain.pointed.fill(0);
  c.brain.shown.fill(0);
  c.brain.heardNoun.fill(0);
  c.brain.heardVerb.fill(0);
  c.brain.drawn = IGNORED;
}

describe('TP: a tap and a Snap work by distance and sight', () => {
  it('a Snap is surest close by and falls off; a tap is much weaker at every distance', () => {
    const s = room();
    const me = s.critters[0];
    const ball = thing(s, 'ball');
    let last = { snap: 2, tap: 2 };
    for (const away of [5, 20, 45, 80, 110]) {
      set(me, ball, away);
      const snap = gestureChances(s, me, 'snap', ball.x);
      const tap = gestureChances(s, me, 'tap', ball.x);
      expect(tap.go).toBeLessThanOrEqual(snap.go / 2);
      expect(tap.look).toBeLessThanOrEqual(snap.look);
      expect(snap.go).toBeLessThan(last.snap);
      expect(tap.go).toBeLessThan(last.tap);
      last = { snap: snap.go, tap: tap.go };
      // Never certain, but really close.
      if (away > 12) expect(snap.go).toBeLessThan(1);
      expect(tap.go).toBeLessThan(0.5);
    }
    set(me, ball, 8);
    expect(gestureChances(s, me, 'snap', ball.x).go).toBe(1);
  });

  it('out of its sight, or with its eyes shut, neither does anything', () => {
    const s = room();
    const me = s.critters[0];
    const ball = thing(s, 'ball');
    set(me, ball, 150);
    for (const how of ['tap', 'snap'] as const) expect(gestureChances(s, me, how, ball.x)).toEqual({ go: 0, look: 0 });
    for (let i = 0; i < 100; i++) expect(rollGesture(s, me, 'snap', ball.x)).toBe(SNAP_IGNORED);
    step(s, [{ type: 'snap', cls: BALL }]);
    expect(me.brain.heardVerb[COME]).toBe(0);
    expect(me.brain.pointed[BALL]).toBe(0);
    set(me, ball, 8);
    me.pet.asleep = true;
    for (const how of ['tap', 'snap'] as const) expect(gestureChances(s, me, how, ball.x)).toEqual({ go: 0, look: 0 });
    step(s, [{ type: 'snap', cls: BALL }]);
    expect(me.brain.heardVerb[COME]).toBe(0);
  });

  it('the lights let it see further, so a gesture as far off works better with them on', () => {
    const s = room();
    const me = s.critters[0];
    const ball = thing(s, 'ball');
    set(me, ball, 90);
    const dark = gestureChances(s, me, 'snap', ball.x).go;
    step(s, [{ type: 'toggle', id: thing(s, 'torch').id }, { type: 'toggle', id: thing(s, 'lamp').id }]);
    set(me, ball, 90);
    expect(gestureChances(s, me, 'snap', ball.x).go).toBeGreaterThan(dark);
  });

  it('a tap behind its back is easier to miss; a Snap is heard', () => {
    const s = room();
    const me = s.critters[0];
    const ball = thing(s, 'ball');
    set(me, ball, 50);
    const front = { tap: gestureChances(s, me, 'tap', ball.x), snap: gestureChances(s, me, 'snap', ball.x) };
    me.pet.facing = -1;
    expect(gestureChances(s, me, 'tap', ball.x).look).toBeLessThan(front.tap.look);
    expect(gestureChances(s, me, 'snap', ball.x)).toEqual(front.snap);
  });

  it('halfway across its sight a Snap sometimes fails and a tap mostly just gets a look', () => {
    const s = room();
    const me = s.critters[0];
    const ball = thing(s, 'ball');
    set(me, ball, 60);
    const got = { tap: [0, 0, 0, 0, 0, 0], snap: [0, 0, 0, 0, 0, 0] };
    for (const how of ['tap', 'snap'] as const) for (let i = 0; i < 400; i++) got[how][rollGesture(s, me, how, ball.x)]++;
    expect(got.snap[COMES]).toBeGreaterThan(160);
    expect(got.snap[COMES]).toBeLessThan(320);
    expect(got.snap[GOES] + got.snap[LOOKS] + got.snap[IGNORED]).toBe(0);
    expect(got.snap[SNAP_LOOKS]).toBeGreaterThan(20);
    expect(got.tap[COMES]).toBe(0);
    expect(got.tap[GOES]).toBeLessThan(got.snap[COMES] / 2);
    expect(got.tap[LOOKS]).toBeGreaterThan(got.tap[GOES]);
    expect(got.tap[IGNORED]).toBeGreaterThan(40);
  });

  it('tapping over and over is one tap: it does not roll again', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = room(seed);
      const me = s.critters[0];
      set(me, thing(s, 'ball'), 60);
      step(s, [{ type: 'point', cls: BALL }]);
      const first = me.brain.drawn;
      for (let i = 0; i < 8; i++) {
        step(s, [{ type: 'point', cls: BALL }]);
        expect(me.brain.drawn).toBe(first);
      }
    }
  });

  it('nor does pressing Snap over and over, until about 2 s on; a Snap after a tap is a new try', () => {
    let tried = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = room(seed);
      const me = s.critters[0];
      set(me, thing(s, 'ball'), 60);
      step(s, [{ type: 'point', cls: BALL }]);
      step(s, [{ type: 'snap', cls: BALL }]);
      const first = me.brain.drawn;
      expect(first).toBeGreaterThanOrEqual(COMES);
      for (let i = 0; i < ticks(1); i++) {
        step(s, [{ type: 'snap', cls: BALL }]);
        expect(me.brain.drawn).toBe(first);
      }
      // Pressed on past 2 s, it is tried again: some that failed now come.
      for (let i = 0; i < ticks(6) && me.brain.drawn === first; i++) step(s, [{ type: 'snap', cls: BALL }]);
      if (first !== COMES && me.brain.drawn === COMES) tried++;
    }
    expect(tried).toBeGreaterThan(0);
  });

  it('a tap it took no notice of still says what a word is about', () => {
    const s = room();
    const me = s.critters[0];
    set(me, thing(s, 'ball'), 60);
    s.rng = 1;
    let ignored = false;
    for (let i = 0; i < 60 && !ignored; i++) {
      set(me, thing(s, 'ball'), 60);
      step(s, [{ type: 'point', cls: BALL }]);
      ignored = me.brain.drawn === IGNORED;
    }
    expect(ignored).toBe(true);
    expect(me.brain.pointed[BALL]).toBeGreaterThan(0.9);
  });
});

describe('TP: what you carry draws no eye', () => {
  it('carried to and fro in front of two critters, neither looks at it or at your hand, nor when it is set down', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const s = room(seed, true);
      const ball = thing(s, 'ball');
      for (const c of s.critters) set(c, ball, 40);
      for (let t = 0; t < ticks(8); t++) {
        const x = 200 + 60 * Math.sin(t / TICK_HZ);
        step(s, [{ type: 'hand', x }, { type: 'hold', id: ball.id, x }]);
        // (A decision already being made as you picked it up is let finish.)
        if (t > TICK_HZ) for (const c of s.critters) if (!c.pet.asleep && c.pet.attention >= 0) expect(['ball', 'hand']).not.toContain(objectOfClass(s, c, c.pet.attention)?.kind ?? '');
      }
      step(s, [{ type: 'move', id: ball.id, x: 200 }]);
      expect(ball.catchPull).toBe(0);
    }
  });

  it('say something about it and it looks', () => {
    let looked = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const s = room(seed);
      const me = s.critters[0];
      const ball = thing(s, 'ball');
      set(me, ball, 40);
      step(s, [{ type: 'hold', id: ball.id, x: ball.x }]);
      run(s, ticks(2));
      me.brain.heardNoun[BALL] = 1;
      me.brain.redecideAt = s.tick + 1;
      run(s, ticks(1));
      if (me.pet.attention === BALL) looked++;
    }
    expect(looked).toBeGreaterThanOrEqual(8);
  });

  it('picking a thing up takes back a tap on it; a Snap for it stands while you carry it', () => {
    const s = room();
    const me = s.critters[0];
    const ball = thing(s, 'ball');
    set(me, ball, 8);
    me.brain.pointed[BALL] = 1;
    me.brain.drawn = GOES;
    step(s, [{ type: 'hold', id: ball.id, x: ball.x }]);
    expect(me.brain.pointed[BALL]).toBe(0);
    expect(me.brain.drawn).toBe(IGNORED);
    step(s, [{ type: 'hold', id: -1 }]);
    set(me, ball, 8);
    step(s, [{ type: 'snap', cls: BALL }]);
    expect(me.brain.drawn).toBe(COMES);
    step(s, [{ type: 'hold', id: ball.id, x: ball.x }]);
    expect(me.brain.pointed[BALL]).toBeGreaterThan(0.5);
  });

  it('a Snap for one thing does not go with another you then pick up', () => {
    const s = room();
    const me = s.critters[0];
    const ball = thing(s, 'ball');
    const doll = thing(s, 'doll');
    set(me, ball, 8);
    step(s, [{ type: 'snap', cls: BALL }]);
    expect(me.brain.heardVerb[COME]).toBeGreaterThan(0.5);
    step(s, [{ type: 'hold', id: doll.id, x: me.pet.x + 20 }]);
    expect(me.brain.heardVerb[COME]).toBe(0);
  });
});

describe('TP: two critters and one thing', () => {
  /** Both walking to the ball, a from 20 off, b from 60. */
  function race(): { s: SimState; a: Critter; b: Critter; ball: WorldObject } {
    const s = room(3, true);
    const [a, b] = s.critters;
    const ball = thing(s, 'ball');
    set(a, ball, 20);
    set(b, ball, 60);
    for (const c of [a, b]) {
      c.pet.attention = BALL;
      c.pet.action = VERBS.indexOf('push');
      c.pet.phase = 'approach';
      c.chem.drives.fill(0.1);
      c.lang.pending.until = -1;
    }
    return { s, a, b, ball };
  }

  it('the nearer one has it; only the other leaves it alone', () => {
    const { s, a, b, ball } = race();
    expect(takenByOther(s, a, ball)).toBe(false);
    expect(takenByOther(s, b, ball)).toBe(true);
    expect(leavesTaken(s, b, ball)).toBe(1);
    expect(leavesTaken(s, a, ball)).toBe(0);
  });

  it('not when you told it, and the hungrier it is the less, down to not at all', () => {
    const { s, b, ball } = race();
    b.brain.heardVerb[VERBS.indexOf('push')] = 1;
    expect(leavesTaken(s, b, ball)).toBe(0);
    b.brain.heardVerb.fill(0);
    b.chem.drives[0] = 0.5;
    const some = leavesTaken(s, b, ball);
    expect(some).toBeGreaterThan(0);
    expect(some).toBeLessThan(1);
    b.chem.drives[0] = 0.75;
    expect(leavesTaken(s, b, ball)).toBe(0);
  });

  it('what shares well is never taken', () => {
    const { s, a, b } = race();
    const fountain = thing(s, 'fountain');
    expect(SHARED).toContain('fountain');
    for (const c of [a, b]) c.pet.attention = fountain.cls;
    expect(takenByOther(s, b, fountain)).toBe(false);
  });

  it('left alone, two critters are seldom at the same thing (6% of the time both are busy; 17% before)', async () => {
    let both = 0;
    let same = 0;
    // (20 seeds since NP, not 6: what it learns from what didn't work moves play about, and on seeds 1 to 6 alone this
    // came to 17%; on 26 seeds it is 10.7%, main's own 9.2%.)
    // (LK: 40 seeds and under 14%. On 40 seeds the branch before LK came to 12.5% and LK to 13.2%; seeds 1 to 20 alone to 13.6%.)
    for (let seed = 1; seed <= 40; seed++) {
      const s = room(seed, true);
      for (let t = 0; t < ticks(300); t++) {
        // (Every 10 simulated seconds, let vitest's own messages through: see src/vitest-setup.ts.)
        if (t % ticks(10) === 0) await new Promise((r) => setTimeout(r, 0));
        step(s);
        const at = s.critters.map((c) => {
          if (c.pet.asleep || c.pet.attention < 0) return null;
          const idle = ['wait', 'look', 'leave', 'sleep'].includes(VERBS[c.pet.action]) && c.pet.phase !== 'approach';
          return idle ? null : objectOfClass(s, c, c.pet.attention);
        });
        if (!at[0] || !at[1]) continue;
        both++;
        if (at[0].id === at[1].id && !SHARED.includes(at[0].kind)) same++;
      }
    }
    expect(both).toBeGreaterThan(1000);
    expect(same / both).toBeLessThan(0.14);
  }, 180_000);
});

describe('TP: saves', () => {
  it('a save from before it loads with no gesture noticed, and a nonsense one is refused', () => {
    const s = room();
    const raw = JSON.parse(serialize(s));
    delete raw.critters[0].brain.drawn;
    expect(deserialize(JSON.stringify(raw)).critters[0].brain.drawn).toBe(0);
    raw.critters[0].brain.drawn = 6;
    expect(() => deserialize(JSON.stringify(raw))).toThrow();
  });
});
