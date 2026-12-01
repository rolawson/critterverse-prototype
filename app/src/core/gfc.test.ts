// GF step C (11/29, research/gf-step-c.md, Rob's go: "ok please build this and the rest"): food pulls a hungry critter;
// a hungry critter tries eating what is new to its mouth; a bug's bite at home; rotten food, which bugs prefer; longer
// ripening, and the ice box stopping it; the cauldron's reach; the open basket; bugs separated, kept in the basket or the
// ice box; the Move button for the pot, the plant and the mound; the can's pours (six since GF); the new spots; old saves.
// GF (Rob 11/29): the cauldron's fire burns on its own and burns down; water and air douse it; the torch on its stone.

import { describe, expect, it } from 'vitest';
import { createSim, step } from './sim.ts';
import { noDeath } from './testkit.ts';
import type { Command, SimState, WorldObject } from './types.ts';
import { VERBS } from './types.ts';
import { CLASS_DEFS, FLOOR, GRABBABLE, HEARTH_PLATFORM, HIGH_SHELF, MOVE_BUTTON, ROOMS, affordanceFor as baseAffordance } from './world.ts';
import { bringOut, fromPool, animalsOf, moundOf, retire } from './living/state.ts';
import { homeOf, keptIn, tickAnimals } from './living/animals.ts';
import { BUG_KEEP, GARDEN_THINGS, MOUND_DEF, SHUFFLEBUG, TOMATO } from './living/kinds.ts';
import { tickPlants, canRoot } from './living/plants.ts';
import { tickGardenThings } from './living/things.ts';
import { gardenView } from './living/index.ts';
import { HUNGER, TIREDNESS } from './base.ts';
import { easesNeed, needCalm, needCalmFor, strength } from './decide.ts';
import { hungryByNew, newToMouth } from './brain.ts';
import { deserialize, serialize } from './save.ts';
import { apart } from './place.ts';
import { insideSolid } from './solids.ts';
import { objectOfClass, surfaceOf, bowlSpot } from './room.ts';
import { visibility } from './sight.ts';
import { iceboxOf } from './things/icebox.ts';
import {
  BALL_SPOT, CANDLE_SPOT, COURT, DECKS, DOLL_SPOT, FENCE, FISHBOWL, FOUNTAIN_SPOT, GONG_SPOT, JACK_SPOT, OLD_FISHBOWL, OLD_STEP_B_SPOTS,
  OLD_TORCH_POSTS, OPEN_PATH, PLATFORM_SPOT, STONES, TORCH_STONE, TRAMPOLINE_SPOT, URN_SPOT, WHIMSY_HALF, rampFoot, stoneSpot, torchSpot,
} from './hearth.ts';
import { fireLeft, putOutCauldron } from './things/fire.ts';
import { defaultGenome } from './genome.ts';
import { WALL_SPOT } from './world.ts';
import { heightOf, setState, solidsOf } from './room.ts';
import { DATULIP_BED, PATH, APPLE_TREE } from './garden.ts';

const T = 10;
const hearth = (seed = 1): SimState => createSim(seed, noDeath(), 'hearth');
const thing = (s: SimState, kind: string): WorldObject => s.objects.find((o) => o.kind === kind && o.present)!;
const EAT = VERBS.indexOf('eat');
const cmd = (s: SimState, c: Command) => step(s, [c]);
/** Run only the animals, `sec` seconds. */
const live = (s: SimState, sec: number): void => {
  for (let i = 0; i < sec * T; i++) {
    tickAnimals(s);
    tickGardenThings(s);
    s.tick++;
  }
};
/** The critters out of the way, far off in the courtyard's back corner. */
function away(s: SimState): void {
  for (const c of s.critters) {
    c.pet.x = 20;
    c.pet.z = 20;
    c.pet.phase = 'act';
    c.pet.target = -1;
  }
}
/** One critter, hungry, standing at a spot in the open courtyard; the other out of the way. */
function hungryAt(s: SimState, x: number, z: number, hunger = 0.7) {
  const me = s.critters[0];
  for (const c of s.critters.slice(1)) {
    c.pet.x = 20;
    c.pet.z = 20;
  }
  me.pet.x = x;
  me.pet.z = z;
  me.chem.drives[HUNGER] = hunger;
  return me;
}
const tomatoAt = (s: SimState, x: number, z: number, phase = 'ripe'): WorldObject =>
  bringOut(s, fromPool(s, 'tomato')!, x, z, { of: 'tomato', phase, sec: 0 }, phase);
/** Does the critter try eating `o` within `sec`, hunger kept up? */
function triesWithin(s: SimState, o: WorldObject, sec: number, hunger = 0.7): boolean {
  const me = s.critters[0];
  for (let i = 0; i < sec * T; i++) {
    step(s, []);
    me.chem.drives[HUNGER] = Math.max(me.chem.drives[HUNGER], hunger);
    if (me.pet.action === EAT && me.pet.target === o.id) return true;
  }
  return false;
}

describe('GF step C 1: a need pulls to what eases it, and damps only the rest', () => {
  it('food eases hunger and a bed tiredness, read off their own affordances; the ball eases neither', () => {
    const s = hearth();
    const me = s.critters[0];
    const t = tomatoAt(s, 100, 100);
    expect(easesNeed(me, t, HUNGER)).toBe(true);
    expect(easesNeed(me, thing(s, 'ball'), HUNGER)).toBe(false);
    expect(easesNeed(me, thing(s, 'bed'), TIREDNESS)).toBe(true);
    // (The floor's rest eases tiredness anywhere, but the ball isn't a bed.)
    expect(easesNeed(me, thing(s, 'ball'), TIREDNESS)).toBe(false);
  });

  it('very hungry, a food catches its eye up to twice as hard, and the ball is damped as before', () => {
    const s = hearth();
    const me = s.critters[0];
    me.chem.drives[HUNGER] = 0.9;
    const t = tomatoAt(s, 100, 100);
    const calm = needCalm(me);
    expect(calm).toBeLessThan(1);
    const st = strength(me, 0.9);
    expect(needCalmFor(me, t, calm)).toEqual({ eye: 1 + me.genome.brain.needPull * st, noise: 1 });
    expect(needCalmFor(me, thing(s, 'ball'), calm)).toEqual({ eye: calm, noise: calm });
    // (Not hungry: no change either way.)
    me.chem.drives[HUNGER] = 0.1;
    expect(needCalmFor(me, t, needCalm(me)).eye).toBe(1);
  });
});

