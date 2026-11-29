// Solid ground pieces (HH): parts of a room, not things, that a critter on the ground walks round and a dropped or
// rolling thing never comes to rest inside: the Hearth's fire ring, the tree trunk, the standing stones and the band of
// the ramp. Room data (`RoomDef.solids`), so the next place just lists its own. A room without the field has none, and
// nothing here changes anything there.

import type { Spot } from './place.ts';
import { depthOf } from './place.ts';

/** A round piece (a stone, the trunk, the fire ring, a post), or a band round a middle (a ramp on poles, too low to walk under). */
export type Solid =
  | {
      shape: 'round'; x: number; z: number; r: number; /** Also solid up on the room's high floor (the trunk, through the deck). */ high?: boolean;
      /** Kinds of thing that stand inside it, at its middle (the fire ring holds the cauldron): put down inside, one goes there. */
      holds?: readonly string[];
    }
  | { shape: 'band'; cx: number; cz: number; /** Degrees, as core/hearth.ts. */ from: number; to: number; r0: number; r1: number; high?: boolean }
  /** GA: a rectangle seen from above, x0 to x1 and z0 to z1 (a Garden bed, as a zone's area). */
  | { shape: 'rect'; x0: number; x1: number; z0: number; z1: number; high?: boolean };

/** Which level a walk is on: the ground, or the room's high floor (the deck). */
export type SolidLevel = 'ground' | 'high';

const D2R = Math.PI / 180;

/** How far round a band a spot's angle is: 0 at its start, 1 at its end, outside that beyond either end. */
function bandAlong(b: Extract<Solid, { shape: 'band' }>, x: number, z: number): number {
  const span = b.to - b.from;
  let d = (Math.atan2(z - b.cz, x - b.cx) / D2R) - b.from;
  const gap = 360 - span;
  while (d < -gap / 2) d += 360;
  while (d > span + gap / 2) d -= 360;
  return d / span;
}

/** Is the spot inside this piece, grown each way by `grow`? (On its edge is outside.) */
export function insideSolid(p: Solid, x: number, z: number, grow = 0): boolean {
  if (p.shape === 'round') return Math.hypot(x - p.x, z - p.z) < p.r + grow;
  if (p.shape === 'rect') return x > p.x0 - grow && x < p.x1 + grow && z > p.z0 - grow && z < p.z1 + grow;
  const r = Math.hypot(x - p.cx, z - p.cz);
  if (r <= p.r0 - grow || r >= p.r1 + grow) return false;
  const t = bandAlong(p, x, z);
  const slack = r > 0 ? grow / (r * D2R * (p.to - p.from)) : 0;
  return t > -slack && t < 1 + slack;
}

/** The pieces solid on this level: every one on the ground; up on the high floor, only those that rise through it. */
export function solidsAt(solids: readonly Solid[] | undefined, level: SolidLevel): readonly Solid[] {
  if (!solids) return [];
  return level === 'ground' ? solids : solids.filter((p) => p.high);
}

/** The ways out of a piece from a spot inside it: the nearest spot on each of its edges. */
function exits(p: Solid, x: number, z: number): Spot[] {
  const out = 1e-6;
  if (p.shape === 'round') {
    const d = Math.hypot(x - p.x, z - p.z);
    const [ux, uz] = d > 1e-9 ? [(x - p.x) / d, (z - p.z) / d] : [0, 1];
    // (Straight out, and round its edge every so often, for when straight out is through a wall.)
    const a0 = Math.atan2(uz, ux);
    return Array.from({ length: 16 }, (_, i) => a0 + (i * Math.PI) / 8).map((a) => ({ x: p.x + Math.cos(a) * (p.r + out), z: p.z + Math.sin(a) * (p.r + out) }));
  }
  if (p.shape === 'rect') return [{ x: p.x0 - out, z }, { x: p.x1 + out, z }, { x, z: p.z0 - out }, { x, z: p.z1 + out }];
  const a = Math.atan2(z - p.cz, x - p.cx);
  const at = (ang: number, r: number): Spot => ({ x: p.cx + r * Math.cos(ang), z: p.cz + r * Math.sin(ang) });
  const r = Math.hypot(x - p.cx, z - p.cz);
  // (Off either end, straight across: the spot's own distance from the middle, just past the end's angle.)
  const past = r > 0 ? out / r + 0.5 / Math.max(r, 1) : 0.01;
  return [at(a, p.r0 - out), at(a, p.r1 + out), at(p.from * D2R - past, r), at(p.to * D2R + past, r)];
}

