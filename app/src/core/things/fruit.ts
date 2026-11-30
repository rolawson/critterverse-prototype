// The plant's fruit (H2b, 11/21; Rob's TE14, on HQ's defaults; the numbers are the genome's `world.fruit*`). After the
// flower, the plant grows a fruit, then a second; one falls, then the other, and the flower goes; then it is a bud again
// and flowers again (HQ's default for "after stage 9"). A fallen fruit is ripe for a while, then overripe (wrinkled, dark,
// smelly: a different sight to the critter, so it can learn "no" for it), then gone. Things come from somewhere (X3):
// nothing brings a fruit back but the plant.
//
// There are two fruit in the full room, always the same two things, away until the plant drops them (the loaf's pattern:
// things/bread.ts). Eating one, or its going, puts it away again, ready for the plant's next fruit.

import { homeHere } from '../movement.ts';
import type { Critter, SimEvent, SimState, WorldObject } from '../types.ts';
import { TICK_HZ } from '../types.ts';
import type { Genome } from '../genome.ts';
import { FLOOR, FRUIT_STAGES, PLANT_STAGES } from '../world.ts';
import { clampRoom, onSurfaceX, putOnSurface, setState, surfaceOf, worldGenome, setDepth } from '../room.ts';
import { catchEye } from '../sight.ts';
import { agesNow, inIcebox } from './icebox.ts';

/**
 * Does the plant grow right now? Rob: only by day. There is no day and night until D1, so for now it is always day.
 * (D1: read the time of day here; the plant's growing and fruiting both wait on it.)
 */
export function growsNow(s: SimState): boolean {
  // (HT slice 3: night is `s.night`, which slice 5's button sets; nothing sets it yet, so this is always day.)
  return !s.night;
}

/**
 * HT slice 3: is it night (the sky's)? `growsNow`'s other side: the datulip grows only by moonlight and opens at night.
 * Always day until slice 5's button (a test sets `s.night` to try night).
 */
export function nightNow(s: SimState): boolean {
  return !growsNow(s);
}

/**
 * The stage after this one, from the flower on (H2b): the flower, then one fruit, two, one left (the first fell), spent
 * (the other fell and the flower went), and from spent back to the bud. Null before the flower (the plant's own growing).
 */
export function afterFlower(state: string): string | null {
  if (state === 'flower') return FRUIT_STAGES[0];
  const j = (FRUIT_STAGES as readonly string[]).indexOf(state);
  if (j < 0) return null;
  return j < FRUIT_STAGES.length - 1 ? FRUIT_STAGES[j + 1] : PLANT_STAGES[3];
}

/** Seconds of plain growth from this stage to the next, from the flower on (index 0: flower to one fruit). */
export function fruitStepSec(g: Genome, state: string): number {
  const k = state === 'flower' ? 0 : (FRUIT_STAGES as readonly string[]).indexOf(state) + 1;
  return g.world.fruitStageSec[k] ?? 60;
}

/** The room's fruit (both, on the plant or off it). */
export function fruitsOf(s: SimState): WorldObject[] {
  return s.objects.filter((o) => o.kind === 'fruit');
}

/** A fruit that is off the plant: on the floor, held, or in the ice box. */
export function fallen(o: WorldObject): boolean {
  return typeof o.fellAt === 'number';
}

/**
 * The plant drops a fruit beside its pot (`side` +1 to its right, -1 to its left), ripe. It catches the eye as it falls.
 * If both fruit are still off the plant (one kept in the ice box, say), there is none to drop: that fruit is lost.
 */
export function dropFruit(s: SimState, plant: WorldObject, side: number, ev: SimEvent[]): void {
  const fruit = fruitsOf(s).find((o) => !fallen(o) && !o.present && !inIcebox(s, o.id));
  if (!fruit) return;
  const w = worldGenome(s).world;
  const surface = plant.on !== FLOOR ? surfaceOf(s, plant.on) : undefined;
  const x = plant.x + side * w.fruitFallSide;
  fruit.x = surface ? onSurfaceX(s, surface, x) : clampRoom(s, x);
  fruit.on = surface ? surface.id : FLOOR;
  setDepth(s, fruit, plant.z);
  // (HH: on a floor with an area, inside it.)
  if (surface?.area) putOnSurface(s, surface, fruit, fruit.x);
  homeHere(fruit);
  fruit.vx = 0;
  fruit.present = true;
  fruit.returnsAt = -1;
  fruit.fellAt = s.tick;
  setState(fruit, 'ripe');
  catchEye(s, fruit, w.fillCatch);
  ev.push({ type: 'fruit', tick: s.tick, what: 'fell' });
}

/** A fruit put away again, ready for the plant's next: eaten, or gone. Out of every paw, your hand and the ice box. */
export function putAway(s: SimState, o: WorldObject): void {
  for (const c of s.critters) if (c.pet.holding === o.id) c.pet.holding = -1;
  if (s.youHold === o.id) s.youHold = -1;
  if (s.icebox) s.icebox = s.icebox.filter((id) => id !== o.id);
  delete o.chill;
  delete o.graceUntil;
  o.present = false;
  o.vx = 0;
  o.on = FLOOR;
  o.returnsAt = -1;
  delete o.fellAt;
  setState(o, 'ripe');
}

/** It ate the fruit (ripe or overripe): it is gone. */
export function eatFruit(s: SimState, me: Critter, o: WorldObject): void {
  if (me.pet.holding === o.id) me.pet.holding = -1;
  putAway(s, o);
}

/**
 * One tick of the fallen fruit, wherever it is (on the floor, held, or in the ice box, which keeps it out of sight but not
 * from ripening): ripe for `fruitRipeSec`, then overripe for `fruitRotSec`, then rotten for `fruitRottenSec` (GF step C),
 * then gone.
 */
export function tickFruit(s: SimState, ev: SimEvent[]): void {
  const w = worldGenome(s).world;
  for (const o of s.objects) {
    if (o.kind !== 'fruit' || !fallen(o)) continue;
    // (In the ice box switched on, and in its grace once out (HT), its clock stands still: the tick it fell moves on with the
    // clock, so its age stands still.)
    if (!agesNow(s, o)) {
      if (o.fellAt! < s.tick) o.fellAt! += 1;
      continue;
    }
    const age = (s.tick - o.fellAt!) / TICK_HZ;
    if (age >= w.fruitRipeSec + w.fruitRotSec + w.fruitRottenSec) {
      putAway(s, o);
      ev.push({ type: 'fruit', tick: s.tick, what: 'gone' });
    } else if (age >= w.fruitRipeSec + w.fruitRotSec) {
      if (o.state !== 'rotten') {
        setState(o, 'rotten');
        ev.push({ type: 'fruit', tick: s.tick, what: 'rotten' });
      }
    } else if (age >= w.fruitRipeSec && o.state !== 'overripe') {
      setState(o, 'overripe');
      ev.push({ type: 'fruit', tick: s.tick, what: 'overripe' });
    }
  }
}
