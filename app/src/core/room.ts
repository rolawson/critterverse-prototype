// The room as every part of the sim sees it: how wide it is, where its walls and the platform are, making a thing and
// changing what state it is in, and finding a thing by what the pet sees it as.

import type { Genome } from './genome.ts';
import { thingOfClass } from './others.ts';
import type { Spot } from './place.ts';
import { apart, depthOf } from './place.ts';
import type { Critter, KindName, RoomName, SimState, WorldObject } from './types.ts';
import type { PieceName, RoomDef, Structure } from './world.ts';
import { FISHBOWL, WHIMSY_HALF, alongArc, arcSpanX, polar, radiusOf } from './hearth.ts';
import { rampLength, rampSpot } from './ramp.ts';
import type { Solid } from './solids.ts';
import { clearOf, holderAt, inAnySolid, solidsAt } from './solids.ts';
import { AIR, AIR_HEIGHT, FLOOR, FOOTPRINTS, HIGH_SHELF, KIND_DEFS, LADDER, LADDER_LEAN, LOW_SHELF, PIECE_DEFS, PLATFORM_HALF_WIDTH, PLATFORM_HEIGHT, ROOMS, STOOP_DEPTH_HALF, WALL_SPOT_HALF, WALL_SPOT_HEIGHT, classIndexFor, ROOM_MARGIN, wallSpotIndex, hookIndex } from './world.ts';

/** How wide its room is, in room units. */
export function roomWidth(s: SimState): number {
  return ROOMS[s.room].width;
}

export function clampRoom(s: SimState, x: number): number {
  return Math.min(roomWidth(s) - ROOM_MARGIN, Math.max(ROOM_MARGIN, x));
}

/** How deep its room's floor is (RR): 0 in a room with no depth, where nothing has a `z`. */
export function roomDepth(s: SimState): number {
  return ROOMS[s.room].depth ?? 0;
}

/** A depth on the floor, inside the back and front walls (RR). In a room with no depth, 0. */
export function clampDepth(s: SimState, z: number): number {
  const d = roomDepth(s);
  return d > 0 ? Math.min(d - ROOM_MARGIN, Math.max(ROOM_MARGIN, z)) : 0;
}

/**
 * Give a thing, or a critter's body, its depth (RR). In a room with no depth nothing is written, so its saves and its
 * numbers are what they were. (No clamping: a thing on the back wall is at depth 0. For a spot on the floor, pass
 * `clampDepth`.)
 */
export function setDepth(s: SimState, o: Spot, z: number | undefined): void {
  if (roomDepth(s) > 0) o.z = z ?? 0;
}

/** Put a thing, or a critter's body, at a spot on the floor, inside the walls (RR: both ways in a room with depth). */
export function putOnFloor(s: SimState, o: Spot, x: number, z: number | undefined): void {
  o.x = clampRoom(s, x);
  setDepth(s, o, clampDepth(s, z ?? depthOf(o)));
  // (HH: never inside a solid piece of the room: at the nearest clear floor.)
  const solids = solidsAt(solidsOf(s), 'ground');
  if (solids.length && inAnySolid(solids, o.x, depthOf(o))) {
    // (A thing the piece holds, the cauldron in the fire ring, goes to its middle, as at setup.)
    const holder = 'kind' in o && typeof o.kind === 'string' ? holderAt(solids, o.kind, o.x, depthOf(o)) : undefined;
    if (holder) {
      o.x = holder.x;
      setDepth(s, o, holder.z);
      return;
    }
    const c = clearOf(solids, o.x, depthOf(o), (x, z) => x === clampRoom(s, x) && z === clampDepth(s, z));
    o.x = clampRoom(s, c.x);
    setDepth(s, o, clampDepth(s, depthOf(c)));
  }
}

/** GF: the solid pieces of the room as they stand now: its own, and the fishbowl's stump where the bowl is (it moves). */
const solidsMemo = new Map<string, readonly Solid[]>();
export function solidsOf(s: SimState): readonly Solid[] | undefined {
  const own = ROOMS[s.room].solids;
  if (!own || !s.garden) return own;
  const { x, z } = bowlSpot(s);
  const key = `${s.room}:${x}:${z}`;
  let out = solidsMemo.get(key);
  if (!out) {
    out = [...own, { shape: 'round', x, z, r: WHIMSY_HALF.stump }];
    if (solidsMemo.size > 64) solidsMemo.clear();
    solidsMemo.set(key, out);
  }
  return out;
}

