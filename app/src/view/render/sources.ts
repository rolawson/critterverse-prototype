// Where food and water come from (H2a, 11/21): the loaf by its bites, the bread box, the fountain and the basket. Each
// state is told apart by shape, not colour: the loaf gets shorter bite by bite, the box's button sits up when it is
// ready and down while a loaf is out, the fountain always splashes, and the basket prints how many things are in it.
// (Look Pass, 11/22: no ink outlines, and a jolt for "clunk": each in the room's soft light, from finish.ts.)

import type { SimState } from '../../core/index.ts';
import { floorShadow, solid, solidEllipse, solidRect, tone } from './finish.ts';
import { FLOOR_Y, ellipse } from './stage.ts';

const CRUST = '#bb7a3e';
const CRUMB = '#efdcb8';
const WOOD_BOX = '#9c6c42';
const STONE = '#b7b0a4';
const WATER = '#8fb3cc';
const WICKER = '#c39a62';

/** When the bread box last clunked (pressed with a loaf out), in the page's seconds; the page sets it on the event. */
export const clunk = { at: -Infinity };

/** A loaf of bread on the floor at x: whole, bitten (one end gone), or its last bite (a heel). */
export function drawLoaf(ctx: CanvasRenderingContext2D, x: number, state: string): void {
  const bites = state === 'last bite' ? 2 : state === 'bitten' ? 1 : 0;
  // It is eaten from the right: the right end comes in a third at a time, leaving a bitten face of pale crumb.
  const left = x - 26;
  const end = x + 26;
  const right = end - bites * 16;
  const top = FLOOR_Y - 32;
  const base = FLOOR_Y + 6;
  floorShadow(ctx, (left + right) / 2, FLOOR_Y + 10, (right - left) / 2 + 6, 6);
  const crust = (): void => {
    ctx.beginPath();
    ctx.moveTo(left + 3, base);
    ctx.quadraticCurveTo(left - 2, base, left - 1, base - 12);
    ctx.bezierCurveTo(left, top + 2, left + 12, top, x, top);
    ctx.bezierCurveTo(end - 12, top, end, top + 2, end + 1, base - 12);
    ctx.quadraticCurveTo(end + 2, base, end - 3, base);
    ctx.closePath();
  };
  // The bitten edge: rounded bites down the face.
  const bitten = (dx: number): void => {
    ctx.lineTo(right + dx, top - 4);
    for (let k = 0; k < 3; k++) ctx.quadraticCurveTo(right - 8 + dx, top + 6 + k * 12, right + dx, top + 12 + k * 12);
    ctx.lineTo(right + dx, base + 2);
  };
  ctx.save();
  if (bites > 0) {
    ctx.beginPath();
    ctx.moveTo(left - 6, top - 4);
    bitten(0);
    ctx.lineTo(left - 6, base + 2);
    ctx.closePath();
    ctx.clip();
  }
  solid(ctx, CRUST, { x: left, y: top, w: end - left, h: base - top }, crust, { light: 0.34, dark: 0.36 });
  ctx.save();
  crust();
  ctx.clip();
  // The darker bottom crust where it sat in the tin, and a sheen along the top of the dome.
  ctx.fillStyle = tone(CRUST, -0.32);
  ctx.fillRect(left - 4, base - 6, end - left + 8, 8);
  ctx.strokeStyle = 'rgba(255,240,215,0.55)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(left + 3, top + 12);
  ctx.bezierCurveTo(left + 4, top + 4, left + 12, top + 2.5, x + 4, top + 2.5);
  ctx.stroke();
  if (bites > 0) {
    // The crumb, its crust rim, and a few holes in it.
    ctx.fillStyle = CRUMB;
    ctx.beginPath();
    ctx.moveTo(right - 9, top - 4);
    bitten(-9);
    ctx.lineTo(right + 2, base + 2);
    ctx.lineTo(right + 2, top - 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = tone(CRUST, -0.2);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(right - 9, top - 4);
    bitten(-9);
    ctx.stroke();
    ctx.fillStyle = tone(CRUMB, -0.3);
    for (const [dx, dy, r] of [[-3, 7, 1.5], [-5, 15, 1.2], [-2, 22, 1.6], [-4, 29, 1.1]] as const) {
      ellipse(ctx, right + dx, top + dy, r, r * 0.8);
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.restore();
  // The scores across the crust, as many as are left: a pale, opened edge over a dark cut.
  ctx.lineCap = 'round';
  for (let k = 0; k < 3 - bites; k++) {
    const sx = left + 8 + k * 16;
    ctx.strokeStyle = tone(CRUST, -0.5);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx + 1, top + 7.5);
    ctx.quadraticCurveTo(sx + 6, top + 7.5, sx + 11, top + 14);
    ctx.stroke();
    ctx.strokeStyle = '#f3d9a8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx, top + 4.5);
    ctx.quadraticCurveTo(sx + 6, top + 4.5, sx + 11, top + 11);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
}

/**
 * The bread box: a wooden box with a curved lid, a slot at the front and a round button on top. Ready (no loaf out),
 * the button stands up tall and pale; while a loaf is out it is pushed down flat and dark. Just after a clunk (pressed
 * with a loaf already out), the box jolts and the button bounces.
 */
export function drawBreadBox(ctx: CanvasRenderingContext2D, x: number, state: string, time: number): void {
  const age = time - clunk.at;
  const jolt = age >= 0 && age < 0.45 ? Math.sin(age * 40) * 2.5 * (1 - age / 0.45) : 0;
  const top = FLOOR_Y - 48;
  floorShadow(ctx, x, FLOOR_Y + 10, 38, 6);
  ctx.save();
  ctx.translate(jolt, 0);
  // The button first, so the lid's edge covers its foot: tall and pale when ready, flat and dark while a loaf is out.
  const ready = state === 'ready';
  if (ready) {
    solidRect(ctx, '#d9d0c0', x - 4, top - 11, 8, 14, 1.5, { dark: 0.35 });
    ctx.fillStyle = tone('#f2ece2', -0.4);
    ellipse(ctx, x, top - 10, 10.5, 5);
    ctx.fill();
    solidEllipse(ctx, '#f4efe6', x, top - 12, 10, 4.8, { dark: 0.15, light: 0.3 });
  } else {
    solidEllipse(ctx, '#6e6458', x, top - 1.5, 9.5, 3.6, { dark: 0.3 });
  }
  // The box.
  solidRect(ctx, WOOD_BOX, x - 30, top, 60, 54, 6, { light: 0.24, dark: 0.36 });
  // A plinth along its foot.
  ctx.fillStyle = tone(WOOD_BOX, -0.42);
  ctx.beginPath();
  ctx.roundRect(x - 30, FLOOR_Y + 1, 60, 5, [0, 0, 6, 6]);
  ctx.fill();
  // The front panel, set in: lit along its lower edge, shadowed under the lid.
  ctx.strokeStyle = tone(WOOD_BOX, 0.38);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x - 24, top + 22, 48, 26, 3);
  ctx.stroke();
  ctx.strokeStyle = tone(WOOD_BOX, -0.38);
  ctx.beginPath();
  ctx.moveTo(x - 23, top + 47);
  ctx.lineTo(x - 23, top + 23.5);
  ctx.lineTo(x + 23, top + 23.5);
  ctx.stroke();
  // The lid: a curved front, lighter where the light falls on it, with a dark gap under its edge.
  const lid = (): void => {
    ctx.beginPath();
    ctx.moveTo(x - 30, top + 18);
    ctx.quadraticCurveTo(x, top + 8, x + 30, top + 18);
    ctx.lineTo(x + 30, top + 6);
    ctx.quadraticCurveTo(x + 30, top, x + 24, top);
    ctx.lineTo(x - 24, top);
    ctx.quadraticCurveTo(x - 30, top, x - 30, top + 6);
    ctx.closePath();
  };
  solid(ctx, tone(WOOD_BOX, 0.2), { x: x - 30, y: top, w: 60, h: 18 }, lid, { light: 0.3, dark: 0.3 });
  ctx.strokeStyle = tone(WOOD_BOX, -0.55);
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(x - 29, top + 18.5);
  ctx.quadraticCurveTo(x, top + 8.5, x + 29, top + 18.5);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,240,215,0.6)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x - 24, top + 1.5);
  ctx.lineTo(x + 18, top + 1.5);
  ctx.stroke();
  // A brass knob to lift the lid by.
  solidEllipse(ctx, '#c9a25a', x, top + 14, 4.2, 3, { light: 0.4, dark: 0.35 });
  // The slot the loaf comes out of: dark inside, with a lit lower lip.
  ctx.fillStyle = '#2e1f13';
  ctx.beginPath();
  ctx.roundRect(x - 17, top + 29, 34, 9, 4);
  ctx.fill();
  ctx.strokeStyle = tone(WOOD_BOX, 0.5);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x - 14, top + 39.5);
  ctx.lineTo(x + 14, top + 39.5);
  ctx.stroke();
  ctx.restore();
}

