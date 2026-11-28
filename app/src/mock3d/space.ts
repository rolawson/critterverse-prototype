// The mock-up's shared pieces: room units to units here, and the hooks the page uses for night and the roof.
// (Same scale as the game's 3D room, view3d/room3d.ts: a room unit is PX_PER_UNIT / 50 units, so the game's own
// thing shapes from view3d/things3d.ts fit without scaling.)

import { Vector3 } from 'three';
import type { Object3D } from 'three';
import { PX_PER_UNIT } from '../view/render/stage.ts';
import { PLACE } from './layout.ts';

/** A room unit in units here (about 0.172). */
export const RU = PX_PER_UNIT / 50;

/** A spot in room units (x along, z from the back wall toward the front, y up) as a point here. The place is centred on x. */
export function at(x: number, z: number, y = 0): Vector3 {
  return new Vector3((x - PLACE.width / 2) * RU, y * RU, z * RU);
}

/** Put an object at a spot in room units. */
export function place(o: Object3D, x: number, z: number, y = 0): Object3D {
  o.position.copy(at(x, z, y));
  return o;
}

/** Called with true at night and false by day. A builder adds its own (a fire's light, a lit window). */
export const nightHooks: ((night: boolean) => void)[] = [];

/** Roof pieces: the page hides them when the roof is cut away. */
export const roofs: Object3D[] = [];

/** Things that should fade when they stand between the camera and the middle of the view (tall plants, the tree). */
export const tall: Object3D[] = [];
