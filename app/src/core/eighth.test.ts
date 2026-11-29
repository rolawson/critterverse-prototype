// Eighth pass: feeding it by hand, naming it by tapping, and old saves that were born without the urge to eat.

import { describe, expect, it } from 'vitest';
import { addMissingInstincts, DEC } from './brain.ts';
import { defaultGenome } from './genome.ts';
import { feelStrength, hasName } from './language.ts';
import { LAYOUT_V6, createSim, deserialize, deserializeWithNotes, run, serialize, step } from './sim.ts';
import {
  asVersion6Save,
  handFeed,
  noDeath,
  knows,
  runUntil,
  teachEatByHand,
  teachFeeling,
  teachNameByTap,
  teachNoun,
  ticks,
  typeAndSay,
} from './testkit.ts';
import type { SimEvent, SimState } from './types.ts';
import { CLASSES, DRIVES, VERBS } from './types.ts';

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const HUNGER = DRIVES.indexOf('hunger');
const LONELY = DRIVES.indexOf('loneliness');
const FOOD = CLASSES.indexOf('food');
const EAT = VERBS.indexOf('eat');

function setFood(s: SimState, there: boolean): void {
  for (const o of s.objects) {
    if (o.cls !== FOOD) continue;
    o.present = there;
    o.returnsAt = -1;
    if (there) o.x = o.homeX;
  }
}

/** A pet left with no food and no company until it is plainly feeling one of them, then the food comes back. */
function plainlyFeeling(seed: number, drive: number): SimState {
  // (Thirteenth pass: with death switched off. Left five minutes with no food in the classic room, a pet waiting to be
  // plainly lonely is seconds from dying of hunger by then: seed 3 died before the word was said.)
  const s = createSim(seed, noDeath());
  run(s, ticks(5));
  setFood(s, false);
  runUntil(s, () => feelStrength(s, s.critters[0], drive) >= 1, ticks(400));
  setFood(s, true);
  return s;
}

/** A pet with a genome from before the 5th pass: no urge to eat when hungry. */
function bornWithoutTheUrge(seed: number): SimState {
  const g = defaultGenome();
  // (GF step C: nor the lean to try what is new to its mouth, which came long after.)
  g.brain.instincts = g.brain.instincts.filter((i) => !(i.input === 'feel:hunger' && i.output === 'eat') && i.input !== 'is:hungry by a new thing');
  return createSim(seed, g);
}

function ateFood(events: SimEvent[]): boolean {
  return events.some((e) => e.type === 'effect' && e.verb === 'eat' && e.target === 'food');
}

/** It fed itself: a bite of the food (the apple, or the loaf), or of a full bowl of soup. */
function fedItself(events: SimEvent[]): boolean {
  return events.some((e) => e.type === 'effect' && e.verb === 'eat' && (e.target === 'food' || e.target === 'soup'));
}

