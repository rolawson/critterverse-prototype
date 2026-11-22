// The plant's fruit (H2b, TE14): a plum on the plant, and fallen, ripe or overripe. Overripe reads by shape first (X2):
// it slumps flat and wrinkles, splits, loses its bloom, its stalk bends over and its leaf withers, and a few tiny flies
// circle it. Darker too, but never by colour alone. (Look Pass, 11/22: no ink outline, no stink lines.)

import { drawFlies, floorShadow, shine, solid, solidEllipse, tone } from './finish.ts';
import { FLOOR_Y, ellipse } from './stage.ts';

const RIPE = '#5b5fa6';
const OVERRIPE = '#3a3042';
const FLESH = '#c99a52';
const LEAF = '#6f9a58';
const DEAD_LEAF = '#8a6c46';
const STALK = '#5e4630';

/** A small plum hanging on the plant (on its upper leaves), from a short stalk. */
export function drawHangingFruit(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, side: number): void {
  const swing = Math.sin(time * 1.7 + side) * 1.5;
  ctx.save();
  ctx.strokeStyle = STALK;
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + swing, y + 7);
  ctx.stroke();
  solidEllipse(ctx, RIPE, x + swing, y + 14, 7, 8);
  shine(ctx, x + swing - 2.5, y + 11, 1.8, 3, -0.4, 0.4);
  ctx.restore();
}

/**
 * A fallen fruit standing at x, `lift` pixels above the floor. Ripe: a round plum, upright, with a soft bloom and a
 * shine, a seam, a stalk and a green leaf. Overripe: slumped flat and wide, its edge wrinkled, split open on top, bruised,
 * dull, its stalk bent over and its leaf curled and dead, with a few flies circling.
 */
export function drawFallenFruit(ctx: CanvasRenderingContext2D, x: number, lift: number, overripe: boolean, time: number): void {
  const base = FLOOR_Y + 6 - lift;
  floorShadow(ctx, x, base + 4, overripe ? 21 : 15, 4);
  const rx = overripe ? 19 : 14;
  const ry = overripe ? 10 : 15;
  const cy = base - ry;
  ctx.save();
  if (overripe) {
    // A wrinkled, sagging outline: the edge goes in and out, and the bottom spreads.
    const path = (): void => {
      ctx.beginPath();
      const n = 44;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        const wob = 1 + 0.07 * Math.sin(a * 9) + 0.04 * Math.sin(a * 4 + 1);
        const sag = Math.sin(a) > 0 ? 1 + 0.12 * Math.sin(a) : 1;
        const px = x + Math.cos(a) * rx * wob * sag;
        const py = cy + Math.sin(a) * ry * wob;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };
    solid(ctx, OVERRIPE, { x: x - rx, y: cy - ry, w: 2 * rx, h: 2 * ry }, path, { round: true, dark: 0.3, light: 0.08 });
    ctx.save();
    path();
    ctx.clip();
    // Bruises, and creases across it.
    ctx.fillStyle = tone(OVERRIPE, -0.35);
    for (const [dx, dy, r] of [[-9, 1, 4], [8, 3, 3], [1, 5, 2.5]] as const) {
      ellipse(ctx, x + dx, cy + dy, r, r * 0.7);
      ctx.fill();
    }
    ctx.strokeStyle = tone(OVERRIPE, -0.45);
    ctx.lineWidth = 1;
    for (const k of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x - 12, cy + k * 3.5);
      ctx.quadraticCurveTo(x, cy + k * 3.5 + 2.5, x + 12, cy + k * 3.5 - 1);
      ctx.stroke();
    }
    ctx.restore();
    // A split on top, showing the soft flesh.
    ctx.fillStyle = FLESH;
    ctx.beginPath();
    ctx.moveTo(x - 7, cy - ry + 3);
    ctx.quadraticCurveTo(x - 1, cy - ry + 7, x + 6, cy - ry + 2.5);
    ctx.quadraticCurveTo(x - 1, cy - ry + 4, x - 7, cy - ry + 3);
    ctx.fill();
  } else {
    solidEllipse(ctx, RIPE, x, cy, rx, ry);
    // The pale bloom on a plum's skin, a seam, and a shine.
    ctx.fillStyle = 'rgba(220,225,245,0.22)';
    ellipse(ctx, x - 3, cy - 2, rx * 0.75, ry * 0.7);
    ctx.fill();
    ctx.strokeStyle = tone(RIPE, -0.25);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(x + 2, cy - ry + 3);
    ctx.quadraticCurveTo(x + 6, cy, x + 2, cy + ry - 3);
    ctx.stroke();
    shine(ctx, x - 6, cy - 5, 2.8, 4.8, -0.4, 0.45);
  }
  // The stalk, and its leaf: green and out, or brown, curled and drooping.
  const top = cy - ry;
  ctx.lineCap = 'round';
  ctx.strokeStyle = STALK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(x, top + 1);
  if (overripe) ctx.quadraticCurveTo(x + 2, top - 6, x + 8, top - 2);
  else ctx.quadraticCurveTo(x + 1, top - 7, x + 3, top - 10);
  ctx.stroke();
  if (overripe) {
    solid(ctx, DEAD_LEAF, { x: x + 7, y: top - 3, w: 7, h: 8 }, () => {
      ctx.beginPath();
      ctx.moveTo(x + 8, top - 2);
      ctx.quadraticCurveTo(x + 14, top - 1, x + 13, top + 5);
      ctx.quadraticCurveTo(x + 10, top + 1, x + 8, top - 2);
    });
  } else {
    solid(ctx, LEAF, { x: x + 3, y: top - 14, w: 14, h: 8 }, () => {
      ctx.beginPath();
      ctx.moveTo(x + 3, top - 10);
      ctx.quadraticCurveTo(x + 9, top - 16, x + 17, top - 12);
      ctx.quadraticCurveTo(x + 10, top - 6, x + 3, top - 10);
    });
  }
  ctx.restore();
  if (overripe) drawFlies(ctx, x, top - 4, time);
}
