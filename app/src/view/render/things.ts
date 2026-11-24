// The small things in the room, each drawn standing on the floor at x: the apple and its plate, the ball, the candle and its
// light, the doll and its squeak, the jack-in-the-box, the soup, the jambox and the lava lamp. `drawThing` picks the right one.
// (Look Pass, 11/22: one finish for all of them, from finish.ts: no ink outlines, no comic words or notes.)

import { drawFanBot } from './fan.ts';
import type { SimState } from '../../core/index.ts';
import { CLASSES, COLD, HOT, TICK_HZ, VERBS, heightOf, potHeat, traitOf, wallSpotIndex, staleLoaf, leavesOff } from '../../core/index.ts';
import { lightRangeOf } from '../../core/overrides.ts';
import { drawBed, drawPlatform, drawTrampoline } from './furniture.ts';
import { drawFallenFruit } from './fruit.ts';
import { drawPlant, drawUrn, drawPulledLeaf, drawPickedFlower } from './garden.ts';
import { drawSourceThing } from './sources.ts';
import { drawFlame, drawFrostLine, drawGlow, drawIcicles, drawSoundRings, drawWisps, floorShadow, shadeOver, shine, solid, solidEllipse, solidRect, tone } from './finish.ts';
import { FLOOR_Y, PLATFORM_TOP, PX_PER_UNIT, ellipse, levelPx, standPx } from './stage.ts';

/** A thing the pet holds is drawn this much higher, at its mouth. */
const HELD_LIFT = 34;

export function drawPlate(ctx: CanvasRenderingContext2D, x: number): void {
  floorShadow(ctx, x, FLOOR_Y + 12, 44, 8);
  solidEllipse(ctx, '#e9edf0', x, FLOOR_Y + 5, 42, 10, { dark: 0.18 });
  ctx.fillStyle = '#f6f8f9';
  ellipse(ctx, x, FLOOR_Y + 3, 30, 6);
  ctx.fill();
}

/** The apple (the classic room's food), centred on (x, y). On its plate y is FLOOR_Y - 20. */
function drawFruit(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const RED = '#c4503f';
  solid(ctx, RED, { x: x - 26, y: y - 21, w: 52, h: 42 }, () => {
    ctx.beginPath();
    ctx.moveTo(x, y - 15);
    ctx.bezierCurveTo(x - 10, y - 24, x - 27, y - 18, x - 26, y);
    ctx.bezierCurveTo(x - 25, y + 16, x - 12, y + 23, x, y + 18);
    ctx.bezierCurveTo(x + 12, y + 23, x + 25, y + 16, x + 26, y);
    ctx.bezierCurveTo(x + 27, y - 18, x + 10, y - 24, x, y - 15);
    ctx.closePath();
  }, { round: true });
  shine(ctx, x - 12, y - 7, 4, 7, -0.4, 0.4);
  ctx.strokeStyle = '#5e4630';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y - 14);
  ctx.quadraticCurveTo(x + 1, y - 24, x + 5, y - 28);
  ctx.stroke();
  // (A dark olive leaf: told from the red by lightness too.)
  solid(ctx, '#4f6e3a', { x: x + 4, y: y - 33, w: 18, h: 9 }, () => {
    ctx.beginPath();
    ctx.moveTo(x + 5, y - 27);
    ctx.quadraticCurveTo(x + 12, y - 35, x + 22, y - 30);
    ctx.quadraticCurveTo(x + 13, y - 23, x + 5, y - 27);
  });
  ctx.lineCap = 'butt';
}

function drawBall(ctx: CanvasRenderingContext2D, x: number): void {
  const r = 24;
  const y = FLOOR_Y - r + 6;
  floorShadow(ctx, x, FLOOR_Y + 10, 24, 6);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(x / r);
  ctx.fillStyle = '#4f7fb8';
  ellipse(ctx, 0, 0, r, r);
  ctx.fill();
  ctx.fillStyle = '#efc95a';
  for (const a of [0, Math.PI]) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, a - 0.5, a + 0.5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#f4efe4';
  ellipse(ctx, 0, 0, 4, 4);
  ctx.fill();
  ctx.restore();
  shadeOver(ctx, { x: x - r, y: y - r, w: 2 * r, h: 2 * r }, 'ellipse');
  shine(ctx, x - 8, y - 9, 6, 4, -0.6, 0.35);
}

