// HH (11/28): the Hearth, the fire-ring courtyard (research/hearth-garden.md sections 2, 5, 9 and 12a). The room loads
// with every thing at its spot and level; the bedroom deck is the up-high level, a railed floor with an area; the ramp is
// the walked way up to it; solid pieces of the room are walked round; the place seams (zones, sky, exits) are data; and
// every working pair that works by distance in the roaming room works here.

import { fireLeft, putOutCauldron } from './things/fire.ts';
import { describe, expect, it } from 'vitest';
import { beginAction } from './action.ts';
import { BOREDOM, FEAR, PAIN, TIREDNESS } from './base.ts';
import { watchDrives } from './chemistry.ts';
import { COURT, DECKS, FENCE, LEVELS, OLD_LEVELS, OPEN_PATH, SLIDE, TORCH_STONE, TREE, WHIMSY, inArc, radiusOf, slideDistance, slideLength, slideSolids, slideSpot, torchSpot, whimsySolids } from './hearth.ts';
import { HEARTH_THINGS } from '../mock3d/layout.ts';
import { walkToward } from './movement.ts';
import { apart } from './place.ts';
import { rampDistance, rampLength, rampSpot } from './ramp.ts';
import { groundAt, heightOf, ladderFoot, ladderTop, onMat, surfaceOf, worldGenome } from './room.ts';
import { deserialize, serialize } from './save.ts';
import { createSim, step } from './sim.ts';
import { quietForSleep, lulledAt } from './sleep.ts';
import { asCircles, inAnySolid, insideSolid } from './solids.ts';
import { noDeath, ticks } from './testkit.ts';
import { torchNear } from './things/fire.ts';
import { plantGrowRate } from './things/plant.ts';
import type { Critter, SimEvent, SimState, VerbName } from './types.ts';
import { CLASSES, VERBS } from './types.ts';
import { AIR, AIR_HEIGHT, FLOOR, FOOTPRINTS, HIGH_SHELF, LADDER, LOW_SHELF, NO_MAT, PIECE_DEFS, ROOMS, SLIDE_FROM_BOREDOM, SLIDING, WALL_SPOT } from './world.ts';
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
      // (GA, GB: but a living thing out of its pool, at its own spot.)
      if (s.objects[i].life) continue;
      expect(s.objects[i].x).toBe(t.x);
      expect(s.objects[i].z).toBe(t.z);
      expect(s.objects[i].on).toBe(t.on ?? FLOOR);
    }
    // (The deck's things stand 40 high; the torch on its standing stone, GF; the ice box on the low shelf; the fan in the air.)
    expect(heightOf(s, thing(s, 'bed'))).toBe(DECKS.bed.y0);
    expect(heightOf(s, thing(s, 'candle'))).toBe(40);
    expect(heightOf(s, thing(s, 'torch'))).toBe(TORCH_STONE.high);
    expect(surfaceOf(s, WALL_SPOT)?.z).toBe(torchSpot().z);
    expect(heightOf(s, thing(s, 'icebox'))).toBe(PIECE_DEFS.lowShelf.height);
    expect(heightOf(s, thing(s, 'breadbox'))).toBe(PIECE_DEFS.stoop.height);
    expect(heightOf(s, thing(s, 'fan'))).toBe(AIR_HEIGHT);
    expect(thing(s, 'fan').on).toBe(AIR);
    expect(thing(s, 'icebox').on).toBe(LOW_SHELF);
    expect(heightOf(s, thing(s, 'cauldron'))).toBe(0);
    for (const k of ['bed', 'candle']) expect(inArc(DECKS.bed, thing(s, k).x, thing(s, k).z!)).toBe(true);
    expect(thing(s, 'bed').on).toBe(HIGH_SHELF);
    // (Every thing on the ground starts clear of the solid pieces; the cauldron inside the fire ring is the one meant to.)
    // (GB: and the goldfish, in its bowl on the stump.)
    for (const o of s.objects) if (o.on === FLOOR && o.kind !== 'cauldron' && o.kind !== 'goldfish' && o.present) expect(inAnySolid(solids, o.x, o.z!), o.kind).toBe(false);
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
    onDeck(me, 154, 28);
    me.chem.drives[BOREDOM] = 0;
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
    onDeck(me, 168, 42);
    // (Not bored: the ramp, not the slide.)
    me.chem.drives[BOREDOM] = 0;
    start(s, me, 'bed', 'descend');
    let onRamp = false;
    let slid = false;
    expect(runFor(s, me, 30, () => me.pet.perch === FLOOR, () => {
      if (me.pet.perch === LADDER) onRamp = true;
      if (me.pet.ladder === SLIDING) slid = true;
    })).toBe(true);
    expect(onRamp).toBe(true);
    expect(slid).toBe(false);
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
    onDeck(me, 182, 42);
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
    onDeck(me, 168, 42);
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
      [126, 62, 129, 106],
      [104, 84, 151, 87],
      // Round the trunk, at the back.
      [106, 17, 146, 17],
      // Round the standing stone in the front right corner.
      [234, 150, 245, 163],
      // Round the stone in the back right corner.
      [232, 16, 246, 5],
      // From behind the ramp's band (outside it, at the back left) to the courtyard, round its top end.
      [36, 31, 112, 126],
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
    me.pet.x = 126;
    me.pet.z = 112;
    expect(walkTo(s, me, 157, 40)).toBe(true);
    expect(me.pet.perch).toBe(FLOOR);
    expect(me.pet.up).toBe(0);
    expect(zoneAt(ROOMS.hearth.place!, me.pet.x, me.pet.z!, 'ground')?.id).toBe('playroom');
  });

  it('never lets a dropped thing land inside one: it goes to the nearest clear floor', () => {
    const s = hearth(11);
    const ball = thing(s, 'ball');
    const doll = thing(s, 'doll');
    for (const [x, z] of [[COURT.cx + 2, COURT.cz + 1], [rampSpot(ramp, 40).x, rampSpot(ramp, 40).z], [TREE.x, TREE.z + 1], [torchSpot().x, torchSpot().z]]) {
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
    step(s, [{ type: 'move', id: doll.id, x: 168, z: 42, onto: HIGH_SHELF }]);
    expect(doll.on).toBe(HIGH_SHELF);
    expect(doll.x).toBe(168);
    expect(doll.z).toBe(42);
    expect(heightOf(s, doll)).toBe(LEVELS.bed);
  });
});

