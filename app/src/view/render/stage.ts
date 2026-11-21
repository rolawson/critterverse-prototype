// The stage: its size and floor, how high things stand, how room units become pixels, the window onto the room being
// drawn, and the little drawing helpers every part uses (an ellipse, blending two colours). Nothing here draws a thing.

import type { Critter, SimState } from '../../core/index.ts';
import { PLATFORM_HALF_WIDTH, roomWidth } from '../../core/index.ts';

/**
 * The room is drawn in stage pixels: 430 high, and as wide as the room needs (8.6 pixels a room unit, plus a margin
 * at each end). The canvas shows a window onto it, STAGE_W wide (narrower on a phone), that scrolls sideways.
 */
export const STAGE_W = 1000;

/** On a narrow screen the window shows less of the room, so things stay big enough to tap. */
export const STAGE_W_NARROW = 640;

export const STAGE_H = 430;

export const FLOOR_Y = 340;

/** How high the bed's and the trampoline's tops are above the floor: the pet stands there to bounce. */
export const BED_TOP = 18;

export const TRAMPOLINE_TOP = 30;

/** How high the floating platform's top is above the floor: where the pet stands up there. */
export const PLATFORM_TOP = 165;

const LEFT = 70;

/** Stage pixels per room unit. (The classic room, 100 units, fills 1000 pixels exactly, as it always has.) */
export const PX_PER_UNIT = 8.6;

export function roomToPx(x: number): number {
  return LEFT + x * PX_PER_UNIT;
}

export function pxToRoom(px: number): number {
  return (px - LEFT) / PX_PER_UNIT;
}

/** The whole room's width in stage pixels. */
export function worldWidthPx(s: SimState): number {
  return LEFT * 2 + roomWidth(s) * PX_PER_UNIT;
}

/** The window onto the room being drawn this frame (stage pixels), so a speech bubble can stay inside it. */
export const view = { left: 0, width: STAGE_W };

/** Positions at the previous tick, so movement can be drawn smoothly between ticks. */
export interface Previous {
  /** Each critter's x, in the room's order (C1a: there can be two). */
  petX: number[];
  objectX: number[];
}

export function snapshotPositions(s: SimState): Previous {
  return { petX: s.critters.map((c) => c.pet.x), objectX: s.objects.map((o) => o.x) };
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Blend two #rrggbb colours. t = 0 gives a, t = 1 gives b. Anything else is returned as it came. */
export function mix(a: string, b: string, t: number): string {
  const parse = (hex: string): number[] | null => {
    const m = /^#([0-9a-f]{6})$/i.exec(hex);
    return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null;
  };
  const pa = parse(a);
  const pb = parse(b);
  if (!pa || !pb) return a;
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * t)).join(',')})`;
}

export function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0): void {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2);
}

/** The platform's half-width in stage pixels. */
export const PLATFORM_HALF_PX = PLATFORM_HALF_WIDTH * PX_PER_UNIT;

/** A height above the floor in room units (a level: R1), in stage pixels. */
export function levelPx(height: number): number {
  return height * PX_PER_UNIT;
}

/** How high a critter stands above the floor, in stage pixels (R1): from its place, as the sim keeps it. */
export function standPx(me: Critter): number {
  return levelPx(me.pet.up ?? 0);
}
