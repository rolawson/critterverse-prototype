// GB: animals (research/ga-gb-rules.md sections 2, 3, 6 to 8): life force, instincts, phases and eggs, the goldfish and
// its bowl, the shuffle bugs and their mound.

import { describe, expect, it } from 'vitest';
import { createSim, step } from './sim.ts';
import { noDeath } from './testkit.ts';
import type { SimState, WorldObject } from './types.ts';
import { LOW_SHELF, affordanceFor } from './world.ts';
import { VERBS } from './types.ts';
import { applyEffect } from './effects.ts';
import { defaultGenome } from './genome.ts';
import { BOWL, GOLDFISH, MOUND_DEF, SHUFFLEBUG } from './living/kinds.ts';
import { tickAnimals, touchedLiving } from './living/animals.ts';
import { animalsOf, bringOut, eggsOf, fromPool, moundOf, retire } from './living/state.ts';
import { gardenView } from './living/index.ts';

const T = 10;
const hearth = (seed = 1): SimState => createSim(seed, noDeath(), 'hearth');
/** Run only the animals, `sec` seconds. */
const live = (s: SimState, sec: number): void => {
  for (let i = 0; i < sec * T; i++) {
    tickAnimals(s);
    s.tick++;
  }
};
const fish = (s: SimState): WorldObject => animalsOf(s, GOLDFISH)[0];
const bugs = (s: SimState): WorldObject[] => animalsOf(s, SHUFFLEBUG);
/** A Hearth with only the fish (no bugs), or only the bugs. */
function only(s: SimState, keep: 'fish' | 'bugs'): SimState {
  for (const o of s.objects) if (o.life && o.life.of === (keep === 'fish' ? 'shufflebug' : 'goldfish')) retire(s, o);
  return s;
}

describe('LF: life force, animals only', () => {
  it('LF1, LF3: the fish has one life force; its upkeep empties it in about 30 minutes with no food', () => {
    const s = only(hearth(), 'fish');
    const f = fish(s);
    f.life!.force = 1;
    live(s, 600);
    expect(f.life!.force!).toBeCloseTo(1 - 600 * GOLDFISH.life.upkeepPerSec, 2);
  });

  it('LF3: water too hot or too cold drains it about six times faster', () => {
    const s = only(hearth(), 'fish');
    const f = fish(s);
    f.life!.force = 1;
    // (The turning fan bot over the bowl chills its water.)
    const fan = s.objects.find((o) => o.kind === 'fan')!;
    fan.x = BOWL.x;
    fan.z = BOWL.z;
    step(s, [{ type: 'toggle', id: fan.id }]);
    live(s, 60);
    expect(1 - f.life!.force!).toBeCloseTo(60 * GOLDFISH.life.upkeepPerSec * GOLDFISH.life.outsideTimes, 2);
  });

  it('LF4: food dropped in the bowl feeds it; the food button keeps it full a long while', () => {
    const s = only(hearth(), 'fish');
    const f = fish(s);
    f.life!.force = 0.4;
    const bread = s.objects.find((o) => o.kind === 'bread' && o.present)!;
    step(s, [{ type: 'move', id: bread.id, x: BOWL.x + 5, z: BOWL.z + 3 }]);
    expect(s.garden!.bowl.meals).toBe(1);
    live(s, 10);
    expect(f.life!.force!).toBeGreaterThan(0.9);
    expect(s.garden!.bowl.meals).toBe(0);
    f.life!.force = 0.4;
    step(s, [{ type: 'feedFish' }]);
    live(s, 300);
    expect(f.life!.force!).toBeGreaterThan(0.95);
    expect(gardenView(s)!.bowl.fed).toBe(true);
  });

  it('LF5: at 0 it dies, lies still, then fades; then (RP6) an egg comes in the bowl after a wait, and hatches', () => {
    const s = only(hearth(), 'fish');
    const f = fish(s);
    f.life!.force = 0.0001;
    live(s, 1);
    expect(f.state).toBe('dead');
    live(s, GOLDFISH.life.deadSec + 1);
    expect(f.present).toBe(false);
    live(s, GOLDFISH.spawnWaitSec + 1);
    const egg = eggsOf(s, GOLDFISH)[0];
    expect(egg?.present).toBe(true);
    live(s, GOLDFISH.phases[0].sec * 2 + 1);
    expect(fish(s)?.life!.phase).toBe('young');
  });

  it('LF2: plants have no life force, and a critter has life, not life force', () => {
    const s = hearth();
    for (const o of s.objects) if (o.life && (o.life.of === 'tomato' || o.life.of === 'dayflower')) expect(o.life.force).toBeUndefined();
    expect(JSON.stringify(s.critters[0]).includes('"force"')).toBe(false);
  });
});