/**
 * GF: how much further the fountain's rim is from its middle in this room than in the Room (the Hearth's is three times as
 * wide: 8 more). Its reach numbers (sound, lull, filling) are the same everywhere, counted from its rim, so the urn and
 * the can fill as near its edge as they did; 0 in every room but the Hearth, which runs as it always did.
 */
export function fountainRim(s: SimState): number {
  const base = FOOTPRINTS.fountain?.along ?? 0;
  return (ROOMS[s.room].footprints?.fountain?.along ?? base) - base;
}

/** GF: how much further this thing's rim is than its reach numbers count from (the Hearth's big fountain's 8; else 0). */
export function rimOf(s: SimState, o: { kind?: string }): number {
  return o.kind === 'fountain' ? fountainRim(s) : 0;
}

/** GF: where the fishbowl and its stump stand: the Garden's, or the stump's first spot (a save from before GF). */
export function bowlSpot(s: SimState): { x: number; z: number } {
  const b = s.garden?.bowl;
  return { x: b?.x ?? FISHBOWL.x, z: b?.z ?? FISHBOWL.z };
}

/** The solid pieces of the room on the ground (HH), for walking round and for where a thing comes to rest. None in most rooms. */
export function groundSolids(s: SimState): readonly Solid[] {
  return solidsAt(solidsOf(s), 'ground');
}

/**
 * The nearest spot on a floor with an area (HH: the Hearth's deck) to this one: inside its ring piece, and off what rises
 * through it (the trunk).
 */
export function onArea(area: NonNullable<RoomDef['highFloor']>, solids: readonly Solid[] | undefined, x: number, z: number): { x: number; z: number } {
  const keep = (px: number, pz: number): { x: number; z: number } => {
    const r = Math.min(area.r1, Math.max(area.r0, radiusOf(px, pz, area.cx, area.cz)));
    const t = Math.min(1, Math.max(0, alongArc(area, px, pz, area.cx, area.cz)));
    const inside = r === radiusOf(px, pz, area.cx, area.cz) && t === alongArc(area, px, pz, area.cx, area.cz);
    return inside ? { x: px, z: pz } : polar(area.from + (area.to - area.from) * t, r, area.cx, area.cz);
  };
  let p = keep(x, z);
  const high = solidsAt(solids, 'high');
  for (let i = 0; i < 3 && inAnySolid(high, p.x, p.z); i++) {
    const c = clearOf(high, p.x, p.z);
    p = keep(c.x, depthOf(c));
  }
  return p;
}

/** Is it up on the room's high floor, the one with an area (HH: the Hearth's deck)? */
export function onHighFloor(s: SimState, me: Critter): boolean {
  return me.pet.perch === HIGH_SHELF && !!ROOMS[s.room].highFloor;
}

/** Is this spot on the play mat? (RR: in a room with depth the mat is a patch of the floor, not a stretch of the room.) */
export function onMat(s: SimState, x: number, z = 0): boolean {
  const r = ROOMS[s.room];
  const [left, right] = r.mat;
  // (HH: no mat at all, `NO_MAT`: nothing is on it.)
  if (left > right || x < left || x > right) return false;
  return !r.matZ || !(roomDepth(s) > 0) || (z >= r.matZ[0] && z <= r.matZ[1]);
}

/**
 * A surface above the floor that a thing (or a critter) can be on (R1): the floating platform, which is a thing in the
 * room, or a shelf, which is part of the room's structure. Its id is what a thing's `on` (and a critter's `perch`) says.
 */
export interface Surface {
  id: number;
  /** Its middle along the room, and how far it goes each side of it. */
  mid: number;
  half: number;
  /** How high its top is above the floor, in room units. */
  height: number;
  /**
   * How deep into the room it is (RR): what is on it, and a critter up on it, is at this depth. Missing in a room with no
   * depth, and for the air, which is the whole room.
   */
  z?: number;
  /**
   * HH: a floor with an area (the Hearth's bedroom deck, `RoomDef.highFloor`): what is on it keeps its own `x` and `z`
   * inside the area, so it has no one depth (`z` is missing). `mid` and `half` are the area's stretch along the room.
   */
  area?: NonNullable<RoomDef['highFloor']>;
}