describe('HH: the fence, the deck and the ramp stay put', () => {
  it('keeps critters inside the fence, and the deck and ramp fixed while the stoop and low shelf move', () => {
    const s = hearth(13);
    const me = s.critters[0];
    // (GA: the fence's gate is open, so the Garden is walked into by it; anywhere else along the fence, never.)
    me.pet.x = 30;
    me.pet.z = 160;
    const wentRound: number[] = [];
    for (let t = 0; t < ticks(5); t++) {
      const z = me.pet.z!;
      walkToward(s, me, 30, 300);
      if (z < FENCE.z && me.pet.z! >= FENCE.z) wentRound.push(me.pet.x);
    }
    for (const x of wentRound) expect(Math.abs(x - FENCE.gate.x)).toBeLessThanOrEqual(FENCE.gate.wide / 2);
    expect(me.pet.z!).toBeLessThanOrEqual(ROOMS.hearth.depth! - 5);
    const before = { ...s.structure! };
    step(s, [{ type: 'piece', piece: 'ladder', x: 20 }]);
    step(s, [{ type: 'piece', piece: 'highShelf', x: 20 }]);
    expect(s.structure!.ladder).toBe(before.ladder);
    expect(s.structure!.highShelf).toBe(before.highShelf);
    step(s, [{ type: 'piece', piece: 'stoop', x: 120 }]);
    expect(s.structure!.stoop).toBe(120);
    // (GA: the way out is the front hedge's gate, shut; the fence is inside the room now, its gate open.)
    expect(ROOMS.hearth.place!.exits).toEqual([{ to: 'hearthstead', at: { x: FENCE.gate.x, z: ROOMS.hearth.depth! }, open: false }]);
    expect(FENCE.z).toBeLessThan(ROOMS.hearth.depth!);
  });
});

