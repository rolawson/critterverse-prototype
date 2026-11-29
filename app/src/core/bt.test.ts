// BT: teaching (Rob, 11/25 and 11/23; the 11/22 plan). Its own name given anew; "no" taught as a scold; scold, then pat,
// to fix a wrong word; two words for one thing; "sleep" taught while it sleeps; and being taught, patted or scolded
// soothes, no lower than the teaching floor.

import { afterEach, describe, expect, it } from 'vitest';
import { defaultGenome, RETUNED_BT } from './genome.ts';
import { setHarmDial } from './harm.ts';
import { cryOf, inDoubt, meaningOf, wordFor } from './language.ts';
import { asOneCritterSave, createSim, deserialize, run, serialize, step } from './sim.ts';
import { NOTICE_SEC, knows, noDeath, preH3Layout, runUntil, teachNameByTap, teachNoun, teachVerbByPat, ticks, typeAndSay } from './testkit.ts';
import type { DriveName, SimEvent, SimState } from './types.ts';
import { DRIVES, VERBS, YELPS } from './types.ts';

afterEach(() => setHarmDial(1));

const D = (d: DriveName): number => DRIVES.indexOf(d);
const V = (v: string): number => VERBS.indexOf(v as never);
const HURT = YELPS.indexOf('hurt');
const word = (s: SimState, text: string) => s.critters[0].lang.words.find((w) => w.text === text);
const nameOf = (s: SimState): string | undefined => wordFor(s.critters[0], 'who', 0)?.text;

/** Named "mochi" by tapping, and called by it a few times. */
function named(seed: number): SimState {
  const s = createSim(seed, noDeath(defaultGenome()), 'full');
  run(s, ticks(5));
  expect(teachNameByTap(s, 'mochi').learned).toBe(true);
  for (let i = 0; i < 5; i++) {
    typeAndSay(s, 'mochi');
    run(s, ticks(10));
  }
  return s;
}

/** Tap, say, Pat. */
function tapSayPat(s: SimState, text: string): void {
  step(s, [{ type: 'select' }]);
  typeAndSay(s, text);
  run(s, ticks(1));
  step(s, [{ type: 'pat' }]);
  run(s, ticks(2));
}

describe('its own name, given anew (Rob, 11/25)', () => {
  it('its name, said to it, is answered and not worn away', () => {
    const s = named(1);
    const before = word(s, 'mochi')!.who[0];
    for (let i = 0; i < 10; i++) {
      typeAndSay(s, 'mochi');
      run(s, ticks(5));
    }
    expect(word(s, 'mochi')!.who[0]).toBeCloseTo(before, 6);
    expect(nameOf(s)).toBe('mochi');
  });

  it('a new name, tapped and patted, takes over within a few rounds even while it feels something, and stays', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const s = named(seed);
      // Plainly hungry: a word said tapped would once have gone to the hunger, round after round.
      s.critters[0].chem.drives[D('hunger')] = 0.75;
      let rounds = 0;
      while (nameOf(s) !== 'pip' && rounds < 5) {
        tapSayPat(s, 'pip');
        rounds++;
      }
      expect(nameOf(s), `seed ${seed}`).toBe('pip');
      expect(rounds, `seed ${seed}`).toBeLessThanOrEqual(3);
      expect(word(s, 'mochi')!.who[0], `seed ${seed}`).toBeLessThan(word(s, 'pip')!.who[0]);
      run(s, ticks(120));
      expect(nameOf(s), `seed ${seed}`).toBe('pip');
    }
  });

  it('a feeling word tapped once still goes to the feeling', () => {
    const s = named(2);
    s.critters[0].chem.drives[D('hunger')] = 0.9;
    tapSayPat(s, 'famished');
    expect(knows(s, 'famished', 'feel', 'hungry')).toBe(true);
    expect(nameOf(s)).toBe('mochi');
    // Said tapped again long after (past renameWithinSec), it is still the feeling, and its name is untouched.
    run(s, ticks(defaultGenome().lang.renameWithinSec + 5));
    s.critters[0].chem.drives[D('hunger')] = 0.9;
    const name = word(s, 'mochi')!.who[0];
    tapSayPat(s, 'famished');
    expect(knows(s, 'famished', 'feel', 'hungry')).toBe(true);
    // (TF: no lower; it may say its own name in between, which firms it a little.)
    expect(word(s, 'mochi')!.who[0]).toBeGreaterThanOrEqual(name - 1e-6);
  });

  it('a scolding just after it answers to its name weakens the name by wrongWordDown, with no doubt', () => {
    const s = named(3);
    const before = word(s, 'mochi')!.who[0];
    typeAndSay(s, 'mochi');
    run(s, ticks(NOTICE_SEC));
    const ev = step(s, [{ type: 'scold' }]);
    expect(word(s, 'mochi')!.who[0]).toBeCloseTo(before * (1 - defaultGenome().lang.wrongWordDown), 5);
    expect(inDoubt(s, word(s, 'mochi')!)).toBe(false);
    expect(ev.some((e) => e.type === 'doubt' && e.word === 'mochi')).toBe(true);
  });
});