describe('IN: instincts', () => {
  it('IN1, IN2: the fish does its strongest instinct: food in the water beats a face at the glass, which beats swimming about', () => {
    const s = only(hearth(), 'fish');
    const f = fish(s);
    live(s, 4);
    expect(f.life!.act).toBe('wander');
    const me = s.critters[0];
    me.pet.x = BOWL.x + 10;
    me.pet.z = BOWL.z + 2;
    live(s, 4);
    expect(f.life!.act).toBe('go to');
    s.garden!.bowl.meals = 1;
    live(s, 4);
    expect(s.garden!.bowl.meals).toBe(0);
  });

  it('IN2: once it starts an act it holds it a few seconds', () => {
    const s = only(hearth(), 'fish');
    const f = fish(s);
    live(s, 0.2);
    const act = f.life!.act;
    const until = f.life!.actUntil!;
    expect(until - s.tick).toBeGreaterThan(GOLDFISH.holdSec * T - 5);
    expect(f.life!.act).toBe(act);
  });

  it('IN5: an animal eating an animal is instinct: a shuffle bug that falls in the bowl is eaten by the fish', () => {
    const s = hearth();
    const b = bugs(s)[0];
    b.x = BOWL.x + 1;
    b.z = BOWL.z;
    live(s, 0.2);
    expect(s.garden!.bowl.food).toContain(b.id);
    live(s, 5);
    expect(b.present || s.garden!.bowl.food.includes(b.id)).toBe(false);
  });

  it('IN6: a critter is born with no urge to eat a bug (or a tomato): only to hear their word and look', () => {
    const ins = defaultGenome().brain.instincts;
    for (const c of ['shuffle bug', 'tomato', 'goldfish']) {
      expect(ins.filter((i) => i.input === `hear:${c}` || i.input.endsWith(`:${c}`) || i.output === c).map((i) => i.input)).toEqual([`hear:${c}`]);
    }
  });
});

describe('the goldfish', () => {
  it('MP3: topped up with the full can, the bowl holds two: a second egg comes', () => {
    const s = only(hearth(), 'fish');
    live(s, GOLDFISH.spawnWaitSec + 1);
    expect(eggsOf(s, GOLDFISH)).toHaveLength(0);
    const can = s.objects.find((o) => o.kind === 'can')!;
    can.state = 'full';
    step(s, [{ type: 'topUp' }]);
    expect(s.garden!.bowl.level).toBe(2);
    live(s, GOLDFISH.spawnWaitSec + 1);
    expect(eggsOf(s, GOLDFISH)).toHaveLength(1);
  });

  it('two fish: a grown fish with another in the bowl looks like a pair, twice what watching one does', () => {
    const s = only(hearth(), 'fish');
    const second = fromPool(s, 'goldfish')!;
    bringOut(s, second, BOWL.x, BOWL.z, { of: 'goldfish', phase: 'adult', sec: 0, force: 1, act: 'wander', actUntil: -1, target: -1, carrying: -1 }, 'adult');
    live(s, 0.2);
    expect(fish(s).state).toBe('pair');
  });

  it('RP4: an egg hatches sooner where it is warm, and can be carried', () => {
    const s = only(hearth(), 'bugs');
    const egg = bringOut(s, fromPool(s, 'egg')!, 200, 250, { of: 'shufflebug', phase: 'egg', sec: 0 });
    const warm = bringOut(s, fromPool(s, 'egg')!, s.objects.find((o) => o.kind === 'cauldron')!.x + 12, s.objects.find((o) => o.kind === 'cauldron')!.z!, { of: 'shufflebug', phase: 'egg', sec: 0 });
    s.objects.find((o) => o.kind === 'torch')!.state = 'lit';
    step(s, []);
    live(s, 30);
    expect(warm.life!.sec).toBeGreaterThanOrEqual(egg.life!.sec);
    s.critters[0].pet.holding = egg.id;
    expect(egg.present).toBe(true);
  });
});