describe('HH6: place seams', () => {
  const place = ROOMS.hearth.place!;
  it('names the place, its zones by level, and which spots are under open sky', () => {
    expect(place.id).toBe('hearth');
    expect(place.name).toBe('the Hearth');
    expect(zoneAt(place, COURT.cx, COURT.cz, 'ground')?.id).toBe('fire');
    expect(zoneAt(place, 196, 105, 'ground')?.id).toBe('pantry');
    expect(zoneAt(place, 126, 126, 'ground')?.id).toBe('courtyard');
    // (One spot at two levels: the playroom under the deck, the deck over the playroom.)
    expect(zoneAt(place, 157, 34, 'ground')?.id).toBe('playroom');
    expect(zoneAt(place, 157, 34, 'high')?.id).toBe('deck');
    expect(zoneAt(place, 56, 84, 'ramp')?.id).toBe('ramp');
    expect(underOpenSky(place, 157, 137)).toBe(true);
    expect(underOpenSky(place, TREE.crownX, TREE.crownZ)).toBe(false);
    expect(underOpenSky(place, 238, 154)).toBe(true);
    for (const z of place.zones) expect(['open', 'roofed']).toContain(z.sky);
  });

  it('grows a plant under open sky as one under a window', () => {
    const s = hearth(14);
    const plant = thing(s, 'plant');
    const w = worldGenome(s).world;
    expect(underOpenSky(place, plant.x, plant.z!)).toBe(true);
    expect(plantGrowRate(s, plant)).toBe(w.plantWindowTimes);
    step(s, [{ type: 'move', id: plant.id, x: 140, z: 42 }]);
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
    // (GF, Rob 11/29: the torch stands on its stone, far from the cauldron; carried lit to the ring's edge, it lights it.)
    const pot = thing(s, 'cauldron');
    expect(torchNear(s, pot)).toBe(false);
    putOutCauldron(s, pot, 'doused', []);
    step(s, [{ type: 'move', id: torch.id, x: COURT.cx + COURT.fire + 2, z: COURT.cz, onto: FLOOR }]);
    expect(torchNear(s, pot)).toBe(true);
    expect(pot.state).toBe('lit');
  });
  it('the cauldron, lifted off the fire and put back on the ring, stands on the fire again and heats as before (Rob, 11/28)', () => {
    const s = hearth(16);
    const pot = thing(s, 'cauldron');
    const torch = thing(s, 'torch');
    step(s, [{ type: 'toggle', id: torch.id }]);
    // (GF: the lit torch at the ring's edge, keeping the fire full; and the pot's fire out to start, so it is cold.)
    step(s, [{ type: 'move', id: torch.id, x: COURT.cx, z: COURT.cz + COURT.fire + 2, onto: FLOOR }]);
    // (Lifted off and set down on the open floor, it is clear of the ring and of the torch.)
    step(s, [{ type: 'hold', id: pot.id, x: COURT.cx + 30, z: COURT.cz + 10 }]);
    step(s, [{ type: 'move', id: pot.id, x: COURT.cx + 30, z: COURT.cz + 10 }]);
    expect(inAnySolid(solids, pot.x, pot.z!)).toBe(false);
    expect(torchNear(s, pot)).toBe(false);
    // (GF, Rob 11/29: its fire burns on its own now, so away from the torch it stays lit, burning down; doused, it is out.)
    for (let i = 0; i < ticks(5); i++) step(s, []);
    expect(pot.state).toBe('lit');
    expect(fireLeft(s, pot)).toBeLessThan(1);
    putOutCauldron(s, pot, 'doused', []);
    pot.warmth = 0.5;
    const cold = pot.warmth ?? 0;
    // (Held over the ring and let go on its edge: it goes to the fire's middle, as at setup, and lights again.)
    step(s, [{ type: 'hold', id: pot.id, x: COURT.cx + COURT.fire - 2, z: COURT.cz - 3 }]);
    expect([pot.x, pot.z]).toEqual([COURT.cx, COURT.cz]);
    step(s, [{ type: 'move', id: pot.id, x: COURT.cx + COURT.fire - 2, z: COURT.cz - 3 }]);
    expect([pot.x, pot.z]).toEqual([COURT.cx, COURT.cz]);
    expect(torchNear(s, pot)).toBe(true);
    for (let i = 0; i < ticks(30); i++) step(s, []);
    expect(pot.state).toBe('lit');
    expect(pot.warmth ?? 0).toBeGreaterThan(cold);
    // (Anything else put down on the ring is still pushed out to its edge.)
    const soup = thing(s, 'soup');
    step(s, [{ type: 'move', id: soup.id, x: COURT.cx + 2, z: COURT.cz }]);
    expect(insideSolid(solids[0], soup.x, soup.z!)).toBe(false);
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
    // (GF: the fountain is out of the pantry, far from the bed. GF step C: out in the Garden's west field.)
    expect(at('fountain').z!).toBeGreaterThan(FENCE.z);
    expect(apart(at('jambox'), bed)).toBeGreaterThan(g.world.jamNearRange);
    expect(apart(at('lamp'), bed)).toBeGreaterThan(g.world.lampLightRange);
    // (GF step C, Rob 11/29: the candle "upstairs, not near the bed": at the deck's far end, its glow off the bed.)
    const candle = apart(at('candle'), bed);
    expect(candle).toBeGreaterThan(g.world.candleWakesWithin);
    expect(candle).toBeGreaterThan(g.world.candleLightRange);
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
    step(s, [{ type: 'move', id: ball.id, x: 104, z: 39, onto: HIGH_SHELF }]);
    onDeck(me, 115, 39);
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
      me.pet.x = 210;
      me.pet.z = 140;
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
    step(s, [{ type: 'move', id: ball.id, x: 140, z: 28, onto: HIGH_SHELF }]);
    onTheDeck(ball);
  });
});

