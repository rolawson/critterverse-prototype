// The round buttons drawn over the room: a thing's button after you tap it (light it, shut it, squeeze it, play, fill, switch),
// and the Pat and Scold buttons beside a critter. Where each sits, and whether a point is on one.

import { pullable } from '../../core/index.ts';
import { PLANT_STEM, plantStage } from './garden.ts';
import type { Critter, SimState } from '../../core/index.ts';
import { FLOOR_Y, PLATFORM_TOP, ellipse, roomToPx, standPx, view } from './stage.ts';
import { wallSpotIndex } from '../../core/index.ts';
import { TORCH_HANG, heldLift } from './things.ts';
import { iconSvg } from '../icons.ts';
import type { IconName } from '../icons.ts';

export const BADGE_R = 17;

/**
 * What the page lets you do with the things' buttons (H1): the candle's light button and the soup's refill only while
 * debug is on (the lit torch lights the candle, and the cauldron fills the bowl). The page sets this.
 */
export const badgeRules = { debug: false };

type BadgeIcon = 'light' | 'blow' | 'shut' | 'squeak' | 'refill' | 'water' | 'play' | 'stop' | 'pat' | 'scold' | 'power' | 'bread' | 'fly';

/**
 * (H2a) The debug switch, as the page has it: the urn's refill button shows only with it on, since the fountain fills the
 * jar now.
 */
export const badgeOptions = { debug: false };

export function drawBadge(ctx: CanvasRenderingContext2D, x: number, y: number, icon: BadgeIcon, hot: boolean): void {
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
  } else if (icon === 'fly') {
    // Two arrows, out each way: "fly along the room".
    ctx.strokeStyle = '#4f6475';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 10, y);
    ctx.lineTo(x + 10, y);
    ctx.moveTo(x - 10, y);
    ctx.lineTo(x - 5, y - 5);
    ctx.moveTo(x - 10, y);
    ctx.lineTo(x - 5, y + 5);
    ctx.moveTo(x + 10, y);
    ctx.lineTo(x + 5, y - 5);
    ctx.moveTo(x + 10, y);
    ctx.lineTo(x + 5, y + 5);
    ctx.stroke();
    ctx.lineCap = 'butt';
  } else if (icon === 'bread') {
    // A finger pressing a button down: "press the bread box".
    ctx.fillStyle = '#9c6b3f';
    ctx.fillRect(x - 9, y + 3, 18, 6);
    ctx.fillStyle = '#2f6fb5';
    ellipse(ctx, x, y + 2, 7, 3);
    ctx.fill();
    ctx.strokeStyle = '#3a2a22';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y - 11);
    ctx.lineTo(x, y - 3);
    ctx.moveTo(x - 4, y - 7);
    ctx.lineTo(x, y - 3);
    ctx.lineTo(x + 4, y - 7);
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
  if (o.kind === 'candle' && (o.state === 'lit' || badgeRules.debug)) return { x, y: FLOOR_Y - 112 - lift, icon: o.state === 'lit' ? 'blow' : 'light' };
  // (H1: the torch's button beside it, at its cup, on the wall too.)
  if (o.kind === 'torch') return { x: x + 34, y: FLOOR_Y - 52 - lift + (wallSpotIndex(o.on) >= 0 ? TORCH_HANG : 0), icon: o.state === 'lit' ? 'blow' : 'light' };
  if (o.kind === 'jack' && o.state === 'open') return { x: x - 40, y: FLOOR_Y - 104 - lift, icon: 'shut' };
  if (o.kind === 'doll') return { x: x + 26, y: FLOOR_Y - 66 - lift, icon: 'squeak' };
  if (o.kind === 'soup' && o.state === 'empty' && badgeRules.debug) return { x, y: FLOOR_Y - 60 - lift, icon: 'refill' };
  if (o.kind === 'jambox') return { x, y: FLOOR_Y - 100 - lift, icon: o.state === 'playing' ? 'stop' : 'play' };
  if (o.kind === 'urn' && badgeOptions.debug && s.urn.drinks < s.critters[0].genome.world.urnDrinks) return { x, y: FLOOR_Y - 86 - lift, icon: 'water' };
  if (o.kind === 'lamp') return { x, y: FLOOR_Y - 130 - lift, icon: 'power' };
  // (H2a: press the bread box, whether or not a loaf is out; with one out it clunks.)
  if (o.kind === 'breadbox') return { x: x + 44, y: FLOOR_Y - 70 - lift, icon: 'bread' };
  // (H3: the ice box's switch, beside it; the buttons for what is in it go above it: `iceboxItemSpots`.)
  if (o.kind === 'icebox') return { x: x + 46, y: FLOOR_Y - 26 - lift, icon: 'power' };
  // (H3: the fan bot's button, below it: off to on, on to flying, flying to off. It shows what a press does next.)
  if (o.kind === 'fan') return { x, y: FLOOR_Y + 22 - lift, icon: o.state === 'off' ? 'power' : o.state === 'on' ? 'fly' : 'stop' };
  return null;
}

