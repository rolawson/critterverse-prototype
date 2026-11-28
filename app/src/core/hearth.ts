// The Hearth (pass HH, research/hearth-garden.md sections 2 and 12a): a fire-ring courtyard, the roaming room's
// successor. Its shape as plain data, in the rules' own room units, shared by the game (world.ts `ROOMS.hearth`) and the
// mock-up (mock3d/layout.ts re-exports all of it), so the two never drift apart. Nothing here draws.
//
// x runs 0 to 180, left to right as seen from the front. z runs from the back (0) toward the front fence (about 120).
// y is height above the ground. A critter is about 12 high and 12 across.
//
// Angles are in degrees round the fire, seen from above: 0 is +x (right), 90 is +z (the front, toward the Garden),
// 180 is left, 270 the back. A spot at angle a and radius r is x = cx + r cos a, z = cz + r sin a (`polar`).

/** The heights of the Hearth's levels: the ground, the ramp's landing, the bedroom deck. */
export const LEVELS = { ground: 0, landing: 14, bed: 28 } as const;

/** The courtyard's middle and rings: the fire ring and the open flagstone floor round it. */
export const COURT = { cx: 90, cz: 60, fire: 9, floor: 24 } as const;

export interface Arc {
  /** Start and end angle (degrees, as above), going the way the numbers grow. */
  from: number;
  to: number;
  /** Inner and outer radius. */
  r0: number;
  r1: number;
  /** Height at the start and at the end (the same for a flat deck, different for a ramp). */
  y0: number;
  y1: number;
}

/** The decks and ramps: plank surfaces on lashed poles, open underneath. In order up the spiral. */
export const DECKS = {
  ramp1: { from: 120, to: 160, r0: 48, r1: 60, y0: LEVELS.ground, y1: LEVELS.landing },
  landing: { from: 160, to: 185, r0: 46, r1: 62, y0: LEVELS.landing, y1: LEVELS.landing },
  ramp2: { from: 185, to: 215, r0: 48, r1: 60, y0: LEVELS.landing, y1: LEVELS.bed },
  bed: { from: 215, to: 325, r0: 24, r1: 58, y0: LEVELS.bed, y1: LEVELS.bed },
} as const satisfies Record<string, Arc>;

/** Ground areas. The playroom is under the bedroom deck; the pantry at the right, paved, with a low stone kerb. */
export const GROUND = {
  playroom: { from: 200, to: 320, r0: 20, r1: 58 },
  pantry: { from: -40, to: 40, r0: 24, r1: 58 },
} as const;

/** Standing stones round the outside, flanking the open front and at the back. Angles; height above the ground. */
export const STONES: readonly { at: number; high: number }[] = [
  { at: 40, high: 22 },
  { at: 128, high: 20 },
  { at: 200, high: 30 },
  { at: 255, high: 40 },
  { at: 330, high: 36 },
];
/** How far from the fire the standing stones stand. */
export const STONE_R = 65;

/** The living tree at the back: its trunk rises through the bedroom deck; its round crown is the roof over the back
 *  half of the courtyard. Roots spread over the back corners. */
export const TREE = { x: 90, z: 9, trunk: 7, crownX: 90, crownZ: 30, crownR: 50, crownY: 64 } as const;

/** A low woven fence right across the front of the courtyard, hedge to hedge, with a gate on the path, so walking
 *  animals stay in the Garden and out of the pantry (Rob, 11/28). The gate is shut for now. */
export const FENCE = { z: 121, x0: 4, x1: 176, high: 8, gate: { x: 90, wide: 16 } } as const;

/** The playroom's round rug (on the ground under the deck): the ball's mat. */
export const RUG = { x: 72, z: 30, r: 12, y: 0 } as const;
/** The fishbowl on a stump against a pole in the playroom, off every path (Rob, 11/28: "that fishbowl cant block the path"). */
export const FISHBOWL = { x: 58, z: 22, stand: 6, fish: 2 } as const;

/** The spot at angle `a` (degrees) and radius `r` round the fire (or round another middle). */
export function polar(a: number, r: number, cx: number = COURT.cx, cz: number = COURT.cz): { x: number; z: number } {
  const t = (a * Math.PI) / 180;
  return { x: cx + r * Math.cos(t), z: cz + r * Math.sin(t) };
}

/** A spot's angle round the fire (or another middle), in degrees, 0 to 360. */
export function angleOf(x: number, z: number, cx: number = COURT.cx, cz: number = COURT.cz): number {
  const a = (Math.atan2(z - cz, x - cx) * 180) / Math.PI;
  return a < 0 ? a + 360 : a;
}

/** How far a spot is from the fire (or another middle). */
export function radiusOf(x: number, z: number, cx: number = COURT.cx, cz: number = COURT.cz): number {
  return Math.hypot(x - cx, z - cz);
}

/** How far round an arc a spot's angle is, 0 at its start and 1 at its end; outside 0 to 1 when it is beyond either end. */
export function alongArc(arc: { from: number; to: number }, x: number, z: number, cx: number = COURT.cx, cz: number = COURT.cz): number {
  const span = arc.to - arc.from;
  let d = angleOf(x, z, cx, cz) - arc.from;
  // (Into the range that runs from half the gap before the start to half the gap after the end.)
  const gap = 360 - span;
  while (d < -gap / 2) d += 360;
  while (d > span + gap / 2) d -= 360;
  return d / span;
}

/** Is this spot inside the arc, seen from above (round the fire, or another middle)? */
export function inArc(arc: { from: number; to: number; r0: number; r1: number }, x: number, z: number, cx: number = COURT.cx, cz: number = COURT.cz): boolean {
  const r = radiusOf(x, z, cx, cz);
  if (r < arc.r0 || r > arc.r1) return false;
  const t = alongArc(arc, x, z, cx, cz);
  return t >= 0 && t <= 1;
}

/** Where a ramp's middle line starts on its lower end: halfway across its width, at its first angle. */
export function rampFoot(arc: Arc): { x: number; z: number } {
  return polar(arc.from, (arc.r0 + arc.r1) / 2);
}

/** The left and right ends of an arc along x, seen from above, round the fire or another middle (sampled every few degrees at most). */
export function arcSpanX(arc: { from: number; to: number; r0: number; r1: number }, cx: number = COURT.cx, cz: number = COURT.cz): { x0: number; x1: number } {
  let x0 = Infinity;
  let x1 = -Infinity;
  for (let i = 0; i <= 64; i++) {
    const a = arc.from + ((arc.to - arc.from) * i) / 64;
    for (const r of [arc.r0, arc.r1]) {
      const p = polar(a, r, cx, cz);
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
    }
  }
  return { x0, x1 };
}

/** How far a standing stone's foot reaches round its middle (the mock-up's stones are 4 across their base each way). */
export const STONE_HALF = 4;

/** A standing stone's spot. */
export function stoneSpot(at: number): { x: number; z: number } {
  return polar(at, STONE_R);
}

/**
 * The torch's post (HH, HQ 11/28): an iron post at the fire ring's edge, its bracket `high` up, within the torch's
 * `lightsWithin` of the cauldron in the middle, so a lit torch keeps the fire going. Part of the fire ring's solid shape.
 */
export const TORCH_POST = { at: 45, r: 11, high: 16, half: 2 } as const;

/** The torch post's spot. */
export function torchPostSpot(): { x: number; z: number } {
  return polar(TORCH_POST.at, TORCH_POST.r);
}
