// HH (11/28): the Hearth, the fire-ring courtyard (research/hearth-garden.md sections 2, 5, 9 and 12a). The room loads
// with every thing at its spot and level; the bedroom deck is the up-high level, a railed floor with an area; the ramp is
// the walked way up to it; solid pieces of the room are walked round; the place seams (zones, sky, exits) are data; and
// every working pair that works by distance in the roaming room works here.

import { describe, expect, it } from 'vitest';
import { beginAction } from './action.ts';
import { BOREDOM, TIREDNESS } from './base.ts';
import { watchDrives } from './chemistry.ts';
import { COURT, DECKS, LEVELS, TORCH_POST, TREE, WHIMSY, inArc, radiusOf, torchPostSpot, whimsySolids } from './hearth.ts';
import { HEARTH_THINGS } from '../mock3d/layout.ts';
import { walkToward } from './movement.ts';
import { apart } from './place.ts';
import { rampDistance, rampLength, rampSpot } from './ramp.ts';
import { heightOf, ladderFoot, ladderTop, surfaceOf, worldGenome } from './room.ts';
import { deserialize, serialize } from './save.ts';
import { createSim, step } from './sim.ts';
import { quietForSleep, lulledAt } from './sleep.ts';
import { inAnySolid, insideSolid } from './solids.ts';
import { noDeath, ticks } from './testkit.ts';
import { torchNear } from './things/fire.ts';
import { plantGrowRate } from './things/plant.ts';
import type { Critter, SimEvent, SimState, VerbName } from './types.ts';
import { CLASSES, VERBS } from './types.ts';
import { AIR, AIR_HEIGHT, FLOOR, HIGH_SHELF, LADDER, LOW_SHELF, PIECE_DEFS, ROOMS, WALL_SPOT } from './world.ts';
import { underOpenSky, zoneAt } from './zones.ts';

const hearth = (seed = 1): SimState => createSim(seed, noDeath(), 'hearth');
const thing = (s: SimState, kind: string) => s.objects.find((o) => o.kind === kind && o.present)!;
const solids = ROOMS.hearth.solids!;
const ramp = ROOMS.hearth.ramp!;

/** Start it doing this to that, the way a decision would (walking over first if it has to). */
function start(s: SimState, me: Critter, cls: string, verb: VerbName, ev: SimEvent[] = []): void {
  me.pet.attention = CLASSES.indexOf(cls as (typeof CLASSES)[number]);
  me.pet.action = VERBS.indexOf(verb);
  me.pet.target = -1;
  me.brain.redecideAt = -1;
  beginAction(s, me, ev);
}

/** Run until the condition holds, at most this many seconds, keeping it from choosing anything else; `each` every tick. */
function runFor(s: SimState, me: Critter, sec: number, until: () => boolean, each: () => void = () => {}, ev: SimEvent[] = []): boolean {
  for (let t = 0; t < ticks(sec); t++) {
    if (me.brain.redecideAt >= 0 && !until()) me.brain.redecideAt = s.tick + ticks(30);
    for (const e of step(s)) ev.push(e);
    each();
    if (until()) return true;
  }
  return false;
}

/** Put it up on the deck at this spot. */
function onDeck(me: Critter, x: number, z: number): void {
  me.pet.perch = HIGH_SHELF;
  me.pet.ladder = 0;
  me.pet.x = x;
  me.pet.z = z;
  me.pet.up = LEVELS.bed;
}

