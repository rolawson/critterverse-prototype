// RR (11/27): the roaming room. Depth (`z`) belongs to the room: the new room `roam` has it, and the older rooms never
// write one, so they play as before.

import { describe, expect, it } from 'vitest';
import { defaultGenome } from './genome.ts';
import { walkToward, startClimb, standSpot, tickObjects } from './movement.ts';
import { applyEffect } from './effects.ts';
import { affordanceFor } from './things/affordance.ts';
import { apart, toward } from './place.ts';
import { heightOf, insideFootprint, ladderFoot, ladderReaches, livedSpan, settleUp, standOnUnder } from './room.ts';
import { deserialize, serialize } from './save.ts';
import { inSight, sightShareNow } from './sight.ts';
import { createSim, step } from './sim.ts';
import { goesWith } from './reach.ts';
import { torchNear } from './things/fire.ts';
import { setState, worldGenome } from './room.ts';
import { ticks } from './testkit.ts';
import type { Command, Critter, SimState, WorldObject } from './types.ts';
import { TICK_HZ } from './types.ts';
import { BALL_KICK_SPEED, BY_YOU, CRITTER_FOOTPRINT, FLICK_MAX, FLOOR, FOOTPRINTS, HIGH_SHELF, LOW_SHELF, PIECE_DEFS, ROOMS, WALL_SPOT, underWindow, windowAt } from './world.ts';

const thing = (s: SimState, kind: string): WorldObject => s.objects.find((o) => o.kind === kind)!;
const roam = (seed = 1): SimState => createSim(seed, undefined, 'roam');

describe('RR: how far apart, and which way', () => {
  it('with no depth, apart is exactly how far apart along the room', () => {
    const xs = [-3.5, -1, 0, 0.1, 0.2, 0.1 + 0.2, 1 / 3, 7, 42.42, 100, 179.999];
    for (const a of xs) for (const b of xs) expect(apart({ x: a }, { x: b })).toBe(Math.abs(a - b));
    expect(apart({ x: 0.1 + 0.2 }, { x: 0.3 })).toBe(Math.abs(0.1 + 0.2 - 0.3));
  });

  it('with depth, apart is the straight-line distance', () => {
    expect(apart({ x: 0, z: 0 }, { x: 3, z: 4 })).toBe(Math.hypot(3, 4));
    expect(apart({ x: 10, z: 7 }, { x: 4, z: 15 })).toBe(Math.hypot(6, 8));
    // (One with a depth and one without: the one without is at depth 0.)
    expect(apart({ x: 0 }, { x: 3, z: 4 })).toBe(5);
  });

  it('with no depth, the way toward something is exactly right or left, and on the very spot it is right', () => {
    expect(toward({ x: 5 }, { x: 50 })).toEqual({ x: 1, z: 0 });
    expect(toward({ x: 50 }, { x: 5 })).toEqual({ x: -1, z: 0 });
    expect(toward({ x: 5 }, { x: 5 })).toEqual({ x: 1, z: 0 });
    expect(toward({ x: 5, z: 9 }, { x: 5, z: 9 })).toEqual({ x: 1, z: 0 });
  });
});

describe('RR: a room with no depth writes none', () => {
  for (const room of ['full', 'classic'] as const) {
    it(`the ${room} room never gets a depth, however it is played with`, () => {
      const s = createSim(3, undefined, room);
      step(s, [{ type: 'add' }]);
      const ball = thing(s, 'ball');
      const total = ticks(60);
      for (let i = 0; i < total; i++) {
        const cmds: Command[] = [];
        if (i === 20) cmds.push({ type: 'move', id: ball.id, x: 40 });
        if (i === 60) cmds.push({ type: 'move', id: ball.id, x: 70, z: 33 });
        if (i === 100) cmds.push({ type: 'hold', id: ball.id, x: 50, z: 60 });
        if (i === 130) cmds.push({ type: 'hold', id: -1 });
        if (i === 200) cmds.push({ type: 'piece', piece: 'lowShelf', x: 100, z: 40 });
        if (i === 260) cmds.push({ type: 'hand', x: 80, z: 50 });
        if (i === 300) cmds.push({ type: 'hand', x: 60 });
        step(s, cmds);
      }
      for (const text of [JSON.stringify(s), serialize(s)]) {
        expect(text).not.toContain('"z":');
        expect(text).not.toContain('"homeZ":');
        expect(text).not.toContain('"structureZ":');
      }
      for (const c of s.critters) expect('z' in c.pet).toBe(false);
    });
  }
});

