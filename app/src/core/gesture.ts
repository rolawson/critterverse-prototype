// TP (Rob, 11/24): what your gestures on a thing do to the critter you are tuned to. A tap is a glance's worth, a Snap is
// "come", and both work by how far the critter is from the thing and how far it sees now. Neither works out of its sight,
// or while its eyes are shut. Carrying a thing draws no eye at all, unless you also speak of it (or snapped it first).

import { COME } from './base.ts';
import { isGuessing, pendingLive } from './language.ts';
import { livedSpan, upHigh } from './room.ts';
import { nextRandom } from './rng.ts';
import { apart } from './place.ts';
import type { Spot } from './place.ts';
import { asSpot, inSight, sightShareNow } from './sight.ts';
import type { Critter, SimState, WorldObject } from './types.ts';
import { HEARD_QUIET } from './world.ts';

/** What a gesture on a thing did to it: a tap was ignored, got a look, or drew it there; a Snap brought it, got a look, or was ignored. */
export const IGNORED = 0;
export const LOOKS = 1;
export const GOES = 2;
export const COMES = 3;
export const SNAP_LOOKS = 4;
export const SNAP_IGNORED = 5;

/** Did it notice? */
export const noticed = (drawn: number): boolean => drawn !== IGNORED && drawn !== SNAP_IGNORED;
/** Was the last gesture a Snap? */
export const wasSnap = (drawn: number): boolean => drawn >= COMES;
const isLook = (drawn: number): boolean => drawn === LOOKS || drawn === SNAP_LOOKS;

/** A word this fresh (about 4 s) still goes with the tap: "eat" said with the bread tapped is about the bread. */
const WORD_FRESH = 0.35;

/** And this fresh (about 1.5 s) with the thing in your hand: said while you hold it up, not before you took it. */
const WORD_IN_HAND = 0.7;

/** How far off the thing is, from 0 (really close) to 1 (the edge of its sight); null if it can't see it at all. */
export function farness(s: SimState, me: Critter, at: Spot | number): number | null {
  const spot = asSpot(at);
  if (me.pet.asleep || !inSight(s, me, spot)) return null;
  const near = me.genome.brain.gestureNear;
  const reach = (upHigh(me) ? 1 : sightShareNow(s, me)) * livedSpan(s);
  return Math.max(0, Math.min(1, (apart(spot, me.pet) - near) / Math.max(1, reach - near)));
}

const between = (near: number, far: number, t: number): number => near + (far - near) * t;

/** The chances that it goes (or comes), and that it at least looks, for a gesture on a thing at x. */
export function gestureChances(s: SimState, me: Critter, how: 'tap' | 'snap', at: Spot | number): { go: number; look: number } {
  const t = farness(s, me, at);
  if (t === null) return { go: 0, look: 0 };
  const g = me.genome.brain;
  if (how === 'snap') return { go: between(g.snapComeNear, g.snapComeFar, t), look: between(1, g.snapLookFar, t) };
  // (A tap makes no sound, so one behind its back is easier to miss. Really close, it can't be missed.)
  const behind = t > 0 && (asSpot(at).x - me.pet.x) * me.pet.facing < 0 ? g.tapBehind : 1;
  return { go: between(g.tapGoNear, g.tapGoFar, t) * behind, look: between(g.tapSeeNear, g.tapSeeFar, t) * behind };
}

/** What this tap or Snap does to it: one roll, kept in `brain.drawn`. */
export function rollGesture(s: SimState, me: Critter, how: 'tap' | 'snap', at: Spot | number): number {
  const c = gestureChances(s, me, how, at);
  const u = nextRandom(s);
  if (how === 'snap') return u < c.go ? COMES : u < c.look ? SNAP_LOOKS : SNAP_IGNORED;
  return u < c.go ? GOES : u < c.look ? LOOKS : IGNORED;
}

/** Is a word of yours still on its mind that a tap (or the thing in your hand) would go with? */
export function spokenTo(s: SimState, me: Critter, cls: number): boolean {
  const b = me.brain;
  return b.heardNoun[cls] >= WORD_FRESH || b.heardVerb.some((h) => h >= WORD_FRESH) || isGuessing(s, me) || pendingLive(s, me);
}

/** How much of the point's pull the thing you singled out has on its eye now, 0 to 1. */
export function drawnEye(s: SimState, me: Critter, cls: number): number {
  const p = me.brain.pointed[cls];
  if (!(p > 0)) return 0;
  if (me.brain.drawn === GOES || me.brain.drawn === COMES || spokenTo(s, me, cls)) return p;
  return isLook(me.brain.drawn) && p >= me.genome.brain.tapLooksTo ? p : 0;
}

/** Is it just to look at the thing it has in its eyes: a tap it noticed, nothing said? */
export function justLooking(s: SimState, me: Critter): boolean {
  const cls = me.pet.attention;
  return cls >= 0 && isLook(me.brain.drawn) && me.brain.pointed[cls] >= me.genome.brain.tapLooksTo && !spokenTo(s, me, cls);
}

/**
 * Is this in your hand (or your hand itself, carrying something), so that it takes no notice? Not when you speak while you
 * hold it up, or called its name to your hand, or had snapped for it: those are you bringing it to its attention.
 */
export function unnoticedInHand(s: SimState, me: Critter, o: WorldObject): boolean {
  if (s.youHold < 0) return false;
  const b = me.brain;
  if (o.kind === 'hand') return b.heardNoun[o.cls] < HEARD_QUIET;
  if (o.id !== s.youHold) return false;
  if (b.drawn === COMES && b.pointed[o.cls] >= HEARD_QUIET) return false;
  if (b.heardNoun[o.cls] >= WORD_FRESH) return false;
  // (A word for an action, or one it is still working out, goes with the thing only if you are showing it to it.)
  return !(b.shown[o.cls] > 0 && (b.heardVerb.some((h) => h >= WORD_IN_HAND) || isGuessing(s, me) || pendingLive(s, me)));
}

/** The last gesture is over: a Snap's "come" goes with it. */
export function dropGesture(me: Critter): void {
  if (me.brain.drawn === COMES) me.brain.heardVerb[COME] = 0;
  me.brain.drawn = IGNORED;
}