describe('HH: the Hearth loads', () => {
  it('gives every thing its spot and level', () => {
    const s = hearth();
    expect(s.objects.map((o) => o.kind)).toEqual(ROOMS.hearth.things.map((t) => t.kind));
    for (const [i, t] of ROOMS.hearth.things.entries()) {
      expect(s.objects[i].x).toBe(t.x);
      expect(s.objects[i].z).toBe(t.z);
      expect(s.objects[i].on).toBe(t.on ?? FLOOR);
    }
    // (The deck's things stand 28 high; the torch on its post at 16; the ice box on the low shelf; the fan in the air.)
    expect(heightOf(s, thing(s, 'bed'))).toBe(DECKS.bed.y0);
    expect(heightOf(s, thing(s, 'candle'))).toBe(28);
    expect(heightOf(s, thing(s, 'torch'))).toBe(TORCH_POST.high);
    expect(surfaceOf(s, WALL_SPOT)?.z).toBe(torchPostSpot().z);
    expect(heightOf(s, thing(s, 'icebox'))).toBe(PIECE_DEFS.lowShelf.height);
    expect(heightOf(s, thing(s, 'breadbox'))).toBe(PIECE_DEFS.stoop.height);
    expect(heightOf(s, thing(s, 'fan'))).toBe(AIR_HEIGHT);
    expect(thing(s, 'fan').on).toBe(AIR);
    expect(thing(s, 'icebox').on).toBe(LOW_SHELF);
    expect(heightOf(s, thing(s, 'cauldron'))).toBe(0);
    for (const k of ['bed', 'candle']) expect(inArc(DECKS.bed, thing(s, k).x, thing(s, k).z!)).toBe(true);
    expect(thing(s, 'bed').on).toBe(HIGH_SHELF);
    // (Every thing on the ground starts clear of the solid pieces; the cauldron inside the fire ring is the one meant to.)
    for (const o of s.objects) if (o.on === FLOOR && o.kind !== 'cauldron' && o.present) expect(inAnySolid(solids, o.x, o.z!), o.kind).toBe(false);
    // (The pair starts on the open courtyard floor in front of the fire.)
    const p = s.critters[0].pet;
    expect(radiusOf(p.x, p.z!)).toBeGreaterThan(COURT.fire);
    expect(radiusOf(p.x, p.z!)).toBeLessThanOrEqual(COURT.floor);
    expect(p.z!).toBeGreaterThan(COURT.cz);
  });

  it('keeps the other rooms as they were: no place, no ramp, no solids', () => {
    for (const room of ['classic', 'full', 'roam'] as const) {
      const s = createSim(1, undefined, room);
      expect(s.place).toBeUndefined();
      expect(ROOMS[room].ramp ?? ROOMS[room].solids ?? ROOMS[room].highFloor ?? ROOMS[room].place).toBeUndefined();
    }
  });
});

