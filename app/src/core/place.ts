// Where something is on the floor (RR, the roaming room): a spot along the room (`x`) and how deep into it (`z`: 0 at the
// back wall, growing toward the front). Depth belongs to the room. A room with no depth (the classic and the full room)
// never writes a `z`, so there every spot is at depth 0 and "how far apart on the floor" is exactly "how far apart along
// the room", as it was before RR: the flat game, its tests and its measured balance don't change.
//
// The one rule for the rules: never ask how far apart two things are by `x` alone. Ask `apart`.

/** A spot on the floor. A missing `z` is depth 0. (A thing, a critter's body and a caution's source are all one.) */
export interface Spot {
  x: number;
  z?: number;
}

/** How deep into the room it is: 0 in a room with no depth. */
export function depthOf(p: Spot): number {
  return p.z ?? 0;
}

/** How long a step of `dx` along the room and `dz` into it is. At no depth, exactly `|dx|`. */
export function span(dx: number, dz: number): number {
  return dz === 0 ? Math.abs(dx) : Math.hypot(dx, dz);
}

/** How far apart two spots are on the floor. In a room with no depth, exactly how far apart they are along it. */
export function apart(a: Spot, b: Spot): number {
  return span(a.x - b.x, depthOf(a) - depthOf(b));
}

/** How far a spot is from a place given as two numbers. */
export function apartFrom(a: Spot, x: number, z = 0): number {
  return span(a.x - x, depthOf(a) - z);
}

/**
 * Which way `to` is from `from`, as a step one unit long. Standing on the very spot, it is along the room to the right,
 * as "which side" always was (`dx >= 0 ? 1 : -1`). At no depth it is exactly (1, 0) or (-1, 0).
 */
export function toward(from: Spot, to: Spot): { x: number; z: number } {
  const dx = to.x - from.x;
  const dz = depthOf(to) - depthOf(from);
  if (dz === 0) return { x: dx >= 0 ? 1 : -1, z: 0 };
  const d = Math.hypot(dx, dz);
  return { x: dx / d, z: dz / d };
}

/** The same spot, as plain numbers: its `z` only if it has one, so a room with no depth still writes none. */
export function spotOf(p: Spot): Spot {
  return p.z === undefined ? { x: p.x } : { x: p.x, z: p.z };
}
