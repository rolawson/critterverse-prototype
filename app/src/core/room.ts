// The room as every part of the sim sees it: how wide it is, where its walls and the platform are, making a thing and
// changing what state it is in, and finding a thing by what the pet sees it as.

import type { Genome } from './genome.ts';
import { thingOfClass } from './others.ts';
import type { Critter, KindName, SimState, WorldObject } from './types.ts';
import { KIND_DEFS, PLATFORM_HALF_WIDTH, ROOMS, classIndexFor, ROOM_MARGIN } from './world.ts';

/** How wide its room is, in room units. */
export function roomWidth(s: SimState): number {
  return ROOMS[s.room].width;
}

export function clampRoom(s: SimState, x: number): number {
  return Math.min(roomWidth(s) - ROOM_MARGIN, Math.max(ROOM_MARGIN, x));
}

/** Where on a floating platform something can be: along its top, inside the room's walls. */
export function onPlatformX(s: SimState, platform: WorldObject, x: number): number {
  return clampRoom(s, Math.min(platform.x + PLATFORM_HALF_WIDTH, Math.max(platform.x - PLATFORM_HALF_WIDTH, x)));
}

/** The platform the pet is up on, if it is. */
export function perchOf(s: SimState, me: Critter): WorldObject | undefined {
  return me.pet.perch >= 0 ? s.objects.find((o) => o.id === me.pet.perch && o.present) : undefined;
}

/** A thing in the room as it is when the room is new. */
export function newObject(id: number, kind: KindName, x: number): WorldObject {
  const state = KIND_DEFS[kind].states[0] ?? '';
  // (The player's hand is away until the pointer comes over the room.)
  return { id, kind, state, cls: classIndexFor(kind, state), x, vx: 0, homeX: x, present: !KIND_DEFS[kind].away, returnsAt: -1, on: -1, catchAt: -1, catchPull: 0 };
}

/**
 * The genes the room's own numbers come from (how fast the plant grows, how long the music plays, how many drinks the urn
 * holds): the first critter's. Every critter is born with the same ones (C1a), so it only matters which is asked.
 */
export function worldGenome(s: SimState): Genome {
  return s.critters[0].genome;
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
