// HT, slice 2 (Rob, 11/29; research/ht-gp-gw-night.md, "Rules that cover many things" and "The Garden's plants"): the
// sweet melon, the apple tree's apples, the rose bush and its rose, aroma, looking at plants and watching animals.

import { describe, expect, it } from 'vitest';
import { createSim, step } from './sim.ts';
import { noDeath, ticks } from './testkit.ts';
import type { Critter, SimState, WorldObject } from './types.ts';
import { DRIVES, VERBS } from './types.ts';
import { CLASS_DEFS, FLOOR, GRABBABLE, KIND_DEFS, sensesOf } from './world.ts';
import { HOOK_REACH } from './hearth.ts';
import { affordanceFor } from './things/affordance.ts';
import { applyEffect } from './effects.ts';
import { reachableFromFloor } from './action.ts';
import { tickAroma } from './aroma.ts';
import { givesOffAll } from './reach.ts';
import { SOUP_SMELL_REACH } from './reach.ts';
import { putInIcebox, takeFromIcebox, iceboxOf } from './things/icebox.ts';
import { crackMelon, tickPlants } from './living/plants.ts';
import { bringOut, fromPool, lifeOk, plantsOf } from './living/state.ts';
import { gardenCommand, potFlower } from './living/actions.ts';
import { livingThings } from './living/index.ts';
import { eatenByCritter } from './living/animals.ts';
import { APPLE, APPLE_FILL, APPLE_SLOTS, CRITTER_EFFECTS as E, MELON, ROSE, ROSE_BUSH, eatsThing, SHUFFLEBUG, wholeMelon } from './living/kinds.ts';
import { watchAnimal } from './living/classes.ts';
import { GOLDFISH } from './living/kinds.ts';
import { PRICKLY, isPrickly } from './prickly.ts';
import { COMMANDS } from './your-actions.ts';
import { ON_DASHBOARD_LATER } from './on-dashboard.ts';
import { apart } from './place.ts';
import { deserialize, serialize } from './save.ts';

const UPSET = DRIVES.indexOf('distress');
const PAIN = DRIVES.indexOf('pain');
const HUNGER = DRIVES.indexOf('hunger');
const hearth = (seed = 1): SimState => createSim(seed, noDeath(), 'hearth');
const things = (s: SimState, kind: string): WorldObject[] => s.objects.filter((o) => o.kind === kind && o.present);
const aim = (me: Critter, o: WorldObject, verb: string): void => {
  me.pet.attention = o.cls;
  me.pet.target = o.id;
  me.pet.action = VERBS.indexOf(verb as (typeof VERBS)[number]);
};
const run = (s: SimState, sec: number): void => {
  for (let i = 0; i < ticks(sec); i++) tickPlants(s);
};
const melonAt = (s: SimState, phase = 'ripe'): WorldObject => bringOut(s, fromPool(s, 'melon')!, 200, 300, { of: 'melon', phase, sec: 0 }, phase);
const look = (s: SimState, me: Critter, o: WorldObject) => affordanceFor(s, me, 'look', o);

describe('HT slice 2: the Garden starts with melon vines, the apple tree and two rose bushes', () => {
  it('at the mock-up spots', () => {
    const s = hearth();
    expect(plantsOf(s, MELON).length).toBe(3);
    expect(plantsOf(s, APPLE).length).toBe(1);
    expect(plantsOf(s, ROSE_BUSH).map((o) => o.state).sort()).toEqual(['bloom', 'buds']);
    for (const k of ['melonvine', 'melon', 'appletree', 'apple', 'rosebush', 'rose'] as const) {
      expect(ON_DASHBOARD_LATER[k], k).toBeDefined();
      expect(KIND_DEFS[k].away, k).toBe(true);
    }
    expect(GRABBABLE).toEqual(expect.arrayContaining(['melon', 'apple', 'rose']));
  });
});