describe('HH: the ramp and the deck', () => {
  it('walks up the ramp to the bed, across the deck, and sleeps in it', () => {
    const s = hearth(2);
    const me = s.critters[0];
    me.chem.drives[TIREDNESS] = 0.95;
    const ev: SimEvent[] = [];
    let onRamp = false;
    start(s, me, 'bed', 'sleep', ev);
    const bed = thing(s, 'bed');
    const ok = runFor(s, me, 60, () => me.pet.asleep, () => {
      if (me.pet.perch === LADDER) onRamp = true;
      // (Never in the bed from the floor underneath.)
      if (me.pet.asleep) expect(me.pet.perch).toBe(HIGH_SHELF);
    }, ev);
    expect(ok).toBe(true);
    expect(onRamp).toBe(true);
    expect(me.pet.perch).toBe(HIGH_SHELF);
    expect(me.pet.up).toBe(LEVELS.bed);
    expect(apart(me.pet, bed)).toBeLessThanOrEqual(me.genome.heat.bedRange);
    expect(ev.some((e) => e.type === 'climbed' && e.up)).toBe(true);
    // (Asleep up there it is kept asleep through a save.)
    const back = deserialize(serialize(s));
    expect(back.critters[0].pet.asleep).toBe(true);
    expect(back.critters[0].pet.perch).toBe(HIGH_SHELF);
  });

  it('comes down the ramp to a thing on the ground', () => {
    const s = hearth(3);
    const me = s.critters[0];
    onDeck(me, 110, 20);
    let onRamp = false;
    start(s, me, 'ball', 'push');
    const ball = thing(s, 'ball');
    const ok = runFor(s, me, 40, () => me.pet.perch === FLOOR && me.pet.phase === 'act', () => {
      if (me.pet.perch === LADDER) onRamp = true;
    });
    expect(ok).toBe(true);
    expect(onRamp).toBe(true);
    expect(apart(me.pet, ball)).toBeLessThanOrEqual(me.genome.body.reach + 1);
  });

  it('descends by walking to the top of the ramp and down it, off at the foot', () => {
    const s = hearth(4);
    const me = s.critters[0];
    onDeck(me, 120, 30);
    start(s, me, 'bed', 'descend');
    let onRamp = false;
    expect(runFor(s, me, 30, () => me.pet.perch === FLOOR, () => { if (me.pet.perch === LADDER) onRamp = true; })).toBe(true);
    expect(onRamp).toBe(true);
    const foot = ladderFoot(s);
    expect(apart(me.pet, foot)).toBeLessThan(0.01);
    expect(me.pet.up).toBe(0);
  });

  it('keeps it on the middle line, its height smooth up the slopes and flat on the landing', () => {
    const s = hearth(5);
    const me = s.critters[0];
    me.pet.x = ladderFoot(s).x;
    me.pet.z = ladderFoot(s).z;
    me.pet.perch = LADDER;
    me.pet.ladder = 1;
    me.pet.up = 0;
    const mid = (DECKS.ramp1.r0 + DECKS.ramp1.r1) / 2;
    let last = 0;
    let maxRise = 0;
    let landing = 0;
    for (let t = 0; t < ticks(30) && me.pet.perch === LADDER; t++) {
      me.brain.redecideAt = s.tick + ticks(30);
      step(s);
      if (me.pet.perch !== LADDER) break;
      expect(radiusOf(me.pet.x, me.pet.z!)).toBeCloseTo(mid, 6);
      // (Its height is the ramp's there.)
      expect(me.pet.up).toBeCloseTo(rampSpot(ramp, rampDistance(ramp, me.pet.x, me.pet.z!)).up, 6);
      maxRise = Math.max(maxRise, me.pet.up - last);
      expect(me.pet.up).toBeGreaterThanOrEqual(last - 1e-9);
      if (inArc(DECKS.landing, me.pet.x, me.pet.z!) && !inArc(DECKS.ramp1, me.pet.x, me.pet.z!) && !inArc(DECKS.ramp2, me.pet.x, me.pet.z!)) {
        expect(me.pet.up).toBeCloseTo(LEVELS.landing, 6);
        landing++;
      }
      last = me.pet.up;
    }
    expect(me.pet.perch).toBe(HIGH_SHELF);
    expect(me.pet.up).toBe(LEVELS.bed);
    expect(landing).toBeGreaterThan(5);
    // (Smooth: no step higher than a walking step up the steeper slope.)
    const steep = Math.max((DECKS.ramp1.y1 - DECKS.ramp1.y0) / (mid * ((DECKS.ramp1.to - DECKS.ramp1.from) * Math.PI) / 180), (DECKS.ramp2.y1 - DECKS.ramp2.y0) / (mid * ((DECKS.ramp2.to - DECKS.ramp2.from) * Math.PI) / 180));
    expect(maxRise).toBeLessThanOrEqual((me.genome.body.walkSpeed / ticks(1)) * steep + 1e-9);
    expect(ladderTop(s)).toEqual({ x: rampSpot(ramp, rampLength(ramp)).x, z: rampSpot(ramp, rampLength(ramp)).z });
  });

  it('walks anywhere on the deck, kept inside its arc and off the trunk', () => {
    const s = hearth(6);
    const me = s.critters[0];
    onDeck(me, 130, 30);
    start(s, me, 'candle', 'push');
    const trunk = solids.find((p) => p.high)!;
    runFor(s, me, 20, () => me.pet.phase === 'act', () => {
      expect(me.pet.perch).toBe(HIGH_SHELF);
      expect(inArc(DECKS.bed, me.pet.x, me.pet.z!)).toBe(true);
      expect(insideSolid(trunk, me.pet.x, me.pet.z!)).toBe(false);
    });
    expect(me.pet.phase).toBe('act');
  });

  it('has no falls, slips, knocks or edge fear on the deck or the ramp, and no fun in being up there', () => {
    const s = hearth(7);
    const me = s.critters[0];
    const ev: SimEvent[] = [];
    for (let trip = 0; trip < 12; trip++) {
      start(s, me, trip % 2 === 0 ? 'candle' : 'ball', 'push', ev);
      runFor(s, me, 40, () => me.pet.phase === 'act', () => {
        if (me.pet.perch === HIGH_SHELF || me.pet.perch === LADDER) expect(me.pet.edgeScare).toBe(0);
      }, ev);
    }
    expect(ev.filter((e) => e.type === 'fell')).toEqual([]);
    expect(ev.filter((e) => e.type === 'climbed').length).toBeGreaterThanOrEqual(12);
    // (Up there is a floor: no boredom eased for being up high.)
    onDeck(me, 120, 30);
    me.chem.drives[BOREDOM] = 0.6;
    const sources: string[] = [];
    watchDrives((_t, _d, _c, source) => sources.push(source));
    try {
      for (let t = 0; t < ticks(5); t++) step(s);
    } finally {
      watchDrives(null);
    }
    expect(sources.some((n) => n.includes('up on the'))).toBe(false);
  });

  it('a pair left alone a long while never falls from the deck or the ramp', () => {
    const s = hearth(8);
    step(s, [{ type: 'add' }]);
    const falls: SimEvent[] = [];
    for (let t = 0; t < ticks(600); t++) for (const e of step(s)) if (e.type === 'fell' && (e as { from?: string }).from !== undefined) falls.push(e);
    expect(falls).toEqual([]);
  });
});

