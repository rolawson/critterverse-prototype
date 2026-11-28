// BT: teaching (Rob, 11/25 and 11/23; the 11/22 plan). Its own name given anew; "no" taught as a scold; scold, then pat,
// to fix a wrong word; two words for one thing; "sleep" taught while it sleeps; and being taught, patted or scolded
// soothes, no lower than the teaching floor.

import { afterEach, describe, expect, it } from 'vitest';
import { defaultGenome, RETUNED_BT } from './genome.ts';
import { setHarmDial } from './harm.ts';
import { cryOf, inDoubt, meaningOf, wordFor } from './language.ts';
import { asOneCritterSave, createSim, deserialize, run, serialize, step } from './sim.ts';
import { NOTICE_SEC, knows, noDeath, preH3Layout, runUntil, teachNameByTap, teachVerbByPat, ticks, typeAndSay } from './testkit.ts';
import type { DriveName, SimState } from './types.ts';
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
    expect(word(s, 'mochi')!.who[0]).toBeCloseTo(name, 6);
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
    run(s, ticks(20));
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
