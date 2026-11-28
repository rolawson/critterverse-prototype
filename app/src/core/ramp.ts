// The ramp (HH): a walked way between the ground and the room's high floor, in place of a ladder (the Hearth's plank ramp
// on poles: up the first slope to the landing, flat across it, up the second slope to the bedroom deck). Room data
// (`RoomDef.ramp`): pieces of ring round a middle, joined end to end, walked along each piece's middle line. A critter on
// it is on the ladder's level (`LADDER`, `pet.ladder` the way it is going), at its `x` and `z` on the middle line and
// `up` the height there. A room without the field has no ramp, and its ladder is as it always was.

import type { Arc } from './hearth.ts';

export interface RampDef {
  /** The middle the pieces curve round. */
  cx: number;
  cz: number;
  /** The pieces from the ground up, each starting where the last ends. */
  arcs: readonly Arc[];
}

const D2R = Math.PI / 180;

/** How long a piece is along its middle line. */
function lengthOf(a: Arc): number {
  return ((a.r0 + a.r1) / 2) * Math.abs(a.to - a.from) * D2R;
}

/** How long the whole ramp is, foot to top, along its middle line. */
export function rampLength(r: RampDef): number {
  return r.arcs.reduce((n, a) => n + lengthOf(a), 0);
}

/** The spot on the ramp's middle line `d` along it from the foot (0 to its length), and its height there. */
export function rampSpot(r: RampDef, d: number): { x: number; z: number; up: number } {
  let left = Math.max(0, Math.min(rampLength(r), d));
  for (const [i, a] of r.arcs.entries()) {
    const len = lengthOf(a);
    if (left <= len || i === r.arcs.length - 1) {
      const t = len > 0 ? Math.min(1, left / len) : 1;
      const ang = (a.from + (a.to - a.from) * t) * D2R;
      const mid = (a.r0 + a.r1) / 2;
      return { x: r.cx + mid * Math.cos(ang), z: r.cz + mid * Math.sin(ang), up: a.y0 + (a.y1 - a.y0) * t };
    }
    left -= len;
  }
  return { x: r.cx, z: r.cz, up: 0 };
}

/** How far along the ramp, from the foot, a spot on (or by) its middle line is: by its angle round the middle. */
export function rampDistance(r: RampDef, x: number, z: number): number {
  let ang = Math.atan2(z - r.cz, x - r.cx) / D2R;
  const first = r.arcs[0];
  const last = r.arcs[r.arcs.length - 1];
  const lo = Math.min(first.from, last.to);
  // (Into the turn the ramp runs over, give or take half the gap at each end.)
  const gap = 360 - Math.abs(last.to - first.from);
  while (ang < lo - gap / 2) ang += 360;
  while (ang > lo + 360 - gap / 2) ang -= 360;
  let d = 0;
  for (const a of r.arcs) {
    const len = lengthOf(a);
    const t = (ang - a.from) / (a.to - a.from);
    if (t <= 1 || a === last) return Math.max(0, Math.min(rampLength(r), d + Math.max(0, Math.min(1, t)) * len));
    d += len;
  }
  return d;
}
