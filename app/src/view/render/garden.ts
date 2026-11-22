// The plant and the water (thirteenth pass): the plant at each stage, the urn, and the glimmer of two things that go together.

import { PLANT_STAGES, fruitOnPlant, inFlower } from '../../core/index.ts';
import { FLOOR_Y, ellipse } from './stage.ts';
import { drawHangingFruit } from './fruit.ts';

/** A squeak: "squeak!" and sound lines by the doll's head, fading over a second. */
/** How tall the plant's stem is at each stage (stage pixels above the soil). */
export const PLANT_STEM = [14, 30, 52, 70, 80];

export function plantStage(state: string): number {
  // (H2b: in flower with fruit, it is the flower; spent, it is as tall as the bud, with no flower.)
  if (inFlower(state)) return PLANT_STAGES.length - 1;
  if (state === 'spent') return PLANT_STAGES.length - 2;
  return Math.max(0, (PLANT_STAGES as readonly string[]).indexOf(state));
}

/** One leaf: a pointed oval from the stem, out to one side. */
function leaf(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, side: number, tilt: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(side * (0.9 - tilt));
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(side * len * 0.5, -len * 0.45, side * len, 0);
  ctx.quadraticCurveTo(side * len * 0.5, len * 0.3, 0, 0);
  ctx.fill();
  ctx.restore();
}

/**
 * The plant in its pot (thirteenth pass). It grows a stage at a time: a sprout, a seedling, leafy, a bud, a flower. Each
 * stage is taller with more leaves, so the stages are told apart by shape and size, not colour. Watered, its soil is dark
 * and shines.
 */
export function drawPlant(ctx: CanvasRenderingContext2D, x: number, state: string, watered: boolean, time: number): void {
  const stage = plantStage(state);
  const soil = FLOOR_Y - 34;
  ctx.fillStyle = 'rgba(0,0,0,0.1)';
  ellipse(ctx, x, FLOOR_Y + 10, 22, 5);
  ctx.fill();
  // The stem and leaves, behind the pot's rim.
  const top = soil - PLANT_STEM[stage];
  const sway = Math.sin(time * 1.3 + x) * (1.5 + stage * 0.5);
  ctx.strokeStyle = '#4f8a45';
  ctx.lineWidth = 3 + stage * 0.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, soil);
  ctx.quadraticCurveTo(x - 3, (soil + top) / 2, x + sway, top);
  ctx.stroke();
  ctx.fillStyle = '#5f9e57';
  const pairs = stage === 0 ? 1 : stage === 1 ? 1 : stage === 2 ? 2 : 3;
  for (let k = 0; k < pairs; k++) {
    const t = pairs === 1 ? 0.95 : 0.35 + (k / (pairs - 1)) * 0.5;
    const ly = soil - PLANT_STEM[stage] * t;
    const lx = x + sway * t;
    const len = stage === 0 ? 8 : 12 + stage * 3 - k * 2;
    leaf(ctx, lx, ly, len, -1, k * 0.15);
    leaf(ctx, lx, ly, len, 1, k * 0.15);
  }
  if (state === 'spent') {
    // Spent (H2b): the flower gone, a bare stalk with a dry, drooping tip where it was.
    ctx.strokeStyle = '#8a6a3a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + sway, top);
    ctx.quadraticCurveTo(x + sway + 6, top - 8, x + sway + 9, top - 2);
    ctx.stroke();
  } else if (stage === 3) {
    // A bud: a closed teardrop on top.
    ctx.fillStyle = '#7aa85f';
    ctx.beginPath();
    ctx.moveTo(x + sway, top - 16);
    ctx.quadraticCurveTo(x + sway + 8, top - 4, x + sway, top + 2);
    ctx.quadraticCurveTo(x + sway - 8, top - 4, x + sway, top - 16);
    ctx.fill();
    ctx.strokeStyle = '#f2b04a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + sway, top - 15);
    ctx.lineTo(x + sway, top - 6);
    ctx.stroke();
  } else if (stage === 4) {
    // In flower: five round petals around a dark middle.
    const fx = x + sway;
    const fy = top - 8;
    ctx.fillStyle = '#f5b54a';
    ctx.strokeStyle = '#c98522';
    ctx.lineWidth = 1.5;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + time * 0.2;
      ellipse(ctx, fx + Math.cos(a) * 10, fy + Math.sin(a) * 10, 8, 8);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#7a4b25';
    ellipse(ctx, fx, fy, 6, 6);
    ctx.fill();
    // Its fruit (H2b): one or two plums hanging from the upper leaves, the first on the right.
    const n = fruitOnPlant(state);
    const ly = soil - PLANT_STEM[stage] * 0.85;
    if (n >= 1) drawHangingFruit(ctx, x + sway * 0.85 + 16, ly, time, 1);
    if (n >= 2) drawHangingFruit(ctx, x + sway * 0.85 - 16, ly, time, -1);
  }
  // The pot: a terracotta flowerpot with a rim.
  ctx.fillStyle = '#c8724a';
  ctx.beginPath();
  ctx.moveTo(x - 18, soil + 6);
  ctx.lineTo(x + 18, soil + 6);
  ctx.lineTo(x + 13, FLOOR_Y + 8);
  ctx.lineTo(x - 13, FLOOR_Y + 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#b5623d';
  ctx.beginPath();
  ctx.roundRect(x - 21, soil - 2, 42, 10, 3);
  ctx.fill();
  ctx.fillStyle = watered ? '#3d2716' : '#7a5a3c';
  ellipse(ctx, x, soil - 1, 17, 3.5);
  ctx.fill();
  if (watered) {
    // Wet soil shines.
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ellipse(ctx, x - 6, soil - 2, 4, 1.2);
    ctx.fill();
  }
}

