// What the critter lies on, bounces on or climbs: the bed, the trampoline and the floating platform. (Look Pass, 11/22:
// in the room's soft light, from finish.ts.)

import { floorShadow, solid, solidEllipse, solidRect, tone } from './finish.ts';
import { FLOOR_Y, PLATFORM_HALF_PX, PLATFORM_TOP, TRAMPOLINE_TOP, ellipse } from './stage.ts';

/** The bed: a soft cushion with a mattress on it and a pillow at one end. */
export function drawBed(ctx: CanvasRenderingContext2D, x: number): void {
  floorShadow(ctx, x, FLOOR_Y + 14, 72, 10);
  solidRect(ctx, '#8475b4', x - 65, FLOOR_Y - 20, 130, 34, 16, { dark: 0.22 });
  solidRect(ctx, '#a99bd4', x - 58, FLOOR_Y - 30, 116, 24, 12, { dark: 0.2 });
  // A seam round the mattress, a shade darker.
  ctx.strokeStyle = 'rgba(70,55,110,0.22)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(x - 54, FLOOR_Y - 27, 108, 18, 9);
  ctx.stroke();
  solidRect(ctx, '#f3f0f6', x + 14, FLOOR_Y - 42, 42, 22, 11, { dark: 0.16, round: true });
}

/** A small round trampoline seen from the side: a steel-blue frame, a dark mat that dips when something lands on it, three legs. */
export function drawTrampoline(ctx: CanvasRenderingContext2D, x: number, dip: number): void {
  const top = FLOOR_Y - TRAMPOLINE_TOP;
  floorShadow(ctx, x, FLOOR_Y + 12, 58, 7);
  ctx.lineCap = 'round';
  for (const dx of [-40, 0, 40]) {
    ctx.strokeStyle = '#4e5c70';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x + dx, top + 4);
    ctx.lineTo(x + dx * 1.1, FLOOR_Y + 8);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + dx - 1.2, top + 6);
    ctx.lineTo(x + dx * 1.1 - 1.2, FLOOR_Y + 6);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
  solid(ctx, '#323a47', { x: x - 46, y: top - 6, w: 92, h: 16 + dip * 16 }, () => {
    ctx.beginPath();
    ctx.moveTo(x - 46, top);
    ctx.quadraticCurveTo(x, top + 10 + dip * 16, x + 46, top);
    ctx.quadraticCurveTo(x, top - 6, x - 46, top);
  }, { light: 0.12 });
  // The frame: a padded ring, lit along its top.
  ctx.strokeStyle = '#46698f';
  ctx.lineWidth = 6.5;
  ellipse(ctx, x, top, 52, 9);
  ctx.stroke();
  ctx.strokeStyle = '#7d9fc2';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(x, top - 1.5, 51, 8, 0, Math.PI * 1.08, Math.PI * 1.75);
  ctx.stroke();
}

/** The floating platform: a wooden slab hanging in the air on a puff of cloud, bobbing a little. Its shadow is on the floor. */
export function drawPlatform(ctx: CanvasRenderingContext2D, x: number, time: number): void {
  const top = FLOOR_Y - PLATFORM_TOP + Math.sin(time * 1.4) * 2;
  const half = PLATFORM_HALF_PX + 10;
  floorShadow(ctx, x, FLOOR_Y + 12, half * 0.85, 7);
  for (const [f, r] of [[-0.8, 14], [-0.45, 18], [-0.1, 16], [0.25, 19], [0.6, 15], [0.85, 12]] as [number, number][]) {
    solidEllipse(ctx, '#f6f4f0', x + f * half, top + 20, r, r * 0.6, { dark: 0.12, light: 0.05 });
  }
  const WOOD = '#c39f78';
  solidRect(ctx, WOOD, x - half, top, 2 * half, 16, 8, { dark: 0.24 });
  ctx.strokeStyle = tone(WOOD, 0.3);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x - half + 8, top + 2);
  ctx.lineTo(x + half - 8, top + 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120,85,55,0.35)';
  ctx.lineWidth = 1.2;
  for (let dx = -half + 30; dx < half - 10; dx += 30) {
    ctx.beginPath();
    ctx.moveTo(x + dx, top + 4);
    ctx.lineTo(x + dx, top + 13);
    ctx.stroke();
  }
}
