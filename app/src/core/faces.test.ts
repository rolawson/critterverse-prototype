// C3a: reading the other critter's face (11/28: MC7, MC10, MC11). The face a critter shows is the rules' now, and the
// same as the page chose before; each learns the other's faces from moments they share and from what it says; it is
// saved; and reading changes nothing yet.

import { describe, expect, it } from 'vitest';
import { CONTENT, FACES, LOW_FACE, faceOf, facesKnown, readFace, seesFace, tickFaces } from './faces.ts';
import type { Face } from './faces.ts';
import { defaultGenome } from './genome.ts';
import type { Genome } from './genome.ts';
import { COLD, HOT, bodyTrait } from './heat.ts';
import { feverish } from './fever.ts';
import { strongestFeeling } from './inspect.ts';
import { addCritter, createSim, run, step } from './sim.ts';
import { deserialize, serialize } from './save.ts';
import { noDeath, ticks } from './testkit.ts';
import type { Critter, DriveName, MeaningKind, SimEvent, SimState } from './types.ts';
import { CLASSES, DRIVES, TICK_HZ, VERBS, WHO, YELPS } from './types.ts';

const FEAR = DRIVES.indexOf('fear');
const HUNGER = DRIVES.indexOf('hunger');
const PAIN = DRIVES.indexOf('pain');

/** The page's choice of face before C3a (view/render/critter.ts `stateOf` at e85fd29), kept here to compare against. */
function faceBefore(s: SimState, me: Critter): string {
  const FEELING_STATE: Record<DriveName, string> = { hunger: 'hungry', tiredness: 'tired', boredom: 'bored', loneliness: 'lonely', distress: 'upset', pain: 'sore', fear: 'scared' };
  const LOW_STATE: Record<DriveName, string> = { hunger: 'stupor', tiredness: 'languor', boredom: 'depression', loneliness: 'depression', distress: 'angry', pain: 'handicapped', fear: 'trauma' };
  const pet = me.pet;
  const acting = pet.phase === 'act' && pet.attention >= 0;
  if (pet.asleep || (acting && VERBS[pet.action] === 'sleep')) return 'asleep';
  let deepest = -1;
  for (let d = 0; d < DRIVES.length; d++) if ((pet.low?.[d] ?? 0) > 0 && (deepest < 0 || pet.low[d] > pet.low[deepest])) deepest = d;
  if (deepest >= 0) return LOW_STATE[DRIVES[deepest]];
  if (feverish(me)) return 'feverish';
  const heat = bodyTrait(me);
  if (heat === HOT) return 'hot';
  if (heat === COLD) return 'cold';
  const f = strongestFeeling(s, me);
  return f && f.strength >= 0.5 ? FEELING_STATE[f.drive] : 'content';
}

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
  b.pet.x = 112;
  for (const c of [a, b]) {
    c.pet.asleep = false;
    c.pet.low.fill(0);
    c.pet.fever = 0;
    c.pet.temp = 0.5;
    c.chem.drives.fill(0.1);
  }
  return [a, b];
}

function give(me: Critter, text: string, kind: MeaningKind, index: number): void {
  const zero = (n: number) => new Array<number>(n).fill(0);
  const w = { text, noun: zero(CLASSES.length), verb: zero(VERBS.length), who: zero(WHO.length), feel: zero(DRIVES.length), yelp: zero(YELPS.length), trait: zero(me.lang.words[0]?.trait.length ?? 3), body: zero(3), timesHeard: 5, known: true };
  (w[kind] as number[])[index] = 1;
  me.lang.words.push(w as unknown as Critter['lang']['words'][number]);
}

const link = (me: Critter, face: Face, r: number): number => me.social.faces?.[face]?.links[r] ?? 0;

describe('C3a: the face a critter shows is the rules\' choice, and the same as before', () => {
  it('a wide range of feeling mixes gives the face the page chose before', () => {
    const s = createSim(7, defaultGenome(), 'full');
    const me = s.critters[0];
    let seed = 12345;
    const rand = (): number => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    const seen = new Set<string>();
    for (let i = 0; i < 4000; i++) {
      for (let d = 0; d < DRIVES.length; d++) me.chem.drives[d] = rand() < 0.3 ? rand() : rand() * 0.5;
      for (let d = 0; d < DRIVES.length; d++) me.pet.low[d] = rand() < 0.04 ? rand() : 0;
      me.pet.asleep = rand() < 0.05;
      me.pet.fever = rand() < 0.05 ? 30 : 0;
      me.pet.temp = rand() < 0.15 ? rand() : 0.5;
      me.brain.selected = rand() < 0.2 ? 1 : 0;
      me.pet.phase = rand() < 0.3 ? 'act' : 'approach';
      me.pet.attention = rand() < 0.5 ? Math.floor(rand() * CLASSES.length) : -1;
      me.pet.action = Math.floor(rand() * VERBS.length);
      const now = faceOf(s, me);
      expect(now, `mix ${i}`).toBe(faceBefore(s, me));
      seen.add(now);
    }
    // (Every face comes up in the mixes, so the comparison covers each branch.)
    expect([...seen].sort()).toEqual([...FACES].sort());
    expect(LOW_FACE.boredom).toBe('depression');
  });
});

