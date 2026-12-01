// The Garden's spots (passes GA and GB, research/hearth-garden.md section 3, research/ga-gb-rules.md): the beds, the
// mound, the bench, the pots and the basket, in the rules' own room units. Shared by the game (the Hearth takes in the
// Garden: world.ts `ROOMS.hearth`) and the mock-up (mock3d/layout.ts re-exports all of it), the way core/hearth.ts is.
// Nothing here draws.
//
// x runs 0 to 252, left to right as seen from the front. z runs from the Hearth's back wall (0) toward the front hedge
// (319): the Hearth is z 0 to 169 (its fence), the Garden 169 to 319. (The Garden's spots were first written at the first
// mock-up's size, a Hearth 180 wide and 120 deep; `gx` and `gz` map them into the room now.)

import { FENCE } from './hearth.ts';

/** The Garden's depth, from the fence back to the front hedge. */
const GARDEN_DEPTH = 150;
/** The whole place: the Hearth and the Garden behind its fence. */
export const PLACE = { width: 252, depth: FENCE.z + GARDEN_DEPTH, hearthDepth: FENCE.z } as const;

/** The first mock-up's size (a Hearth 180 wide and 120 deep, then the Garden), which the Garden's spots are written at. */
const OLD = { width: 180, hearthDepth: 120 } as const;
const STRETCH = PLACE.width / OLD.width;
/** A Garden x written at the first size, in the room now (wider by the Hearth's 1.4). */
export const gx = (x: number): number => x * STRETCH;
/** A Garden z written at the first size, in the room now (behind the fence instead of the old 120). */
export const gz = (z: number): number => z + (PLACE.hearthDepth - OLD.hearthDepth);

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}
/** A Garden rect written at the first size, in the room now. */
export const gRect = (x0: number, x1: number, z0: number, z1: number): Rect => ({ x0: gx(x0), x1: gx(x1), z0: gz(z0), z1: gz(z1) });
/** Is this spot inside the rect (its edge counts)? */
export function inRect(r: Rect, x: number, z: number): boolean {
  return x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
}

export const GARDEN = { z0: FENCE.z, z1: PLACE.depth } as const;
/** Stepping stones from the porch step down the middle to the gate, 16 wide, centred on the fence's gate. */
export const PATH = { x0: FENCE.gate.x - 8, x1: FENCE.gate.x + 8, z0: gz(124), z1: gz(266) } as const;
/** The gate in the front hedge: the future way out to the rest of Hearthstead, shut for now. */
export const GATE = { x: FENCE.gate.x, z: PLACE.depth, wide: 20 } as const;
export const HEDGE = { high: 7, thick: 4 } as const;
/** The mock-up's Garden fountain (look only: the game's fountain is in the pantry, and the page leaves this one out). */
export const FOUNTAIN = { x: gx(66), z: gz(134) } as const;
/** Where the watering can starts (GA): by the porch step, on the left. */
export const WATERING_CAN = { x: gx(54), z: gz(132) } as const;
/** Potting bench, with three pots on it and the basket beside it. */
export const BENCH = { ...gRect(108, 134, 126, 134), y: 8 } as const;
/**
 * HT (Rob, 11/29): the bench is a seat. A critter rests on its free end, the left one (toward the stepping stones), while
 * the pots stay on it: this spot, on its top, 1 in from that end. (The left pot stands 8.4 in from that end.)
 */
export const BENCH_SEAT = { x: BENCH.x0 + 1, z: (BENCH.z0 + BENCH.z1) / 2 } as const;
/** The pots on the bench. `flower` is what the mock-up shows in each (the game's pots start empty). */
export const POTS: readonly { x: number; z: number; flower: 'none' | 'rose' | 'dayflower' }[] = [
  // (HT slice 2: each 2 to the right, and the seat at the bench's very end, so a critter sitting there (4 each side of its
  // middle) clears the left pot (3 round): 7.4 apart. Were 112, 121, 130.)
  { x: gx(114), z: gz(130), flower: 'none' },
  { x: gx(123), z: gz(130), flower: 'rose' },
  { x: gx(132), z: gz(130), flower: 'dayflower' },
];
export const BASKET = { x: gx(142), z: gz(132) } as const;

export const FLOWER_GARDEN: Rect = gRect(4, 78, 142, 222);
export const DATULIP_BED: Rect = gRect(28, 66, 150, 172);
export const VINE_GARDEN: Rect = gRect(104, 176, 142, 196);
/** One long trellis, its posts and arches along x, the tomatoes growing up it. */
export const TRELLIS = { x0: gx(108), x1: gx(174), z: gz(150), high: 24 } as const;
export const FARM: Rect = gRect(104, 176, 206, 266);
/** The apple tree: trunk and round canopy. Some apples hang low enough for a critter (below about 18). */
export const APPLE_TREE = { x: gx(40), z: gz(238), trunk: 5, canopy: 26, canopyY: 40 } as const;
export const HIVE = { x: gx(12), z: gz(256), stool: 7 } as const;
/** The shuffle bugs' mound, at the farm's far corner. */
export const MOUND = { x: gx(114), z: gz(260) } as const;
/** On top of the crown, where a camera from above sees it (inside the crown it would be hidden). */
export const NEST = { x: gx(40), z: gz(238), y: 64 } as const;
/**
 * HT slice 4: the honey jar's first spot, beside the hive (the mock-up's, mock3d/layout.ts), and the hive's entrance height
 * (on its stool), where a bee goes in and out. HT slice 5 (the page check): 12 forward of the mock-up's gz(262), off
 * the back hedge that hid it from the usual camera, toward the Garden; still 12.7 from the hive, within its `fillWithin`.
 */
export const HONEY_JAR_SPOT = { x: gx(20), z: gz(250) } as const;
export const HIVE_DOOR_UP = HIVE.stool + 3;
/**
 * HT slice 4: the warb feeder hangs on the fence near the Hearth, on the Hearth's side, left of the gate (my pick: by the
 * path, in sight of the fire's floor, clear of the gate's swing). `hook` is how high its hook is: the feeder hangs `drop`
 * (mock3d's FEEDER.drop, 7.2) below it, its mouth in a critter's reach from the floor (core/hearth.ts `HOOK_REACH`, 14).
 */
export const FEEDER_SPOT = { x: FENCE.gate.x - 26, z: FENCE.z - 2, hook: 14, drop: 7.2 } as const;

/**
 * The Garden's soil (GA, SP2): the beds a plant can take root in. The flower garden (dayflowers along the left hedge), the
 * vine garden (tomatoes on the trellis) and the farm's rows. Never the path, the lawn or the Hearth's floor.
 */
export const BEDS: readonly { id: string; name: string; rect: Rect }[] = [
  { id: 'flowers', name: 'the flower garden', rect: FLOWER_GARDEN },
  { id: 'vines', name: 'the vine garden', rect: VINE_GARDEN },
  { id: 'farm', name: 'the farm', rect: FARM },
];

/** The bed a spot is in, if any. */
export function bedAt(x: number, z: number): (typeof BEDS)[number] | undefined {
  return BEDS.find((b) => inRect(b.rect, x, z));
}