describe('feeding it by hand', () => {
  it('takes a bite of food held up to it, whatever it was doing', () => {
    for (const seed of SEEDS) {
      const s = createSim(seed);
      run(s, ticks(5 + seed * 3));
      runUntil(s, () => s.objects.some((o) => o.cls === FOOD && o.present), ticks(15));
      const events = step(s, [{ type: 'feed' }]);
      expect(events.some((e) => e.type === 'handfed'), `seed ${seed}`).toBe(true);
      expect(s.critters[0].pet.action, `seed ${seed}`).toBe(EAT);
      expect(s.critters[0].pet.attention, `seed ${seed}`).toBe(FOOD);
      expect(s.critters[0].pet.phase, `seed ${seed}`).toBe('act');
      for (const e of run(s, ticks(3))) events.push(e);
      expect(ateFood(events), `seed ${seed}`).toBe(true);
    }
  });

  it('is not counted as feeding itself, and chews for longer than a meal it takes itself', () => {
    const s = createSim(3);
    run(s, ticks(5));
    const events = step(s, [{ type: 'feed' }]);
    const started = s.tick;
    runUntil(s, () => !s.critters[0].pet.handFed, ticks(10), events);
    expect((s.tick - started) / 10).toBeGreaterThanOrEqual(s.critters[0].genome.body.handFedSec - 0.2);
    expect(s.critters[0].genome.body.handFedSec).toBeGreaterThan(s.critters[0].genome.body.actSeconds.eat);
    expect(ateFood(events)).toBe(true);
    expect(events.some((e) => e.type === 'selfcare')).toBe(false);
  });

  it('does nothing while the plate is empty', () => {
    const s = createSim(4);
    run(s, ticks(5));
    setFood(s, false);
    // The same moment without the press: the pet does just what it would have done anyway.
    const twin = deserialize(serialize(s));
    step(twin, []);
    const events = step(s, [{ type: 'feed' }]);
    expect(events.some((e) => e.type === 'handfed')).toBe(false);
    expect(s.critters[0].pet.action).toBe(twin.critters[0].pet.action);
  });

  it('teaches "eat" in one say and one pat, either order, for a newborn', () => {
    for (const order of ['sayFirst', 'feedFirst'] as const) {
      for (const seed of SEEDS) {
        const s = createSim(seed);
        run(s, ticks(5));
        const r = teachEatByHand(s, 'eat', order);
        expect(r.learned, `${order} seed ${seed}`).toBe(true);
        expect(r.reps, `${order} seed ${seed}`).toBe(1);
      }
    }
  });

  it('a word said over a hand-fed bite is about eating, even when the pet is plainly lonely', () => {
    // Before this was fixed, a lonely pet took the word as "lonely": the pat came straight after it.
    for (const seed of SEEDS) {
      const s = plainlyFeeling(seed, LONELY);
      expect(feelStrength(s, s.critters[0], LONELY), `seed ${seed}`).toBeGreaterThanOrEqual(1);
      const r = teachEatByHand(s, 'eat', 'feedFirst');
      expect(r.learned, `seed ${seed}`).toBe(true);
      expect(knows(s, 'eat', 'feel', 'lonely'), `seed ${seed}`).toBe(false);
    }
  });

  it('lets go of a click on the food: the word that follows is the action, not the food\'s name', () => {
    for (const seed of SEEDS.slice(0, 5)) {
      const s = createSim(seed);
      run(s, ticks(5));
      step(s, [{ type: 'point', cls: FOOD }]);
      run(s, ticks(0.5));
      step(s, [{ type: 'feed' }]);
      expect(s.critters[0].brain.pointed[FOOD]).toBe(0);
      typeAndSay(s, 'munch', 0.5);
      run(s, ticks(0.4));
      step(s, [{ type: 'pat' }]);
      expect(knows(s, 'munch', 'verb', 'eat'), `seed ${seed}`).toBe(true);
    }
  });

  it('once taught that way, "eat" is obeyed by a hungry pet', () => {
    let obeyed = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed);
      run(s, ticks(5));
      expect(teachEatByHand(s, 'eat', 'feedFirst').learned).toBe(true);
      setFood(s, false);
      runUntil(s, () => s.critters[0].chem.drives[HUNGER] >= 0.6, ticks(300));
      // Biting the ball while there's no food has made it cross, and in the classic room nothing eases that
      // (twelfth pass: upset holds). An angry pet answers less, so calm it first: this is about a hungry pet.
      s.critters[0].chem.drives[DRIVES.indexOf('distress')] = 0;
      // (Thirteenth pass: boredom builds faster in the small room's bare view; bored, it would rather play. And getting
      // about tires it more, so it may be tired enough to sleep instead.)
      s.critters[0].chem.drives[DRIVES.indexOf('boredom')] = 0;
      s.critters[0].chem.drives[DRIVES.indexOf('tiredness')] = Math.min(s.critters[0].chem.drives[DRIVES.indexOf('tiredness')], 0.3);
      s.critters[0].pet.low.fill(0);
      setFood(s, true);
      // (And awake: told "eat" as it wakes, it eats whatever it woke up looking at, often the bed.)
      runUntil(s, () => s.critters[0].pet.action !== EAT && !s.critters[0].pet.asleep && s.critters[0].pet.action !== VERBS.indexOf('wake up'), ticks(60));
      const events = step(s, [{ type: 'say', text: 'eat' }]);
      for (const e of run(s, ticks(8))) events.push(e);
      if (ateFood(events)) obeyed++;
    }
    // Twelfth pass: 6, was 9. Over 30 pets, 20 eat the apple when told, against 25 before. The others eat what they
    // are looking at, mostly the bed or the ball across the room: thrown and dropped things catch the eye now, and it
    // spends more time by the bed. Recorded in NOTES.md.
    expect(obeyed).toBeGreaterThanOrEqual(6);
  });

  it('a newborn still feeds itself, nobody touching it', () => {
    let ate = 0;
    for (const seed of SEEDS) if (ateFood(run(createSim(seed), ticks(120)))) ate++;
    // (Twelfth pass: 5, was 7. Over 30 newborns in this room, 17 eat within two minutes, 20 before; in the full room 15,
    // up from 6.)
    expect(ate).toBeGreaterThanOrEqual(5);
  });

  it('the same seed and the same feeding give the same pet', () => {
    const play = (): string => {
      const s = createSim(11);
      for (let t = 0; t < ticks(40); t++) step(s, t === 50 || t === 200 ? [{ type: 'feed' }] : []);
      return serialize(s);
    };
    expect(play()).toBe(play());
  });
});