describe('GF step C 2: hungry, it tries what is new to its mouth', () => {
  it('a hungry newborn tries a ripe tomato set in front of it within 10 s, in at least 8 of 10 seeds', () => {
    let tried = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const s = hearth(seed);
      hungryAt(s, 170, 70);
      if (triesWithin(s, tomatoAt(s, 176, 70), 10)) tried++;
    }
    expect(tried).toBeGreaterThanOrEqual(8);
  });

  it('and the plant\'s fruit, in at least 8 of 10 seeds', () => {
    let tried = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const s = hearth(seed);
      hungryAt(s, 170, 70);
      const f = s.objects.find((o) => o.kind === 'fruit')!;
      f.present = true;
      f.x = 176;
      f.z = 70;
      f.on = FLOOR;
      f.fellAt = s.tick;
      f.state = 'ripe';
      if (triesWithin(s, f, 10)) tried++;
    }
    expect(tried).toBeGreaterThanOrEqual(8);
  });

  it('the lean is on only hungry, near, and new to its mouth; once tried, the kind is known', () => {
    const s = hearth();
    const me = hungryAt(s, 170, 70);
    const t = tomatoAt(s, 176, 70);
    me.pet.attention = t.cls;
    expect(objectOfClass(s, me, t.cls)).toBe(t);
    expect(hungryByNew(s, me)).toBe(true);
    me.chem.drives[HUNGER] = 0.4;
    expect(hungryByNew(s, me)).toBe(false);
    me.chem.drives[HUNGER] = 0.7;
    t.x = 170 + me.genome.brain.tryNewWithin + 5;
    expect(hungryByNew(s, me)).toBe(false);
    t.x = 176;
    // (Bread it is born knowing is food doesn't need it; but a kind it has tasted is never new again.)
    me.pet.tasted = ['tomato'];
    expect(newToMouth(me, 'tomato')).toBe(false);
    expect(hungryByNew(s, me)).toBe(false);
    // (Saved before the list: what it learned to expect of eating it counts as tried.)
    delete me.pet.tasted;
    me.pet.expects['eat tomato'] = me.chem.drives.map(() => 0.1);
    expect(newToMouth(me, 'tomato')).toBe(false);
  });

  it('tries the ball a few times at most, then leaves it: it learned it is no food', () => {
    for (const seed of [1, 2, 3]) {
      const s = hearth(seed);
      const me = hungryAt(s, 170, 70);
      // (GF: the Hearth starts with the cauldron's fire lit now; out, as when this was written, so the hot pot and its soup
      // don't draw the hungry eye away from the ball for the whole 90 s.)
      putOutCauldron(s, thing(s, 'cauldron'), 'doused', []);
      const ball = thing(s, 'ball');
      ball.x = 176;
      ball.z = 70;
      let bites = 0;
      let wasEating = false;
      for (let i = 0; i < 90 * T; i++) {
        step(s, []);
        me.chem.drives[HUNGER] = Math.max(me.chem.drives[HUNGER], 0.7);
        const eating = me.pet.action === EAT && me.pet.target === ball.id && me.pet.phase === 'act';
        if (eating && !wasEating) bites++;
        wasEating = eating;
        // (The ball rolls: keep it in front of it.)
        ball.x = me.pet.x + 6;
        ball.z = me.pet.z;
        ball.vx = 0;
      }
      expect(me.pet.tasted).toContain('ball');
      expect(bites, `seed ${seed}`).toBeLessThanOrEqual(4);
    }
  });

  it('a save from before has the new instinct added, and keeps what it learned', () => {
    const s = hearth();
    const me = s.critters[0];
    me.genome.brain.instincts = me.genome.brain.instincts.filter((i) => i.input !== 'is:hungry by a new thing');
    const back = deserialize(serialize(s));
    expect(back.critters[0].pet.tasted).toBeUndefined();
  });
});

describe('GF step C 3: a bug bringing food home eats a bite', () => {
  it('its life force fills by one meal, and the food still goes in the store', () => {
    const s = hearth();
    away(s);
    const b = animalsOf(s, SHUFFLEBUG)[0];
    const h = homeOf(s, SHUFFLEBUG);
    b.x = h.x + 3;
    b.z = h.z;
    b.life!.force = 0.3;
    const t = tomatoAt(s, b.x, b.z);
    b.life!.carrying = t.id;
    b.life!.act = 'carry home';
    b.life!.goal = { x: h.x, z: h.z };
    b.life!.actUntil = s.tick + 30;
    const store = s.garden!.mound.store;
    live(s, 2);
    expect(t.present).toBe(false);
    expect(s.garden!.mound.store).toBe(store + 1);
    expect(b.life!.force).toBeGreaterThan(0.3 + SHUFFLEBUG.life.foodGives * BUG_KEEP.biteMeals - 0.02);
  });
});

