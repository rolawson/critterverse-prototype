// Animals (GB, research/ga-gb-rules.md sections 2, 3 and 8). Step 1 of GA and GB: the frame only; the animals come next.

import type { Critter, SimState, WorldObject } from '../types.ts';
import { retire } from './state.ts';

/** Push the mound (you, or a critter's id): a few pushes flatten it (RP8; GB, next). */
export function pushMound(_s: SimState, _by: 'you' | number): void {}

/** A critter touched a living thing that answers by itself (GB, next). */
export function touchedLiving(_s: SimState, _me: Critter, _o: WorldObject): void {}

/** A critter ate a living thing up: back to its pool. */
export function eatenByCritter(s: SimState, _me: Critter, o: WorldObject): void {
  retire(s, o);
}

/** The animals' part of a tick (GB, next). */
export function tickAnimals(_s: SimState): void {}