describe('HH (Rob, 11/28: "cramped"): the Hearth 1.4 times bigger, less cluttered, with a wider ramp and a slide', () => {
  it('is 252 by 168, its ramp wide enough for two critters to pass', () => {
    // (GA: the courtyard is 252 by 168 inside its fence; the room runs on through the Garden behind it.)
    expect([ROOMS.hearth.width, FENCE.z - 1]).toEqual([252, 168]);
    for (const a of ramp.arcs) expect(a.r1 - a.r0).toBeGreaterThanOrEqual(22);
    // (The heights are not scaled. Since Rob's second play they are higher: 20 and 40, were 14 and 28.)
    expect([LEVELS.ground, LEVELS.landing, LEVELS.bed]).toEqual([0, 20, 40]);
  });

  it('has one stool, and its standing stones in the corners or beyond the walls', () => {
    expect(WHIMSY.stools.length).toBe(1);
    const W = ROOMS.hearth.width;
    // (The courtyard's front is its fence: GA, the Garden is behind it.)
    const D = FENCE.z - 1;
    for (const p of solids) {
      if (p.shape !== 'round' || p.r !== 4) continue;
      // (A stone: within 15 of a side and of the back or the front.)
      expect(Math.min(p.x, W - p.x), `${p.x}, ${p.z}`).toBeLessThan(15);
      expect(Math.min(p.z, D - p.z), `${p.x}, ${p.z}`).toBeLessThan(15);
    }
  });

  it('leaves two critters\' width of open floor between any two solid things', () => {
    // (The fire ring and its torch post are one thing; so are the ramp's bands, and the slide's low end.)
    const slide = slideSolids(SLIDE);
    const group = (p: (typeof solids)[number], i: number): string =>
      i <= 1 ? 'fire' : p.shape === 'band' ? 'ramp' : slide.some((w) => p.shape === 'round' && p.x === w.x && p.z === w.z) ? 'slide' : `#${i}`;
    const circles = solids.flatMap((p, i) => asCircles([p]).map((c) => ({ ...c, g: group(p, i) })));
    for (const a of circles) for (const b of circles) {
      if (a.g === b.g) continue;
      expect(Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r, `${a.g} to ${b.g}`).toBeGreaterThanOrEqual(OPEN_PATH);
    }
  });

  it('has a slide: its top on the deck\'s edge, its foot on open floor away from the fence, the fire and the ramp\'s foot', () => {
    const sl = ROOMS.hearth.slide!;
    expect(sl).toBe(SLIDE);
    expect(inArc(DECKS.bed, sl.top.x, sl.top.z)).toBe(true);
    expect(sl.top.up).toBe(LEVELS.bed);
    // (On the deck's right-hand end.)
    expect(inArc({ ...DECKS.bed, to: DECKS.bed.to - 1 }, sl.top.x, sl.top.z)).toBe(false);
    const run = Math.hypot(sl.foot.x - sl.top.x, sl.foot.z - sl.top.z);
    expect(run).toBeGreaterThanOrEqual(40);
    expect(run).toBeLessThanOrEqual(60);
    expect(inAnySolid(solids, sl.foot.x, sl.foot.z)).toBe(false);
    expect(zoneAt(ROOMS.hearth.place!, sl.foot.x, sl.foot.z, 'ground')?.id).toBe('courtyard');
    expect(FENCE.z - sl.foot.z).toBeGreaterThan(40);
    expect(radiusOf(sl.foot.x, sl.foot.z) - COURT.fire).toBeGreaterThan(40);
    expect(apart(sl.foot, ladderFoot(hearth()))).toBeGreaterThan(40);
    expect(sl.foot.x).toBeLessThan(ROOMS.hearth.width - 20);
    // (The low shelf with the ice box stands a critter's width clear of the chute, seen from above, and still in the pantry.)
    const shelf = { x: ROOMS.hearth.structure!.lowShelf, z: ROOMS.hearth.structureZ!.lowShelf };
    let nearest = Infinity;
    for (let i = 0; i <= 50; i++) for (let j = 0; j <= 20; j++) {
      const c = slideSpot(sl, (run * i) / 50);
      const x = shelf.x - PIECE_DEFS.lowShelf.half + (2 * PIECE_DEFS.lowShelf.half * j) / 20;
      nearest = Math.min(nearest, Math.hypot(c.x - x, c.z - shelf.z) - sl.wide / 2);
    }
    expect(nearest).toBeGreaterThanOrEqual(12);
    expect(zoneAt(ROOMS.hearth.place!, shelf.x, shelf.z, 'ground')?.id).toBe('pantry');
    // (Its look-only whimsy entry is gone: the page draws it from the room.)
    expect('slide' in WHIMSY).toBe(false);
  });

  it('puts the bed up on the deck by the hand, and it stays up there; and down again, and back', () => {
    const s = hearth(40);
    const bed = thing(s, 'bed');
    step(s, [{ type: 'move', id: bed.id, x: 120, z: 120 }]);
    expect(bed.on).toBe(FLOOR);
    step(s, [{ type: 'move', id: bed.id, x: 168, z: 42, onto: HIGH_SHELF }]);
    expect(bed.on).toBe(HIGH_SHELF);
    expect([bed.x, bed.z]).toEqual([168, 42]);
    for (let t = 0; t < ticks(20); t++) step(s);
    expect(bed.on).toBe(HIGH_SHELF);
    expect([bed.x, bed.z]).toEqual([168, 42]);
    expect(heightOf(s, bed)).toBe(LEVELS.bed);
    // (Down to the ground, and back up to where it started.)
    step(s, [{ type: 'move', id: bed.id, x: 150, z: 130 }]);
    expect(bed.on).toBe(FLOOR);
    expect(heightOf(s, bed)).toBe(0);
    const home = ROOMS.hearth.things.find((t) => t.kind === 'bed')!;
    step(s, [{ type: 'move', id: bed.id, x: home.x, z: home.z!, onto: HIGH_SHELF }]);
    for (let t = 0; t < ticks(5); t++) step(s);
    expect(bed.on).toBe(HIGH_SHELF);
    expect([bed.x, bed.z]).toEqual([home.x, home.z]);
  });
});