describe('naming it by tapping', () => {
  it('an unnamed pet takes the first tapped word as its name, however hungry it is', () => {
    for (const seed of SEEDS) {
      const s = plainlyFeeling(seed, HUNGER);
      setFood(s, false);
      expect(feelStrength(s, s.critters[0], HUNGER), `seed ${seed}`).toBeGreaterThanOrEqual(1);
      const r = teachNameByTap(s, 'spot', { maxReps: 1 });
      expect(r.learned, `seed ${seed}`).toBe(true);
      expect(knows(s, 'spot', 'feel', 'hungry'), `seed ${seed}`).toBe(false);
    }
  });

  it('and however lonely', () => {
    for (const seed of SEEDS) {
      const s = plainlyFeeling(seed, LONELY);
      expect(teachNameByTap(s, 'spot', { maxReps: 1 }).learned, `seed ${seed}`).toBe(true);
    }
  });

  it('once it has a name, a tap teaches how it feels again', () => {
    for (const seed of SEEDS) {
      const s = createSim(seed);
      run(s, ticks(5));
      expect(teachNameByTap(s, 'spot').learned).toBe(true);
      expect(hasName(s.critters[0])).toBe(true);
      setFood(s, false);
      const r = teachFeeling(s, 'hunger', 'famished', { company: true, select: true, maxReps: 1 });
      expect(r.learned, `seed ${seed}`).toBe(true);
      expect(knows(s, 'spot', 'who', 'itself'), `seed ${seed}`).toBe(true);
    }
  });

  it('a tap on an unnamed pet does not stop it learning a thing or an action afterwards', () => {
    const s = createSim(2);
    run(s, ticks(5));
    teachNameByTap(s, 'spot');
    expect(teachNoun(s, 'ball', 'ball', { pat: true }).learned).toBe(true);
    expect(teachEatByHand(s, 'eat', 'sayFirst').learned).toBe(true);
  });
});

/** A save as an earlier build wrote it: version 5 (the eighth-pass layout of three things), with no hand-feeding flag. */
function savedByEarlierBuild(s: SimState): string {
  const old = JSON.parse(asVersion6Save(s));
  old.version = 5;
  delete old.pet.handFed;
  return JSON.stringify(old);
}

/**
 * The instincts added on load that are about things the old pet already had. (Loading also gives an old pet the
 * instincts for listening to words about anything new since: the candle and so on. Those are the ninth pass's.)
 */
function aboutOldThings(added: string[]): string[] {
  const old = new Set<string>([...LAYOUT_V6.classes, ...LAYOUT_V6.verbs, ...LAYOUT_V6.drives]);
  const names = (label: string): string[] => (label === 'bias' ? [] : label.split('+').map((p) => p.slice(p.indexOf(':') + 1)));
  return added.filter((line) => {
    const [input, output] = line.split(' -> ');
    return [...names(input), output].every((n) => old.has(n));
  });
}