/** A candle in a dish. Lit, it has a flickering flame and a warm glow; out, a dark wick. */
function drawCandle(ctx: CanvasRenderingContext2D, x: number, lit: boolean, time: number): void {
  floorShadow(ctx, x, FLOOR_Y + 10, 24, 5);
  if (lit) drawGlow(ctx, x, FLOOR_Y - 64, 64, 0.4);
  // The brass dish.
  solidEllipse(ctx, '#b8935a', x, FLOOR_Y + 4, 22, 6);
  ctx.fillStyle = tone('#b8935a', 0.25);
  ellipse(ctx, x, FLOOR_Y + 2.5, 15, 3.2);
  ctx.fill();
  // The wax, with a drip down its side and a soft hollow round the wick.
  const WAX = '#f1e8d6';
  solidRect(ctx, WAX, x - 9, FLOOR_Y - 46, 18, 48, 3, { dark: 0.2 });
  ctx.fillStyle = WAX;
  ctx.beginPath();
  ctx.moveTo(x - 9, FLOOR_Y - 44);
  ctx.quadraticCurveTo(x - 11.5, FLOOR_Y - 34, x - 10, FLOOR_Y - 26);
  ctx.quadraticCurveTo(x - 8, FLOOR_Y - 24, x - 7, FLOOR_Y - 30);
  ctx.lineTo(x - 7, FLOOR_Y - 44);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = tone(WAX, -0.12);
  ellipse(ctx, x, FLOOR_Y - 46, 7, 2);
  ctx.fill();
  ctx.strokeStyle = '#2f2722';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, FLOOR_Y - 46);
  ctx.quadraticCurveTo(x + 0.5, FLOOR_Y - 50, x + (lit ? 0 : 1.5), FLOOR_Y - 53);
  ctx.stroke();
  ctx.lineCap = 'butt';
  if (lit) drawFlame(ctx, x, FLOOR_Y - 49, 11, 26, time);
}

/** A rag doll sitting on the floor: a round cloth head with button eyes and a stitched smile, yarn hair, a dress. Squashed when it is being cuddled. */
function drawDoll(ctx: CanvasRenderingContext2D, x: number, cuddled: boolean): void {
  floorShadow(ctx, x, FLOOR_Y + 10, 22, 5);
  ctx.save();
  if (cuddled) {
    ctx.translate(x, FLOOR_Y + 6);
    ctx.scale(1.08, 0.9);
    ctx.translate(-x, -(FLOOR_Y + 6));
  }
  const y = FLOOR_Y;
  const SKIN = '#e9c7a6';
  const DRESS = '#6f9a90';
  const HAIR = '#9a5a44';
  // Legs, then the dress.
  solidRect(ctx, SKIN, x - 10, y - 2, 7, 8, 3);
  solidRect(ctx, SKIN, x + 3, y - 2, 7, 8, 3);
  solid(ctx, DRESS, { x: x - 18, y: y - 34, w: 36, h: 38 }, () => {
    ctx.beginPath();
    ctx.moveTo(x - 6, y - 34);
    ctx.lineTo(x + 6, y - 34);
    ctx.quadraticCurveTo(x + 16, y - 10, x + 19, y + 2);
    ctx.quadraticCurveTo(x, y + 6, x - 19, y + 2);
    ctx.quadraticCurveTo(x - 16, y - 10, x - 6, y - 34);
    ctx.closePath();
  });
  // A collar.
  ctx.fillStyle = '#efe6d6';
  ellipse(ctx, x, y - 33, 8, 3);
  ctx.fill();
  // Arms.
  for (const side of [-1, 1]) {
    solid(ctx, SKIN, { x: x + side * 13 - 4, y: y - 24, w: 8, h: 18 }, () => ellipse(ctx, x + side * 13, y - 15, 4, 9, side * -0.6), { round: true });
  }
  // The head, the hair, the face.
  solidEllipse(ctx, SKIN, x, y - 43, 13, 13);
  ctx.fillStyle = HAIR;
  ctx.beginPath();
  ctx.moveTo(x - 13, y - 44);
  ctx.quadraticCurveTo(x - 13, y - 57, x, y - 57);
  ctx.quadraticCurveTo(x + 13, y - 57, x + 13, y - 44);
  ctx.quadraticCurveTo(x + 6, y - 50, x, y - 49);
  ctx.quadraticCurveTo(x - 6, y - 50, x - 13, y - 44);
  ctx.fill();
  solidEllipse(ctx, HAIR, x - 14, y - 44, 4, 5);
  solidEllipse(ctx, HAIR, x + 14, y - 44, 4, 5);
  ctx.fillStyle = '#3a2e28';
  ellipse(ctx, x - 4.5, y - 42, 1.9, 1.9);
  ctx.fill();
  ellipse(ctx, x + 4.5, y - 42, 1.9, 1.9);
  ctx.fill();
  ctx.strokeStyle = tone(SKIN, -0.4);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(x, y - 39, 3.2, 0.35, Math.PI - 0.35);
  ctx.stroke();
  ctx.restore();
}

