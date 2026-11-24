// What a point on the stage is: a thing, a critter, the food, a surface you could put something on (the platform or a
// shelf), a piece of the room's structure you could drag (R1).

import type { Critter, PieceName, SimState } from '../../core/index.ts';
import { CLASSES, HIGH_SHELF, LOW_SHELF, PIECE_DEFS, WALL_SPOT, canGoOnPlatform, canGoOnWall, ladderReaches, wallSpotIndex } from '../../core/index.ts';
import { WALL_SPOT_HEIGHT } from '../../core/index.ts';
import { PLANT_STEM, plantStage } from './garden.ts';
import { FLOOR_Y, PLATFORM_HALF_PX, PLATFORM_TOP, PX_PER_UNIT, TRAMPOLINE_TOP, levelPx, roomToPx, standPx } from './stage.ts';
import { onSourceThing } from './sources.ts';
import { TORCH_HANG, heldLift } from './things.ts';

/**
 * Is this point over a floating platform's top, where a thing dragged there would be put on it? Its id, or null.
 * (Anywhere above its slab, up to a thing's height, counts.)
 */
export function platformAt(s: SimState, px: number, py: number): number | null {
  for (const o of s.objects) {
    if (o.kind !== 'platform' || !o.present) continue;
    if (Math.abs(px - roomToPx(o.x)) <= PLATFORM_HALF_PX + 6 && py > FLOOR_Y - PLATFORM_TOP - 90 && py < FLOOR_Y - PLATFORM_TOP + 22) return o.id;
  }
  return null;
}

/**
 * Is this point over a surface's top, where a thing dragged there would be put on it (R1)? The platform's id, or a
 * shelf (`HIGH_SHELF`, `LOW_SHELF`), or null for the floor. (Above its board, up to a thing's height, counts.)
 */
export function surfaceAt(s: SimState, px: number, py: number, kind?: string): number | null {
  // (H1: the torch can go in a wall spot's ring: anywhere near the bracket counts.)
  if (kind && canGoOnWall(kind as Parameters<typeof canGoOnWall>[0])) {
    const top = FLOOR_Y - levelPx(WALL_SPOT_HEIGHT);
    const spots = s.wallSpots ?? [];
    for (let i = 0; i < spots.length; i++) if (Math.abs(px - roomToPx(spots[i])) <= 40 && py > top - 70 && py < top + 50) return WALL_SPOT - i;
  }
  const platform = platformAt(s, px, py);
  if (platform !== null) return platform;
  if (!s.structure) return null;
  for (const [id, piece] of [[HIGH_SHELF, 'highShelf'], [LOW_SHELF, 'lowShelf']] as const) {
    const d = PIECE_DEFS[piece];
    const top = FLOOR_Y - levelPx(d.height);
    if (Math.abs(px - roomToPx(s.structure[piece])) <= d.half * PX_PER_UNIT + 10 && py > top - 80 && py < top + 16) return id;
  }
  return null;
}

/**
 * Is this point on a piece of the room's structure that can be dragged (R1, RL4): the ladder's rails, a shelf's board
 * or its brackets, the stoop? Which, or null.
 */
export function pieceAt(s: SimState, px: number, py: number): PieceName | null {
  const st = s.structure;
  if (!st) return null;
  const ladderTop = FLOOR_Y - levelPx(PIECE_DEFS.ladder.height) + (ladderReaches(s) ? -4 : 26);
  if (Math.abs(px - roomToPx(st.ladder)) <= 24 && py > ladderTop - 6 && py < FLOOR_Y + 10) return 'ladder';
  for (const piece of ['highShelf', 'lowShelf'] as const) {
    const d = PIECE_DEFS[piece];
    const top = FLOOR_Y - levelPx(d.height);
    if (Math.abs(px - roomToPx(st[piece])) <= d.half * PX_PER_UNIT + 10 && py > top - 4 && py < top + 48) return piece;
  }
  const stoop = PIECE_DEFS.stoop;
  if (Math.abs(px - roomToPx(st.stoop)) <= stoop.half * PX_PER_UNIT + 10 && py > FLOOR_Y - levelPx(stoop.height) - 6 && py < FLOOR_Y + 12) return 'stoop';
  return null;
}