describe('old saves', () => {
  it('a pet born before the eating fix is given the urge to eat, and the page is told', () => {
    const old = bornWithoutTheUrge(5);
    run(old, ticks(30));
    const { state, notes } = deserializeWithNotes(savedByEarlierBuild(old));
    expect(notes.gaveEatingUrge).toBe(true);
    expect(aboutOldThings(notes.addedInstincts)).toEqual(['feel:hunger -> eat']);
    expect(state.critters[0].genome.brain.instincts.some((i) => i.input === 'feel:hunger' && i.output === 'eat')).toBe(true);
    const k = (DEC.feel + HUNGER) * VERBS.length + EAT;
    expect(state.critters[0].brain.decision.excSlow[k]).toBeGreaterThanOrEqual(0.35);
    expect(old.critters[0].brain.decision.excSlow[k]).toBeLessThan(0.35);
  });

  it('and it then feeds itself, where it would not have before', () => {
    let before = 0;
    let after = 0;
    for (const seed of SEEDS) {
      const a = bornWithoutTheUrge(seed);
      run(a, ticks(5));
      const b = deserialize(savedByEarlierBuild(a));
      if (fedItself(run(a, ticks(180)))) before++;
      if (fedItself(run(b, ticks(180)))) after++;
    }
    expect(before).toBeLessThanOrEqual(5);
    // (8 of 10 when it reloaded into the three-thing room. Since the ninth pass an old save loads into the full room,
    // whose six new things also catch its eye, and it has five more things it can do: 4 of 10, against 0 without the
    // urge. Newborns in the full room eat less too; see NOTES.md, ninth pass.) (H2a: its apple is the loaf now, beside the
    // bread box at the far end of the room: 15 of 30 seeds, 2 of these 10; 1 of 30 without the urge.) (Where H1 and H2a
    // met, 11/21: H1's soup sits at 232 by the cauldron, beside the bread box and the loaf, and the pet often reaches the
    // soup first. Counting the loaf alone, 5 of 30; counting the loaf or the soup, 19 of 30 seeds, 5 of these 10; 1 of 30
    // without the urge.)
    expect(after).toBeGreaterThanOrEqual(2);
    expect(after).toBeGreaterThan(before);
  });

  it('a pet saved by this build loads exactly as it was, with no notice', () => {
    const s = createSim(6);
    run(s, ticks(40));
    const saved = serialize(s);
    const { state, notes } = deserializeWithNotes(saved);
    expect(notes.gaveEatingUrge).toBe(false);
    expect(notes.addedInstincts).toEqual([]);
    expect(serialize(state)).toBe(saved);
  });

  it('a pet saved by this build with a custom genome lacking a default instinct reloads exactly as it was', () => {
    // Without this, a genome made without the urge to eat (or any other default) would change on every reload.
    const s = bornWithoutTheUrge(9);
    s.critters[0].genome.brain.instincts = s.critters[0].genome.brain.instincts.filter((i) => !(i.input === 'bias' && i.output === 'come'));
    run(s, ticks(40));
    const saved = serialize(s);
    const { state, notes } = deserializeWithNotes(saved);
    expect(notes.gaveEatingUrge).toBe(false);
    expect(serialize(state)).toBe(saved);
    for (let t = 0; t < ticks(20); t++) expect(JSON.stringify(step(state))).toBe(JSON.stringify(step(s)));
  });

  it('an old save is given only the urge to eat, not any other instinct it lacks', () => {
    const s = bornWithoutTheUrge(10);
    s.critters[0].genome.brain.instincts = s.critters[0].genome.brain.instincts.filter((i) => !(i.input === 'bias' && i.output === 'come'));
    run(s, ticks(20));
    const { state, notes } = deserializeWithNotes(savedByEarlierBuild(s));
    expect(aboutOldThings(notes.addedInstincts)).toEqual(['feel:hunger -> eat']);
    expect(state.critters[0].genome.brain.instincts.some((i) => i.input === 'bias' && i.output === 'come')).toBe(false);
  });

  it('keeps an instinct it does have at the weight it was born with', () => {
    const g = defaultGenome();
    const t = createSim(1, g);
    const gene = t.critters[0].genome.brain.instincts.find((i) => i.input === 'bias' && i.output === 'eat')!;
    gene.weight = -0.8;
    const added = addMissingInstincts(t.critters[0].genome, t.critters[0].brain.attention, t.critters[0].brain.decision, defaultGenome().brain.instincts);
    expect(added).toEqual([]);
    expect(gene.weight).toBe(-0.8);
  });

  it('a version 5 save loads as version 6, and a broken hand-fed flag is refused', () => {
    const s = createSim(7);
    run(s, ticks(20));
    const old = JSON.parse(asVersion6Save(s));
    old.version = 5;
    delete old.pet.handFed;
    delete old.genome.body.handFedSec;
    const loaded = deserialize(JSON.stringify(old));
    expect(loaded.version).toBe(20);
    expect(loaded.critters[0].pet.handFed).toBe(false);
    expect(loaded.critters[0].genome.body.handFedSec).toBe(defaultGenome().body.handFedSec);
    const broken = JSON.parse(serialize(s));
    broken.critters[0].pet.handFed = 'yes';
    expect(() => deserialize(JSON.stringify(broken))).toThrow();
  });

  it('a hand-fed pet saved mid-bite carries on identically after a reload', () => {
    const s = createSim(8);
    run(s, ticks(5));
    handFeed(s);
    run(s, ticks(0.5));
    expect(s.critters[0].pet.handFed).toBe(true);
    const copy = deserialize(serialize(s));
    for (let t = 0; t < ticks(20); t++) expect(JSON.stringify(step(copy))).toBe(JSON.stringify(step(s)));
    expect(serialize(copy)).toBe(serialize(s));
  });
});

