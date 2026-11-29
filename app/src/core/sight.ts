// What it sees: eye-catches, what it can see from where it is, showing a thing, how much a thing catches the eye, how many
// things are in view, and the small comforts of having the hand or a calming thing in its eyes.

import { apart } from './place.ts';
import type { Spot } from './place.ts';
import { applyDriveChanges, driftDrive } from './chemistry.ts';
import type { Genome } from './genome.ts';
import { COMES } from './gesture.ts';
import { felt, sourceOf } from './mind.ts';
import { lowMods } from './low.ts';
import { otherOf } from './others.ts';
import type { Critter, SimEvent, SimState, WorldObject } from './types.ts';
import { CLASSES, TICK_HZ, VERBS } from './types.ts';
import { givesOffPull, sensesOf } from './world.ts';
import { BOREDOM } from './base.ts';
import { livedSpan, objectOfClass, rimOf, rolling, upHigh, worldGenome } from './room.ts';
import { affordanceFor } from './things/affordance.ts';
import { lightPull, lightWidens } from './things/light.ts';
import { usedTo } from './used.ts';
import { climbTimesFor } from './heat.ts';
import { driftOf } from './overrides.ts';
import { fedUp, movingCatch } from './affinity.ts';

/** Something just happened to a thing that makes it catch the eye. Fades (see `eyeCatchHalfLifeSec`). */
export function catchEye(s: SimState, o: WorldObject, pull: number): void {
  if (!(pull > 0)) return;
  const left = catchLeft(s, worldGenome(s), o);
  o.catchAt = s.tick;
  o.catchPull = Math.max(pull, left);
}

/** How much of a thing's last eye-catch is left right now, to eyes with these genes. */
function catchLeft(s: SimState, g: Genome, o: WorldObject): number {
  if (o.catchAt < 0 || !(o.catchPull > 0)) return 0;
  const half = Math.max(0.1, g.brain.eyeCatchHalfLifeSec);
  return o.catchPull * Math.pow(0.5, (s.tick - o.catchAt) / TICK_HZ / half);
}

/**
 * How far it sees from the floor now, as a share of the lived span each way: `brain.sightShare` in the dark room, and
 * more for each light that is on (11/22), up to all of it (1: the whole room from anywhere).
 */
export function sightShareNow(s: SimState, me: Critter): number {
  return Math.min(1, me.genome.brain.sightShare + lightWidens(s, me.genome));
}

/** A spot, or (for a caller that holds only a place along the room) a place along it: at no depth. */
export const asSpot = (at: Spot | number): Spot => (typeof at === 'number' ? { x: at } : at);

/**
 * Can it see this spot? From the floor, within a share of the room's width on each side, wider with the lights on
 * (11/22); from up high (the floating platform, the high shelf, the ladder: R1), the whole room. (One rule for pointing,
 * showing a thing and the other critter in view. Attention itself still just dims far things, by the same widening.)
 */
export function inSight(s: SimState, me: Critter, place: Spot | number): boolean {
  if (upHigh(me)) return true;
  const at = asSpot(place);
  // (A share of the stretch it lives in, not of the whole room: R1's wider room didn't make it see further.)
  return apart(at, me.pet) <= sightShareNow(s, me) * livedSpan(s);
}

/**
 * Can it hear the jambox from here? As far as it sees in the dark room (`brain.sightShare`), or anywhere from up high.
 * The lights don't carry music further (11/22): until then hearing was `inSight`.
 */
export function inEarshot(s: SimState, me: Critter, place: Spot | number): boolean {
  if (upHigh(me)) return true;
  const at = asSpot(place);
  return apart(at, me.pet) <= me.genome.brain.sightShare * livedSpan(s);
}

/** The player is showing it this thing: it counts like pointing at it (see `shown` in types.ts). */
export function showThing(me: Critter, cls: number): void {
  me.brain.shown.fill(0);
  me.brain.shown[cls] = 1;
  // (TP: a Snap on this thing stands while you carry it.)
  const snapped = me.brain.drawn === COMES ? me.brain.pointed[cls] : 0;
  me.brain.pointed.fill(0);
  me.brain.pointed[cls] = snapped;
  me.brain.called = 0;
  me.brain.selected = 0;
}

/** How many things it can see right now: things in the room within its sight, not your hand (thirteenth pass). */
export function thingsInView(s: SimState, me: Critter): number {
  const other = otherOf(s, me);
  // (The other critter, in sight, is one more thing to look at: C1a.)
  return s.objects.filter((o) => o.present && o.kind !== 'hand' && inSight(s, me, o)).length + (other && inSight(s, me, other.pet) ? 1 : 0);
}

/**
 * How many times as fast boredom builds right now (thirteenth pass, Rob: faster in a bare view). Seeing
 * `boredomBusyAt` things or more, 1; seeing none, `boredomBareTimes`; a straight line between. Asleep (or dead), 1.
 */
export function boredomPace(s: SimState, me: Critter): number {
  const c = me.genome.chem;
  if (me.pet.asleep || me.pet.dead || c.boredomBusyAt <= 0) return 1;
  const bare = Math.max(0, 1 - thingsInView(s, me) / c.boredomBusyAt);
  return 1 + (c.boredomBareTimes - 1) * bare;
}