/** Can this thing be put on the platform? (Not the furniture.) */
export function canGoUp(kind: string): boolean {
  return canGoOnPlatform(kind as Parameters<typeof canGoOnPlatform>[0]);
}

/** How much lower the torch hangs on a wall spot (pixels), else 0. */
function hang(on: number): number {
  return wallSpotIndex(on) >= 0 ? TORCH_HANG : 0;
}

/** What did the player click on? */
export function hitTest(
  s: SimState,
  px: number,
  py: number,
):
  | { kind: 'pet'; /** Which critter (C1a). */ who: number }
  | { kind: 'object'; cls: number; id: number; /** Squarely on it (it can be picked up), not a near miss. */ square: boolean }
  | { kind: 'piece'; /** A piece of the room's structure, to drag (R1). */ piece: PieceName }
  | null {
  // 1. A click squarely on a thing means that thing, even if the pet is standing right by it.
  for (const o of s.objects) {
    const dx = Math.abs(px - roomToPx(o.x));
    const name = CLASSES[o.cls];
    // A thing the pet holds is drawn lifted to its mouth; test the click where it is drawn.
    const lift = heldLift(s, o);
    if (!o.present || o.kind === 'hand') continue;
    const y = py + lift;
    const onIt =
      // (H2a: the loaf, the bread box, the fountain and the ice box.)
      onSourceThing(o.kind, dx, y) === true ||
      (name === 'ball' && dx < 30 && y > FLOOR_Y - 50) ||
      (name === 'food' && dx < 46 && y > FLOOR_Y - 55) ||
      (name === 'bed' && dx < 66 && y > FLOOR_Y - 45) ||
      ((name === 'candle' || name === 'lit candle') && dx < 22 && y > FLOOR_Y - 85) ||
      (name === 'jack' && dx < 34 && y > FLOOR_Y - 55) ||
      (name === 'open jack' && dx < 34 && y > FLOOR_Y - 135) ||
      (name === 'doll' && dx < 22 && y > FLOOR_Y - 60) ||
      ((name === 'lamp' || name === 'glowing lamp') && dx < 22 && y > FLOOR_Y - 110) ||
      (name === 'trampoline' && dx < 54 && y > FLOOR_Y - TRAMPOLINE_TOP - 12) ||
      ((name === 'soup' || name === 'empty bowl') && dx < 32 && y > FLOOR_Y - 40) ||
      ((name === 'jambox' || name === 'playing jambox') && dx < 32 && y > FLOOR_Y - 75) ||
      (o.kind === 'plant' && dx < 26 && y > FLOOR_Y - 34 - PLANT_STEM[plantStage(o.state)] - 22) ||
      (o.kind === 'urn' && dx < 22 && y > FLOOR_Y - 58) ||
      // (H2b: the plant's fallen fruit, ripe or overripe, its flies too.)
      (o.kind === 'fruit' && dx < 24 && y > FLOOR_Y - 50) ||
      // (TE: a leaf or the picked flower.)
      ((o.kind === 'leaf' || o.kind === 'flower') && dx < 22 && y > FLOOR_Y - 34) ||
      // (H1. On a wall spot the torch hangs a little lower.)
      (o.kind === 'torch' && dx < 18 && y > FLOOR_Y - 96 + hang(o.on) && y < FLOOR_Y + 12 + hang(o.on)) ||
      (o.kind === 'cauldron' && dx < 42 && y > FLOOR_Y - 72) ||
      // (H3: the fan bot, in the air: only where it is drawn.)
      (o.kind === 'fan' && dx < 30 && y > FLOOR_Y - 58 && y < FLOOR_Y + 2) ||
      // (Up in the air; not where the pet stands on it.)
      (name === 'platform' && dx < PLATFORM_HALF_PX + 10 && py > FLOOR_Y - PLATFORM_TOP && py < FLOOR_Y - PLATFORM_TOP + 34);
    // (A thing up on the platform, or a shelf: only where it is drawn, not the whole column under it.)
    if (onIt && (lift >= PLATFORM_TOP || (o.on !== -1 && lift > 0)) && y > FLOOR_Y + 12 + hang(o.on)) continue;
    if (onIt) return { kind: 'object', cls: o.cls, id: o.id, square: true };
  }
  // 2. Otherwise a click on a critter is a tap ("this is about you"): the nearest one, if two overlap. (Not once it has
  // died.)
  const tapped = critterAt(s, px, py, 58, 130, 30);
  if (tapped) return { kind: 'pet', who: tapped.id };
  // 2b. Otherwise a piece of the room's structure, to drag about (R1).
  const piece = pieceAt(s, px, py);
  if (piece) return { kind: 'piece', piece };
  // 3. Otherwise a near miss still counts as pointing at the nearest thing.
  let best: { cls: number; id: number; dist: number } | null = null;
  for (const o of s.objects) {
    // (The platform, and what is on it or on a shelf, are up off the floor: only a click on them counts.)
    if (!o.present || o.kind === 'hand' || o.kind === 'platform' || o.on !== -1) continue;
    const reach = CLASSES[o.cls] === 'bed' ? 80 : 40;
    const dist = Math.abs(px - roomToPx(o.x));
    if (dist < reach && py > FLOOR_Y - 120 && (!best || dist < best.dist)) best = { cls: o.cls, id: o.id, dist };
  }
  return best ? { kind: 'object', cls: best.cls, id: best.id, square: false } : null;
}

