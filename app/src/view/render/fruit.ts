// The plant's fruit (H2b, TE14): a plum on the plant, and fallen, ripe or overripe. Overripe reads by shape first (X2):
// it sags and wrinkles, its leaf withers, flies circle it and stink lines rise from it. Darker too, but never by colour
// alone.

import { FLOOR_Y, ellipse } from './stage.ts';

const INK = '#2b2233';
const RIPE = '#5d6fd0';
const RIPE_DARK = '#3f4fa6';
const OVERRIPE = '#3a2d45';

/** A small plum hanging on the plant (on its upper leaves), from a short stalk. */
export function drawHangingFruit(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, side: number): void {
  const swing = Math.sin(time * 1.7 + side) * 1.5;
  ctx.save();
  ctx.strokeStyle = '#4f6a36';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + swing, y + 7);
  ctx.stroke();
  ctx.fillStyle = RIPE;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ellipse(ctx, x + swing, y + 14, 7, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ellipse(ctx, x + swing - 2.5, y + 11, 1.8, 3, -0.4);
  ctx.fill();
  ctx.restore();
}

/** The flies over an overripe fruit: three dots with wings, circling. */
function drawFlies(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
  for (let i = 0; i < 3; i++) {
    const a = time * (2.2 + i * 0.4) + i * 2.1;
    const fx = x + Math.cos(a) * (14 + i * 3);
    const fy = y - 10 - i * 6 + Math.sin(a * 1.3) * 5;
    const flap = Math.abs(Math.sin(time * 30 + i)) * 2 + 1.5;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ellipse(ctx, fx - 2.5, fy - 2.5, 2.5, flap, -0.6);
    ctx.fill();
    ctx.stroke();
    ellipse(ctx, fx + 2.5, fy - 2.5, 2.5, flap, 0.6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ellipse(ctx, fx, fy, 2.2, 2.2);
    ctx.fill();
  }
}

/** Two wavy stink lines rising from it. */
function drawStink(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
  ctx.save();
  ctx.lineCap = 'round';
  for (const [w, c] of [[4, 'rgba(255,255,255,0.7)'], [2, 'rgba(60,50,40,0.85)']] as const) {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.beginPath();
    for (const dx of [-7, 7]) {
      const rise = ((time * 0.5 + (dx > 0 ? 0.5 : 0)) % 1) * 6;
      for (let j = 0; j <= 8; j++) {
        const py = y - rise - j * 2.6;
        const px = x + dx + Math.sin(j * 1.1 + time * 2.5 + dx) * 3;
        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
    }
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * A fallen fruit standing at x, `lift` pixels above the floor. Ripe: a round, smooth plum with a shine, a stalk and a
 * green leaf. Overripe: slumped and wider, its outline wrinkled, brown spots, no shine, its stalk bent over and its leaf
 * curled and dead, with flies and stink lines over it.
 */
export function drawFallenFruit(ctx: CanvasRenderingContext2D, x: number, lift: number, overripe: boolean, time: number): void {
  const base = FLOOR_Y + 6 - lift;
  ctx.fillStyle = 'rgba(0,0,0,0.1)';
  ellipse(ctx, x, base + 4, overripe ? 20 : 15, 4);
  ctx.fill();
  const rx = overripe ? 18 : 14;
  const ry = overripe ? 11 : 15;
  const cy = base - ry;
  ctx.save();
  ctx.lineWidth = 2;
  ctx.strokeStyle = INK;
  ctx.fillStyle = overripe ? OVERRIPE : RIPE;
  ctx.beginPath();
  if (overripe) {
    // A wrinkled outline: the edge goes in and out all the way round.
    const n = 40;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const wob = 1 + 0.09 * Math.sin(a * 9) + 0.04 * Math.sin(a * 4 + 1);
      const px = x + Math.cos(a) * rx * wob;
      const py = cy + Math.sin(a) * ry * wob;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else ctx.ellipse(x, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  if (overripe) {
    // Creases across it, and soft brown spots.
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.2;
    for (const k of [-1, 0, 1]) {
      ctx.beginPath();
      ctx.moveTo(x - 10, cy + k * 4);
      ctx.quadraticCurveTo(x, cy + k * 4 + 3, x + 10, cy + k * 4 - 1);
      ctx.stroke();
    }
    ctx.fillStyle = '#7a5a2a';
    for (const [dx, dy, r] of [[-8, -2, 3], [6, 3, 2.5], [2, -5, 2]] as const) {
      ellipse(ctx, x + dx, cy + dy, r, r * 0.8);
      ctx.fill();
    }
  } else {
    // A seam and a shine.
    ctx.strokeStyle = RIPE_DARK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + 2, cy - ry + 3);
    ctx.quadraticCurveTo(x + 6, cy, x + 2, cy + ry - 3);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ellipse(ctx, x - 6, cy - 5, 3, 5, -0.4);
    ctx.fill();
  }
  // The stalk, and its leaf: green and out, or brown, curled and drooping.
  const top = cy - ry;
  ctx.strokeStyle = '#5b4026';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x, top + 1);
  if (overripe) ctx.quadraticCurveTo(x + 2, top - 6, x + 8, top - 3);
  else ctx.quadraticCurveTo(x + 1, top - 7, x + 3, top - 10);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = INK;
  if (overripe) {
    ctx.fillStyle = '#8a6a3a';
    ctx.beginPath();
    ctx.moveTo(x + 8, top - 3);
    ctx.quadraticCurveTo(x + 14, top - 2, x + 13, top + 4);
    ctx.quadraticCurveTo(x + 10, top + 1, x + 8, top - 3);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = '#6aaa4f';
    ellipse(ctx, x + 10, top - 10, 7, 3.5, -0.4);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
  if (overripe) {
    drawStink(ctx, x, top - 6, time);
    drawFlies(ctx, x, top - 4, time);
  }
}