describe('GF step C 4: rotten food, and bugs prefer it', () => {
  it('a tomato is ripe 20 minutes, overripe 10, rotten 10, then gone; rotten is a phase the page can read', () => {
    const f = TOMATO.fruit!;
    expect(f.phases.map((p) => [p.id, p.sec])).toEqual([['unripe', 240], ['ripe', 1200], ['overripe', 600]]);
    expect(f.rotSec).toBe(600);
    const s = hearth();
    away(s);
    const t = tomatoAt(s, 60, 250, 'overripe');
    t.life!.sec = 600 - 1;
    tickPlants(s, 2 * T);
    expect(t.life!.phase).toBe('rotten');
    expect(t.state).toBe('rotten');
    expect(gardenView(s)).toBeDefined();
    t.life!.sec = 600 - 1;
    tickPlants(s, 2 * T);
    expect(t.present).toBe(false);
  });

  it('the plant\'s fruit: ripe 20 minutes, overripe 10, rotten 10', () => {
    const w = hearth().critters[0].genome.world;
    expect([w.fruitRipeSec, w.fruitRotSec, w.fruitRottenSec]).toEqual([1200, 600, 600]);
  });

  it('to a critter rotten is overripe: the same sight, and eaten, the same fever', () => {
    const s = hearth();
    const t = tomatoAt(s, 60, 250, 'rotten');
    expect(t.cls).toBe(tomatoAt(s, 70, 250, 'overripe').cls);
    const a = baseAffordance(s.critters[0].genome, 'eat', t);
    expect(a?.sickens).toBe('fever');
  });

  it('a foraging bug picks an overripe tomato over a nearer ripe one; a rotten one is two meals in the store', () => {
    const s = hearth();
    away(s);
    const b = animalsOf(s, SHUFFLEBUG)[0];
    for (const o of animalsOf(s, SHUFFLEBUG).slice(1)) o.x = 240;
    b.x = 60;
    b.z = 250;
    b.life!.force = 0.6;
    const ripe = tomatoAt(s, 64, 250);
    const rotten = tomatoAt(s, 60 + 20, 250, 'rotten');
    for (let i = 0; i < 20 * T && (b.life!.carrying ?? -1) < 0; i++) {
      tickAnimals(s);
      s.tick++;
    }
    expect(b.life!.carrying).toBe(rotten.id);
    expect(ripe.present).toBe(true);
    const store = s.garden!.mound.store;
    for (let i = 0; i < 120 * T && rotten.present; i++) {
      tickAnimals(s);
      s.tick++;
    }
    expect(rotten.present).toBe(false);
    expect(s.garden!.mound.store).toBe(Math.min(MOUND_DEF.storeMost, store + BUG_KEEP.rottenMeals));
  });
});

describe('GF step C 5: the ice box stops a tomato ripening', () => {
  // (HT: taken out, it first has a grace as long as it was in, switched on: 60 s here, ht.test.ts.)
  it('switched on, its clock stands; switched off, it ripens; taken out, after its grace it carries on from where it was', () => {
    const s = hearth();
    away(s);
    const t = tomatoAt(s, 60, 250);
    t.life!.sec = 100;
    const box = iceboxOf(s)!;
    box.state = 'on';
    cmd(s, { type: 'icebox', id: t.id, put: true });
    expect(s.icebox).toContain(t.id);
    for (let i = 0; i < 60 * T; i++) step(s, []);
    expect(t.life!.sec).toBeCloseTo(100, 5);
    box.state = 'off';
    for (let i = 0; i < 10 * T; i++) step(s, []);
    expect(t.life!.sec).toBeGreaterThan(105);
    box.state = 'on';
    const at = t.life!.sec;
    cmd(s, { type: 'icebox', id: t.id, put: false });
    // (Out, by the pantry: only the plants' tick, so no critter eats it first.)
    tickPlants(s, 10 * T);
    expect(t.life!.sec).toBe(at);
    s.tick = t.graceUntil!;
    tickPlants(s, 10 * T);
    expect(t.life!.sec).toBeGreaterThan(at + 5);
  });
});

describe('GF step C 6: the cauldron fills a bowl within 24', () => {
  it('fillRange is 24', () => {
    expect(hearth().critters[0].genome.heat.fillRange).toBe(24);
  });
});

describe('GF step C 7: the Garden basket, with an open top', () => {
  it('up on the deck, a thing taken out lands beside it on the deck', () => {
    const s = hearth();
    away(s);
    const basket = thing(s, 'basket');
    cmd(s, { type: 'move', id: basket.id, x: 100, z: 40, onto: HIGH_SHELF });
    expect(basket.on).toBe(HIGH_SHELF);
    const t = tomatoAt(s, 60, 250);
    cmd(s, { type: 'basket', id: t.id, put: true });
    expect(s.garden!.basket).toContain(t.id);
    cmd(s, { type: 'basket', id: t.id, put: false });
    expect(s.garden!.basket).not.toContain(t.id);
    expect(t.on).toBe(HIGH_SHELF);
    // (6 out, clear of its rim: the step C touch-up, living/actions.ts.)
    expect(apart(t, basket)).toBeLessThanOrEqual(6);
  });

  it('what is in it is in the room at the basket, in sight; carried about, it goes with it; a paw that takes it has it', () => {
    const s = hearth();
    away(s);
    const me = s.critters[0];
    const basket = thing(s, 'basket');
    const t = tomatoAt(s, 60, 250);
    cmd(s, { type: 'basket', id: t.id, put: true });
    expect(t.present).toBe(true);
    expect({ x: t.x, z: t.z, on: t.on }).toEqual({ x: basket.x, z: basket.z, on: basket.on });
    me.pet.x = basket.x - 8;
    me.pet.z = basket.z;
    expect(visibility(s, me, t)).toBeGreaterThan(0);
    cmd(s, { type: 'move', id: basket.id, x: basket.x - 30, z: basket.z });
    step(s, []);
    expect({ x: t.x, z: t.z }).toEqual({ x: basket.x, z: basket.z });
    // (A critter reaches in and takes it: it is carrying it, out of the basket.)
    me.pet.holding = t.id;
    step(s, []);
    expect(s.garden!.basket).not.toContain(t.id);
    expect(me.pet.holding).toBe(t.id);
    // (Bugs don't forage from it.)
    const t2 = tomatoAt(s, 60, 250, 'rotten');
    cmd(s, { type: 'basket', id: t2.id, put: true });
    const b = animalsOf(s, SHUFFLEBUG)[0];
    b.x = basket.x + 4;
    b.z = basket.z;
    live(s, 5);
    expect(s.garden!.basket).toContain(t2.id);
  });
});