/** A surface's own depth on it, if it has one: so a room with no depth, and the air, write none. */
const deepAt = (s: SimState, z: number | undefined): { z?: number } => (roomDepth(s) > 0 ? { z: z ?? 0 } : {});

/** The surface with this id, if the room has it: a platform that is there, or one of the room's shelves. */
export function surfaceOf(s: SimState, id: number): Surface | undefined {
  if (id >= 0) {
    const p = s.objects.find((o) => o.id === id && o.kind === 'platform' && o.present);
    return p ? { id, mid: p.x, half: PLATFORM_HALF_WIDTH, height: PLATFORM_HEIGHT, ...deepAt(s, p.z) } : undefined;
  }
  // (The air, H3: the fan bot's level, the whole room long, at its height.)
  if (id === AIR) return { id, mid: roomWidth(s) / 2, half: roomWidth(s) / 2, height: AIR_HEIGHT };
  // (A wall spot, H1: a level of its own, as a shelf is, at the wall spots' height. Only the torch goes on one.)
  const spot = wallSpotIndex(id);
  if (spot >= 0) {
    const x = s.wallSpots?.[spot];
    // (RR: on the back wall, at depth 0. HH: or where the room says, at its own depth and height: the Hearth's stone.)
    const at = ROOMS[s.room].wallSpotsAt?.[spot];
    return typeof x === 'number' ? { id, mid: x, half: WALL_SPOT_HALF, height: at?.height ?? WALL_SPOT_HEIGHT, ...deepAt(s, at?.z ?? 0) } : undefined;
  }
  // (HT: a lantern hook, a level of its own as a wall spot is, at its spot and its hang point's height.)
  const hook = hookIndex(id);
  if (hook >= 0) {
    const h = ROOMS[s.room].hooks?.[hook];
    return h ? { id, mid: h.x, half: WALL_SPOT_HALF, height: h.y, ...deepAt(s, h.z) } : undefined;
  }
  // (HH: the room's up-high level is a floor with an area, in place of the high shelf: the Hearth's bedroom deck.)
  const high = ROOMS[s.room].highFloor;
  if (id === HIGH_SHELF && high) {
    const { x0, x1 } = arcSpanX(high, high.cx, high.cz);
    return { id, mid: (x0 + x1) / 2, half: (x1 - x0) / 2, height: high.y0, area: high };
  }
  const piece = shelfPiece(id);
  if (!piece || !s.structure) return undefined;
  const x = s.structure[piece];
  const d = PIECE_DEFS[piece];
  return { id, mid: x, half: d.half, height: d.height, ...deepAt(s, s.structureZ?.[piece]) };
}

/** Put a thing, or a critter's body, on a surface at `x` along it: at the surface's depth, if it has one (RR). */
export function putOnSurface(s: SimState, surface: Surface, o: Spot, x: number, z: number = depthOf(o)): void {
  // (HH: on a floor with an area, anywhere on it: at its own depth, inside the area.)
  if (surface.area) {
    const p = onArea(surface.area, solidsOf(s), x, z);
    o.x = p.x;
    o.z = p.z;
    return;
  }
  o.x = onSurfaceX(s, surface, x);
  if (surface.z !== undefined) o.z = surface.z;
}

/** The piece of structure a shelf's id stands for. */
export function shelfPiece(id: number): PieceName | null {
  return id === HIGH_SHELF ? 'highShelf' : id === LOW_SHELF ? 'lowShelf' : null;
}

/** Where on a surface something can be: along its top, inside the room's walls. */
export function onSurfaceX(s: SimState, surface: Surface, x: number): number {
  return clampRoom(s, Math.min(surface.mid + surface.half, Math.max(surface.mid - surface.half, x)));
}

/** Has a thing rolled off the end of this surface? */
export function offSurface(surface: Surface, x: number): boolean {
  return Math.abs(x - surface.mid) > surface.half;
}

/** Where on a floating platform something can be: along its top, inside the room's walls. */
export function onPlatformX(s: SimState, platform: WorldObject, x: number): number {
  return clampRoom(s, Math.min(platform.x + PLATFORM_HALF_WIDTH, Math.max(platform.x - PLATFORM_HALF_WIDTH, x)));
}

