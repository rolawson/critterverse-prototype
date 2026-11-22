// How the room's things are finished (the Look Pass, 11/22): one way of colouring every thing, so they read as one set.
// Rob chose "soft light" of three (soft flat, two-tone, soft light; the sheet is in status/pictures/look-pass): smooth
// light and shade, lit from the upper left, nearest the concept art. No ink outlines and no comic marks: a shape is told
// from the wall by its own light and dark, and a state by shape and lightness, never by a colour alone (Rob is red-green
// colour blind).

import { ellipse } from './stage.ts';

/** A box: left, top, width and height, in stage pixels. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const DARK = [42, 30, 24];

function parse(hex: string): number[] {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : [128, 128, 128];
}

function hex(c: number[]): string {
  return '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

/** A colour made lighter (k > 0, toward white) or darker (k < 0, toward a warm near-black), as #rrggbb. */
export function tone(base: string, k: number): string {
  const c = parse(base);
  const to = k >= 0 ? [255, 250, 240] : DARK;
  const t = Math.min(1, Math.abs(k));
  return hex(c.map((v, i) => v + (to[i] - v) * t));
}

/** The same colour at an alpha, as rgba(). */
export function alpha(base: string, a: number): string {
  const c = parse(base);
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}

export interface SolidOptions {
  /** Round things get a round light (a ball, a pot's belly); others a light across them. */
  round?: boolean;
  /** How much darker the shadow side is, and how much lighter the lit side (0 to 1). */
  dark?: number;
  light?: number;
}

/**
 * Fill a shape (`path` traces it) in its colour, in soft light: lighter toward the upper left, darkening away from it.
 * A round thing gets a round light (a ball, a pot's belly); others a light across them.
 */
export function solid(ctx: CanvasRenderingContext2D, base: string, b: Box, path: () => void, o: SolidOptions = {}): void {
  let g: CanvasGradient;
  if (o.round) {
    const cx = b.x + b.w * 0.36;
    const cy = b.y + b.h * 0.3;
    g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(b.w, b.h) * 0.85);
  } else {
    g = ctx.createLinearGradient(b.x, b.y, b.x + b.w * 0.9, b.y + b.h * 0.6);
  }
  g.addColorStop(0, tone(base, o.light ?? 0.16));
  g.addColorStop(0.45, base);
  g.addColorStop(1, tone(base, -(o.dark ?? 0.28)));
  path();
  ctx.fillStyle = g;
  ctx.fill();
}

/**
 * Soft light and shade laid over an ellipse or a rounded box already painted in several colours (a beach ball, a
 * painted box with a panel on it).
 */
export function shadeOver(ctx: CanvasRenderingContext2D, b: Box, shape: 'ellipse' | number, o: SolidOptions = {}): void {
  ctx.save();
  ctx.beginPath();
  if (shape === 'ellipse') ctx.ellipse(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2, 0, 0, Math.PI * 2);
  else ctx.roundRect(b.x, b.y, b.w, b.h, shape);
  ctx.clip();
  const cx = b.x + b.w * 0.36;
  const cy = b.y + b.h * 0.3;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(b.w, b.h) * 0.85);
  g.addColorStop(0, `rgba(255,250,240,${o.light ?? 0.22})`);
  g.addColorStop(0.45, 'rgba(255,250,240,0)');
  g.addColorStop(1, `rgba(42,30,24,${o.dark ?? 0.3})`);
  ctx.fillStyle = g;
  ctx.fillRect(b.x - 4, b.y - 4, b.w + 8, b.h + 8);
  ctx.restore();
}

/** An ellipse, finished (`solid` for a round thing). */
export function solidEllipse(ctx: CanvasRenderingContext2D, base: string, x: number, y: number, rx: number, ry: number, o: SolidOptions = {}): void {
  solid(ctx, base, { x: x - rx, y: y - ry, w: 2 * rx, h: 2 * ry }, () => ellipse(ctx, x, y, rx, ry), { round: true, ...o });
}

/** A rounded rectangle, finished. */
export function solidRect(ctx: CanvasRenderingContext2D, base: string, x: number, y: number, w: number, h: number, r: number, o: SolidOptions = {}): void {
  solid(ctx, base, { x, y, w, h }, () => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }, o);
}

/** A soft shine on a glossy thing. */
export function shine(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0, a = 0.35): void {
  ctx.fillStyle = `rgba(255,255,255,${a})`;
  ellipse(ctx, x, y, rx, ry, rot);
  ctx.fill();
}

