// The room's structure (R1): the stoop, the ladder, the low and the high shelf, and the empty wall spots. Rob can drag the
// first four. Each is told apart by its shape and where it stands, never by colour alone: a step on the floor, rails with
// rungs, a board on brackets low down or high up, and a bracket with an empty ring on the wall.

import type { SimState } from '../../core/index.ts';
import { PIECE_DEFS, ROOMS, WALL_SPOT_HEIGHT, ladderReaches, wallSpotIndex } from '../../core/index.ts';
import { FLOOR_Y, PX_PER_UNIT, levelPx, roomToPx } from './stage.ts';

const WOOD = '#c9a27a';
const WOOD_EDGE = '#9c7650';
const WOOD_DARK = '#7d5b3a';

/** How far the board of a shelf (or the stoop's top) runs past the piece's span each side, in pixels. */
const BOARD_OVERHANG = 8;

/** The wall spots (R1): an iron bracket holding an empty ring, high on the wall. H1's torch goes in one. */
export function drawWallSpots(ctx: CanvasRenderingContext2D, s: SimState): void {
  const y = FLOOR_Y - levelPx(WALL_SPOT_HEIGHT);
  (ROOMS[s.room].wallSpots ?? []).forEach((at, spot) => {
    const x = roomToPx(at);
    // (H1: holding the torch, the ring is filled in: only an empty one is an outline.)
    const holds = s.objects.some((o) => o.present && wallSpotIndex(o.on) === spot);
    ctx.fillStyle = '#6b5a4a';
    ctx.beginPath();
    ctx.roundRect(x - 9, y + 4, 18, 30, 5);
    ctx.fill();
    // The arm and the ring it holds, empty: an outline only.
    ctx.strokeStyle = '#6b5a4a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, y + 18);
    ctx.lineTo(x, y - 6);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, y - 10, 13, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (holds) {
      ctx.fillStyle = '#6b5a4a';
      ctx.fill();
    }
  });
}

/** A shelf: a board on two brackets against the wall, its top `height` room units up. */
function drawShelf(ctx: CanvasRenderingContext2D, x: number, half: number, height: number): void {
  const top = FLOOR_Y - levelPx(height);
  const w = half * PX_PER_UNIT + BOARD_OVERHANG;
  ctx.strokeStyle = WOOD_DARK;
  ctx.lineWidth = 5;
  for (const side of [-1, 1]) {
    const bx = x + side * w * 0.62;
    ctx.beginPath();
    ctx.moveTo(bx, top + 12);
    ctx.lineTo(bx, top + 46);
    ctx.lineTo(bx - side * 30, top + 12);
    ctx.stroke();
  }
  ctx.fillStyle = WOOD;
  ctx.strokeStyle = WOOD_EDGE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x - w, top, 2 * w, 13, 4);
  ctx.fill();
  ctx.stroke();
}

/** The stoop: a low wooden step on the floor. */
function drawStoop(ctx: CanvasRenderingContext2D, x: number): void {
  const d = PIECE_DEFS.stoop;
  const h = levelPx(d.height);
  const w = d.half * PX_PER_UNIT + BOARD_OVERHANG;
  ctx.fillStyle = WOOD;
  ctx.strokeStyle = WOOD_EDGE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x - w, FLOOR_Y - h, 2 * w, h + 6, 5);
  ctx.fill();
  ctx.stroke();
  // Its top edge, and the joins of its planks.
  ctx.strokeStyle = 'rgba(125,91,58,0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - w + 4, FLOOR_Y - h + 5);
  ctx.lineTo(x + w - 4, FLOOR_Y - h + 5);
  for (let dx = -w + 40; dx < w - 20; dx += 40) {
    ctx.moveTo(x + dx, FLOOR_Y - h + 6);
    ctx.lineTo(x + dx, FLOOR_Y + 4);
  }
  ctx.stroke();
}

/**
 * The ladder: two rails and their rungs, up to the high shelf's height. Standing at the shelf it leans on it; moved
 * away it leans on the wall, a little shorter, so it plainly doesn't reach.
 */
function drawLadder(ctx: CanvasRenderingContext2D, x: number, reaches: boolean): void {
  const top = FLOOR_Y - levelPx(PIECE_DEFS.ladder.height) - (reaches ? 4 : -26);
  const foot = FLOOR_Y + 6;
  const spreadFoot = 17;
  const spreadTop = 12;
  ctx.strokeStyle = WOOD_DARK;
  ctx.lineCap = 'round';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  for (let y = foot - 18; y > top + 8; y -= 24) {
    const t = (foot - y) / (foot - top);
    const half = spreadFoot + (spreadTop - spreadFoot) * t;
    ctx.moveTo(x - half, y);
    ctx.lineTo(x + half, y);
  }
  ctx.stroke();
  ctx.strokeStyle = '#a8794f';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x - spreadFoot, foot);
  ctx.lineTo(x - spreadTop, top);
  ctx.moveTo(x + spreadFoot, foot);
  ctx.lineTo(x + spreadTop, top);
  ctx.stroke();
  ctx.lineCap = 'butt';
}

/**
 * The room's structure, behind everything else in the room: the wall spots, the shelves, the stoop, and last the ladder,
 * over the high shelf, so it can be seen leaning on it.
 */
export function drawStructure(ctx: CanvasRenderingContext2D, s: SimState): void {
  drawWallSpots(ctx, s);
  const st = s.structure;
  if (!st) return;
  drawShelf(ctx, roomToPx(st.highShelf), PIECE_DEFS.highShelf.half, PIECE_DEFS.highShelf.height);
  drawShelf(ctx, roomToPx(st.lowShelf), PIECE_DEFS.lowShelf.half, PIECE_DEFS.lowShelf.height);
  drawStoop(ctx, roomToPx(st.stoop));
  drawLadder(ctx, roomToPx(st.ladder), ladderReaches(s));
}
