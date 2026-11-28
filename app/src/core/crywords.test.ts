// Praise and scold words (pass 15, Rob, 11/20 and 11/21: they are its words for its two cries; any word works). A word
// said straight after a cry, a few times, becomes its word for it with no pat. Heard later it brings back a little of the
// feeling and answers a word on its mind like Pat or Scold, wearing off if never backed. "no" with a thing aims at the
// thing. Untaught, a spoken "no" is just a word.

import { describe, expect, it } from 'vitest';
import { wordsCard } from './describe.ts';
import { defaultGenome } from './genome.ts';
import { cryOf, inDoubt } from './language.ts';
import { createSim, deserialize, run, serialize, step } from './sim.ts';
import { NOTICE_SEC, knows, noDeath, provokeYelp, runUntil, teachNoun, teachVerbByPat, ticks, typeAndSay, preH3Layout } from './testkit.ts';
import { DEC } from './brain.ts';
import type { SimEvent, SimState, VerbName, YelpName } from './types.ts';
import { CLASSES, DRIVES, VERBS } from './types.ts';

const V = (v: VerbName): number => VERBS.indexOf(v);
const word = (s: SimState, text: string) => s.critters[0].lang.words.find((w) => w.text === text)!;

/** Make it cry, say the word straight after, no pat; until it knows it. Returns the pairings it took (or -1). */
function pair(s: SimState, cry: YelpName, text: string, max = 8): number {
  for (let n = 1, tries = 0; n <= max && tries < 3 * max; n++, tries++) {
    runUntil(s, () => s.tick >= s.critters[0].pet.yelpReadyAt, ticks(40));
    if (!provokeYelp(s, cry).some((e) => e.type === 'yelped' && e.kind === cry)) {
      n--;
      run(s, ticks(3));
      continue;
    }
    typeAndSay(s, text);
    if (knows(s, text, 'yelp', cry)) return n;
    run(s, ticks(1));
  }
  return -1;
}

function petWith(seed: number, words: Partial<Record<YelpName, string>>): SimState {
  const s = preH3Layout(createSim(seed, noDeath(defaultGenome()), 'full'));
  run(s, ticks(5));
  for (const [cry, text] of Object.entries(words) as [YelpName, string][]) expect(pair(s, cry, text), `${text} (seed ${seed})`).toBeGreaterThan(0);
  run(s, ticks(10));
  return s;
}

const rewardsFrom = (ev: SimEvent[], source: string) => ev.filter((e) => e.type === 'reward' && e.source === source);
const punishmentsFrom = (ev: SimEvent[], source: string) => ev.filter((e) => e.type === 'punishment' && e.source === source);

describe('teaching a praise or scold word: say it straight after the cry, no pat', () => {
  it('"no" after each scolding, "good" after each squeal: known in about three pairings', () => {
    // (Seeds 5 to 9, were 1 to 5: since CN seeds 1 and 4 chew the trampoline and the bed on the way, and are too upset by then for a
    // scolding to make it cry: 38 of 40 seeds still learn it in three.)
    // (LK: seeds 5, 6, 8, 9, 10; on seed 7 a hurt and a fright now upset it too, and by the first scolding it is too upset to cry.)
    for (const seed of [5, 6, 8, 9, 10]) {
      const s = createSim(seed, noDeath(defaultGenome()), 'full');
      run(s, ticks(5));
      const no = pair(s, 'hurt', 'no');
      expect(no, `no, seed ${seed}`).toBeGreaterThanOrEqual(2);
      expect(no, `no, seed ${seed}`).toBeLessThanOrEqual(4);
      const good = pair(s, 'delighted', 'good');
      expect(good, `good, seed ${seed}`).toBeGreaterThanOrEqual(2);
      expect(good, `good, seed ${seed}`).toBeLessThanOrEqual(5);
    }
  });

  it('a word said straight after a cry waits only a moment for a pat, so the next cry can come', () => {
    const s = createSim(6, noDeath(defaultGenome()), 'full');
    run(s, ticks(5));
    provokeYelp(s, 'hurt');
    typeAndSay(s, 'no');
    expect(s.critters[0].lang.pending.guessing).toBe(false);
    run(s, ticks(s.critters[0].genome.lang.feelHoldSec + 0.2));
    runUntil(s, () => s.tick >= s.critters[0].pet.yelpReadyAt, ticks(20));
    expect(provokeYelp(s, 'hurt').some((e) => e.type === 'yelped')).toBe(true);
  });

  it('once known, it says its word when it cries ("no!")', () => {
    const s = petWith(7, { hurt: 'no' });
    // (Taught by scolding, it is very upset, and a scolding at that point no longer hurts enough to make it yelp: upset
    // doesn't fade by itself. Calm it first, as soup or a cuddle would.)
    s.critters[0].chem.drives[DRIVES.indexOf('distress')] = 0.1;
    s.critters[0].pet.low[DRIVES.indexOf('distress')] = 0;
    runUntil(s, () => s.tick >= s.critters[0].pet.yelpReadyAt, ticks(20));
    const ev = provokeYelp(s, 'hurt');
    expect(ev.some((e) => e.type === 'yelped' && e.word === 'no')).toBe(true);
    expect(ev.some((e) => e.type === 'said' && e.text === 'no!')).toBe(true);
  });
});