describe('RR: a new roaming room', () => {
  it('has every thing somewhere on the floor, at home, and the structure has depths', () => {
    const s = roam();
    const depth = ROOMS.roam.depth!;
    expect(depth).toBe(120);
    for (const o of s.objects) {
      expect(Number.isFinite(o.z)).toBe(true);
      expect(o.z!).toBeGreaterThanOrEqual(0);
      expect(o.z!).toBeLessThanOrEqual(depth);
      expect(o.homeZ).toBe(o.z);
    }
    expect(s.structureZ).toBeDefined();
    for (const piece of ['stoop', 'lowShelf', 'ladder', 'highShelf'] as const) expect(Number.isFinite(s.structureZ![piece])).toBe(true);
  });

  it('starts the newborn in the middle, and a second critter arrives as deep in as the first', () => {
    const s = roam();
    expect(s.critters[0].pet.x).toBe(88);
    expect(s.critters[0].pet.z).toBe(54);
    step(s, [{ type: 'add' }]);
    expect(s.critters.length).toBe(2);
    expect(s.critters[1].pet.z).toBe(s.critters[0].pet.z);
  });
});

describe('RR: the floor plan Rob agreed', () => {
  const s = roam();
  const me = s.critters[0];
  const g = defaultGenome();
  const bed = thing(s, 'bed');
  const gap = (a: WorldObject, b: WorldObject): number => apart(a, b);

  it('keeps the bed out of the jambox\'s range, but near the candle and the fountain', () => {
    expect(gap(bed, thing(s, 'jambox'))).toBeGreaterThan(g.world.jamNearRange);
    const candle = gap(bed, thing(s, 'candle'));
    expect(candle).toBeLessThanOrEqual(g.world.candleLightRange);
    expect(candle).toBeGreaterThan(10);
    expect(gap(thing(s, 'fountain'), bed)).toBeLessThanOrEqual(g.world.fountainLullRange);
  });

  it('puts the soup by the cauldron, the doll far from the candle and the lamp far from the bed', () => {
    expect(gap(thing(s, 'soup'), thing(s, 'cauldron'))).toBeLessThanOrEqual(g.heat.fillRange);
    expect(gap(thing(s, 'doll'), thing(s, 'candle'))).toBeGreaterThan(100);
    expect(gap(thing(s, 'lamp'), bed)).toBeGreaterThan(g.world.lampLightRange);
  });

  it('keeps the bed away from a window and the plant under one', () => {
    expect(windowAt('roam', bed.x, bed.z, g.body.sleepWindowNear)).toBe(-1);
    const plant = thing(s, 'plant');
    expect(underWindow('roam', plant.x, plant.z!)).toBeGreaterThanOrEqual(0);
  });

  it('hangs the torch and the cauldron on the wall spots, and the ice box and lamp on their shelves', () => {
    const torch = thing(s, 'torch');
    expect(torch.on).toBe(WALL_SPOT);
    expect(torch.x).toBe(s.wallSpots![0]);
    expect(torch.z).toBe(0);
    expect(thing(s, 'cauldron').x).toBe(s.wallSpots![1]);
    const ice = thing(s, 'icebox');
    expect(ice.on).toBe(LOW_SHELF);
    expect(ice.z).toBe(s.structureZ!.lowShelf);
    const lamp = thing(s, 'lamp');
    expect(lamp.on).toBe(HIGH_SHELF);
    expect(lamp.z).toBe(s.structureZ!.highShelf);
  });

  it('has the bread box on the stoop, the cauldron off it, and a ladder that reaches the high shelf', () => {
    expect(heightOf(s, thing(s, 'breadbox'))).toBe(PIECE_DEFS.stoop.height);
    expect(heightOf(s, thing(s, 'cauldron'))).toBe(0);
    expect(ladderReaches(s)).toBe(true);
  });

  it('leaves the floor around where the pair starts clear', () => {
    for (const o of s.objects) {
      if (o.kind === 'hand' || !o.present || o.on !== FLOOR) continue;
      expect(apart(o, me.pet), o.kind).toBeGreaterThan(15);
    }
  });
});