describe('"no" as a scold (Rob, 11/25)', () => {
  it('a word and then the Scold button make it its scold word in a few goes, never a feeling or the other cry', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const s = createSim(seed, noDeath(defaultGenome()), 'full');
      run(s, ticks(8));
      let goes = 0;
      while (goes < 6 && cryOf(word(s, 'no') ?? ({ known: false } as never)) !== HURT) {
        runUntil(s, () => s.tick >= s.critters[0].pet.yelpReadyAt, ticks(20));
        typeAndSay(s, 'no');
        run(s, ticks(NOTICE_SEC + 0.6));
        step(s, [{ type: 'scold' }]);
        run(s, ticks(3));
        goes++;
        const w = word(s, 'no')!;
        expect(Math.max(...w.feel, w.yelp[YELPS.indexOf('delighted')]), `seed ${seed}`).toBeLessThan(0.15);
      }
      expect(cryOf(word(s, 'no')!), `seed ${seed}`).toBe(HURT);
      expect(goes, `seed ${seed}`).toBeLessThanOrEqual(5);
      // And it works as one: said, it is a scolding's punishment.
      run(s, ticks(10));
      const ev = step(s, [{ type: 'say', text: 'no' }]);
      expect(ev.some((e) => e.type === 'punishment' && e.source === '"no"'), `seed ${seed}`).toBe(true);
    }
  });

  it('a scolding long after the word is the usual "no, not that", not a scold word', () => {
    const s = createSim(2, noDeath(defaultGenome()), 'full');
    run(s, ticks(8));
    typeAndSay(s, 'zorp');
    run(s, ticks(defaultGenome().lang.scoldPairSec + 1));
    step(s, [{ type: 'scold' }]);
    expect(word(s, 'zorp')!.yelp[HURT]).toBeLessThan(0.05);
  });
});

/** "eat" learned for jumping, used a few times (as wrongword.test.ts does). */
function wrongEat(seed: number): SimState {
  const s = preH3Layout(createSim(seed, noDeath(defaultGenome()), 'full'));
  run(s, ticks(5));
  expect(teachVerbByPat(s, 'jump', 'eat').learned).toBe(true);
  for (let i = 0; i < 5; i++) {
    typeAndSay(s, 'eat');
    if (runUntil(s, () => s.critters[0].pet.action === V('jump') && s.critters[0].pet.phase === 'act', ticks(10))) {
      run(s, ticks(NOTICE_SEC));
      step(s, [{ type: 'pat' }]);
    }
    run(s, ticks(3));
  }
  expect(knows(s, 'eat', 'verb', 'jump')).toBe(true);
  return s;
}