describe('hearing its praise or scold word', () => {
  it('brings back a share of a pat\'s reward or a scolding\'s punishment, and changes no feeling but the voice\'s company', () => {
    // (Seed 9 since LK: on 8 it is too upset by then for a scolding to make it cry.)
    const s = petWith(9, { hurt: 'no', delighted: 'good' });
    run(s, ticks(10));
    const g = s.critters[0].genome;
    const drives = [...s.critters[0].chem.drives];
    const ev = step(s, [{ type: 'say', text: 'good' }]);
    const got = rewardsFrom(ev, '"good"');
    expect(got.length).toBe(1);
    expect(got[0].type === 'reward' && got[0].amount).toBeCloseTo(g.lang.praiseWordReward * (word(s, 'good').pull ?? 1), 5);
    // (BT: your voice, said to it, soothes lonely, bored, tired, scared and upset a little, never sore.)
    const soothes = ['loneliness', 'boredom', 'tiredness', 'fear', 'distress'];
    DRIVES.forEach((d, i) => {
      if (soothes.includes(d)) expect(s.critters[0].chem.drives[i], d).toBeLessThanOrEqual(drives[i] + 0.01);
      else expect(Math.abs(s.critters[0].chem.drives[i] - drives[i]), d).toBeLessThan(0.01);
    });
    run(s, ticks(10));
    const ev2 = step(s, [{ type: 'say', text: 'no' }]);
    expect(punishmentsFrom(ev2, '"no"').length).toBe(1);
    expect(g.lang.praiseWordReward).toBeLessThan(g.chem.patRewardFloor);
    expect(g.lang.scoldWordPunishment).toBeLessThan(0.5);
  });

  it('"good" answers a word on its mind like Pat: say "push", it pushes, "good"', () => {
    const s = petWith(19, { delighted: 'good' });
    let pushing = false;
    for (let i = 0; i < 4 && !pushing; i++) {
      typeAndSay(s, 'push');
      pushing = runUntil(s, () => s.critters[0].pet.action === V('push') && s.critters[0].pet.phase === 'act', s.critters[0].lang.pending.until - s.tick);
    }
    expect(pushing).toBe(true);
    run(s, ticks(NOTICE_SEC));
    const before = word(s, 'push').verb[V('push')];
    const ev = typeAndSay(s, 'good', 0.3);
    expect(word(s, 'push').verb[V('push')]).toBeGreaterThan(before + 0.2);
    expect(ev.some((e) => e.type === 'cryword' && e.answered)).toBe(true);
  });

  it('"jump good" doesn\'t answer "jump" from the same sentence', () => {
    const s = petWith(10, { delighted: 'good' });
    const ev = typeAndSay(s, 'jump good');
    expect(ev.some((e) => e.type === 'cryword' && e.answered)).toBe(false);
    expect(knows(s, 'jump', 'verb', 'jump')).toBe(false);
  });

  it('"no" answers like Scold: right after it carried out a word it knows, the word is in doubt', () => {
    const s = petWith(11, { hurt: 'no' });
    expect(teachVerbByPat(s, 'jump', 'eat').learned).toBe(true);
    run(s, ticks(5));
    typeAndSay(s, 'eat');
    expect(runUntil(s, () => s.critters[0].pet.action === V('jump') && s.critters[0].pet.phase === 'act', ticks(10))).toBe(true);
    const ev = typeAndSay(s, 'no', 0.3);
    expect(ev.some((e) => e.type === 'doubt' && e.word === 'eat')).toBe(true);
    expect(inDoubt(s, word(s, 'eat'))).toBe(true);
  });

  it('wears off when never backed (under half after 20), comes back when backed, and keeps its meaning', () => {
    const s = petWith(12, { delighted: 'good' });
    const g = s.critters[0].genome.lang;
    for (let i = 0; i < 20; i++) {
      typeAndSay(s, 'good');
      run(s, ticks(g.cryBackedSec + 2));
    }
    expect(word(s, 'good').pull ?? 1).toBeLessThan(0.5);
    expect(cryOf(word(s, 'good'))).toBe(VERBS.length >= 0 ? 1 : -1);
    const low = word(s, 'good').pull ?? 1;
    typeAndSay(s, 'good');
    run(s, ticks(0.5));
    step(s, [{ type: 'pat' }]);
    expect(word(s, 'good').pull ?? 1).toBeCloseTo(low + g.cryRecovers * (1 - low), 5);
    // A pat a moment before counts too.
    run(s, ticks(5));
    step(s, [{ type: 'pat' }]);
    const p = word(s, 'good').pull ?? 1;
    typeAndSay(s, 'good', 0.3);
    expect(word(s, 'good').pull ?? 1).toBeGreaterThan(p);
  });

  it('is not unlearned by being used: 30 hearings later it is still its word for the cry', () => {
    const s = petWith(13, { delighted: 'good' });
    for (let i = 0; i < 30; i++) {
      typeAndSay(s, 'good');
      run(s, ticks(2));
    }
    expect(knows(s, 'good', 'yelp', 'delighted')).toBe(true);
  });
});