/** The high surface the critter is up on, if it is: the platform, or the high shelf. (Not the ladder: see `onLadder`.) */
export function perchOf(s: SimState, me: Critter): Surface | undefined {
  return me.pet.perch === FLOOR || me.pet.perch === LADDER ? undefined : surfaceOf(s, me.pet.perch);
}

/** Up off the floor: on the platform, on the high shelf or on the ladder (R1). Up there it sees the whole room. */
export function upHigh(me: Critter): boolean {
  return me.pet.perch !== FLOOR;
}

/** How far it stands from the nearer end of the high surface it is up on (FL); no end near at all off it, or on the ladder. */
function edgeGap(s: SimState, me: Critter): number {
  const p = perchOf(s, me);
  // (HH: a floor with an area has rails on every edge: no edge to be near.)
  if (p?.area) return Infinity;
  return p ? Math.min(me.pet.x - onSurfaceX(s, p, -Infinity), onSurfaceX(s, p, Infinity) - me.pet.x) : Infinity;
}

/** Is it by an edge up high (FL): on the platform or the high shelf, within `edgeNear` of an end? The only place it can fall. */
export function atEdge(s: SimState, me: Critter): boolean {
  return edgeGap(s, me) <= me.genome.world.edgeNear;
}

/** Where stepping back from the edge takes it (FL): the nearest spot up there clear of both ends (a narrow one, its middle). */
export function stepBackX(s: SimState, me: Critter): number {
  const p = perchOf(s, me);
  if (!p) return me.pet.x;
  const w = me.genome.world;
  const [left, right] = [onSurfaceX(s, p, -Infinity), onSurfaceX(s, p, Infinity)];
  const clear = Math.min((right - left) / 2, w.edgeNear + w.edgeClear);
  return Math.min(right - clear, Math.max(left + clear, me.pet.x));
}

/** The end of the surface it is nearer: where it goes over (FL), and which way that is. */
export function nearerEnd(s: SimState, me: Critter): { x: number; dir: 1 | -1 } {
  const p = perchOf(s, me);
  if (!p) return { x: me.pet.x, dir: me.pet.facing >= 0 ? 1 : -1 };
  const [left, right] = [onSurfaceX(s, p, -Infinity), onSurfaceX(s, p, Infinity)];
  return me.pet.x - left <= right - me.pet.x ? { x: left, dir: -1 } : { x: right, dir: 1 };
}

export function onLadder(me: Critter): boolean {
  return me.pet.perch === LADDER;
}

/**
 * How high the floor is here: the stoop's height on the stoop (R1), else 0. (RR: in a room with depth the stoop is a
 * patch of the floor, `STOOP_DEPTH_HALF` each way into the room from its middle.)
 */
export function groundAt(s: SimState, x: number, z = 0): number {
  const stoop = stoopAt(s, x, z);
  // (RR: in a room with depth, the top of the bed or the trampoline where one is.)
  if (!(roomDepth(s) > 0)) return stoop;
  let top = stoop;
  for (const o of s.objects) {
    const f = footprintOf(s, o);
    if (f?.top !== undefined && overTop(o, f, x, z)) top = Math.max(top, stoopAt(s, o.x, depthOf(o)) + f.top);
  }
  return top;
}

/** The stoop's height where it is (R1), else 0. */
function stoopAt(s: SimState, x: number, z: number): number {
  if (!s.structure) return 0;
  const d = PIECE_DEFS.stoop;
  if (Math.abs(x - s.structure.stoop) > d.half) return 0;
  if (s.structureZ && Math.abs(z - s.structureZ.stoop) > STOOP_DEPTH_HALF) return 0;
  return d.height;
}

/** How high a thing sits above the floor (R1): its surface's top, or the floor (the stoop) where it is. Not held. */
export function heightOf(s: SimState, o: WorldObject): number {
  // (RR: a stand-on never stands on itself or on another stand-on: only on the stoop.)
  if (o.on === FLOOR) return FOOTPRINTS[o.kind]?.top !== undefined ? stoopAt(s, o.x, depthOf(o)) : groundAt(s, o.x, depthOf(o));
  return surfaceOf(s, o.on)?.height ?? 0;
}

/** A solid thing's footprint (RR): half its size each way, and its top if a critter stands on it. */
export interface Footprint {
  along: number;
  deep: number;
  top?: number;
  box?: boolean;
}