/** The soft shadow a thing casts on the floor, fading out at its edge. */
export function floorShadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry = 5): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
  g.addColorStop(0, 'rgba(60,40,20,0.2)');
  g.addColorStop(1, 'rgba(60,40,20,0)');
  ctx.fillStyle = g;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  ctx.translate(-x, -y);
  ctx.beginPath();
  ctx.arc(x, y, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Steam (a hot thing, by shape: H1, X1): three soft wisps rising, wide at the foot and thinning out as they fade, white
 * with a faint grey edge so they show on the pale wall.
 */
export function drawWisps(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, spread = 11, height = 30): void {
  ctx.save();
  const n = 12;
  for (let i = 0; i < 3; i++) {
    const dx = (i - 1) * spread;
    const rise = ((time * 0.45 + i / 3) % 1) * 7;
    const pts: [number, number, number][] = [];
    for (let j = 0; j <= n; j++) {
      const t = j / n;
      const py = y - rise - t * height;
      const px = x + dx * (1 - t * 0.35) + Math.sin(t * 5.5 + time * 2 + i * 2.1) * (1.2 + t * 4);
      pts.push([px, py, 3.4 * Math.pow(1 - t, 0.6) + 0.5]);
    }
    const ribbon = (extra: number): void => {
      ctx.beginPath();
      pts.forEach(([px, py, w], j) => (j === 0 ? ctx.moveTo(px - w - extra, py) : ctx.lineTo(px - w - extra, py)));
      for (let j = pts.length - 1; j >= 0; j--) ctx.lineTo(pts[j][0] + pts[j][2] + extra, pts[j][1]);
      ctx.closePath();
    };
    const fade = (c: string, a: number): CanvasGradient => {
      const g = ctx.createLinearGradient(0, y - rise, 0, y - rise - height);
      g.addColorStop(0, alpha(c, a * 0.6));
      g.addColorStop(0.25, alpha(c, a));
      g.addColorStop(1, alpha(c, 0));
      return g;
    };
    ribbon(1.3);
    ctx.fillStyle = fade('#5a6470', 0.26);
    ctx.fill();
    ribbon(0);
    ctx.fillStyle = fade('#ffffff', 0.95);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Frost (a cold thing, by shape: H1, X1): a white crust along the front lip of a rim (centred on x, y, `half` wide each
 * side, curving down `ry` at the middle), with icicles hanging from it and a glint or two. It sits on the thing's rim,
 * on the outside, so it reads as ice on the thing and not as a mark over it.
 */
export function drawIcicles(ctx: CanvasRenderingContext2D, x: number, y: number, half: number, ry = 0): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const lip = (t: number): [number, number] => [x + half * t, y + ry * Math.sqrt(Math.max(0, 1 - t * t))];
  const n = Math.max(3, Math.round(half / 4.5));
  const drips = (): void => {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const t = -0.82 + (1.64 * i) / Math.max(1, n - 1);
      const [px, py] = lip(t);
      const len = 3.5 + 7 * Math.abs(Math.sin(i * 2.3 + 0.7)) * (1 - 0.6 * Math.abs(t));
      const w = 1.9;
      ctx.moveTo(px - w, py);
      ctx.lineTo(px + 0.3, py + len);
      ctx.lineTo(px + w, py);
      ctx.closePath();
    }
  };
  const crust = (): void => {
    ctx.beginPath();
    for (let k = 0; k <= 24; k++) {
      const [px, py] = lip(-1 + k / 12);
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
  };
  drips();
  ctx.strokeStyle = 'rgba(60,85,120,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  crust();
  ctx.lineWidth = 5.5;
  ctx.stroke();
  drips();
  ctx.fillStyle = '#eef5fc';
  ctx.fill();
  crust();
  ctx.strokeStyle = '#f7fbff';
  ctx.lineWidth = 3.4;
  ctx.stroke();
  // Two glints on the crust.
  for (const [t, k] of [[-0.5, 3], [0.45, 2.3]] as const) {
    const [px, py] = lip(t);
    glint(ctx, px, py - 0.5, k);
  }
  ctx.restore();
}

/** Frost along a curve (a jar's shoulder, from (x0, y0) bending through (cx, cy) to (x1, y1)): a white crust and a glint. */
export function drawFrostLine(ctx: CanvasRenderingContext2D, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(cx, cy, x1, y1);
  ctx.strokeStyle = 'rgba(60,85,120,0.45)';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = '#f4f9ff';
  ctx.lineWidth = 3;
  ctx.stroke();
  glint(ctx, (x0 + 2 * cx + x1) / 4, (y0 + 2 * cy + y1) / 4, 2.4);
  ctx.restore();
}

/** A small four-pointed glint. */
export function glint(ctx: CanvasRenderingContext2D, x: number, y: number, k: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y - k * 1.6);
  ctx.lineTo(x + k * 0.35, y - k * 0.35);
  ctx.lineTo(x + k * 1.6, y);
  ctx.lineTo(x + k * 0.35, y + k * 0.35);
  ctx.lineTo(x, y + k * 1.6);
  ctx.lineTo(x - k * 0.35, y + k * 0.35);
  ctx.lineTo(x - k * 1.6, y);
  ctx.lineTo(x - k * 0.35, y - k * 0.35);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
}

/** A flame, from its foot at (x, y) up `h` pixels and `w` wide, swaying; an outer flame and a pale heart. */
export function drawFlame(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, time: number, seed = 0): void {
  const flicker = 1 + 0.12 * Math.sin(time * 11 + seed) + 0.07 * Math.sin(time * 23 + seed * 2);
  const sway = (w / 5) * Math.sin(time * 6 + seed);
  const tongue = (hw: number, hh: number, s: number): void => {
    ctx.beginPath();
    ctx.moveTo(x + s, y - hh * flicker);
    ctx.bezierCurveTo(x + hw * 0.5, y - hh * 0.55, x + hw * 1.05, y - hh * 0.2, x, y);
    ctx.bezierCurveTo(x - hw * 1.05, y - hh * 0.2, x - hw * 0.5, y - hh * 0.55, x + s, y - hh * flicker);
  };
  const g = ctx.createLinearGradient(0, y, 0, y - h);
  g.addColorStop(0, '#f0a040');
  g.addColorStop(1, '#e07a2a');
  ctx.fillStyle = g;
  tongue(w / 2, h, sway);
  ctx.fill();
  ctx.fillStyle = '#f7c766';
  tongue(w * 0.32, h * 0.62, sway * 0.6);
  ctx.fill();
  ctx.fillStyle = '#fff1cc';
  tongue(w * 0.14, h * 0.3, sway * 0.3);
  ctx.fill();
}

/** A warm glow round a flame (soft, so the flame stays the thing you see). */
export function drawGlow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, a = 0.35): void {
  const g = ctx.createRadialGradient(x, y, 2, x, y, r);
  g.addColorStop(0, `rgba(255,185,100,${a})`);
  g.addColorStop(1, 'rgba(255,185,100,0)');
  ctx.fillStyle = g;
  ellipse(ctx, x, y, r, r);
  ctx.fill();
}

