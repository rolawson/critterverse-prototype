// C2: critters talk to each other (11/22). One test or more for each of C2's done-when checks that a test can show
// (research/critters-temperature-time.md); the measured ones are in scripts/c2.ts.

import { describe, expect, it } from 'vitest';
import { defaultGenome } from './genome.ts';
import { hear } from './language.ts';
import { rememberHurt } from './others.ts';
import { addCritter, createSim, run, serialize, step } from './sim.ts';
import { tickTalk } from './talk.ts';
import { candleOf, noDeath, ticks } from './testkit.ts';
import type { Command, Critter, MeaningKind, SimEvent, SimState } from './types.ts';
import { CLASSES, DRIVES, VERBS, WHO, YELPS } from './types.ts';

const BALL = CLASSES.indexOf('ball');
const JACK = CLASSES.indexOf('jack');
const CANDLE = CLASSES.indexOf('candle');
const CRITTER = CLASSES.indexOf('critter');
const PUSH = VERBS.indexOf('push');
const COME = VERBS.indexOf('come');
const LONELY = DRIVES.indexOf('loneliness');

function pair(seed = 1): SimState {
  const s = createSim(seed, noDeath(defaultGenome()), 'full');
  run(s, ticks(3));
  addCritter(s);
  return s;
}

/** Give it a word it knows well, as if it had been taught it. */
function give(me: Critter, text: string, kind: MeaningKind, index: number): void {
  const zero = (n: number) => new Array<number>(n).fill(0);
  const w = { text, noun: zero(CLASSES.length), verb: zero(VERBS.length), who: zero(WHO.length), feel: zero(DRIVES.length), yelp: zero(YELPS.length), trait: zero(3), body: zero(3), timesHeard: 5, known: true };
  w.trait = zero(me.lang.words[0]?.trait.length ?? w.trait.length);
  (w[kind] as number[])[index] = 1;
  me.lang.words.push(w as unknown as Critter['lang']['words'][number]);
}

function linkOf(me: Critter, text: string, kind: MeaningKind, index: number): number {
  const w = me.lang.words.find((x) => x.text === text);
  return w ? (w[kind] as number[])[index] : 0;
}

/** Both near each other, awake, each looking at a thing and doing something to it. */
function place(_s: SimState, a: Critter, b: Critter, att: [number, number], act: [number, number] = [PUSH, PUSH]): void {
  a.pet.x = 100;
  b.pet.x = 115;
  for (const c of [a, b]) c.pet.asleep = false;
  a.pet.attention = att[0];
  b.pet.attention = att[1];
  a.pet.action = act[0];
  b.pet.action = act[1];
  // (What it learns a word against is what has been on its mind: its traces, as when you speak.)
  for (const [c, i] of [[a, 0], [b, 1]] as const) {
    c.lang.nounTrace.fill(0);
    c.lang.verbTrace.fill(0);
    if (att[i] >= 0) c.lang.nounTrace[att[i]] = 1;
    c.lang.verbTrace[act[i]] = 1;
  }
}

function said(s: SimState, from: Critter, text: string, to?: number): SimEvent {
  return to === undefined ? { type: 'said', tick: s.tick, text, who: from.id } : { type: 'said', tick: s.tick, text, to, who: from.id };
}