describe('"no" and a thing', () => {
  it('"no candle" lands a moment later, spreads over every touching action on the candle, and doesn\'t call it over', () => {
    const s = petWith(14, { hurt: 'no' });
    expect(teachNoun(s, 'candle', 'candle', { pat: true }).learned).toBe(true);
    run(s, ticks(10));
    const CANDLE = CLASSES.indexOf('candle');
    const t = s.critters[0].brain.decision;
    const conn = (verb: VerbName) => (DEC.see + CANDLE) * t.nOut + V(verb);
    const before = ['push', 'hit', 'eat', 'grab', 'carry', 'throw'].map((v) => t.inhFast[conn(v as VerbName)]);
    const called = s.critters[0].brain.heardNoun[CANDLE];
    const ev = typeAndSay(s, 'no candle');
    expect(s.critters[0].lang.aim.at).toBeGreaterThan(s.tick - 1);
    expect(s.critters[0].brain.heardNoun[CANDLE]).toBeLessThanOrEqual(called + 1e-9);
    expect(punishmentsFrom(ev, '"no"').length).toBe(0);
    const later: SimEvent[] = [];
    for (let i = 0; i < 10; i++) for (const e of step(s)) later.push(e);
    expect(later.some((e) => e.type === 'punishment' && e.source.includes('candle'))).toBe(true);
    const after = ['push', 'hit', 'eat', 'grab', 'carry', 'throw'].map((v) => t.inhFast[conn(v as VerbName)]);
    const grew = after.filter((a, i) => a > before[i] + 1e-6).length;
    expect(grew).toBeGreaterThanOrEqual(5);
  });
});

describe('a spoken "no" it was never taught (Rob\'s open call; the plan\'s default)', () => {
  it('is an ordinary word: no punishment, no answer, and it is learned like any word', () => {
    const s = createSim(15, noDeath(defaultGenome()), 'full');
    run(s, ticks(10));
    const ev = typeAndSay(s, 'no');
    expect(punishmentsFrom(ev, '"no"').length).toBe(0);
    expect(ev.some((e) => e.type === 'cryword')).toBe(false);
    expect(word(s, 'no').timesHeard).toBe(1);
  });
});

describe('saves', () => {
  it('a pet with worn cry words and a "no candle" on its way carries on identically after a reload', () => {
    // (Seed 16 again, 11/21: since H1 and H2a met in the full room, seeds 18, 22 and 26 have the candle out of sight when
    // "no candle" is said, so nothing is aimed; 27 of seeds 1 to 30 aim, and all 30 carry on identically after the reload.)
    const s = petWith(16, { hurt: 'no', delighted: 'good' });
    teachNoun(s, 'candle', 'candle', { pat: true });
    for (let i = 0; i < 3; i++) {
      typeAndSay(s, 'good');
      run(s, ticks(5));
    }
    typeAndSay(s, 'no candle');
    expect(s.critters[0].lang.aim.at).toBeGreaterThanOrEqual(s.tick);
    const copy = deserialize(serialize(s));
    for (let i = 0; i < 100; i++) expect(step(copy)).toEqual(step(s));
    expect(serialize(copy)).toBe(serialize(s));
  });

  it('refuses a broken pull or aim', () => {
    const s = petWith(17, { delighted: 'good' });
    const good = JSON.parse(serialize(s));
    const bad1 = structuredClone(good);
    bad1.critters[0].lang.words.find((w: { text: string }) => w.text === 'good').pull = 2;
    expect(() => deserialize(JSON.stringify(bad1))).toThrow();
    const bad2 = structuredClone(good);
    bad2.critters[0].lang.aim.cls = 999;
    expect(() => deserialize(JSON.stringify(bad2))).toThrow();
  });
});

describe('the words card', () => {
  it('shows the praise and scold words\' numbers', () => {
    const g = defaultGenome();
    const lines = wordsCard(g).lines.join('\n');
    expect(lines).toContain(`${Math.round(g.lang.cryPairShare * 100)}%`);
    expect(lines).toContain(`+${g.lang.praiseWordReward}`);
    expect(lines).toContain(`+${g.lang.scoldWordPunishment}`);
    expect(lines).toContain(`${g.lang.cryBackedSec} s`);
    expect(lines).toContain(`${g.lang.scoldAimSec} s`);
  });
});