describe('RR: walking straight across the floor', () => {
  it('goes in a straight line, a step at a time, and ends exactly on the target', () => {
    const s = roam();
    const me = s.critters[0];
    const [x0, z0] = [me.pet.x, me.pet.z!];
    const [tx, tz] = [40, 100];
    const stepLen = me.genome.body.walkSpeed / TICK_HZ;
    const dist = Math.hypot(tx - x0, tz - z0);
    let steps = 0;
    let arrived = false;
    while (!arrived && steps < 1000) {
      const [px, pz] = [me.pet.x, me.pet.z!];
      arrived = walkToward(s, me, tx, tz);
      steps++;
      expect(me.pet.x).not.toBe(px);
      expect(me.pet.z).not.toBe(pz);
      // (On the line from the start to the target.)
      const cross = (tx - x0) * (me.pet.z! - z0) - (tz - z0) * (me.pet.x - x0);
      expect(Math.abs(cross)).toBeLessThan(1e-9);
    }
    expect(arrived).toBe(true);
    expect(me.pet.x).toBe(tx);
    expect(me.pet.z).toBe(tz);
    expect(Math.abs(steps - dist / stepLen)).toBeLessThanOrEqual(1.5);
  });

  it('in a room with no depth moves exactly one step along the room and never writes a depth', () => {
    const s = createSim(1, undefined, 'full');
    const me = s.critters[0];
    const stepLen = me.genome.body.walkSpeed / TICK_HZ;
    const target = Math.min(me.pet.x + 100, ROOMS.full.width - 10);
    let done = false;
    for (let i = 0; i < 100 && !done; i++) {
      const before = me.pet.x;
      done = walkToward(s, me, target);
      if (!done) expect(me.pet.x).toBe(before + stepLen);
      expect('z' in me.pet).toBe(false);
    }
    expect(done).toBe(true);
    expect(me.pet.x).toBe(target);
  });
});

describe('RR: where it stands to act', () => {
  it('for a thing far off in both directions, it stands off on the line between the two', () => {
    const s = roam();
    const me = s.critters[0];
    const ball = thing(s, 'ball');
    ball.x = 150;
    ball.z = 100;
    const spot = standSpot(s, me, ball, 'push');
    const off = me.genome.body.reach * me.genome.body.standOff;
    expect(apart(spot, ball)).toBeCloseTo(off, 9);
    // (On the line from the critter to the thing.)
    const [dx, dz] = [ball.x - me.pet.x, ball.z! - me.pet.z!];
    const cross = dx * (spot.z! - me.pet.z!) - dz * (spot.x - me.pet.x);
    expect(Math.abs(cross)).toBeLessThan(1e-6);
    expect(apart(spot, me.pet)).toBeCloseTo(Math.hypot(dx, dz) - off, 6);
  });

  it('for a thing on the low shelf, it stands on the floor inside the walls', () => {
    const s = roam();
    const me = s.critters[0];
    const ice = thing(s, 'icebox');
    expect(ice.z).toBe(s.structureZ!.lowShelf);
    const spot = standSpot(s, me, ice, 'push');
    expect(spot.z).toBeDefined();
    expect(spot.z!).toBeGreaterThanOrEqual(5);
    expect(spot.x).toBeGreaterThanOrEqual(5);
    expect(spot.x).toBeLessThanOrEqual(175);
  });
});

describe('RR: a live run roams', () => {
  const alive = (s: SimState): Critter[] => s.critters.filter((c) => !c.pet.dead);
  it('walks in depth, stays inside the walls and stays plain data', () => {
    let roamed = 0;
    for (const seed of [1, 2, 3]) {
      const s = createSim(seed, undefined, 'roam');
      step(s, [{ type: 'add' }]);
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = 0; i < ticks(120); i++) {
        step(s);
        for (const c of alive(s)) {
          expect(Number.isNaN(c.pet.x)).toBe(false);
          expect(Number.isNaN(c.pet.z)).toBe(false);
          if (c.pet.perch === FLOOR) {
            expect(c.pet.x).toBeGreaterThanOrEqual(5);
            expect(c.pet.x).toBeLessThanOrEqual(175);
            expect(c.pet.z!).toBeGreaterThanOrEqual(5);
            expect(c.pet.z!).toBeLessThanOrEqual(115);
          }
        }
        const first = s.critters[0].pet;
        if (!first.dead && first.z !== undefined) {
          lo = Math.min(lo, first.z);
          hi = Math.max(hi, first.z);
        }
      }
      if (hi - lo > 5) roamed++;
      expect(JSON.parse(JSON.stringify(s))).toEqual(s);
    }
    expect(roamed).toBeGreaterThanOrEqual(2);
  });
});