describe('scold, then pat (the 11/22 plan, change 3)', () => {
  it('the scolding starts it guessing at once, and a pat when it next eats by itself moves the word over', () => {
    // (`node scripts/bt.ts fix 30`: 26 of 30 in one round.)
    let fixed = 0;
    let corrected = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
      const s = wrongEat(seed);
      typeAndSay(s, 'eat');
      expect(runUntil(s, () => s.critters[0].pet.action === V('jump') && s.critters[0].pet.phase === 'act', ticks(10))).toBe(true);
      run(s, ticks(NOTICE_SEC));
      // (Already mid-jump when told, the jump isn't the word carried out, and the scolding isn't a correction.)
      if (!step(s, [{ type: 'scold' }]).some((e) => e.type === 'doubt')) continue;
      corrected++;
      const p = s.critters[0].lang.pending;
      expect(p.texts).toEqual(['eat']);
      expect(p.guessing && p.byScold).toBe(true);
      s.critters[0].chem.drives[D('hunger')] = 0.55;
      if (runUntil(s, () => s.critters[0].pet.action === V('eat') && s.critters[0].pet.phase === 'act', ticks(20))) {
        run(s, ticks(NOTICE_SEC));
        step(s, [{ type: 'pat' }]);
      }
      if (knows(s, 'eat', 'verb', 'eat')) fixed++;
    }
    expect(corrected).toBeGreaterThanOrEqual(8);
    expect(fixed).toBeGreaterThanOrEqual(corrected - 3);
  });

  it('a second scolding of the same act leaves the word alone', () => {
    const s = wrongEat(8);
    typeAndSay(s, 'eat');
    runUntil(s, () => s.critters[0].pet.action === V('jump') && s.critters[0].pet.phase === 'act', ticks(10));
    step(s, [{ type: 'scold' }]);
    const once = word(s, 'eat')!.verb[V('jump')];
    step(s, [{ type: 'scold' }]);
    expect(word(s, 'eat')!.verb[V('jump')]).toBe(once);
  });
});

describe('two words for one thing (the 11/22 plan, change 2)', () => {
  it('a pat cuts a word another word already means by mutualExclusivityPat, hearing by the full mutualExclusivity', () => {
    const g = defaultGenome().lang;
    expect(g.mutualExclusivityPat).toBeLessThan(g.mutualExclusivity);
    expect(g.mutualExclusivityPat).toBeGreaterThan(0);
  });
});

describe('"sleep" taught while it sleeps (the 11/22 plan, change 1)', () => {
  function asleep(seed: number): SimState {
    const s = createSim(seed, noDeath(defaultGenome()), 'full');
    run(s, ticks(5));
    s.critters[0].chem.drives[D('tiredness')] = 0.85;
    expect(runUntil(s, () => s.critters[0].pet.asleep, ticks(240))).toBe(true);
    run(s, ticks(3));
    return s;
  }

  it('one word stirs it and it sleeps on; a second within wordWakeWindowSec wakes it', () => {
    const s = asleep(1);
    typeAndSay(s, 'zap');
    run(s, ticks(2));
    expect(s.critters[0].pet.asleep).toBe(true);
    const ev = typeAndSay(s, 'zap');
    expect(ev.some((e) => e.type === 'sleep' && !e.asleep && e.by === 'you')).toBe(true);
    expect(s.critters[0].pet.action).toBe(V('wake up'));
  });

  it('a word it knows for something to do wakes it on the first', () => {
    const s = createSim(2, noDeath(defaultGenome()), 'full');
    run(s, ticks(5));
    expect(teachVerbByPat(s, 'jump', 'jupi').learned).toBe(true);
    s.critters[0].chem.drives[D('tiredness')] = 0.85;
    expect(runUntil(s, () => s.critters[0].pet.asleep, ticks(240))).toBe(true);
    run(s, ticks(3));
    typeAndSay(s, 'jupi');
    expect(runUntil(s, () => !s.critters[0].pet.asleep || s.critters[0].pet.action === V('wake up'), ticks(3))).toBe(true);
  });

  it('"sleep" said while it sleeps, then a pat, is learned for sleeping, and not for the bed', () => {
    for (const seed of [1, 2, 3, 4]) {
      const s = asleep(seed);
      typeAndSay(s, 'sleep');
      run(s, ticks(1));
      expect(s.critters[0].pet.asleep, `seed ${seed}`).toBe(true);
      step(s, [{ type: 'pat' }]);
      expect(knows(s, 'sleep', 'verb', 'sleep'), `seed ${seed}`).toBe(true);
    }
  });

  it('asleep, its eyes are shut: what it lay down on fades from its mind', () => {
    const s = asleep(1);
    const at = s.critters[0].pet.attention;
    // (GF step C: tired, the things it can sleep on draw its eye harder, so it may lie down with the doll, a shorter sleep:
    // 12 s, still asleep.)
    run(s, ticks(12));
    expect(s.critters[0].pet.asleep).toBe(true);
    expect(s.critters[0].lang.nounTrace[at]).toBeLessThan(0.5);
  });
});