describe('HH: solid ground pieces', () => {
  /** Walk it to a spot, checking each tick that it is never inside a solid piece. */
  function walkTo(s: SimState, me: Critter, x: number, z: number, sec = 20): boolean {
    for (let t = 0; t < ticks(sec); t++) {
      me.brain.redecideAt = s.tick + ticks(30);
      me.pet.attention = -1;
      const arrived = walkToward(s, me, x, z);
      expect(inAnySolid(solids, me.pet.x, me.pet.z!), `at ${me.pet.x.toFixed(1)}, ${me.pet.z!.toFixed(1)}`).toBe(false);
      if (arrived) return true;
    }
    return false;
  }

  it('walks round the fire, the trunk, the stones and the ramp band', () => {
    const s = hearth(9);
    const me = s.critters[0];
    const legs: [number, number, number, number][] = [
      // Across the fire ring and the torch post.
      [90, 44, 92, 76],
      [74, 60, 108, 62],
      // Round the trunk, at the back.
      [76, 12, 104, 12],
      // Round the standing stone by the front right.
      [130, 102, 150, 101],
      // Round the stone at the back right.
      [140, 20, 152, 36],
      // From behind the ramp's band (outside it, at the back left) to the courtyard, round its top end.
      [26, 22, 80, 90],
    ];
    for (const [x0, z0, x1, z1] of legs) {
      me.pet.x = x0;
      me.pet.z = z0;
      expect(walkTo(s, me, x1, z1, 30), `${x0},${z0} to ${x1},${z1}`).toBe(true);
    }
  });

  it('walks on the open floor under the deck, the playroom', () => {
    const s = hearth(10);
    const me = s.critters[0];
    me.pet.x = 90;
    me.pet.z = 80;
    expect(walkTo(s, me, 112, 26)).toBe(true);
    expect(me.pet.perch).toBe(FLOOR);
    expect(me.pet.up).toBe(0);
    expect(zoneAt(ROOMS.hearth.place!, me.pet.x, me.pet.z!, 'ground')?.id).toBe('playroom');
  });

  it('never lets a dropped thing land inside one: it goes to the nearest clear floor', () => {
    const s = hearth(11);
    const ball = thing(s, 'ball');
    const doll = thing(s, 'doll');
    for (const [x, z] of [[COURT.cx + 2, COURT.cz + 1], [rampSpot(ramp, 40).x, rampSpot(ramp, 40).z], [90, 10], [torchPostSpot().x, torchPostSpot().z]]) {
      for (const o of [ball, doll]) {
        step(s, [{ type: 'move', id: o.id, x, z }]);
        expect(o.on).toBe(FLOOR);
        expect(inAnySolid(solids, o.x, o.z!)).toBe(false);
        expect(apart(o, { x, z })).toBeLessThan(16);
      }
    }
  });

  it('a thing put on the deck stays where it is put on it', () => {
    const s = hearth(12);
    const doll = thing(s, 'doll');
    step(s, [{ type: 'move', id: doll.id, x: 120, z: 30, onto: HIGH_SHELF }]);
    expect(doll.on).toBe(HIGH_SHELF);
    expect(doll.x).toBe(120);
    expect(doll.z).toBe(30);
    expect(heightOf(s, doll)).toBe(LEVELS.bed);
  });
});