describe('GF step C 8: separating bugs, and keeping them', () => {
  it('carried 40 or more from the mound and put down, it takes a patch, forages round it and stays there; put down near home, the patch clears', () => {
    const s = hearth();
    away(s);
    const b = animalsOf(s, SHUFFLEBUG)[0];
    const h = homeOf(s, SHUFFLEBUG);
    const to = { x: 40, z: 200 };
    expect(apart(to, h)).toBeGreaterThan(BUG_KEEP.patchFrom);
    cmd(s, { type: 'move', id: b.id, x: to.x, z: to.z });
    expect(b.life!.patch).toEqual({ x: b.x, z: b.z });
    // (No food anywhere it could reach: it wanders round its patch, and never goes home.)
    for (const o of s.objects) if (o.life && o.life.of === 'tomato' && o.kind === 'tomato') o.present = false;
    let within = 0;
    for (let i = 0; i < 120 * T; i++) {
      tickAnimals(s);
      s.tick++;
      if (apart(b, b.life!.patch ?? to) <= SHUFFLEBUG.range + 5) within++;
      expect(apart(b, h)).toBeGreaterThan(MOUND_DEF.holeWithin + 3);
    }
    // (Now and then a bug sets off anywhere in the place, `ROAMS`; else it keeps within its range of its patch.)
    expect(within / (120 * T)).toBeGreaterThan(0.9);
    cmd(s, { type: 'move', id: b.id, x: h.x + 10, z: h.z });
    expect(b.life!.patch).toBeUndefined();
    const back = deserialize(serialize(s));
    expect(back.objects.find((o) => o.id === b.id)!.life!.patch).toBeUndefined();
  });

  it('with a patch, it carries food home slowly and goes back to its patch after', () => {
    const s = hearth();
    away(s);
    const b = animalsOf(s, SHUFFLEBUG)[0];
    cmd(s, { type: 'move', id: b.id, x: 40, z: 200 });
    live(s, 3);
    const t = tomatoAt(s, b.x + 4, b.z ?? 0, 'overripe');
    let carried = false;
    for (let i = 0; i < 400 * T && t.present; i++) {
      tickAnimals(s);
      s.tick++;
      if (b.life!.carrying === t.id) carried = true;
    }
    expect(carried).toBe(true);
    expect(t.present).toBe(false);
    expect(b.life!.patch).toBeDefined();
    live(s, 60);
    let back = 0;
    for (let i = 0; i < 120 * T; i++) {
      tickAnimals(s);
      s.tick++;
      if (apart(b, b.life!.patch!) <= SHUFFLEBUG.range + 5) back++;
    }
    expect(back / (120 * T)).toBeGreaterThan(0.8);
  });

  it('in the basket it stays a rock and fades in about 10 minutes; taken out before, it runs', () => {
    const s = hearth();
    away(s);
    const b = animalsOf(s, SHUFFLEBUG)[0];
    b.life!.force = 1;
    cmd(s, { type: 'basket', id: b.id, put: true });
    expect(keptIn(s, b)).toBe('basket');
    expect(gardenView(s)!.keptBugs).toMatchObject([{ id: b.id, where: 'basket', dead: false }]);
    live(s, 60);
    expect(b.state).toBe('rock');
    expect(b.life!.force).toBeCloseTo(1 - 60 * BUG_KEEP.basketDrainPerSec, 2);
    cmd(s, { type: 'basket', id: b.id, put: false });
    expect(b.life!.rock).toBeUndefined();
    expect(b.life!.act).toBe('flee');
    cmd(s, { type: 'basket', id: b.id, put: true });
    let died = -1;
    for (let i = 0; i < 700 * T && died < 0; i++) {
      tickAnimals(s);
      tickGardenThings(s);
      s.tick++;
      if (b.life?.fadesAt !== undefined) died = i / T;
    }
    expect(died).toBeGreaterThan(500);
    expect(died).toBeLessThan(620);
    live(s, 10);
    expect(b.present).toBe(false);
    expect(s.garden!.basket).not.toContain(b.id);
  });

  it('in the ice box, switched on, it fades about three times as fast; still one of the five while kept', () => {
    const s = hearth();
    away(s);
    iceboxOf(s)!.state = 'on';
    const all = animalsOf(s, SHUFFLEBUG);
    const b = all[0];
    b.life!.force = 1;
    cmd(s, { type: 'icebox', id: b.id, put: true });
    expect(s.icebox).toContain(b.id);
    expect(keptIn(s, b)).toBe('icebox');
    expect(gardenView(s)!.keptBugs.map((k) => k.where)).toEqual(['icebox']);
    let died = -1;
    for (let i = 0; i < 400 * T && died < 0; i++) {
      tickAnimals(s);
      s.tick++;
      if (b.life?.fadesAt !== undefined) died = i / T;
    }
    expect(died).toBeGreaterThan(170);
    expect(died).toBeLessThan(220);
    live(s, 10);
    expect(s.icebox).not.toContain(b.id);
  });

  it('the mound lays no egg while five are alive, one of them kept in the ice box', () => {
    const s = hearth();
    away(s);
    const m = moundOf(s)!;
    while (animalsOf(s, SHUFFLEBUG).length < SHUFFLEBUG.maxPop) {
      const h = homeOf(s, SHUFFLEBUG);
      bringOut(s, fromPool(s, 'shufflebug')!, h.x + 2, h.z, { of: 'shufflebug', phase: 'adult', sec: 0, force: 1, act: 'wander', actUntil: -1, target: -1, carrying: -1 }, 'adult');
    }
    const kept = animalsOf(s, SHUFFLEBUG)[0];
    kept.life!.force = 1;
    cmd(s, { type: 'icebox', id: kept.id, put: true });
    expect(animalsOf(s, SHUFFLEBUG).length).toBe(SHUFFLEBUG.maxPop - 1);
    for (const o of animalsOf(s, SHUFFLEBUG)) o.life!.force = 1;
    s.garden!.mound.store = MOUND_DEF.storeMost;
    s.garden!.mound.lastEgg = -1e6;
    const eggs = () => s.objects.filter((o) => o.kind === 'egg' && o.life?.of === 'shufflebug').length;
    const before = eggs();
    live(s, 3);
    expect(m.state).toBe('whole');
    expect(eggs()).toBe(before);
  });
});

