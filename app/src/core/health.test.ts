import { describe, expect, it } from 'vitest';
import { defaultGenome } from './genome.ts';
import { createSim, deserialize, run, serialize, step } from './sim.ts';
import { careFor, teachCareWords, ticks } from './testkit.ts';
import { asVersion6Save } from './testkit.ts';
import type { SimEvent, SimState } from './types.ts';
import { CLASSES, DRIVES, VERBS } from './types.ts';

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const HUNGER = DRIVES.indexOf('hunger');
const WORDS = { eat: 'eat', food: 'apple', rest: 'sleep', bed: 'bed' };

const FOOD = CLASSES.indexOf('food');

/** Take the food out of the room, or put it back. */
function setFood(s: SimState, there: boolean): void {
  for (const o of s.objects) {
    if (o.cls !== FOOD) continue;
    o.present = there;
    o.returnsAt = -1;
  }
}

/** Leave the pet alone in a room with nothing to eat until it falls ill, or until time runs out. */
function starveUntilIll(s: SimState, maxSec: number): SimEvent[] {
  const events: SimEvent[] = [];
  setFood(s, false);
  for (let t = 0; t < ticks(maxSec) && !s.pet.ill; t++) for (const e of step(s)) events.push(e);
  return events;
}

describe('health', () => {
  it('a newborn is well, and stays well for the first two minutes even if ignored', () => {
    for (const seed of SEEDS) {
      const s = createSim(seed);
      expect(s.chem.health).toBe(1);
      run(s, ticks(120));
      expect(s.pet.ill, `seed ${seed}`).toBe(false);
      expect(s.chem.health, `seed ${seed}`).toBeGreaterThan(0.9);
    }
  });

  it('a pet with nothing to eat falls ill inside six minutes', () => {
    for (const seed of SEEDS) {
      const s = createSim(seed);
      starveUntilIll(s, 360);
      expect(s.pet.ill, `seed ${seed}`).toBe(true);
    }
  });

  it('never gets worse than ill, however long it goes without', () => {
    const s = createSim(2);
    setFood(s, false);
    run(s, ticks(900));
    expect(s.pet.ill).toBe(true);
    expect(s.chem.health).toBeGreaterThanOrEqual(0);
    expect(serialize(s)).not.toMatch(/null|NaN|Infinity/);
    // It is still alive and still doing things.
    expect(run(s, ticks(30)).some((e) => e.type === 'decided')).toBe(true);
  });

  it('says so once when it falls ill', () => {
    const s = createSim(2);
    const events = starveUntilIll(s, 600);
    for (const e of run(s, ticks(60))) events.push(e);
    const reports = events.filter((e) => e.type === 'health');
    expect(reports).toHaveLength(1);
    expect(reports[0].type === 'health' && reports[0].ill).toBe(true);
  });

  it('walks more slowly while ill', () => {
    const distance = (ill: boolean): number => {
      const s = createSim(1);
      s.pet.x = 20;
      s.pet.attention = CLASSES.indexOf('bed');
      s.pet.action = VERBS.indexOf('come');
      s.pet.phase = 'act';
      s.pet.phaseTicks = 0;
      s.pet.ill = ill;
      s.chem.health = ill ? 0.1 : 1;
      s.brain.redecideAt = -1;
      for (let i = 0; i < 10; i++) step(s);
      return s.pet.x - 20;
    };
    expect(distance(false)).toBeGreaterThan(10);
    expect(distance(true)).toBeCloseTo(distance(false) * defaultGenome().body.illWalkSpeed, 5);
  });

  it('has the urge to eat when hungry, without knowing which thing is food', () => {
    // In its first two minutes a newborn bites things that are not food.
    let wrongBites = 0;
    let anyBite = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed);
      let bit = false;
      for (const e of run(s, ticks(120))) {
        if (e.type !== 'effect' || e.verb !== 'eat') continue;
        bit = true;
        if (e.target !== 'food') wrongBites++;
      }
      if (bit) anyBite++;
    }
    expect(anyBite).toBeGreaterThanOrEqual(9);
    expect(wrongBites).toBeGreaterThanOrEqual(SEEDS.length);
  });

  it('works out what is food by itself, given time', () => {
    let fed = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed);
      run(s, ticks(360));
      if (!s.pet.ill && s.chem.drives[HUNGER] < 0.7) fed++;
    }
    expect(fed).toBeGreaterThanOrEqual(8);
  });

  it('stops biting the wrong things once it knows', () => {
    const wrongBites = (from: number, to: number): number => {
      let n = 0;
      for (const seed of SEEDS) {
        const s = createSim(seed);
        run(s, ticks(from));
        for (const e of run(s, ticks(to - from))) if (e.type === 'effect' && e.verb === 'eat' && e.target !== 'food') n++;
      }
      return n;
    };
    expect(wrongBites(480, 600)).toBeLessThan(wrongBites(0, 120) / 2);
  });

  it('does know to lie down when it is tired', () => {
    const TIRED = DRIVES.indexOf('tiredness');
    for (const seed of SEEDS) {
      const s = createSim(seed);
      run(s, ticks(360));
      expect(s.chem.drives[TIRED], `seed ${seed}`).toBeLessThan(0.7);
    }
  });

  it('eats the food when told to', () => {
    let trials = 0;
    let ate = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed);
      run(s, ticks(8));
      if (!teachCareWords(s, WORDS)) continue;
      s.chem.drives[HUNGER] = 0.8;
      trials++;
      const events = step(s, [{ type: 'say', text: 'eat apple' }]);
      for (const e of run(s, ticks(8))) events.push(e);
      if (events.some((e) => e.type === 'effect' && e.verb === 'eat' && e.target === 'food')) ate++;
    }
    expect(trials).toBeGreaterThanOrEqual(9);
    expect(ate).toBeGreaterThanOrEqual(trials - 1);
  });

  it('a pet that is told to eat and sleep when it needs to never falls ill', () => {
    for (const seed of SEEDS) {
      const s = createSim(seed);
      run(s, ticks(8));
      expect(teachCareWords(s, WORDS), `seed ${seed}`).toBe(true);
      const care = careFor(s, 480, WORDS);
      expect(care.everIll, `seed ${seed}`).toBe(false);
      // And it doesn't take much: a handful of reminders in eight minutes.
      expect(care.eatCommands, `seed ${seed}`).toBeLessThanOrEqual(8);
    }
  });

  it('an ill pet gets better once it is looked after, and says so', () => {
    for (const seed of SEEDS) {
      const s = createSim(seed);
      run(s, ticks(8));
      teachCareWords(s, WORDS);
      starveUntilIll(s, 600);
      expect(s.pet.ill, `seed ${seed}`).toBe(true);
      // The food is back, and it is told what to do whenever it needs telling.
      setFood(s, true);
      const care = careFor(s, 180, WORDS);
      expect(s.pet.ill, `seed ${seed}`).toBe(false);
      expect(care.events.some((e) => e.type === 'health' && !e.ill), `seed ${seed}`).toBe(true);
    }
  });

  it('after being told to eat a few times, it feeds itself', () => {
    let stayedWell = 0;
    let commands = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed);
      run(s, ticks(8));
      teachCareWords(s, WORDS);
      commands += careFor(s, 480, WORDS).eatCommands;
      // Now nobody says a word for five minutes.
      let ill = false;
      for (let t = 0; t < ticks(300); t++) {
        step(s);
        if (s.pet.ill) ill = true;
      }
      if (!ill && s.chem.drives[HUNGER] < 0.7) stayedWell++;
    }
    expect(stayedWell).toBeGreaterThanOrEqual(8);
    expect(commands / SEEDS.length).toBeLessThanOrEqual(4);
  });

  it('notices when it meets a need without being told', () => {
    const s = createSim(1);
    run(s, ticks(8));
    teachCareWords(s, WORDS);
    careFor(s, 480, WORDS);
    // Hungry again, and nobody says anything: its own meal is reported as its own.
    s.chem.drives[HUNGER] = 0.8;
    const events = run(s, ticks(60));
    expect(events.some((e) => e.type === 'selfcare' && e.verb === 'eat' && e.target === 'food')).toBe(true);
  });

  it('a meal it was told to eat is not counted as its own idea', () => {
    const s = createSim(1);
    run(s, ticks(8));
    teachCareWords(s, WORDS);
    s.chem.drives[HUNGER] = 0.8;
    const events = step(s, [{ type: 'say', text: 'eat apple' }]);
    for (const e of run(s, ticks(4))) events.push(e);
    expect(events.some((e) => e.type === 'effect' && e.verb === 'eat' && e.target === 'food')).toBe(true);
    expect(events.some((e) => e.type === 'selfcare')).toBe(false);
  });

  it('a meal that follows a click on the food is not counted as its own idea either', () => {
    for (const seed of SEEDS) {
      const s = createSim(seed);
      run(s, ticks(8));
      teachCareWords(s, WORDS);
      careFor(s, 480, WORDS);
      s.chem.drives[HUNGER] = 0.8;
      const food = CLASSES.indexOf('food');
      while (!s.objects.some((o) => o.cls === food && o.present)) step(s);
      const events = step(s, [{ type: 'point', cls: food }]);
      // Only the choice it makes straight after the click is yours.
      for (let i = 0; i < ticks(1); i++) for (const e of step(s)) events.push(e);
      const start = s.pet.actionStartedAt;
      while (s.pet.actionStartedAt === start) for (const e of step(s)) events.push(e);
      // (Only the meal: an action already under way before the click, like pushing the ball, can still land.)
      expect(events.some((e) => e.type === 'selfcare' && e.verb === 'eat'), `seed ${seed}`).toBe(false);
    }
  });

  it('judges "was it hungry?" by the hunger, not by how rewarding this pet finds food', () => {
    const g = defaultGenome();
    g.chem.rewardPerDriveDrop = 0.4;
    const s = createSim(1, g);
    run(s, ticks(8));
    teachCareWords(s, WORDS);
    s.chem.drives[HUNGER] = 0.9;
    const events = step(s, [{ type: 'say', text: 'eat apple' }]);
    for (const e of run(s, ticks(8))) events.push(e);
    expect(events.some((e) => e.type === 'effect' && e.note === 'ate the food')).toBe(true);
    expect(events.some((e) => e.type === 'effect' && e.note.includes('for nothing'))).toBe(false);
    expect(events.some((e) => e.type === 'punishment' && e.source.includes('for nothing'))).toBe(false);
  });

  it('does not flip between ill and well if a genome has the two thresholds the wrong way round', () => {
    const g = defaultGenome();
    g.chem.health.illBelow = 0.7;
    g.chem.health.wellAbove = 0.4;
    const s = createSim(1, g);
    s.chem.health = 0.5;
    const reports = run(s, ticks(5)).filter((e) => e.type === 'health');
    expect(reports.length).toBeLessThanOrEqual(1);
  });

  it('refuses a save whose health is out of range', () => {
    const s = createSim(1);
    run(s, 20);
    const bad = JSON.parse(serialize(s));
    bad.chem.health = 7;
    expect(() => deserialize(JSON.stringify(bad))).toThrow();
  });

  it('is governed by the genome: with no needs that matter, nothing makes it ill', () => {
    const g = defaultGenome();
    for (const d of DRIVES) g.chem.health.needs[d] = 0;
    const s = createSim(2, g);
    run(s, ticks(600));
    expect(s.pet.ill).toBe(false);
    expect(s.chem.health).toBe(1);
  });

  it('loads a pet saved before health existed, as a well pet', () => {
    const s = createSim(3);
    run(s, ticks(20));
    const old = JSON.parse(asVersion6Save(s));
    old.version = 2;
    delete old.chem.health;
    delete old.pet.ill;
    delete old.genome.chem.health;
    delete old.pet.handFed;
    const loaded = deserialize(JSON.stringify(old));
    expect(loaded.version).toBe(10);
    expect(loaded.chem.health).toBe(1);
    expect(loaded.pet.ill).toBe(false);
    run(loaded, ticks(60));
    expect(serialize(loaded)).not.toMatch(/null|NaN|Infinity/);
  });
});