/**
 * The glass urn of water (thirteenth pass): a clear jar, filled to how many drinks are left. Empty, it is just the glass
 * outline, so it plainly looks empty.
 */
export function drawUrn(ctx: CanvasRenderingContext2D, x: number, share: number, time: number): void {
  const base = FLOOR_Y + 8;
  const shoulder = FLOOR_Y - 38;
  const neck = FLOOR_Y - 50;
  ctx.fillStyle = 'rgba(0,0,0,0.09)';
  ellipse(ctx, x, FLOOR_Y + 10, 20, 5);
  ctx.fill();
  const body = (): void => {
    ctx.beginPath();
    ctx.moveTo(x - 8, neck);
    ctx.lineTo(x - 8, shoulder - 4);
    ctx.quadraticCurveTo(x - 19, shoulder, x - 18, shoulder + 12);
    ctx.lineTo(x - 15, base - 3);
    ctx.quadraticCurveTo(x - 15, base, x - 11, base);
    ctx.lineTo(x + 11, base);
    ctx.quadraticCurveTo(x + 15, base, x + 15, base - 3);
    ctx.lineTo(x + 18, shoulder + 12);
    ctx.quadraticCurveTo(x + 19, shoulder, x + 8, shoulder - 4);
    ctx.lineTo(x + 8, neck);
    ctx.closePath();
  };
  if (share > 0) {
    // The water, up to its level, with a gentle ripple on top.
    const level = base - 2 - share * (base - 2 - (shoulder + 2));
    ctx.save();
    body();
    ctx.clip();
    ctx.fillStyle = 'rgba(95,160,210,0.75)';
    ctx.beginPath();
    ctx.moveTo(x - 22, level + Math.sin(time * 2) * 1.2);
    ctx.quadraticCurveTo(x, level - 2 + Math.sin(time * 2 + 1) * 1.5, x + 22, level + Math.sin(time * 2 + 2) * 1.2);
    ctx.lineTo(x + 22, base + 2);
    ctx.lineTo(x - 22, base + 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.strokeStyle = '#6f93ab';
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  body();
  ctx.stroke();
  // The rim, and a highlight down the glass.
  ctx.beginPath();
  ctx.roundRect(x - 10, neck - 4, 20, 5, 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 11, shoulder + 10);
  ctx.lineTo(x - 9, base - 8);
  ctx.stroke();
}

/** One four-pointed star (a glimmer's sparkle). */
function star(ctx: CanvasRenderingContext2D, x: number, y: number, k: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y - k * 1.8);
  ctx.lineTo(x + k * 0.45, y - k * 0.45);
  ctx.lineTo(x + k * 1.8, y);
  ctx.lineTo(x + k * 0.45, y + k * 0.45);
  ctx.lineTo(x, y + k * 1.8);
  ctx.lineTo(x - k * 0.45, y + k * 0.45);
  ctx.lineTo(x - k * 1.8, y);
  ctx.lineTo(x - k * 0.45, y - k * 0.45);
  ctx.closePath();
}

/**
 * Two things that go together glimmer (thirteenth pass, Rob): a ring of four-pointed stars that twinkle over each of them
 * for a moment (and over the window, for the plant put under one). Told by the star shapes, not by a colour.
 */
export function drawGlimmer(ctx: CanvasRenderingContext2D, x: number, y: number, left: number, time: number): void {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, left * 2.5));
  ctx.fillStyle = '#fffbe8';
  ctx.strokeStyle = '#c9952e';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + time * 0.8;
    const k = 3.5 + 2.5 * (0.5 + 0.5 * Math.sin(time * 7 + i * 2.1));
    star(ctx, x + Math.cos(a) * 26, y + Math.sin(a) * 12, k);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** Where a thing's glimmer shows: just over its top. */
export function glimmerHeight(kind: string, state: string): number {
  if (kind === 'plant') return FLOOR_Y - 34 - PLANT_STEM[plantStage(state)] - 18;
  if (kind === 'bed') return FLOOR_Y - 60;
  if (kind === 'urn') return FLOOR_Y - 66;
  return FLOOR_Y - 76;
}
