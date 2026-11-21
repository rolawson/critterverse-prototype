// Where food and water come from (H2a, 11/21): the loaf by its bites, the bread box, the fountain and the basket. Each
// state is told apart by shape, not colour: the loaf gets shorter bite by bite, the box's button sits up when it is
// ready and down while a loaf is out, the fountain always splashes, and the basket prints how many things are in it.

import type { SimState } from '../../core/index.ts';
import { FLOOR_Y, ellipse } from './stage.ts';

/** When the bread box last clunked (pressed with a loaf out), in the page's seconds; the page sets it on the event. */
export const clunk = { at: -Infinity };

/** A loaf of bread on the floor at x: whole, bitten (one end gone), or its last bite (a heel). */
export function drawLoaf(ctx: CanvasRenderingContext2D, x: number, state: string): void {
  const bites = state === 'last bite' ? 2 : state === 'bitten' ? 1 : 0;
  // It is eaten from the right: the right end comes in a third at a time.
  const left = x - 26;
  const right = x + 26 - bites * 16;
  const top = FLOOR_Y - 34;
  ctx.fillStyle = 'rgba(0,0,0,0.1)';
  ellipse(ctx, (left + right) / 2, FLOOR_Y + 10, (right - left) / 2 + 4, 5);
  ctx.fill();
  ctx.fillStyle = '#d99a4e';
  ctx.strokeStyle = '#8a5a26';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left, FLOOR_Y + 6);
  ctx.lineTo(left, top + 14);
  ctx.quadraticCurveTo(left, top, left + 14, top);
  ctx.lineTo(Math.max(left + 14, right - 14), top);
  if (bites === 0) {
    ctx.quadraticCurveTo(right, top, right, top + 14);
    ctx.lineTo(right, FLOOR_Y + 6);
  } else {
    // A bitten end: a scalloped edge showing the pale crumb.
    ctx.lineTo(right, top + 4);
    for (let k = 0; k < 3; k++) ctx.quadraticCurveTo(right - 7, top + 10 + k * 12, right, top + 16 + k * 12);
    ctx.lineTo(right, FLOOR_Y + 6);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (bites > 0) {
    ctx.fillStyle = '#f6e3c0';
    ctx.beginPath();
    ctx.moveTo(right - 1, top + 6);
    for (let k = 0; k < 3; k++) ctx.quadraticCurveTo(right - 7, top + 10 + k * 12, right - 1, top + 16 + k * 12);
    ctx.lineTo(right - 1, FLOOR_Y + 4);
    ctx.lineTo(right - 6, FLOOR_Y + 4);
    ctx.lineTo(right - 6, top + 6);
    ctx.closePath();
    ctx.fill();
  }
  // Three slashes on the crust, as many as are left.
  ctx.strokeStyle = '#a8692c';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  for (let k = 0; k < 3 - bites; k++) {
    const sx = left + 10 + k * 16;
    ctx.beginPath();
    ctx.moveTo(sx, top + 4);
    ctx.lineTo(sx + 8, top + 12);
    ctx.stroke();
  }
}

/**
 * The bread box: a wooden box with a slot at the front and a big round button on top. Ready (no loaf out), the button
 * stands up; while a loaf is out it is pushed down. Just after a clunk, "clunk" floats up from it.
 */
export function drawBreadBox(ctx: CanvasRenderingContext2D, x: number, state: string, time: number): void {
  const top = FLOOR_Y - 48;
  ctx.fillStyle = 'rgba(0,0,0,0.1)';
  ellipse(ctx, x, FLOOR_Y + 10, 34, 6);
  ctx.fill();
  ctx.fillStyle = '#9c6b3f';
  ctx.strokeStyle = '#5e3d20';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x - 30, top, 60, 54, 8);
  ctx.fill();
  ctx.stroke();
  // The lid's curve.
  ctx.fillStyle = '#b5804e';
  ctx.beginPath();
  ctx.moveTo(x - 30, top + 16);
  ctx.quadraticCurveTo(x, top - 10, x + 30, top + 16);
  ctx.lineTo(x + 30, top + 8);
  ctx.quadraticCurveTo(x + 30, top, x + 22, top);
  ctx.lineTo(x - 22, top);
  ctx.quadraticCurveTo(x - 30, top, x - 30, top + 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // The slot the loaf comes out of.
  ctx.fillStyle = '#3d2814';
  ctx.beginPath();
  ctx.roundRect(x - 18, top + 28, 36, 9, 4);
  ctx.fill();
  // The button: up when ready, down while a loaf is out.
  const ready = state === 'ready';
  const lift = ready ? 10 : 3;
  ctx.fillStyle = '#e8e0d2';
  ctx.strokeStyle = '#5e3d20';
  ctx.fillRect(x - 5, top - lift, 10, lift);
  ctx.strokeRect(x - 5, top - lift, 10, lift);
  ctx.fillStyle = ready ? '#2f6fb5' : '#b9b2a6';
  ellipse(ctx, x, top - lift, 11, 5);
  ctx.fill();
  ctx.stroke();
  const age = time - clunk.at;
  if (age >= 0 && age < 1.2) {
    ctx.save();
    ctx.globalAlpha = 1 - age / 1.2;
    ctx.fillStyle = '#3a2a22';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('clunk', x, top - 22 - age * 16);
    ctx.restore();
  }
}