/** Is the spot over a stand-on's top (RR)? The bed's top is a rectangle, so its corners count; the trampoline's is round. */
function overTop(c: Spot, f: Footprint, x: number, z: number): boolean {
  return f.box ? Math.abs(x - c.x) <= f.along && Math.abs(z - depthOf(c)) <= f.deep : insideFootprint(c, f, x, z);
}

/**
 * The bed or the trampoline a thing on the floor is standing on (RR), if it is on one: the one whose top it is at. Never
 * for a stand-on itself.
 */
export function standOnUnder(s: SimState, o: WorldObject): WorldObject | undefined {
  if (o.on !== FLOOR || FOOTPRINTS[o.kind]?.top !== undefined) return undefined;
  let best: WorldObject | undefined;
  let high = -Infinity;
  for (const t of s.objects) {
    const f = footprintOf(s, t);
    if (f?.top === undefined || t === o || !overTop(t, f, o.x, depthOf(o))) continue;
    const top = stoopAt(s, t.x, depthOf(t)) + f.top;
    if (top > high) [best, high] = [t, top];
  }
  return best;
}

/**
 * Is this thing solid on the floor now (RR)? Only in a room with depth, and only while it is in the room, on the floor,
 * and not in your hand or a critter's paws. Its footprint if it is.
 */
export function footprintOf(s: SimState, o: WorldObject): Footprint | undefined {
  // (GF: this room's own size for it, where it has one: the Hearth's big fountain.)
  const f = ROOMS[s.room].footprints?.[o.kind] ?? FOOTPRINTS[o.kind];
  if (!f || !(roomDepth(s) > 0) || !o.present || o.on !== FLOOR || o.id === s.youHold) return undefined;
  if (s.critters.some((c) => c.pet.holding === o.id)) return undefined;
  return f;
}

/** Is the spot inside a footprint (an ellipse round the thing's middle), grown each way by `grow`? */
export function insideFootprint(c: Spot, f: { along: number; deep: number }, x: number, z: number, grow = 0): boolean {
  const u = (x - c.x) / (f.along + grow);
  const v = (z - depthOf(c)) / (f.deep + grow);
  return u * u + v * v < 1;
}

/** Is a thing rolling (RR: along the room, or into it)? */
export function rolling(o: WorldObject): boolean {
  return o.vx !== 0 || (o.vz ?? 0) !== 0;
}

/** It stops rolling (RR: both ways; a room with no depth never had a `vz`). */
export function stopRolling(o: WorldObject): void {
  o.vx = 0;
  if (o.vz !== undefined) delete o.vz;
}

/**
 * Does the ladder reach the high shelf? It does standing under it, or up to `LADDER_LEAN` beyond either end. (RR: and, in
 * a room with depth, no further than that in front of it or behind it.)
 */
export function ladderReaches(s: SimState): boolean {
  // (HH: a ramp is fixed, and always reaches.)
  if (ROOMS[s.room].ramp) return true;
  const shelf = surfaceOf(s, HIGH_SHELF);
  if (!shelf || !s.structure) return false;
  const x = s.structure.ladder;
  if (s.structureZ && Math.abs(s.structureZ.ladder - s.structureZ.highShelf) > LADDER_LEAN) return false;
  return Math.abs(x - shelf.mid) <= shelf.half + LADDER_LEAN;
}

/** Where on the high shelf the ladder comes out: the nearest spot along it to the ladder. */
export function ladderTopX(s: SimState): number {
  return ladderTop(s).x;
}

/** Where it steps off the ladder at the top (R1), or off the ramp onto the high floor (HH), with its depth where it has one. */
export function ladderTop(s: SimState): Spot {
  const ramp = ROOMS[s.room].ramp;
  if (ramp) {
    const top = rampSpot(ramp, rampLength(ramp));
    return { x: top.x, z: top.z };
  }
  const shelf = surfaceOf(s, HIGH_SHELF);
  const x = shelf && s.structure ? onSurfaceX(s, shelf, s.structure.ladder) : 0;
  return shelf?.z !== undefined ? { x, z: shelf.z } : { x };
}

/** Where the foot of the ladder is on the floor (RR: with its depth, in a room that has one). */
export function ladderFoot(s: SimState): Spot {
  // (HH: the ramp's foot, on its middle line.)
  const ramp = ROOMS[s.room].ramp;
  if (ramp) {
    const foot = rampSpot(ramp, 0);
    return { x: foot.x, z: foot.z };
  }
  const x = clampRoom(s, s.structure?.ladder ?? 0);
  return s.structureZ ? { x, z: clampDepth(s, s.structureZ.ladder) } : { x };
}