/** The bare view's extra boredom, on top of its own build-up: quiet, like the build-up itself. */
export function tickBareView(s: SimState, me: Critter): void {
  const pace = boredomPace(s, me);
  if (pace === 1) return;
  // (Its own build-up, so how hot or cold it is speeds or slows it too: H1.)
  driftDrive(me, BOREDOM, (driftOf('boredom', me.genome.chem.drives.boredom.driftPerSec) * (pace - 1) * climbTimesFor(me, BOREDOM)) / TICK_HZ);
}

/**
 * How much a thing catches its eye right now, before anything it has learned: nearness (up on the platform it sees
 * the whole room); moving, whether it is being moved or moves by itself; what it gives off (its own light, sound, smell
 * and colour: its `senses`); the light of other things falling on it; and what just happened to it (a fresh squeak, a
 * drop, a pop), fading. The page shows it on the strip under the room.
 */
export function visibility(s: SimState, me: Critter, obj: WorldObject): number {
  const b = me.genome.brain;
  const w = me.genome.world;
  // (11/22: the lights widen how far it sees, and its eye's reach with it.)
  const reach = b.proximityRange * (b.sightShare > 0 ? sightShareNow(s, me) / b.sightShare : 1);
  let near = Math.max(0, 1 - apart(obj, me.pet) / reach);
  if (upHigh(me)) near = Math.max(near, w.platformSight);
  const senses = sensesOf(obj.cls);
  // (H2a: a thing whose moving and sound carry only so far, the fountain, gives off nothing beyond that. Being moved
  // still catches the eye.)
  const gives = !senses.within || apart(obj, me.pet) - rimOf(s, obj) <= senses.within(me.genome);
  // (LK: the other critter's moving catches its eye less each time it has seen it set off lately.)
  // (GF: a shuffle bug curled up into a rock moves not at all: it catches no eye by moving.)
  const moved = (rolling(obj) || (senses.moves && gives && !obj.life?.rock) ? b.movementPull : 0) * (obj.kind === 'critter' ? movingCatch(me) : 1);
  let v = b.proximityPull * near + moved + (gives ? givesOffPull(me.genome, senses) : 0);
  v += lightPull(s, me, obj);
  // (GF step B: a loud sound it heard, the doll's squeak among them, catches its eye as much as it was near, fading.)
  const heard = me.pet.heard;
  if (heard && heard.id === obj.id && heard.pull > 0) {
    v += heard.pull * Math.pow(0.5, (s.tick - heard.at) / TICK_HZ / Math.max(0.1, w.squeakHalfLifeSec));
  }
  // Something that just happened to it: dropped, thrown, popped, filled, bounced on, music started (twelfth pass).
  v += catchLeft(s, me.genome, obj);
  // (TU: the other critter catches its eye as much as it likes it. LK: and less as its company tires it.)
  return obj.kind === 'critter' ? v * likedPull(me) * (1 - fedUp(me)) : v;
}

/** How much of its pull the other critter has on its eye, by how much it likes it (TU). */
export function likedPull(me: Critter): number {
  const g = me.genome.social;
  return Math.max(0, Math.min(g.pullMost, (me.social.affinity - g.pullFrom) / Math.max(0.01, g.pullFull - g.pullFrom)));
}

/**
 * Seeing the player's hand is a little company: while it looks at the hand (whatever it is doing), loneliness eases a
 * little, and only while it is lonely. The relief is a reward like any other, so a lonely pet learns to look for the
 * hand; one that isn't lonely gets nothing from it, and attention fatigue moves its eyes on, as with any thing.
 */
export function tickHand(s: SimState, me: Critter, ev: SimEvent[]): void {
  const pet = me.pet;
  if (pet.attention < 0 || CLASSES[pet.attention] !== 'hand' || pet.asleep) return;
  if (!objectOfClass(s, me, pet.attention)) return;
  const w = me.genome.world;
  // (And its fears, at any level, since the twelfth pass. Less while it is angry, more while it is traumatised.)
  applyDriveChanges(s, me, { loneliness: -w.handSeePerSec, fear: -w.handSeePerSec }, lowMods(me).answers / TICK_HZ, 'seeing your hand', ev, { loneliness: w.handComfortAbove });
}

/**
 * Having in its eyes a thing whose comfort is in looking at it (the plant, the lava lamp: its look eases a feeling a
 * second) helps a little even when it isn't stopping to look (Rob, 11/21): while its eyes are on it, awake, doing
 * something else, it gets `brain.seenShare` of what a look gives a second, worn thin the same way. A proper look still
 * gives all of it. (The hand has its own rule, above.) Like any relief it is a reward, so it learns where to look.
 */
export function tickSeen(s: SimState, me: Critter, ev: SimEvent[]): void {
  const pet = me.pet;
  const share = me.genome.brain.seenShare;
  if (!(share > 0) || pet.asleep || pet.attention < 0) return;
  if (VERBS[pet.action] === 'look' && pet.phase === 'act') return;
  const obj = objectOfClass(s, me, pet.attention);
  if (!obj) return;
  const aff = affordanceFor(s, me, 'look', obj);
  if (!aff?.drivesPerSec) return;
  const perSec = felt(me.genome, aff.drivesPerSec, usedTo(me, sourceOf('look', CLASSES[obj.cls], aff)));
  if (perSec) applyDriveChanges(s, me, perSec, share / TICK_HZ, `had the ${CLASSES[obj.cls]} in sight`, ev, aff.floors);
}