describe('GF step C 9: the Move button for the pot, the plant and the mound', () => {
  it('your hand no longer picks them up, nor a critter\'s paw the pot; Move moves them onto open floor only', () => {
    expect(Object.keys(MOVE_BUTTON).sort()).toEqual(['mound', 'plant', 'pot']);
    expect(GRABBABLE).not.toContain('pot');
    const s = hearth();
    away(s);
    for (const kind of ['pot', 'plant', 'mound']) {
      const o = thing(s, kind);
      cmd(s, { type: 'hold', id: o.id });
      expect(s.youHold, kind).toBe(-1);
    }
    const pot = thing(s, 'pot');
    cmd(s, { type: 'move', id: pot.id, x: 40, z: 140 });
    expect({ x: pot.x, z: pot.z, on: pot.on }).toEqual({ x: 40, z: 140, on: FLOOR });
    // (Onto the fire ring: nothing moves.)
    cmd(s, { type: 'move', id: pot.id, x: COURT.cx, z: COURT.cz });
    expect({ x: pot.x, z: pot.z }).toEqual({ x: 40, z: 140 });
    const m = thing(s, 'mound');
    cmd(s, { type: 'move', id: m.id, x: 60, z: 200 });
    expect(homeOf(s, SHUFFLEBUG)).toEqual({ x: 60, z: 200 });
    const plant = thing(s, 'plant');
    cmd(s, { type: 'move', id: plant.id, x: 200, z: 150 });
    expect({ x: plant.x, z: plant.z }).toEqual({ x: 200, z: 150 });
  });
});

describe('GF step C 10: the can holds six pours (GF, Rob 11/29: "double the water can\'s capacity"; was three)', () => {
  it('each water uses one; filled again it has all six; let go, it only sets down', () => {
    const s = hearth();
    away(s);
    const can = thing(s, 'can');
    can.state = 'full';
    delete s.garden!.canPours;
    expect(GARDEN_THINGS.can.pours).toBe(6);
    expect(gardenView(s)!.can!.pours).toBe(GARDEN_THINGS.can.pours);
    for (const left of [5, 4, 3, 2, 1]) {
      cmd(s, { type: 'water', x: 40, z: 140 });
      expect(can.state).toBe('full');
      expect(gardenView(s)!.can!.pours).toBe(left);
    }
    cmd(s, { type: 'water', x: 40, z: 140 });
    expect(can.state).toBe('empty');
    expect(gardenView(s)!.can!.pours).toBe(0);
    // (Held in your hand, it pours there and stays in your hand.)
    can.state = 'full';
    cmd(s, { type: 'hold', id: can.id, x: 40, z: 140 });
    cmd(s, { type: 'water', x: 40, z: 140 });
    expect(s.youHold).toBe(can.id);
    // (Let go over a bed, it no longer pours.)
    cmd(s, { type: 'move', id: can.id, x: 60, z: 230 });
    step(s, []);
    expect(gardenView(s)!.can!.pours).toBe(5);
    // (By the fountain it fills to all six again.)
    cmd(s, { type: 'move', id: can.id, x: FOUNTAIN_SPOT.x + FOUNTAIN_SPOT.half + 4, z: FOUNTAIN_SPOT.z });
    for (let i = 0; i < (GARDEN_THINGS.can.fillSec + 2) * T; i++) step(s, []);
    expect(gardenView(s)!.can!.pours).toBe(6);
  });

  it('a critter that puts the full can down by planted spots pours one of its pours there (Rob\'s rule, 11/28)', () => {
    const s = hearth();
    away(s);
    const me = s.critters[0];
    const can = thing(s, 'can');
    can.state = 'full';
    delete s.garden!.canPours;
    const p = s.objects.find((o) => o.present && o.life?.wet !== undefined)!;
    me.pet.x = p.x;
    me.pet.z = p.z ?? 0;
    can.x = p.x;
    can.z = p.z ?? 0;
    me.pet.holding = can.id;
    step(s, []);
    me.pet.holding = -1;
    can.x = p.x;
    can.z = p.z ?? 0;
    step(s, []);
    expect(gardenView(s)!.can!.pours).toBe(GARDEN_THINGS.can.pours - 1);
  });

  it('poured at the fishbowl, it tops it up', () => {
    const s = hearth();
    away(s);
    const can = thing(s, 'can');
    can.state = 'full';
    const b = bowlSpot(s);
    cmd(s, { type: 'water', x: b.x + 2, z: b.z });
    expect(s.garden!.bowl.level).toBe(2);
  });
});