describe('RR: putting things down', () => {
  it('puts a thing down at a spot, and clamps the depth inside the walls', () => {
    const s = roam();
    const ball = thing(s, 'ball');
    step(s, [{ type: 'move', id: ball.id, x: 60, z: 70 }]);
    expect([ball.x, ball.z, ball.homeX, ball.homeZ]).toEqual([60, 70, 60, 70]);
    step(s, [{ type: 'move', id: ball.id, x: 60, z: 500 }]);
    expect(ball.z).toBe(115);
    step(s, [{ type: 'move', id: ball.id, x: 60, z: -3 }]);
    expect(ball.z).toBe(5);
  });

  it('puts a thing up on the high shelf at the shelf\'s depth', () => {
    const s = roam();
    const ball = thing(s, 'ball');
    step(s, [{ type: 'move', id: ball.id, x: 160, z: 20, onto: HIGH_SHELF }]);
    expect(ball.on).toBe(HIGH_SHELF);
    expect(ball.z).toBe(s.structureZ!.highShelf);
  });

  it('carries a held thing to the spot the hand is at', () => {
    const s = roam();
    const ball = thing(s, 'ball');
    step(s, [{ type: 'hold', id: ball.id, x: 33, z: 44 }]);
    expect([ball.x, ball.z]).toEqual([33, 44]);
    step(s, [{ type: 'hold', id: -1 }]);
    expect([ball.x, ball.z]).toEqual([33, 44]);
  });

  it('moves the low shelf in depth and what is on it follows', () => {
    const s = roam();
    step(s, [{ type: 'piece', piece: 'lowShelf', x: s.structure!.lowShelf, z: 40 }]);
    expect(s.structureZ!.lowShelf).toBe(40);
    expect(thing(s, 'icebox').z).toBe(40);
  });
});

describe('RR: saves', () => {
  const after = (room: 'roam' | 'full'): SimState => {
    const s = createSim(5, undefined, room);
    for (let i = 0; i < ticks(30); i++) step(s);
    return s;
  };

  it('round-trips a roaming game', () => {
    const s = after('roam');
    expect(deserialize(serialize(s))).toEqual(s);
  });

  it('round-trips a game in the full room, which still has no depth', () => {
    const s = after('full');
    const back = deserialize(serialize(s));
    expect(back).toEqual(s);
    expect(serialize(back)).not.toContain('"z":');
  });

  it('refuses a roaming save with a thing outside the room', () => {
    const raw = JSON.parse(serialize(after('roam')));
    raw.objects[0].z = 999;
    expect(() => deserialize(JSON.stringify(raw))).toThrow();
  });

  it('refuses a save of a room with no depth that gives a thing one', () => {
    const raw = JSON.parse(serialize(after('full')));
    raw.objects[0].z = 10;
    expect(() => deserialize(JSON.stringify(raw))).toThrow();
  });
});

describe('RR: sight is a round', () => {
  it('sees as far into the room as along it, and not a diagonal beyond', () => {
    const s = roam();
    const me = s.critters[0];
    expect(me.pet.perch).toBe(FLOOR);
    const range = sightShareNow(s, me) * livedSpan(s);
    const z = me.pet.z!;
    for (const d of [range - 0.01, range * 0.5, range + 0.01, range * 2]) {
      const along = inSight(s, me, { x: me.pet.x + d, z });
      const into = inSight(s, me, { x: me.pet.x, z: z + d });
      expect(into).toBe(along);
      expect(along).toBe(d <= range);
    }
    // (A diagonal at 0.8 of the range each way is 1.13 of it away.)
    expect(inSight(s, me, { x: me.pet.x + 0.8 * range, z: z + 0.8 * range })).toBe(false);
  });
});

describe('RR: the ladder', () => {
  it('carries it up at the ladder\'s place and out onto the shelf at the shelf\'s depth', () => {
    let made = false;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const s = createSim(seed, undefined, 'roam');
      const me = s.critters[0];
      const foot = ladderFoot(s);
      me.pet.x = foot.x;
      me.pet.z = foot.z;
      expect(startClimb(s, me)).toBe(true);
      expect(me.pet.x).toBe(s.structure!.ladder);
      expect(me.pet.z).toBe(s.structureZ!.ladder);
      for (let i = 0; i < ticks(40) && me.pet.perch !== HIGH_SHELF; i++) {
        step(s);
        // (Knocked off by a slip: start again.)
        if (me.pet.perch === FLOOR && !me.pet.dead) {
          me.pet.x = foot.x;
          me.pet.z = foot.z;
          startClimb(s, me);
        }
      }
      if (me.pet.perch === HIGH_SHELF) {
        expect(me.pet.z).toBe(s.structureZ!.highShelf);
        made = true;
        break;
      }
    }
    expect(made).toBe(true);
  });
});

