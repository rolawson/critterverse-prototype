// Draws the room from simulation state. Shapes only: no sprites, no art pipeline.
// Nothing in here changes the simulation. Swap this file and the game looks different;
// the pet behaves the same.

import { CLASSES, DRIVES, PLANT_STAGES, PLATFORM_HALF_WIDTH, ROOMS, TICK_HZ, VERBS, canGoOnPlatform, letDownBy, roomWidth, visibility } from '../core/index.ts';
import type { Critter, SimState } from '../core/index.ts';

/**
 * The room is drawn in stage pixels: 430 high, and as wide as the room needs (8.6 pixels a room unit, plus a margin
 * at each end). The canvas shows a window onto it, STAGE_W wide (narrower on a phone), that scrolls sideways.
 */
export const STAGE_W = 1000;
/** On a narrow screen the window shows less of the room, so things stay big enough to tap. */
export const STAGE_W_NARROW = 640;
export const STAGE_H = 430;
const FLOOR_Y = 340;
/** How high the bed's and the trampoline's tops are above the floor: the pet stands there to bounce. */
const BED_TOP = 18;
const TRAMPOLINE_TOP = 30;
/** How high the floating platform's top is above the floor: where the pet stands up there. */
const PLATFORM_TOP = 165;
const LEFT = 70;
/** Stage pixels per room unit. (The classic room, 100 units, fills 1000 pixels exactly, as it always has.) */
const PX_PER_UNIT = 8.6;
/** A thing the pet holds is drawn this much higher, at its mouth. */
const HELD_LIFT = 34;
const BADGE_R = 17;
const DISTRESS = DRIVES.indexOf('distress');
const HUNGER = DRIVES.indexOf('hunger');
const TIREDNESS = DRIVES.indexOf('tiredness');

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
const view = { left: 0, width: STAGE_W };

/** Positions at the previous tick, so movement can be drawn smoothly between ticks. */
export interface Previous {
  /** Each critter's x, in the room's order (C1a: there can be two). */
  petX: number[];
  objectX: number[];
}