describe('GF step C 11: the new spots', () => {
  const solids = ROOMS.hearth.solids!;
  const clear = (x: number, z: number, r: number) => !solids.some((p) => insideSolid(p, x, z, r + OPEN_PATH - 0.5));
  const offGatePath = (x: number, r: number) => x + r <= PATH.x0 || x - r >= PATH.x1;

  it('the fountain and the urn out on the Garden\'s west grass; nothing roots under them; it fills the urn there', () => {
    const s = hearth();
    const f = thing(s, 'fountain');
    const urn = thing(s, 'urn');
    expect({ x: f.x, z: f.z }).toEqual({ x: FOUNTAIN_SPOT.x, z: FOUNTAIN_SPOT.z });
    expect({ x: urn.x, z: urn.z }).toEqual(URN_SPOT);
    expect(f.z!).toBeGreaterThan(FENCE.z + FOUNTAIN_SPOT.half + OPEN_PATH);
    expect(f.x + FOUNTAIN_SPOT.half).toBeLessThan(PATH.x0);
    // (In front of it, toward the front view, and off the stepping stones.)
    expect(urn.z!).toBeGreaterThan(f.z!);
    expect(PATH.x0 - urn.x).toBeGreaterThanOrEqual(20);
    expect(f.z! - FOUNTAIN_SPOT.half).toBeGreaterThan(DATULIP_BED.z1);
    expect(apart(f, APPLE_TREE) - FOUNTAIN_SPOT.half - APPLE_TREE.trunk).toBeGreaterThanOrEqual(OPEN_PATH);
    const k = TOMATO;
    expect(canRoot(s, { ...k, soil: 'bed' }, f.x, f.z!)).toBe(false);
    expect(canRoot(s, { ...k, soil: 'bed' }, urn.x, urn.z!)).toBe(false);
    s.urn.drinks = 0;
    urn.state = 'empty';
    away(s);
    for (let i = 0; i < 40 * T && s.urn.drinks < 3; i++) step(s);
    expect(s.urn.drinks).toBe(3);
    expect(s.objects.find((o) => o.kind === 'gate')!.state).toBe('open');
  });

  it('the gong by the fire, clear of the floor round it and the path to the gate', () => {
    const g = thing(hearth(), 'gong');
    expect({ x: g.x, z: g.z }).toEqual(GONG_SPOT);
    expect(clear(g.x, g.z!, WHIMSY_HALF.gong)).toBe(true);
    expect(apart(g, { x: COURT.cx, z: COURT.cz }) - WHIMSY_HALF.gong).toBeGreaterThan(COURT.floor);
    expect(apart(g, { x: COURT.cx, z: COURT.cz })).toBeLessThan(60);
    expect(offGatePath(g.x, WHIMSY_HALF.gong + OPEN_PATH)).toBe(true);
    expect(FENCE.z - g.z! - WHIMSY_HALF.gong).toBeGreaterThanOrEqual(OPEN_PATH);
  });

  it('the platform between the slide and the garden, the jambox and the lamp on it, the trampoline near it', () => {
    const s = hearth();
    const p = thing(s, 'platform');
    expect(ROOMS.hearth.things[HEARTH_PLATFORM].kind).toBe('platform');
    expect(p.id).toBe(HEARTH_PLATFORM);
    expect({ x: p.x, z: p.z }).toEqual(PLATFORM_SPOT);
    const slide = ROOMS.hearth.slide!;
    expect(p.z!).toBeGreaterThan(slide.foot.z);
    expect(p.z!).toBeLessThan(FENCE.z);
    for (const k of ['jambox', 'lamp']) {
      const o = thing(s, k);
      expect(o.on, k).toBe(p.id);
      expect(surfaceOf(s, o.on)).toBeDefined();
      expect(o.z).toBe(p.z);
    }
    const tr = thing(s, 'trampoline');
    expect({ x: tr.x, z: tr.z }).toEqual(TRAMPOLINE_SPOT);
    expect(apart(tr, p)).toBeLessThan(40);
    expect(clear(tr.x, tr.z!, 6.4)).toBe(true);
  });

  it('the torch starts on the front-right standing stone, out of the fire ring (GF, Rob 11/29)', () => {
    const s = hearth();
    const torch = thing(s, 'torch');
    expect(TORCH_STONE).toBe(STONES[0]);
    expect(torchSpot()).toEqual(stoneSpot(STONES[0]));
    expect({ x: torch.x, z: torch.z }).toEqual(torchSpot());
    expect(torch.on).toBe(WALL_SPOT);
    expect(heightOf(s, torch)).toBe(STONES[0].high);
    // (Front right, at the courtyard's front corner, nowhere near the cauldron.)
    expect(torch.x).toBeGreaterThan(COURT.cx + 100);
    expect(torch.z!).toBeGreaterThan(COURT.cz + 60);
    expect(apart(torch, thing(s, 'cauldron'))).toBeGreaterThan(s.critters[0].genome.heat.lightsWithin);
    // (The iron post is gone from the fire ring: its spots are open floor.)
    for (const q of OLD_TORCH_POSTS) expect(solidsOf(s)!.some((p) => insideSolid(p, q.x, q.z))).toBe(false);
  });

  it('the fishbowl forward, right of the ramp\'s band, off its way on, the floor round the fire and the gate path', () => {
    const s = hearth();
    const b = bowlSpot(s);
    expect(b).toEqual({ x: FISHBOWL.x, z: FISHBOWL.z });
    expect(b.z).toBeGreaterThan(OLD_FISHBOWL.z + 50);
    expect(apart(b, rampFoot(DECKS.ramp1)) - WHIMSY_HALF.stump).toBeGreaterThanOrEqual(OPEN_PATH);
    expect(apart(b, { x: COURT.cx, z: COURT.cz }) - WHIMSY_HALF.stump).toBeGreaterThan(COURT.floor);
    expect(offGatePath(b.x, WHIMSY_HALF.stump + 20)).toBe(true);
  });

  it('the doll by the bed and the candle at the deck\'s far end, up on the deck; the jack and the ball by the tree', () => {
    const s = hearth();
    const doll = thing(s, 'doll');
    const candle = thing(s, 'candle');
    const bed = thing(s, 'bed');
    expect({ x: doll.x, z: doll.z, on: doll.on }).toEqual({ ...DOLL_SPOT, on: HIGH_SHELF });
    expect({ x: candle.x, z: candle.z, on: candle.on }).toEqual({ ...CANDLE_SPOT, on: HIGH_SHELF });
    expect(apart(doll, bed)).toBeLessThan(25);
    expect(apart(candle, bed)).toBeGreaterThan(70);
    const jack = thing(s, 'jack');
    const ball = thing(s, 'ball');
    expect({ x: jack.x, z: jack.z }).toEqual(JACK_SPOT);
    expect({ x: ball.x, z: ball.z }).toEqual(BALL_SPOT);
    expect(clear(jack.x, jack.z!, 4.2)).toBe(true);
    expect(apart(ball, { x: 126, z: 12.6 })).toBeLessThan(25);
  });

  it('an old Hearth: a thing still at its step-B spot moves to its new one, one the player moved stays', () => {
    const s = hearth();
    const old = OLD_STEP_B_SPOTS;
    for (const [k, p] of Object.entries(old)) {
      const o = thing(s, k);
      o.x = p.x;
      o.z = p.z;
      o.homeX = p.x;
      o.homeZ = p.z;
      o.on = k === 'candle' ? HIGH_SHELF : FLOOR;
    }
    const f = thing(s, 'fountain');
    f.x = 158;
    f.z = 133;
    const urn = thing(s, 'urn');
    urn.x = 174;
    urn.z = 135;
    // (The player moved the ball.)
    const ball = thing(s, 'ball');
    ball.x = 50;
    ball.z = 120;
    // (The fishbowl where it first stood, its fish in it.)
    const { placeBowl } = { placeBowl: (x: number, z: number) => cmd(s, { type: 'moveBowl', x, z }) };
    placeBowl(OLD_FISHBOWL.x, OLD_FISHBOWL.z);
    s.garden!.bowl.x = OLD_FISHBOWL.x;
    s.garden!.bowl.z = OLD_FISHBOWL.z;
    const back = deserialize(serialize(s));
    const at = (k: string) => {
      const o = thing(back, k);
      return { x: o.x, z: o.z, on: o.on };
    };
    expect(at('gong')).toEqual({ ...GONG_SPOT, on: FLOOR });
    expect(at('platform')).toEqual({ ...PLATFORM_SPOT, on: FLOOR });
    expect(at('doll')).toEqual({ ...DOLL_SPOT, on: HIGH_SHELF });
    expect(at('candle')).toEqual({ ...CANDLE_SPOT, on: HIGH_SHELF });
    expect(at('jambox').on).toBe(thing(back, 'platform').id);
    expect(at('fountain')).toEqual({ x: FOUNTAIN_SPOT.x, z: FOUNTAIN_SPOT.z, on: FLOOR });
    expect(at('urn')).toEqual({ ...URN_SPOT, on: FLOOR });
    expect(at('ball')).toEqual({ x: 50, z: 120, on: FLOOR });
    expect(bowlSpot(back)).toEqual({ x: FISHBOWL.x, z: FISHBOWL.z });
    void CLASS_DEFS;
  });
});

