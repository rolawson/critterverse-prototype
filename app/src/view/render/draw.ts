// One frame: the room, the things and the critters in their order, then the buttons, the meter in the corner and what the
// player said. `draw` is the one door; the rest of render/ is what it calls.

import type { SimState } from '../../core/index.ts';
import { CLASSES, DRIVES, ROOMS, THING_NAMES, TICK_HZ, living } from '../../core/index.ts';
import { drawCard, drawPet, drawSelectedRing, drawSparkles, layoutCards, poseFor, selectedOf } from './critter.ts';
import { drawBed, drawPlatform, drawTrampoline } from './furniture.ts';
import { drawGlimmer, glimmerHeight } from './garden.ts';
import { BADGE_R, ITEM_R, badgeSpot, controlAt, drawBadge, iceboxItemSpots, patBadgeSpot } from './overlays.ts';
import { drawAttentionRing, drawRoom } from './room.ts';
import type { Previous } from './stage.ts';
import { FLOOR_Y, PLATFORM_TOP, STAGE_H, STAGE_W, TRAMPOLINE_TOP, ellipse, lerp, roomToPx, view, worldWidthPx } from './stage.ts';
import { drawStructure } from './structure.ts';
import { drawCandleLight, drawLampLight, drawPlate, drawThing, drawTorchLight, heldLift } from './things.ts';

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

  // The room's structure (R1): wall spots, shelves, the stoop and the ladder, behind everything in the room.
  drawStructure(ctx, s);

  const dragged = opt.dragging?.id ?? -1;
  const poses = s.critters.map((c, i) => poseFor(s, petPxs[i], opt.time, opt.listening, c));
  // A lit candle's warm light, under everything.
  s.objects.forEach((o, i) => {
    if (o.present && o.kind === 'candle' && o.state === 'lit') drawCandleLight(ctx, s, objPx[i], heldLift(s, o));
    if (o.present && o.kind === 'lamp' && o.state === 'on') drawLampLight(ctx, s, objPx[i]);
    if (o.present && o.kind === 'torch' && o.state === 'lit') drawTorchLight(ctx, s, objPx[i], heldLift(s, o));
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

  const two = living(s).length > 1;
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
    // (H2a: the loaf has no plate; it comes from the bread box.)
    if (CLASSES[o.cls] === 'food' && o.kind !== 'bread') {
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
    // (H3: the ice box's buttons for what is in it, a row above it, each with a small picture of the thing and its name.)
    if (o.kind === 'icebox') {
      for (const spot of iceboxItemSpots(s, o, objPx[i])) {
        const kept = s.objects.find((t) => t.id === spot.id);
        if (!kept) continue;
        const over = !!opt.hover && Math.hypot(opt.hover.x - spot.x, opt.hover.y - spot.y) < ITEM_R + 6;
        drawItemButton(ctx, s, kept, spot.x, spot.y, over, opt.time);
      }
    }
  });
  // With two in the room, a small card over each critter: its name and its strongest feeling, as a printed mark and a
  // word (C1b, UI6 layout c). The selected one's is dark, and it has the ring at its feet as well (C1a, UI2). Then the Pat
  // and Scold buttons over the critter you tapped (UI3).
  if (two) {
    for (const card of layoutCards(ctx, s, poses, opt.names ?? {})) drawCard(ctx, card, opt.time);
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
      ctx.fillStyle = '#2f2a25';
      ctx.fillText(label, x - 28 - lw, y + 11);
    }
    // Life: an outlined track (empty looks empty) and a fill exactly as long as its health. Blue while all is well and
    // orange once it is below full, never red against green (Rob is red-green colour blind); the label says why.
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = '#3a2a22';
    ctx.fillText(sel.pet.dead ? '♡' : '♥', x - 26, y + 12);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, 12, 6);
    ctx.fill();
    const life = sel.pet.dead ? 0 : Math.max(0, Math.min(1, sel.chem.health));
    if (life > 0) {
      ctx.fillStyle = sel.chem.health < 0.999 || sel.pet.ill ? '#e0791a' : '#2f6fb5';
      ctx.beginPath();
      ctx.roundRect(x, y, w * life, 12, Math.min(6, (w * life) / 2));
      ctx.fill();
    }
    ctx.strokeStyle = '#3a2a22';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(x, y, w, 12, 6);
    ctx.stroke();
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

/**
 * (H3) One of the ice box's buttons: a round button with a small picture of the kept thing (its frost too, if it is cold),
 * and its name under it, printed, so it reads without colour. Tapped, it takes that thing out.
 */
function drawItemButton(ctx: CanvasRenderingContext2D, s: SimState, o: SimState['objects'][number], x: number, y: number, hot: boolean, time: number): void {
  ctx.save();
  ctx.fillStyle = hot ? '#fff3dc' : 'rgba(255,250,242,0.95)';
  ctx.strokeStyle = hot ? '#e2703a' : '#d9c7ab';
  ctx.lineWidth = hot ? 3 : 2;
  ellipse(ctx, x, y, ITEM_R, ITEM_R);
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ellipse(ctx, x, y, ITEM_R - 2, ITEM_R - 2);
  ctx.clip();
  const k = 0.36;
  ctx.translate(x, y);
  ctx.scale(k, k);
  ctx.translate(-x, -(FLOOR_Y - 28));
  drawThing(ctx, s, { ...o, present: true, on: -1 }, x, time);
  ctx.restore();
  const name = (THING_NAMES[o.kind] ?? o.kind).replace(/^(Bowl of |Glass urn of |Loaf of )/, '');
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,250,242,0.9)';
  ctx.strokeText(name, x, y + ITEM_R + 3);
  ctx.fillStyle = '#3a3026';
  ctx.fillText(name, x, y + ITEM_R + 3);
  ctx.restore();
}