describe('soothing (Rob, 11/23)', () => {
  /** A critter with every feeling at `at`, held still. */
  function level(at: number): SimState {
    const s = createSim(3, undefined, 'full');
    for (let d = 0; d < DRIVES.length; d++) s.critters[0].chem.drives[d] = at;
    return s;
  }
  /** How far each feeling moved in one tick with the commands, against one with none. */
  function moved(at: number, commands: Parameters<typeof step>[1]): Record<DriveName, number> {
    const a = level(at);
    const b = level(at);
    step(a, commands);
    step(b, []);
    return Object.fromEntries(DRIVES.map((d) => [d, b.critters[0].chem.drives[D(d)] - a.critters[0].chem.drives[D(d)]])) as Record<DriveName, number>;
  }
  const c = defaultGenome().chem;

  it('a pat soothes sore, lonely, bored, scared and upset, and not tired', () => {
    const m = moved(0.6, [{ type: 'pat' }]);
    expect(m.pain).toBeCloseTo(c.patSoreRelief, 4);
    expect(m.boredom).toBeCloseTo(c.patBoredomRelief, 4);
    expect(m.loneliness).toBeCloseTo(c.patLonelinessRelief, 4);
    expect(m.fear).toBeCloseTo(c.patFearRelief, 4);
    expect(m.distress).toBeCloseTo(c.patUpsetRelief, 4);
    expect(m.tiredness).toBeCloseTo(0, 6);
  });

  it('being taught (anything said to it) soothes lonely, bored, tired, scared and upset, never sore', () => {
    const m = moved(0.6, [{ type: 'say', text: 'hello' }]);
    expect(m.boredom).toBeCloseTo(c.voiceBoredomRelief, 4);
    expect(m.tiredness).toBeCloseTo(c.voiceTirednessRelief, 4);
    expect(m.fear).toBeCloseTo(c.voiceFearRelief, 4);
    expect(m.distress).toBeCloseTo(c.voiceUpsetRelief, 4);
    expect(m.loneliness).toBeGreaterThan(0);
    expect(m.pain).toBeCloseTo(0, 6);
  });

  it('a scolding eases tired', () => {
    expect(moved(0.6, [{ type: 'scold' }]).tiredness).toBeCloseTo(c.scoldTirednessRelief, 4);
  });

  it('no lower than the teaching floor, and nothing at all below it; loneliness as it always was', () => {
    const just = moved(c.soothedFloor + 0.02, [{ type: 'pat' }]);
    expect(just.pain).toBeCloseTo(0.02, 4);
    expect(just.boredom).toBeCloseTo(0.02, 4);
    const under = moved(c.soothedFloor - 0.1, [{ type: 'pat' }]);
    expect(under.pain).toBeCloseTo(0, 6);
    expect(under.fear).toBeCloseTo(0, 6);
    expect(under.loneliness).toBeCloseTo(c.soothedFloor - 0.1, 4);
  });

  it('easing lands in full whatever the harm dial; a scolding\'s upset goes through it', () => {
    setHarmDial(0.5);
    const m = moved(0.6, [{ type: 'pat' }]);
    expect(m.pain).toBeCloseTo(c.patSoreRelief, 4);
    const sc = moved(0.4, [{ type: 'scold' }]);
    expect(-sc.distress).toBeLessThan(c.scoldDistress * 0.6);
    expect(-sc.distress).toBeGreaterThan(c.scoldDistress * 0.4);
  });
});

describe('saves', () => {
  it('an old save keeps its name and words, takes a pat that no longer eases tiredness, and has no stirs or taps counted', () => {
    const s = named(4);
    const o = asOneCritterSave(s);
    o.genome.chem.patTirednessRelief = RETUNED_BT[0][1];
    delete o.pet.wordsAsleep;
    for (const w of o.lang.words) delete w.tapped;
    const back = deserialize(JSON.stringify(o));
    expect(back.critters[0].genome.chem.patTirednessRelief).toBe(defaultGenome().chem.patTirednessRelief);
    expect(wordFor(back.critters[0], 'who', 0)?.text).toBe('mochi');
    expect(meaningOf(back.critters[0].lang.words.find((w) => w.text === 'mochi')!)?.kind).toBe('who');
  });

  it('a critter stirred in its sleep, or mid-rename, saves and carries on identically', () => {
    const s = named(5);
    step(s, [{ type: 'select' }]);
    typeAndSay(s, 'pip');
    s.critters[0].pet.wordsAsleep = [s.tick - 3];
    const copy = deserialize(serialize(s));
    run(s, ticks(20));
    run(copy, ticks(20));
    expect(serialize(copy)).toBe(serialize(s));
    const bad = JSON.parse(serialize(s));
    bad.critters[0].pet.wordsAsleep = ['soon'];
    expect(() => deserialize(JSON.stringify(bad))).toThrow();
  });
});

