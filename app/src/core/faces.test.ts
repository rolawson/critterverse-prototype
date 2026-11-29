// C3a: reading the other critter's face (11/28: MC7, MC10, MC11). The face a critter shows is the rules' now, and the
// same as the page chose before; each learns the other's faces from moments they share and from what it says; it is
// saved; and reading changes nothing yet.

import { describe, expect, it } from 'vitest';
import { CONTENT, FACES, LOW_FACE, faceOf, facesKnown, readFace, seesFace, showsFeeling, tickFaces } from './faces.ts';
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
const UPSET = DRIVES.indexOf('distress');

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
  // (Off a whole second, so the once-a-second fading doesn't land on the moments a test counts.)
  if (s.tick % TICK_HZ === 0) s.tick += 1;
  return [a, b];
}

function give(me: Critter, text: string, kind: MeaningKind, index: number): void {
  const zero = (n: number) => new Array<number>(n).fill(0);
  const w = { text, noun: zero(CLASSES.length), verb: zero(VERBS.length), who: zero(WHO.length), feel: zero(DRIVES.length), yelp: zero(YELPS.length), trait: zero(me.lang.words[0]?.trait.length ?? 3), body: zero(3), timesHeard: 5, known: true };
  (w[kind] as number[])[index] = 1;
  me.lang.words.push(w as unknown as Critter['lang']['words'][number]);
}

/** How many moments it has counted this face with this reading felt. */
const both = (me: Critter, face: Face, r: number): number => me.social.faces?.seen[face]?.x[r] ?? 0;
const seen = (me: Critter, face: Face): number => me.social.faces?.seen[face]?.n ?? 0;

/** `k` moments, each a counting interval apart (never on a whole second, so nothing fades between them). */
function moments(s: SimState, k: number, ev: (s: SimState) => SimEvent[] = () => []): void {
  for (let i = 0; i < k; i++) {
    tickFaces(s, ev(s));
    s.tick += ticks(s.critters[0].genome.faces.everySec);
  }
}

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

