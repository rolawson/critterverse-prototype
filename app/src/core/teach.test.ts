// C3c (Rob, 11/28): critters teach each other words. The urge to teach (MC6), the teaching word, and the teacher's "yes"
// (talk.ts). The measured part is in scripts/c3c.ts.

import { describe, expect, it } from 'vitest';
import { defaultGenome } from './genome.ts';
import type { Genome } from './genome.ts';
import { addCritter, createSim, deserialize, run, serialize, step } from './sim.ts';
import { tickTalk } from './talk.ts';
import { noDeath, ticks } from './testkit.ts';
import type { Critter, MeaningKind, SimEvent, SimState } from './types.ts';
import { CLASSES, DRIVES, TICK_HZ, VERBS, WHO, YELPS } from './types.ts';

const BALL = CLASSES.indexOf('ball');
const JACK = CLASSES.indexOf('jack');
const CRITTER = CLASSES.indexOf('critter');
const PUSH = VERBS.indexOf('push');
const REST = VERBS.indexOf('rest');

function pair(seed = 1, g: Genome = noDeath(defaultGenome())): SimState {
  const s = createSim(seed, g, 'full');
  run(s, ticks(3));
  addCritter(s);
  return s;
}

/** Give it a word it knows well, as if it had been taught it. */
function give(me: Critter, text: string, kind: MeaningKind, index: number): void {
  const zero = (n: number) => new Array<number>(n).fill(0);
  const w = { text, noun: zero(CLASSES.length), verb: zero(VERBS.length), who: zero(WHO.length), feel: zero(DRIVES.length), yelp: zero(YELPS.length), trait: zero(me.lang.words[0]?.trait.length ?? 3), body: zero(3), timesHeard: 5, known: true };
  (w[kind] as number[])[index] = 1;
  me.lang.words.push(w as unknown as Critter['lang']['words'][number]);
}

function linkOf(me: Critter, text: string, kind: MeaningKind, index: number): number {
  const w = me.lang.words.find((x) => x.text === text);
  return w ? (w[kind] as number[])[index] : 0;
}

/**
 * The teacher (a) knows "ball", its urge is up; the pupil (b) is close, awake, looking at the ball and only resting (not
 * heading for it), and knows no words.
 */
function lesson(seed = 1, gap = 15): { s: SimState; a: Critter; b: Critter } {
  const s = pair(seed);
  const [a, b] = s.critters;
  a.pet.x = 100;
  b.pet.x = 100 + gap;
  for (const c of [a, b]) {
    c.pet.asleep = false;
    c.pet.lastSpokeAt = -1;
    c.lang.nounTrace.fill(0);
  }
  b.lang.words = [];
  give(a, 'ball', 'noun', BALL);
  a.social.urge = a.genome.social.urgeCap;
  a.pet.attention = JACK;
  b.pet.attention = BALL;
  b.pet.action = REST;
  b.pet.phase = 'act';
  b.lang.nounTrace[BALL] = 1;
  return { s, a, b };
}

const taughtBy = (ev: SimEvent[], a: Critter, b: Critter): SimEvent[] => ev.filter((e) => e.type === 'said' && e.who === a.id && e.to === b.id && e.taught !== undefined);

describe('C3c: with one critter nothing changes', () => {
  it('the same run with teaching on and off, and no urge', { timeout: 120_000 }, () => {
    const runOf = (every: number): string => {
      const g = noDeath(defaultGenome());
      g.social.teachEverySec = every;
      const s = createSim(7, g, 'full');
      for (let t = 0; t < ticks(120); t++) step(s, t > 0 && t % ticks(30) === 0 ? [{ type: 'say', text: 'ball' }] : []);
      expect(s.critters[0].social.urge).toBeUndefined();
      // (Everything but the genome, which differs in the one number.)
      return JSON.stringify({ ...JSON.parse(serialize(s)), critters: s.critters.map((c) => ({ ...c, genome: null })) });
    };
    expect(runOf(12)).toBe(runOf(0));
  });
});

