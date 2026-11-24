// The room itself: the walls, floor and windows, the ring round what the selected critter is looking at, and the strip
// under the room that shows the whole of it at a glance.

import type { SimState } from '../../core/index.ts';
import { living, visibility } from '../../core/index.ts';
import { selectedOf } from './critter.ts';
import { FLOOR_Y, STAGE_H, ellipse, roomToPx, worldWidthPx } from './stage.ts';

export function drawRoom(ctx: CanvasRenderingContext2D, width: number, windows: readonly (readonly [number, number])[]): void {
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

export function drawAttentionRing(ctx: CanvasRenderingContext2D, x: number, time: number, pointed: number): void {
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

/** Colours for things on the strip under the room. */
const MINIMAP_COLOURS: Record<string, string> = {
  food: '#c4503f',
  ball: '#4f7fb8',
  bed: '#8475b4',
  candle: '#e2d6bd',
  jack: '#a9584a',
  doll: '#6f9a90',
  lamp: '#d8668e',
  trampoline: '#323a47',
  platform: '#c39f78',
  soup: '#d29a52',
  jambox: '#535a70',
  plant: '#62905a',
  urn: '#7fa9c8',
  // (Look Pass: H1's and H2's things, in the colours they are drawn in.)
  torch: '#94683f',
  cauldron: '#4a4543',
  bread: '#c48a4e',
  breadbox: '#9a7049',
  fountain: '#b7b0a4',
  icebox: '#a9b9c2',
  // (H3.)
  fan: '#8c97a3',
  fruit: '#5b5fa6',
  // (TE.)
  leaf: '#62905a',
  flower: '#e7b25a',
};

/**
 * The strip under the room: the whole room at a glance, with the window onto it outlined. Each thing is a short bar
 * in its colour, the pet an orange dot. (`w` and `h` are the strip's size in CSS pixels.)
 */
export function drawMinimap(ctx: CanvasRenderingContext2D, s: SimState, camX: number, viewW: number, w: number, h: number): void {
  const total = worldWidthPx(s);
  const scale = w / total;
  ctx.clearRect(0, 0, w, h);
  // It lies on the front of the floor (Rob, 11/22): a pale strip, outlined, so it reads as a map and not as floor.
  ctx.fillStyle = 'rgba(255, 250, 242, 0.78)';
  ctx.strokeStyle = 'rgba(160, 128, 88, 0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(0.5, 0.5, w - 1, h - 1, 6);
  ctx.fill();
  ctx.stroke();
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
    if (living(s).length > 1 && me.id === s.selected) {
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