/**
 * The lava lamp. On (thirteenth pass: it has a switch), its glass is lit and its blobs rise and fall; off, the glass is
 * pale and the blobs lie still at the bottom.
 */
function drawLamp(ctx: CanvasRenderingContext2D, x: number, on: boolean, time: number): void {
  floorShadow(ctx, x, FLOOR_Y + 10, 22, 5);
  if (on) {
    const glowAt = FLOOR_Y - 60;
    const glow = ctx.createRadialGradient(x, glowAt, 4, x, glowAt, 56);
    glow.addColorStop(0, 'rgba(235,130,165,0.22)');
    glow.addColorStop(1, 'rgba(235,130,165,0)');
    ctx.fillStyle = glow;
    ellipse(ctx, x, glowAt, 56, 56);
    ctx.fill();
  }
  const METAL = '#9a9fa6';
  // Base and cap.
  solid(ctx, METAL, { x: x - 20, y: FLOOR_Y - 18, w: 40, h: 22 }, () => {
    ctx.beginPath();
    ctx.moveTo(x - 20, FLOOR_Y + 4);
    ctx.lineTo(x + 20, FLOOR_Y + 4);
    ctx.lineTo(x + 12, FLOOR_Y - 18);
    ctx.lineTo(x - 12, FLOOR_Y - 18);
    ctx.closePath();
  });
  solid(ctx, METAL, { x: x - 8, y: FLOOR_Y - 104, w: 16, h: 8 }, () => {
    ctx.beginPath();
    ctx.moveTo(x - 6, FLOOR_Y - 104);
    ctx.lineTo(x + 6, FLOOR_Y - 104);
    ctx.lineTo(x + 8, FLOOR_Y - 96);
    ctx.lineTo(x - 8, FLOOR_Y - 96);
    ctx.closePath();
  });
  // The glass: wide at the bottom, narrow at the top.
  const glass = (): void => {
    ctx.beginPath();
    ctx.moveTo(x - 12, FLOOR_Y - 18);
    ctx.lineTo(x + 12, FLOOR_Y - 18);
    ctx.lineTo(x + 8, FLOOR_Y - 96);
    ctx.lineTo(x - 8, FLOOR_Y - 96);
    ctx.closePath();
  };
  solid(ctx, on ? '#f7d6e2' : '#e4dde0', { x: x - 12, y: FLOOR_Y - 96, w: 24, h: 78 }, glass, { dark: 0.12 });
  ctx.save();
  glass();
  ctx.clip();
  const BLOB = on ? '#d8668e' : '#a98894';
  if (on) {
    for (let i = 0; i < 4; i++) {
      const phase = time * (0.25 + i * 0.07) + i * 1.7;
      const by = FLOOR_Y - 26 - (0.5 - 0.5 * Math.cos(phase)) * 62;
      const r = 5 + 2.5 * Math.sin(phase * 1.3 + i);
      solidEllipse(ctx, BLOB, x + 3 * Math.sin(phase * 0.8 + i), by, r, r * (1.2 + 0.2 * Math.sin(phase * 2)));
    }
  }
  solidEllipse(ctx, BLOB, x, FLOOR_Y - 18, 14, on ? 6 : 9);
  ctx.restore();
  shine(ctx, x - 5, FLOOR_Y - 60, 1.6, 26, 0.05, 0.3);
}

