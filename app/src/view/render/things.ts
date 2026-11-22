// The small things in the room, each drawn standing on the floor at x: the apple and its plate, the ball, the candle and its
// light, the doll and its squeak, the jack-in-the-box, the soup, the jambox and the lava lamp. `drawThing` picks the right one.

import type { SimState } from '../../core/index.ts';
import { CLASSES, COLD, HOT, TICK_HZ, VERBS, cauldronWarmth, heightOf, traitOf, wallSpotIndex } from '../../core/index.ts';
import { drawBed, drawPlatform, drawTrampoline } from './furniture.ts';
import { drawFallenFruit } from './fruit.ts';
import { drawPlant, drawUrn } from './garden.ts';
import { drawSourceThing } from './sources.ts';
import { FLOOR_Y, PLATFORM_TOP, PX_PER_UNIT, ellipse, levelPx, standPx } from './stage.ts';

/** A thing the pet holds is drawn this much higher, at its mouth. */
const HELD_LIFT = 34;

export function drawPlate(ctx: CanvasRenderingContext2D, x: number): void {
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
export function drawLampLight(ctx: CanvasRenderingContext2D, s: SimState, x: number): void {
  const r = s.critters[0].genome.world.lampLightRange * PX_PER_UNIT;
  if (r <= 0) return;
  const y = FLOOR_Y - 60;
  const g = ctx.createRadialGradient(x, y, 10, x, y, r);
  g.addColorStop(0, 'rgba(240,120,170,0.2)');
  g.addColorStop(1, 'rgba(240,120,170,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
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
  // (H1: its steam, or its frost, goes by how warm it is: `drawTraitMark`.)
  void time;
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

/**
 * The torch (H1): a wooden handle with an iron cup on top. On a wall spot the bracket's ring holds it; on the floor or a
 * shelf it stands in a small three-legged foot. Lit, a tall flame and a warm glow; out, a dark, sooty cup.
 */
function drawTorch(ctx: CanvasRenderingContext2D, x: number, lit: boolean, onWall: boolean, time: number): void {
  // (On the wall it hangs in the ring, lower than it would stand, so its flame stays inside the room.)
  const base = onWall ? FLOOR_Y + TORCH_HANG : FLOOR_Y;
  if (!onWall) {
    ctx.fillStyle = 'rgba(0,0,0,0.1)';
    ellipse(ctx, x, FLOOR_Y + 10, 20, 5);
    ctx.fill();
    ctx.strokeStyle = '#4a3d33';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, base - 14);
    ctx.lineTo(x - 13, base + 6);
    ctx.moveTo(x, base - 14);
    ctx.lineTo(x + 13, base + 6);
    ctx.moveTo(x, base - 14);
    ctx.lineTo(x, base + 6);
    ctx.stroke();
    ctx.lineCap = 'butt';
  }
  const top = base - 46;
  if (lit) {
    const glow = ctx.createRadialGradient(x, top - 14, 4, x, top - 14, 80);
    glow.addColorStop(0, 'rgba(255,170,70,0.5)');
    glow.addColorStop(1, 'rgba(255,170,70,0)');
    ctx.fillStyle = glow;
    ellipse(ctx, x, top - 14, 80, 80);
    ctx.fill();
  }
  // The handle, narrower at the foot.
  ctx.fillStyle = '#9a6b42';
  ctx.strokeStyle = '#6e4a2c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 6, top + 8);
  ctx.lineTo(x + 6, top + 8);
  ctx.lineTo(x + 3.5, base);
  ctx.lineTo(x - 3.5, base);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // The iron cup.
  ctx.fillStyle = '#3d3a3a';
  ctx.beginPath();
  ctx.moveTo(x - 13, top - 4);
  ctx.lineTo(x + 13, top - 4);
  ctx.lineTo(x + 7, top + 10);
  ctx.lineTo(x - 7, top + 10);
  ctx.closePath();
  ctx.fill();
  if (!lit) {
    // Out: soot in the cup, a thin wisp gone cold.
    ctx.fillStyle = '#1f1d1d';
    ellipse(ctx, x, top - 4, 12, 3);
    ctx.fill();
    return;
  }
  const flicker = 1 + 0.14 * Math.sin(time * 11) + 0.08 * Math.sin(time * 23);
  const sway = 2.5 * Math.sin(time * 6);
  ctx.fillStyle = '#ff8a1f';
  ctx.beginPath();
  ctx.moveTo(x + sway, top - 4 - 36 * flicker);
  ctx.quadraticCurveTo(x + 20, top - 16, x + 11, top - 3);
  ctx.lineTo(x - 11, top - 3);
  ctx.quadraticCurveTo(x - 20, top - 16, x + sway, top - 4 - 36 * flicker);
  ctx.fill();
  ctx.fillStyle = '#ffd25e';
  ctx.beginPath();
  ctx.moveTo(x + sway * 0.6, top - 4 - 22 * flicker);
  ctx.quadraticCurveTo(x + 10, top - 10, x + 5, top - 3);
  ctx.lineTo(x - 5, top - 3);
  ctx.quadraticCurveTo(x - 10, top - 10, x + sway * 0.6, top - 4 - 22 * flicker);
  ctx.fill();
}

/** How high the top of each thing is above where it stands (pixels): its steam or frost sits there. */
const TOP_OF: Record<string, number> = { soup: 30, cauldron: 70, urn: 56 };

/** On a wall spot the torch hangs this many pixels lower than it would stand (its foot below the bracket's ring). */
export const TORCH_HANG = 24;

/** The lit torch's warm light on what is near it (as far as its light reaches: H1), like the candle's, stronger. */
export function drawTorchLight(ctx: CanvasRenderingContext2D, s: SimState, x: number, lift: number): void {
  const r = s.critters[0].genome.heat.torchLightRange * PX_PER_UNIT;
  if (r <= 0) return;
  const y = FLOOR_Y - 70 - lift;
  const g = ctx.createRadialGradient(x, y, 10, x, y, r);
  g.addColorStop(0, 'rgba(255,170,90,0.3)');
  g.addColorStop(1, 'rgba(255,170,90,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}

/**
 * The cauldron (H1): a round iron pot on three short legs, over a few logs. Lit (the torch close by), flames lick up
 * round it and it bubbles; out, the logs are dark.
 */
function drawCauldron(ctx: CanvasRenderingContext2D, x: number, lit: boolean, time: number): void {
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ellipse(ctx, x, FLOOR_Y + 10, 44, 7);
  ctx.fill();
  // The logs.
  ctx.fillStyle = lit ? '#7a4a2a' : '#5a4636';
  ctx.save();
  ctx.translate(x, FLOOR_Y + 2);
  for (const r of [-0.25, 0.25]) {
    ctx.save();
    ctx.rotate(r);
    ctx.beginPath();
    ctx.roundRect(-30, -5, 60, 10, 5);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  if (lit) {
    const glow = ctx.createRadialGradient(x, FLOOR_Y - 10, 4, x, FLOOR_Y - 10, 70);
    glow.addColorStop(0, 'rgba(255,160,60,0.4)');
    glow.addColorStop(1, 'rgba(255,160,60,0)');
    ctx.fillStyle = glow;
    ellipse(ctx, x, FLOOR_Y - 10, 70, 60);
    ctx.fill();
    for (let i = 0; i < 4; i++) {
      const fx = x - 24 + i * 16;
      const h = 22 + 8 * Math.sin(time * 9 + i * 1.7);
      ctx.fillStyle = i % 2 ? '#ffd25e' : '#ff8a1f';
      ctx.beginPath();
      ctx.moveTo(fx - 8, FLOOR_Y - 2);
      ctx.quadraticCurveTo(fx - 6, FLOOR_Y - h * 0.6, fx + Math.sin(time * 5 + i) * 3, FLOOR_Y - h);
      ctx.quadraticCurveTo(fx + 6, FLOOR_Y - h * 0.6, fx + 8, FLOOR_Y - 2);
      ctx.fill();
    }
  }
  // Three short legs, then the pot.
  ctx.strokeStyle = '#2b2828';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - 24, FLOOR_Y - 14);
  ctx.lineTo(x - 30, FLOOR_Y + 2);
  ctx.moveTo(x + 24, FLOOR_Y - 14);
  ctx.lineTo(x + 30, FLOOR_Y + 2);
  ctx.stroke();
  ctx.fillStyle = '#353131';
  ellipse(ctx, x, FLOOR_Y - 34, 38, 28);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ellipse(ctx, x - 16, FLOOR_Y - 44, 8, 12, -0.4);
  ctx.fill();
  // The rim and what is in it.
  ctx.fillStyle = '#2b2828';
  ellipse(ctx, x, FLOOR_Y - 58, 34, 8);
  ctx.fill();
  ctx.fillStyle = lit ? '#e8a24a' : '#b9a37e';
  ellipse(ctx, x, FLOOR_Y - 58, 28, 5);
  ctx.fill();
  if (!lit) return;
  ctx.fillStyle = 'rgba(255,240,200,0.8)';
  for (let i = 0; i < 3; i++) {
    const t = (time * 1.3 + i / 3) % 1;
    ellipse(ctx, x - 14 + i * 14, FLOOR_Y - 58, 3 * Math.sin(t * Math.PI) + 0.5, 2 * Math.sin(t * Math.PI) + 0.3);
    ctx.fill();
  }
}

/** Three wavy lines rising: steam (H1, X1: a hot thing shows by this shape, never by a colour). */
function drawSteam(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const dx of [-11, 0, 11]) {
    const rise = ((time * 0.6 + dx / 33 + 1) % 1) * 8;
    for (let j = 0; j <= 10; j++) {
      const py = y - rise - j * 2.8;
      const px = x + dx + Math.sin(j * 0.8 + time * 3 + dx) * 3.5;
      if (j === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
  }
  // A thin dark edge under the white, so the steam shows on the light wall too.
  ctx.strokeStyle = 'rgba(60,70,90,0.4)';
  ctx.lineWidth = 4.5;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();
}

/** A six-armed frost crystal (H1, X1: a cold thing shows by this shape). */
function drawFrostCrystal(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const ex = x + Math.cos(a) * r;
    const ey = y + Math.sin(a) * r;
    ctx.moveTo(x, y);
    ctx.lineTo(ex, ey);
    // Two little barbs on each arm.
    const bx = x + Math.cos(a) * r * 0.6;
    const by = y + Math.sin(a) * r * 0.6;
    for (const side of [-1, 1]) {
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(a + side * 0.8) * r * 0.35, by + Math.sin(a + side * 0.8) * r * 0.35);
    }
  }
  ctx.stroke();
}

function drawFrost(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.lineCap = 'round';
  // A dark edge under the white, so it shows on the pale bowl and the wall.
  for (const [w, c] of [[4, 'rgba(40,70,120,0.55)'], [2, '#ffffff']] as const) {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    drawFrostCrystal(ctx, x - 14, y - 4, 7);
    drawFrostCrystal(ctx, x + 2, y - 14, 9);
    drawFrostCrystal(ctx, x + 16, y - 2, 6);
  }
  ctx.restore();
}

/**
 * Its trait as a mark over it (H1, X1; TR1): steam over a hot bowl or the lit cauldron, frost on a cold one. (A flame is
 * mark enough for the torch and the candle.) Drawn where the thing is drawn, so it goes up with it.
 */
export function drawTraitMark(ctx: CanvasRenderingContext2D, s: SimState, o: SimState['objects'][number], x: number, time: number): void {
  // (11/22: warm bread, a wisp of steam; and the cauldron as it cools.)
  if (o.kind === 'bread') return drawWarmLoaf(ctx, s, o, x, time);
  if (o.kind === 'cauldron') return drawCauldronWarmth(ctx, s, o, x, time);
  // (H2b: and the urn's water, warm or cold.)
  if (o.kind !== 'soup' && o.kind !== 'urn') return;
  const t = traitOf(s, o);
  const y = FLOOR_Y - (TOP_OF[o.kind] ?? 40);
  if (t === HOT) drawSteam(ctx, x, y - 4, time);
  else if (t === COLD) drawFrost(ctx, x, y + 6);
}

/** A single wisp of steam (11/22): one wavy line of `drawSteam`'s, for a warm loaf or a cooling pot. */
function drawWisp(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, lines: number[] = [0]): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const dx of lines) {
    const rise = ((time * 0.5 + dx / 33 + 1) % 1) * 6;
    for (let j = 0; j <= 8; j++) {
      const py = y - rise - j * 2.6;
      const px = x + dx + Math.sin(j * 0.9 + time * 2.5 + dx) * 3;
      if (j === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
  }
  ctx.strokeStyle = 'rgba(60,70,90,0.4)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.restore();
}

/** Warm bread (11/22): a wisp of steam over the loaf while it is warm (by shape, never colour). */
function drawWarmLoaf(ctx: CanvasRenderingContext2D, s: SimState, o: SimState['objects'][number], x: number, time: number): void {
  if (traitOf(s, o) !== HOT) return;
  // (Over its middle as it is eaten from the right: see drawLoaf.)
  const bites = o.state === 'last bite' ? 2 : o.state === 'bitten' ? 1 : 0;
  drawWisp(ctx, x - bites * 8, FLOOR_Y - 40, time, [-6, 6]);
}

/**
 * The cauldron by its own warmth (11/22): hot, full steam (lit) or less steam (cooling, its fire out); cooling, embers
 * glow under it, dimmer and fewer as it cools; cold, frost. Shape and lightness, never colour alone.
 */
function drawCauldronWarmth(ctx: CanvasRenderingContext2D, s: SimState, o: SimState['objects'][number], x: number, time: number): void {
  const t = traitOf(s, o);
  const w = cauldronWarmth(o);
  const y = FLOOR_Y - TOP_OF.cauldron;
  const lit = o.state === 'lit';
  if (!lit && w > 0.02) drawEmbers(ctx, x, w, time);
  if (t === COLD) return drawFrost(ctx, x, y + 6);
  if (t === HOT) return lit ? drawSteam(ctx, x, y - 4, time) : drawWisp(ctx, x, y - 2, time, [-7, 7]);
  // (Warm, no longer hot: one thin wisp.)
  if (w > 0.3) drawWisp(ctx, x, y - 2, time);
}

/** Embers under a cooling cauldron (11/22): round coals with a pale glowing middle; fewer and dimmer as it cools. */
function drawEmbers(ctx: CanvasRenderingContext2D, x: number, warmth: number, time: number): void {
  const n = Math.max(1, Math.round(warmth * 6));
  ctx.save();
  for (let i = 0; i < n; i++) {
    const ex = x - 22 + ((i * 37) % 46);
    const ey = FLOOR_Y + 1 - (i % 2) * 4;
    const pulse = 0.75 + 0.25 * Math.sin(time * 3 + i * 1.9);
    ctx.fillStyle = '#2b2020';
    ellipse(ctx, ex, ey, 5, 3.5);
    ctx.fill();
    ctx.fillStyle = `rgba(255,${Math.round(150 + 90 * warmth)},90,${(0.35 + 0.6 * warmth) * pulse})`;
    ellipse(ctx, ex, ey - 0.5, 3, 2);
    ctx.fill();
  }
  ctx.restore();
}

/** A lit candle's warm light on what is near it (as far as its light reaches for the pet). */
export function drawCandleLight(ctx: CanvasRenderingContext2D, s: SimState, x: number, lift: number): void {
  const r = s.critters[0].genome.world.candleLightRange * PX_PER_UNIT;
  if (r <= 0) return;
  const y = FLOOR_Y - 70 - lift;
  const g = ctx.createRadialGradient(x, y, 10, x, y, r);
  g.addColorStop(0, 'rgba(255,196,110,0.28)');
  g.addColorStop(1, 'rgba(255,196,110,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}

/**
 * How far above the floor a thing is drawn: one the pet holds at its mouth (up on the platform too, if the pet is), one
 * sitting on the floating platform on its top.
 */
export function heldLift(s: SimState, o: SimState['objects'][number]): number {
  const holder = s.critters.find((c) => c.pet.holding === o.id);
  if (holder) return HELD_LIFT + (holder.pet.perch >= 0 ? PLATFORM_TOP : standPx(holder));
  // (R1: on a shelf, its top; on the floor, the stoop where it is.)
  return o.on >= 0 ? PLATFORM_TOP : levelPx(heightOf(s, o));
}

/** One thing in the room, standing on the floor at x (stage pixels). */
export function drawThing(ctx: CanvasRenderingContext2D, s: SimState, o: SimState['objects'][number], x: number, time: number): void {
  const name = CLASSES[o.cls];
  // (H2a: the loaf, the bread box, the fountain and the basket. The loaf is food, but not the apple.)
  if (drawSourceThing(ctx, s, o, x, time)) {
    // (11/22: the loaf's wisp of steam while it is warm.)
    drawTraitMark(ctx, s, o, x, time);
    return;
  }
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
  // (H1.)
  else if (o.kind === 'torch') drawTorch(ctx, x, o.state === 'lit', wallSpotIndex(o.on) >= 0, time);
  else if (o.kind === 'cauldron') drawCauldron(ctx, x, o.state === 'lit', time);
  // (H2b: the plant's fruit, ripe or overripe.)
  else if (o.kind === 'fruit') drawFallenFruit(ctx, x, 0, o.state === 'overripe', time);
  drawTraitMark(ctx, s, o, x, time);
  const squeakAt = Math.max(...s.critters.map((c) => c.pet.squeakAt));
  if (o.kind === 'doll' && squeakAt >= 0) drawSqueak(ctx, x, (s.tick - squeakAt) / TICK_HZ);
}
