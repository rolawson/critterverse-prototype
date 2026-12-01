// GF (11/29, research/gf-garden-finish.md step A): the shuffle bug plays rock; food kinds; the fishbowl moves and the
// goldfish stays in it; the gate, open, shut and locked; the watering can poured on plants, a critter, a fire or the
// ground; the fountain by the gate, three times as wide, that critters drink from; the reach data; old saves.

import { describe, expect, it } from 'vitest';
import { createSim, step } from './sim.ts';
import { noDeath } from './testkit.ts';
import type { SimEvent, SimState, WorldObject } from './types.ts';
import { CLASSES, VERBS } from './types.ts';
import { CLASS_DEFS, FOUNTAIN_DRINK, FOUNTAIN_FILL_TIMES, GRABBABLE, ROOMS, affordanceFor as baseAffordance } from './world.ts';
import { affordanceFor } from './things/affordance.ts';
import { applyEffect } from './effects.ts';
import { beginAction } from './action.ts';
import { walkToward } from './movement.ts';
import { deserialize, deserializeWithNotes, serialize } from './save.ts';
import { foodHeat, fountainWaterTemp } from './heat.ts';
import { bowlSpot, fountainRim, solidsOf } from './room.ts';
import { inAnySolid } from './solids.ts';
import { apart } from './place.ts';
import { FENCE, FISHBOWL, FOUNTAIN_SPOT, OPEN_PATH, PLANT_SPOT, URN_SPOT } from './hearth.ts';
import { underOpenSky } from './zones.ts';
import { givesOffAll, goesWith, togethers } from './reach.ts';
import { DAYFLOWER, FOOD_OF, GARDEN_THINGS, GOLDFISH, SHUFFLEBUG, SHUFFLEBUG_ROCK as ROCK, eatsThing } from './living/kinds.ts';
import { tickAnimals } from './living/animals.ts';
import { animalsOf, retire } from './living/state.ts';
import { gardenView, livingThings } from './living/index.ts';
import { tickGardenThings } from './living/things.ts';
import { visibility as sightOf } from './sight.ts';
import { DISTRESS } from './base.ts';