describe('C2: learning from what the other says (MC4)', () => {
  it("learns the other's word for what both look at, at half the rate of your words", () => {
    const s = pair();
    const [a, b] = s.critters;
    give(a, 'ball', 'noun', BALL);
    place(s, a, b, [BALL, BALL]);
    tickTalk(s, [], [said(s, a, 'ball')]);
    const fromOther = linkOf(b, 'ball', 'noun', BALL);
    expect(fromOther).toBeGreaterThan(0);
    expect(b.lang.words.find((w) => w.text === 'ball')!.from).toBe(a.id);

    const s2 = pair();
    const [a2, b2] = s2.critters;
    place(s2, a2, b2, [BALL, BALL]);
    hear(s2, b2, 'ball', [], true);
    // (About hearShare of it: the rest of the word's links settle around it a little differently.)
    const ratio = fromOther / linkOf(b2, 'ball', 'noun', BALL);
    expect(ratio).toBeGreaterThan(defaultGenome().social.hearShare - 0.1);
    expect(ratio).toBeLessThan(defaultGenome().social.hearShare + 0.1);
  });

  it('heard while it looks at something else, the word teaches it nothing', () => {
    const s = pair();
    const [a, b] = s.critters;
    give(a, 'ball', 'noun', BALL);
    place(s, a, b, [BALL, JACK]);
    tickTalk(s, [], [said(s, a, 'ball')]);
    expect(b.lang.words.some((w) => w.text === 'ball')).toBe(false);
  });

  it('the word for the action teaches it only if it is doing that too', () => {
    const s = pair();
    const [a, b] = s.critters;
    give(a, 'push', 'verb', PUSH);
    give(a, 'ball', 'noun', BALL);
    place(s, a, b, [BALL, BALL], [PUSH, COME]);
    tickTalk(s, [], [said(s, a, 'push ball')]);
    expect(b.lang.words.some((w) => w.text === 'push')).toBe(false);
    place(s, a, b, [BALL, BALL], [PUSH, PUSH]);
    tickTalk(s, [], [said(s, a, 'push ball')]);
    expect(linkOf(b, 'push', 'verb', PUSH)).toBeGreaterThan(0);
  });

  it("looking at the speaker, it learns only the speaker's name for itself, as the other's name", () => {
    const s = pair();
    const [a, b] = s.critters;
    give(a, 'mo', 'who', WHO.indexOf('self'));
    give(a, 'ball', 'noun', BALL);
    place(s, a, b, [BALL, CRITTER]);
    tickTalk(s, [], [said(s, a, 'mo push ball')]);
    expect(linkOf(b, 'mo', 'noun', CRITTER)).toBeGreaterThan(0);
    expect(b.lang.words.some((w) => w.text === 'ball')).toBe(false);
  });

  it('on a tick you spoke, its echo of your words does not teach the other twice; asleep or out of range it hears nothing', () => {
    const s = pair();
    const [a, b] = s.critters;
    give(a, 'ball', 'noun', BALL);
    place(s, a, b, [BALL, BALL]);
    tickTalk(s, [{ type: 'say', text: 'ball' }], [said(s, a, 'ball')]);
    expect(b.lang.words.some((w) => w.text === 'ball')).toBe(false);
    b.pet.asleep = true;
    tickTalk(s, [], [said(s, a, 'ball')]);
    expect(b.lang.words.some((w) => w.text === 'ball')).toBe(false);
    b.pet.asleep = false;
    b.pet.x = a.pet.x + defaultGenome().social.hearRange + 1;
    tickTalk(s, [], [said(s, a, 'ball')]);
    expect(b.lang.words.some((w) => w.text === 'ball')).toBe(false);
  });

  it('a pair that both know nothing at the start never tells each other anything', () => {
    const s = pair(4);
    const ev = run(s, ticks(120));
    expect(ev.some((e) => e.type === 'said' && e.to !== undefined)).toBe(false);
  });
});

