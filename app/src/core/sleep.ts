// Going to sleep and waking up: what keeps it from sleeping by itself, a fright or a pat waking it, falling asleep and getting
// up.

import { driftDrive } from './chemistry.ts';
import { lowMods } from './low.ts';
import type { Critter, KindName, SimEvent, SimState, WorldObject } from './types.ts';
import { DRIVES } from './types.ts';
import type { DriveChanges } from './world.ts';
import { sensesOf, windowAt } from './world.ts';
import { apart, depthOf } from './place.ts';
import type { Spot } from './place.ts';
import { asSpot } from './sight.ts';
import { beginAction } from './action.ts';
import { TIREDNESS, WAKE_UP, secToTicks } from './base.ts';
import { letGo } from './movement.ts';
import { affordanceFor } from './things/affordance.ts';
import { soothedAt, wakesWithin } from './things/light.ts';
import { rimOf } from './room.ts';
import { rangeOf } from './overrides.ts';
import { SOUP_SMELL_REACH } from './reach.ts';
import { wokenCranky } from './wanting.ts';

/** A pat while it sleeps: one doesn't wake it, a few in quick succession do (thirteenth pass, Rob). */
export function patWhileAsleep(s: SimState, me: Critter, ev: SimEvent[]): void {
  const b = me.genome.body;
  const since = s.tick - secToTicks(b.patWakeWindowSec);
  const pats = [...me.pet.patsAsleep.filter((t) => t > since), s.tick].slice(-10);
  me.pet.patsAsleep = pats;
  if (b.patsToWake > 0 && pats.length >= b.patsToWake) wakeUp(s, me, ev, 'you');
}

/**
 * Would it go to sleep here by itself (Rob, 11/20)? Not close to a lit candle (SL: `candleWakesWithin`), not
 * within the lit torch's light or the lava lamp's while it is on, not near the jambox while it plays, and not near a window. (Told "sleep", it sleeps anywhere: see `canDo`.)
 */
export function quietForSleep(s: SimState, me: Critter, at: Spot | number): boolean {
  return whyNoSleep(s, me, at) === null;
}

/**
 * What keeps it from going to sleep here by itself, if anything: a thing's light or sound reaching here (its `senses`),
 * or a window.
 */
export function whyNoSleep(s: SimState, me: Critter, atSpot: Spot | number): KindName | 'window' | null {
  const at = asSpot(atSpot);
  const b = me.genome.body;
  if (!(b.sleepNeedsQuiet > 0)) return null;
  for (const o of s.objects) {
    if (!o.present || me.pet.holding === o.id) continue;
    const d = apart(o, at);
    const senses = sensesOf(o.cls);
    const light = senses.light?.(me.genome);
    if (light && d <= wakesWithin(light)) return o.kind;
    const sound = senses.sound?.(me.genome);
    if (sound && d <= sound.keepsAwake) return o.kind;
  }
  return windowAt(s.room, at.x, depthOf(at), b.sleepWindowNear) >= 0 ? 'window' : null;
}

/**
 * Is this spot within a sound that lulls it (H3, Rob 11/22: near the fountain it sleeps more easily)? Along the room, as
 * a sound that keeps it awake is.
 */
export function lulledAt(s: SimState, me: Critter, atSpot: Spot | number): boolean {
  const at = asSpot(atSpot);
  for (const o of s.objects) {
    if (!o.present) continue;
    const lulls = sensesOf(o.cls).sound?.(me.genome).lulls;
    if (lulls && lulls > 0 && apart(o, at) - rimOf(s, o) <= lulls) return true;
    // (HT slice 3: an aroma that lulls, the open datulip's, within its reach: core/aroma.ts's reach.)
    const aroma = sensesOf(o.cls).aroma?.(me.genome);
    if (aroma?.lulls && apart(o, at) <= rangeOf(o.kind, 'smell', aroma.reach ?? SOUP_SMELL_REACH)) return true;
  }
  return false;
}

/** How tired it has to be to go to sleep here (H3): `sleepAbove`, or `lullSleepShare` of it where a sound lulls it. */
export function sleepLine(s: SimState, me: Critter, at: Spot | number): number {
  const b = me.genome.body;
  return lulledAt(s, me, at) ? b.sleepAbove * b.lullSleepShare : b.sleepAbove;
}

/**
 * How much faster sleep eases tiredness here (H3): `lullSleepTimes` where a sound lulls it, or (SL) in the candle's outer
 * glow; else 1. (Both at once count once.)
 */
export function lullTimes(s: SimState, me: Critter): number {
  return lulledAt(s, me, me.pet) || soothedAt(s, me, me.pet) ? me.genome.body.lullSleepTimes : 1;
}

