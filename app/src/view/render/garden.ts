// The plant and the water (thirteenth pass): the plant at each stage, the urn, and the glimmer of two things that go together.

import { PLANT_STAGES, fruitOnPlant, inFlower } from '../../core/index.ts';
import { floorShadow, solid, solidEllipse, solidRect, tone } from './finish.ts';
import { drawHangingFruit } from './fruit.ts';
import { FLOOR_Y, ellipse } from './stage.ts';

const LEAF = '#62905a';
const PETAL = '#e7b25a';
// (Pale against the dark tea, so it shows in grayscale.)
const TEA_LEAF = '#cfdcab';
const TEA = '#7c4f22';
const POT = '#b86e4b';

/** How tall the plant's stem is at each stage (stage pixels above the soil). */
export const PLANT_STEM = [14, 30, 52, 70, 80];

export function plantStage(state: string): number {
  // (H2b: in flower with fruit, it is the flower; spent, it is as tall as the bud, with no flower.)
  if (inFlower(state)) return PLANT_STAGES.length - 1;
  if (state === 'spent') return PLANT_STAGES.length - 2;
  return Math.max(0, (PLANT_STAGES as readonly string[]).indexOf(state));
}

/** One leaf: a pointed oval from the stem, out to one side, with a paler midrib. */
function leaf(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, side: number, tilt: number, color = LEAF): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(side * (0.9 - tilt));
  solid(ctx, color, { x: Math.min(0, side * len), y: -len * 0.45, w: len, h: len * 0.75 }, () => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(side * len * 0.5, -len * 0.45, side * len, 0);
    ctx.quadraticCurveTo(side * len * 0.5, len * 0.3, 0, 0);
  }, { dark: 0.24 });
  ctx.strokeStyle = tone(color, 0.25);
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(side * 1.5, -0.5);
  ctx.quadraticCurveTo(side * len * 0.5, -len * 0.12, side * len * 0.85, -0.3);
  ctx.stroke();
  ctx.restore();
}

/**
 * The plant in its pot (thirteenth pass). It grows a stage at a time: a sprout, a seedling, leafy, a bud, a flower. Each
 * stage is taller with more leaves, so the stages are told apart by shape and size, not colour. Watered, its soil is dark
 * and shines.
 */