describe('RR: the kitchen can be lit', () => {
  it('a lit torch on the second wall spot lights the cauldron, and the soup is in reach of it', () => {
    const s = roam();
    const torch = thing(s, 'torch');
    step(s, [{ type: 'toggle', id: torch.id }]);
    step(s, [{ type: 'move', id: torch.id, x: s.wallSpots![1], onto: -6 }]);
    expect(torch.state).toBe('lit');
    const pot = thing(s, 'cauldron');
    expect(torchNear(s, pot)).toBe(true);
    expect(apart(thing(s, 'soup'), pot)).toBeLessThanOrEqual(worldGenome(s).heat.fillRange);
  });
});

describe('RR: what a carried thing goes with', () => {
  const g = (s: SimState) => worldGenome(s);
  const lit = (s: SimState): WorldObject => {
    const torch = thing(s, 'torch');
    step(s, [{ type: 'toggle', id: torch.id }]);
    return torch;
  };
  const withId = (s: SimState, o: WorldObject, kind: string) => goesWith(s, o).filter((x) => x.id === thing(s, kind).id);

  it('the urn and the fountain, both ways', () => {
    const s = roam();
    const urn = thing(s, 'urn');
    s.urn.drinks = 0;
    expect(withId(s, urn, 'fountain')).toEqual([{ id: thing(s, 'fountain').id, range: g(s).world.fountainFillRange, does: 'fills' }]);
    expect(withId(s, thing(s, 'fountain'), 'urn')).toEqual([{ id: urn.id, range: g(s).world.fountainFillRange, does: 'fills' }]);
  });

  it('a full urn does not list the fountain', () => {
    const s = roam();
    s.urn.drinks = g(s).world.urnDrinks;
    setState(thing(s, 'urn'), 'full');
    expect(withId(s, thing(s, 'urn'), 'fountain')).toEqual([]);
    expect(withId(s, thing(s, 'fountain'), 'urn')).toEqual([]);
  });

  it('the urn with water and the plant, both ways, within the body reach', () => {
    const s = roam();
    const urn = thing(s, 'urn');
    s.urn.drinks = 2;
    setState(urn, 'full');
    expect(withId(s, urn, 'plant')).toEqual([{ id: thing(s, 'plant').id, range: g(s).body.reach, does: 'waters' }]);
    expect(withId(s, thing(s, 'plant'), 'urn')).toEqual([{ id: urn.id, range: g(s).body.reach, does: 'waters' }]);
    s.urn.drinks = 0;
    setState(urn, 'empty');
    expect(withId(s, urn, 'plant')).toEqual([]);
  });

  it('the empty bowl and the cauldron, both ways; a full bowl does not', () => {
    const s = roam();
    const bowl = thing(s, 'soup');
    setState(bowl, 'empty');
    const want = (id: number) => [{ id, range: g(s).heat.fillRange, does: 'fills' }];
    expect(withId(s, bowl, 'cauldron')).toEqual(want(thing(s, 'cauldron').id));
    expect(withId(s, thing(s, 'cauldron'), 'soup')).toEqual(want(bowl.id));
    setState(bowl, 'full');
    expect(withId(s, bowl, 'cauldron')).toEqual([]);
    expect(withId(s, thing(s, 'cauldron'), 'soup')).toEqual([]);
  });

  it('a lit torch lists the unlit candle and the cauldron; they list it', () => {
    const s = roam();
    const torch = lit(s);
    const r = g(s).heat.lightsWithin;
    const candle = thing(s, 'candle');
    const pot = thing(s, 'cauldron');
    expect(withId(s, torch, 'candle')).toEqual([{ id: candle.id, range: r, does: 'lights' }]);
    expect(withId(s, torch, 'cauldron')).toEqual([{ id: pot.id, range: r, does: 'lights' }]);
    expect(withId(s, candle, 'torch')).toEqual([{ id: torch.id, range: r, does: 'lights' }]);
    expect(withId(s, pot, 'torch')).toEqual([{ id: torch.id, range: r, does: 'lights' }]);
  });

  it('an unlit torch lists nothing, and a candle lists no torch that is out', () => {
    const s = roam();
    expect(goesWith(s, thing(s, 'torch'))).toEqual([]);
    expect(goesWith(s, thing(s, 'candle'))).toEqual([]);
    expect(goesWith(s, thing(s, 'cauldron')).some((x) => x.does === 'lights')).toBe(false);
  });

  it('a leaf, a ripe fruit or the flower lists the urn only when it can brew; the urn lists them', () => {
    const s = roam();
    const urn = thing(s, 'urn');
    const range = g(s).world.teaRange;
    s.urn.drinks = 2;
    setState(urn, 'full');
    urn.temp = g(s).heat.hotSoup;
    const fruit = thing(s, 'fruit');
    setState(fruit, 'ripe');
    for (const part of [thing(s, 'leaf'), fruit, thing(s, 'flower')]) {
      part.present = true;
      expect(withId(s, part, 'urn')).toEqual([{ id: urn.id, range, does: 'brews' }]);
      expect(goesWith(s, urn)).toContainEqual({ id: part.id, range, does: 'brews' });
    }
    urn.temp = g(s).heat.coldSoup ?? 0;
    expect(withId(s, thing(s, 'leaf'), 'urn')).toEqual([]);
  });

  it('a thing with no pairs, the ball, lists nothing', () => {
    const s = roam();
    lit(s);
    expect(goesWith(s, thing(s, 'ball'))).toEqual([]);
  });
});

