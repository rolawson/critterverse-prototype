// C3b (Rob, 11/28): catching a feeling from the other's face, comforting, and bringing food (helping.ts).

import { describe, expect, it } from 'vitest';
import { beginAction } from './action.ts';
import { applyEffect } from './effects.ts';
import { faceOf } from './faces.ts';
import { defaultGenome } from './genome.ts';
import type { Genome } from './genome.ts';
import { CAUGHT_FRIGHT, CAUGHT_UPSET, COMFORTED_BY_OTHER, EASED_BY_COMFORTING, EASED_BY_CONTENT, EASED_BY_GIVING, GIVE, canGive, helpLands, readMoment } from './helping.ts';
import { CRITTER, bodyOf } from './others.ts';
import { apart } from './place.ts';
import { addCritter, createSim, run, step } from './sim.ts';
import { affordanceFor } from './things/affordance.ts';
import { noDeath, ticks } from './testkit.ts';
import type { Critter, SimEvent, SimState } from './types.ts';
import { CLASSES, DRIVES, VERBS } from './types.ts';
import { noteIndex } from './uses.ts';
import { LOAF_STATES } from './world.ts';

const FEAR = DRIVES.indexOf('fear');
const HUNGER = DRIVES.indexOf('hunger');
const UPSET = DRIVES.indexOf('distress');
const PAIN = DRIVES.indexOf('pain');

function pair(seed = 1, genome: Genome = noDeath(defaultGenome())): SimState {
  const s = createSim(seed, genome, 'full');
  run(s, ticks(3));
  addCritter(s);
  return s;
}

/** Both awake, close, in plain sight of each other, everything quiet. */
function face2face(s: SimState): [Critter, Critter] {
  const [a, b] = s.critters;
  a.pet.x = 100;
  b.pet.x = 110;
  for (const c of [a, b]) {
    c.pet.asleep = false;
    c.pet.low.fill(0);
    c.pet.fever = 0;
    c.pet.temp = 0.5;
    c.pet.perch = -1;
    c.chem.drives.fill(0.1);
    c.pet.holding = -1;
  }
  return [a, b];
}

describe('C3b: catching a feeling', () => {
  it('with one critter nothing changes: the same run with C3b on and off', { timeout: 120_000 }, () => {
    const runOf = (help: number): string[] => {
      const g = noDeath(defaultGenome());
      g.faces.help = help;
      const s = createSim(7, g, 'full');
      const trace: string[] = [];
      for (let t = 0; t < ticks(180); t++) {
        step(s, t > 0 && t % ticks(30) === 0 ? [{ type: 'pat' }] : []);
        const c = s.critters[0];
        trace.push(`${s.rng}|${c.chem.drives.map((d) => d.toFixed(12)).join(',')}:${c.pet.action}:${c.pet.attention}:${c.pet.x.toFixed(6)}`);
      }
      expect(s.critters[0].social.caught).toBeUndefined();
      return trace;
    };
    const on = runOf(1);
    const off = runOf(0);
    for (let t = 0; t < on.length; t++) if (on[t] !== off[t]) expect(on[t], `tick ${t}`).toBe(off[t]);
  });

  it('a scared face read raises its fear by a tenth of the other’s, and never past the middle', () => {
    const s = pair();
    const [me, other] = face2face(s);
    other.chem.drives[FEAR] = 1;
    expect(faceOf(s, other)).toBe('scared');
    const ev: SimEvent[] = [];
    readMoment(s, me, other, 'scared', ev);
    // (The harm dial lets part of it land: never more than a tenth.)
    const first = me.chem.drives[FEAR] - 0.1;
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThanOrEqual(me.genome.faces.catchShare + 1e-9);
    expect(me.social.caught![FEAR]).toBeCloseTo(first, 9);
    for (let i = 0; i < 40; i++) readMoment(s, me, other, 'scared', ev);
    expect(me.chem.drives[FEAR]).toBeLessThanOrEqual(me.genome.faces.catchCap + 1e-9);
    expect(me.chem.drives[FEAR]).toBeGreaterThan(me.genome.faces.catchCap - 0.05);
    // At or past the middle already: nothing.
    me.chem.drives[FEAR] = 0.7;
    readMoment(s, me, other, 'scared', ev);
    expect(me.chem.drives[FEAR]).toBe(0.7);
    // A sore face (read from birth) catches its upset, by a tenth of the other's strongest feeling, to the middle too.
    other.chem.drives[PAIN] = 0.9;
    for (let i = 0; i < 40; i++) readMoment(s, me, other, 'sore', ev);
    expect(me.chem.drives[UPSET]).toBeLessThanOrEqual(me.genome.faces.catchCap + 1e-9);
    expect(me.social.caught![UPSET]).toBeGreaterThan(0);
  });

  it('a face it can’t read catches nothing, and switched off nothing is caught', () => {
    const s = pair();
    const [me, other] = face2face(s);
    other.chem.drives[HUNGER] = 1;
    readMoment(s, me, other, 'hungry', []);
    expect(me.chem.drives[UPSET]).toBe(0.1);
    me.genome.faces.help = 0;
    other.chem.drives[FEAR] = 1;
    readMoment(s, me, other, 'scared', []);
    expect(me.chem.drives[FEAR]).toBe(0.1);
  });

  it('knows every note it changes a feeling under', () => {
    const index = noteIndex();
    for (const note of [CAUGHT_FRIGHT, CAUGHT_UPSET, EASED_BY_CONTENT, COMFORTED_BY_OTHER, EASED_BY_COMFORTING, EASED_BY_GIVING]) expect(index.get(note)?.source, note).toBe('The other critter');
  });
});