describe('C3a: learning a face by lift (MC11; HQ 11/28)', () => {
  it('counts a moment and the feelings strong in itself, at most once per face every everySec', () => {
    const s = pair();
    const [a, b] = face2face(s);
    expect(a.social.faces).toBeUndefined();
    a.chem.drives[HUNGER] = 0.99;
    b.chem.drives[UPSET] = 0.99;
    expect(faceOf(s, b)).toBe('upset');
    tickFaces(s, []);
    expect(seen(a, 'upset')).toBe(1);
    expect(both(a, 'upset', HUNGER)).toBe(1);
    expect(a.social.faces!.all.n).toBe(1);
    // (b saw a's hungry face while it was upset.)
    expect(both(b, 'hungry', UPSET)).toBe(1);
    s.tick += 1;
    tickFaces(s, []);
    expect(seen(a, 'upset')).toBe(1);
    // Calm: the moment counts as content (no feeling at 0.6 or more).
    a.chem.drives[HUNGER] = 0.1;
    s.tick += ticks(a.genome.faces.everySec);
    tickFaces(s, []);
    expect(seen(a, 'upset')).toBe(2);
    expect(both(a, 'upset', CONTENT)).toBe(1);
  });

  it('the feeling it has all the time cancels out: a face reads as the feeling that comes with it more than usual', () => {
    const s = pair();
    const [a, b] = face2face(s);
    // Always hungry itself. Ten moments of the other content, then six of the other upset while it is upset too.
    a.chem.drives[HUNGER] = 0.99;
    moments(s, 10);
    expect(readFace(a, 'content')).toBe(-1);
    b.chem.drives[UPSET] = 0.99;
    a.chem.drives[UPSET] = 0.99;
    moments(s, 5);
    // (Five times seen: not yet, `minSeen` is 6.)
    expect(readFace(a, 'upset')).toBe(-1);
    moments(s, 1);
    expect(readFace(a, 'upset')).toBe(UPSET);
    expect(readFace(a, 'content')).toBe(-1);
    expect(facesKnown(a)).toEqual([
      { face: 'content', reads: -1 },
      { face: 'upset', reads: UPSET },
      { face: 'sore', reads: PAIN },
      { face: 'scared', reads: FEAR },
      { face: 'handicapped', reads: PAIN },
      { face: 'trauma', reads: FEAR },
    ]);
  });

  it('a shared cause counts 2: its own feeling rose by riseBy within riseSec', () => {
    const s = pair();
    const [a, b] = face2face(s);
    a.chem.drives[FEAR] = 0.99;
    b.chem.drives[UPSET] = 0.99;
    tickFaces(s, []);
    // (Its fear a few seconds ago, lower by more than 0.15.)
    a.social.faces!.past = [[...a.chem.drives].map((v, d) => (d === FEAR ? 0.5 : v))];
    s.tick += ticks(a.genome.faces.everySec);
    tickFaces(s, []);
    expect(seen(a, 'upset')).toBe(2);
    expect(both(a, 'upset', FEAR)).toBe(3);
    expect(a.social.faces!.all.x[FEAR]).toBe(3);
  });

  it('a cry from the other while it shows a face counts cryWeight: hurt is sore, delighted is content', () => {
    const s = pair();
    const [a, b] = face2face(s);
    b.chem.drives[UPSET] = 0.99;
    expect(faceOf(s, b)).toBe('upset');
    const w = a.genome.faces.cryWeight;
    tickFaces(s, [{ type: 'yelped', tick: s.tick, kind: 'hurt', word: null, who: b.id }]);
    expect(both(a, 'upset', PAIN)).toBe(w);
    expect(seen(a, 'upset')).toBe(1 + w);
    expect(a.social.faces!.all.n).toBe(1 + w);
    expect(a.social.faces!.all.x[PAIN]).toBe(w);
    s.tick += 1;
    tickFaces(s, [{ type: 'yelped', tick: s.tick, kind: 'delighted', word: null, who: b.id }]);
    expect(both(a, 'upset', CONTENT)).toBe(1 + w);
    // (Its own cry, or another tick's, is not the other's.)
    s.tick += 1;
    tickFaces(s, [{ type: 'yelped', tick: s.tick - 1, kind: 'hurt', word: null, who: b.id }, { type: 'yelped', tick: s.tick, kind: 'hurt', word: null, who: a.id }]);
    expect(both(a, 'upset', PAIN)).toBe(w);
  });

  it('a feeling word from the other counts too, as the watcher knows the word; a word for the delighted cry is content', () => {
    const s = pair();
    const [a, b] = face2face(s);
    b.chem.drives[HUNGER] = 0.99;
    const w = a.genome.faces.cryWeight;
    give(a, 'nomnom', 'feel', HUNGER);
    give(a, 'yay', 'yelp', YELPS.indexOf('delighted'));
    tickFaces(s, [{ type: 'said', tick: s.tick, text: 'nomnom', who: b.id }]);
    expect(both(a, 'hungry', HUNGER)).toBe(w);
    s.tick += 1;
    tickFaces(s, [{ type: 'said', tick: s.tick, text: 'blarg', who: b.id }]);
    expect(both(a, 'hungry', HUNGER)).toBe(w);
    s.tick += 1;
    tickFaces(s, [{ type: 'said', tick: s.tick, text: 'yay', who: b.id }]);
    expect(both(a, 'hungry', CONTENT)).toBe(1 + w);
  });

  it('nothing is counted while the other is out of sight, or far off, or with learning off', () => {
    const s = pair();
    const [a, b] = face2face(s);
    b.pet.x = a.pet.x + a.genome.social.hearRange + 5;
    tickFaces(s, []);
    expect(a.social.faces).toBeUndefined();
    b.pet.x = a.pet.x + 12;
    a.genome.faces.learn = 0;
    tickFaces(s, []);
    expect(a.social.faces).toBeUndefined();
  });

  it('only faces that show a feeling are learned: asleep, hot, cold and feverish never; low states are', () => {
    expect(FACES.filter((f) => !showsFeeling(f)).sort()).toEqual(['asleep', 'cold', 'feverish', 'hot']);
    const s = pair();
    const [a, b] = face2face(s);
    a.chem.drives[FEAR] = 0.99;
    b.pet.asleep = true;
    expect(faceOf(s, b)).toBe('asleep');
    moments(s, 8, (s) => [{ type: 'yelped', tick: s.tick, kind: 'hurt', word: null, who: b.id }]);
    expect(a.social.faces?.seen.asleep).toBeUndefined();
    expect(a.social.faces?.all.n ?? 0).toBe(0);
    b.pet.asleep = false;
    b.pet.temp = 0.95;
    expect(faceOf(s, b)).toBe('hot');
    moments(s, 2);
    expect(a.social.faces?.all.n ?? 0).toBe(0);
    b.pet.temp = 0.5;
    b.pet.low[HUNGER] = 1;
    expect(faceOf(s, b)).toBe('stupor');
    moments(s, 1);
    expect(seen(a, 'stupor')).toBe(1);
  });

  it('born reading scared and sore, and their low states: never counted, never faded, never learned over (Rob, 11/28)', () => {
    const s = pair();
    const [a, b] = face2face(s);
    expect(a.genome.faces.innate).toEqual(['scared', 'sore']);
    for (const [face, r] of [['scared', FEAR], ['trauma', FEAR], ['sore', PAIN], ['handicapped', PAIN]] as const) expect(readFace(a, face), face).toBe(r);
    expect(readFace(a, 'hungry')).toBe(-1);
    // Seen scared while it is hungry and the other cries delight: nothing counted, still read as fear.
    b.chem.drives[FEAR] = 0.99;
    a.chem.drives[HUNGER] = 0.99;
    moments(s, 10, (s) => [{ type: 'yelped', tick: s.tick, kind: 'delighted', word: null, who: b.id }]);
    expect(a.social.faces?.seen.scared).toBeUndefined();
    expect(readFace(a, 'scared')).toBe(FEAR);
    // An older save (no table) still reads them: they come from the genome.
    const old = JSON.parse(serialize(s));
    for (const c of old.critters) delete c.social.faces;
    const back = deserialize(JSON.stringify(old));
    expect(readFace(back.critters[0], 'sore')).toBe(PAIN);
  });

  it('counts fade, halving every fadeHalfLifeSec', () => {
    const s = pair();
    const [a, b] = face2face(s);
    a.genome.faces.fadeHalfLifeSec = 900;
    moments(s, 8);
    const before = seen(a, 'content');
    expect(before).toBe(8);
    b.pet.x = 2000;
    const half = a.genome.faces.fadeHalfLifeSec;
    for (let t = 0; t < half * TICK_HZ; t++) {
      tickFaces(s, []);
      s.tick++;
    }
    expect(seen(a, 'content')).toBeCloseTo(before / 2, 1);
    expect(a.social.faces!.all.n).toBeCloseTo(before / 2, 1);
    expect(a.social.faces!.past.length).toBeLessThanOrEqual(a.genome.faces.riseSec + 1);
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
    broken.critters[0].social.faces = { seen: { scared: { n: -1, x: [] } }, all: { n: 0, x: [] }, at: {}, past: [] };
    expect(() => deserialize(JSON.stringify(broken))).toThrow();
  });
});

describe('C3a: reading by itself changes nothing (C3b, which acts on it, switched off)', () => {
  it('a two-critter run from a fixed seed is the same, tick by tick, with learning on and switched off', { timeout: 120_000 }, () => {
    const noHelp = (): Genome => {
      const g = noDeath(defaultGenome());
      g.faces.help = 0;
      // (C3c, teaching, switched off too: Rob's brief, 11/28.)
      g.social.teachEverySec = 0;
      return g;
    };
    const off = noHelp();
    off.faces.learn = 0;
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
    const on = runOf(noHelp());
    const none = runOf(off);
    // (Learning did happen with it on, so the comparison means something.)
    expect(on.s.critters.some((c) => (c.social.faces?.all.n ?? 0) > 0)).toBe(true);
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