// --- The rules lane (RR, Rob's play notes, 11/27): solid things, the bed and the trampoline stood on, walking round, the
// ball both ways and the flick. ---------------------------------------------------------------------------------------

const insideRaw = (_s: SimState, o: WorldObject, x: number, z: number): boolean => {
  const f = FOOTPRINTS[o.kind]!;
  return insideFootprint(o, f, x, z);
};
/** Walk it to the goal a step at a time; every step it must be outside each of `avoid`. Ticks it took, or -1. */
const walkPast = (s: SimState, me: Critter, gx: number, gz: number, avoid: WorldObject[], most = 600): number => {
  for (let i = 1; i <= most; i++) {
    const done = walkToward(s, me, gx, gz);
    for (const o of avoid) expect(insideRaw(s, o, me.pet.x, me.pet.z!), `${o.kind} at tick ${i}: ${me.pet.x.toFixed(2)}, ${me.pet.z!.toFixed(2)}`).toBe(false);
    if (done) return i;
  }
  return -1;
};
const put = (me: Critter, x: number, z: number): void => {
  me.pet.x = x;
  me.pet.z = z;
};

describe('RR rules lane: walking round solid things', () => {
  it('walks past the bed, the trampoline and the cauldron without ever stepping into them, and arrives', () => {
    const s = roam();
    const me = s.critters[0];
    const bed = thing(s, 'bed');
    const tramp = thing(s, 'trampoline');
    const cauldron = thing(s, 'cauldron');
    put(me, 8, 26);
    expect(walkPast(s, me, 48, 26, [bed])).toBeGreaterThan(0);
    expect([me.pet.x, me.pet.z]).toEqual([48, 26]);
    put(me, 162, 52);
    expect(walkPast(s, me, 162, 94, [tramp])).toBeGreaterThan(0);
    // (The cauldron stands against the back wall: the only way round is in front of it.)
    put(me, 132, 9);
    expect(walkPast(s, me, 164, 9, [cauldron])).toBeGreaterThan(0);
    expect([me.pet.x, me.pet.z]).toEqual([164, 9]);
  });

  it('walks to rest on the bed, arrives on it and is up at its top', () => {
    const s = roam();
    const me = s.critters[0];
    const bed = thing(s, 'bed');
    put(me, 70, 70);
    const spot = standSpot(s, me, bed, 'rest');
    expect([spot.x, spot.z]).toEqual([bed.x, bed.z]);
    expect(walkPast(s, me, spot.x, spot.z!, [])).toBeGreaterThan(0);
    settleUp(s, me);
    expect(me.pet.up).toBe(FOOTPRINTS.bed!.top);
    // (A thing put down on the bed sits on it; the bed itself stands on the floor.)
    const ball = thing(s, 'ball');
    step(s, [{ type: 'move', id: ball.id, x: bed.x + 2, z: bed.z! + 1 }]);
    expect(heightOf(s, ball)).toBe(FOOTPRINTS.bed!.top);
    expect(heightOf(s, bed)).toBe(0);
    // (Rob, 11/27: "the doll goes right through the bed". The bed's top is a rectangle: a thing at its corner is on it too,
    // and `standOnUnder` says which thing it stands on, so the picture doesn't step it aside.)
    const doll = thing(s, 'doll');
    step(s, [{ type: 'move', id: doll.id, x: bed.x - 7, z: bed.z! + 4 }]);
    expect(heightOf(s, doll)).toBe(FOOTPRINTS.bed!.top);
    expect(standOnUnder(s, doll)?.id).toBe(bed.id);
    expect(standOnUnder(s, bed)).toBeUndefined();
    step(s, [{ type: 'move', id: doll.id, x: bed.x - 9, z: bed.z! }]);
    expect(heightOf(s, doll)).toBe(0);
    expect(standOnUnder(s, doll)).toBeUndefined();
    // (Moved, the bed takes nothing along: the ball is on the floor where it is.)
    step(s, [{ type: 'move', id: bed.id, x: 60, z: 30 }]);
    expect(heightOf(s, ball)).toBe(0);
  });

  it('a critter starting inside a footprint walks out of it', () => {
    const s = roam();
    const me = s.critters[0];
    const tramp = thing(s, 'trampoline');
    put(me, tramp.x + 1, tramp.z!);
    expect(walkPast(s, me, 120, 40, [])).toBeGreaterThan(0);
    expect([me.pet.x, me.pet.z]).toEqual([120, 40]);
  });

  it('two critters crossing paths both arrive, and go round each other', () => {
    const s = roam();
    step(s, [{ type: 'add' }]);
    const [a, b] = s.critters;
    put(a, 60, 60);
    put(b, 120, 60);
    let doneA = false;
    let doneB = false;
    let closest = Infinity;
    for (let i = 0; i < 400 && !(doneA && doneB); i++) {
      if (!doneA) doneA = walkToward(s, a, 120, 60);
      if (!doneB) doneB = walkToward(s, b, 60, 60);
      closest = Math.min(closest, apart(a.pet, b.pet));
    }
    expect([doneA, doneB]).toEqual([true, true]);
    expect(closest).toBeGreaterThan(CRITTER_FOOTPRINT);
  });

  it('reaches a goal behind two solid things side by side', () => {
    const s = roam();
    const me = s.critters[0];
    const fountain = thing(s, 'fountain');
    const cauldron = thing(s, 'cauldron');
    fountain.x = 60;
    fountain.z = 45;
    cauldron.x = 68;
    cauldron.z = 45;
    put(me, 64, 22);
    expect(walkPast(s, me, 64, 70, [fountain, cauldron])).toBeGreaterThan(0);
    put(me, 64, 70);
    expect(walkPast(s, me, 63, 22, [fountain, cauldron])).toBeGreaterThan(0);
  });

  it('is never stuck: from many spots to many spots over the room, it always arrives, and soon', () => {
    const s = roam();
    const me = s.critters[0];
    let seed = 7;
    const rand = (lo: number, hi: number): number => {
      seed = (seed * 16807) % 2147483647;
      return lo + ((seed - 1) / 2147483646) * (hi - lo);
    };
    const stepLen = me.genome.body.walkSpeed / TICK_HZ;
    let worst = 0;
    for (let n = 0; n < 300; n++) {
      put(me, rand(5, 175), rand(5, 115));
      const [gx, gz] = [rand(5, 175), rand(5, 115)];
      const straight = Math.hypot(gx - me.pet.x, gz - me.pet.z!) / stepLen;
      const took = walkPast(s, me, gx, gz, [], 2000);
      expect(took, `walk ${n} to ${gx.toFixed(1)}, ${gz.toFixed(1)}`).toBeGreaterThan(0);
      worst = Math.max(worst, took / (straight + 1));
    }
    expect(worst).toBeLessThan(2.5);
  });

  it('stands off a solid thing at its edge, within reach', () => {
    const s = roam();
    const me = s.critters[0];
    const bed = thing(s, 'bed');
    put(me, 70, 26);
    const spot = standSpot(s, me, bed, 'push');
    expect(insideRaw(s, bed, spot.x, spot.z!)).toBe(false);
    expect(apart(spot, bed)).toBeLessThanOrEqual(me.genome.body.reach);
  });
});