describe('C3c: the urge to teach (MC6)', () => {
  it('builds while both are awake and close, never past the cap, and changes no feeling', () => {
    const s = pair();
    const [a, b] = s.critters;
    a.pet.x = 100;
    b.pet.x = 110;
    for (const c of [a, b]) c.pet.asleep = false;
    const drives = s.critters.map((c) => [...c.chem.drives]);
    const g = a.genome.social;
    tickTalk(s, [], []);
    expect(a.social.urge).toBeCloseTo(g.urgePerSec / TICK_HZ, 9);
    for (let t = 0; t < ticks(2 * (g.urgeCap / g.urgePerSec)); t++) {
      tickTalk(s, [], []);
      s.tick++;
      expect(a.social.urge!).toBeLessThanOrEqual(g.urgeCap);
    }
    expect(a.social.urge).toBe(g.urgeCap);
    expect(b.social.urge).toBe(g.urgeCap);
    // (No feeling moved: it is not one of the seven.)
    expect(s.critters.map((c) => [...c.chem.drives])).toEqual(drives);
  });

  it('does not build asleep, or with the other asleep, or apart', () => {
    const s = pair();
    const [a, b] = s.critters;
    a.pet.x = 100;
    b.pet.x = 110;
    a.pet.asleep = true;
    b.pet.asleep = false;
    tickTalk(s, [], []);
    expect(a.social.urge ?? 0).toBe(0);
    expect(b.social.urge ?? 0).toBe(0);
    a.pet.asleep = false;
    b.pet.x = 100 + a.genome.social.closeRange + 10;
    tickTalk(s, [], []);
    expect(a.social.urge ?? 0).toBe(0);
  });
});

describe('C3c: teaching', () => {
  it('says its word for the thing the other is looking at, to the other, and remembers it', () => {
    const { s, a, b } = lesson();
    const ev: SimEvent[] = [];
    tickTalk(s, [], ev);
    const t = taughtBy(ev, a, b);
    expect(t).toHaveLength(1);
    expect(t[0].type === 'said' && t[0].text).toBe('ball');
    expect(t[0].type === 'said' && t[0].taught).toBe(BALL);
    expect(a.social.taught).toEqual({ cls: BALL, text: 'ball', at: s.tick });
    // (C2 makes it a lesson: the pupil learns the word for what it looks at.)
    expect(linkOf(b, 'ball', 'noun', BALL)).toBeGreaterThan(0);
  });

  it('only to a pupil awake, looking at a thing (not it, not nothing) it has a word for, with the urge up, and not again within teachEverySec', () => {
    const none = (set: (x: { s: SimState; a: Critter; b: Critter }) => void): void => {
      const x = lesson();
      set(x);
      const ev: SimEvent[] = [];
      tickTalk(x.s, [], ev);
      expect(taughtBy(ev, x.a, x.b)).toHaveLength(0);
    };
    none(({ b }) => (b.pet.attention = JACK));
    none(({ b }) => (b.pet.attention = CRITTER));
    none(({ b }) => (b.pet.attention = -1));
    none(({ b }) => (b.pet.asleep = true));
    none(({ a }) => (a.social.urge = a.genome.social.teachAbove - 0.01));
    none(({ a }) => (a.genome.social.teachEverySec = 0));
    none(({ a, b }) => (b.pet.x = a.pet.x + a.genome.social.hearRange + 5));
    const { s, a, b } = lesson();
    tickTalk(s, [], []);
    a.pet.lastSpokeAt = -1;
    s.tick += ticks(a.genome.social.teachEverySec) - 1;
    const ev: SimEvent[] = [];
    tickTalk(s, [], ev);
    expect(taughtBy(ev, a, b)).toHaveLength(0);
  });

  it('it cannot see what the other knows (MC7): it teaches a word the pupil already has', () => {
    const { s, a, b } = lesson();
    give(b, 'ball', 'noun', BALL);
    const ev: SimEvent[] = [];
    tickTalk(s, [], ev);
    expect(taughtBy(ev, a, b)).toHaveLength(1);
  });
});