describe('HT slice 2: the sweet melon', () => {
  it('a fruit; grows small then whole on its vine; whole it is no food', () => {
    const s = hearth();
    expect(eatsThing(SHUFFLEBUG, 'melon')).toBe(true);
    run(s, 1);
    const m = things(s, 'melon');
    expect(m.length).toBe(2);
    expect(m.every((o) => o.state === 'unripe' && o.life?.stem !== undefined)).toBe(true);
    run(s, 299.5);
    expect(m.every((o) => o.state === 'ripe' && wholeMelon(o))).toBe(true);
    // (Whole, bitten: hard rind, a yuck; nothing eases.)
    const me = s.critters[0];
    const bite = affordanceFor(s, me, 'eat', m[0]);
    expect(bite?.yuck).toBe(true);
    expect(bite?.drives?.hunger).toBeUndefined();
  });

  it('whole it never spoils; picked by you it stays whole; let go by a critter it cracks into three eats', () => {
    const s = hearth();
    run(s, 302);
    const m = things(s, 'melon')[0];
    gardenCommand(s, { type: 'pick', id: m.id });
    expect(m.life?.stem).toBeUndefined();
    run(s, 1500);
    expect(m.state).toBe('ripe');
    const me = s.critters[0];
    me.pet.holding = m.id;
    run(s, 0.2);
    me.pet.holding = -1;
    run(s, 0.2);
    expect(m.state).toBe('cracked');
    expect(m.life?.left).toBe(MELON.fruit!.cracked!.eats);
    expect(livingThings(s).find((v) => v.id === m.id)?.left).toBe(3);
  });

  it('put down by your hand it cracks; falling off something it cracks; put in the ice box it does not', () => {
    const s = hearth();
    const a = melonAt(s);
    step(s, [{ type: 'move', id: a.id, x: 210, z: 300 }]);
    expect(a.state).toBe('cracked');
    const b = melonAt(s);
    run(s, 0.2);
    b.on = 5;
    run(s, 0.2);
    b.on = FLOOR;
    run(s, 0.2);
    expect(b.state).toBe('cracked');
    const c = melonAt(s);
    s.youHold = c.id;
    run(s, 0.2);
    expect(putInIcebox(s, c.id, [])).toBe(true);
    s.youHold = -1;
    run(s, 0.5);
    expect(takeFromIcebox(s, c.id, [])).toBe(true);
    run(s, 0.5);
    expect(c.state).toBe('ripe');
  });

  it('each eat is a ripe tomato; the third finishes it; a cracked one spoils like fruit', () => {
    const s = hearth();
    const m = melonAt(s);
    crackMelon(s, m, 'dropped');
    const me = s.critters[0];
    const eat = affordanceFor(s, me, 'eat', m);
    expect(eat?.drives?.hunger).toBe(E.ripeTomato.hunger);
    eatenByCritter(s, me, m);
    eatenByCritter(s, me, m);
    expect(m.present && m.life?.left).toBe(1);
    eatenByCritter(s, me, m);
    expect(m.present).toBe(false);
    const n = melonAt(s);
    crackMelon(s, n, 'dropped');
    run(s, 1201);
    expect(n.state).toBe('overripe');
    expect(CLASS_DEFS['overripe melon'].affordances.eat).toMatchObject({ sickens: 'fever' });
    run(s, 601);
    expect(n.state).toBe('rotten');
  });

  it('once its melon is off, the vine grows another after a while', () => {
    const s = hearth();
    run(s, 1);
    const vine = plantsOf(s, MELON).find((p) => p.state === 'fruiting')!;
    const m = things(s, 'melon').find((o) => o.life?.stem === vine.id)!;
    gardenCommand(s, { type: 'pick', id: m.id });
    run(s, 1);
    expect(vine.state).toBe('vine');
    run(s, 301);
    expect(vine.state).toBe('fruiting');
    run(s, 1);
    expect(things(s, 'melon').some((o) => o.life?.stem === vine.id)).toBe(true);
  });

  it('a whole melon is no food to a bug or the fish; a saved melon loads', () => {
    const s = hearth();
    const m = melonAt(s);
    expect(wholeMelon(m)).toBe(true);
    crackMelon(s, m, 'dropped');
    expect(wholeMelon(m)).toBe(false);
    const ids = new Set(s.objects.map((o) => o.id));
    expect(lifeOk(m, ids)).toBe(true);
    const back = deserialize(serialize(s));
    expect(back.objects.find((o) => o.id === m.id)?.life?.left).toBe(3);
  });
});