describe('C3a: seeing the other\'s face', () => {
  it('only while awake, with the other in sight and within hearing', () => {
    const s = pair();
    const [a, b] = face2face(s);
    expect(seesFace(s, a, b)).toBe(true);
    a.pet.asleep = true;
    expect(seesFace(s, a, b)).toBe(false);
    a.pet.asleep = false;
    b.pet.x = a.pet.x + a.genome.social.hearRange + 5;
    expect(seesFace(s, a, b)).toBe(false);
  });
});

describe('C3a: learning a face (MC11)', () => {
  it('a shared fright: its own fear at 0.6 or more while the other looks scared moves scared toward fear, a step at a time', () => {
    const s = pair();
    const [a, b] = face2face(s);
    expect(a.social.faces).toBeUndefined();
    a.chem.drives[FEAR] = 0.99;
    b.chem.drives[FEAR] = 0.99;
    expect(faceOf(s, b)).toBe('scared');
    tickFaces(s, []);
    expect(link(a, 'scared', FEAR)).toBeCloseTo(0.25, 6);
    // (b was as frightened, and saw a scared face too.)
    expect(link(b, 'scared', FEAR)).toBeCloseTo(0.25, 6);
    // At most once a moment.
    s.tick += 1;
    tickFaces(s, []);
    expect(link(a, 'scared', FEAR)).toBeCloseTo(0.25, 6);
    expect(readFace(a, 'scared')).toBe(-1);
    s.tick += ticks(a.genome.faces.everySec);
    tickFaces(s, []);
    expect(link(a, 'scared', FEAR)).toBeCloseTo(0.4375, 3);
    s.tick += ticks(a.genome.faces.everySec);
    tickFaces(s, []);
    expect(link(a, 'scared', FEAR)).toBeGreaterThan(0.5);
    expect(readFace(a, 'scared')).toBe(FEAR);
    expect(facesKnown(a)).toEqual([{ face: 'scared', reads: FEAR }]);
  });

  it('a weak feeling teaches nothing, and its own calm teaches nothing (content comes only from what the other says)', () => {
    const s = pair();
    const [a, b] = face2face(s);
    a.chem.drives[FEAR] = 0.4;
    b.chem.drives[FEAR] = 0.99;
    tickFaces(s, []);
    expect(link(a, 'scared', FEAR)).toBe(0);
    // All quiet: calm, it learns nothing from the face it sees.
    a.chem.drives.fill(0.1);
    s.tick += ticks(4);
    tickFaces(s, []);
    expect(a.social.faces).toBeUndefined();
    // A word it knows for the delighted cry, from the other: content.
    give(a, 'yay', 'yelp', YELPS.indexOf('delighted'));
    s.tick += ticks(4);
    tickFaces(s, [{ type: 'said', tick: s.tick, text: 'yay', who: b.id }]);
    expect(link(a, 'scared', CONTENT)).toBeCloseTo(0.25, 6);
  });

  it('a cry from the other while it shows a face counts the same: hurt is sore, delighted is content', () => {
    const s = pair();
    const [a, b] = face2face(s);
    a.chem.drives[HUNGER] = 0.5;
    a.chem.drives[FEAR] = 0.5;
    b.chem.drives[PAIN] = 0.99;
    const face = faceOf(s, b);
    expect(face).toBe('sore');
    const ev: SimEvent[] = [{ type: 'yelped', tick: s.tick, kind: 'hurt', word: null, who: b.id }];
    tickFaces(s, ev);
    expect(link(a, 'sore', PAIN)).toBeCloseTo(0.25, 6);
    s.tick += ticks(4);
    tickFaces(s, [{ type: 'yelped', tick: s.tick, kind: 'delighted', word: null, who: b.id }]);
    expect(link(a, 'sore', CONTENT)).toBeGreaterThan(0);
    // (Its own cry, or another tick's, is not the other's.)
    const before = link(a, 'sore', PAIN);
    s.tick += ticks(4);
    tickFaces(s, [{ type: 'yelped', tick: s.tick - 1, kind: 'hurt', word: null, who: b.id }, { type: 'yelped', tick: s.tick, kind: 'hurt', word: null, who: a.id }]);
    expect(link(a, 'sore', PAIN)).toBeLessThanOrEqual(before);
  });

  it('a feeling word from the other counts too, as the watcher knows the word', () => {
    const s = pair();
    const [a, b] = face2face(s);
    a.chem.drives[FEAR] = 0.5;
    a.chem.drives[HUNGER] = 0.5;
    b.chem.drives[HUNGER] = 0.99;
    give(a, 'nomnom', 'feel', HUNGER);
    tickFaces(s, [{ type: 'said', tick: s.tick, text: 'nomnom', who: b.id }]);
    expect(link(a, 'hungry', HUNGER)).toBeCloseTo(0.25, 6);
    // A word it doesn't know teaches nothing.
    s.tick += ticks(4);
    tickFaces(s, [{ type: 'said', tick: s.tick, text: 'blarg', who: b.id }]);
    expect(link(a, 'hungry', HUNGER)).toBeLessThanOrEqual(0.25);
  });

  it('nothing is learned while the other is out of sight, or far off', () => {
    const s = pair();
    const [a, b] = face2face(s);
    a.chem.drives[FEAR] = 0.99;
    b.chem.drives[FEAR] = 0.99;
    b.pet.x = a.pet.x + a.genome.social.hearRange + 5;
    tickFaces(s, []);
    expect(link(a, 'scared', FEAR)).toBe(0);
  });

  it('links fade slowly toward 0, halving every fadeHalfLifeSec', () => {
    const s = pair();
    const [a] = face2face(s);
    a.social.faces = { scared: { links: [0, 0, 0, 0, 0, 0, 0.8, 0], at: new Array(8).fill(-1) } };
    s.critters[1].pet.x = 2000;
    const half = a.genome.faces.fadeHalfLifeSec;
    for (let t = 0; t < half * TICK_HZ; t++) {
      tickFaces(s, []);
      s.tick++;
    }
    expect(link(a, 'scared', FEAR)).toBeCloseTo(0.4, 2);
  });
});