/** A few tiny flies circling over something gone off: dark specks with a faint flicker of wings. */
export function drawFlies(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
  for (let i = 0; i < 3; i++) {
    const a = time * (2.2 + i * 0.4) + i * 2.1;
    const fx = x + Math.cos(a) * (13 + i * 3);
    const fy = y - 9 - i * 6 + Math.sin(a * 1.3) * 5;
    const flap = Math.abs(Math.sin(time * 30 + i)) * 0.8 + 0.8;
    ctx.fillStyle = 'rgba(225,232,240,0.55)';
    ellipse(ctx, fx - 1.3, fy - 2, 1.4, flap, -0.5);
    ctx.fill();
    ellipse(ctx, fx + 1.3, fy - 2, 1.4, flap, 0.5);
    ctx.fill();
    ctx.fillStyle = '#231d1a';
    ellipse(ctx, fx, fy, 2.3, 1.8);
    ctx.fill();
  }
}

/**
 * Sound going out from something (the jambox playing, the doll's squeak): thin arcs on one side or both, spreading and
 * fading, `rings` of them starting in turn, each `1 / speed` seconds long.
 */
export function drawSoundRings(ctx: CanvasRenderingContext2D, x: number, y: number, r0: number, time: number, sides: number[] = [-1, 1], rings = 2, speed = 0.9): void {
  ctx.save();
  ctx.lineCap = 'round';
  const fade = ctx.globalAlpha;
  for (let k = 0; k < rings; k++) {
    const t = (time * speed + k / rings) % 1;
    const r = r0 + t * 16;
    ctx.globalAlpha = fade * Math.sin(t * Math.PI) * 0.85;
    for (const side of sides) {
      const a0 = side > 0 ? -0.55 : Math.PI - 0.55;
      ctx.strokeStyle = 'rgba(70,60,55,0.35)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(x, y, r, a0, a0 + 1.1);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
  }
  ctx.restore();
}
