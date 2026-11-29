// Fences (GA): a low fence across a room at one depth, that a critter can't step over and only goes through by a gap in
// it (the Hearth's fence between the courtyard and the Garden). Room data (`RoomDef.fences`). GF (11/29): a gap can be a
// gate's, open only while the gate is (`fencesOf`), and the shuffle bugs keep to fences as critters do (Rob: "Gate should
// block shufflebugs from climbing over"); fliers will fly over. A room without the field has none, and nothing here
// changes anything there.

import type { Spot } from './place.ts';
import { depthOf } from './place.ts';
import type { KindName, SimState } from './types.ts';

export interface Fence {
  /** Its depth, and from where to where along the room it runs. */
  z: number;
  x0: number;
  x1: number;
  /** The gaps in it, from where to where along it. `gate`: the gap is that kind of thing's (the gate), open only while it is. */
  gaps: readonly { x0: number; x1: number; gate?: KindName }[];
}

/**
 * The room's fences as they stand now (GF): a gap whose gate is shut or locked is no gap. With every gate open (or none),
 * the room's own fences, the very same list.
 */
export function fencesOf(s: SimState, fences: readonly Fence[] | undefined): readonly Fence[] | undefined {
  if (!fences) return undefined;
  const shut = (g: Fence['gaps'][number]): boolean =>
    !!g.gate && s.objects.some((o) => o.kind === g.gate && o.state !== 'open' && o.x >= g.x0 && o.x <= g.x1);
  if (!fences.some((f) => f.gaps.some(shut))) return fences;
  return fences.map((f) => ({ ...f, gaps: f.gaps.filter((g) => !shut(g)) }));
}

/** How far into a gap, from each side post, a critter's middle has to be to go through (about a body's half). */
export const GAP_INSET = 4;

/** Which side of the fence a spot is on: -1 the near side (smaller depth), 1 the far, 0 on its line. */
function side(f: Fence, z: number): number {
  return z < f.z ? -1 : z > f.z ? 1 : 0;
}

/** Where a straight walk from `a` to `b` crosses the fence's line, along the room, or undefined if it doesn't. */
function crossing(f: Fence, a: Spot, b: Spot): number | undefined {
  const za = depthOf(a);
  const zb = depthOf(b);
  const sa = side(f, za);
  const sb = side(f, zb);
  if (sa === sb || (sa === 0 && sb === 0)) return undefined;
  const t = za === zb ? 0 : (f.z - za) / (zb - za);
  const x = a.x + (b.x - a.x) * t;
  return x >= f.x0 && x <= f.x1 ? x : undefined;
}

/** Is a spot on the fence's line inside one of its gaps, by `inset` from each post? */
function inGap(f: Fence, x: number, inset: number): boolean {
  return f.gaps.some((g) => x >= g.x0 + inset && x <= g.x1 - inset);
}

/**
 * Where to head first on a walk from `from` to `to`: the middle of the nearest gap, just this side of the fence, when the
 * straight way crosses a fence outside its gaps. Undefined: straight there.
 */
export function fenceVia(fences: readonly Fence[] | undefined, from: Spot, to: Spot): Spot | undefined {
  if (!fences) return undefined;
  for (const f of fences) {
    const x = crossing(f, from, to);
    if (x === undefined || inGap(f, x, GAP_INSET)) continue;
    const gap = [...f.gaps].sort((a, b) => Math.abs((a.x0 + a.x1) / 2 - from.x) - Math.abs((b.x0 + b.x1) / 2 - from.x))[0];
    if (!gap) return undefined;
    const s = side(f, depthOf(from)) || -side(f, depthOf(to));
    // (On its line in the gap, it may go on through: then the far side's spot just past it.)
    const mid = (gap.x0 + gap.x1) / 2;
    if (Math.abs(depthOf(from) - f.z) < 1.5 && inGap(f, from.x, GAP_INSET)) return { x: mid, z: f.z - s * 3 };
    return { x: mid, z: f.z + s * 1 };
  }
  return undefined;
}

/** A step from `from` to `to` that would cross a fence outside its gaps stops this side of it. */
export function keepFenceSide(fences: readonly Fence[] | undefined, from: Spot, to: Spot): Spot {
  if (!fences) return to;
  for (const f of fences) {
    const x = crossing(f, from, to);
    if (x === undefined || inGap(f, x, 0)) continue;
    const s = side(f, depthOf(from)) || -1;
    return { x: to.x, z: f.z + s * 0.5 };
  }
  return to;
}