/** How many page pixels one stage pixel is (the page sets it each frame), so a button can be a finger's size on any screen. */
export const badgeScale = { k: 1 };

/**
 * The Pat and Scold buttons are pills of an icon and a word, about as big as a speech bubble (Rob, 11/23: they were far
 * bigger than the other writing). A tap counts a little outside them, so they are still a finger's size.
 */
const PILL_H = 28;
const PILL_W = 66;
const PILL_GAP = 6;
const PILL_REACH = 44;

export interface Pill {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Where the Pat and Scold buttons for a critter sit (stage pixels, centred), shown after you tap it (C1a, UI3): Pat on its
 * left, Scold on its right, beside its body, so its speech bubble and its name over it never cover them. Each is a pill with
 * its icon and its word (SC), kept inside the window.
 */
export function patBadgeSpot(me: Critter, petPx: number): { pat: Pill; scold: Pill } {
  // (R1: as high as it stands: the platform, the high shelf, the ladder, the stoop.)
  const up = me.pet.perch >= 0 ? PLATFORM_TOP : standPx(me);
  const y = FLOOR_Y - 58 - up;
  const k = Math.max(0.2, badgeScale.k);
  const w = PILL_W / k;
  const h = PILL_H / k;
  const half = 40 * me.genome.look.size + 10;
  const lo = view.left + 4 + w / 2;
  const hi = view.left + view.width - 4 - w / 2;
  const pat = petPx - half - PILL_GAP / k - w / 2;
  const scold = petPx + half + PILL_GAP / k + w / 2;
  // (Near an edge there is room on one side only: both go there, Pat over Scold, so neither covers the critter's face.)
  const step = h / 2 + 5 / k;
  const side = pat < lo ? Math.min(hi, scold) : scold > hi ? Math.max(lo, pat) : null;
  if (side !== null) return { pat: { x: side, y: y - step, w, h }, scold: { x: side, y: y + step, w, h } };
  return { pat: { x: pat, y, w, h }, scold: { x: scold, y, w, h } };
}

/** Half a thing's drawn width, for the buttons beside it (stage pixels): the wide ones; the rest are about 34. */
const THING_HALF: Partial<Record<string, number>> = { bed: 78, trampoline: 78, platform: 100, fountain: 62, cauldron: 48, breadbox: 46, icebox: 46, plant: 40, soup: 38 };

/**
 * Snap ("come to this") and Wag ("stay off this") for a thing you tapped (TU, Rob: on the thing, with Pat and Scold staying
 * on the critter): Snap on its left, Wag on its right, low, clear of its picture and its own button. Near an edge of the
 * window both go on the open side, Snap over Wag, as Pat and Scold do.
 */
export function gestureSpot(s: SimState, o: SimState['objects'][number], x: number): { snap: Pill; wag: Pill } | null {
  if (!o.present || o.kind === 'hand') return null;
  const k = Math.max(0.2, badgeScale.k);
  const w = PILL_W / k;
  const h = PILL_H / k;
  const half = THING_HALF[o.kind] ?? 34;
  const y = FLOOR_Y - 6 - heldLift(s, o);
  const lo = view.left + 4 + w / 2;
  const hi = view.left + view.width - 4 - w / 2;
  const snap = x - half - PILL_GAP / k - w / 2;
  const wag = x + half + PILL_GAP / k + w / 2;
  const step = h / 2 + 4 / k;
  const side = snap < lo ? Math.min(hi, wag) : wag > hi ? Math.max(lo, snap) : null;
  // (Stacked, they stand higher, off the small map, and a little further out, off the thing's own button.)
  const out = side === null ? 0 : Math.sign(side - x) * 14;
  if (side !== null) return { snap: { x: Math.min(hi, Math.max(lo, side + out)), y: y - 2 * step, w, h }, wag: { x: Math.min(hi, Math.max(lo, side + out)), y, w, h } };
  return { snap: { x: snap, y, w, h }, wag: { x: wag, y, w, h } };
}

/** Is this point on the Snap or the Wag of the thing you tapped? Which, or null. */
export function gestureAt(s: SimState, id: number | null | undefined, px: number, py: number): 'snap' | 'wag' | null {
  const o = id === null || id === undefined ? undefined : s.objects.find((t) => t.id === id);
  const b = o ? gestureSpot(s, o, roomToPx(o.x)) : null;
  if (!b) return null;
  const k = Math.max(0.2, badgeScale.k);
  const on = (p: Pill): boolean => Math.abs(px - p.x) <= p.w / 2 + 2 / k && Math.abs(py - p.y) <= Math.max(p.h, PILL_REACH / k) / 2;
  return on(b.snap) ? 'snap' : on(b.wag) ? 'wag' : null;
}

const iconImages = new Map<IconName, HTMLImageElement>();
function iconImage(name: IconName): HTMLImageElement | null {
  let img = iconImages.get(name);
  if (!img) {
    img = new Image();
    img.src = `data:image/svg+xml;utf8,${encodeURIComponent(iconSvg(name, 64))}`;
    iconImages.set(name, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

/** Draw one of the two pills: the icon, then the word. Blue for Pat and orange for Scold, and always the word as well. */
const PILL_WORD = { pat: 'Pat', scold: 'Scold', snap: 'Snap', wag: 'Wag' };

export function drawPill(ctx: CanvasRenderingContext2D, p: Pill, which: 'pat' | 'scold' | 'snap' | 'wag', hot: boolean): void {
  const k = Math.max(0.2, badgeScale.k);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h, 9 / k);
  ctx.fillStyle = hot ? '#fff3dc' : '#fffdf8';
  ctx.fill();
  ctx.lineWidth = (hot ? 2.5 : 1.5) / k;
  ctx.strokeStyle = which === 'pat' || which === 'snap' ? '#2f6fb5' : '#c25a0a';
  ctx.stroke();
  const img = iconImage(which);
  const size = 20 / k;
  if (img) ctx.drawImage(img, p.x - p.w / 2 + 5 / k, p.y - size / 2, size, size);
  ctx.fillStyle = '#2f2a25';
  ctx.font = `700 ${12 / k}px system-ui, sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(PILL_WORD[which], p.x - p.w / 2 + 5 / k + size + 4 / k, p.y + 1 / k);
  ctx.restore();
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
  const k = Math.max(0.2, badgeScale.k);
  const on = (p: Pill): boolean => Math.abs(px - p.x) <= p.w / 2 + 4 / k && Math.abs(py - p.y) <= Math.max(p.h, PILL_REACH / k) / 2;
  // (One over the other, both can be in reach: the nearer one it is.)
  const pat = on(b.pat);
  const scold = on(b.scold);
  if (pat && scold) return Math.hypot(px - b.pat.x, py - b.pat.y) <= Math.hypot(px - b.scold.x, py - b.scold.y) ? 'pat' : 'scold';
  return pat ? 'pat' : scold ? 'scold' : null;
}

/** Does this thing have a button right now (so a tap on it opens one)? */
export function hasControl(s: SimState, id: number): boolean {
  const o = s.objects.find((t) => t.id === id);
  // (TE: the plant has only its picture buttons.)
  return !!o && (badgeSpot(s, o, roomToPx(o.x)) !== null || pullable(s, o).length > 0);
}

/** How far apart the ice box's item buttons sit, and how high above it (stage pixels). */
const ITEM_GAP = 50;
const ITEM_UP = 92;

/**
 * (H3, Rob 11/22: "Ice box has a ui button for each thing.") Where the buttons for what is in the ice box sit: a row
 * above it, one for each thing, first put in on the left. Shown with its switch, after you tap it.
 */
export function iceboxItemSpots(s: SimState, box: SimState['objects'][number], x: number): { x: number; y: number; id: number }[] {
  const lift = heldLift(s, box);
  // (TE: and the plant's, above its top: a leaf and the flower, whichever can be pulled.)
  if (box.kind === 'plant') {
    const parts = pullable(s, box);
    const up = 34 + PLANT_STEM[plantStage(box.state)] + 46;
    return parts.map((o, i) => ({ x: x + (i - (parts.length - 1) / 2) * ITEM_GAP, y: FLOOR_Y - up - lift, id: o.id }));
  }
  const inside = s.icebox ?? [];
  return inside.map((id, i) => ({ x: x + (i - (inside.length - 1) / 2) * ITEM_GAP, y: FLOOR_Y - ITEM_UP - lift, id }));
}

/** Is this point on one of the ice box's item buttons, while its buttons show (`open` is the ice box)? The thing's id. */
export function iceboxItemAt(s: SimState, px: number, py: number, open: number | null | undefined): number | null {
  const box = s.objects.find((o) => o.id === open && (o.kind === 'icebox' || o.kind === 'plant'));
  if (!box) return null;
  for (const b of iceboxItemSpots(s, box, roomToPx(box.x))) if (Math.hypot(px - b.x, py - b.y) < ITEM_R + 6) return b.id;
  return null;
}

/** An item button's size: a little bigger than a badge, to hold a small picture of the thing. */
export const ITEM_R = 21;
