// What a point on the stage is: a thing, a critter, the food, a platform you could put something on.

import type { Critter, SimState } from '../../core/index.ts';
import { CLASSES, canGoOnPlatform } from '../../core/index.ts';
import { PLANT_STEM, plantStage } from './garden.ts';
import { FLOOR_Y, PLATFORM_HALF_PX, PLATFORM_TOP, TRAMPOLINE_TOP, roomToPx } from './stage.ts';
import { heldLift } from './things.ts';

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

/** Can this thing be put on the platform? (Not the furniture.) */
export function canGoUp(kind: string): boolean {
  return canGoOnPlatform(kind as Parameters<typeof canGoOnPlatform>[0]);
}

/** What did the player click on? */
export function hitTest(
  s: SimState,
  px: number,
  py: number,
): { kind: 'pet'; /** Which critter (C1a). */ who: number } | { kind: 'object'; cls: number; id: number; /** Squarely on it (it can be picked up), not a near miss. */ square: boolean } | null {
  // 1. A click squarely on a thing means that thing, even if the pet is standing right by it.
  for (const o of s.objects) {
    const dx = Math.abs(px - roomToPx(o.x));
    const name = CLASSES[o.cls];
    // A thing the pet holds is drawn lifted to its mouth; test the click where it is drawn.
    const lift = heldLift(s, o);
    if (!o.present || o.kind === 'hand') continue;
    const y = py + lift;
    const onIt =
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
      // (Up in the air; not where the pet stands on it.)
      (name === 'platform' && dx < PLATFORM_HALF_PX + 10 && py > FLOOR_Y - PLATFORM_TOP && py < FLOOR_Y - PLATFORM_TOP + 34);
    // (A thing up on the platform: only where it is drawn, not the whole column under it.)
    if (onIt && lift >= PLATFORM_TOP && y > FLOOR_Y + 12) continue;
    if (onIt) return { kind: 'object', cls: o.cls, id: o.id, square: true };
  }
  // 2. Otherwise a click on a critter is a tap ("this is about you"): the nearest one, if two overlap. (Not once it has
  // died.)
  const tapped = critterAt(s, px, py, 58, 130, 30);
  if (tapped) return { kind: 'pet', who: tapped.id };
  // 3. Otherwise a near miss still counts as pointing at the nearest thing.
  let best: { cls: number; id: number; dist: number } | null = null;
  for (const o of s.objects) {
    // (The platform, and what is on it, are up in the air: only a click on them counts.)
    if (!o.present || o.kind === 'hand' || o.kind === 'platform' || o.on >= 0) continue;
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
    const up = me.pet.perch >= 0 ? PLATFORM_TOP : 0;
    const d = Math.abs(px - roomToPx(me.pet.x));
    if (d < half && py + up > FLOOR_Y - above && py + up < FLOOR_Y + below && d < bestD) {
      best = me;
      bestD = d;
    }
  }
  return best;
}

/** Is this point on the fruit (not just its plate), so it can be picked up? */
export function onFood(s: SimState, px: number, py: number): boolean {
  const food = s.objects.find((o) => CLASSES[o.cls] === 'food' && o.present);
  if (!food) return false;
  return Math.abs(px - roomToPx(food.x)) < 46 && py > FLOOR_Y - 60 && py < FLOOR_Y + 20;
}