describe('HH: the fence, the deck and the ramp stay put', () => {
  it('keeps critters inside the fence, and the deck and ramp fixed while the stoop and low shelf move', () => {
    const s = hearth(13);
    const me = s.critters[0];
    me.pet.x = 90;
    me.pet.z = 100;
    for (let t = 0; t < ticks(5); t++) walkToward(s, me, 90, 200);
    expect(me.pet.z!).toBeLessThanOrEqual(ROOMS.hearth.depth! - 5);
    const before = { ...s.structure! };
    step(s, [{ type: 'piece', piece: 'ladder', x: 20 }]);
    step(s, [{ type: 'piece', piece: 'highShelf', x: 20 }]);
    expect(s.structure!.ladder).toBe(before.ladder);
    expect(s.structure!.highShelf).toBe(before.highShelf);
    step(s, [{ type: 'piece', piece: 'stoop', x: 120 }]);
    expect(s.structure!.stoop).toBe(120);
    expect(ROOMS.hearth.place!.exits).toEqual([{ to: 'garden', at: { x: 90, z: 121 }, open: false }]);
  });
});

describe('HH6: place seams', () => {
  const place = ROOMS.hearth.place!;
  it('names the place, its zones by level, and which spots are under open sky', () => {
    expect(place.id).toBe('hearth');
    expect(place.name).toBe('the Hearth');
    expect(zoneAt(place, COURT.cx, COURT.cz, 'ground')?.id).toBe('fire');
    expect(zoneAt(place, 140, 45, 'ground')?.id).toBe('pantry');
    expect(zoneAt(place, 90, 90, 'ground')?.id).toBe('courtyard');
    // (One spot at two levels: the playroom under the deck, the deck over the playroom.)
    expect(zoneAt(place, 112, 24, 'ground')?.id).toBe('playroom');
    expect(zoneAt(place, 112, 24, 'high')?.id).toBe('deck');
    expect(zoneAt(place, 40, 60, 'ramp')?.id).toBe('ramp');
    expect(underOpenSky(place, 112, 98)).toBe(true);
    expect(underOpenSky(place, TREE.crownX, TREE.crownZ)).toBe(false);
    expect(underOpenSky(place, 170, 110)).toBe(true);
    for (const z of place.zones) expect(['open', 'roofed']).toContain(z.sky);
  });

  it('grows a plant under open sky as one under a window', () => {
    const s = hearth(14);
    const plant = thing(s, 'plant');
    const w = worldGenome(s).world;
    expect(underOpenSky(place, plant.x, plant.z!)).toBe(true);
    expect(plantGrowRate(s, plant)).toBe(w.plantWindowTimes);
    step(s, [{ type: 'move', id: plant.id, x: 100, z: 30 }]);
    expect(plantGrowRate(s, plant)).toBe(1);
  });

  it('saves the place, and loads it back; a save without it still loads', () => {
    const s = hearth(15);
    expect(s.place).toBe('hearth');
    for (let t = 0; t < ticks(30); t++) step(s);
    expect(deserialize(serialize(s))).toEqual(s);
    const bare = JSON.parse(serialize(s));
    delete bare.place;
    expect(deserialize(JSON.stringify(bare)).room).toBe('hearth');
    const wrong = JSON.parse(serialize(s));
    wrong.place = 'garden';
    expect(() => deserialize(JSON.stringify(wrong))).toThrow();
  });
});

