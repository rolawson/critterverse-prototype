// How far things reach, and sparkles where things go together (RS, board 7; AV, 11/27: every range the rules give). One
// shape per sense, never told apart by colour: waves for sound (the jambox's music adds notes; the fountain's are soft
// and low; the doll's squeak is one quick burst of three), curls for smell (the soup, an overripe fruit), four-pointed
// sparkles for light (the lamp, a lit candle, the lit torch), upward chevrons rising for warmth (orange), six-armed
// snowflakes drifting out and down for cold (blue), and long streaks with a curl at the end for the fan's wind.
// Each is drawn only while the thing gives it off and fades to nothing at the very distance the sim uses
// (core/reach.ts). Faint by default; stronger for 3 s after you tap the thing, or when it first starts.
// Cheap on purpose: a fixed handful of marks per thing, from shapes built once, flat colours, and nothing for what is
// off screen.

import type { SimState } from '../../core/index.ts';
import { worldGenome } from '../../core/room.ts';
import { SQUEAK_BURST_SEC, givesOffAll, togethers } from '../../core/reach.ts';
import { canGoInIcebox, inIcebox } from '../../core/things/icebox.ts';
import { iceboxAt } from './hit.ts';
import type { Gives, Together } from '../../core/reach.ts';
import { FLOOR_Y, PX_PER_UNIT, roomToPx, view, worldWidthPx } from './stage.ts';
import { heldLift } from './things.ts';

/** How long a tap, or a thing starting, makes its drawing stronger. */
export const BOOST_SEC = 3;
// (AV, Rob 11/27: "a little too busy all the time. they should be more subtle. very translucent, with fading animations.
// seeing the fountain's constant soundwaves all the time is distracting.") Left alone, what a thing gives off only
// breathes: a soft swell every BREATH_SEC, very see-through, then nothing for a while, each thing on its own clock so the
// room never pulses together. A tap, or the thing starting, shows it plainly for BOOST_SEC, then it eases back.
const BREATH_SEC = 9;
/** Of each breath, how long it shows (swelling in and fading out); the rest of it, nothing. */
const BREATH_ON = 3.6;
/** The strongest a breath gets: very see-through. */
const AT_REST = 0.26;
/** The strongest after a tap or a start. */
const TAPPED = 0.8;

/** 0 to 1: where this thing is in its breath now (a smooth swell, sine squared), 0 between breaths. */
function breathOf(id: number, now: number): number {
  const phase = (((now + id * 2.39) % BREATH_SEC) + BREATH_SEC) % BREATH_SEC;
  if (phase >= BREATH_ON) return 0;
  const k = Math.sin((phase / BREATH_ON) * Math.PI);
  return k * k;
}

// --- Taps and starts --------------------------------------------------------------------------------------------

const tappedAt = new Map<number, number>();
const wasGiving = new Set<number>();
const seenPair = new Map<string, number>();
let started = false;

/** You tapped this thing (or let go of it): its drawing is stronger for a few seconds. */
export function noteTap(id: number, nowSec: number = performance.now() / 1000): void {
  tappedAt.set(id, nowSec);
}

/** 0 to 1 across the boost: full, then easing back to faint over its last second. */
function boostOf(id: number, now: number): number {
  const at = tappedAt.get(id);
  if (at === undefined) return 0;
  const left = BOOST_SEC - (now - at);
  return left <= 0 ? 0 : Math.min(1, left);
}

// --- Shapes, built once -------------------------------------------------------------------------------------------

const built = new Map<string, Path2D>();
function shape(key: string, make: () => string): Path2D {
  let p = built.get(key);
  if (!p) {
    p = new Path2D(make());
    built.set(key, p);
  }
  return p;
}