export function drawPlant(ctx: CanvasRenderingContext2D, x: number, state: string, watered: boolean, time: number, pulled = 0): void {
  const stage = plantStage(state);
  const soil = FLOOR_Y - 34;
  floorShadow(ctx, x, FLOOR_Y + 10, 22, 5);
  // The stem and leaves, behind the pot's rim.
  const top = soil - PLANT_STEM[stage];
  const sway = Math.sin(time * 1.3 + x) * (1.5 + stage * 0.5);
  ctx.strokeStyle = tone(LEAF, -0.12);
  ctx.lineWidth = 2.6 + stage * 0.35;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, soil);
  ctx.quadraticCurveTo(x - 3, (soil + top) / 2, x + sway, top);
  ctx.stroke();
  const pairs = stage === 0 ? 1 : stage === 1 ? 1 : stage === 2 ? 2 : 3;
  for (let k = 0; k < pairs; k++) {
    const t = pairs === 1 ? 0.95 : 0.35 + (k / (pairs - 1)) * 0.5;
    const ly = soil - PLANT_STEM[stage] * t;
    const lx = x + sway * t;
    const len = stage === 0 ? 8 : 12 + stage * 3 - k * 2;
    // (TE: a leaf pulled off leaves a gap, from the bottom up, right then left.)
    if (!(stage >= 2 && pulled > 2 * k + 1)) leaf(ctx, lx, ly, len, -1, k * 0.15);
    if (!(stage >= 2 && pulled > 2 * k)) leaf(ctx, lx, ly, len, 1, k * 0.15);
  }
  if (state === 'spent') {
    // Spent (H2b): the flower gone, a bare stalk with a dry, drooping tip where it was.
    ctx.strokeStyle = '#8a6c46';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + sway, top);
    ctx.quadraticCurveTo(x + sway + 6, top - 8, x + sway + 9, top - 2);
    ctx.stroke();
    solidEllipse(ctx, '#8a6c46', x + sway + 9, top - 1, 2.2, 3);
  } else if (stage === 3) {
    // A bud: a closed teardrop on top, the petals' colour just showing at its tip.
    solid(ctx, tone(LEAF, 0.1), { x: x + sway - 7, y: top - 16, w: 14, h: 18 }, () => {
      ctx.beginPath();
      ctx.moveTo(x + sway, top - 16);
      ctx.quadraticCurveTo(x + sway + 8, top - 4, x + sway, top + 2);
      ctx.quadraticCurveTo(x + sway - 8, top - 4, x + sway, top - 16);
    }, { round: true });
    ctx.fillStyle = PETAL;
    ctx.beginPath();
    ctx.moveTo(x + sway, top - 16);
    ctx.quadraticCurveTo(x + sway + 3, top - 11, x + sway, top - 8);
    ctx.quadraticCurveTo(x + sway - 3, top - 11, x + sway, top - 16);
    ctx.fill();
  } else if (stage === 4) {
    // In flower: five rounded petals around a dark middle.
    const fx = x + sway;
    const fy = top - 8;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + time * 0.2;
      const px = fx + Math.cos(a) * 9.5;
      const py = fy + Math.sin(a) * 9.5;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(a);
      solid(ctx, PETAL, { x: -8, y: -6.5, w: 16, h: 13 }, () => ellipse(ctx, 0, 0, 8.5, 6.8), { round: true, dark: 0.22 });
      ctx.restore();
    }
    solidEllipse(ctx, '#6f4a2c', fx, fy, 5.5, 5.5);
    // Its fruit (H2b): one or two plums hanging from the upper leaves, the first on the right.
    const n = fruitOnPlant(state);
    const ly = soil - PLANT_STEM[stage] * 0.85;
    if (n >= 1) drawHangingFruit(ctx, x + sway * 0.85 + 16, ly, time, 1);
    if (n >= 2) drawHangingFruit(ctx, x + sway * 0.85 - 16, ly, time, -1);
  }
  ctx.lineCap = 'butt';
  // The pot: a terracotta flowerpot with a rim.
  solid(ctx, POT, { x: x - 18, y: soil + 6, w: 36, h: FLOOR_Y + 8 - soil - 6 }, () => {
    ctx.beginPath();
    ctx.moveTo(x - 18, soil + 6);
    ctx.lineTo(x + 18, soil + 6);
    ctx.lineTo(x + 13, FLOOR_Y + 8);
    ctx.lineTo(x - 13, FLOOR_Y + 8);
    ctx.closePath();
  });
  solidRect(ctx, tone(POT, 0.06), x - 21, soil - 2, 42, 10, 2.5);
  ctx.fillStyle = watered ? '#3a2818' : '#7a5c40';
  ellipse(ctx, x, soil - 1, 17, 3.5);
  ctx.fill();
  if (watered) {
    // Wet soil shines.
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ellipse(ctx, x - 6, soil - 2, 4, 1.2);
    ctx.fill();
    ellipse(ctx, x + 7, soil - 1, 2.5, 0.9);
    ctx.fill();
  }
}

/**
 * The glass urn of water (thirteenth pass): a clear jar, filled to how many drinks are left. Empty, it is just the glass,
 * so it plainly looks empty.
 */