/**
 * How high it stands right now, from its place (R1): the floor (the stoop) where it is, or the top of what it is up on.
 * On the ladder it is however far it has climbed, which the ladder keeps.
 */
export function settleUp(s: SimState, me: Critter): void {
  if (me.pet.perch === LADDER) return;
  me.pet.up = me.pet.perch === FLOOR ? groundAt(s, me.pet.x, depthOf(me.pet)) : (surfaceOf(s, me.pet.perch)?.height ?? 0);
}

/** The stretch of the room it lives in (its width before R1: see `livedSpan`). */
export function livedSpan(s: SimState): number {
  return ROOMS[s.room].livedSpan;
}

/**
 * A thing in the room as it is when the room is new: on the floor, unless its room says another level (H1: the torch).
 * (RR: `z` is how deep into the room, for a room with depth; left out, it has none.)
 */
export function newObject(id: number, kind: KindName, x: number, on = FLOOR, z?: number): WorldObject {
  const state = KIND_DEFS[kind].states[0] ?? '';
  // (The player's hand is away until the pointer comes over the room.)
  const o: WorldObject = { id, kind, state, cls: classIndexFor(kind, state), x, vx: 0, homeX: x, present: !KIND_DEFS[kind].away, returnsAt: -1, on, catchAt: -1, catchPull: 0 };
  if (z !== undefined) {
    o.z = z;
    o.homeZ = z;
  }
  // (H1, TE6: food and drink carry a temperature. A new bowl is tepid, as the room is.)
  if (kind === 'soup') o.temp = 0.5;
  // (H2b, TE18: and the urn's water, tepid as the fountain's.)
  if (kind === 'urn') o.temp = 0.5;
  // (11/22: the loaf too, as warm as the room; and the cauldron, tepid since HC: it started cold.)
  if (kind === 'bread') o.temp = 0.5;
  if (kind === 'cauldron') o.warmth = 0.5;
  return o;
}

/**
 * The genes the room's own numbers come from (how fast the plant grows, how long the music plays, how many drinks the urn
 * holds): the first critter's. Every critter is born with the same ones (C1a), so it only matters which is asked.
 */
export function worldGenome(s: SimState): Genome {
  return s.critters[0].genome;
}

/** The room's structure as it is when the room is new (R1); none for a room without (the classic room). */
export function newStructure(room: RoomName): Structure | undefined {
  const st = ROOMS[room].structure;
  return st ? { ...st } : undefined;
}

/** How deep each piece of the room's structure is when the room is new (RR); none for a room with no depth. */
export function newStructureZ(room: RoomName): Structure | undefined {
  const st = ROOMS[room].structureZ;
  return st && (ROOMS[room].depth ?? 0) > 0 ? { ...st } : undefined;
}

/** The room's wall spots as they are when the room is new (H1); none for a room without (the classic room). */
export function newWallSpots(room: RoomName): number[] | undefined {
  const w = ROOMS[room].wallSpots;
  return w ? [...w] : undefined;
}

/** No glimmers yet: the doll and the bed ready to pay. */
export function newGlimmer(): SimState['glimmer'] {
  return { dollBedArmed: true, dollBedApartSince: -1, shows: [] };
}

/** The thing of a class this critter can perceive right now, if any: one of the room's things, or the other critter (C1a). */
export function objectOfClass(s: SimState, me: Critter, cls: number): WorldObject | null {
  return thingOfClass(s, me, cls);
}

/** Put a thing in a new state (light the candle, pop the jack-in-the-box). What it looks like to the pet follows. */
export function setState(o: WorldObject, state: string): void {
  o.state = state;
  o.cls = classIndexFor(o.kind, state);
}

export function presentKind(s: SimState, kind: KindName): WorldObject | undefined {
  return s.objects.find((o) => o.kind === kind && o.present);
}

/** Within a critter's reach of each other, and on the same level (both on the floor, or on the same platform). */
export function together(s: SimState, a: WorldObject, b: WorldObject): boolean {
  return a.on === b.on && apart(a, b) <= worldGenome(s).body.reach;
}