describe('RR rules lane: the ball both ways, and the flick', () => {
  const roll = (s: SimState, most = 400): number => {
    const ball = thing(s, 'ball');
    for (let i = 0; i < most; i++) {
      tickObjects(s, []);
      if (ball.vx === 0 && ball.vz === undefined) return i;
    }
    return -1;
  };

  it('a flicked ball rolls both ways, bounces off a wall and off the bed, stops, and is at home where it stopped', () => {
    const s = roam();
    const ball = thing(s, 'ball');
    const bed = thing(s, 'bed');
    // Both ways, and free of the mat it lives on.
    step(s, [{ type: 'move', id: ball.id, x: 120, z: 70, vx: 40, vz: 30 }]);
    expect(ball.movedBy).toBe(BY_YOU);
    tickObjects(s, []);
    expect(ball.x).toBeGreaterThan(120);
    expect(ball.z!).toBeGreaterThan(70);
    expect(roll(s)).toBeGreaterThan(0);
    expect(ball.x).toBeGreaterThan(ROOMS.roam.mat[1]);
    expect([ball.homeX, ball.homeZ]).toEqual([ball.x, ball.z]);
    // Off the end wall.
    step(s, [{ type: 'move', id: ball.id, x: 150, z: 50, vx: 80 }]);
    let back = false;
    for (let i = 0; i < 100 && !back; i++) {
      tickObjects(s, []);
      back = ball.vx < 0;
    }
    expect(back).toBe(true);
    expect(roll(s)).toBeGreaterThanOrEqual(0);
    // Off the bed.
    step(s, [{ type: 'move', id: ball.id, x: 60, z: bed.z!, vx: -70 }]);
    let off = false;
    for (let i = 0; i < 100; i++) {
      tickObjects(s, []);
      expect(insideRaw(s, bed, ball.x, ball.z!)).toBe(false);
      if (ball.vx > 0) off = true;
      if (ball.vx === 0) break;
    }
    expect(off).toBe(true);
    expect(roll(s)).toBeGreaterThanOrEqual(0);
    expect([ball.homeX, ball.homeZ]).toEqual([ball.x, ball.z]);
  });

  it('caps a flick at FLICK_MAX', () => {
    const s = roam();
    const ball = thing(s, 'ball');
    step(s, [{ type: 'move', id: ball.id, x: 90, z: 60, vx: 3000, vz: 4000 }]);
    // (The sim's own tick after the command has slowed it by one tick's friction already.)
    expect(Math.hypot(ball.vx, ball.vz ?? 0)).toBeLessThanOrEqual(FLICK_MAX);
    expect(Math.hypot(ball.vx, ball.vz ?? 0)).toBeGreaterThan(FLICK_MAX * 0.85);
  });

  it('a move with a speed on a thing that does not roll just puts it down', () => {
    const s = roam();
    const doll = thing(s, 'doll');
    step(s, [{ type: 'move', id: doll.id, x: 70, z: 40, vx: 50, vz: -20 }]);
    expect([doll.x, doll.z, doll.vx, doll.vz]).toEqual([70, 40, 0, undefined]);
  });

  it("a critter's kick sends the ball straight away from it across the floor", () => {
    const s = roam();
    const me = s.critters[0];
    const ball = thing(s, 'ball');
    put(me, 100, 40);
    ball.x = 106;
    ball.z = 48;
    ball.homeX = 106;
    ball.homeZ = 48;
    const aff = affordanceFor(s, me, 'hit', ball)!;
    expect(aff.physical).toBe('kick');
    applyEffect(s, me, 'hit', ball, aff, []);
    expect(ball.vx).toBeCloseTo(BALL_KICK_SPEED * 0.6, 9);
    expect(ball.vz!).toBeCloseTo(BALL_KICK_SPEED * 0.8, 9);
  });
});