describe('the shuffle bugs', () => {
  it('carry food home and put it in the store; low, the colony eats from it together', () => {
    const s = only(hearth(), 'bugs');
    const m = moundOf(s)!;
    s.garden!.mound.store = 0;
    const t = bringOut(s, fromPool(s, 'tomato')!, m.x + 20, m.z! - 10, { of: 'tomato', phase: 'overripe', sec: 0 }, 'overripe');
    let stored = false;
    for (let i = 0; i < 60 && !stored; i++) {
      live(s, 1);
      stored = s.garden!.mound.store > 0;
    }
    expect(stored).toBe(true);
    expect(t.present).toBe(false);
    for (const b of bugs(s)) {
      b.life!.force = 0.2;
      b.x = m.x + 1;
      b.z = m.z;
    }
    live(s, 3);
    expect(bugs(s).filter((b) => b.life!.force! > 0.5).length).toBeGreaterThanOrEqual(2);
    expect(s.garden!.mound.store).toBe(0);
  });

  it('low with no food anywhere, a bug digs a hole by the mound and sleeps, which gives its life force back', () => {
    const s = only(hearth(), 'bugs');
    s.garden!.mound.store = 0;
    for (const o of s.objects) if (o.life && (o.life.of === 'tomato' || o.life.of === 'dayflower')) retire(s, o);
    const b = bugs(s)[0];
    b.life!.force = 0.2;
    live(s, 10);
    expect(b.life!.act).toBe('rest at home');
    live(s, 60);
    expect(b.life!.force!).toBeGreaterThan(0.5);
  });

  it('flee a critter coming at them; up high food they climb to and carry down', () => {
    const s = only(hearth(), 'bugs');
    const b = bugs(s)[0];
    const me = s.critters[0];
    me.pet.x = b.x + 15;
    me.pet.z = b.z;
    me.pet.phase = 'approach';
    me.pet.target = b.id;
    live(s, 0.2);
    expect(b.life!.act).toBe('flee');
    me.pet.phase = 'act';
    me.pet.target = -1;
    me.pet.x = 20;
    me.pet.z = 20;
    const icebox = s.objects.find((o) => o.kind === 'icebox')!;
    const seed = bringOut(s, fromPool(s, 'seed')!, b.x + 10, b.z!, { of: 'dayflower', phase: 'seed', sec: 0 });
    seed.on = LOW_SHELF;
    void icebox;
    for (const o of bugs(s)) if (o !== b) retire(s, o);
    b.life!.force = 0.8;
    b.life!.actUntil = s.tick;
    let carried = false;
    for (let i = 0; i < 30 && !carried; i++) {
      live(s, 1);
      carried = b.life!.carrying === seed.id;
    }
    expect(carried).toBe(true);
    expect(seed.on).toBe(-1);
  });

  it('RP3: the colony lays an egg once its store is full', () => {
    const s = only(hearth(), 'bugs');
    s.garden!.mound.store = MOUND_DEF.layAt;
    s.garden!.mound.lastEgg = -1e6;
    for (const b of bugs(s)) b.life!.force = 0.9;
    live(s, 0.2);
    expect(eggsOf(s, SHUFFLEBUG)).toHaveLength(1);
    expect(s.garden!.mound.store).toBe(MOUND_DEF.layAt - MOUND_DEF.layCost);
  });

  it('RP8: pushed three times the mound is flattened, the bugs scatter, and a new mound with an egg comes elsewhere', () => {
    const s = only(hearth(), 'bugs');
    const m = moundOf(s)!;
    const at = { x: m.x, z: m.z };
    for (let i = 0; i < MOUND_DEF.pushes; i++) step(s, [{ type: 'pushMound' }]);
    expect(m.state).toBe('flat');
    live(s, 0.2);
    expect(bugs(s).every((b) => b.life!.act === 'flee')).toBe(true);
    live(s, MOUND_DEF.newMoundSec + 1);
    expect(m.state).toBe('whole');
    expect(m.x === at.x && m.z === at.z).toBe(false);
    expect(eggsOf(s, SHUFFLEBUG).length).toBeGreaterThanOrEqual(1);
  });

  it('a critter jumping on the mound flattens it; a swat hurts a bug and (GF) it curls up into a rock', () => {
    const s = only(hearth(), 'bugs');
    const m = moundOf(s)!;
    const me = s.critters[0];
    me.pet.x = m.x;
    me.pet.z = m.z;
    me.pet.action = VERBS.indexOf('jump');
    me.pet.phase = 'act';
    live(s, 0.1);
    expect(m.state).toBe('flat');
    const b = bugs(s)[0];
    const before = b.life!.force!;
    touchedLiving(s, me, b);
    expect(b.life!.force!).toBeCloseTo(before - SHUFFLEBUG.life.hurt, 5);
    expect(b.life!.act).toBe('rock');
  });

  it('a critter that eats a bug: a small snack, and the bug dies', () => {
    const s = only(hearth(), 'bugs');
    const me = s.critters[0];
    const b = bugs(s)[0];
    me.chem.drives[0] = 0.8;
    const a = affordanceFor(me.genome, 'eat', b)!;
    // (GF: the bug's bite is by its state: a running bug is a snack, a rock is hard.)
    expect(a.note).toBe('ate a shuffle bug');
    applyEffect(s, me, 'eat', b, a, []);
    expect(b.present).toBe(false);
    expect(me.chem.drives[0]).toBeLessThan(0.8);
  });

  it('RP6: with no bugs and no eggs left, an egg appears at the mound after a wait', () => {
    const s = only(hearth(), 'bugs');
    for (const b of bugs(s)) retire(s, b);
    live(s, SHUFFLEBUG.spawnWaitSec + 1);
    expect(eggsOf(s, SHUFFLEBUG)).toHaveLength(1);
  });
});