/**
 * The fountain: a stone basin on a short column, with water always arcing out of a spout and rippling in the bowl. It
 * can't be switched off, so it always moves.
 */
export function drawFountain(ctx: CanvasRenderingContext2D, x: number, time: number): void {
  const rim = FLOOR_Y - 34;
  ctx.fillStyle = 'rgba(0,0,0,0.1)';
  ellipse(ctx, x, FLOOR_Y + 10, 34, 6);
  ctx.fill();
  // Column and foot.
  ctx.fillStyle = '#b8b3aa';
  ctx.strokeStyle = '#6f6a62';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x - 22, FLOOR_Y - 2, 44, 8, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(x - 8, rim + 8, 16, FLOOR_Y - rim - 10);
  ctx.strokeRect(x - 8, rim + 8, 16, FLOOR_Y - rim - 10);
  // The bowl.
  ctx.beginPath();
  ctx.moveTo(x - 32, rim);
  ctx.quadraticCurveTo(x - 28, rim + 16, x, rim + 16);
  ctx.quadraticCurveTo(x + 28, rim + 16, x + 32, rim);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#7fb3dc';
  ellipse(ctx, x, rim, 31, 5);
  ctx.fill();
  ctx.stroke();
  // The spout, and its water arcing up and falling back.
  ctx.fillStyle = '#8d877e';
  ctx.fillRect(x - 3, rim - 26, 6, 26);
  ctx.strokeStyle = '#4f8fd9';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const t = (time * 1.4 + k / 3) % 1;
      const px = x + side * (4 + 22 * t);
      const py = rim - 26 - 22 * Math.sin(Math.PI * t) + 26 * t;
      ellipse(ctx, px, py, 2, 3);
      ctx.fillStyle = '#4f8fd9';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(x, rim - 26);
    ctx.quadraticCurveTo(x + side * 14, rim - 46, x + side * 26, rim - 2);
    ctx.stroke();
  }
  // Rings spreading in the bowl.
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1.5;
  for (let k = 0; k < 2; k++) {
    const t = (time * 0.8 + k / 2) % 1;
    ellipse(ctx, x, rim, 6 + 20 * t, 1.5 + 2.5 * t);
    ctx.globalAlpha = 1 - t;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** The basket: wicker, with a handle, and how many things are in it printed on a tag (an empty one says 0). */
export function drawBasket(ctx: CanvasRenderingContext2D, x: number, count: number): void {
  const top = FLOOR_Y - 30;
  ctx.fillStyle = 'rgba(0,0,0,0.1)';
  ellipse(ctx, x, FLOOR_Y + 10, 30, 5);
  ctx.fill();
  // The handle.
  ctx.strokeStyle = '#8a5f2e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - 20, top + 2);
  ctx.quadraticCurveTo(x, top - 34, x + 20, top + 2);
  ctx.stroke();
  // The body, wider at the top.
  ctx.fillStyle = '#c99a5b';
  ctx.strokeStyle = '#8a5f2e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 28, top);
  ctx.lineTo(x + 28, top);
  ctx.lineTo(x + 22, FLOOR_Y + 6);
  ctx.lineTo(x - 22, FLOOR_Y + 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // The weave.
  ctx.strokeStyle = 'rgba(110,70,30,0.55)';
  ctx.lineWidth = 1.5;
  for (let k = 1; k < 4; k++) {
    const y = top + k * 9;
    ctx.beginPath();
    ctx.moveTo(x - 28 + k * 1.5, y);
    ctx.lineTo(x + 28 - k * 1.5, y);
    ctx.stroke();
  }
  for (let k = -2; k <= 2; k++) {
    ctx.beginPath();
    ctx.moveTo(x + k * 11, top);
    ctx.lineTo(x + k * 9, FLOOR_Y + 6);
    ctx.stroke();
  }
  // The tag with the count: a printed number, so it reads without colour.
  ctx.fillStyle = '#fffaf0';
  ctx.strokeStyle = '#5e3d20';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x - 9, top + 6, 18, 18, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2f2a25';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(count), x, top + 15.5);
  ctx.textAlign = 'start';
  ctx.textBaseline = 'alphabetic';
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