describe('C3c: the "yes"', () => {
  /** Teach, then a tick later the pupil heads for the ball (or not). */
  function followUp(heads: boolean, gap = 15): { a: Critter; b: Critter; ev: SimEvent[]; urge: number; likes: [number, number] } {
    const { s, a, b } = lesson(1, gap);
    tickTalk(s, [], []);
    s.tick++;
    const urge = a.social.urge!;
    const likes: [number, number] = [a.social.affinity, b.social.affinity];
    if (heads) {
      b.pet.action = PUSH;
      b.pet.phase = 'approach';
    }
    const ev: SimEvent[] = [];
    tickTalk(s, [], ev);
    return { a, b, ev, urge, likes };
  }

  it('the pupil heads for the thing: close, the teacher nuzzles it; its urge eases and both like each other more', () => {
    const { a, b, ev, urge, likes } = followUp(true);
    const yes = ev.find((e) => e.type === 'yes');
    expect(yes).toBeDefined();
    expect(yes!.who).toBe(a.id);
    expect(yes!.type === 'yes' && yes!.nuzzled).toBe(true);
    expect(yes!.type === 'yes' && yes!.to).toBe(b.id);
    expect(a.social.urge).toBeCloseTo(urge - a.genome.social.urgeEase, 9);
    expect(a.social.affinity).toBeGreaterThan(likes[0]);
    expect(b.social.affinity).toBeGreaterThan(likes[1]);
    expect(a.social.taught).toBeUndefined();
  });

  it("the yes grows the pupil's link to that word more than hearing it alone does", () => {
    const yes = followUp(true);
    const heard = followUp(false);
    expect(heard.ev.some((e) => e.type === 'yes')).toBe(false);
    const withYes = linkOf(yes.b, 'ball', 'noun', BALL);
    const alone = linkOf(heard.b, 'ball', 'noun', BALL);
    expect(alone).toBeGreaterThan(0);
    expect(withYes).toBeGreaterThan(alone);
  });

  it('saying the word is following it too', () => {
    const { s, a, b } = lesson();
    tickTalk(s, [], []);
    s.tick++;
    const ev: SimEvent[] = [{ type: 'said', tick: s.tick, text: 'ball', who: b.id }];
    tickTalk(s, [], ev);
    expect(ev.some((e) => e.type === 'yes' && e.who === a.id)).toBe(true);
  });

  it('apart, no nuzzle and no half pat, but the urge still eases', () => {
    const gap = defaultGenome().social.closeRange + 10;
    const yes = followUp(true, gap);
    const heard = followUp(false, gap);
    const e = yes.ev.find((x) => x.type === 'yes');
    expect(e && e.type === 'yes' && e.nuzzled).toBe(false);
    expect(yes.a.social.urge).toBeCloseTo(yes.urge - yes.a.genome.social.urgeEase, 9);
    expect(linkOf(yes.b, 'ball', 'noun', BALL)).toBeCloseTo(linkOf(heard.b, 'ball', 'noun', BALL), 9);
  });

  it('not followed within followSec: no yes, and it is forgotten', () => {
    const { s, a, b } = lesson();
    tickTalk(s, [], []);
    s.tick += ticks(a.genome.social.followSec) + 1;
    b.pet.action = PUSH;
    b.pet.phase = 'approach';
    a.social.urge = 0;
    const ev: SimEvent[] = [];
    tickTalk(s, [], ev);
    expect(ev.some((e) => e.type === 'yes')).toBe(false);
    expect(a.social.taught).toBeUndefined();
  });
});

describe('C3c: a pair run', () => {
  it('the same seed gives the same run, with a word to teach', () => {
    const go = (): string => {
      const s = pair(9);
      give(s.critters[0], 'ball', 'noun', BALL);
      run(s, ticks(240));
      return serialize(s);
    };
    expect(go()).toBe(go());
  });

  it('a save keeps the urge', () => {
    const s = pair(9);
    run(s, ticks(240));
    const urge = s.critters[0].social.urge;
    expect(urge).toBeGreaterThan(0);
    expect(deserialize(serialize(s)).critters[0].social.urge).toBe(urge);
  });
});