export function drawUrn(ctx: CanvasRenderingContext2D, x: number, share: number, time: number, tea = false): void {
  const base = FLOOR_Y + 8;
  const shoulder = FLOOR_Y - 38;
  const neck = FLOOR_Y - 50;
  floorShadow(ctx, x, FLOOR_Y + 10, 20, 5);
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
  // The glass itself: barely tinted, so an empty jar is plainly empty.
  ctx.fillStyle = 'rgba(225,238,245,0.35)';
  body();
  ctx.fill();
  if (share > 0) {
    // The water, up to its level, with a gentle ripple on top and a lighter surface.
    const level = base - 2 - share * (base - 2 - (shoulder + 2));
    ctx.save();
    body();
    ctx.clip();
    const surface = (dy: number): void => {
      ctx.beginPath();
      ctx.moveTo(x - 22, level + dy + Math.sin(time * 2) * 1.2);
      ctx.quadraticCurveTo(x, level - 2 + dy + Math.sin(time * 2 + 1) * 1.5, x + 22, level + dy + Math.sin(time * 2 + 2) * 1.2);
      ctx.lineTo(x + 22, base + 2);
      ctx.lineTo(x - 22, base + 2);
      ctx.closePath();
    };
    solid(ctx, tea ? TEA : '#7fa9c8', { x: x - 18, y: level, w: 36, h: base - level }, () => surface(0), { dark: 0.2 });
    ctx.strokeStyle = 'rgba(235,245,252,0.9)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x - 22, level + Math.sin(time * 2) * 1.2);
    ctx.quadraticCurveTo(x, level - 2 + Math.sin(time * 2 + 1) * 1.5, x + 22, level + Math.sin(time * 2 + 2) * 1.2);
    ctx.stroke();
    // (TE: tea is darker, and a leaf floats on it: by shape and lightness, not colour.)
    if (tea) {
      leaf(ctx, x - 10, level + 5 + Math.sin(time * 2) * 1.2, 13, 1, 0.9, TEA_LEAF);
      if (share > 0.4) leaf(ctx, x + 8, level + 17 + Math.sin(time * 1.4) * 1.5, 11, -1, 0.5, TEA_LEAF);
    }
    ctx.restore();
  }
  // The glass's edge: a thin grey-blue line, darker on the shadow side.
  ctx.strokeStyle = '#7f98a9';
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  body();
  ctx.stroke();
  ctx.lineJoin = 'miter';
  ctx.fillStyle = 'rgba(225,238,245,0.6)';
  ctx.strokeStyle = '#7f98a9';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(x - 10, neck - 4, 20, 5, 2);
  ctx.fill();
  ctx.stroke();
  // Light on the glass.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 11, shoulder + 10);
  ctx.lineTo(x - 9.5, base - 8);
  ctx.stroke();
  ctx.lineCap = 'butt';
}

/** A leaf pulled off the plant (TE), lying on the floor: a pointed oval with its stalk and midrib. */
export function drawPulledLeaf(ctx: CanvasRenderingContext2D, x: number): void {
  const y = FLOOR_Y + 1;
  floorShadow(ctx, x, FLOOR_Y + 8, 17, 3.5);
  ctx.save();
  ctx.strokeStyle = tone(LEAF, -0.3);
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 21, y + 5);
  ctx.quadraticCurveTo(x - 17, y + 2, x - 12, y);
  ctx.stroke();
  ctx.restore();
  leaf(ctx, x - 14, y + 1, 33, 1, 1.15);
}

/** The flower picked off the plant (TE): on its side on the floor, its stem along it with one small leaf. */
export function drawPickedFlower(ctx: CanvasRenderingContext2D, x: number): void {
  floorShadow(ctx, x, FLOOR_Y + 9, 22, 4);
  const fx = x + 9;
  const fy = FLOOR_Y - 7;
  ctx.save();
  ctx.strokeStyle = tone(LEAF, -0.12);
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 23, FLOOR_Y + 6);
  ctx.quadraticCurveTo(x - 8, FLOOR_Y + 6, fx, fy + 3);
  ctx.stroke();
  ctx.restore();
  leaf(ctx, x - 12, FLOOR_Y + 5, 12, -1, 0.2);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.4;
    ctx.save();
    ctx.translate(fx + Math.cos(a) * 8.5, fy + Math.sin(a) * 7.5);
    ctx.rotate(a);
    solid(ctx, PETAL, { x: -8, y: -6.5, w: 16, h: 13 }, () => ellipse(ctx, 0, 0, 7.6, 6), { round: true, dark: 0.22 });
    ctx.restore();
  }
  solidEllipse(ctx, '#6f4a2c', fx, fy, 5, 4.6);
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
 * for a moment (and over the window, for the plant put under one). Told by the star shapes, not by a colour. (Look Pass:
 * each star sits in a soft warm halo, so it shows on the pale wall without an outline.)
 */
export function drawGlimmer(ctx: CanvasRenderingContext2D, x: number, y: number, left: number, time: number): void {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, left * 2.5));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + time * 0.8;
    const k = 3.5 + 2.5 * (0.5 + 0.5 * Math.sin(time * 7 + i * 2.1));
    const sx = x + Math.cos(a) * 26;
    const sy = y + Math.sin(a) * 12;
    const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, k * 2.6);
    halo.addColorStop(0, 'rgba(214,160,60,0.55)');
    halo.addColorStop(1, 'rgba(214,160,60,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sx, sy, k * 2.6, 0, Math.PI * 2);
    ctx.fill();
    star(ctx, sx, sy, k);
    ctx.fillStyle = '#fffaf0';
    ctx.fill();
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