describe('HT slice 2: the apple tree', () => {
  it('up to eight apples, one more every two minutes; low ones in reach, high ones not', () => {
    const s = hearth();
    run(s, 120 * 8 + 5);
    // (The high ones ripened first have fallen by now.)
    expect(things(s, 'apple').length).toBeGreaterThanOrEqual(7);
    const on = things(s, 'apple').filter((a) => a.life?.stem !== undefined);
    expect(on.length).toBeLessThanOrEqual(APPLE_SLOTS.length);
    expect(new Set(on.map((a) => a.life?.slot)).size).toBe(on.length);
    const low = on.find((a) => APPLE_SLOTS[a.life!.slot!].up <= HOOK_REACH);
    const high = on.find((a) => APPLE_SLOTS[a.life!.slot!].up > HOOK_REACH);
    expect(low && reachableFromFloor(s, low, 'grab')).toBe(true);
    expect(high && reachableFromFloor(s, high, 'grab')).toBe(false);
    expect(livingThings(s).find((v) => v.id === high!.id)?.up).toBeGreaterThan(HOOK_REACH);
  });

  it('a high one falls as it ripens; a low one stays ripe on the tree and falls as it goes overripe', () => {
    const s = hearth();
    run(s, 120 * 4 + 5);
    const first = things(s, 'apple').filter((a) => a.life?.stem !== undefined);
    const low = first.find((a) => APPLE_SLOTS[a.life!.slot!].up <= HOOK_REACH)!;
    const high = first.find((a) => APPLE_SLOTS[a.life!.slot!].up > HOOK_REACH)!;
    run(s, 241);
    expect(high.state).toBe('ripe');
    expect(high.life?.stem).toBeUndefined();
    expect(low.state).toBe('ripe');
    expect(low.life?.stem).toBeDefined();
    run(s, 1201);
    expect(low.state).toBe('overripe');
    expect(low.life?.stem).toBeUndefined();
  });

  it('a ripe apple eases hunger as the room apple does; a bug eats fallen ones', () => {
    const s = hearth();
    const a = bringOut(s, fromPool(s, 'apple')!, 200, 300, { of: 'apple', phase: 'ripe', sec: 0 }, 'ripe');
    const eat = affordanceFor(s, s.critters[0], 'eat', a);
    expect(eat?.drives?.hunger).toBe(-APPLE_FILL);
    expect(APPLE_FILL).toBe(0.45);
    expect(eatsThing(SHUFFLEBUG, 'apple')).toBe(true);
  });
});

describe('HT slice 2: the rose bush and the rose', () => {
  it('prickly: touching the bush hurts like a fall and starts a Caution', () => {
    const s = hearth();
    const me = s.critters[0];
    const bush = things(s, 'rosebush')[0];
    expect(isPrickly('rosebush')).toBe(true);
    for (const v of ['push', 'hit', 'eat'] as const) expect(affordanceFor(s, me, v, bush)?.drives?.pain, v).toBe(PRICKLY.rosebush!.hurt(me.genome));
    expect(PRICKLY.rosebush!.hurt(me.genome)).toBe(me.genome.world.fallHurt);
    me.pet.x = bush.x;
    me.pet.z = bush.z;
    aim(me, bush, 'push');
    const before = me.chem.drives[PAIN];
    applyEffect(s, me, 'push', bush, affordanceFor(s, me, 'push', bush)!, []);
    expect(me.chem.drives[PAIN]).toBeGreaterThan(before);
    step(s, []);
    expect(me.pet.caution.left).toBeGreaterThan(0);
  });

  it('picked, it wilts after a few minutes unless potted; potted it keeps; the bush blooms again', () => {
    const s = hearth();
    run(s, 1);
    const bush = plantsOf(s, ROSE_BUSH).find((b) => b.state === 'bloom')!;
    const rose = things(s, 'rose').find((r) => r.life?.stem === bush.id)!;
    gardenCommand(s, { type: 'pick', id: rose.id });
    run(s, ROSE.wiltSec + 1);
    expect(rose.state).toBe('wilted');
    expect(bush.state).toBe('buds');
    run(s, 300);
    expect(bush.state).toBe('bloom');
    run(s, 1);
    const fresh = things(s, 'rose').find((r) => r.life?.stem === bush.id)!;
    gardenCommand(s, { type: 'pick', id: fresh.id });
    const pot = s.objects.find((o) => o.kind === 'pot' && o.state === 'empty')!;
    expect(potFlower(s, fresh, pot, 'you')).toBe(true);
    expect(pot.state).toBe('rose');
    expect(CLASS_DEFS['potted rose']).toBeDefined();
    expect(potFlower(s, rose, s.objects.find((o) => o.kind === 'pot' && o.state === 'empty')!, 'you')).toBe(false);
  });
});