export function snapshotPositions(s: SimState): Previous {
  return { petX: s.critters.map((c) => c.pet.x), objectX: s.objects.map((o) => o.x) };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Blend two #rrggbb colours. t = 0 gives a, t = 1 gives b. Anything else is returned as it came. */
function mix(a: string, b: string, t: number): string {
  const parse = (hex: string): number[] | null => {
    const m = /^#([0-9a-f]{6})$/i.exec(hex);
    return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null;
  };
  const pa = parse(a);
  const pb = parse(b);
  if (!pa || !pb) return a;
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * t)).join(',')})`;
}

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, rot = 0): void {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2);
}

function drawRoom(ctx: CanvasRenderingContext2D, width: number, windows: readonly (readonly [number, number])[]): void {
  const wall = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
  wall.addColorStop(0, '#fdf3e3');
  wall.addColorStop(1, '#f8e7d0');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, width, FLOOR_Y);
  ctx.fillStyle = '#e9cfa9';
  ctx.fillRect(0, FLOOR_Y - 8, width, STAGE_H - FLOOR_Y + 8);
  ctx.fillStyle = '#dcbd92';
  ctx.fillRect(0, FLOOR_Y - 8, width, 6);
  // The windows (thirteenth pass: part of the room, so a plant under one grows faster). Each is drawn from where it
  // starts to where it ends along the wall.
  for (const [a, b] of windows) {
    const wx = roomToPx(a);
    const ww = roomToPx(b) - wx;
    ctx.fillStyle = '#d7ecf5';
    ctx.strokeStyle = '#fffaf2';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(wx, 50, ww, 110, 14);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(wx + ww / 2, 50);
    ctx.lineTo(wx + ww / 2, 160);
    ctx.moveTo(wx, 105);
    ctx.lineTo(wx + ww, 105);
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  // The walls at each end.
  ctx.fillStyle = '#ead9bf';
  ctx.fillRect(0, 0, 10, FLOOR_Y - 8);
  ctx.fillRect(width - 10, 0, 10, FLOOR_Y - 8);
}

function drawAttentionRing(ctx: CanvasRenderingContext2D, x: number, time: number, pointed: number): void {
  ctx.save();
  ctx.setLineDash([7, 7]);
  ctx.lineDashOffset = -time * 20;
  ctx.strokeStyle = 'rgba(226,112,58,0.85)';
  ctx.lineWidth = 3;
  ellipse(ctx, x, FLOOR_Y + 14, 58, 13);
  ctx.stroke();
  ctx.restore();
  if (pointed > 0.05) {
    ctx.strokeStyle = `rgba(226,112,58,${Math.min(0.6, pointed)})`;
    ctx.lineWidth = 3;
    ellipse(ctx, x, FLOOR_Y + 14, 58 + (1 - pointed) * 40, 13 + (1 - pointed) * 9);
    ctx.stroke();
  }
}

function drawPlate(ctx: CanvasRenderingContext2D, x: number): void {
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  ellipse(ctx, x, FLOOR_Y + 12, 44, 8);
  ctx.fill();
  ctx.fillStyle = '#f3f6f8';
  ctx.strokeStyle = '#c9d3da';
  ctx.lineWidth = 2;
  ellipse(ctx, x, FLOOR_Y + 4, 42, 10);
  ctx.fill();
  ctx.stroke();
}

/** The fruit, centred on (x, y). On its plate y is FLOOR_Y - 20. */
function drawFruit(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = '#e2523f';
  ellipse(ctx, x - 7, y, 19, 21);
  ctx.fill();
  ellipse(ctx, x + 7, y, 19, 21);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ellipse(ctx, x - 11, y - 8, 5, 8, -0.4);
  ctx.fill();
  ctx.strokeStyle = '#7a4a2a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y - 18);
  ctx.quadraticCurveTo(x + 2, y - 28, x + 6, y - 30);
  ctx.stroke();
  ctx.fillStyle = '#6aaa4f';
  ellipse(ctx, x + 14, y - 28, 9, 4.5, -0.5);
  ctx.fill();
}

function drawBall(ctx: CanvasRenderingContext2D, x: number): void {
  const r = 24;
  const y = FLOOR_Y - r + 6;
  ctx.fillStyle = 'rgba(0,0,0,0.1)';
  ellipse(ctx, x, FLOOR_Y + 10, 24, 6);
  ctx.fill();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(x / r);
  ctx.fillStyle = '#4f8fd9';
  ellipse(ctx, 0, 0, r, r);
  ctx.fill();
  ctx.fillStyle = '#ffd54a';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, r, -0.5, 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, r, Math.PI - 0.5, Math.PI + 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ellipse(ctx, x - 8, y - 9, 6, 4, -0.6);
  ctx.fill();
}

function drawBed(ctx: CanvasRenderingContext2D, x: number): void {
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

/** A candle in a dish. Lit, it has a flickering flame and a warm glow. */
function drawCandle(ctx: CanvasRenderingContext2D, x: number, lit: boolean, time: number): void {
  ctx.fillStyle = 'rgba(0,0,0,0.1)';
  ellipse(ctx, x, FLOOR_Y + 10, 24, 5);
  ctx.fill();
  if (lit) {
    const glow = ctx.createRadialGradient(x, FLOOR_Y - 66, 4, x, FLOOR_Y - 66, 70);
    glow.addColorStop(0, 'rgba(255,196,90,0.45)');
    glow.addColorStop(1, 'rgba(255,196,90,0)');
    ctx.fillStyle = glow;
    ellipse(ctx, x, FLOOR_Y - 66, 70, 70);
    ctx.fill();
  }
  ctx.fillStyle = '#c99a5b';
  ellipse(ctx, x, FLOOR_Y + 4, 22, 6);
  ctx.fill();
  ctx.fillStyle = '#fbf3e4';
  ctx.strokeStyle = '#e7d8bd';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x - 9, FLOOR_Y - 46, 18, 48, 4);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#3b3029';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, FLOOR_Y - 46);
  ctx.lineTo(x, FLOOR_Y - 53);
  ctx.stroke();
  if (!lit) return;
  const flicker = 1 + 0.12 * Math.sin(time * 13) + 0.08 * Math.sin(time * 29);
  const sway = 1.5 * Math.sin(time * 7);
  ctx.fillStyle = '#ffb13b';
  ctx.beginPath();
  ctx.moveTo(x + sway, FLOOR_Y - 53 - 24 * flicker);
  ctx.quadraticCurveTo(x + 10, FLOOR_Y - 58, x, FLOOR_Y - 50);
  ctx.quadraticCurveTo(x - 10, FLOOR_Y - 58, x + sway, FLOOR_Y - 53 - 24 * flicker);
  ctx.fill();
  ctx.fillStyle = '#fff3c2';
  ellipse(ctx, x + sway * 0.5, FLOOR_Y - 58, 3.5, 6 * flicker);
  ctx.fill();
}

/** A rag doll sitting on the floor: round head, button eyes, a triangle dress. Squashed when it is being cuddled. */
function drawDoll(ctx: CanvasRenderingContext2D, x: number, cuddled: boolean): void {
  ctx.fillStyle = 'rgba(0,0,0,0.1)';
  ellipse(ctx, x, FLOOR_Y + 10, 22, 5);
  ctx.fill();
  const y = FLOOR_Y + (cuddled ? 4 : 0);
  ctx.fillStyle = '#7fb6a4';
  ctx.beginPath();
  ctx.moveTo(x, y - 34);
  ctx.lineTo(x + 18, y + 4);
  ctx.lineTo(x - 18, y + 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f2c9a5';
  ellipse(ctx, x - 13, y - 14, 4, 9, 0.6);
  ctx.fill();
  ellipse(ctx, x + 13, y - 14, 4, 9, -0.6);
  ctx.fill();
  ellipse(ctx, x, y - 42, 13, 13);
  ctx.fill();
  ctx.fillStyle = '#b4573f';
  ellipse(ctx, x, y - 52, 14, 6);
  ctx.fill();
  ctx.fillStyle = '#2f2a25';
  ellipse(ctx, x - 4.5, y - 42, 1.8, 1.8);
  ctx.fill();
  ellipse(ctx, x + 4.5, y - 42, 1.8, 1.8);
  ctx.fill();
  ctx.strokeStyle = '#b4573f';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y - 38, 3.5, 0.2, Math.PI - 0.2);
  ctx.stroke();
}

/** A lava lamp: a tapered glass on a metal base, with slow blobs rising and falling inside. */
/**
 * The lava lamp. On (thirteenth pass: it has a switch), it glows and its blobs rise and fall; off, the glass is pale and
 * the blobs lie still at the bottom.
 */
function drawLamp(ctx: CanvasRenderingContext2D, x: number, on: boolean, time: number): void {
  ctx.fillStyle = 'rgba(0,0,0,0.1)';
  ellipse(ctx, x, FLOOR_Y + 10, 22, 5);
  ctx.fill();
  if (on) {
    const glowAt = FLOOR_Y - 60;
    const glow = ctx.createRadialGradient(x, glowAt, 4, x, glowAt, 60);
    glow.addColorStop(0, 'rgba(240,110,160,0.25)');
    glow.addColorStop(1, 'rgba(240,110,160,0)');
    ctx.fillStyle = glow;
    ellipse(ctx, x, glowAt, 60, 60);
    ctx.fill();
  }
  // Base and cap.
  ctx.fillStyle = '#9aa3ad';
  ctx.beginPath();
  ctx.moveTo(x - 20, FLOOR_Y + 4);
  ctx.lineTo(x + 20, FLOOR_Y + 4);
  ctx.lineTo(x + 12, FLOOR_Y - 18);
  ctx.lineTo(x - 12, FLOOR_Y - 18);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 6, FLOOR_Y - 104);
  ctx.lineTo(x + 6, FLOOR_Y - 104);
  ctx.lineTo(x + 8, FLOOR_Y - 96);
  ctx.lineTo(x - 8, FLOOR_Y - 96);
  ctx.closePath();
  ctx.fill();
  // The glass: wide at the bottom, narrow at the top.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - 12, FLOOR_Y - 18);
  ctx.lineTo(x + 12, FLOOR_Y - 18);
  ctx.lineTo(x + 8, FLOOR_Y - 96);
  ctx.lineTo(x - 8, FLOOR_Y - 96);
  ctx.closePath();
  ctx.fillStyle = on ? '#ffd8e6' : '#efe6ea';
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = on ? '#ef5f93' : '#b98a9c';
  if (on) {
    for (let i = 0; i < 4; i++) {
      const phase = time * (0.25 + i * 0.07) + i * 1.7;
      const by = FLOOR_Y - 26 - (0.5 - 0.5 * Math.cos(phase)) * 62;
      const r = 5 + 2.5 * Math.sin(phase * 1.3 + i);
      ellipse(ctx, x + 3 * Math.sin(phase * 0.8 + i), by, r, r * (1.2 + 0.2 * Math.sin(phase * 2)));
      ctx.fill();
    }
  }
  ellipse(ctx, x, FLOOR_Y - 18, 14, on ? 6 : 9);
  ctx.fill();
  ctx.restore();
}

/** The lava lamp's light while it is on (thirteenth pass): a soft pink pool, as wide as its reach. */
function drawLampLight(ctx: CanvasRenderingContext2D, s: SimState, x: number): void {
  const r = s.critters[0].genome.world.lampLightRange * PX_PER_UNIT;
  if (r <= 0) return;
  const y = FLOOR_Y - 60;
  const g = ctx.createRadialGradient(x, y, 10, x, y, r);
  g.addColorStop(0, 'rgba(240,120,170,0.2)');
  g.addColorStop(1, 'rgba(240,120,170,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}

/** A small round trampoline seen from the side: a blue frame, a dark mat that dips when something lands on it, three legs. */
function drawTrampoline(ctx: CanvasRenderingContext2D, x: number, dip: number): void {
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

function drawJack(ctx: CanvasRenderingContext2D, x: number, open: boolean, time: number): void {
  ctx.fillStyle = 'rgba(0,0,0,0.1)';
  ellipse(ctx, x, FLOOR_Y + 10, 30, 6);
  ctx.fill();
  const top = FLOOR_Y - 42;
  ctx.fillStyle = '#e5574a';
  ctx.beginPath();
  ctx.roundRect(x - 24, top, 48, 46, 5);
  ctx.fill();
  ctx.fillStyle = '#ffd54a';
  for (let i = 0; i < 3; i++) ctx.fillRect(x - 24 + 6 + i * 15, top, 6, 46);
  // The handle on its side.
  ctx.strokeStyle = '#6b5a4a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + 24, top + 20);
  ctx.lineTo(x + 34, top + 20);
  ctx.lineTo(x + 34, top + 10);
  ctx.stroke();
  ctx.fillStyle = '#6b5a4a';
  ellipse(ctx, x + 34, top + 9, 3, 3);
  ctx.fill();
  if (!open) {
    ctx.fillStyle = '#c7493a';
    ctx.fillRect(x - 26, top - 5, 52, 7);
    return;
  }
  // The lid, flung back.
  ctx.fillStyle = '#c7493a';
  ctx.save();
  ctx.translate(x - 24, top);
  ctx.rotate(-2.2);
  ctx.fillRect(0, -6, 52, 7);
  ctx.restore();
  const bob = 6 * Math.sin(time * 6);
  const headY = top - 46 + bob;
  ctx.strokeStyle = '#8a8a8a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i <= 6; i++) {
    const y = top - ((top - headY - 14) * i) / 6;
    ctx.lineTo(x + (i % 2 ? 8 : -8), y);
  }
  ctx.stroke();
  ctx.fillStyle = '#fff4e6';
  ellipse(ctx, x, headY, 16, 16);
  ctx.fill();
  ctx.fillStyle = '#e5574a';
  ellipse(ctx, x, headY + 2, 4, 4);
  ctx.fill();
  ctx.fillStyle = '#2f2a25';
  ellipse(ctx, x - 6, headY - 5, 2, 2.5);
  ctx.fill();
  ellipse(ctx, x + 6, headY - 5, 2, 2.5);
  ctx.fill();
  ctx.fillStyle = '#4f8fd9';
  ctx.beginPath();
  ctx.moveTo(x - 14, headY - 10);
  ctx.lineTo(x, headY - 34);
  ctx.lineTo(x + 14, headY - 10);
  ctx.fill();
}

/**
 * A small round control drawn on a thing: the candle's "light it / blow it out", the open jack-in-the-box's "shut it".
 * Clicking it works the thing; clicking the thing itself still points at it, for naming.
 */
/** The floating platform: a wooden slab hanging in the air on a puff of cloud, bobbing a little. Its shadow is on the floor. */
function drawPlatform(ctx: CanvasRenderingContext2D, x: number, time: number): void {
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

/** A bowl of soup, steaming; or empty. */
function drawSoup(ctx: CanvasRenderingContext2D, x: number, full: boolean, time: number): void {
  const rim = FLOOR_Y - 26;
  ctx.fillStyle = 'rgba(0,0,0,0.09)';
  ellipse(ctx, x, FLOOR_Y + 11, 30, 6);
  ctx.fill();
  ctx.fillStyle = '#5f8fb8';
  ctx.beginPath();
  ctx.moveTo(x - 28, rim);
  ctx.quadraticCurveTo(x - 26, FLOOR_Y + 8, x, FLOOR_Y + 8);
  ctx.quadraticCurveTo(x + 26, FLOOR_Y + 8, x + 28, rim);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = full ? '#e8a24a' : '#d6e2ec';
  ctx.strokeStyle = '#4a7396';
  ctx.lineWidth = 2;
  ellipse(ctx, x, rim, 28, 6);
  ctx.fill();
  ctx.stroke();
  if (!full) return;
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (const dx of [-9, 3, 14]) {
    const sway = Math.sin(time * 2 + dx) * 3;
    ctx.beginPath();
    ctx.moveTo(x + dx, rim - 8);
    ctx.quadraticCurveTo(x + dx + 5 + sway, rim - 18, x + dx + sway, rim - 28);
    ctx.stroke();
  }
}

/** The jambox: a little speaker on legs. Playing, its cone pulses and notes float up. */
function drawJambox(ctx: CanvasRenderingContext2D, x: number, playing: boolean, time: number): void {
  const top = FLOOR_Y - 70;
  ctx.fillStyle = 'rgba(0,0,0,0.1)';
  ellipse(ctx, x, FLOOR_Y + 10, 30, 6);
  ctx.fill();
  ctx.fillStyle = '#3b3f58';
  ctx.fillRect(x - 22, FLOOR_Y - 6, 6, 12);
  ctx.fillRect(x + 16, FLOOR_Y - 6, 6, 12);
  ctx.fillStyle = playing ? '#5a5f86' : '#4c5070';
  ctx.beginPath();
  ctx.roundRect(x - 28, top, 56, 66, 10);
  ctx.fill();
  const pulse = playing ? 1 + 0.08 * Math.sin(time * 14) : 1;
  ctx.fillStyle = '#2a2d40';
  ellipse(ctx, x, top + 40, 16 * pulse, 16 * pulse);
  ctx.fill();
  ctx.fillStyle = playing ? '#9fe0c8' : '#7d8296';
  ellipse(ctx, x, top + 40, 6 * pulse, 6 * pulse);
  ctx.fill();
  ctx.fillStyle = '#2a2d40';
  ellipse(ctx, x, top + 13, 7, 7);
  ctx.fill();
  // A light on top: green while it plays.
  ctx.fillStyle = playing ? '#5ee08a' : '#8c8c9a';
  ellipse(ctx, x + 18, top + 8, 3, 3);
  ctx.fill();
  if (!playing) return;
  ctx.fillStyle = '#6a58c8';
  ctx.font = '700 20px system-ui, sans-serif';
  for (let i = 0; i < 3; i++) {
    const t = (time * 0.5 + i / 3) % 1;
    ctx.globalAlpha = Math.sin(t * Math.PI);
    ctx.fillText(i % 2 ? '♫' : '♪', x - 20 + i * 18 + Math.sin(time * 3 + i) * 6, top - 6 - 60 * t);
  }
  ctx.globalAlpha = 1;
}

/** A squeak: "squeak!" and sound lines by the doll's head, fading over a second. */
/** How tall the plant's stem is at each stage (stage pixels above the soil). */
const PLANT_STEM = [14, 30, 52, 70, 80];

function plantStage(state: string): number {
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
function drawPlant(ctx: CanvasRenderingContext2D, x: number, state: string, watered: boolean, time: number): void {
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
  if (stage === 3) {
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
function drawUrn(ctx: CanvasRenderingContext2D, x: number, share: number, time: number): void {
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
function drawGlimmer(ctx: CanvasRenderingContext2D, x: number, y: number, left: number, time: number): void {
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
function glimmerHeight(kind: string, state: string): number {
  if (kind === 'plant') return FLOOR_Y - 34 - PLANT_STEM[plantStage(state)] - 18;
  if (kind === 'bed') return FLOOR_Y - 60;
  if (kind === 'urn') return FLOOR_Y - 66;
  return FLOOR_Y - 76;
}

function drawSqueak(ctx: CanvasRenderingContext2D, x: number, age: number): void {
  if (age < 0 || age > 1.2) return;
  const a = 1 - age / 1.2;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.strokeStyle = '#e2703a';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  for (const r of [10, 18]) {
    ctx.beginPath();
    ctx.arc(x + 8, FLOOR_Y - 46, r + age * 10, -0.8, 0.8);
    ctx.stroke();
  }
  ctx.fillStyle = '#e2703a';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('squeak!', x - 22, FLOOR_Y - 74 - age * 14);
  ctx.restore();
}

/** A lit candle's warm light on what is near it (as far as its light reaches for the pet). */
function drawCandleLight(ctx: CanvasRenderingContext2D, s: SimState, x: number, lift: number): void {
  const r = s.critters[0].genome.world.candleLightRange * PX_PER_UNIT;
  if (r <= 0) return;
  const y = FLOOR_Y - 70 - lift;
  const g = ctx.createRadialGradient(x, y, 10, x, y, r);
  g.addColorStop(0, 'rgba(255,196,110,0.28)');
  g.addColorStop(1, 'rgba(255,196,110,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}

type BadgeIcon = 'light' | 'blow' | 'shut' | 'squeak' | 'refill' | 'water' | 'play' | 'stop' | 'pat' | 'scold' | 'power';

function drawBadge(ctx: CanvasRenderingContext2D, x: number, y: number, icon: BadgeIcon, hot: boolean): void {
  ctx.save();
  ctx.fillStyle = hot ? '#fff3dc' : 'rgba(255,250,242,0.92)';
  ctx.strokeStyle = hot ? '#e2703a' : '#d9c7ab';
  ctx.lineWidth = hot ? 3 : 2;
  ellipse(ctx, x, y, BADGE_R, BADGE_R);
  ctx.fill();
  ctx.stroke();
  if (icon === 'light') {
    // A little flame: "light it".
    ctx.fillStyle = '#ffa53b';
    ctx.beginPath();
    ctx.moveTo(x, y - 10);
    ctx.quadraticCurveTo(x + 8, y + 2, x, y + 8);
    ctx.quadraticCurveTo(x - 8, y + 2, x, y - 10);
    ctx.fill();
    ctx.fillStyle = '#fff1bf';
    ellipse(ctx, x, y + 3, 2.5, 4);
    ctx.fill();
  } else if (icon === 'blow') {
    // Three puffs of air: "blow it out".
    ctx.strokeStyle = '#7d8fa0';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    for (const dy of [-6, 0, 6]) {
      ctx.beginPath();
      ctx.moveTo(x - 9, y + dy);
      ctx.quadraticCurveTo(x, y + dy - 4, x + 9, y + dy);
      ctx.stroke();
    }
  } else if (icon === 'squeak') {
    // Sound lines: "squeeze it".
    ctx.fillStyle = '#7fb6a4';
    ellipse(ctx, x - 5, y, 4, 4);
    ctx.fill();
    ctx.strokeStyle = '#e2703a';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (const r of [5, 9]) {
      ctx.beginPath();
      ctx.arc(x - 3, y, r, -0.9, 0.9);
      ctx.stroke();
    }
  } else if (icon === 'play') {
    // A play triangle: "turn the music on".
    ctx.fillStyle = '#6a58c8';
    ctx.beginPath();
    ctx.moveTo(x - 6, y - 9);
    ctx.lineTo(x + 9, y);
    ctx.lineTo(x - 6, y + 9);
    ctx.closePath();
    ctx.fill();
  } else if (icon === 'stop') {
    // A stop square: "turn the music off".
    ctx.fillStyle = '#6a58c8';
    ctx.fillRect(x - 7, y - 7, 14, 14);
  } else if (icon === 'power') {
    // The power symbol: "switch it on" or "switch it off" (the lava lamp).
    ctx.strokeStyle = '#c0457a';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y + 1, 8, -Math.PI / 2 + 0.7, -Math.PI / 2 - 0.7 + Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y - 10);
    ctx.lineTo(x, y);
    ctx.stroke();
  } else if (icon === 'pat') {
    // A hand with a heart: "pat it".
    ctx.fillStyle = '#e2523f';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('♥', x, y + 1);
    ctx.textAlign = 'start';
    ctx.textBaseline = 'alphabetic';
  } else if (icon === 'scold') {
    // A scribble, as after a scolding: "scold it". (A shape, not a colour, against the Pat button's heart.)
    ctx.strokeStyle = '#4a4a56';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 9, y + 4);
    ctx.lineTo(x - 4, y - 6);
    ctx.lineTo(x, y + 5);
    ctx.lineTo(x + 4, y - 6);
    ctx.lineTo(x + 9, y + 4);
    ctx.stroke();
  } else if (icon === 'refill' || icon === 'water') {
    // A drop of soup, or of water: "fill it up".
    ctx.fillStyle = icon === 'water' ? '#5f9fd2' : '#e8a24a';
    ctx.beginPath();
    ctx.moveTo(x, y - 10);
    ctx.quadraticCurveTo(x + 9, y + 2, x, y + 8);
    ctx.quadraticCurveTo(x - 9, y + 2, x, y - 10);
    ctx.fill();
  } else {
    // An arrow pushing down: "shut it".
    ctx.fillStyle = '#c7493a';
    ctx.beginPath();
    ctx.moveTo(x - 8, y - 2);
    ctx.lineTo(x + 8, y - 2);
    ctx.lineTo(x, y + 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(x - 3, y - 10, 6, 9);
  }
  ctx.restore();
}

/**
 * Where a thing's control badge sits, in stage pixels, or null if it has none right now. (Since the twelfth pass a badge
 * shows only after you tap its thing: see `openBadge` in DrawOptions. This says where it would be.)
 */
export function badgeSpot(s: SimState, o: SimState['objects'][number], x: number): { x: number; y: number; icon: BadgeIcon } | null {
  if (!o.present) return null;
  const lift = heldLift(s, o);
  if (o.kind === 'candle') return { x, y: FLOOR_Y - 112 - lift, icon: o.state === 'lit' ? 'blow' : 'light' };
  if (o.kind === 'jack' && o.state === 'open') return { x: x - 40, y: FLOOR_Y - 104 - lift, icon: 'shut' };
  if (o.kind === 'doll') return { x: x + 26, y: FLOOR_Y - 66 - lift, icon: 'squeak' };
  if (o.kind === 'soup' && o.state === 'empty') return { x, y: FLOOR_Y - 60 - lift, icon: 'refill' };
  if (o.kind === 'jambox') return { x, y: FLOOR_Y - 100 - lift, icon: o.state === 'playing' ? 'stop' : 'play' };
  if (o.kind === 'urn' && s.urn.drinks < s.critters[0].genome.world.urnDrinks) return { x, y: FLOOR_Y - 86 - lift, icon: 'water' };
  if (o.kind === 'lamp') return { x, y: FLOOR_Y - 130 - lift, icon: 'power' };
  return null;
}

/**
 * Where the Pat and Scold buttons for a critter sit (stage pixels), shown after you tap it (C1a, UI3): Pat on its left,
 * Scold on its right, beside its body, so its speech bubble and its name over it never cover them.
 */
function patBadgeSpot(me: Critter, petPx: number): { pat: { x: number; y: number }; scold: { x: number; y: number } } {
  const up = me.pet.perch >= 0 ? PLATFORM_TOP : 0;
  const y = FLOOR_Y - 58 - up;
  const side = 50 * me.genome.look.size + 30;
  return { pat: { x: petPx - side, y }, scold: { x: petPx + side, y } };
}

/**
 * How far above the floor a thing is drawn: one the pet holds at its mouth (up on the platform too, if the pet is), one
 * sitting on the floating platform on its top.
 */
function heldLift(s: SimState, o: SimState['objects'][number]): number {
  const holder = s.critters.find((c) => c.pet.holding === o.id);
  if (holder) return HELD_LIFT + (holder.pet.perch >= 0 ? PLATFORM_TOP : 0);
  return o.on >= 0 ? PLATFORM_TOP : 0;
}

/** The platform's half-width in stage pixels. */
const PLATFORM_HALF_PX = PLATFORM_HALF_WIDTH * PX_PER_UNIT;

/**
 * Is this point over a floating platform's top, where a thing dragged there would be put on it? Its id, or null.
 * (Anywhere above its slab, up to a thing's height, counts.)
 */
export function platformAt(s: SimState, px: number, py: number): number | null {
  for (const o of s.objects) {
    if (o.kind !== 'platform' || !o.present) continue;
    if (Math.abs(px - roomToPx(o.x)) <= PLATFORM_HALF_PX + 6 && py > FLOOR_Y - PLATFORM_TOP - 90 && py < FLOOR_Y - PLATFORM_TOP + 22) return o.id;
  }
  return null;
}

/** Can this thing be put on the platform? (Not the furniture.) */
export function canGoUp(kind: string): boolean {
  return canGoOnPlatform(kind as Parameters<typeof canGoOnPlatform>[0]);
}

interface PetPose {
  x: number;
  lift: number;
  squashX: number;
  squashY: number;
  eyesClosed: boolean;
  mouthOpen: number;
  lookX: number;
  earPerk: number;
  /** Turned to face the player (it has been called). */
  front: boolean;
  eyeScale: number;
  /** A floating question mark: it is trying to work a word out. */
  wondering: boolean;
  /** 0 to 1: how heavy its eyelids are. */
  sleepy: number;
  /** 0 to 1: how loudly its tummy is rumbling. */
  rumbling: number;
  ill: boolean;
  /** Asleep: z's drift up from it. */
  asleep: boolean;
  /** Lying down for a short rest: eyes half open, no z's (twelfth pass, so a rest doesn't look like sleep). */
  resting: boolean;
  /** The low states it is in, for their looks (twelfth pass). */
  sickly: boolean;
  droopy: boolean;
  weary: boolean;
  sad: boolean;
  mad: boolean;
  hurt: boolean;
  shaking: boolean;
  /** Let down by what it is looking at (the empty bowl, the empty urn, the plant out of flower): a small frown. */
  letDown: boolean;
  /** Torn about a word it heard (pass 15): its head (its whole round body) tilts by this many radians. 0 for not. */
  tilt: number;
  /** Standing on top of something (the bed, the trampoline), this many pixels above the floor. */
  stand: number;
}

export function poseFor(s: SimState, petPx: number, time: number, listening: boolean, me: Critter = s.critters[0]): PetPose {
  const pet = me.pet;
  const verb = VERBS[pet.action];
  const acting = pet.phase === 'act' && pet.attention >= 0;
  const dur = Math.max(1, me.genome.body.actSeconds[verb] * TICK_HZ);
  const progress = Math.min(1, pet.phaseTicks / dur);
  const pose: PetPose = {
    x: petPx,
    lift: 0,
    squashX: 1,
    squashY: 1,
    eyesClosed: false,
    mouthOpen: 0,
    lookX: pet.facing,
    earPerk: listening ? 1 : 0,
    front: false,
    eyeScale: 1,
    wondering: false,
    sleepy: Math.max(0, Math.min(1, (me.chem.drives[TIREDNESS] - 0.6) / 0.3)),
    rumbling: Math.max(0, Math.min(1, (me.chem.drives[HUNGER] - 0.55) / 0.3)),
    ill: pet.ill,
    asleep: pet.asleep,
    resting: false,
    sickly: lowOn(me, 'hunger'),
    droopy: lowOn(me, 'tiredness'),
    weary: lowOn(me, 'boredom'),
    sad: lowOn(me, 'loneliness'),
    mad: lowOn(me, 'distress'),
    letDown: letDownBy(s, me) !== null,
    tilt: 0,
    hurt: lowOn(me, 'pain'),
    shaking: lowOn(me, 'fear'),
    stand: 0,
  };
  // Low: it sags, and its ears droop. Weary or sad, more so.
  if (pet.ill) {
    pose.squashX += 0.06;
    pose.squashY -= 0.08;
  }
  if (pose.weary || pose.sad) {
    pose.squashX += 0.04;
    pose.squashY -= 0.05;
    pose.earPerk = Math.min(pose.earPerk, 0) - 0.6;
  }
  // Scared and low: it trembles.
  if (pose.shaking) pose.x += Math.sin(time * 47) * 2.2;
  // Sore and low: it limps when it walks (a lopsided bob).
  const pending = me.lang.pending;
  pose.wondering = pending.guessing && pending.texts.length > 0 && s.tick <= pending.until;
  // Called by the button or by its name: it turns to face you for a moment.
  const sinceCalled = pet.calledAt >= 0 ? (s.tick - pet.calledAt) / TICK_HZ : Infinity;
  if (sinceCalled < 1.6 || me.brain.called > 0.35 || me.brain.selected > 0.35) {
    pose.front = true;
    pose.lookX = 0;
    pose.earPerk = 1;
  }
  const breathing = Math.sin(time * 2.2) * 0.015;
  pose.squashX += breathing;
  pose.squashY -= breathing;
  const walking = pet.phase === 'approach' || (acting && (verb === 'come' || verb === 'leave'));
  if (walking) pose.lift = Math.abs(Math.sin(time * 11)) * (pose.hurt ? 3 + 6 * Math.max(0, Math.sin(time * 5.5)) : 7);
  // Up on the floating platform it stands on top. Climbing up, it hops up there in an arc.
  if (pet.perch >= 0) pose.stand = PLATFORM_TOP;
  else if (acting && verb === 'climb') {
    const up = Math.min(1, progress * 2);
    pose.stand = PLATFORM_TOP * up;
    pose.lift = Math.sin(up * Math.PI) * 40;
  }
  if (acting && verb === 'jump') {
    // On the bed or the trampoline it stands on top and bounces higher; the trampoline most of all.
    const on = CLASSES[pet.attention];
    const thing = s.objects.find((o) => o.cls === pet.attention && o.present);
    const onTop = (on === 'bed' || on === 'trampoline') && !!thing && Math.abs(thing.x - pet.x) < 1 && pet.perch < 0;
    const height = onTop ? (on === 'trampoline' ? 170 : 120) : pet.perch >= 0 ? 60 : 95;
    if (onTop) pose.stand = on === 'trampoline' ? TRAMPOLINE_TOP : BED_TOP;
    pose.lift = Math.sin(progress * Math.PI) * height;
    pose.squashY += Math.sin(progress * Math.PI) * 0.12;
    pose.squashX -= Math.sin(progress * Math.PI) * 0.08;
  }
  // Asleep (or just dropping off): curled up flat, eyes shut.
  if (pet.asleep || (acting && verb === 'sleep')) {
    pose.squashX = 1.24;
    pose.squashY = 0.68;
    pose.eyesClosed = true;
    pose.front = false;
    pose.lookX = pet.facing;
    pose.earPerk = 0;
  }
  // Waking up: a big stretch upward, eyes opening halfway through.
  if (acting && verb === 'wake up') {
    const stretch = Math.sin(progress * Math.PI);
    pose.squashY = 0.75 + 0.45 * stretch;
    pose.squashX = 1.15 - 0.2 * stretch;
    pose.eyesClosed = progress < 0.45;
    pose.earPerk = stretch;
  }
  // A short rest: lying down, eyes half open, no z's. (Sleep is curled up flatter, eyes shut, with z's.)
  if (acting && verb === 'rest') {
    pose.squashX = 1.16;
    pose.squashY = 0.78;
    pose.resting = true;
  }
  if (acting && verb === 'look') {
    // Stretching toward the thing with wide eyes.
    pose.x += pet.facing * 10 * Math.sin(progress * Math.PI);
    pose.squashY += 0.07 * Math.sin(progress * Math.PI);
    pose.squashX -= 0.04 * Math.sin(progress * Math.PI);
    pose.eyeScale = 1.35;
    pose.earPerk = 1;
  }
  if (acting && verb === 'eat') pose.mouthOpen = 0.5 + 0.5 * Math.sin(time * 16);
  if (acting && (verb === 'push' || verb === 'hit')) {
    const lunge = Math.sin(progress * Math.PI) * (verb === 'hit' ? 20 : 12);
    pose.x += pet.facing * lunge;
    pose.squashX += 0.06 * Math.sin(progress * Math.PI);
  }
  if (pet.said.tick >= 0 && s.tick - pet.said.tick < 1.2 * TICK_HZ && pet.said.text) pose.mouthOpen = Math.max(pose.mouthOpen, 0.6);
  // Torn about a word it heard (pass 15): it holds still and tilts its head to one side, ears up, eyes wide. It eases
  // into the tilt and out of it.
  const tiltLeft = (pet.tiltUntil - s.tick) / TICK_HZ;
  if (tiltLeft > 0 && !pet.asleep) {
    const span = Math.max(0.1, me.genome.lang.tiltSec);
    const into = Math.min(1, (span - tiltLeft) / 0.25, tiltLeft / 0.25);
    pose.tilt = -pet.facing * 0.26 * Math.max(0, into);
    pose.earPerk = 1;
    pose.eyeScale = Math.max(pose.eyeScale, 1.15);
  }
  return pose;
}

/** Is it in the low state of this drive? */
function lowOn(me: Critter, drive: string): boolean {
  const d = DRIVES.indexOf(drive as (typeof DRIVES)[number]);
  return d >= 0 && (me.pet.low?.[d] ?? 0) > 0;
}

export function drawPet(ctx: CanvasRenderingContext2D, s: SimState, pose: PetPose, time: number, me: Critter = s.critters[0]): void {
  const look = me.genome.look;
  const R = 50 * look.size;
  const cx = pose.x;
  const baseY = FLOOR_Y + 8;
  const rx = R * pose.squashX;
  const ry = R * look.roundness * pose.squashY;
  const cy = baseY - ry - pose.lift;
  const facing = me.pet.facing;
  const happy = Math.min(1, me.chem.reward * 3);
  const upset = Math.min(1, me.chem.punishment * 3 + me.chem.drives[DISTRESS] * 0.8 + (pose.ill ? 0.5 : 0));
  // Low pets lose their colour: sickly green when hungry and low, red hot when angry, greyer when weary or sad.
  const bodyColour = pose.mad
    ? mix(look.body, '#e0412f', 0.45 + 0.1 * Math.sin(time * 6))
    : pose.sickly
      ? mix(look.body, '#a9c48a', 0.6)
      : pose.weary || pose.sad
        ? mix(look.body, '#b8b0a8', 0.45)
        : pose.ill
          ? mix(look.body, '#b9c4a6', 0.4)
          : look.body;

  // Shadow shrinks as it leaves the floor.
  ctx.fillStyle = 'rgba(0,0,0,0.13)';
  ellipse(ctx, cx, baseY + 4, rx * (1 - pose.lift / 260), 9 * (1 - pose.lift / 260));
  ctx.fill();

  // Torn about a word: the whole of it tilts about its feet (the shadow stays put).
  const tilted = pose.tilt !== 0;
  if (tilted) {
    ctx.save();
    ctx.translate(cx, baseY - pose.lift);
    ctx.rotate(pose.tilt);
    ctx.translate(-cx, -(baseY - pose.lift));
  }

  // Tail: a small curl behind it.
  ctx.strokeStyle = bodyColour;
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  const tx = cx - facing * (rx - 4);
  const ty = cy + ry * 0.45;
  ctx.moveTo(tx, ty);
  ctx.bezierCurveTo(tx - facing * 26, ty + 4, tx - facing * 30, ty - 26, tx - facing * 12, ty - 22);
  ctx.stroke();

  // Feet.
  ctx.fillStyle = look.spots;
  ellipse(ctx, cx - rx * 0.42, baseY - pose.lift * 0.9, 17, 9);
  ctx.fill();
  ellipse(ctx, cx + rx * 0.42, baseY - pose.lift * 0.9, 17, 9);
  ctx.fill();

  // Ears: clusters of petals. They perk up when it is listening.
  const perk = pose.earPerk * 0.25 + happy * 0.1 - upset * 0.25;
  for (const side of [-1, 1]) {
    for (let p = 0; p < look.earPetals; p++) {
      const spread = (p - (look.earPetals - 1) / 2) * 0.42;
      const angle = side * (0.75 - perk) + spread;
      const ex = cx + Math.sin(angle) * rx * 0.86;
      const ey = cy - Math.cos(angle) * ry * 0.98;
      ctx.fillStyle = p % 2 === 0 ? bodyColour : look.earUnderside;
      ellipse(ctx, ex, ey, 11, 25, angle);
      ctx.fill();
    }
  }

  // Body.
  ctx.fillStyle = bodyColour;
  ellipse(ctx, cx, cy, rx, ry);
  ctx.fill();

  // Spots and belly, clipped to the body.
  ctx.save();
  ellipse(ctx, cx, cy, rx, ry);
  ctx.clip();
  ctx.fillStyle = look.spots;
  ellipse(ctx, cx - facing * rx * 0.62, cy - ry * 0.45, 13, 11);
  ctx.fill();
  ellipse(ctx, cx - facing * rx * 0.8, cy + ry * 0.05, 9, 8);
  ctx.fill();
  ctx.fillStyle = look.belly;
  ellipse(ctx, cx + facing * rx * 0.12, cy + ry * 0.48, rx * 0.66, ry * 0.6);
  ctx.fill();
  ctx.restore();

  // Face. The eyes point at whatever it is attending to.
  const eyeY = cy - ry * 0.08;
  const eyeGap = rx * 0.36;
  const faceX = pose.front ? cx : cx + facing * rx * 0.2;
  const er = 9.5 * look.eyeSize * pose.eyeScale;
  for (const side of [-1, 1]) {
    const ex = faceX + side * eyeGap;
    if (pose.eyesClosed) {
      ctx.strokeStyle = '#3a2a22';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ex, eyeY, er * 0.8, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#3a2a22';
      ellipse(ctx, ex + pose.lookX * 2.5, eyeY, er, er * 1.25);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ellipse(ctx, ex + pose.lookX * 2.5 + 3, eyeY - 4, er * 0.35, er * 0.4);
      ctx.fill();
      // Heavy eyelids when it is tired or low; half shut while it rests; very droopy in languor.
      const lid = Math.max(pose.sleepy * 0.55, pose.ill ? 0.3 : 0, pose.weary ? 0.4 : 0, pose.droopy ? 0.62 : 0, pose.resting ? 0.5 : 0);
      if (lid > 0.05) {
        ctx.save();
        ellipse(ctx, ex + pose.lookX * 2.5, eyeY, er + 1, er * 1.25 + 1);
        ctx.clip();
        ctx.fillStyle = bodyColour;
        ctx.fillRect(ex - er * 2, eyeY - er * 1.4, er * 4, er * 2.6 * lid);
        ctx.restore();
      }
      if (pose.mad) {
        // Angry brows, slanting down to the middle.
        ctx.strokeStyle = '#3a2a22';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(ex + side * 11, eyeY - er * 2.1);
        ctx.lineTo(ex - side * 6, eyeY - er * 1.4);
        ctx.stroke();
      } else if (upset > 0.25 || pose.sad || pose.letDown) {
        // A worried brow.
        ctx.strokeStyle = '#3a2a22';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(ex - side * 10, eyeY - er * 1.9);
        ctx.lineTo(ex + side * 6, eyeY - er * 1.9 - 5 * Math.max(upset, pose.letDown ? 0.6 : 0));
        ctx.stroke();
      }
    }
    ctx.fillStyle = `rgba(240,120,130,${0.35 + happy * 0.4})`;
    ellipse(ctx, ex + side * 9, eyeY + er * 1.9, 9, 5);
    ctx.fill();
  }
  const my = eyeY + er * 1.7;
  if (pose.mouthOpen > 0.05) {
    ctx.fillStyle = '#8a3b3b';
    ellipse(ctx, faceX, my + 3, 6, 2 + 6 * pose.mouthOpen);
    ctx.fill();
  } else {
    ctx.strokeStyle = '#3a2a22';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    if (upset > 0.25 || pose.sad || pose.mad || pose.letDown) ctx.arc(faceX, my + 8, 6, 1.15 * Math.PI, 1.85 * Math.PI);
    else if (pose.weary || pose.droopy) {
      // A flat, tired mouth.
      ctx.moveTo(faceX - 6, my + 3);
      ctx.lineTo(faceX + 6, my + 3);
    } else ctx.arc(faceX, my - 1, 6, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  // Lonely and low: tears.
  if (pose.sad && !pose.eyesClosed) {
    ctx.fillStyle = 'rgba(110,170,225,0.85)';
    for (const side of [-1, 1]) {
      const tx = faceX + side * eyeGap + side * 4;
      const ty = eyeY + er * 1.2 + ((time * 22 + (side > 0 ? 9 : 0)) % 26);
      ellipse(ctx, tx, ty, 2.6, 4);
      ctx.fill();
    }
  }
  // Angry and low: steam puffs from its head.
  if (pose.mad) {
    ctx.fillStyle = 'rgba(200,200,205,0.7)';
    for (let i = 0; i < 2; i++) {
      const t = (time * 0.9 + i / 2) % 1;
      ctx.globalAlpha = 0.8 * (1 - t);
      for (const side of [-1, 1]) {
        ellipse(ctx, cx + side * (rx * 0.55 + t * 14), cy - ry - 4 - t * 30, 6 + t * 6, 5 + t * 5);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
  // Sore and low: a plaster on its side.
  if (pose.hurt) {
    ctx.save();
    ctx.translate(cx - facing * rx * 0.5, cy + ry * 0.05);
    ctx.rotate(-0.5 * facing);
    ctx.fillStyle = '#f2d7a9';
    ctx.strokeStyle = '#d4b07c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-15, -5, 30, 10, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e8c594';
    ctx.fillRect(-4, -5, 8, 10);
    ctx.restore();
  }
  // Scared and low: little shake lines beside it.
  if (pose.shaking) {
    ctx.strokeStyle = 'rgba(90,80,120,0.55)';
    ctx.lineWidth = 2;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 2; i++) {
        const sx = cx + side * (rx + 8 + i * 6);
        ctx.beginPath();
        ctx.moveTo(sx, cy - 12 + i * 8);
        ctx.lineTo(sx + side * 4, cy - 4 + i * 8);
        ctx.stroke();
      }
    }
  }

  // A rumbling tummy: little wobbly lines by its belly.
  if (pose.rumbling > 0.05 && !pose.eyesClosed) {
    ctx.strokeStyle = `rgba(120,80,50,${0.35 + 0.45 * pose.rumbling})`;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    const wobble = Math.sin(time * 14) * 2 * pose.rumbling;
    for (let i = 0; i < 3; i++) {
      const gx = cx - facing * (rx + 8 + i * 7);
      const gy = cy + ry * 0.35 + (i - 1) * 9;
      ctx.beginPath();
      ctx.moveTo(gx, gy - 4 + wobble);
      ctx.quadraticCurveTo(gx - facing * 5, gy + wobble * -1, gx, gy + 4 - wobble);
      ctx.stroke();
    }
  }

  // Hungry and low (stupor), or low with no other look: a drop of sweat on its brow.
  if (pose.sickly || (pose.ill && !pose.droopy && !pose.weary && !pose.sad && !pose.mad && !pose.hurt && !pose.shaking)) {
    const sx = cx - facing * rx * 0.45;
    const sy = cy - ry * 0.55 + ((time * 14) % 14);
    ctx.fillStyle = 'rgba(120,180,220,0.9)';
    ctx.beginPath();
    ctx.moveTo(sx, sy - 9);
    ctx.quadraticCurveTo(sx + 6, sy + 1, sx, sy + 4);
    ctx.quadraticCurveTo(sx - 6, sy + 1, sx, sy - 9);
    ctx.fill();
  }

  if (tilted) ctx.restore();

  // A question mark while it is trying to work a word out, or tilting its head over one.
  const bubbleUp = me.pet.said.text !== '' && me.pet.said.tick >= 0 && (s.tick - me.pet.said.tick) / TICK_HZ < 2.6;
  if ((pose.wondering || tilted) && !bubbleUp && !pose.eyesClosed) {
    ctx.font = '700 30px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(226,112,58,0.9)';
    ctx.fillText('?', cx + rx * 0.55, cy - ry - 14 - Math.sin(time * 4) * 4 - pose.lift * 0.2);
  }

  // Hearts after a pat, a scribble after a scolding.
  const sincePat = (s.tick - me.pet.lastPattedAt) / TICK_HZ;
  if (me.pet.lastPattedAt >= 0 && sincePat >= 0 && sincePat < 1.4) {
    ctx.font = '26px system-ui, sans-serif';
    ctx.globalAlpha = 1 - sincePat / 1.4;
    ctx.fillStyle = '#e2523f';
    ctx.fillText('♥', cx - 34, cy - ry - 18 - sincePat * 30);
    ctx.fillText('♥', cx + 18, cy - ry - 30 - sincePat * 38);
    ctx.globalAlpha = 1;
  }
  const sinceScold = (s.tick - me.pet.lastScoldedAt) / TICK_HZ;
  if (me.pet.lastScoldedAt >= 0 && sinceScold >= 0 && sinceScold < 1.2) {
    ctx.globalAlpha = 1 - sinceScold / 1.2;
    ctx.strokeStyle = '#6b6b78';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const sx = cx - 26 + i * 16;
      ctx.moveTo(sx, cy - ry - 14);
      ctx.lineTo(sx + 6, cy - ry - 30 - (i % 2) * 6);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Asleep: z's drifting up.
  if (pose.asleep) {
    ctx.fillStyle = 'rgba(110,90,200,0.75)';
    for (let i = 0; i < 3; i++) {
      const t = (time * 0.6 + i / 3) % 1;
      ctx.globalAlpha = Math.sin(t * Math.PI);
      ctx.font = `700 ${16 + 10 * t}px system-ui, sans-serif`;
      ctx.fillText('z', cx + facing * (rx * 0.5) + 14 * t, cy - ry - 6 - 46 * t);
    }
    ctx.globalAlpha = 1;
  }

  // Speech bubble.
  const sinceSaid = (s.tick - me.pet.said.tick) / TICK_HZ;
  if (me.pet.said.text && me.pet.said.tick >= 0 && sinceSaid >= 0 && sinceSaid < 2.6) {
    const text = me.pet.said.text;
    // A cry (or the word it has for one) gets its own colours, so it reads as a reaction, not as talk.
    const cry = me.pet.lastYelp.kind >= 0 && me.pet.lastYelp.tick === me.pet.said.tick ? me.pet.lastYelp.kind : -1;
    ctx.font = cry >= 0 ? 'italic 800 26px system-ui, sans-serif' : '700 24px system-ui, sans-serif';
    const w = ctx.measureText(text).width + 30;
    const bx = Math.min(view.left + view.width - w - 10, Math.max(view.left + 10, cx - w / 2));
    const by = Math.max(10, cy - ry - 92 - pose.lift * 0.2);
    ctx.globalAlpha = Math.min(1, (2.6 - sinceSaid) * 3);
    ctx.fillStyle = cry === 0 ? '#ffe9e6' : cry === 1 ? '#fff6d6' : '#fff';
    ctx.strokeStyle = cry === 0 ? '#d6453d' : cry === 1 ? '#d99a00' : '#e2703a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(bx, by, w, 44, 16);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 8, by + 43);
    ctx.lineTo(cx, by + 58);
    ctx.lineTo(cx + 10, by + 43);
    ctx.fillStyle = cry === 0 ? '#ffe9e6' : cry === 1 ? '#fff6d6' : '#fff';
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(cx - 9, by + 38, 20, 6);
    ctx.fillStyle = '#2f2a25';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + 15, by + 23);
    ctx.textBaseline = 'alphabetic';
    ctx.globalAlpha = 1;
  }
}

export interface DrawOptions {
  /** A thing the player is dragging (its id), and where the pointer is, in stage pixels. Null when nothing is. */
  dragging?: { id: number; x: number; y: number } | null;
  /** Seconds, for idle animation only. */
  time: number;
  alpha: number;
  previous: Previous;
  /** True while the player is typing: the pet perks up. */
  listening: boolean;
  /** What the player last said, shown briefly at the top. */
  playerSaid: { text: string; age: number } | null;
  /** Where the pointer is over the room (stage pixels), for highlighting a control under it. */
  hover?: { x: number; y: number } | null;
  /** The window onto the room: its left edge and width, in stage pixels. (Default: the whole room from 0.) */
  camX?: number;
  viewW?: number;
  /** The thing whose button is showing (you tapped it), or null. Twelfth pass: buttons show only after a tap. */
  openBadge?: number | null;
  /**
   * The critter whose Pat and Scold buttons show over it (its id): you tapped it (C1a, UI3), or it is the selected one
   * working out a word. Null for none.
   */
  patBadge?: number | null;
  /** Each critter's name, by id, for the one marked as selected (C1a, UI2). Only drawn with two in the room. */
  names?: Record<number, string>;
  /** Things the pet threw a moment ago, by id, and how many seconds ago: they fly in an arc before they roll. */
  thrown?: Map<number, number>;
}

export function draw(ctx: CanvasRenderingContext2D, s: SimState, opt: DrawOptions): void {
  const viewW = opt.viewW ?? STAGE_W;
  const camX = opt.camX ?? 0;
  view.left = camX;
  view.width = viewW;
  ctx.clearRect(0, 0, viewW, STAGE_H);
  // Everything in the room is drawn in room pixels, shifted by the window's left edge.
  ctx.save();
  ctx.translate(-camX, 0);
  drawRoom(ctx, worldWidthPx(s), ROOMS[s.room].windows);

  const objPx = s.objects.map((o, i) => roomToPx(lerp(opt.previous.objectX[i] ?? o.x, o.x, opt.alpha)));
  const petPxs = s.critters.map((c, i) => roomToPx(lerp(opt.previous.petX[i] ?? c.pet.x, c.pet.x, opt.alpha)));
  const sel = selectedOf(s);

  // The play mat the ball stays on.
  ctx.fillStyle = '#f3d9b4';
  ctx.strokeStyle = '#e3c193';
  ctx.lineWidth = 4;
  ctx.beginPath();
  const [matLeft, matRight] = ROOMS[s.room].mat;
  ctx.roundRect(roomToPx(matLeft) - 34, FLOOR_Y + 2, roomToPx(matRight) - roomToPx(matLeft) + 68, 34, 16);
  ctx.fill();
  ctx.stroke();

  const dragged = opt.dragging?.id ?? -1;
  const poses = s.critters.map((c, i) => poseFor(s, petPxs[i], opt.time, opt.listening, c));
  // A lit candle's warm light, under everything.
  s.objects.forEach((o, i) => {
    if (o.present && o.kind === 'candle' && o.state === 'lit') drawCandleLight(ctx, s, objPx[i], heldLift(s, o));
    if (o.present && o.kind === 'lamp' && o.state === 'on') drawLampLight(ctx, s, objPx[i]);
  });
  // Bed, trampoline and platform first: the pet lies on the bed, bounces on both, and stands on the platform.
  s.objects.forEach((o, i) => {
    if (CLASSES[o.cls] === 'platform' && o.present && o.id !== dragged) drawPlatform(ctx, objPx[i], opt.time);
    if (CLASSES[o.cls] === 'bed' && o.id !== dragged) drawBed(ctx, objPx[i]);
    if (CLASSES[o.cls] === 'trampoline' && o.id !== dragged) {
      let landing = 0;
      for (const pose of poses) if (pose.stand === TRAMPOLINE_TOP && Math.abs(objPx[i] - pose.x) < 10) landing = Math.max(landing, 1 - pose.lift / 40);
      drawTrampoline(ctx, objPx[i], landing);
    }
  });
  // What the selected critter is looking at (the panel's critter: one ring, so it is plain whose it is).
  if (sel.pet.attention >= 0 && !sel.pet.dead) {
    const i = s.objects.findIndex((o) => o.cls === sel.pet.attention);
    if (i >= 0) drawAttentionRing(ctx, objPx[i], opt.time, sel.brain.pointed[sel.pet.attention]);
  }

  const two = s.critters.length > 1;
  s.critters.forEach((me, i) => {
    const petPx = petPxs[i];
    const pose = poses[i];
    // Called: a ring under the pet, the same way a clicked thing gets one.
    const attending = Math.max(me.brain.called, me.brain.selected);
    if (attending > 0.05 && !me.pet.dead) {
      ctx.strokeStyle = `rgba(110,90,200,${Math.min(0.7, attending)})`;
      ctx.lineWidth = 3;
      ellipse(ctx, petPx, FLOOR_Y + 14 - pose.stand, 62 + (1 - attending) * 30, 13 + (1 - attending) * 7);
      ctx.stroke();
    }
    // With two in the room, the selected one has a double ring at its feet (C1a, UI2: by shape, not colour).
    if (two && me === sel && !me.pet.dead) drawSelectedRing(ctx, petPx, FLOOR_Y + 12 - pose.stand, me.genome.look.size);

    // Bouncing on the bed or the trampoline, the pet is drawn standing on its top.
    // Dead, it fades into sparkles over a few seconds, and is gone.
    const deadFor = me.pet.dead && me.pet.diedAt >= 0 ? Math.max(0, (s.tick - me.pet.diedAt) / TICK_HZ) : -1;
    if (deadFor < 0 || deadFor < 4) {
      ctx.save();
      ctx.translate(0, -pose.stand);
      if (deadFor >= 0) ctx.globalAlpha = Math.max(0, 1 - deadFor / 3);
      drawPet(ctx, s, pose, opt.time, me);
      ctx.restore();
    }
    if (deadFor >= 0) drawSparkles(ctx, petPx, FLOOR_Y - 50 - pose.stand, deadFor, opt.time);
  });

  // Small things are drawn in front of the pet, so they can always be seen and clicked.
  // The plate stays where it belongs; food held out to the pet, or dropped by it, can be elsewhere.
  // A thing the pet holds is lifted to its mouth.
  s.objects.forEach((o, i) => {
    if (CLASSES[o.cls] === 'food') {
      // (The plate is always on the floor.)
      drawPlate(ctx, roomToPx(o.homeX));
    }
    if (!o.present || o.id === dragged || CLASSES[o.cls] === 'bed' || CLASSES[o.cls] === 'trampoline' || o.kind === 'hand' || o.kind === 'platform') return;
    // A thrown thing flies in a low arc for a moment before it rolls.
    const flying = opt.thrown?.get(o.id);
    const hop = flying !== undefined && flying < 0.5 ? Math.sin((flying / 0.5) * Math.PI) * 70 : 0;
    const lift = heldLift(s, o) + hop;
    if (lift) {
      ctx.save();
      ctx.translate(0, -lift);
    }
    drawThing(ctx, s, o, objPx[i], opt.time);
    if (lift) ctx.restore();
  });
  // Glimmers: two things that go together, for a moment (thirteenth pass).
  for (const g of s.glimmer.shows) {
    const left = (g.until - s.tick) / TICK_HZ / Math.max(0.1, s.critters[0].genome.world.glimmerSec);
    if (left <= 0) continue;
    for (const id of g.ids) {
      const i = s.objects.findIndex((o) => o.id === id);
      const o = s.objects[i];
      if (!o || !o.present || o.id === dragged) continue;
      drawGlimmer(ctx, objPx[i], glimmerHeight(o.kind, o.state) - heldLift(s, o), left, opt.time);
    }
    const win = ROOMS[s.room].windows[g.window];
    if (win) drawGlimmer(ctx, (roomToPx(win[0]) + roomToPx(win[1])) / 2, 150, left, opt.time);
  }
  // The button of the thing you tapped, on the thing itself (twelfth pass: only after a tap).
  s.objects.forEach((o, i) => {
    if (o.id === dragged || o.id !== opt.openBadge) return;
    const b = badgeSpot(s, o, objPx[i]);
    if (!b) return;
    const hot = !!opt.hover && controlAt(s, opt.hover.x, opt.hover.y, opt.openBadge) === o.id;
    drawBadge(ctx, b.x, b.y, b.icon, hot);
  });
  // The selected critter's name over it, with two in the room (C1a, UI2). Then the Pat and Scold buttons over the critter
  // you tapped (UI3).
  if (two && !sel.pet.dead) {
    const i = s.critters.indexOf(sel);
    const name = opt.names?.[sel.id];
    if (name) drawNameTag(ctx, s, petPxs[i], poses[i], sel, name);
  }
  const badged = typeof opt.patBadge === 'number' ? s.critters.find((c) => c.id === opt.patBadge && !c.pet.dead) : undefined;
  if (badged) {
    const b = patBadgeSpot(badged, petPxs[s.critters.indexOf(badged)]);
    const hot = (q: { x: number; y: number }): boolean => !!opt.hover && Math.hypot(opt.hover.x - q.x, opt.hover.y - q.y) < BADGE_R + 4;
    drawBadge(ctx, b.pat.x, b.pat.y, 'pat', hot(b.pat));
    drawBadge(ctx, b.scold.x, b.scold.y, 'scold', hot(b.scold));
  }
  // The thing in the player's hand follows the pointer.
  const inHand = opt.dragging ? s.objects.find((o) => o.id === dragged && o.present) : undefined;
  if (opt.dragging && inHand) {
    ctx.save();
    ctx.globalAlpha = 0.9;
    // (The platform floats: it is held by its slab, not by its foot.)
    ctx.translate(0, opt.dragging.y - (inHand.kind === 'platform' ? FLOOR_Y - PLATFORM_TOP + 8 : FLOOR_Y - 20));
    drawThing(ctx, s, inHand, opt.dragging.x, opt.time);
    ctx.restore();
  }

  ctx.restore();

  // A small meter in the corner of the window, so it can be seen without the panel: its life (full until a feeling
  // sits at its worst), and the low state it is in, by name.
  {
    const w = 120;
    const x = viewW - w - 22;
    const y = 22;
    const lowNames: string[] = [];
    for (let d = 0; d < DRIVES.length; d++) {
      if ((sel.pet.low?.[d] ?? 0) <= 0) continue;
      const name = sel.genome.low.states[DRIVES[d]].name;
      if (!lowNames.includes(name)) lowNames.push(name);
    }
    const named = two ? opt.names?.[sel.id] : undefined;
    const state = sel.pet.dead ? 'gone' : lowNames.join(', ');
    // (With two, whose meter it is: the selected one's, the one the panel follows.)
    const label = named ? (state ? `${named}: ${state}` : named) : state;
    ctx.font = '600 14px system-ui, sans-serif';
    const lw = label ? ctx.measureText(label).width + 12 : 0;
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.roundRect(x - 34 - lw, y - 9, w + 46 + lw, 30, 15);
    ctx.fill();
    if (label) {
      ctx.fillStyle = sel.pet.dead ? '#6b6b78' : '#a8432f';
      ctx.fillText(label, x - 28 - lw, y + 11);
    }
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = sel.pet.dead ? '#9a9aa8' : sel.pet.ill ? '#8a9a78' : '#e2523f';
    ctx.fillText('♥', x - 26, y + 12);
    ctx.fillStyle = '#eadfce';
    ctx.beginPath();
    ctx.roundRect(x, y, w, 12, 6);
    ctx.fill();
    ctx.fillStyle = sel.chem.health < 0.999 ? '#c7493a' : sel.pet.ill ? '#d99a3c' : '#4fa36b';
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(6, w * (sel.pet.dead ? 0 : sel.chem.health)), 12, 6);
    ctx.fill();
  }

  if (opt.playerSaid && opt.playerSaid.age < 2.5) {
    const text = `You: ${opt.playerSaid.text}`;
    ctx.font = '600 20px system-ui, sans-serif';
    const w = ctx.measureText(text).width + 28;
    ctx.globalAlpha = Math.min(1, (2.5 - opt.playerSaid.age) * 3);
    ctx.fillStyle = '#2f2a25';
    ctx.beginPath();
    ctx.roundRect(16, 16, w, 38, 14);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 30, 36);
    ctx.textBaseline = 'alphabetic';
    ctx.globalAlpha = 1;
  }
}

/** One thing in the room, standing on the floor at x (stage pixels). */
function drawThing(ctx: CanvasRenderingContext2D, s: SimState, o: SimState['objects'][number], x: number, time: number): void {
  const name = CLASSES[o.cls];
  if (name === 'food') drawFruit(ctx, x, FLOOR_Y - 20);
  else if (name === 'bed') drawBed(ctx, x);
  else if (name === 'trampoline') drawTrampoline(ctx, x, 0);
  else if (name === 'ball') drawBall(ctx, x);
  else if (name === 'candle' || name === 'lit candle') drawCandle(ctx, x, name === 'lit candle', time);
  else if (name === 'jack' || name === 'open jack') drawJack(ctx, x, name === 'open jack', time);
  else if (name === 'doll') drawDoll(ctx, x, s.critters.some((c) => c.pet.attention === o.cls && VERBS[c.pet.action] === 'rest' && c.pet.phase === 'act'));
  else if (name === 'lamp' || name === 'glowing lamp') drawLamp(ctx, x, name === 'glowing lamp', time);
  else if (name === 'platform') drawPlatform(ctx, x, time);
  else if (name === 'soup' || name === 'empty bowl') drawSoup(ctx, x, name === 'soup', time);
  else if (name === 'jambox' || name === 'playing jambox') drawJambox(ctx, x, name === 'playing jambox', time);
  else if (o.kind === 'plant') drawPlant(ctx, x, o.state, s.tick < s.plant.wateredUntil, time);
  else if (o.kind === 'urn') drawUrn(ctx, x, s.urn.drinks / Math.max(1, s.critters[0].genome.world.urnDrinks), time);
  const squeakAt = Math.max(...s.critters.map((c) => c.pet.squeakAt));
  if (o.kind === 'doll' && squeakAt >= 0) drawSqueak(ctx, x, (s.tick - squeakAt) / TICK_HZ);
}

/**
 * Is this point on the button that is showing (the thing you tapped: `open`)? Returns the thing's id. Since the twelfth
 * pass a thing's button shows only after you tap the thing (Rob, 11/20); the thing's body is for pointing at it.
 */
export function controlAt(s: SimState, px: number, py: number, open: number | null | undefined): number | null {
  if (open === null || open === undefined) return null;
  const o = s.objects.find((t) => t.id === open);
  if (!o) return null;
  const b = badgeSpot(s, o, roomToPx(o.x));
  if (b && Math.hypot(px - b.x, py - b.y) < BADGE_R + 9) return o.id;
  return null;
}

/** Is this point on the Pat or the Scold button over this critter (shown after you tap it)? Which, or null. */
export function patBadgeAt(s: SimState, who: number, px: number, py: number): 'pat' | 'scold' | null {
  const me = s.critters.find((c) => c.id === who);
  if (!me || me.pet.dead) return null;
  const b = patBadgeSpot(me, roomToPx(me.pet.x));
  if (Math.hypot(px - b.pat.x, py - b.pat.y) < BADGE_R + 5) return 'pat';
  if (Math.hypot(px - b.scold.x, py - b.scold.y) < BADGE_R + 5) return 'scold';
  return null;
}

/** Does this thing have a button right now (so a tap on it opens one)? */
export function hasControl(s: SimState, id: number): boolean {
  const o = s.objects.find((t) => t.id === id);
  return !!o && badgeSpot(s, o, roomToPx(o.x)) !== null;
}

/** Sparkles where it died, drifting up and fading over a few seconds. */
function drawSparkles(ctx: CanvasRenderingContext2D, x: number, y: number, age: number, time: number): void {
  if (age > 6) return;
  ctx.save();
  for (let i = 0; i < 18; i++) {
    const a = (i * 2.39996) % (Math.PI * 2);
    const r = 10 + ((i * 37) % 50) + age * 14;
    const rise = age * (22 + (i % 5) * 9);
    const fade = Math.max(0, 1 - age / 6) * (0.55 + 0.45 * Math.sin(time * 9 + i));
    ctx.globalAlpha = fade;
    ctx.fillStyle = i % 3 === 0 ? '#ffd54a' : i % 3 === 1 ? '#c8b6ff' : '#fff6d6';
    const sx = x + Math.cos(a) * r;
    const sy = y + Math.sin(a) * r * 0.6 - rise;
    const k = 3 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(sx, sy - k * 1.6);
    ctx.lineTo(sx + k * 0.5, sy - k * 0.5);
    ctx.lineTo(sx + k * 1.6, sy);
    ctx.lineTo(sx + k * 0.5, sy + k * 0.5);
    ctx.lineTo(sx, sy + k * 1.6);
    ctx.lineTo(sx - k * 0.5, sy + k * 0.5);
    ctx.lineTo(sx - k * 1.6, sy);
    ctx.lineTo(sx - k * 0.5, sy - k * 0.5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** What did the player click on? */
export function hitTest(
  s: SimState,
  px: number,
  py: number,
): { kind: 'pet'; /** Which critter (C1a). */ who: number } | { kind: 'object'; cls: number; id: number; /** Squarely on it (it can be picked up), not a near miss. */ square: boolean } | null {
  // 1. A click squarely on a thing means that thing, even if the pet is standing right by it.
  for (const o of s.objects) {
    const dx = Math.abs(px - roomToPx(o.x));
    const name = CLASSES[o.cls];
    // A thing the pet holds is drawn lifted to its mouth; test the click where it is drawn.
    const lift = heldLift(s, o);
    if (!o.present || o.kind === 'hand') continue;
    const y = py + lift;
    const onIt =
      (name === 'ball' && dx < 30 && y > FLOOR_Y - 50) ||
      (name === 'food' && dx < 46 && y > FLOOR_Y - 55) ||
      (name === 'bed' && dx < 66 && y > FLOOR_Y - 45) ||
      ((name === 'candle' || name === 'lit candle') && dx < 22 && y > FLOOR_Y - 85) ||
      (name === 'jack' && dx < 34 && y > FLOOR_Y - 55) ||
      (name === 'open jack' && dx < 34 && y > FLOOR_Y - 135) ||
      (name === 'doll' && dx < 22 && y > FLOOR_Y - 60) ||
      ((name === 'lamp' || name === 'glowing lamp') && dx < 22 && y > FLOOR_Y - 110) ||
      (name === 'trampoline' && dx < 54 && y > FLOOR_Y - TRAMPOLINE_TOP - 12) ||
      ((name === 'soup' || name === 'empty bowl') && dx < 32 && y > FLOOR_Y - 40) ||
      ((name === 'jambox' || name === 'playing jambox') && dx < 32 && y > FLOOR_Y - 75) ||
      (o.kind === 'plant' && dx < 26 && y > FLOOR_Y - 34 - PLANT_STEM[plantStage(o.state)] - 22) ||
      (o.kind === 'urn' && dx < 22 && y > FLOOR_Y - 58) ||
      // (Up in the air; not where the pet stands on it.)
      (name === 'platform' && dx < PLATFORM_HALF_PX + 10 && py > FLOOR_Y - PLATFORM_TOP && py < FLOOR_Y - PLATFORM_TOP + 34);
    // (A thing up on the platform: only where it is drawn, not the whole column under it.)
    if (onIt && lift >= PLATFORM_TOP && y > FLOOR_Y + 12) continue;
    if (onIt) return { kind: 'object', cls: o.cls, id: o.id, square: true };
  }
  // 2. Otherwise a click on a critter is a tap ("this is about you"): the nearest one, if two overlap. (Not once it has
  // died.)
  const tapped = critterAt(s, px, py, 58, 130, 30);
  if (tapped) return { kind: 'pet', who: tapped.id };
  // 3. Otherwise a near miss still counts as pointing at the nearest thing.
  let best: { cls: number; id: number; dist: number } | null = null;
  for (const o of s.objects) {
    // (The platform, and what is on it, are up in the air: only a click on them counts.)
    if (!o.present || o.kind === 'hand' || o.kind === 'platform' || o.on >= 0) continue;
    const reach = CLASSES[o.cls] === 'bed' ? 80 : 40;
    const dist = Math.abs(px - roomToPx(o.x));
    if (dist < reach && py > FLOOR_Y - 120 && (!best || dist < best.dist)) best = { cls: o.cls, id: o.id, dist };
  }
  return best ? { kind: 'object', cls: best.cls, id: best.id, square: false } : null;
}

/** The critter close enough to this point to count as holding something up to it (the nearest), if any: its id. */
export function nearPet(s: SimState, px: number, py: number): number | null {
  return critterAt(s, px, py, 90, 170, 40)?.id ?? null;
}

/** Is this point on a critter's body (where it is drawn, up on the platform if it is)? */
export function onPet(s: SimState, px: number, py: number): boolean {
  return critterAt(s, px, py, 50, 125, 20) !== null;
}

/** The living critter nearest this point, within `half` pixels either side and from `above` over the floor to `below` under it. */
function critterAt(s: SimState, px: number, py: number, half: number, above: number, below: number): Critter | null {
  let best: Critter | null = null;
  let bestD = Infinity;
  for (const me of s.critters) {
    if (me.pet.dead) continue;
    const up = me.pet.perch >= 0 ? PLATFORM_TOP : 0;
    const d = Math.abs(px - roomToPx(me.pet.x));
    if (d < half && py + up > FLOOR_Y - above && py + up < FLOOR_Y + below && d < bestD) {
      best = me;
      bestD = d;
    }
  }
  return best;
}

/** The selected critter: the one a pat goes to, whose panel shows (C1a). */
function selectedOf(s: SimState): Critter {
  return s.critters.find((c) => c.id === s.selected) ?? s.critters[0];
}

/**
 * The selected critter's mark at its feet, with two in the room (C1a, UI2): a double ring in dark ink, so it reads by
 * shape and lightness, never by colour alone.
 */
function drawSelectedRing(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(47,42,37,0.85)';
  ctx.lineWidth = 3;
  ellipse(ctx, x, y, 58 * size + 8, 12);
  ctx.stroke();
  ctx.lineWidth = 2;
  ellipse(ctx, x, y, 58 * size + 16, 17);
  ctx.stroke();
  ctx.restore();
}

/** The selected critter's name, on a dark tag just over its head (C1a, UI2). */
function drawNameTag(ctx: CanvasRenderingContext2D, s: SimState, x: number, pose: PetPose, me: Critter, name: string): void {
  const R = 50 * me.genome.look.size;
  const top = FLOOR_Y + 8 - 2 * R * me.genome.look.roundness * pose.squashY - pose.lift - pose.stand;
  ctx.save();
  ctx.font = '700 17px system-ui, sans-serif';
  const w = ctx.measureText(name).width + 20;
  // (Above its ears; above its speech bubble while it is talking, so neither covers the other.)
  const sinceSaid = (s.tick - me.pet.said.tick) / TICK_HZ;
  const talking = me.pet.said.text !== '' && me.pet.said.tick >= 0 && sinceSaid >= 0 && sinceSaid < 2.6;
  const y = Math.max(8, talking ? top - 92 - pose.lift * 0.2 - 34 : top - 40);
  const left = Math.min(view.left + view.width - w - 6, Math.max(view.left + 6, x - w / 2));
  ctx.fillStyle = 'rgba(47,42,37,0.88)';
  ctx.beginPath();
  ctx.roundRect(left, y, w, 26, 13);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, left + 10, y + 13.5);
  ctx.restore();
}

/** Is this point on the fruit (not just its plate), so it can be picked up? */
export function onFood(s: SimState, px: number, py: number): boolean {
  const food = s.objects.find((o) => CLASSES[o.cls] === 'food' && o.present);
  if (!food) return false;
  return Math.abs(px - roomToPx(food.x)) < 46 && py > FLOOR_Y - 60 && py < FLOOR_Y + 20;
}

/** Colours for things on the strip under the room. */
const MINIMAP_COLOURS: Record<string, string> = {
  food: '#d9463b',
  ball: '#4f8fd9',
  bed: '#8f7fe0',
  candle: '#e9d8b4',
  jack: '#e5574a',
  doll: '#e58fb0',
  lamp: '#c25fd9',
  trampoline: '#2f3a4a',
  platform: '#c9a27a',
  soup: '#e8a24a',
  jambox: '#4c5070',
  plant: '#5f9e57',
  urn: '#5f9fd2',
};

/**
 * The strip under the room: the whole room at a glance, with the window onto it outlined. Each thing is a short bar
 * in its colour, the pet an orange dot. (`w` and `h` are the strip's size in CSS pixels.)
 */
export function drawMinimap(ctx: CanvasRenderingContext2D, s: SimState, camX: number, viewW: number, w: number, h: number): void {
  const total = worldWidthPx(s);
  const scale = w / total;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#efe6d8';
  ctx.beginPath();
  ctx.roundRect(0, 0, w, h, 6);
  ctx.fill();
  // Each thing's bar is taller and stronger the more it catches the pet's eye right now (see `visibility` in the core):
  // near it, moving, a flame, the candle's light, a fresh squeak, or the whole room when it is up on the platform.
  for (const o of s.objects) {
    if (!o.present || o.kind === 'hand') continue;
    const x = roomToPx(o.x) * scale;
    const seen = Math.max(0, Math.min(1, visibility(s, selectedOf(s), o) / 0.9));
    const bar = h * (0.22 + 0.58 * seen);
    ctx.globalAlpha = 0.35 + 0.65 * seen;
    ctx.fillStyle = MINIMAP_COLOURS[o.kind] ?? '#9a8f80';
    ctx.fillRect(x - 3, h * 0.88 - bar, 6, bar);
  }
  ctx.globalAlpha = 1;
  // Each critter a dot: the first round, the second a diamond (C1a: by shape); the selected one ringed, with two.
  for (const me of s.critters) {
    if (me.pet.dead) continue;
    const x = roomToPx(me.pet.x) * scale;
    const y = h * 0.5;
    ctx.fillStyle = me.genome.look.body;
    if (me.id === s.critters[0].id) ellipse(ctx, x, y, 5, 5);
    else {
      ctx.beginPath();
      ctx.moveTo(x, y - 6);
      ctx.lineTo(x + 6, y);
      ctx.lineTo(x, y + 6);
      ctx.lineTo(x - 6, y);
      ctx.closePath();
    }
    ctx.fill();
    if (s.critters.length > 1 && me.id === s.selected) {
      ctx.strokeStyle = 'rgba(47,42,37,0.85)';
      ctx.lineWidth = 1.5;
      ellipse(ctx, x, y, 8.5, 8.5);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = 'rgba(47,42,37,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(camX * scale + 1, 1, Math.min(w - 2, viewW * scale - 2), h - 2, 5);
  ctx.stroke();
}
