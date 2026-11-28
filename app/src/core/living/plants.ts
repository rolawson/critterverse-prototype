// Plants (GA, research/ga-gb-rules.md sections 4 to 7). Step 1 of GA and GB: the frame only; the growing comes next.

import type { SimState, WorldObject } from '../types.ts';
import { noteLiving } from './state.ts';

/** Pick a fruit or a part off its plant (by you, or a critter's id). */
export function pickOff(s: SimState, o: WorldObject, by: 'you' | number, _place = true): void {
  if (!o.life || o.life.stem === undefined) return;
  o.life.stem = undefined;
  noteLiving(s, o, 'picked', by);
}

/** Pour the full watering can on a spot (GA, next). */
export function pour(_s: SimState, _can: WorldObject, _x: number, _z: number, _by: 'you' | number): void {}

/** The plants' part of a tick (GA, next). */
export function tickPlants(_s: SimState, _ticks = 1): void {}