describe('HH: the slide, a one-way way down from the deck (Rob, 11/28: "do critters slide down it? doesn\'t it lower boredom?")', () => {
  const sl = ROOMS.hearth.slide!;
  /** Watch one critter go down from the deck at this boredom, doing this; what happened on the way. */
  function goDown(seed: number, boredom: number, cls: string, verb: VerbName) {
    const s = hearth(seed);
    const me = s.critters[0];
    onDeck(me, 168, 42);
    me.chem.drives[BOREDOM] = boredom;
    const ev: SimEvent[] = [];
    const seen = { slid: false, ramp: false, slideTicks: 0, lastUp: Infinity, offLine: 0, upOff: 0, rising: false, edge: 0, before: -1 };
    const pain = me.chem.drives[PAIN];
    const fear = me.chem.drives[FEAR];
    const eased: number[] = [];
    watchDrives((_t, d, change, source) => { if (source.includes('slide') && d === BOREDOM) eased.push(change); });
    try {
      start(s, me, cls, verb, ev);
      runFor(s, me, 60, () => me.pet.perch === FLOOR && (verb === 'descend' || me.pet.phase === 'act'), () => {
        seen.edge = Math.max(seen.edge, me.pet.edgeScare);
        if (me.pet.perch !== LADDER) return;
        if (me.pet.ladder !== SLIDING) {
          seen.ramp = true;
          return;
        }
        if (!seen.slid) seen.before = me.chem.drives[BOREDOM];
        seen.slid = true;
        seen.slideTicks++;
        const d = slideDistance(sl, me.pet.x, me.pet.z!);
        const on = slideSpot(sl, d);
        seen.offLine = Math.max(seen.offLine, apart(me.pet, on));
        seen.upOff = Math.max(seen.upOff, Math.abs(me.pet.up - on.up));
        if (me.pet.up > seen.lastUp + 1e-9) seen.rising = true;
        seen.lastUp = me.pet.up;
      }, ev);
    } finally {
      watchDrives(null);
    }
    return { s, me, ev, seen, eased, pain, fear };
  }

  it('a bored critter going down takes the slide: down its middle line, its height falling, quicker than walking, onto the floor at its foot', () => {
    const { me, ev, seen } = goDown(50, 0.8, 'bed', 'descend');
    expect(seen.slid).toBe(true);
    expect(seen.ramp).toBe(false);
    expect(seen.offLine).toBeLessThan(1e-6);
    expect(seen.upOff).toBeLessThan(1e-6);
    expect(seen.rising).toBe(false);
    expect(me.pet.perch).toBe(FLOOR);
    expect(me.pet.up).toBe(0);
    expect(apart(me.pet, sl.foot)).toBeLessThan(0.01);
    expect(seen.slideTicks).toBeLessThan((slideLength(sl) / me.genome.body.walkSpeed) * ticks(1) * 0.6);
    expect(ev.some((e) => e.type === 'climbed' && !e.up)).toBe(true);
  });

  it('eases its boredom by a trampoline bounce, and never hurts or scares it: no fall, no lesson, no edge fear', () => {
    const { me, ev, seen, eased, pain, fear } = goDown(51, 0.8, 'bed', 'descend');
    expect(eased.length).toBe(1);
    expect(eased[0]).toBeCloseTo(-me.genome.world.trampolineFun, 6);
    expect(me.chem.drives[BOREDOM]).toBeLessThan(seen.before);
    expect(ev.filter((e) => e.type === 'fell')).toEqual([]);
    expect(me.chem.drives[PAIN]).toBeLessThanOrEqual(pain + 1e-9);
    expect(me.chem.drives[FEAR]).toBeLessThanOrEqual(fear + 1e-9);
    expect(me.chem.fallLesson).toBe(0);
    expect(seen.edge).toBe(0);
  });

  it('takes it to a thing on the ground too, and carries on to it', () => {
    const { s, me, seen } = goDown(52, 0.8, 'ball', 'push');
    expect(seen.slid).toBe(true);
    expect(me.pet.perch).toBe(FLOOR);
    expect(me.pet.phase).toBe('act');
    expect(apart(me.pet, thing(s, 'ball'))).toBeLessThanOrEqual(me.genome.body.reach + 1);
  });

  it('takes the ramp when it is not bored enough', () => {
    const { me, seen } = goDown(53, SLIDE_FROM_BOREDOM / 2, 'bed', 'descend');
    expect(seen.slid).toBe(false);
    expect(seen.ramp).toBe(true);
    expect(me.pet.perch).toBe(FLOOR);
  });

  it('never goes up the slide: from its foot, bored, up to the bed by the ramp', () => {
    const s = hearth(54);
    const me = s.critters[0];
    me.pet.x = sl.foot.x;
    me.pet.z = sl.foot.z;
    me.chem.drives[BOREDOM] = 0.9;
    me.chem.drives[TIREDNESS] = 0.95;
    let up = false;
    start(s, me, 'bed', 'sleep');
    expect(runFor(s, me, 90, () => me.pet.perch === HIGH_SHELF, () => {
      expect(me.pet.ladder).not.toBe(SLIDING);
      if (me.pet.perch === LADDER && me.pet.ladder === 1) up = true;
      if (me.pet.perch === FLOOR) expect(inAnySolid(solids, me.pet.x, me.pet.z!)).toBe(false);
    })).toBe(true);
    expect(up).toBe(true);
  });

  it('keeps it sliding through a save', () => {
    const s = hearth(55);
    const me = s.critters[0];
    onDeck(me, sl.top.x, sl.top.z);
    me.chem.drives[BOREDOM] = 0.8;
    start(s, me, 'bed', 'descend');
    expect(runFor(s, me, 20, () => me.pet.ladder === SLIDING)).toBe(true);
    step(s);
    const back = deserialize(serialize(s));
    expect(back.critters[0].pet.ladder).toBe(SLIDING);
    expect(back.critters[0].pet.perch).toBe(LADDER);
  });

  it('a thing rolling at the slide\'s mouth stops on the deck, as at the ramp\'s top', () => {
    const s = hearth(56);
    const me = s.critters[0];
    me.pet.x = 120;
    me.pet.z = 140;
    const ball = thing(s, 'ball');
    const back = { x: sl.top.x - (sl.foot.x - sl.top.x) * 0.3, z: sl.top.z - (sl.foot.z - sl.top.z) * 0.3 };
    step(s, [{ type: 'move', id: ball.id, x: back.x, z: back.z, onto: HIGH_SHELF }]);
    const run = slideLength(sl);
    ball.vx = ((sl.foot.x - sl.top.x) / run) * 90;
    ball.vz = ((sl.foot.z - sl.top.z) / run) * 90;
    for (let t = 0; t < ticks(10); t++) {
      me.brain.redecideAt = s.tick + ticks(30);
      step(s);
      expect(ball.on).toBe(HIGH_SHELF);
      expect(inArc(DECKS.bed, ball.x, ball.z!)).toBe(true);
    }
    expect(ball.vx).toBe(0);
  });
});

