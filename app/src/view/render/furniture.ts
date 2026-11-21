// What the critter lies on, bounces on or climbs: the bed, the trampoline and the floating platform.

import { FLOOR_Y, PLATFORM_HALF_PX, PLATFORM_TOP, TRAMPOLINE_TOP, ellipse } from './stage.ts';

export function drawBed(ctx: CanvasRenderingContext2D, x: number): void {
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  ellipse(ctx, x, FLOOR_Y + 14, 70, 10);
  ctx.fill();
  ctx.fillStyle = '#8f7ad6';
  ctx.beginPath();
  ctx.roundRect(x - 65, FLOOR_Y - 20, 130, 34, 16);
  ctx.fill();
  ctx.fillStyle = '#b3a3ea';
  ctx.beginPath();
  ctx.roundRect(x - 58, FLOOR_Y - 30, 116, 24, 12);
  ctx.fill();
  ctx.fillStyle = '#fdfbff';
  ctx.beginPath();
  ctx.roundRect(x + 14, FLOOR_Y - 42, 42, 22, 11);
  ctx.fill();
}

/** A small round trampoline seen from the side: a blue frame, a dark mat that dips when something lands on it, three legs. */
export function drawTrampoline(ctx: CanvasRenderingContext2D, x: number, dip: number): void {
  const top = FLOOR_Y - TRAMPOLINE_TOP;
  ctx.fillStyle = 'rgba(0,0,0,0.1)';
  ellipse(ctx, x, FLOOR_Y + 12, 56, 7);
  ctx.fill();
  ctx.strokeStyle = '#5b6f8a';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (const dx of [-40, 0, 40]) {
    ctx.beginPath();
    ctx.moveTo(x + dx, top + 4);
    ctx.lineTo(x + dx * 1.1, FLOOR_Y + 8);
    ctx.stroke();
  }
  ctx.fillStyle = '#2f3a4a';
  ctx.beginPath();
  ctx.moveTo(x - 46, top);
  ctx.quadraticCurveTo(x, top + 10 + dip * 16, x + 46, top);
  ctx.quadraticCurveTo(x, top - 6, x - 46, top);
  ctx.fill();
  ctx.strokeStyle = '#4f8fd9';
  ctx.lineWidth = 6;
  ellipse(ctx, x, top, 52, 9);
  ctx.stroke();
}

/**
 * A small round control drawn on a thing: the candle's "light it / blow it out", the open jack-in-the-box's "shut it".
 * Clicking it works the thing; clicking the thing itself still points at it, for naming.
 */
/** The floating platform: a wooden slab hanging in the air on a puff of cloud, bobbing a little. Its shadow is on the floor. */
export function drawPlatform(ctx: CanvasRenderingContext2D, x: number, time: number): void {
  const top = FLOOR_Y - PLATFORM_TOP + Math.sin(time * 1.4) * 2;
  const half = PLATFORM_HALF_PX + 10;
  ctx.fillStyle = 'rgba(0,0,0,0.07)';
  ellipse(ctx, x, FLOOR_Y + 12, half * 0.85, 7);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const [f, r] of [[-0.8, 14], [-0.45, 18], [-0.1, 16], [0.25, 19], [0.6, 15], [0.85, 12]] as [number, number][]) {
    ellipse(ctx, x + f * half, top + 20, r, r * 0.6);
    ctx.fill();
  }
  ctx.fillStyle = '#c9a27a';
  ctx.strokeStyle = '#9c7650';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x - half, top, 2 * half, 16, 8);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(156,118,80,0.5)';
  ctx.lineWidth = 1.5;
  for (let dx = -half + 30; dx < half - 10; dx += 30) {
    ctx.beginPath();
    ctx.moveTo(x + dx, top + 3);
    ctx.lineTo(x + dx, top + 13);
    ctx.stroke();
  }
}