// BT fixes (Rob, 11/28, after trying BT on his phone: "scold word is slowly working but wont commit", "there doesn't seem
// to be a pat word at all").
const DELIGHT = YELPS.indexOf('delighted');

/** "no", then Scold a moment later. */
function noThenScold(s: SimState, text = 'no'): SimEvent[] {
  runUntil(s, () => s.tick >= s.critters[0].pet.yelpReadyAt, ticks(20));
  typeAndSay(s, text);
  run(s, ticks(NOTICE_SEC + 0.6));
  const ev = step(s, [{ type: 'scold' }]);
  run(s, ticks(3));
  return ev;
}

/** Pat, then "good", then wait `gapSec` (the next Pat comes then). */
function patThenGood(s: SimState, gapSec: number, text = 'good'): void {
  step(s, [{ type: 'pat' }]);
  run(s, ticks(0.5));
  typeAndSay(s, text);
  run(s, ticks(gapSec));
}

describe('BT fixes: the scold word keeps firming (Rob, 11/28)', () => {
  it('"no" then Scold climbs past where it used to stop (0.587) with every go', () => {
    for (const seed of [1, 2, 3]) {
      const s = createSim(seed, noDeath(defaultGenome()), 'full');
      run(s, ticks(8));
      for (let i = 0; i < 10; i++) noThenScold(s);
      expect(cryOf(word(s, 'no')!), `seed ${seed}`).toBe(HURT);
      expect(word(s, 'no')!.yelp[HURT], `seed ${seed}`).toBeGreaterThan(0.85);
    }
  });

  it('the window is 3 s, and a saved critter on the old 2 s takes 3', () => {
    expect(defaultGenome().lang.scoldPairSec).toBe(3);
    const s = named(1);
    const o = asOneCritterSave(s);
    o.genome.lang.scoldPairSec = 2;
    expect(deserialize(JSON.stringify(o)).critters[0].genome.lang.scoldPairSec).toBe(3);
  });
});