describe('C2: telling the other (MC5)', () => {
  function warnSetup(): { s: SimState; a: Critter; b: Critter } {
    const s = pair();
    const [a, b] = s.critters;
    for (const c of [a, b]) {
      give(c, 'no', 'yelp', YELPS.indexOf('hurt'));
      give(c, 'candle', 'noun', CANDLE);
    }
    const candle = candleOf(s);
    candle.state = 'lit';
    rememberHurt(a, candle);
    place(s, a, b, [JACK, CANDLE]);
    a.pet.lastSpokeAt = -1;
    b.pet.phase = 'approach';
    return { s, a, b };
  }

  it('it remembers what hurt it, once for each way it was', () => {
    const { s, a } = warnSetup();
    rememberHurt(a, candleOf(s));
    expect(a.social.hurtBy).toEqual([{ cls: CANDLE, state: 'lit' }]);
  });

  it('"no candle" when the other heads for the lit candle that hurt it; the other takes it as from you and likes it a little less', () => {
    const { s, a, b } = warnSetup();
    const before = b.social.affinity = 0.5;
    const ev: SimEvent[] = [];
    tickTalk(s, [], ev);
    expect(ev.some((e) => e.type === 'said' && e.text === 'no candle' && e.to === b.id && e.who === a.id)).toBe(true);
    expect(b.lang.aim.cls).toBe(CANDLE);
    expect(b.social.affinity).toBeLessThan(before);
    expect(b.social.told?.how).toBe('warn');
  });

  it('not while the candle is out, not to a critter heading elsewhere, and not again within warnEverySec', () => {
    let { s, a, b } = warnSetup();
    candleOf(s).state = 'out';
    let ev: SimEvent[] = [];
    tickTalk(s, [], ev);
    expect(ev.some((e) => e.type === 'said')).toBe(false);
    ({ s, a, b } = warnSetup());
    b.pet.attention = JACK;
    ev = [];
    tickTalk(s, [], ev);
    expect(ev.some((e) => e.type === 'said')).toBe(false);
    ({ s, a, b } = warnSetup());
    tickTalk(s, [], []);
    a.pet.lastSpokeAt = -1;
    s.tick += ticks(defaultGenome().social.warnEverySec) - 1;
    ev = [];
    tickTalk(s, [], ev);
    expect(ev.some((e) => e.type === 'said' && e.to !== undefined)).toBe(false);
  });

  it('turning away from the candle after the warning is following it: the biggest rise in affinity', () => {
    const { s, a, b } = warnSetup();
    tickTalk(s, [], []);
    const after = b.social.affinity;
    s.tick++;
    b.pet.attention = JACK;
    const ev: SimEvent[] = [];
    tickTalk(s, [], ev);
    expect(ev.some((e) => e.type === 'followed' && e.who === b.id && e.by === a.id && e.how === 'warn')).toBe(true);
    expect(b.social.affinity - after).toBeCloseTo((1 - after) * 2 * defaultGenome().social.meetRise, 6);
  });

  it("told with a word it doesn't know, it learns the word for the thing it is heading for", () => {
    const { s, a, b } = warnSetup();
    b.lang.words = b.lang.words.filter((w) => w.text !== 'candle');
    tickTalk(s, [], []);
    expect(linkOf(b, 'candle', 'noun', CANDLE)).toBeGreaterThan(0);
    expect(b.lang.aim.cls).toBe(-1);
    expect(a.social.warnedAt).toBe(s.tick);
  });

  it('lonely and apart, it calls the other by name, and the other comes over', () => {
    let came = 0;
    for (const seed of [1, 2, 3, 4, 5]) {
      const s = pair(seed);
      const [a, b] = s.critters;
      give(a, 'bo', 'noun', CRITTER);
      give(b, 'bo', 'who', WHO.indexOf('self'));
      a.pet.x = 60;
      b.pet.x = 160;
      a.chem.drives[LONELY] = 0.95;
      const ev: SimEvent[] = [];
      for (let t = 0; t < ticks(10); t++) {
        a.chem.drives[LONELY] = Math.max(a.chem.drives[LONELY], 0.95);
        for (const e of step(s)) ev.push(e);
      }
      expect(ev.some((e) => e.type === 'said' && e.text === 'bo' && e.to === b.id)).toBe(true);
      if (ev.some((e) => e.type === 'followed' && e.how === 'call')) came++;
    }
    expect(came).toBeGreaterThanOrEqual(3);
  });

  it('the same seed and the same commands give the same run, with two critters talking', () => {
    const go = (): string => {
      const s = pair(7);
      const [a, b] = s.critters;
      for (const c of [a, b]) {
        give(c, 'ball', 'noun', BALL);
        give(c, 'push', 'verb', PUSH);
      }
      give(a, 'bo', 'noun', CRITTER);
      const cmds: Command[] = [{ type: 'say', text: 'ball' }];
      step(s, cmds);
      run(s, ticks(60));
      return serialize(s);
    };
    expect(go()).toBe(go());
  });
});

describe('C2: with one critter nothing changes', () => {
  it('tickTalk does nothing alone', () => {
    const s = createSim(3, defaultGenome(), 'full');
    const before = serialize(s);
    tickTalk(s, [], [{ type: 'said', tick: 0, text: 'ball', who: 0 }]);
    expect(serialize(s)).toBe(before);
  });
});