/** A sound wave: an arc bowing away from the source, `h` tall. Faces right; the left side mirrors it. */
const wave = (h: number): Path2D => shape(`wave${h}`, () => `M0 ${-h / 2} q${h * 0.3} ${h / 2} 0 ${h}`);
/** An aroma curl: a rising wave, `h` tall. */
const curl = (h: number): Path2D => shape(`curl${h}`, () => `M0 0 q-${h * 0.3} ${-h * 0.25} 0 ${-h * 0.5} t0 ${-h * 0.5}`);
/** One note: a stem and a head (drawn filled), with a flag (`beamed`: two heads joined by a beam). */
const NOTE_STEM = shape('noteStem', () => 'M3 0V-12');
const NOTE_FLAG = shape('noteFlag', () => 'M3 -12q5 1 5 5');
const NOTE_PAIR = shape('notePair', () => 'M3 0V-12L12 -14V-2');
const HEAD = shape('head', () => 'M-3 0a3 2.6 0 1 0 6 0a3 2.6 0 1 0 -6 0z');
/** A four-pointed sparkle, radius 1. */
const STAR = shape('star', () => 'M0 -1L0.22 -0.22L1 0L0.22 0.22L0 1L-0.22 0.22L-1 0L-0.22 -0.22z');
/** Warmth (AV): a short upward chevron, 10 wide. */
const CHEVRON = shape('chevron', () => 'M-5 3L0 -2.5L5 3');
/** Cold (AV): a six-armed snowflake, radius 5, each arm with a small fork near its tip. */
const FLAKE = shape('flake', () => {
  let d = '';
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    const at = (r: number, off: number): string => `${(c * r - sn * off).toFixed(2)} ${(sn * r + c * off).toFixed(2)}`;
    d += `M0 0L${at(5, 0)}M${at(3.2, 0)}L${at(4.6, 1.5)}M${at(3.2, 0)}L${at(4.6, -1.5)}`;
  }
  return d;
});
/** The fan's wind (AV): a long streak blowing right, curling up at its end. The left side mirrors it. */
const STREAK = shape('streak', () => 'M0 0h20q6 0 6 -4.5q0 -4 -4 -4q-3 0 -3 3');
/** Calm (GF): a small open blossom, five round petals about a middle, radius 5. */
const BLOSSOM = shape('blossom', () => {
  let d = '';
  for (let k = 0; k < 5; k++) {
    const a = (k * Math.PI * 2) / 5 - Math.PI / 2;
    const cx = (Math.cos(a) * 2.9).toFixed(2);
    const cy = (Math.sin(a) * 2.9).toFixed(2);
    d += `M${(+cx + 2.1).toFixed(2)} ${cy}a2.1 2.1 0 1 0 -4.2 0a2.1 2.1 0 1 0 4.2 0`;
  }
  return d;
});

// --- What each thing draws ----------------------------------------------------------------------------------------

const INK = '#4b443c';
const AROMA = '#6b5136';
const PINK = '#c9538f';
const PINK_EDGE = '#7d2b57';
/** (AV) Warmth orange, cold blue: a second cue only (Rob: blue against orange reads; the shapes tell them apart). */
const WARM = '#c46a1c';
const COLD = '#3a76b8';
const WIND = '#5d7387';
const WATER = '#3f6f8a';
/** (GF) Calm: a soft violet, lighter than the ink; the blossom's shape says it. */
const CALM = '#7a62a8';

/** The room's x (steps) as a stage pixel, and whether a mark at this pixel is on the screen at all. */
let roomRight = 1e9;
const onScreen = (px: number, pad = 30): boolean => px > Math.max(view.left - pad, 8) && px < Math.min(view.left + view.width + pad, roomRight);

/** The thing's marks, `n` of them, each at a distance along its reach that creeps outward in time and fades to nothing at the edge. */
function along(n: number, time: number, speed: number, i: number): number {
  return (((i + (time * speed) % 1) / n) % 1 + 1) % 1;
}

/** Strength of a mark `t` of the way along: full out to the best distance, then down to nothing at the edge (t = 1). */
function fade(t: number, full: number): number {
  return t <= full ? 1 : Math.max(0, (1 - t) / (1 - full));
}