describe('BT fixes: a word known for something else moves over with repeats', () => {
  it('"no" learned for jumping: one word-then-Scold is the correction, repeats make it its scold word within 6', () => {
    let moved = 0;
    for (const seed of [1, 2, 3, 4, 5]) {
      const s = createSim(seed, noDeath(defaultGenome()), 'full');
      run(s, ticks(5));
      if (!teachVerbByPat(s, 'jump', 'no').learned) continue;
      run(s, ticks(5));
      noThenScold(s);
      // One go: what it was, weakened at most (the correction), never the scold word.
      expect(cryOf(word(s, 'no')!), `seed ${seed}`).not.toBe(HURT);
      expect(word(s, 'no')!.verb[V('jump')], `seed ${seed}`).toBeGreaterThan(0.3);
      let goes = 1;
      while (goes < 6 && cryOf(word(s, 'no')!) !== HURT) {
        noThenScold(s);
        goes++;
      }
      if (cryOf(word(s, 'no')!) === HURT) moved++;
      expect(word(s, 'no')!.verb[V('jump')], `seed ${seed}`).toBeLessThan(0.3);
      expect(inDoubt(s, word(s, 'no')!)).toBe(false);
    }
    expect(moved).toBeGreaterThanOrEqual(4);
  });

  it('a word known for a feeling moves over too; its name never does', () => {
    const s = named(2);
    s.critters[0].chem.drives[D('hunger')] = 0.9;
    tapSayPat(s, 'no');
    expect(knows(s, 'no', 'feel', 'hungry')).toBe(true);
    run(s, ticks(5));
    let goes = 0;
    while (goes < 6 && cryOf(word(s, 'no')!) !== HURT) {
      noThenScold(s);
      goes++;
    }
    expect(cryOf(word(s, 'no')!)).toBe(HURT);
    expect(goes).toBeGreaterThanOrEqual(defaultGenome().lang.moveFromGoes);
    expect(Math.max(...word(s, 'no')!.feel)).toBeLessThan(0.3);
    // (Scolded, its name wears away, as before: it becomes no word, never the scold word.)
    for (let i = 0; i < 6; i++) noThenScold(s, 'mochi');
    expect(word(s, 'mochi')!.yelp[HURT]).toBeLessThan(0.05);
  });

  it('TF: a name scolded all the way down never becomes the scold word, however long the scolding goes on', () => {
    for (const seed of [1, 2, 3]) {
      const s = named(seed);
      expect(word(s, 'mochi')!.wasName, `seed ${seed}`).toBe(true);
      // Scold it until the name is gone (below quietBelow, where the old guard let it pair), then keep scolding.
      let i = 0;
      while (i < 30 && word(s, 'mochi')!.who[0] > s.critters[0].genome.lang.quietBelow / 4) {
        noThenScold(s, 'mochi');
        i++;
      }
      expect(word(s, 'mochi')!.who[0], `seed ${seed}`).toBeLessThan(s.critters[0].genome.lang.quietBelow);
      for (let k = 0; k < 12; k++) noThenScold(s, 'mochi');
      expect(word(s, 'mochi')!.wasName, `seed ${seed}`).toBe(true);
      expect(cryOf(word(s, 'mochi')!), `seed ${seed}`).not.toBe(HURT);
      expect(word(s, 'mochi')!.yelp[HURT], `seed ${seed}`).toBeLessThan(0.05);
    }
  });

  it('goes spread too far apart start over', () => {
    const s = named(3);
    s.critters[0].chem.drives[D('hunger')] = 0.9;
    tapSayPat(s, 'no');
    expect(knows(s, 'no', 'feel', 'hungry')).toBe(true);
    for (let i = 0; i < 6; i++) {
      noThenScold(s);
      run(s, ticks(defaultGenome().lang.moveWithinSec + 1));
    }
    expect(knows(s, 'no', 'feel', 'hungry')).toBe(true);
    expect(word(s, 'no')!.yelp[HURT]).toBeLessThan(0.05);
  });
});

describe('BT fixes: the pat word (Pat, then the word)', () => {
  it('Pat, "good", Pat, "good" at 2 to 4 s makes "good" its praise word and nothing else', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const s = createSim(seed, noDeath(defaultGenome()), 'full');
      run(s, ticks(8));
      let rounds = 0;
      for (let r = 0; r < 8; r++) {
        patThenGood(s, 2 + (r % 3));
        if (rounds === 0 && cryOf(word(s, 'good')!) === DELIGHT) rounds = r + 1;
        const w = word(s, 'good')!;
        expect(Math.max(...w.verb, ...w.noun, ...w.feel, w.yelp[HURT]), `seed ${seed} round ${r + 1}`).toBeLessThan(0.15);
      }
      expect(rounds, `seed ${seed}`).toBeGreaterThan(0);
      expect(rounds, `seed ${seed}`).toBeLessThanOrEqual(4);
      expect(word(s, 'good')!.yelp[DELIGHT], `seed ${seed}`).toBeGreaterThan(0.85);
      // And it works as one: said, it is a share of a pat's reward.
      run(s, ticks(10));
      const ev = step(s, [{ type: 'say', text: 'good' }]);
      expect(ev.some((e) => e.type === 'reward' && e.source === '"good"'), `seed ${seed}`).toBe(true);
    }
  });

  it('the word paired with a Pat is settled: not on its mind, so the next Pat confirms nothing', () => {
    const s = createSim(4, noDeath(defaultGenome()), 'full');
    run(s, ticks(8));
    patThenGood(s, 2);
    expect(s.critters[0].lang.pending.texts).not.toContain('good');
    const before = [...word(s, 'good')!.verb];
    step(s, [{ type: 'pat' }]);
    expect(word(s, 'good')!.verb).toEqual(before);
  });

  it('"jump", it jumps, Pat, then silence still teaches "jump"; a word straight after a Pat that answered one is the next lesson', () => {
    for (const seed of [1, 2, 3]) {
      const s = createSim(seed, noDeath(defaultGenome()), 'full');
      run(s, ticks(5));
      expect(teachVerbByPat(s, 'jump', 'jump').learned, `seed ${seed}`).toBe(true);
      expect(word(s, 'jump')!.yelp[DELIGHT]).toBeLessThan(0.05);
      // (The Pat just answered "jump": a new word now is the next lesson, not praise.)
      typeAndSay(s, 'zorp');
      expect(word(s, 'zorp')!.yelp[DELIGHT]).toBe(0);
    }
  });

  it('Pat, then a word it knows as a command, is the command: no praise, and it does it', () => {
    const s = createSim(2, noDeath(defaultGenome()), 'full');
    run(s, ticks(5));
    expect(teachVerbByPat(s, 'jump', 'hop').learned).toBe(true);
    run(s, ticks(10));
    for (let i = 0; i < 4; i++) {
      patThenGood(s, 0, 'hop');
      expect(s.critters[0].brain.heardVerb[V('jump')]).toBeGreaterThan(0.5);
      run(s, ticks(3));
    }
    expect(knows(s, 'hop', 'verb', 'jump')).toBe(true);
    expect(word(s, 'hop')!.yelp[DELIGHT]).toBeLessThan(0.05);
  });

  it('a word it knows for a thing moves over with repeats; its name never does', () => {
    const s = named(5);
    expect(teachNoun(s, 'ball', 'bop', { pat: true }).learned).toBe(true);
    run(s, ticks(10));
    let goes = 0;
    while (goes < 7 && cryOf(word(s, 'bop')!) !== DELIGHT) {
      patThenGood(s, 2, 'bop');
      goes++;
    }
    expect(cryOf(word(s, 'bop')!)).toBe(DELIGHT);
    expect(goes).toBeGreaterThanOrEqual(defaultGenome().lang.moveFromGoes);
    for (let i = 0; i < 6; i++) patThenGood(s, 2, 'mochi');
    expect(nameOf(s)).toBe('mochi');
    expect(word(s, 'mochi')!.yelp[DELIGHT]).toBe(0);
  });
});