describe('GF: the cauldron\'s fire burns on its own (Rob 11/29: "it should light the fire under the cauldron, and that fire should go out over time")', () => {
  /** A Hearth whose cauldron's fire burns `burn` seconds, the critters out of the way. */
  const quick = (burn = 20): SimState => {
    const g = noDeath();
    g.heat.cauldronBurnSec = burn;
    const s = createSim(1, g, 'hearth');
    away(s);
    return s;
  };
  const run = (s: SimState, sec: number): ReturnType<typeof step> => {
    const ev: ReturnType<typeof step> = [];
    for (let i = 0; i < sec * T; i++) {
      away(s);
      ev.push(...step(s, []));
    }
    return ev;
  };
  const fires = (ev: ReturnType<typeof step>) => ev.filter((e) => e.type === 'fire' && e.kind === 'cauldron');

  it('a new Hearth starts with it lit and full; it burns 600 s (half a 20-minute day) and goes out by itself', () => {
    expect(defaultGenome().heat.cauldronBurnSec).toBe(600);
    const pot = thing(hearth(), 'cauldron');
    expect(pot.state).toBe('lit');
    const s = quick(20);
    const p = thing(s, 'cauldron');
    expect(fireLeft(s, p)).toBe(1);
    run(s, 10);
    expect(fireLeft(s, p)).toBeCloseTo(0.5, 1);
    expect(p.state).toBe('lit');
    const ev = run(s, 11);
    expect(p.state).toBe('out');
    expect(fireLeft(s, p)).toBe(0);
    expect(fires(ev)).toEqual([expect.objectContaining({ lit: false, why: 'burnt out' })]);
    // (Its pot still cools slowly after: warm, not cold at once.)
    expect(p.warmth!).toBeGreaterThan(0.6);
  });

  it('a lit torch brought near lights it, and near keeps it full; taken away, it burns down; back, full again', () => {
    const s = quick(20);
    const pot = thing(s, 'cauldron');
    const torch = thing(s, 'torch');
    run(s, 21);
    expect(pot.state).toBe('out');
    setState(torch, 'lit');
    const ev = cmd(s, { type: 'move', id: torch.id, x: pot.x + 11, z: pot.z!, onto: FLOOR });
    expect(apart(torch, pot)).toBeLessThanOrEqual(s.critters[0].genome.heat.lightsWithin);
    ev.push(...run(s, 1));
    expect(pot.state).toBe('lit');
    expect(fires(ev)).toEqual([expect.objectContaining({ lit: true })]);
    run(s, 30);
    expect(fireLeft(s, pot)).toBeGreaterThan(0.99);
    cmd(s, { type: 'move', id: torch.id, x: 60, z: 130, onto: FLOOR });
    run(s, 10);
    expect(fireLeft(s, pot)).toBeCloseTo(0.5, 1);
    cmd(s, { type: 'move', id: torch.id, x: pot.x + 11, z: pot.z!, onto: FLOOR });
    run(s, 1);
    expect(fireLeft(s, pot)).toBeGreaterThan(0.99);
  });

  it('a pour douses it (why: doused); with the lit torch still near, it stays out until the torch goes and comes back', () => {
    const s = quick(600);
    const pot = thing(s, 'cauldron');
    const torch = thing(s, 'torch');
    setState(torch, 'lit');
    cmd(s, { type: 'move', id: torch.id, x: pot.x + 11, z: pot.z!, onto: FLOOR });
    run(s, 1);
    const can = thing(s, 'can');
    can.state = 'full';
    const ev = cmd(s, { type: 'water', x: pot.x, z: pot.z! });
    expect(pot.state).toBe('out');
    expect(torch.state).toBe('lit');
    expect(fires(ev)).toEqual([expect.objectContaining({ lit: false, why: 'doused' })]);
    run(s, 5);
    expect(pot.state).toBe('out');
    cmd(s, { type: 'move', id: torch.id, x: 60, z: 130, onto: FLOOR });
    run(s, 1);
    cmd(s, { type: 'move', id: torch.id, x: pot.x + 11, z: pot.z!, onto: FLOOR });
    run(s, 1);
    expect(pot.state).toBe('lit');
  });

  it('the turning fan\'s wind blows it out (why: blown out), and it can\'t be lit under it', () => {
    const s = quick(600);
    const pot = thing(s, 'cauldron');
    const fan = thing(s, 'fan');
    fan.x = pot.x;
    fan.homeX = pot.x;
    fan.z = pot.z;
    setState(fan, 'on');
    const ev = run(s, 1);
    expect(pot.state).toBe('out');
    expect(fires(ev)).toEqual([expect.objectContaining({ lit: false, why: 'blown out' })]);
    // (Off, it can be lit again by a lit torch brought near.)
    setState(fan, 'off');
    const torch = thing(s, 'torch');
    setState(torch, 'lit');
    cmd(s, { type: 'move', id: torch.id, x: pot.x + 11, z: pot.z!, onto: FLOOR });
    run(s, 1);
    expect(pot.state).toBe('lit');
  });

  it('lifted off the fire ring, it goes out (why: lifted off); off the ring a lit torch can\'t light it; back on, it can (Rob 11/29: "Yes, put it out")', () => {
    const s = quick(600);
    const pot = thing(s, 'cauldron');
    const home = { x: pot.x, z: pot.z! };
    // (It goes out the moment it leaves the ring, as you lift it.)
    const ev = [...cmd(s, { type: 'hold', id: pot.id, x: home.x + 30, z: home.z + 10 }), ...cmd(s, { type: 'move', id: pot.id, x: home.x + 30, z: home.z + 10 }), ...run(s, 1)];
    expect(pot.state).toBe('out');
    expect(fires(ev)).toEqual([expect.objectContaining({ lit: false, why: 'lifted off' })]);
    const torch = thing(s, 'torch');
    setState(torch, 'lit');
    cmd(s, { type: 'move', id: torch.id, x: pot.x + 11, z: pot.z!, onto: FLOOR });
    run(s, 1);
    expect(pot.state).toBe('out');
    // (Back on the ring, the lit torch brought near it there lights it.)
    cmd(s, { type: 'hold', id: pot.id, x: home.x, z: home.z });
    cmd(s, { type: 'move', id: pot.id, x: home.x, z: home.z });
    run(s, 1);
    cmd(s, { type: 'move', id: torch.id, x: home.x + 11, z: home.z, onto: FLOOR });
    run(s, 1);
    expect([pot.x, pot.z]).toEqual([home.x, home.z]);
    expect(pot.state).toBe('lit');
  });

  it('an old Hearth: the torch at either old post moves to the stone, one carried elsewhere stays; a lit cauldron gets a full fire', () => {
    for (const post of OLD_TORCH_POSTS) {
      const s = hearth();
      const torch = thing(s, 'torch');
      torch.x = post.x;
      torch.z = post.z;
      torch.homeX = post.x;
      torch.homeZ = post.z;
      s.wallSpots![0] = post.x;
      const pot = thing(s, 'cauldron');
      delete pot.burnsOutAt;
      s.tick = 5000;
      const back = deserialize(serialize(s));
      const t = thing(back, 'torch');
      expect({ x: t.x, z: t.z, on: t.on }).toEqual({ ...torchSpot(), on: WALL_SPOT });
      expect(back.wallSpots![0]).toBe(torchSpot().x);
      expect(fireLeft(back, thing(back, 'cauldron'))).toBe(1);
      expect(thing(back, 'cauldron').burnsOutAt).toBe(5000 + 600 * T);
    }
    const s = hearth();
    const torch = thing(s, 'torch');
    cmd(s, { type: 'move', id: torch.id, x: 60, z: 130, onto: FLOOR });
    const back = deserialize(serialize(s));
    expect({ x: thing(back, 'torch').x, z: thing(back, 'torch').z }).toEqual({ x: torch.x, z: torch.z });
  });
});