/** The critter close enough to this point to count as holding something up to it (the nearest), if any: its id. */
export function nearPet(s: SimState, px: number, py: number): number | null {
  return critterAt(s, px, py, 90, 170, 40)?.id ?? null;
}

/** Is this point on a critter's body (where it is drawn, up on the platform if it is)? */
export function onPet(s: SimState, px: number, py: number): boolean {
  return critterAt(s, px, py, 50, 125, 20) !== null;
}

/** The living critter nearest this point, within `half` pixels either side and from `above` over the floor to `below` under it. */
function critterAt(s: SimState, px: number, py: number, half: number, above: number, below: number): Critter | null {
  let best: Critter | null = null;
  let bestD = Infinity;
  for (const me of s.critters) {
    if (me.pet.dead) continue;
    const up = me.pet.perch >= 0 ? PLATFORM_TOP : standPx(me);
    const d = Math.abs(px - roomToPx(me.pet.x));
    if (d < half && py + up > FLOOR_Y - above && py + up < FLOOR_Y + below && d < bestD) {
      best = me;
      bestD = d;
    }
  }
  return best;
}

/**
 * (H2a) Is this point over the ice box, where a thing dragged there would be put in it? Its id, or null. (A little wider
 * than the ice box, and above it as high as a thing held over it.)
 */
export function iceboxAt(s: SimState, px: number, py: number): number | null {
  const icebox = s.objects.find((o) => o.kind === 'icebox' && o.present);
  if (!icebox) return null;
  const y = py + heldLift(s, icebox);
  return Math.abs(px - roomToPx(icebox.x)) < 40 && y > FLOOR_Y - 100 && y < FLOOR_Y + 16 ? icebox.id : null;
}

/** Is this point on the fruit (not just its plate), so it can be picked up? */
export function onFood(s: SimState, px: number, py: number): boolean {
  const food = s.objects.find((o) => CLASSES[o.cls] === 'food' && o.present);
  if (!food) return false;
  return Math.abs(px - roomToPx(food.x)) < 46 && py > FLOOR_Y - 60 && py < FLOOR_Y + 20;
}