describe('HT slice 2: aroma', () => {
  it('the rose eases upset about 0.002 a second within its reach; the soup and overripe fruit only catch the eye', () => {
    const s = hearth();
    run(s, 1);
    const me = s.critters[0];
    const bush = plantsOf(s, ROSE_BUSH).find((b) => b.state === 'bloom')!;
    const a = sensesOf(bush.cls).aroma!(me.genome);
    expect(a.perSec?.distress).toBe(-0.002);
    expect(givesOffAll(s, bush).find((g) => g.sense === 'smell')?.range).toBe(E.roseScentReach);
    me.pet.x = bush.x + 5;
    me.pet.z = bush.z;
    me.chem.drives[UPSET] = 0.5;
    for (let i = 0; i < ticks(10); i++) tickAroma(s, me);
    expect(me.chem.drives[UPSET]).toBeCloseTo(0.5 - 0.02, 3);
    me.pet.x = bush.x + E.roseScentReach + 30;
    me.chem.drives[UPSET] = 0.5;
    for (let i = 0; i < ticks(10); i++) tickAroma(s, me);
    expect(me.chem.drives[UPSET]).toBe(0.5);
    expect(sensesOf(s.objects.find((o) => o.kind === 'soup')!.cls).aroma?.(me.genome)).toEqual({ pull: me.genome.world.soupSmellDrawsEye });
    expect(SOUP_SMELL_REACH).toBe(25);
  });
});

describe('HT slice 2: looking at plants and watching animals (Rob, 11/29)', () => {
  it('no plant eases boredom; flowering ones ease upset, the dayflower more by day; potted ones a bit of loneliness', () => {
    for (const cls of ['dayflower in flower', 'dayflower bloom', 'rose bush in bloom', 'rose', 'potted dayflower', 'potted rose', 'plant in flower'] as const) {
      const s = hearth();
      const me = s.critters[0];
      const src = CLASS_DEFS[cls].affordances.look!;
      const aff = typeof src === 'function' ? src(me.genome) : src;
      expect(aff.drives?.boredom ?? 0, cls).toBe(0);
      expect(aff.drivesPerSec?.boredom ?? 0, cls).toBe(0);
      const upset = (aff.drives?.distress ?? 0) + (aff.drivesPerSec?.distress ?? 0);
      expect(upset, cls).toBeLessThan(0);
      const lonely = (aff.drives?.loneliness ?? 0) + (aff.drivesPerSec?.loneliness ?? 0);
      if (cls.startsWith('potted') || cls.startsWith('plant')) expect(lonely, cls).toBe(-me.genome.world.plantLookCompanyPerSec);
      else expect(lonely, cls).toBe(0);
    }
    const s = hearth();
    run(s, 1);
    const df = s.objects.find((o) => o.kind === 'dayflower' && o.state === 'flower')!;
    // (By day, always for now: the dayflower's −0.1 of before; a rose's −0.07.)
    expect(look(s, s.critters[0], df)?.drives?.distress).toBeCloseTo(-0.1, 9);
    const bush = plantsOf(s, ROSE_BUSH).find((b) => b.state === 'bloom')!;
    expect(look(s, s.critters[0], bush)?.drives?.distress).toBeCloseTo(E.flowerLook.distress, 9);
  });

  it('every animal eases loneliness watched; one moving about eases boredom; the goldfish as before', () => {
    expect(watchAnimal(GOLDFISH, true)).toEqual({ loneliness: -0.2, boredom: -0.04, distress: -0.04, hunger: 0.01 });
    expect(watchAnimal(SHUFFLEBUG, true)).toEqual({ loneliness: -0.05, boredom: -0.04 });
    expect(watchAnimal(SHUFFLEBUG, false)).toEqual({ loneliness: -0.05 });
    const bug = CLASS_DEFS['shuffle bug'].affordances.look!;
    const g = hearth().critters[0].genome;
    const rock = typeof bug === 'function' ? bug(g, 'rock') : bug;
    expect(rock.drives).toEqual({ loneliness: -0.05 });
  });
});