/**
 * The fountain: a stone basin on a short column, with water always arcing out of a spout and rippling in the bowl. It
 * can't be switched off, so it always moves.
 */
export function drawFountain(ctx: CanvasRenderingContext2D, x: number, time: number): void {
  const rim = FLOOR_Y - 34;
  floorShadow(ctx, x, FLOOR_Y + 10, 34, 6);
  // Foot and column.
  solidRect(ctx, STONE, x - 22, FLOOR_Y - 2, 44, 8, 3);
  solidRect(ctx, STONE, x - 8, rim + 8, 16, FLOOR_Y - rim - 8, 2);
  // The bowl.
  solid(ctx, STONE, { x: x - 33, y: rim - 4, w: 66, h: 20 }, () => {
    ctx.beginPath();
    ctx.moveTo(x - 33, rim - 1);
    ctx.quadraticCurveTo(x - 28, rim + 16, x, rim + 16);
    ctx.quadraticCurveTo(x + 28, rim + 16, x + 33, rim - 1);
    ctx.closePath();
  });
  // Its lip, and the water in it.
  ctx.fillStyle = tone(STONE, 0.22);
  ellipse(ctx, x, rim, 33, 6);
  ctx.fill();
  ctx.fillStyle = WATER;
  ellipse(ctx, x, rim + 0.5, 29, 4.5);
  ctx.fill();
  // The spout, and its water arcing up and falling back.
  solidRect(ctx, tone(STONE, -0.12), x - 3, rim - 24, 6, 24, 2);
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.strokeStyle = 'rgba(70,110,150,0.35)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(x, rim - 26);
    ctx.quadraticCurveTo(x + side * 14, rim - 44, x + side * 25, rim - 1);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(235,245,252,0.95)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    // Drops along the arc.
    for (let k = 0; k < 3; k++) {
      const t = (time * 1.4 + k / 3) % 1;
      const px = x + side * (25 * t);
      const py = (1 - t) * (1 - t) * (rim - 26) + 2 * (1 - t) * t * (rim - 44) + t * t * (rim - 1);
      ctx.fillStyle = 'rgba(70,110,150,0.5)';
      ellipse(ctx, px + side * 2, py + 1, 1.6, 2.2);
      ctx.fill();
    }
  }
  // Rings spreading in the bowl.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.4;
  for (let k = 0; k < 2; k++) {
    const t = (time * 0.8 + k / 2) % 1;
    ctx.globalAlpha = 1 - t;
    ellipse(ctx, x, rim + 0.5, 6 + 19 * t, 1.2 + 2.6 * t);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.lineCap = 'butt';
}