const T = 10;
const hearth = (seed = 1): SimState => createSim(seed, noDeath(), 'hearth');
const thing = (s: SimState, kind: string): WorldObject => s.objects.find((o) => o.kind === kind && o.present)!;
const bugs = (s: SimState): WorldObject[] => animalsOf(s, SHUFFLEBUG);
/** Run only the animals, `sec` seconds. */
const live = (s: SimState, sec: number): void => {
  for (let i = 0; i < sec * T; i++) {
    tickAnimals(s);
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
/** A bug at a spot, nothing in its mind but a long wander there. */
function bugAt(s: SimState, x: number, z: number): WorldObject {
  const b = bugs(s)[0];
  b.x = x;
  b.z = z;
  b.life!.force = 1;
  return b;
}
const cmd = (s: SimState, c: Parameters<typeof step>[1] extends readonly (infer C)[] | undefined ? C : never): SimEvent[] => step(s, [c]);

describe('GF 1: the shuffle bug plays rock', () => {
  it('far off, a critter coming at it still makes it flee; within reach, it curls up', () => {
    const s = hearth();
    const me = s.critters[0];
    const b = bugAt(s, 60, 250);
    for (const c of s.critters.slice(1)) c.pet.x = 20;
    me.pet.x = 60 - 25;
    me.pet.z = 250;
    me.pet.phase = 'approach';
    me.pet.target = b.id;
    live(s, 0.2);
    expect(b.life!.act).toBe('flee');
    expect(b.life!.rock).toBeUndefined();
    me.pet.x = b.x - (ROCK.within - 2);
    me.pet.z = b.z;
    live(s, 0.1);
    expect(b.life!.rock).toBeDefined();
    expect(b.state).toBe('rock');
    expect(livingThings(s).find((v) => v.id === b.id)?.rock).toEqual(b.life!.rock);
    // (Still: it doesn't move while curled up.)
    const at = { x: b.x, z: b.z };
    live(s, 2);
    expect({ x: b.x, z: b.z }).toEqual(at);
  });

  it('as a rock it catches no eye by moving, and bitten it is hard: upset as a toy, and not eaten', () => {
    const s = hearth();
    const me = s.critters[0];
    const b = bugAt(s, 60, 250);
    me.pet.x = 60;
    me.pet.z = 245;
    const moving = sightOf(s, me, b);
    cmd(s, { type: 'patBug', id: b.id });
    expect(b.state).toBe('rock');
    expect(sightOf(s, me, b)).toBeLessThan(moving - me.genome.brain.movementPull * 0.99);
    const a = affordanceFor(s, me, 'eat', b)!;
    expect(a.drives).toEqual({ distress: me.genome.world.toyBite });
    me.chem.drives[DISTRESS] = 0.2;
    applyEffect(s, me, 'eat', b, a, []);
    expect(b.present).toBe(true);
    expect(b.life).toBeDefined();
    expect(me.chem.drives[DISTRESS]).toBeGreaterThan(0.2);
  });

  it('after 8 s it peeks: nothing close, it runs; something close, it stays, up to 30 s, then runs and cannot curl again at once', () => {
    const s = hearth();
    away(s);
    const b = bugAt(s, 60, 250);
    cmd(s, { type: 'patBug', id: b.id });
    live(s, ROCK.peekSec - 1);
    expect(b.life!.rock).toBeDefined();
    live(s, 1.2);
    expect(b.life!.rock).toBeUndefined();
    expect(b.life!.act).toBe('flee');

    const t = hearth(2);
    away(t);
    const c = bugAt(t, 60, 250);
    const me = t.critters[0];
    me.pet.x = 60 + ROCK.closeWithin - 4;
    me.pet.z = 250;
    cmd(t, { type: 'patBug', id: c.id });
    // (A critter sits close by: the bug stays a rock past its peek, until it gives up.)
    const keep = (sec: number): void => {
      for (let i = 0; i < sec * T; i++) {
        c.x = 60;
        c.z = 250;
        me.pet.x = 60 + ROCK.closeWithin - 4;
        me.pet.z = 250;
        tickAnimals(t);
        t.tick++;
      }
    };
    keep(ROCK.peekSec + 5);
    expect(c.life!.rock).toBeDefined();
    keep(ROCK.mostSec - ROCK.peekSec - 5 + 0.3);
    expect(c.life!.rock).toBeUndefined();
    expect(c.life!.act).toBe('flee');
    expect(c.life!.again).toBeGreaterThan(t.tick);
  });

  it('you can lift a bug: held it stays a rock; put down it waits a moment, then runs', () => {
    const s = hearth();
    away(s);
    const b = bugAt(s, 60, 250);
    cmd(s, { type: 'hold', id: b.id, x: 70, z: 240 });
    expect(s.youHold).toBe(b.id);
    for (let i = 0; i < 20 * T; i++) step(s, [{ type: 'hold', id: b.id, x: 70, z: 240 }]);
    expect(b.state).toBe('rock');
    cmd(s, { type: 'hold', id: -1 });
    for (let i = 0; i < (ROCK.downSec - 0.5) * T; i++) step(s);
    expect(b.life!.rock).toBeDefined();
    for (let i = 0; i < 1 * T; i++) step(s);
    expect(b.life!.rock).toBeUndefined();
  });

  it('a critter can carry one (it curls up), and a swat hurts it and curls it up', () => {
    expect(GRABBABLE).toContain('shufflebug');
    const s = hearth();
    away(s);
    const me = s.critters[0];
    const b = bugAt(s, 60, 250);
    me.pet.holding = b.id;
    live(s, 0.1);
    expect(b.state).toBe('rock');
    me.pet.holding = -1;
    const t = hearth();
    away(t);
    const c = bugAt(t, 60, 250);
    const before = c.life!.force!;
    applyEffect(t, t.critters[0], 'hit', c, affordanceFor(t, t.critters[0], 'hit', c)!, []);
    expect(c.life!.force!).toBeCloseTo(before - SHUFFLEBUG.life.hurt, 5);
    expect(c.life!.rock).toBeDefined();
  });
});

describe('GF 2: food kinds', () => {
  it('every food has one of the six kinds; each animal eats kinds, never its own', () => {
    expect(FOOD_OF).toMatchObject({ fruit: 'fruit', tomato: 'fruit', leaf: 'greens', flower: 'greens', bloom: 'greens', seed: 'grains', seedhead: 'grains', bread: 'grains', shufflebug: 'meat', urn: 'drinks', fountain: 'drinks', soup: 'drinks' });
    expect(SHUFFLEBUG.eats).toEqual(['fruit', 'greens', 'grains']);
    expect(GOLDFISH.eats).toEqual(['fruit', 'greens', 'grains', 'meat']);
    expect(eatsThing(SHUFFLEBUG, 'leaf')).toBe(true);
    expect(eatsThing(SHUFFLEBUG, 'bloom')).toBe(true);
    expect(eatsThing(SHUFFLEBUG, 'shufflebug')).toBe(false);
    expect(eatsThing(GOLDFISH, 'shufflebug')).toBe(true);
    expect(eatsThing(GOLDFISH, 'goldfish')).toBe(false);
    expect(eatsThing(GOLDFISH, 'soup')).toBe(false);
    // (Own kind, for any animal, even one whose kinds would take it: meat eaters never eat their own.)
    expect(eatsThing({ ...SHUFFLEBUG, eats: ['meat'] }, 'shufflebug')).toBe(false);
  });

  it('a picked dayflower stays no food for a critter', () => {
    expect(CLASS_DEFS['dayflower bloom'].affordances.eat).toBeUndefined();
  });

  it('a bug picks up a pulled leaf on the ground (greens, new)', () => {
    const s = hearth();
    away(s);
    const leaf = s.objects.find((o) => o.kind === 'leaf')!;
    const b = bugAt(s, 60, 250);
    b.life!.force = 0.6;
    leaf.present = true;
    leaf.x = 70;
    leaf.z = 250;
    let carried = false;
    for (let i = 0; i < 30 * T && !carried; i++) {
      tickAnimals(s);
      s.tick++;
      carried = bugs(s).some((x) => x.life!.carrying === leaf.id);
    }
    expect(carried).toBe(true);
  });
});

describe('GF 3: the goldfish stays put, and the fishbowl moves', () => {
  it('moves with its fish onto clear floor only; its stump is solid where it stands', () => {
    const s = hearth();
    const fish = animalsOf(s, GOLDFISH)[0];
    const was = bowlSpot(s);
    const d = { x: fish.x - was.x, z: fish.z! - was.z };
    expect(inAnySolid(solidsOf(s)!, was.x, was.z)).toBe(true);
    // (Onto the ramp: refused, nothing moves.)
    expect(cmd(s, { type: 'moveBowl', x: 60, z: 120 }).some((e) => e.type === 'bowlMoved')).toBe(false);
    expect(bowlSpot(s)).toEqual(was);
    const ev = cmd(s, { type: 'moveBowl', x: 40, z: 140 });
    expect(ev.find((e) => e.type === 'bowlMoved')).toMatchObject({ x: 40, z: 140 });
    expect(bowlSpot(s)).toEqual({ x: 40, z: 140 });
    expect(gardenView(s)!.bowl).toMatchObject({ x: 40, z: 140 });
    expect(apart(fish, { x: 40 + d.x, z: 140 + d.z })).toBeLessThan(1);
    expect(inAnySolid(solidsOf(s)!, 40, 140)).toBe(true);
    expect(inAnySolid(solidsOf(s)!, was.x, was.z)).toBe(false);
    // (The fish swims in its bowl where it is now.)
    for (let i = 0; i < 20 * T; i++) step(s);
    expect(apart(fish, { x: 40, z: 140 })).toBeLessThanOrEqual(3.01);
    // (Saved, the bowl's spot comes back.)
    expect(bowlSpot(deserialize(serialize(s)))).toEqual({ x: 40, z: 140 });
  });

  it('nothing can take the goldfish out: not your hand, not a move, not putting it down', () => {
    const s = hearth();
    const fish = animalsOf(s, GOLDFISH)[0];
    const at = { x: fish.x, z: fish.z };
    cmd(s, { type: 'hold', id: fish.id, x: 120, z: 120 });
    expect(s.youHold).toBe(-1);
    cmd(s, { type: 'move', id: fish.id, x: 120, z: 120 });
    cmd(s, { type: 'plant', id: fish.id, x: 120, z: 120 });
    expect(apart(fish, { x: 120, z: 120 })).toBeGreaterThan(20);
    expect(apart(fish, { x: at.x, z: at.z! })).toBeLessThan(4);
    expect(GRABBABLE).not.toContain('goldfish');
  });
});

describe('GF 4: the gate', () => {
  it('starts open; your buttons open, shut, lock and unlock it; saved', () => {
    const s = hearth();
    expect(gardenView(s)!.gate).toMatchObject({ state: 'open', x: FENCE.gate.x, z: FENCE.z });
    expect(cmd(s, { type: 'gate', act: 'shut' }).find((e) => e.type === 'gate')).toMatchObject({ state: 'shut', by: 'you' });
    cmd(s, { type: 'gate', act: 'lock' });
    expect(gardenView(s)!.gate!.state).toBe('locked');
    cmd(s, { type: 'gate', act: 'unlock' });
    expect(gardenView(s)!.gate!.state).toBe('shut');
    cmd(s, { type: 'gate', act: 'lock' });
    expect(gardenView(deserialize(serialize(s)))!.gate!.state).toBe('locked');
    cmd(s, { type: 'gate', act: 'open' });
    expect(gardenView(s)!.gate!.state).toBe('open');
    // (You can't carry the gate off.)
    const g = thing(s, 'gate');
    cmd(s, { type: 'move', id: g.id, x: 40, z: 40 });
    expect(g.x).toBe(FENCE.gate.x);
  });

  it('shut, a critter can\'t cross the fence; open, it goes through the gate', () => {
    for (const shut of [true, false]) {
      const s = hearth();
      if (shut) cmd(s, { type: 'gate', act: 'shut' });
      const me = s.critters[0];
      me.pet.x = 40;
      me.pet.z = 150;
      let crossed = false;
      for (let i = 0; i < 4000; i++) {
        if (walkToward(s, me, 40, 230)) break;
        if ((me.pet.z ?? 0) > FENCE.z) crossed = true;
      }
      expect(crossed).toBe(!shut);
    }
  });

  it('shut, a shuffle bug can\'t cross either (no more climbing); open, it goes home through the gate', () => {
    for (const shut of [true, false]) {
      const s = hearth();
      away(s);
      if (shut) cmd(s, { type: 'gate', act: 'shut' });
      for (const b of bugs(s).slice(1)) retire(s, b);
      const b = bugAt(s, 60, 150);
      let crossedAt: number | undefined;
      for (let i = 0; i < 120 * T && crossedAt === undefined; i++) {
        const z0 = b.z!;
        const x0 = b.x;
        tickAnimals(s);
        s.tick++;
        if (b.present && z0 < FENCE.z && b.z! >= FENCE.z) crossedAt = (x0 + b.x) / 2;
      }
      if (shut) expect(crossedAt).toBeUndefined();
      else {
        expect(crossedAt).toBeDefined();
        expect(Math.abs(crossedAt! - FENCE.gate.x)).toBeLessThanOrEqual(FENCE.gate.wide / 2);
      }
    }
  });

  it('a critter at the shut gate pushes it open (a little fun, so it can learn it); a locked one holds', () => {
    for (const lock of [false, true]) {
      const s = hearth();
      cmd(s, { type: 'gate', act: lock ? 'lock' : 'shut' });
      const g = thing(s, 'gate');
      const me = s.critters[0];
      for (const c of s.critters.slice(1)) c.pet.x = 20;
      me.pet.x = FENCE.gate.x + 6;
      me.pet.z = FENCE.z - 12;
      me.pet.attention = CLASSES.indexOf('shut gate');
      me.pet.action = VERBS.indexOf('push');
      const all: SimEvent[] = [];
      beginAction(s, me, all);
      me.brain.redecideAt = -1;
      for (let t = 0; t < 15 * T && !all.some((e) => e.type === 'effect' && e.who === me.id && e.target === 'shut gate'); t++) all.push(...step(s));
      const done = all.find((e) => e.type === 'effect' && e.who === me.id && e.target === 'shut gate');
      expect(done).toBeDefined();
      if (lock) {
        expect(g.state).toBe('locked');
        expect(all.some((e) => e.type === 'gate')).toBe(false);
      } else {
        expect(g.state).toBe('open');
        expect(all.find((e) => e.type === 'gate')).toMatchObject({ state: 'open', by: me.id });
        expect(baseAffordance(me.genome, 'push', g)?.note).toBe('pushed the open gate');
      }
    }
    expect(CLASS_DEFS['shut gate'].affordances.push).toBeTypeOf('function');
  });
});

describe('GF 5: the watering can', () => {
  const full = (s: SimState): WorldObject => {
    const can = thing(s, 'can');
    can.state = 'full';
    return can;
  };

  it('fills by the fountain, shown as a working pair, as the urn is', () => {
    const s = hearth();
    const can = thing(s, 'can');
    const f = thing(s, 'fountain');
    can.state = 'empty';
    can.x = f.x + FOUNTAIN_SPOT.half + 4;
    can.z = f.z;
    expect(togethers(s).find((p) => p.kind === 'can and fountain')).toMatchObject({ a: can.id, b: f.id });
    expect(goesWith(s, can).find((w) => w.id === f.id)).toMatchObject({ does: 'fills' });
    for (let i = 0; i < 11 * T; i++) tickGardenThings(s);
    expect(can.state).toBe('full');
  });

  it('poured on a critter, it cools it as a cold drink does', () => {
    const s = hearth();
    const me = s.critters[0];
    full(s);
    me.pet.x = 60;
    me.pet.z = 130;
    me.pet.temp = 0.5;
    const ev = cmd(s, { type: 'water', x: 61, z: 130 });
    const p = ev.find((e) => e.type === 'poured');
    expect(p).toMatchObject({ cooled: [me.id], puddle: false });
    expect(me.pet.temp).toBeLessThan(0.5);
    expect(foodHeat(me.genome, fountainWaterTemp(me.genome))).toBeLessThan(0);
  });

  it('poured on a lit torch, a lit candle or the cauldron\'s fire, it puts it out', () => {
    const s = hearth();
    const torch = thing(s, 'torch');
    const pot = thing(s, 'cauldron');
    torch.state = 'lit';
    step(s);
    expect(pot.state).toBe('lit');
    full(s);
    // (GF, Rob 11/29: the pour douses the cauldron's own fire; the lit torch on its stone is left alone.)
    const ev = cmd(s, { type: 'water', x: pot.x, z: pot.z! });
    expect(pot.state).toBe('out');
    expect(torch.state).toBe('lit');
    expect(ev.find((e) => e.type === 'fire')).toMatchObject({ kind: 'cauldron', lit: false, why: 'doused' });
    expect(ev.find((e) => e.type === 'poured')).toMatchObject({ puddle: false, doused: [pot.id] });
    step(s);
    expect(pot.state).toBe('out');
    full(s);
    cmd(s, { type: 'water', x: torch.x, z: torch.z! });
    expect(torch.state).toBe('out');
    const candle = s.objects.find((o) => o.kind === 'candle')!;
    candle.state = 'lit';
    full(s);
    const ev2 = cmd(s, { type: 'water', x: candle.x, z: candle.z! });
    expect(candle.state).toBe('out');
    expect((ev2.find((e) => e.type === 'poured') as { doused: number[] }).doused).toContain(candle.id);
  });

  it('poured anywhere else, a full can runs out onto the ground: a puddle (GF: six pours, then empty)', () => {
    const s = hearth();
    const can = full(s);
    away(s);
    const ev = cmd(s, { type: 'water', x: 120, z: 150 });
    expect(ev.find((e) => e.type === 'poured')).toMatchObject({ x: 120, z: 150, puddle: true, wet: false, cooled: [], doused: [] });
    for (let i = 1; i < GARDEN_THINGS.can.pours; i++) cmd(s, { type: 'water', x: 120, z: 150 });
    expect(can.state).toBe('empty');
    // (Empty, nothing more happens.)
    expect(cmd(s, { type: 'water', x: 120, z: 150 }).some((e) => e.type === 'poured')).toBe(false);
  });
});

describe('GF 6: the fountain', () => {
  it('stands out in the Garden\'s west field (GF step C), three times as wide, with open floor round it', () => {
    const s = hearth();
    const f = thing(s, 'fountain');
    expect({ x: f.x, z: f.z }).toEqual({ x: FOUNTAIN_SPOT.x, z: FOUNTAIN_SPOT.z });
    // (GF step C, Rob 11/29: "in the open field outside of the garden on the west side": behind the fence, left of the path.)
    expect(underOpenSky(ROOMS.hearth.place!, f.x, f.z!)).toBe(true);
    expect(f.z!).toBeGreaterThan(FENCE.z);
    expect(f.x).toBeLessThan(FENCE.gate.x - 30);
    expect(ROOMS.hearth.footprints?.fountain).toMatchObject({ along: 12, deep: 12 });
    expect(ROOMS.full.footprints).toBeUndefined();
    expect(fountainRim(s)).toBe(8);
    expect(fountainRim(createSim(1, noDeath(), 'full'))).toBe(0);
    expect(f.z! - FOUNTAIN_SPOT.half - FENCE.z).toBeGreaterThanOrEqual(OPEN_PATH);
    for (const p of ROOMS.hearth.solids!) {
      for (let a = 0; a < 360; a += 10) {
        const r = FOUNTAIN_SPOT.half + OPEN_PATH - 1;
        expect(inAnySolid([p], f.x + r * Math.cos((a * Math.PI) / 180), f.z! + r * Math.sin((a * Math.PI) / 180))).toBe(false);
      }
    }
    // (The urn beside it fills there; the plant under open sky, off it.)
    const urn = thing(s, 'urn');
    expect({ x: urn.x, z: urn.z }).toEqual(URN_SPOT);
    s.urn.drinks = 0;
    urn.state = 'empty';
    for (let i = 0; i < 40 * T && s.urn.drinks < 3; i++) step(s);
    expect(s.urn.drinks).toBe(3);
    const plant = thing(s, 'plant');
    expect({ x: plant.x, z: plant.z }).toEqual(PLANT_SPOT);
    expect(underOpenSky(ROOMS.hearth.place!, plant.x, plant.z!)).toBe(true);
    expect(apart(plant, f)).toBeGreaterThan(FOUNTAIN_SPOT.half + 10);
  });

  it('a critter drinks from it, in every room: the urn\'s water numbers but no refreshing (FW), it never runs dry, and it cools a little', () => {
    for (const room of ['hearth', 'full'] as const) {
      const s = createSim(1, noDeath(), room);
      const me = s.critters[0];
      const f = thing(s, 'fountain');
      const a = affordanceFor(s, me, 'eat', f)!;
      expect(a.note).toBe(FOUNTAIN_DRINK);
      expect(a.drives).toEqual({ hunger: -me.genome.world.waterFill * FOUNTAIN_FILL_TIMES, distress: -me.genome.world.waterCalm, fear: -me.genome.world.waterSoothe });
      // (FW, Rob 11/30: its drink no longer eases tiredness, however cold.)
      expect(a.drives!.tiredness).toBeUndefined();
      me.chem.drives[0] = 0.7;
      me.chem.drives[1] = 0.7;
      me.pet.temp = 0.5;
      for (let i = 0; i < 5; i++) applyEffect(s, me, 'eat', f, affordanceFor(s, me, 'eat', f)!, []);
      expect(me.chem.drives[0]).toBeLessThan(0.7);
      expect(me.chem.drives[1]).toBeGreaterThanOrEqual(0.7);
      expect(me.pet.temp).toBeLessThan(0.5);
      expect(f.present).toBe(true);
    }
  });

  it('its reach (sound, filling) counts from its rim', () => {
    const s = hearth();
    const f = thing(s, 'fountain');
    const sound = givesOffAll(s, f).find((g) => g.sense === 'sound')!;
    expect(sound.range).toBe(s.critters[0].genome.world.fountainSoundRange + 8);
  });
});

describe('GF 7: reach data', () => {
  it('the flowering dayflower and the goldfish give their calm', () => {
    const s = hearth();
    const fl = s.objects.find((o) => o.kind === 'dayflower' && o.state === 'flower')!;
    expect(givesOffAll(s, fl)).toContainEqual({ sense: 'calm', range: 60, full: 0 });
    const fish = animalsOf(s, GOLDFISH)[0];
    expect(givesOffAll(s, fish)).toContainEqual({ sense: 'calm', range: 30, full: 0, at: bowlSpot(s) });
    expect(DAYFLOWER.id).toBe('dayflower');
  });
});

describe('GF: old saves', () => {
  it('a Hearth saved before GF (fountain in the pantry, no gate, no bowl spot) loads, moves them out, and runs on', async () => {
    // (Made with main at 81a61f1, a Hearth with two critters after two minutes.)
    const fs = (await import('node:fs' as string)) as { readFileSync(p: URL): Uint8Array };
    const zlib = (await import('node:zlib' as string)) as { gunzipSync(b: Uint8Array): { toString(enc: string): string } };
    const json = zlib.gunzipSync(fs.readFileSync(new URL('./fixtures/hearth-before-gf.json.gz', import.meta.url))).toString('utf8');
    expect(json).toContain('"fountain"');
    expect(json).not.toContain('"gate"');
    const { state, notes } = deserializeWithNotes(json);
    expect(notes.addedThings).toContain('gate');
    expect(gardenView(state)!.gate!.state).toBe('open');
    // (GF step C: the bowl, still at its first spot, goes to its new one, its fish with it.)
    expect(bowlSpot(state)).toEqual({ x: FISHBOWL.x, z: FISHBOWL.z });
    expect(animalsOf(state, GOLDFISH).every((o) => apart(o, bowlSpot(state)) <= 4)).toBe(true);
    const f = thing(state, 'fountain');
    expect({ x: f.x, z: f.z }).toEqual({ x: FOUNTAIN_SPOT.x, z: FOUNTAIN_SPOT.z });
    const plant = thing(state, 'plant');
    expect({ x: plant.x, z: plant.z }).toEqual(PLANT_SPOT);
    for (let i = 0; i < 30 * T; i++) step(state);
    const again = deserialize(serialize(state));
    expect(again.garden).toEqual(state.garden);
  });
});