describe('C3b: comforting', () => {
  it('a nuzzle of a critter it reads as scared soothes it and eases the fear the nuzzler caught', () => {
    const s = pair();
    const [me, other] = face2face(s);
    other.chem.drives[FEAR] = 0.9;
    other.chem.drives[UPSET] = 0.6;
    other.social.affinity = 0.3;
    me.social.affinity = 0.5;
    me.chem.drives[FEAR] = 0.3;
    me.social.caught = new Array<number>(DRIVES.length).fill(0);
    me.social.caught[FEAR] = 0.12;
    me.pet.attention = CRITTER;
    me.pet.action = VERBS.indexOf('push');
    const body = bodyOf(other, me);
    const aff = affordanceFor(s, me, 'push', body)!;
    expect(aff.physical).toBe('nuzzle');
    const rewardBefore = me.chem.reward;
    const ev: SimEvent[] = [];
    applyEffect(s, me, 'push', body, aff, ev);
    // The other: soothed like half a pat, liking the nuzzler more (a nuzzle's meetRise, and the comfort's).
    const pat = me.genome.chem;
    expect(other.chem.drives[FEAR]).toBeCloseTo(0.9 - pat.patFearRelief * me.genome.faces.comfortShare, 9);
    expect(other.chem.drives[UPSET]).toBeLessThan(0.6);
    expect(other.social.affinity).toBeGreaterThan(0.3 + (1 - 0.3) * other.genome.social.meetRise);
    // The nuzzler: what it caught is eased, and it is rewarded for it, in the go that did it.
    expect(me.chem.drives[FEAR]).toBeCloseTo(0.3 - 0.12, 9);
    expect(me.social.caught[FEAR]).toBe(0);
    expect(me.chem.reward).toBeGreaterThan(rewardBefore);
    expect(ev.some((e) => e.type === 'effect' && e.helped === 'comfort' && e.who === undefined)).toBe(true);
    expect(ev.some((e) => e.type === 'reward' && e.source === EASED_BY_COMFORTING)).toBe(true);
  });

  it('a nuzzle of a content critter is a plain nuzzle', () => {
    const s = pair();
    const [me, other] = face2face(s);
    me.social.caught = new Array<number>(DRIVES.length).fill(0.05);
    const body = bodyOf(other, me);
    const ev: SimEvent[] = [];
    applyEffect(s, me, 'push', body, affordanceFor(s, me, 'push', body)!, ev);
    expect(ev.some((e) => e.type === 'effect' && e.helped)).toBe(false);
    expect(me.social.caught[FEAR]).toBeCloseTo(0.05, 9);
  });

  it('a face that needs it catches its eye on the other’s body, as a cry does', () => {
    const s = pair();
    const [me, other] = face2face(s);
    other.pet.lastSpokeAt = -1;
    other.chem.drives[FEAR] = 1;
    expect(bodyOf(other, me).catchPull).toBe(0);
    readMoment(s, me, other, 'scared', []);
    const b = bodyOf(other, me);
    expect(b.catchAt).toBe(s.tick);
    expect(b.catchPull).toBe(me.genome.faces.helpCatch);
    // (Only to the one that read it.)
    expect(bodyOf(other).catchPull).toBe(0);
  });
});