/** The basket: wicker, with a handle, and how many things are in it on a paper tag (an empty one says 0). */
export function drawBasket(ctx: CanvasRenderingContext2D, x: number, count: number): void {
  const top = FLOOR_Y - 30;
  floorShadow(ctx, x, FLOOR_Y + 10, 30, 5);
  // The handle: a band of cane, its far side darker.
  ctx.lineCap = 'round';
  ctx.strokeStyle = tone(WICKER, -0.3);
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x - 21, top + 2);
  ctx.quadraticCurveTo(x, top - 34, x + 21, top + 2);
  ctx.stroke();
  ctx.strokeStyle = WICKER;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 21, top + 1);
  ctx.quadraticCurveTo(x - 1, top - 35, x + 20, top + 1);
  ctx.stroke();
  // The body, wider at the top.
  const body = (): void => {
    ctx.beginPath();
    ctx.moveTo(x - 28, top);
    ctx.lineTo(x + 28, top);
    ctx.lineTo(x + 22, FLOOR_Y + 6);
    ctx.lineTo(x - 22, FLOOR_Y + 6);
    ctx.closePath();
  };
  solid(ctx, WICKER, { x: x - 28, y: top, w: 56, h: 36 }, body);
  // The weave: short offset strokes, row by row, so it reads as woven cane rather than lines.
  ctx.save();
  body();
  ctx.clip();
  ctx.strokeStyle = tone(WICKER, -0.25);
  ctx.lineWidth = 1.3;
  for (let row = 0; row < 4; row++) {
    const y = top + 5 + row * 9;
    for (let k = -3; k <= 3; k++) {
      const sx = x + k * 9 + (row % 2 ? 4.5 : 0);
      ctx.beginPath();
      ctx.moveTo(sx - 3, y - 2);
      ctx.quadraticCurveTo(sx, y + 1.5, sx + 3, y - 2);
      ctx.stroke();
    }
  }
  ctx.restore();
  // The rim: a rolled edge.
  solidRect(ctx, tone(WICKER, 0.1), x - 29, top - 3, 58, 6, 3);
  // The tag with the count: a printed number, so it reads without colour.
  ctx.strokeStyle = 'rgba(80,60,40,0.7)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x - 4, top + 3);
  ctx.lineTo(x, top + 7);
  ctx.stroke();
  solidRect(ctx, '#f6f0e2', x - 9, top + 7, 18, 17, 3, { dark: 0.12,  });
  ctx.fillStyle = '#3a3026';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(count), x, top + 16);
  ctx.textAlign = 'start';
  ctx.textBaseline = 'alphabetic';
  ctx.lineCap = 'butt';
}

/** One of H2a's things, drawn; false if it isn't one (so the caller draws it its own way). */
export function drawSourceThing(ctx: CanvasRenderingContext2D, s: SimState, o: SimState['objects'][number], x: number, time: number): boolean {
  if (o.kind === 'bread') drawLoaf(ctx, x, o.state);
  else if (o.kind === 'breadbox') drawBreadBox(ctx, x, o.state, time);
  else if (o.kind === 'fountain') drawFountain(ctx, x, time);
  else if (o.kind === 'basket') drawBasket(ctx, x, s.basket?.length ?? 0);
  else return false;
  return true;
}

/** Is this point squarely on one of H2a's things (`y` already lifted to where it is drawn)? Undefined if it isn't one. */
export function onSourceThing(kind: string, dx: number, y: number): boolean | undefined {
  if (kind === 'bread') return dx < 30 && y > FLOOR_Y - 42;
  if (kind === 'breadbox') return dx < 32 && y > FLOOR_Y - 62;
  if (kind === 'fountain') return dx < 34 && y > FLOOR_Y - 80;
  if (kind === 'basket') return dx < 30 && y > FLOOR_Y - 62;
  return undefined;
}