describe('C3a: saved and loaded', () => {
  it('the table goes with the critter, and an older save loads with none', () => {
    const s = pair();
    const [a, b] = face2face(s);
    a.chem.drives[FEAR] = 0.99;
    b.chem.drives[FEAR] = 0.99;
    tickFaces(s, []);
    const back = deserialize(serialize(s));
    expect(back.critters[0].social.faces).toEqual(a.social.faces);
    const old = JSON.parse(serialize(s));
    for (const c of old.critters) delete c.social.faces;
    expect(deserialize(JSON.stringify(old)).critters[0].social.faces).toBeUndefined();
    const broken = JSON.parse(serialize(s));
    broken.critters[0].social.faces = { scared: { links: [2], at: [] } };
    expect(() => deserialize(JSON.stringify(broken))).toThrow();
  });
});

describe('C3a: reading changes nothing yet', () => {
  it('a two-critter run from a fixed seed is the same, tick by tick, with learning on and switched off', { timeout: 120_000 }, () => {
    const off = noDeath(defaultGenome());
    off.faces.step = 0;
    const runOf = (g: Genome): { trace: string[]; s: SimState } => {
      const s = createSim(11, g, 'full');
      step(s, [{ type: 'add' }]);
      const trace: string[] = [];
      for (let t = 0; t < ticks(300); t++) {
        const commands = t > 0 && t % ticks(30) === 0 ? [{ type: 'pat' as const }] : [];
        step(s, commands);
        trace.push(`${s.rng}|${s.critters.map((c) => `${c.chem.drives.map((d) => d.toFixed(12)).join(',')}:${c.pet.action}:${c.pet.attention}:${c.pet.phase}:${c.pet.x.toFixed(6)}`).join('|')}`);
      }
      return { trace, s };
    };
    const on = runOf(noDeath(defaultGenome()));
    const none = runOf(off);
    // (Learning did happen with it on, so the comparison means something.)
    expect(on.s.critters.some((c) => facesKnown(c).length > 0)).toBe(true);
    expect(none.s.critters.every((c) => c.social.faces === undefined)).toBe(true);
    for (let t = 0; t < on.trace.length; t++) if (on.trace[t] !== none.trace[t]) expect(on.trace[t], `tick ${t}`).toBe(none.trace[t]);
  });

  it('with one critter nothing new runs', () => {
    const s = createSim(5, noDeath(defaultGenome()), 'full');
    s.critters[0].chem.drives[FEAR] = 0.99;
    run(s, ticks(60));
    expect(s.critters[0].social.faces).toBeUndefined();
  });
});