describe('HH: the working pairs work by distance in the Hearth', () => {
  const s0 = hearth(16);
  const g = worldGenome(s0);
  const at = (kind: string) => thing(s0, kind);
  it('the soup in the fill range, the torch lighting the cauldron', () => {
    const s = hearth(16);
    expect(apart(thing(s, 'soup'), thing(s, 'cauldron'))).toBeLessThanOrEqual(g.heat.fillRange);
    const torch = thing(s, 'torch');
    step(s, [{ type: 'toggle', id: torch.id }]);
    expect(torch.state).toBe('lit');
    expect(torchNear(s, thing(s, 'cauldron'))).toBe(true);
  });
  it('nothing by the bed keeps it awake; the jambox and lamp are far enough; the bed is by the top of the ramp', () => {
    const s = hearth(17);
    const me = s.critters[0];
    const bed = thing(s, 'bed');
    // (HH step 3: the fountain is the pantry's water, out of the bed's lull: under the bed it drew a hungry critter to and
    // fro by the ramp.)
    expect(lulledAt(s, me, bed)).toBe(false);
    expect(quietForSleep(s, me, bed)).toBe(true);
    expect(apart(ladderTop(s), bed)).toBeLessThan(20);
    expect(zoneAt(ROOMS.hearth.place!, at('fountain').x, at('fountain').z!, 'ground')?.id).toBe('pantry');
    expect(apart(at('jambox'), bed)).toBeGreaterThan(g.world.jamNearRange);
    expect(apart(at('lamp'), bed)).toBeGreaterThan(g.world.lampLightRange);
    // (The candle's glow reaches the bed without keeping it awake.)
    const candle = apart(at('candle'), bed);
    expect(candle).toBeGreaterThan(g.world.candleWakesWithin);
    expect(candle).toBeLessThanOrEqual(g.world.candleLightRange);
  });
  it('the doll far from the candle; the fan bot clear of the flames', () => {
    expect(apart(at('doll'), at('candle'))).toBeGreaterThan(g.world.candleLightRange);
    expect(apart(at('fan'), at('torch'))).toBeGreaterThan(g.world.fanBlowRange);
    expect(apart(at('fan'), at('candle'))).toBeGreaterThan(g.world.fanBlowRange);
    expect(apart(at('fan'), at('cauldron'))).toBeGreaterThan(g.heat.fanChillsWithin);
  });
  it('the bread box on the stoop, the ice box on the low shelf, both reached from the floor', () => {
    const s = hearth(18);
    expect(heightOf(s, thing(s, 'breadbox'))).toBe(PIECE_DEFS.stoop.height);
    const me = s.critters[0];
    start(s, me, 'icebox', 'push');
    expect(runFor(s, me, 20, () => me.pet.phase === 'act')).toBe(true);
    expect(me.pet.perch).toBe(FLOOR);
  });
});

