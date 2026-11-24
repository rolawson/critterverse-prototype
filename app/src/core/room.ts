// The room as every part of the sim sees it: how wide it is, where its walls and the platform are, making a thing and
// changing what state it is in, and finding a thing by what the pet sees it as.

import type { Genome } from './genome.ts';
import { thingOfClass } from './others.ts';
import type { Critter, KindName, RoomName, SimState, WorldObject } from './types.ts';
import type { PieceName, Structure } from './world.ts';
import { AIR, AIR_HEIGHT, FLOOR, HIGH_SHELF, KIND_DEFS, LADDER, LADDER_LEAN, LOW_SHELF, PIECE_DEFS, PLATFORM_HALF_WIDTH, PLATFORM_HEIGHT, ROOMS, WALL_SPOT_HALF, WALL_SPOT_HEIGHT, classIndexFor, ROOM_MARGIN, wallSpotIndex } from './world.ts';

/** How wide its room is, in room units. */
export function roomWidth(s: SimState): number {
  return ROOMS[s.room].width;
}

export function clampRoom(s: SimState, x: number): number {
  return Math.min(roomWidth(s) - ROOM_MARGIN, Math.max(ROOM_MARGIN, x));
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
}

/** The surface with this id, if the room has it: a platform that is there, or one of the room's shelves. */
export function surfaceOf(s: SimState, id: number): Surface | undefined {
  if (id >= 0) {
    const p = s.objects.find((o) => o.id === id && o.kind === 'platform' && o.present);
    return p ? { id, mid: p.x, half: PLATFORM_HALF_WIDTH, height: PLATFORM_HEIGHT } : undefined;
  }
  // (The air, H3: the fan bot's level, the whole room long, at its height.)
  if (id === AIR) return { id, mid: roomWidth(s) / 2, half: roomWidth(s) / 2, height: AIR_HEIGHT };
  // (A wall spot, H1: a level of its own, as a shelf is, at the wall spots' height. Only the torch goes on one.)
  const spot = wallSpotIndex(id);
  if (spot >= 0) {
    const x = s.wallSpots?.[spot];
    return typeof x === 'number' ? { id, mid: x, half: WALL_SPOT_HALF, height: WALL_SPOT_HEIGHT } : undefined;
  }
  const piece = shelfPiece(id);
  if (!piece || !s.structure) return undefined;
  const x = s.structure[piece];
  const d = PIECE_DEFS[piece];
  return { id, mid: x, half: d.half, height: d.height };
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

/** How high the floor is here: the stoop's height on the stoop (R1), else 0. */
export function groundAt(s: SimState, x: number): number {
  if (!s.structure) return 0;
  const d = PIECE_DEFS.stoop;
  return Math.abs(x - s.structure.stoop) <= d.half ? d.height : 0;
}

/** How high a thing sits above the floor (R1): its surface's top, or the floor (the stoop) where it is. Not held. */
export function heightOf(s: SimState, o: WorldObject): number {
  if (o.on === FLOOR) return groundAt(s, o.x);
  return surfaceOf(s, o.on)?.height ?? 0;
}

/** Does the ladder reach the high shelf? It does standing under it, or up to `LADDER_LEAN` beyond either end. */
export function ladderReaches(s: SimState): boolean {
  const shelf = surfaceOf(s, HIGH_SHELF);
  if (!shelf || !s.structure) return false;
  const x = s.structure.ladder;
  return Math.abs(x - shelf.mid) <= shelf.half + LADDER_LEAN;
}

/** Where on the high shelf the ladder comes out: the nearest spot along it to the ladder. */
export function ladderTopX(s: SimState): number {
  const shelf = surfaceOf(s, HIGH_SHELF);
  return shelf && s.structure ? onSurfaceX(s, shelf, s.structure.ladder) : 0;
}

/**
 * How high it stands right now, from its place (R1): the floor (the stoop) where it is, or the top of what it is up on.
 * On the ladder it is however far it has climbed, which the ladder keeps.
 */
export function settleUp(s: SimState, me: Critter): void {
  if (me.pet.perch === LADDER) return;
  me.pet.up = me.pet.perch === FLOOR ? groundAt(s, me.pet.x) : (surfaceOf(s, me.pet.perch)?.height ?? 0);
}

/** The stretch of the room it lives in (its width before R1: see `livedSpan`). */
export function livedSpan(s: SimState): number {
  return ROOMS[s.room].livedSpan;
}

/** A thing in the room as it is when the room is new: on the floor, unless its room says another level (H1: the torch). */
export function newObject(id: number, kind: KindName, x: number, on = FLOOR): WorldObject {
  const state = KIND_DEFS[kind].states[0] ?? '';
  // (The player's hand is away until the pointer comes over the room.)
  const o: WorldObject = { id, kind, state, cls: classIndexFor(kind, state), x, vx: 0, homeX: x, present: !KIND_DEFS[kind].away, returnsAt: -1, on, catchAt: -1, catchPull: 0 };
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
  return a.on === b.on && Math.abs(a.x - b.x) <= worldGenome(s).body.reach;
}