/** A sleep's drive changes with the tiredness it eases `times` as fast (H3: where the fountain lulls it; SL: the candle's glow). */
export function lulled(perSec: DriveChanges, times: number): DriveChanges {
  return times !== 1 && (perSec.tiredness ?? 0) < 0 ? { ...perSec, tiredness: (perSec.tiredness ?? 0) * times } : perSec;
}

/** What the fountain's sound gives a sleeper a second (SL, Rob 11/23: "sleeping by fountain should reduce tiredness and upset faster"). */
export function lullCalm(s: SimState, me: Critter): DriveChanges | undefined {
  const calm = me.genome.world.lullCalmPerSec;
  return calm > 0 && lulledAt(s, me, me.pet) ? { distress: -calm } : undefined;
}

/** A fright wakes it up (thirteenth pass, Rob): tiredness falls by as much as fear rose, quietly (no reward). */
export function frightWakes(me: Critter, rise: number): void {
  if (rise > 0) driftDrive(me, TIREDNESS, -rise * me.genome.world.frightWakes);
}

/**
 * A word said while it sleeps that isn't one it knows for something to do (BT, the 11/22 plan): it stirs and sleeps on,
 * and the word is heard and learned as usual. `wordsToWake` of them inside `wordWakeWindowSec` wake it. Returns whether
 * it woke.
 */
export function wordWhileAsleep(s: SimState, me: Critter, ev: SimEvent[]): boolean {
  const b = me.genome.body;
  const since = s.tick - secToTicks(b.wordWakeWindowSec);
  const words = [...(me.pet.wordsAsleep ?? []).filter((t) => t > since), s.tick].slice(-10);
  me.pet.wordsAsleep = words;
  if (!(b.wordsToWake > 0) || words.length < b.wordsToWake) return false;
  wakeUp(s, me, ev, 'you');
  return true;
}

/**
 * It wakes up: by itself, once it has slept enough, or because the player woke it (stirred it and it chose to get up,
 * or fed it, or pulled the bed from under it). Getting up is the "wake up" action, a stretch the player can name.
 */
export function wakeUp(s: SimState, me: Critter, ev: SimEvent[], by: 'itself' | 'you' | 'other'): void {
  const pet = me.pet;
  if (!pet.asleep) return;
  pet.asleep = false;
  pet.wakeAt = -1;
  pet.patsAsleep = [];
  pet.wordsAsleep = [];
  ev.push({ type: 'sleep', tick: s.tick, asleep: false, by });
  // (FR: woken by anything but itself, it wakes cranky, by how tired it still is.)
  if (by !== 'itself') wokenCranky(me);
  pet.previousAction = pet.action;
  pet.action = WAKE_UP;
  me.brain.redecideAt = -1;
  beginAction(s, me, ev);
}

/** Too hungry to sleep: asleep, it wakes; awake, it won't go to sleep by itself (Rob, 11/21). */
export function tooHungryToSleep(me: Critter): boolean {
  const above = me.genome.body.hungerWakesAbove;
  return above > 0 && me.chem.drives[DRIVES.indexOf('hunger')] > above;
}

/**
 * It drops off. How long it sleeps depends on how tired it is: long enough to sleep its tiredness off, at the rate this
 * spot allows (the bed is best), but never shorter or longer than the genome's limits.
 */
export function fallAsleep(s: SimState, me: Critter, obj: WorldObject | null, ev: SimEvent[]): void {
  const g = me.genome.body;
  // (H3: where the fountain lulls it, it sleeps its tiredness off faster, so for less long.)
  const rate = -(affordanceFor(s, me, 'sleep', obj)?.drivesPerSec?.tiredness ?? 0) * lullTimes(s, me);
  const toSleepOff = me.chem.drives[TIREDNESS] - g.sleepWakeBelow;
  // (Worn out and low, it sleeps longer.)
  const longer = lowMods(me).sleepLonger;
  const lo = Math.min(g.sleepMinSec, g.sleepMaxSec) * longer;
  const hi = Math.max(g.sleepMinSec, g.sleepMaxSec) * longer;
  const sec = rate > 0 ? Math.min(hi, Math.max(lo, toSleepOff / rate)) : hi;
  // Nothing in its mouth while it sleeps (the doll's comfort is for holding it awake).
  if (me.pet.holding >= 0) letGo(s, me, ev);
  me.pet.asleep = true;
  me.pet.wakeAt = s.tick + secToTicks(sec);
  ev.push({ type: 'sleep', tick: s.tick, asleep: true, by: 'itself' });
}