describe('HH step 3: the whimsy is solid where it is drawn, and the mock-up draws the things where the game has them', () => {
  it('lists every standing piece of whimsy as a solid, at its drawn spot', () => {
    for (const w of whimsySolids()) expect(solids.some((p) => p.shape === 'round' && p.x === w.x && p.z === w.z && p.r === w.r)).toBe(true);
    expect(solids.some((p) => p.shape === 'round' && p.x === WHIMSY.pulley.x && p.z === WHIMSY.pulley.z)).toBe(true);
    expect(solids.some((p) => p.shape === 'round' && p.x === WHIMSY.rainBarrel.x && p.z === WHIMSY.rainBarrel.z)).toBe(true);
    for (const st of WHIMSY.stools) expect(inAnySolid(solids, st.x, st.z)).toBe(true);
    // (The cellar hatch is flush with the floor: walked over.)
    expect(inAnySolid(solids, WHIMSY.cellar.x, WHIMSY.cellar.z)).toBe(false);
  });
  it("the mock-up's things stand at the game's spots", () => {
    for (const spot of HEARTH_THINGS) {
      const t = ROOMS.hearth.things.find((r) => r.kind === spot.kind && !r.away)!;
      expect([spot.x, spot.z], spot.kind).toEqual([t.x, t.z]);
    }
  });
});

describe('HH: a thing on the deck stays on the deck (rails on every edge)', () => {
  /** A critter up on the deck by the ball, put on the deck too. */
  function ballOnDeck(seed: number): { s: SimState; me: Critter; ball: ReturnType<typeof thing> } {
    const s = hearth(seed);
    const me = s.critters[0];
    const ball = thing(s, 'ball');
    step(s, [{ type: 'move', id: ball.id, x: 74, z: 28, onto: HIGH_SHELF }]);
    onDeck(me, 82, 28);
    return { s, me, ball };
  }
  const onTheDeck = (o: { on: number; x: number; z?: number }): void => {
    expect(o.on).toBe(HIGH_SHELF);
    expect(inArc(DECKS.bed, o.x, o.z!)).toBe(true);
    expect(insideSolid(solids.find((p) => p.high)!, o.x, o.z!)).toBe(false);
  };
  for (const verb of ['push', 'hit', 'throw'] as VerbName[]) {
    it(`a ${verb} up there leaves it up there, inside the deck`, () => {
      const { s, me, ball } = ballOnDeck(30);
      start(s, me, 'ball', verb);
      let acted = false;
      runFor(s, me, 20, () => acted && ball.vx === 0 && (ball.vz ?? 0) === 0, () => {
        if (me.pet.phase === 'act') acted = true;
        if (me.pet.holding !== ball.id) onTheDeck(ball);
      });
      expect(acted).toBe(true);
      onTheDeck(ball);
    });
  }
  it('a roll across it bounces off the rails and stops up there, even toward the ramp\'s top', () => {
    for (const [vx, vz] of [[90, 0], [-90, 0], [0, 90], [0, -90], [-60, 40]]) {
      const { s, me, ball } = ballOnDeck(31);
      // (Its critter well away on the ground, so nobody picks the ball up meanwhile.)
      me.pet.perch = FLOOR;
      me.pet.up = 0;
      me.pet.x = 150;
      me.pet.z = 100;
      ball.vx = vx;
      ball.vz = vz;
      for (let t = 0; t < ticks(10); t++) {
        me.brain.redecideAt = s.tick + ticks(30);
        step(s);
        onTheDeck(ball);
      }
      expect(ball.vx).toBe(0);
    }
  });
  it('dropped by a critter up there, or put down by the hand, it is on the deck', () => {
    const { s, me, ball } = ballOnDeck(32);
    start(s, me, 'ball', 'grab');
    expect(runFor(s, me, 20, () => me.pet.holding === ball.id)).toBe(true);
    start(s, me, 'ball', 'drop');
    expect(runFor(s, me, 10, () => me.pet.holding < 0)).toBe(true);
    onTheDeck(ball);
    step(s, [{ type: 'move', id: ball.id, x: 100, z: 20, onto: HIGH_SHELF }]);
    onTheDeck(ball);
  });
});
