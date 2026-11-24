// Pictures of things and critters for the page's own lists (SC): the room's own drawing of a thing in the look it has, or a
// critter's portrait, drawn once on a clear canvas, cropped to what is drawn and kept by kind and look. Nothing here
// redraws on a frame: a picture is made the first time it is asked for, and the same one comes back after.

import { CLASSES, KIND_DEFS } from '../core/index.ts';
import type { Critter, KindName, SimState } from '../core/index.ts';
import { STAGE_H, drawPlate, drawThing } from './render.ts';
import { drawnAs } from './picref.ts';
import { drawPuppet } from './puppet.ts';

/** What a picture shows: a kind of thing in a look ('lit', 'open', ''), or one critter. */
export type PicRef = { type: 'thing'; kind: KindName; look: string } | { type: 'critter'; id: number; sig: string };

/** The pictures that are made: key to data address. */
const made = new Map<string, string>();
/** Looks that draw nothing: asked for once, not again. */
const missing = new Set<string>();

const SCALE = 2;
const OUT = 120;

/** The look a thing has right now, as a picture key says it: its state ('' for a thing with none). */
export function lookOf(o: SimState['objects'][number]): string {
  return o.state ?? '';
}

export function thingKey(kind: string, look: string): string {
  return `t|${kind}|${look}`;
}

/** A short signature of a critter's look, so a portrait is made again only if its look changes. */
export function critterSig(me: Critter): string {
  const text = JSON.stringify(me.genome.look);
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) | 0;
  return `${me.id}.${(h >>> 0).toString(36)}`;
}

export function critterKey(sig: string): string {
  return `c|${sig}`;
}

/** Paint on a clear stage-sized canvas, then crop to what was drawn, as a square with a little room round it. */
function grab(paint: (ctx: CanvasRenderingContext2D, x: number) => void): string | null {
  const w = 800;
  const c = document.createElement('canvas');
  c.width = w * SCALE;
  c.height = STAGE_H * SCALE;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.scale(SCALE, SCALE);
  paint(ctx, w / 2);
  const data = ctx.getImageData(0, 0, c.width, c.height).data;
  let l = c.width;
  let r = -1;
  let t = c.height;
  let b = -1;
  for (let y = 0; y < c.height; y++) {
    const row = y * c.width;
    for (let x = 0; x < c.width; x++) {
      if (data[(row + x) * 4 + 3] > 60) {
        if (x < l) l = x;
        if (x > r) r = x;
        if (y < t) t = y;
        if (y > b) b = y;
      }
    }
  }
  if (r < 0) return null;
  const bw = r - l + 1;
  const bh = b - t + 1;
  const side = Math.max(bw, bh) * 1.06;
  const out = document.createElement('canvas');
  out.width = out.height = OUT;
  const g = out.getContext('2d');
  if (!g) return null;
  g.imageSmoothingQuality = 'high';
  g.drawImage(c, l - (side - bw) / 2, t - (side - bh) / 2, side, side, 0, 0, OUT, OUT);
  return out.toDataURL('image/png');
}

/**
 * A kind of thing in a look, from the room as it is now: its own drawing. Null when this room has no such thing (nothing is
 * drawn for it). The same picture comes back for the same kind and look.
 */
export function thingPicture(s: SimState, wanted: KindName, wantedLook = ''): string | null {
  const { kind, look } = drawnAs(wanted, wantedLook, s.objects.map((o) => o.kind));
  const key = thingKey(kind, look);
  const have = made.get(key);
  if (have) return have;
  if (missing.has(key)) return null;
  const base = s.objects.find((o) => o.kind === kind && lookOf(o) === look) ?? s.objects.find((o) => o.kind === kind);
  // (Not remembered as missing: the next room may have one.)
  if (!base) return null;
  const o = { ...base, present: true, on: -1 as number };
  if (lookOf(o) !== look && look !== '') {
    const def = (KIND_DEFS as Record<string, { classFor: (state: string) => (typeof CLASSES)[number] }>)[kind];
    const cls = def ? CLASSES.indexOf(def.classFor(look)) : -1;
    if (cls >= 0) {
      o.state = look;
      o.cls = cls;
    }
  }
  // (FD: a loaf's picture is of a fresh one at the room's warmth, or, for the look 'stale', of a stale one.)
  if (kind === 'bread') {
    o.temp = 0.5;
    o.agedSec = look === 'stale' ? Infinity : 0;
    if (look === 'stale') o.state = 'whole';
  }
  const src = grab((ctx, x) => {
    if (kind === 'food') drawPlate(ctx, x);
    drawThing(ctx, s, o, x, 1.35);
  });
  if (!src) {
    missing.add(key);
    return null;
  }
  made.set(key, src);
  return src;
}

/** A critter's portrait, calm and facing front, made again only when its look changes. */
export function critterPicture(me: Critter): string | null {
  const key = critterKey(critterSig(me));
  const have = made.get(key);
  if (have) return have;
  const src = grab((ctx, x) => drawPuppet(ctx, me.genome.look, { state: 'content', time: 1.35, facing: 1 }, x, 200, 1));
  if (src) made.set(key, src);
  return src;
}

/** The picture for a reference, or null. */
export function pictureFor(s: SimState, ref: PicRef): string | null {
  if (ref.type === 'thing') return thingPicture(s, ref.kind, ref.look);
  const me = s.critters.find((c) => c.id === ref.id);
  return me ? critterPicture(me) : (made.get(critterKey(ref.sig)) ?? null);
}

/** For tests and the page's own checks: how many pictures have been made. */
export function picturesMade(): number {
  return made.size;
}