describe('feeding by hand, at any speed', () => {
  it('a word and a pat in the very same moment as the bite are still about the bite', () => {
    for (const seed of SEEDS) {
      const s = createSim(seed);
      run(s, ticks(5));
      runUntil(s, () => s.objects.some((o) => o.cls === FOOD && o.present), ticks(15));
      step(s, [{ type: 'feed' }, { type: 'say', text: 'eat' }]);
      step(s, [{ type: 'pat' }]);
      expect(knows(s, 'eat', 'verb', 'eat'), `seed ${seed}`).toBe(true);
    }
  });

  it('a hand-fed bite while it is guessing a word is not a failed guess: no "not eat", the guess waits', () => {
    for (const seed of SEEDS) {
      const s = createSim(seed);
      run(s, ticks(5));
      runUntil(s, () => s.objects.some((o) => o.cls === FOOD && o.present), ticks(15));
      typeAndSay(s, 'munch');
      expect(s.critters[0].lang.pending.guessing, `seed ${seed}`).toBe(true);
      // Give it a little link to eating first, so a "quiet no" would show as a drop.
      const w = s.critters[0].lang.words.find((x) => x.text === 'munch')!;
      w.verb[EAT] = 0.2;
      const untilBefore = s.critters[0].lang.pending.until;
      const triedBefore = s.critters[0].brain.tried[EAT];
      step(s, [{ type: 'feed' }]);
      expect(s.critters[0].lang.pending.until, `seed ${seed}`).toBeGreaterThan(untilBefore);
      // The bite is not marked as one of its guesses.
      expect(s.critters[0].brain.tried[EAT], `seed ${seed}`).toBeLessThanOrEqual(triedBefore);
      // Let the bite finish, unpatted. (Its next guess may be eating again; that is a guess of its own.)
      runUntil(s, () => !s.critters[0].pet.handFed, ticks(10));
      expect(w.verb[EAT], `seed ${seed}`).toBeCloseTo(0.2, 5);
      expect(s.critters[0].lang.pending.guessing && s.tick <= s.critters[0].lang.pending.until, `seed ${seed}`).toBe(true);
    }
  });
});