function drawMusic(ctx: CanvasRenderingContext2D, g: Gives, x: number, y: number, strength: number, time: number): void {
  const reach = g.range * PX_PER_UNIT;
  const full = Math.min(0.9, g.full / Math.max(1, g.range));
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 1.8;
  const N = 14;
  for (let i = 0; i < N; i++) {
    const t = along(N, time, 0.07, i);
    const d = 44 + t * (reach - 44);
    const a = strength * fade(t, full * 0.5);
    if (a < 0.02) continue;
    for (const side of [-1, 1]) {
      const px = x + side * d;
      if (!onScreen(px)) continue;
      ctx.globalAlpha = a;
      ctx.save();
      ctx.translate(px, y - 4 + (i % 2) * 5);
      if (i % 2 === 0) {
        // A wave, the nearer ones taller.
        ctx.scale(side, 1);
        ctx.stroke(wave(t < 0.2 ? 40 : 30));
      } else {
        // A note, floating a little higher the farther it goes.
        ctx.translate(0, -t * 26 - 8);
        ctx.scale(side, 1);
        ctx.fill(HEAD);
        ctx.stroke(i % 4 === 1 ? NOTE_STEM : NOTE_PAIR);
        if (i % 4 === 1) ctx.stroke(NOTE_FLAG);
        else {
          ctx.translate(9, -2);
          ctx.fill(HEAD);
        }
      }
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawAroma(ctx: CanvasRenderingContext2D, g: Gives, x: number, y: number, strength: number, time: number): void {
  const reach = g.range * PX_PER_UNIT;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = AROMA;
  ctx.lineWidth = 2;
  const N = 5;
  for (let i = 0; i < N; i++) {
    const t = along(N, time, 0.09, i);
    const d = 14 + t * (reach - 14);
    const a = strength * fade(t, 0.15) * 0.8;
    if (a < 0.02) continue;
    // Curls sit side by side at the bowl's height and drift up a little as they go; nearer ones are taller.
    for (const side of [-1, 1]) {
      const px = x + side * d;
      if (!onScreen(px)) continue;
      ctx.globalAlpha = a;
      ctx.save();
      ctx.translate(px, y + 6 - t * 14);
      ctx.scale(side, 1);
      ctx.stroke(curl(i < 2 ? 30 : 22));
      ctx.restore();
    }
  }
  ctx.restore();
}

/** Calm (GF: the dayflower in flower, the goldfish at its bowl): open blossoms drifting slowly out and up, swaying. */
function drawCalm(ctx: CanvasRenderingContext2D, g: Gives, x: number, y: number, strength: number, time: number): void {
  const reach = g.range * PX_PER_UNIT;
  ctx.save();
  ctx.strokeStyle = CALM;
  ctx.lineWidth = 1.4;
  const N = 4;
  for (let i = 0; i < N; i++) {
    const t = along(N, time, 0.05, i);
    const d = 12 + t * (reach - 12);
    const a = strength * fade(t, 0.2) * 0.75;
    if (a < 0.02) continue;
    for (const side of [-1, 1]) {
      const px = x + side * d;
      if (!onScreen(px)) continue;
      ctx.globalAlpha = a;
      ctx.save();
      ctx.translate(px, y - 4 - t * 18 + Math.sin(time * 0.9 + i) * 2);
      ctx.rotate(Math.sin(time * 0.6 + i * 1.3) * 0.5);
      const k = 1.1 - 0.35 * t;
      ctx.scale(k, k);
      ctx.stroke(BLOSSOM);
      ctx.restore();
    }
  }
  ctx.restore();
}

/** Where the lamp's sparkles sit, as (angle, share of the reach), fixed so they only twinkle in place. */
const LIGHT_SPOTS: ReadonlyArray<readonly [number, number, number]> = [
  [-2.3, 0.18, 5],
  [-0.6, 0.28, 4.4],
  [0.5, 0.42, 3.6],
  [2.6, 0.5, 3.4],
  [-1.4, 0.62, 2.8],
  [3.6, 0.72, 2.6],
  [0.1, 0.84, 2.2],
  [-2.8, 0.94, 1.8],
];

function drawLightSparkles(ctx: CanvasRenderingContext2D, g: Gives, x: number, y: number, strength: number, time: number): void {
  const reach = g.range * PX_PER_UNIT;
  ctx.save();
  ctx.fillStyle = PINK;
  ctx.strokeStyle = PINK_EDGE;
  ctx.lineWidth = 0.7;
  LIGHT_SPOTS.forEach(([ang, share, size], i) => {
    const a = strength * fade(share, 0.2) * 0.9;
    const px = x + Math.cos(ang) * share * reach;
    if (a < 0.02 || !onScreen(px)) return;
    // (Sparkles stay above the floor: the pool of light is wide and low, so they spread more sideways than up.)
    const py = y + Math.sin(ang) * share * reach * 0.45;
    const k = size * (0.75 + 0.25 * Math.sin(time * 3 + i * 1.9));
    ctx.globalAlpha = a;
    ctx.save();
    ctx.translate(px, Math.min(py, FLOOR_Y - 14));
    ctx.scale(k * 2, k * 2);
    ctx.lineWidth = 0.7 / (k * 2);
    ctx.fill(STAR);
    ctx.stroke(STAR);
    ctx.restore();
  });
  ctx.restore();
}

/** (AV) Warmth: chevrons that rise from where they sit across the reach and fade as they go up, fainter farther out. */
function drawWarmth(ctx: CanvasRenderingContext2D, g: Gives, x: number, y: number, strength: number, time: number): void {
  const reach = g.range * PX_PER_UNIT;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = WARM;
  ctx.lineWidth = 2;
  const N = 4;
  for (let i = 0; i < N; i++) {
    // Each chevron sits at its own share of the reach, both sides, and rises on its own clock.
    const t = (i + 0.5) / N;
    const rise = (time * 0.5 + i * 0.37) % 1;
    const a = strength * fade(t, 0.25) * (1 - rise) * 0.85;
    if (a < 0.02) continue;
    for (const side of [-1, 1]) {
      const px = x + side * t * reach;
      if (!onScreen(px)) continue;
      ctx.globalAlpha = a;
      ctx.save();
      ctx.translate(px, y + 8 - rise * 26);
      ctx.scale(t < 0.5 ? 1.2 : 1, 1);
      ctx.stroke(CHEVRON);
      ctx.restore();
    }
  }
  ctx.restore();
}

/** (AV) Cold: snowflakes drifting out to the reach and a little down, turning slowly. */
function drawCold(ctx: CanvasRenderingContext2D, g: Gives, x: number, y: number, strength: number, time: number): void {
  const reach = g.range * PX_PER_UNIT;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = COLD;
  ctx.lineWidth = 1.5;
  const N = 5;
  for (let i = 0; i < N; i++) {
    const t = along(N, time, 0.06, i);
    const d = 10 + t * (reach - 10);
    const a = strength * fade(t, 0.2) * 0.9;
    if (a < 0.02) continue;
    for (const side of [-1, 1]) {
      const px = x + side * d;
      if (!onScreen(px)) continue;
      ctx.globalAlpha = a;
      ctx.save();
      ctx.translate(px, y - 6 + (i % 2) * 8 + t * 18);
      ctx.rotate(time * 0.6 * side + i);
      ctx.scale(i % 2 ? 0.9 : 1.15, i % 2 ? 0.9 : 1.15);
      ctx.stroke(FLAKE);
      ctx.restore();
    }
  }
  ctx.restore();
}

/** (AV) The fan's wind: streaks blowing out from it to the reach, quick, at three heights. */
function drawWind(ctx: CanvasRenderingContext2D, g: Gives, x: number, y: number, strength: number, time: number): void {
  const reach = g.range * PX_PER_UNIT;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = WIND;
  ctx.lineWidth = 1.8;
  const N = 3;
  for (let i = 0; i < N; i++) {
    const t = along(N, time, 0.5, i);
    // (The streak is 26 long: its tail starts at the fan and its curl ends at the reach.)
    const d = 8 + t * Math.max(0, reach - 34);
    const a = strength * Math.min(1, t * 5) * fade(t, 0.5) * 0.85;
    if (a < 0.02) continue;
    for (const side of [-1, 1]) {
      const px = x + side * d;
      if (!onScreen(px)) continue;
      ctx.globalAlpha = a;
      ctx.save();
      ctx.translate(px, y - 8 + i * 9);
      ctx.scale(side, 1);
      ctx.stroke(STREAK);
      ctx.restore();
    }
  }
  ctx.restore();
}

/** (AV) The fountain's sound: soft, low, short waves, no notes. */
function drawWater(ctx: CanvasRenderingContext2D, g: Gives, x: number, y: number, strength: number, time: number): void {
  const reach = g.range * PX_PER_UNIT;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = WATER;
  // (Lower and smaller than the music's waves, but not so faint it vanishes at room distance: Rob asked for this one.)
  ctx.lineWidth = 1.8;
  const N = 6;
  for (let i = 0; i < N; i++) {
    const t = along(N, time, 0.05, i);
    const d = 30 + t * (reach - 30);
    const a = strength * fade(t, 0.3) * 0.95;
    if (a < 0.02) continue;
    for (const side of [-1, 1]) {
      const px = x + side * d;
      if (!onScreen(px)) continue;
      ctx.globalAlpha = a;
      ctx.save();
      ctx.translate(px, y + 14);
      ctx.scale(side * 0.8, 1);
      ctx.stroke(wave(22));
      ctx.restore();
    }
  }
  ctx.restore();
}

/** (AV) The doll's squeak: one quick burst of three waves racing out to the reach, gone in `SQUEAK_BURST_SEC`. */
function drawSqueak(ctx: CanvasRenderingContext2D, g: Gives, x: number, y: number, p: number): void {
  const reach = g.range * PX_PER_UNIT;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  // (Eased: fast out of the doll, slowing as it goes.)
  const front = 20 + (1 - (1 - p) * (1 - p)) * (reach - 20);
  for (let k = 0; k < 3; k++) {
    const d = front - k * 22;
    if (d < 14) continue;
    const a = 0.6 * (1 - p) * (1 - k * 0.25);
    if (a < 0.02) continue;
    for (const side of [-1, 1]) {
      const px = x + side * d;
      if (!onScreen(px)) continue;
      ctx.globalAlpha = a;
      ctx.save();
      ctx.translate(px, y - 4);
      ctx.scale(side, 1);
      ctx.stroke(wave(36 - k * 6));
      ctx.restore();
    }
  }
  ctx.restore();
}

/** (AV) When each doll's current burst started, on the page's clock (the sim's squeak moves in whole ticks). */
const burstAt = new Map<number, number>();

/** One thing's sparkle: where two things go together, a small ring of cream stars with a thin dark edge (board 7). */
const TOGETHER_SPOTS: ReadonlyArray<readonly [number, number, number]> = [
  [0, -34, 3.6],
  [-24, -20, 2.8],
  [22, -26, 2.4],
  [-34, 2, 2],
  [34, -4, 2.6],
];

function drawTogetherSparkles(ctx: CanvasRenderingContext2D, x: number, y: number, strength: number, time: number): void {
  if (strength < 0.02 || !onScreen(x, 60)) return;
  ctx.save();
  ctx.fillStyle = '#fff6cf';
  ctx.strokeStyle = '#2f2a25';
  TOGETHER_SPOTS.forEach(([dx, dy, size], i) => {
    const k = size * 1.5 * (0.75 + 0.25 * Math.sin(time * 4 + i * 2.1));
    ctx.globalAlpha = strength * (0.7 + 0.3 * Math.sin(time * 2.2 + i));
    ctx.save();
    ctx.translate(x + dx, y + dy);
    ctx.scale(k * 2, k * 2);
    ctx.lineWidth = 1.2 / (k * 2);
    ctx.fill(STAR);
    ctx.stroke(STAR);
    ctx.restore();
  });
  ctx.restore();
}

// --- The one call from draw() --------------------------------------------------------------------------------------

/** How long a pair's sparkle shows after the two come together. */
const PAIR_SEC = 3;

/** For timing only: off, `drawReach` does nothing. */
export const reachSwitch = { on: true };

/**
 * Draw what the things in the room are giving off (sound, smell, light, warmth, cold, the fan's wind), and a sparkle where two things have just come
 * close enough to go together. Over the room, under the pet. `now` is seconds, for the animation and the fading.
 */
export function drawReach(ctx: CanvasRenderingContext2D, s: SimState, objPx: number[], now: number, dragging?: { id: number; x: number; y: number } | null): void {
  if (!reachSwitch.on) return;
  roomRight = worldWidthPx(s) - 8;
  // What each thing gives off.
  s.objects.forEach((o, i) => {
    const all = o.present ? givesOffAll(s, o) : [];
    if (all.length === 0) {
      wasGiving.delete(o.id);
      burstAt.delete(o.id);
      return;
    }
    // Starting up counts like a tap: stronger for a moment (not on the first look at a room that is already going).
    if (!wasGiving.has(o.id)) {
      wasGiving.add(o.id);
      if (started) noteTap(o.id, now);
    }
    if (o.id === dragging?.id) return;
    const x = objPx[i];
    const reach = Math.max(...all.map((g) => g.range)) * PX_PER_UNIT;
    if (x + reach < view.left || x - reach > view.left + view.width) return;
    const boosted = Math.max(AT_REST * breathOf(o.id, now), TAPPED * boostOf(o.id, now));
    const y = FLOOR_Y - heldLift(s, o) - (o.kind === 'soup' ? 28 : 30);
    for (const giving of all) {
      const strength = boosted * (giving.share === undefined ? 1 : 0.4 + 0.6 * giving.share);
      if (giving.sense === 'sound' && giving.tone === 'squeak') {
        // A new squeak (or the first look at one) starts the burst on this clock.
        const age = giving.age ?? 0;
        const at = burstAt.get(o.id);
        if (at === undefined || now - at > age + 0.3) burstAt.set(o.id, now - age);
        const p = (now - (burstAt.get(o.id) ?? now)) / SQUEAK_BURST_SEC;
        if (p < 1) drawSqueak(ctx, giving, x, y, Math.max(0, p));
      } else if (giving.sense === 'sound' && giving.tone === 'water') drawWater(ctx, giving, x, y, strength, now);
      else if (giving.sense === 'sound') drawMusic(ctx, giving, x, y, strength, now);
      else if (giving.sense === 'smell') drawAroma(ctx, giving, x, y, strength, now);
      else if (giving.sense === 'warmth') drawWarmth(ctx, giving, x, y, strength, now);
      else if (giving.sense === 'cold') drawCold(ctx, giving, x, y, strength, now);
      else if (giving.sense === 'wind') drawWind(ctx, giving, x, y, strength, now);
      else if (giving.sense === 'calm') drawCalm(ctx, giving, giving.at ? roomToPx(giving.at.x) : x, y, strength, now);
      else drawLightSparkles(ctx, giving, x, y - 12, strength, now);
    }
  });
  // Where two things go together.
  const pairs = togethers(s);
  const keys = new Set<string>();
  for (const p of pairs) {
    const key = `${p.kind}:${p.a}:${p.b}`;
    keys.add(key);
    if (!seenPair.has(key)) seenPair.set(key, started ? now : -1000);
    const age = now - (seenPair.get(key) ?? -1000);
    if (age < PAIR_SEC) pairSparkles(ctx, s, p, objPx, Math.min(1, (PAIR_SEC - age) / 1) * 0.9, now);
  }
  for (const key of seenPair.keys()) if (!keys.has(key)) seenPair.delete(key);
  // A thing in your hand over the ice box, so that letting go puts it in (the same test main.ts uses): the ice box sparkles.
  const held = dragging ? s.objects.find((o) => o.id === dragging.id) : undefined;
  if (held && canGoInIcebox(held.kind) && !(held.kind === 'candle' && held.state === 'lit') && !inIcebox(s, held.id) && (s.icebox?.length ?? 0) < worldGenome(s).world.iceboxHolds && iceboxAt(s, dragging!.x, dragging!.y) !== null) {
    const box = s.objects.find((o) => o.kind === 'icebox' && o.present);
    if (box) drawTogetherSparkles(ctx, roomToPx(box.x), FLOOR_Y - heldLift(s, box) - 60, 0.9, now);
  }
  started = true;
}

function pairSparkles(ctx: CanvasRenderingContext2D, s: SimState, p: Together, objPx: number[], strength: number, now: number): void {
  for (const id of [p.a, p.b]) {
    const i = s.objects.findIndex((o) => o.id === id);
    const o = s.objects[i];
    if (!o) continue;
    drawTogetherSparkles(ctx, objPx[i], FLOOR_Y - heldLift(s, o) - 36, strength, now);
  }
}