/** The lava lamp's light while it is on (thirteenth pass): a soft pink pool, as wide as its reach. */
export function drawLampLight(ctx: CanvasRenderingContext2D, s: SimState, x: number): void {
  const r = lightRangeOf('lamp', s.critters[0].genome.world.lampLightRange) * PX_PER_UNIT;
  if (r <= 0) return;
  const y = FLOOR_Y - 60;
  const g = ctx.createRadialGradient(x, y, 10, x, y, r);
  g.addColorStop(0, 'rgba(235,130,170,0.16)');
  g.addColorStop(1, 'rgba(235,130,170,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}

/**
 * The jack-in-the-box: a painted wooden box with a crank. Shut, its lid is down; open, the lid is flung back and a
 * jester on a spring bobs out of it. (Look Pass: one painted colour with a panel, not stripes: stripes mean "in progress".)
 */
function drawJack(ctx: CanvasRenderingContext2D, x: number, open: boolean, time: number): void {
  floorShadow(ctx, x, FLOOR_Y + 10, 30, 6);
  const top = FLOOR_Y - 42;
  const PAINT = '#a9584a';
  solidRect(ctx, PAINT, x - 24, top, 48, 46, 3);
  // A raised panel with a diamond on the front.
  ctx.fillStyle = tone(PAINT, 0.12);
  ctx.beginPath();
  ctx.roundRect(x - 17, top + 8, 34, 32, 2);
  ctx.fill();
  ctx.fillStyle = '#e8d9b8';
  ctx.beginPath();
  ctx.moveTo(x, top + 13);
  ctx.lineTo(x + 9, top + 24);
  ctx.lineTo(x, top + 35);
  ctx.lineTo(x - 9, top + 24);
  ctx.closePath();
  ctx.fill();
  shadeOver(ctx, { x: x - 24, y: top, w: 48, h: 46 }, 3);
  // The crank on its side.
  ctx.strokeStyle = '#5d5550';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 24, top + 20);
  ctx.lineTo(x + 33, top + 20);
  ctx.lineTo(x + 33, top + 11);
  ctx.stroke();
  solidEllipse(ctx, '#7a5f48', x + 33, top + 9, 3.5, 3.5);
  ctx.lineCap = 'butt';
  const LID = tone(PAINT, -0.12);
  if (!open) {
    solidRect(ctx, LID, x - 26, top - 5, 52, 7, 2);
    return;
  }
  // The lid, flung back.
  ctx.save();
  ctx.translate(x - 24, top);
  ctx.rotate(-2.2);
  solidRect(ctx, LID, 0, -6, 52, 7, 2);
  ctx.restore();
  // The spring, a coil seen from the side, and the jester's head on it.
  const bob = 6 * Math.sin(time * 6);
  const headY = top - 46 + bob;
  ctx.strokeStyle = '#8d8a86';
  ctx.lineWidth = 2.2;
  const n = 6;
  for (let i = 0; i < n; i++) {
    const y = top - ((top - headY - 12) * (i + 0.5)) / n;
    ctx.beginPath();
    ctx.ellipse(x, y, 8, 2.6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // A collar.
  solidEllipse(ctx, '#e8d9b8', x, headY + 13, 12, 4);
  const FACE = '#f0dfc6';
  solidEllipse(ctx, FACE, x, headY, 15, 15);
  ctx.fillStyle = '#3a2e28';
  ellipse(ctx, x - 5.5, headY - 3, 1.8, 2.2);
  ctx.fill();
  ellipse(ctx, x + 5.5, headY - 3, 1.8, 2.2);
  ctx.fill();
  ctx.fillStyle = 'rgba(200,110,95,0.35)';
  ellipse(ctx, x - 9, headY + 3, 3, 2);
  ctx.fill();
  ellipse(ctx, x + 9, headY + 3, 3, 2);
  ctx.fill();
  ctx.strokeStyle = tone(FACE, -0.45);
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(x, headY + 3, 4, 0.3, Math.PI - 0.3);
  ctx.stroke();
  // Its cap, and the bell on its tip.
  const CAP = '#5d78a3';
  solid(ctx, CAP, { x: x - 14, y: headY - 34, w: 28, h: 26 }, () => {
    ctx.beginPath();
    ctx.moveTo(x - 14, headY - 8);
    ctx.quadraticCurveTo(x - 6, headY - 18, x + 3, headY - 33);
    ctx.quadraticCurveTo(x + 6, headY - 18, x + 14, headY - 8);
    ctx.quadraticCurveTo(x, headY - 12, x - 14, headY - 8);
    ctx.closePath();
  });
  solidEllipse(ctx, '#e8d9b8', x + 3, headY - 34, 3.2, 3.2);
}

/** A bowl of soup; or empty, its pale inside showing. */
function drawSoup(ctx: CanvasRenderingContext2D, x: number, full: boolean, time: number): void {
  const rim = FLOOR_Y - 26;
  floorShadow(ctx, x, FLOOR_Y + 11, 30, 6);
  const GLAZE = '#6f8fab';
  solid(ctx, GLAZE, { x: x - 28, y: rim, w: 56, h: 34 }, () => {
    ctx.beginPath();
    ctx.moveTo(x - 28, rim);
    ctx.quadraticCurveTo(x - 26, FLOOR_Y + 8, x, FLOOR_Y + 8);
    ctx.quadraticCurveTo(x + 26, FLOOR_Y + 8, x + 28, rim);
    ctx.closePath();
  });
  // The rim, then inside it: the soup's surface, or the bowl's pale inside, darker at the far wall.
  ctx.fillStyle = tone(GLAZE, 0.3);
  ellipse(ctx, x, rim, 28, 6.5);
  ctx.fill();
  if (full) {
    ctx.fillStyle = '#d29a52';
    ellipse(ctx, x, rim + 0.8, 25, 5);
    ctx.fill();
    ctx.fillStyle = tone('#d29a52', 0.3);
    ellipse(ctx, x - 6, rim, 8, 1.5);
    ctx.fill();
  } else {
    ctx.fillStyle = '#e6ecef';
    ellipse(ctx, x, rim + 0.8, 25, 5);
    ctx.fill();
    ctx.save();
    ellipse(ctx, x, rim + 0.8, 25, 5);
    ctx.clip();
    ctx.fillStyle = tone('#e6ecef', -0.18);
    ellipse(ctx, x, rim - 3.5, 25, 5);
    ctx.fill();
    ctx.restore();
  }
  // (H1: its steam, or its frost, goes by how warm it is: `drawTraitMark`.)
  void time;
}

/** The jambox: a speaker box on legs. Playing, its light is on, its cone pulses and sound goes out from its sides. */
function drawJambox(ctx: CanvasRenderingContext2D, x: number, playing: boolean, time: number): void {
  const top = FLOOR_Y - 70;
  floorShadow(ctx, x, FLOOR_Y + 10, 32, 6);
  const BODY = '#5e667c';
  solidRect(ctx, tone(BODY, -0.35), x - 22, FLOOR_Y - 6, 6, 12, 1);
  solidRect(ctx, tone(BODY, -0.35), x + 16, FLOOR_Y - 6, 6, 12, 1);
  solidRect(ctx, BODY, x - 28, top, 56, 66, 7, { light: 0.25, dark: 0.32 });
  // Its lit top edge, and the front baffle set into the cabinet.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - 21, top + 1.5);
  ctx.lineTo(x + 21, top + 1.5);
  ctx.stroke();
  ctx.fillStyle = tone(BODY, -0.22);
  ctx.beginPath();
  ctx.roundRect(x - 23, top + 5, 46, 56, 5);
  ctx.fill();
  ctx.strokeStyle = tone(BODY, 0.28);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x - 22, top + 60.5);
  ctx.lineTo(x + 22.5, top + 60.5);
  ctx.lineTo(x + 22.5, top + 6);
  ctx.stroke();
  const pulse = playing ? 1 + 0.07 * Math.sin(time * 14) : 1;
  // The cones: a pale rubber surround that catches the light, the dark cone, and a lit cap in the middle.
  for (const [cy, r, k] of [[top + 40, 15, pulse], [top + 15, 6.5, 1]] as const) {
    const rr = r * k;
    ctx.fillStyle = '#b3b8c4';
    ellipse(ctx, x, cy, rr + 2.4, rr + 2.4);
    ctx.fill();
    ctx.fillStyle = tone(BODY, -0.55);
    ellipse(ctx, x, cy, rr + 0.6, rr + 0.6);
    ctx.fill();
    solidEllipse(ctx, '#3a3f4d', x, cy, rr - 0.6, rr - 0.6, { light: 0.25, dark: 0.3 });
    solidEllipse(ctx, '#8a91a2', x, cy, rr * 0.36, rr * 0.36, { light: 0.4, dark: 0.3 });
  }
  // The light on top: lit and pale while it plays, a dark socket with a pale rim when it doesn't.
  ctx.fillStyle = tone(BODY, 0.3);
  ellipse(ctx, x + 17, top + 8, 3.8, 3.8);
  ctx.fill();
  if (playing) {
    drawGlow(ctx, x + 17, top + 8, 10, 0.55);
    ctx.fillStyle = '#fff3d6';
  } else ctx.fillStyle = tone(BODY, -0.5);
  ellipse(ctx, x + 17, top + 8, 2.6, 2.6);
  ctx.fill();
  if (playing) drawSoundRings(ctx, x, top + 36, 34, time);
}

/** The doll's squeak: thin rings going out from its head for a moment. */
function drawSqueak(ctx: CanvasRenderingContext2D, x: number, age: number): void {
  if (age < 0 || age > 1.2) return;
  ctx.save();
  ctx.globalAlpha = 1 - age / 1.2;
  drawSoundRings(ctx, x, FLOOR_Y - 44, 16, age * 0.8, [1], 2, 1);
  ctx.restore();
}

/**
 * The torch (H1): a wooden handle with an iron cup on top. On a wall spot the bracket's ring holds it; on the floor or a
 * shelf it stands in a small three-legged foot. Lit, a tall flame and a warm glow; out, a dark, charred cup.
 */
function drawTorch(ctx: CanvasRenderingContext2D, x: number, lit: boolean, onWall: boolean, time: number): void {
  // (On the wall it hangs in the ring, lower than it would stand, so its flame stays inside the room.)
  const base = onWall ? FLOOR_Y + TORCH_HANG : FLOOR_Y;
  const IRON = '#4d4846';
  if (!onWall) {
    floorShadow(ctx, x, FLOOR_Y + 10, 20, 5);
    ctx.strokeStyle = IRON;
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
  if (lit) drawGlow(ctx, x, top - 14, 74, 0.45);
  // The handle, narrower at the foot, with a band of cloth bound round its top.
  solid(ctx, '#94683f', { x: x - 6, y: top + 8, w: 12, h: base - top - 8 }, () => {
    ctx.beginPath();
    ctx.moveTo(x - 6, top + 8);
    ctx.lineTo(x + 6, top + 8);
    ctx.lineTo(x + 3.5, base);
    ctx.lineTo(x - 3.5, base);
    ctx.closePath();
  });
  solidRect(ctx, '#cdbb9a', x - 6.5, top + 10, 13, 5, 1, { dark: 0.22 });
  // The iron cup.
  solid(ctx, IRON, { x: x - 13, y: top - 4, w: 26, h: 14 }, () => {
    ctx.beginPath();
    ctx.moveTo(x - 13, top - 4);
    ctx.lineTo(x + 13, top - 4);
    ctx.lineTo(x + 7, top + 10);
    ctx.lineTo(x - 7, top + 10);
    ctx.closePath();
  }, { dark: 0.3 });
  ctx.fillStyle = tone(IRON, 0.18);
  ctx.fillRect(x - 13, top - 4, 26, 2);
  if (!lit) {
    // Out: charred pitch in the cup.
    ctx.fillStyle = '#26211f';
    ellipse(ctx, x, top - 4, 11.5, 3);
    ctx.fill();
    return;
  }
  ctx.fillStyle = '#3a2a1e';
  ellipse(ctx, x, top - 4, 11.5, 3);
  ctx.fill();
  drawFlame(ctx, x, top - 2, 24, 40, time, 1);
}

/** How high the top of each thing is above where it stands (pixels): its steam sits over it there. */
const TOP_OF: Record<string, number> = { soup: 30, cauldron: 70, urn: 56 };

/** Where each warm-or-cold thing's rim is (pixels above the floor, half its width, how far its front lip curves down): its frost hangs from it. */
const RIM_OF: Record<string, [number, number, number]> = { soup: [26, 27, 6.5], cauldron: [58, 34, 8], urn: [50.5, 10, 1.5] };

/** On a wall spot the torch hangs this many pixels lower than it would stand (its foot below the bracket's ring). */
export const TORCH_HANG = 24;

/** The lit torch's warm light on what is near it (as far as its light reaches: H1), like the candle's, stronger. */
export function drawTorchLight(ctx: CanvasRenderingContext2D, s: SimState, x: number, lift: number): void {
  const r = lightRangeOf('torch', s.critters[0].genome.heat.torchLightRange) * PX_PER_UNIT;
  if (r <= 0) return;
  const y = FLOOR_Y - 70 - lift;
  const g = ctx.createRadialGradient(x, y, 10, x, y, r);
  g.addColorStop(0, 'rgba(255,175,95,0.26)');
  g.addColorStop(1, 'rgba(255,175,95,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}

/**
 * The cauldron (H1): a round iron pot on two short legs, over a pair of logs. Lit (the torch close by), flames lick up
 * round it, the logs glow and what is in it bubbles; out, the logs are grey and still.
 */
function drawCauldron(ctx: CanvasRenderingContext2D, x: number, lit: boolean, time: number): void {
  floorShadow(ctx, x, FLOOR_Y + 10, 44, 7);
  // The logs: bark, with pale cut ends; grey and dull when out.
  const BARK = lit ? '#7a5234' : '#6a625c';
  ctx.save();
  ctx.translate(x, FLOOR_Y + 2);
  for (const r of [-0.25, 0.25]) {
    ctx.save();
    ctx.rotate(r);
    solidRect(ctx, BARK, -30, -5, 60, 10, 5);
    ctx.fillStyle = lit ? '#d9b17c' : '#9d958d';
    ellipse(ctx, r < 0 ? -28 : 28, 0, 2.6, 4.2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  if (lit) {
    drawGlow(ctx, x, FLOOR_Y - 10, 70, 0.4);
    for (let i = 0; i < 4; i++) drawFlame(ctx, x - 24 + i * 16, FLOOR_Y + 1, 15, 22 + 6 * Math.sin(time * 3 + i * 1.7), time, i * 1.9);
  }
  // Two short legs, then the pot.
  const IRON = '#4a4543';
  ctx.strokeStyle = tone(IRON, -0.2);
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 24, FLOOR_Y - 14);
  ctx.lineTo(x - 30, FLOOR_Y + 2);
  ctx.moveTo(x + 24, FLOOR_Y - 14);
  ctx.lineTo(x + 30, FLOOR_Y + 2);
  ctx.stroke();
  ctx.lineCap = 'butt';
  solidEllipse(ctx, IRON, x, FLOOR_Y - 34, 38, 28, { dark: 0.32, light: 0.12 });
  if (lit) {
    // The fire's light on its belly.
    const g = ctx.createRadialGradient(x, FLOOR_Y - 4, 4, x, FLOOR_Y - 4, 40);
    g.addColorStop(0, 'rgba(255,160,80,0.35)');
    g.addColorStop(1, 'rgba(255,160,80,0)');
    ctx.save();
    ellipse(ctx, x, FLOOR_Y - 34, 38, 28);
    ctx.clip();
    ctx.fillStyle = g;
    ctx.fillRect(x - 40, FLOOR_Y - 40, 80, 40);
    ctx.restore();
  }
  // The rim and what is in it: warm soup bubbling, or a cold, still surface.
  solidEllipse(ctx, tone(IRON, -0.1), x, FLOOR_Y - 58, 34, 8);
  ctx.fillStyle = tone(IRON, 0.25);
  ctx.beginPath();
  ctx.ellipse(x, FLOOR_Y - 58, 34, 8, 0, Math.PI * 1.05, Math.PI * 1.6);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = tone(IRON, 0.3);
  ctx.stroke();
  ctx.fillStyle = lit ? '#d39a52' : '#a69a86';
  ellipse(ctx, x, FLOOR_Y - 57, 28, 5);
  ctx.fill();
  if (!lit) return;
  ctx.fillStyle = 'rgba(255,238,205,0.85)';
  for (let i = 0; i < 3; i++) {
    const t = (time * 1.3 + i / 3) % 1;
    ellipse(ctx, x - 14 + i * 14, FLOOR_Y - 57, 3 * Math.sin(t * Math.PI) + 0.5, 1.8 * Math.sin(t * Math.PI) + 0.3);
    ctx.fill();
  }
}

/**
 * Its trait as a mark on it (H1, X1; TR1): steam rising over a hot bowl, the lit cauldron or warm water; frost and
 * icicles on the rim of a cold one. (A flame is mark enough for the torch and the candle.) Drawn where the thing is
 * drawn, so it goes up with it.
 */
export function drawTraitMark(ctx: CanvasRenderingContext2D, s: SimState, o: SimState['objects'][number], x: number, time: number): void {
  // (11/22: warm bread, a wisp of steam; and the cauldron as it cools.)
  if (o.kind === 'bread') return drawWarmLoaf(ctx, s, o, x, time);
  if (o.kind === 'cauldron') return drawCauldronWarmth(ctx, s, o, x, time);
  // (H2b: and the urn's water, warm or cold.)
  if (o.kind !== 'soup' && o.kind !== 'urn') return;
  const t = traitOf(s, o);
  if (t === HOT) drawWisps(ctx, x, FLOOR_Y - (TOP_OF[o.kind] ?? 40) - 2, time, o.kind === 'urn' ? 8 : 11);
  else if (t === COLD) {
    const [up, half, ry] = RIM_OF[o.kind] ?? [40, 20, 4];
    drawIcicles(ctx, x, FLOOR_Y - up, half, ry);
    if (o.kind === 'urn') {
      // The jar is small, so its shoulders frost over too.
      for (const side of [-1, 1]) drawFrostLine(ctx, x + side * 8.5, FLOOR_Y - 42, x + side * 18.5, FLOOR_Y - 38, x + side * 17.5, FLOOR_Y - 27);
    }
  }
}

/** Warm bread (11/22): a wisp of steam over the loaf while it is warm (by shape, never colour). */
function drawWarmLoaf(ctx: CanvasRenderingContext2D, s: SimState, o: SimState['objects'][number], x: number, time: number): void {
  // (FD: and frost along a cold loaf's top: it keeps longer.)
  const stale = staleLoaf(s.critters[0].genome, o);
  if (traitOf(s, o) === COLD) {
    const left = o.state === 'last bite' ? 1 : o.state === 'bitten' ? 2 : 3;
    const y = FLOOR_Y - (stale ? 21 : 30);
    for (let k = 0; k < left; k++) drawFrostLine(ctx, x - 24 + k * 16, y + (k === 0 ? 6 : 1), x - 16 + k * 16, y, x - 10 + k * 16, y + 3);
    return;
  }
  if (traitOf(s, o) !== HOT) return;
  // (Over its middle as it is eaten from the right: see drawLoaf.)
  const bites = o.state === 'last bite' ? 2 : o.state === 'bitten' ? 1 : 0;
  // (Soft wisps, as the Look Pass draws all steam: smaller and fewer than a hot bowl's.)
  drawWisps(ctx, x - bites * 8, FLOOR_Y - 40, time, 6, 20);
}

/**
 * The cauldron by its own warmth (11/22): hot, full steam (lit) or less steam (cooling, its fire out); cooling, embers
 * glow under it, dimmer and fewer as it cools; tepid (HC), nothing; chilled by the fan, ice on its rim. Shape and
 * lightness, never colour alone.
 */
function drawCauldronWarmth(ctx: CanvasRenderingContext2D, s: SimState, o: SimState['objects'][number], x: number, time: number): void {
  const t = traitOf(s, o);
  // (From 0, as warm as the room, to 1, its hottest. Below 0 it is chilled.)
  const w = potHeat(s.critters[0].genome, o);
  const y = FLOOR_Y - TOP_OF.cauldron;
  const lit = o.state === 'lit';
  if (!lit && w > 0.02) drawEmbers(ctx, x, w, time);
  // (Cold: ice on the rim, as on a cold bowl. Hot: the Look Pass's soft wisps, full while lit, fewer as it cools.
  // Just lit, it is tepid, or still chilled, while it heats: no ice over a fire, so nothing until it steams.)
  if (t === COLD) {
    if (lit) return;
    const [up, half, ry] = RIM_OF.cauldron;
    return drawIcicles(ctx, x, FLOOR_Y - up, half, ry);
  }
  if (t === HOT) return lit ? drawWisps(ctx, x, y - 4, time) : drawWisps(ctx, x, y - 2, time, 7, 24);
  // (Warm, no longer hot: a thin, short wisp.)
  if (w > 0.15) drawWisps(ctx, x, y - 2, time, 3, 16);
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
  const r = lightRangeOf('candle', s.critters[0].genome.world.candleLightRange) * PX_PER_UNIT;
  if (r <= 0) return;
  const y = FLOOR_Y - 70 - lift;
  const g = ctx.createRadialGradient(x, y, 10, x, y, r);
  g.addColorStop(0, 'rgba(255,196,110,0.24)');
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
  // (H2a: the loaf, the bread box, the fountain and the ice box. The loaf is food, but not the apple.)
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
  else if (o.kind === 'plant') drawPlant(ctx, x, o.state, s.tick < s.plant.wateredUntil, time, leavesOff(s));
  else if (o.kind === 'urn') drawUrn(ctx, x, s.urn.drinks / Math.max(1, s.critters[0].genome.world.urnDrinks), time, o.state === 'tea');
  // (TE.)
  else if (o.kind === 'leaf') drawPulledLeaf(ctx, x);
  else if (o.kind === 'flower') drawPickedFlower(ctx, x);
  // (H1.)
  else if (o.kind === 'torch') drawTorch(ctx, x, o.state === 'lit', wallSpotIndex(o.on) >= 0, time);
  else if (o.kind === 'cauldron') drawCauldron(ctx, x, o.state === 'lit', time);
  // (H2b: the plant's fruit, ripe or overripe.)
  else if (o.kind === 'fruit') drawFallenFruit(ctx, x, 0, o.state === 'overripe', time);
  // (H3: the fan bot, in the air.)
  else if (o.kind === 'fan') drawFanBot(ctx, x, o.state, o.dir === -1 ? -1 : 1, time);
  drawTraitMark(ctx, s, o, x, time);
  const squeakAt = Math.max(...s.critters.map((c) => c.pet.squeakAt));
  if (o.kind === 'doll' && squeakAt >= 0) drawSqueak(ctx, x, (s.tick - squeakAt) / TICK_HZ);
}