/**
 * The nearest spot clear of every piece, from this one (itself, when it is clear). Out of the piece it is in by its
 * nearest edge that isn't inside another piece; failing that, its nearest edge. A few rounds at most.
 */
export function clearOf(solids: readonly Solid[], x: number, z: number, within: (x: number, z: number) => boolean = () => true): Spot {
  let here: Spot = { x, z };
  for (let round = 0; round < 4; round++) {
    const inside = solids.find((p) => insideSolid(p, here.x, depthOf(here)));
    if (!inside) return here;
    const ways = exits(inside, here.x, depthOf(here)).sort((a, b) => Math.hypot(a.x - here.x, depthOf(a) - depthOf(here)) - Math.hypot(b.x - here.x, depthOf(b) - depthOf(here)));
    // (The nearest way out that is clear and inside the walls; then clear; then the nearest.)
    const clear = (w: Spot): boolean => !solids.some((p) => insideSolid(p, w.x, depthOf(w)));
    here = ways.find((w) => clear(w) && within(w.x, depthOf(w))) ?? ways.find(clear) ?? ways[0];
  }
  return here;
}

/** The round piece, if any, that holds this kind of thing and has the spot inside it: put down there, it stands at the middle. */
export function holderAt(solids: readonly Solid[], kind: string, x: number, z: number): Extract<Solid, { shape: 'round' }> | undefined {
  for (const p of solids) if (p.shape === 'round' && p.holds?.includes(kind) && insideSolid(p, x, z)) return p;
  return undefined;
}

/** Is the spot inside any of these pieces? */
export function inAnySolid(solids: readonly Solid[], x: number, z: number): boolean {
  return solids.some((p) => insideSolid(p, x, z));
}

/**
 * The pieces as circles, for walking round them (`steer` goes round circles and ellipses): a round piece as it is, a band
 * as a chain of overlapping circles along its middle, each as wide as the band, half a width apart.
 */
export function asCircles(solids: readonly Solid[]): { x: number; z: number; r: number }[] {
  const out: { x: number; z: number; r: number }[] = [];
  for (const p of solids) {
    if (p.shape === 'round') {
      out.push({ x: p.x, z: p.z, r: p.r });
      continue;
    }
    if (p.shape === 'rect') {
      // (A chain of circles along its longer side, each as wide as its shorter.)
      const along = p.x1 - p.x0 >= p.z1 - p.z0;
      const half = (along ? p.z1 - p.z0 : p.x1 - p.x0) / 2;
      const len = along ? p.x1 - p.x0 : p.z1 - p.z0;
      const n = Math.max(1, Math.ceil(len / Math.max(half, 0.5)));
      for (let i = 0; i <= n; i++) {
        const t = half + ((len - 2 * half) * i) / n;
        out.push(along ? { x: p.x0 + t, z: (p.z0 + p.z1) / 2, r: half } : { x: (p.x0 + p.x1) / 2, z: p.z0 + t, r: half });
      }
      continue;
    }
    const half = (p.r1 - p.r0) / 2;
    const mid = (p.r0 + p.r1) / 2;
    // (From a circle's width in from each end, so none sticks out past the band's ends.)
    const inset = Math.min((p.to - p.from) / 2, half / mid / D2R);
    const from = p.from + inset;
    const to = p.to - inset;
    const length = mid * D2R * (to - from);
    const n = Math.max(1, Math.ceil(length / (half / 2)));
    for (let i = 0; i <= n; i++) {
      const a = (from + ((to - from) * i) / n) * D2R;
      out.push({ x: p.cx + mid * Math.cos(a), z: p.cz + mid * Math.sin(a), r: half });
    }
  }
  return out;
}

/**
 * How far from `at`, going the way `dir` (a step one unit long), the piece it is inside ends: for standing off a thing
 * inside a piece (the cauldron in the fire ring) at the piece's edge. 0 when `at` isn't inside one.
 */
export function exitAlong(solids: readonly Solid[], at: Spot, dir: { x: number; z: number }): number {
  const x = at.x;
  const z = depthOf(at);
  const inside = solids.filter((p) => insideSolid(p, x, z));
  if (!inside.length) return 0;
  // (In small steps: the pieces are a few steps across.)
  for (let d = 0.25; d < 200; d += 0.25) if (!inside.some((p) => insideSolid(p, x + dir.x * d, z + dir.z * d))) return d;
  return 200;
}
