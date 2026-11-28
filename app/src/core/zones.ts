// Place seams (HH6, research/hearth-garden.md section 5): a room can say which place it is (an id and a name), its zones
// (named areas at a level, each roofed or open to the sky), what roofs it (the Hearth's tree crown) and its exits (a spot
// on its edge and the place it leads to). Data only, on the room (`RoomDef.place`), so a new place is content. A room
// without the field is no place, and nothing here changes anything there.
//
// The world, not the place, owns time: there is no clock here. (Pass D1 adds the day and the season on the world, and
// asks `underOpenSky` where the sun and the rain reach.)

import type { Solid } from './solids.ts';
import { insideSolid } from './solids.ts';
import type { Spot } from './place.ts';

/** Which level a spot is at: the ground, the room's high floor (the deck), or on the ramp between. */
export type ZoneLevel = 'ground' | 'high' | 'ramp';

export interface Zone {
  id: string;
  name: string;
  level: ZoneLevel;
  /** Its area seen from above: a round patch, a band round a middle, or none (the rest of its level). */
  area?: Solid;
  /** Roofed (under the tree's crown) or open to the sky, taken as a whole. `underOpenSky` asks spot by spot. */
  sky: 'open' | 'roofed';
}

export interface Exit {
  /** The place it leads to. */
  to: string;
  /** Where on the room's edge it is. */
  at: Spot;
  /** Can a critter go through? (The Hearth's gate is shut for now.) */
  open: boolean;
}

export interface PlaceDef {
  id: string;
  name: string;
  /** In order: a spot is in the first that has it, at its level. */
  zones: readonly Zone[];
  /** What roofs the place, seen from above: round roofs (the tree's crown). Everything else is open to the sky. */
  roofs: readonly { x: number; z: number; r: number }[];
  exits: readonly Exit[];
}

/** The zone a spot is in, at its level (the deck and the playroom are one spot at two levels), if any. */
export function zoneAt(place: PlaceDef, x: number, z: number, level: ZoneLevel): Zone | undefined {
  // (On its very edge counts as in it.)
  return place.zones.find((zone) => zone.level === level && (!zone.area || insideSolid(zone.area, x, z, 1e-6)));
}

/** Is this spot under open sky: no roof over it? (A roof covers every level under it.) */
export function underOpenSky(place: PlaceDef, x: number, z: number): boolean {
  return !place.roofs.some((r) => Math.hypot(x - r.x, z - r.z) < r.r);
}