describe('C3b: bringing food', () => {
  /** The giver holding the loaf, the other hungry. */
  function holding(s: SimState, me: Critter, other: Critter): number {
    const apple = s.objects.find((o) => o.kind === 'bread')!;
    apple.present = true;
    apple.state = LOAF_STATES[0];
    apple.x = me.pet.x;
    apple.on = -1;
    me.pet.holding = apple.id;
    other.chem.drives[HUNGER] = 0.9;
    other.pet.x = 160;
    return apple.id;
  }

  it('a gift is carried over, put down within the other’s reach, and eaten by the hungry other', { timeout: 60_000 }, () => {
    const s = pair();
    const [me, other] = face2face(s);
    const id = holding(s, me, other);
    expect(canGive(s, me, other)).toBe(true);
    expect(affordanceFor(s, me, 'drop', bodyOf(other, me))?.physical).toBe('give');
    me.pet.attention = CRITTER;
    me.pet.action = VERBS.indexOf('drop');
    const ev: SimEvent[] = [];
    beginAction(s, me, ev);
    expect(me.pet.phase).toBe('approach');
    me.brain.redecideAt = -1;
    other.brain.redecideAt = -1;
    other.pet.phase = 'act';
    other.pet.attention = -1;
    const all: SimEvent[] = [];
    for (let t = 0; t < ticks(20) && me.pet.holding === id; t++) all.push(...step(s, []));
    const apple = s.objects.find((o) => o.id === id)!;
    expect(me.pet.holding).toBe(-1);
    expect(all.some((e) => e.type === 'effect' && e.helped === 'give' && e.who === me.id && e.kind === 'bread')).toBe(true);
    expect(apart(apple, other.pet)).toBeLessThanOrEqual(other.genome.body.reach);
    expect(me.social.gave?.id).toBe(id);
    // The hungry one eats it, as it would any food in reach.
    const liked = other.social.affinity;
    other.pet.attention = CLASSES.indexOf('food');
    other.pet.action = VERBS.indexOf('eat');
    beginAction(s, other, all);
    other.brain.redecideAt = -1;
    let fed: SimEvent | undefined;
    for (let t = 0; t < ticks(15) && !fed; t++) fed = step(s, []).find((e) => e.type === 'fed');
    expect(fed).toMatchObject({ type: 'fed', who: other.id, by: me.id, kind: 'bread' });
    expect(other.social.affinity).toBeGreaterThan(liked);
    expect(other.chem.drives[HUNGER]).toBeLessThan(0.9);
  });

  it('a gift pays only for a face it reads as hungry (HQ, 11/28)', () => {
    for (const readsHungry of [false, true]) {
      const g = noDeath(defaultGenome());
      if (readsHungry) g.faces.innate = [...g.faces.innate, 'hungry'];
      const s = pair(1, g);
      const [me, other] = face2face(s);
      holding(s, me, other);
      expect(faceOf(s, other)).toBe('hungry');
      me.chem.drives[UPSET] = 0.3;
      me.social.caught = DRIVES.map(() => 0);
      me.social.caught[UPSET] = 0.1;
      const r = helpLands(s, me, bodyOf(other, me), GIVE, []);
      expect(r.helped).toBe('give');
      expect(me.pet.holding).toBe(-1);
      if (readsHungry) {
        expect(r.relief).toBeGreaterThan(0);
        expect(me.social.caught[UPSET]).toBe(0);
      } else {
        expect(r.relief).toBe(0);
        expect(me.social.caught[UPSET]).toBe(0.1);
      }
    }
  });

  it('a very hungry critter doesn’t give: its put-down is a plain one, where it is', () => {
    const s = pair();
    const [me, other] = face2face(s);
    holding(s, me, other);
    me.chem.drives[HUNGER] = me.genome.faces.giveBelow;
    expect(canGive(s, me, other)).toBe(false);
    expect(affordanceFor(s, me, 'drop', bodyOf(other, me))?.physical).toBe('drop');
    me.pet.attention = CRITTER;
    me.pet.action = VERBS.indexOf('drop');
    const ev: SimEvent[] = [];
    beginAction(s, me, ev);
    expect(me.pet.phase).toBe('act');
    me.brain.redecideAt = -1;
    const all: SimEvent[] = [];
    for (let t = 0; t < ticks(5); t++) all.push(...step(s, []));
    expect(all.some((e) => e.type === 'effect' && e.helped === 'give')).toBe(false);
    expect(me.social.gave).toBeUndefined();
  });

  it('holding no food, or switched off, there is no gift', () => {
    const s = pair();
    const [me, other] = face2face(s);
    const ball = s.objects.find((o) => o.kind === 'ball')!;
    me.pet.holding = ball.id;
    expect(canGive(s, me, other)).toBe(false);
    holding(s, me, other);
    me.genome.faces.help = 0;
    expect(canGive(s, me, other)).toBe(false);
  });
});