describe('HH, second play (Rob, 11/28: "the upper level is a bit low ... raise it", "remove the play rug")', () => {
  const mid = (a: { r0: number; r1: number }): number => (a.r0 + a.r1) / 2;
  const slope = (a: (typeof ramp.arcs)[number]): number => (a.y1 - a.y0) / ((mid(a) * Math.abs(a.to - a.from) * Math.PI) / 180);

  it('raises the deck to 40 and the landing to 20; the ramp climbs no more steeply than it did, and keeps its turn', () => {
    expect(DECKS.bed.y0).toBe(40);
    expect(DECKS.landing.y0).toBe(20);
    expect(SLIDE.top.up).toBe(40);
    // (The steeper ramp was 14 up over 30 degrees at 75 out: about 0.36 a unit. Each is within a little of that now.)
    for (const a of [DECKS.ramp1, DECKS.ramp2]) expect(slope(a)).toBeLessThanOrEqual(0.38);
    // (The ramp runs where it did, 120 to 215, onto the deck's own arc; each piece meets the next.)
    expect([DECKS.ramp1.from, DECKS.ramp2.to, DECKS.bed.from, DECKS.bed.to]).toEqual([120, 215, 215, 325]);
    expect(DECKS.ramp1.to).toBe(DECKS.landing.from);
    expect(DECKS.landing.to).toBe(DECKS.ramp2.from);
    expect(rampSpot(ramp, rampLength(ramp)).up).toBe(LEVELS.bed);
  });

  it('leaves room under the deck: a critter on the trampoline under it is well below the planks', () => {
    const s = hearth(40);
    const tr = thing(s, 'trampoline');
    // (A critter is about 12 high, and stands on the trampoline's top.)
    expect(groundAt(s, tr.x, tr.z!)).toBe(FOOTPRINTS.trampoline!.top);
    expect(FOOTPRINTS.trampoline!.top! + 12).toBeLessThan(LEVELS.bed - 12);
    // (GF step C: the doll is up on the deck now, and the lamp and the jambox on the platform out in the courtyard.)
    for (const k of ['ball', 'trampoline', 'jack'] as const) expect(heightOf(s, thing(s, k)) + 12, k).toBeLessThan(LEVELS.bed);
  });

  it('has no play mat: the ball rolls free under the deck and stops at a wall or a solid thing', () => {
    expect(ROOMS.hearth.mat).toBe(NO_MAT);
    expect(ROOMS.hearth.matZ).toBeUndefined();
    const s = hearth(41);
    const ball = thing(s, 'ball');
    expect(onMat(s, ball.x, ball.z!)).toBe(false);
    // (Rolled hard toward the back: it would have bounced off the rug's edge at 26; now it goes to the wall.)
    for (const me of s.critters) me.pet.x = 230;
    ball.vx = 0;
    ball.vz = -80;
    let least = ball.z!;
    for (let t = 0; t < ticks(6); t++) {
      step(s);
      least = Math.min(least, ball.z!);
    }
    expect(least).toBeLessThan(26);
    expect(inAnySolid(solids, ball.x, ball.z!)).toBe(false);
  });

  it('loads a save made with the deck at 28 and the landing at 14: each critter at the new height where it is', () => {
    const s = hearth(42);
    const [a] = s.critters;
    step(s, [{ type: 'add' }]);
    const b = s.critters[1];
    // (One on the old landing, at its old height; the other halfway down the slide, at the old slide's height there.)
    const ang = ((DECKS.landing.from + DECKS.landing.to) / 2) * (Math.PI / 180);
    a.pet.perch = LADDER;
    a.pet.ladder = 1;
    a.pet.x = COURT.cx + mid(DECKS.landing) * Math.cos(ang);
    a.pet.z = COURT.cz + mid(DECKS.landing) * Math.sin(ang);
    a.pet.up = OLD_LEVELS.landing;
    const half = slideSpot(SLIDE, slideLength(SLIDE) / 2);
    b.pet.perch = LADDER;
    b.pet.ladder = SLIDING;
    b.pet.x = half.x;
    b.pet.z = half.z;
    b.pet.up = OLD_LEVELS.bed / 2;
    const back = deserialize(serialize(s));
    expect(back.critters[0].pet.up).toBe(LEVELS.landing);
    expect(back.critters[1].pet.up).toBeCloseTo(LEVELS.bed / 2, 6);
    // (One up on the deck at 28 stands on the deck at 40.)
    const c = s.critters[0];
    c.pet.perch = HIGH_SHELF;
    c.pet.ladder = 0;
    c.pet.x = 76;
    c.pet.z = 44;
    c.pet.up = OLD_LEVELS.bed;
    expect(deserialize(serialize(s)).critters[0].pet.up).toBe(LEVELS.bed);
    // (And they keep going: down the ramp and the slide to the ground, on the next steps.)
    const go = deserialize(serialize(s));
    for (let t = 0; t < ticks(1); t++) step(go);
    for (const me of go.critters) if (me.pet.perch === LADDER && me.pet.ladder !== SLIDING) expect(me.pet.up).toBeCloseTo(rampSpot(ramp, rampDistance(ramp, me.pet.x, me.pet.z!)).up, 6);
  });
});