describe('RR rules lane: a room with no depth is as it was', () => {
  it('in the full room a move with a speed is a plain move, and walking goes straight through the bed', () => {
    const s = createSim(1, undefined, 'full');
    const me = s.critters[0];
    const ball = thing(s, 'ball');
    const bed = thing(s, 'bed');
    step(s, [{ type: 'move', id: ball.id, x: 40, vx: 60, vz: 30 }]);
    expect(ball.x).toBe(40);
    expect(ball.vx).toBe(0);
    expect('vz' in ball).toBe(false);
    expect('z' in ball).toBe(false);
    me.pet.x = Math.max(6, bed.x - 20);
    expect(me.pet.x).toBeLessThan(bed.x);
    const stepLen = me.genome.body.walkSpeed / TICK_HZ;
    let done = false;
    for (let i = 0; i < 100 && !done; i++) {
      const before = me.pet.x;
      done = walkToward(s, me, bed.x + 20);
      if (!done) expect(me.pet.x).toBe(before + stepLen);
      expect('z' in me.pet).toBe(false);
    }
    expect(done).toBe(true);
    settleUp(s, me);
    expect(me.pet.up).toBe(0);
    me.pet.x = bed.x;
    settleUp(s, me);
    expect(me.pet.up).toBe(0);
  });
});