describe('GF: the can waters what it lands on (the coordinator, 11/29)', () => {
  it('poured on the houseplant, it waters it as the urn does (`plantWaterSec`), and the event names it', () => {
    const s = hearth();
    away(s);
    const can = thing(s, 'can');
    can.state = 'full';
    const plant = thing(s, 'plant');
    expect(s.plant.wateredUntil).toBeLessThan(s.tick);
    const ev = cmd(s, { type: 'water', x: plant.x, z: plant.z! });
    const p = ev.find((e) => e.type === 'poured') as { wet: boolean; watered: number[]; puddle: boolean };
    expect(p).toMatchObject({ wet: true, puddle: false });
    expect(p.watered).toContain(plant.id);
    expect(s.plant.wateredUntil - s.tick).toBe(s.critters[0].genome.world.plantWaterSec * T - 1);
    // (Poured on the bare ground, nothing took water.)
    const ev2 = cmd(s, { type: 'water', x: 120, z: 150 });
    expect(ev2.find((e) => e.type === 'poured')).toMatchObject({ wet: false, watered: [], puddle: true });
  });

  it('a pour on a flower pot reaches a growing plant there; a potted dayflower takes none (it keeps without water)', () => {
    const s = hearth();
    away(s);
    for (const o of s.objects) if (o.life && (o.life.of === 'tomato' || o.life.of === 'dayflower')) retire(s, o);
    const pot = thing(s, 'pot');
    const can = thing(s, 'can');
    can.state = 'full';
    // (Nothing takes root in a pot yet, `canRoot`: a planted thing stood at the pot's spot stands in for one.)
    const grown = bringOut(s, fromPool(s, TOMATO.thing)!, pot.x, pot.z!, { of: TOMATO.id, phase: 'sprout', sec: 0, wet: 0, grown: 0 }, 'sprout');
    const ev = cmd(s, { type: 'water', x: pot.x, z: pot.z! });
    expect((ev.find((e) => e.type === 'poured') as { watered: number[] }).watered).toContain(grown.id);
    expect(grown.life!.wet).toBeCloseTo(1, 3);
    retire(s, grown);
    setState(pot, 'flower');
    const ev2 = cmd(s, { type: 'water', x: pot.x, z: pot.z! });
    expect((ev2.find((e) => e.type === 'poured') as { watered: number[] }).watered).not.toContain(pot.id);
  });
});