describe('BT fixes: "no eat fountain" is not "eat"', () => {
  it('in a sentence with its scold word, an action word is heard but not a command', () => {
    for (const seed of [1, 2, 3]) {
      const s = createSim(seed, noDeath(defaultGenome()), 'full');
      run(s, ticks(8));
      for (let i = 0; i < 6; i++) noThenScold(s);
      expect(cryOf(word(s, 'no')!)).toBe(HURT);
      expect(teachVerbByPat(s, 'eat', 'eat').learned || teachVerbByPat(s, 'jump', 'eat').learned).toBe(true);
      run(s, ticks(10));
      const heard = word(s, 'eat')!.timesHeard;
      const call = s.critters[0].brain.heardVerb.map((v) => v);
      typeAndSay(s, 'no eat');
      expect(word(s, 'eat')!.timesHeard).toBe(heard + 1);
      for (let v = 0; v < VERBS.length; v++) expect(s.critters[0].brain.heardVerb[v], `seed ${seed} ${VERBS[v]}`).toBeLessThanOrEqual(call[v] + 1e-9);
    }
  });
});

describe('BT fixes: saves', () => {
  it('a critter part way through moving a word over, or straight after a Pat, saves and carries on identically; an old save loads', () => {
    const s = named(6);
    s.critters[0].chem.drives[D('hunger')] = 0.9;
    tapSayPat(s, 'no');
    for (let i = 0; i < 3; i++) noThenScold(s);
    step(s, [{ type: 'pat' }]);
    expect(word(s, 'no')!.moveGoes).toBeDefined();
    const copy = deserialize(serialize(s));
    typeAndSay(s, 'good');
    typeAndSay(copy, 'good');
    run(s, ticks(10));
    run(copy, ticks(10));
    expect(serialize(copy)).toBe(serialize(s));
    const o = asOneCritterSave(s);
    delete o.lang.lastSaid;
    delete o.lang.patAnswered;
    for (const w of o.lang.words) delete w.moveGoes;
    expect(nameOf(deserialize(JSON.stringify(o)))).toBe('mochi');
    const bad = JSON.parse(serialize(s));
    bad.critters[0].lang.lastSaid = { texts: [3], tick: 0 };
    expect(() => deserialize(JSON.stringify(bad))).toThrow();
  });
});