describe('HT slice 2: the lists', () => {
  it('the critter picks and pots the new things as you do', () => {
    expect('critter' in COMMANDS.pick).toBe(true);
    expect('critter' in COMMANDS.pot).toBe(true);
    void HUNGER;
    void apart;
    void iceboxOf;
  });
});

describe('HT slice 1 fixes (folded into slice 2)', () => {
  it('the bench seat is at its very end, and a sitting critter (4 each side) clears the left pot (3 round)', async () => {
    const { BENCH, BENCH_SEAT, POTS } = await import('./garden.ts');
    const { BODY_HALF, MOVE_BUTTON } = await import('./world.ts');
    expect(BENCH_SEAT.x - BENCH.x0).toBeLessThanOrEqual(1);
    for (const p of POTS) expect(Math.abs(p.x - BENCH_SEAT.x)).toBeGreaterThanOrEqual(BODY_HALF + MOVE_BUTTON.pot!);
    for (const p of POTS) expect(p.x).toBeLessThan(BENCH.x1);
  });

  it('a very tired critter sitting on the stool, the bench or the leaf never falls asleep up there: it gets down first', async () => {
    const { FOOTPRINTS } = await import('./world.ts');
    const { seatSpot } = await import('./movement.ts');
    const { beginAction } = await import('./action.ts');
    const TIRED = DRIVES.indexOf('tiredness');
    for (const kind of ['stool', 'bench'] as const) {
      const s = hearth(5);
      const me = s.critters[0];
      const seat = s.objects.find((o) => o.kind === kind)!;
      const spot = seatSpot(seat);
      me.pet.x = spot.x;
      me.pet.z = spot.z;
      me.pet.perch = FLOOR;
      me.pet.up = FOOTPRINTS[kind]!.top!;
      me.chem.drives[TIRED] = 0.98;
      aim(me, seat, 'sleep');
      me.pet.target = -1;
      me.pet.phase = 'act';
      me.brain.redecideAt = s.tick + ticks(60);
      beginAction(s, me, []);
      for (let i = 0; i < ticks(3) && !me.pet.asleep; i++) {
        me.brain.redecideAt = s.tick + ticks(60);
        step(s, []);
      }
      expect(me.pet.asleep, kind).toBe(true);
      expect(me.pet.up, kind).toBe(0);
    }
    // (The leaf: up off the floor, so a sleep there ends before it starts.)
    const s = hearth(5);
    const me = s.critters[0];
    const p = s.objects.find((o) => o.kind === 'platform')!;
    me.pet.perch = p.id;
    me.pet.x = p.x;
    me.pet.z = p.z;
    me.chem.drives[TIRED] = 0.98;
    aim(me, p, 'sleep');
    me.pet.target = -1;
    beginAction(s, me, []);
    for (let i = 0; i < ticks(3); i++) {
      step(s, []);
      expect(me.pet.asleep && me.pet.perch === p.id).toBe(false);
    }
  });
});
