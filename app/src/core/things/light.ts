// Light (twelfth and thirteenth passes): the lava lamp's switch, the candle's glow, what a thing's light does to a thing it
// falls on, and how light spoils rest.

import { apart } from '../place.ts';
import type { Spot } from '../place.ts';
import { driftChanges } from '../chemistry.ts';
import type { Genome } from '../genome.ts';
import type { Critter, SimEvent, SimState, WorldObject } from '../types.ts';
import { CLASSES, TICK_HZ } from '../types.ts';
import type { Affordance, Light } from '../world.ts';
import { sensesOf } from '../world.ts';
import { lightRangeOf, nearbyChanges } from '../overrides.ts';
import { setState, upHigh, worldGenome } from '../room.ts';
import { catchEye } from '../sight.ts';

/**
 * How much the lights that are on widen what every critter sees from the floor (Rob, 11/22: "lit torch, candle and lamp
 * should also increase the overall visibility of the room"): each light that is on adds its `widens`, as a share of the
 * lived span each way. A light in a critter's paws or out of the room (in the ice box) counts for nothing.
 */
export function lightWidens(s: SimState, g: Genome): number {
  let more = 0;
  for (const o of s.objects) {
    // (Asked every tick for every thing in view, so only the classes that give off light are looked into.)
    if (!givesLight(o.cls) || !o.present || s.critters.some((c) => c.pet.holding === o.id)) continue;
    more += sensesOf(o.cls).light?.(g).widens ?? 0;
  }
  return more;
}

/** Which classes give off light at all (their `senses.light`), worked out once. */
let LIGHT_CLASSES: boolean[] | null = null;
function givesLight(cls: number): boolean {
  if (!LIGHT_CLASSES) LIGHT_CLASSES = CLASSES.map((_, c) => !!sensesOf(c).light);
  return LIGHT_CLASSES[cls] === true;
}

/**
 * Light spoils rest and sleep (thirteenth pass, Rob): within any thing's light (the lava lamp while it is on, a lit
 * candle close by: its `senses`), tiredness eases at only that light's share of the rate. (Where two lights overlap, the stronger one
 * counts.) 1 when nothing spoils it.
 */
export function restShare(s: SimState, me: Critter): number {
  let share = 1;
  for (const c of s.objects) {
    if (!c.present || me.pet.holding === c.id) continue;
    const light = sensesOf(c.cls).light?.(me.genome);
    if (light && apart(c, me.pet) <= wakesWithin(light)) share = Math.min(share, light.restShare);
  }
  return share;
}

/** How near a light keeps it awake and spoils its rest (SL): all of it, or only `wakes` steps (the candle's). */
export function wakesWithin(light: Light): number {
  return light.wakes !== undefined ? Math.min(light.wakes, light.range) : light.range;
}

/** Is this spot where a light soothes (SL): in its light, but past where it keeps it awake (the candle's outer glow)? */
export function soothedAt(s: SimState, me: Critter, at: Spot): boolean {
  if (upHigh(me)) return false;
  return s.objects.some((c) => {
    if (!c.present || me.pet.holding === c.id) return false;
    const light = sensesOf(c.cls).light?.(me.genome);
    const d = apart(c, at);
    // (HT: a light that never wakes, the starfly jar's (`wakes` below 0), doesn't soothe a sleep either.)
    return !!light && light.wakes !== undefined && light.wakes >= 0 && d > wakesWithin(light) && d <= light.range;
  });
}

/**
 * How much the light falling on a thing catches the eye: any other thing's light that reaches it (a lit candle's, the
 * lava lamp's while on: their `senses`), the nearer the more. Where two lights overlap, the stronger counts.
 */
export function lightPull(s: SimState, me: Critter, obj: WorldObject): number {
  let pull = 0;
  for (const c of s.objects) {
    if (c === obj || !c.present) continue;
    const light = sensesOf(c.cls).light?.(me.genome);
    if (light && light.range > 0) pull = Math.max(pull, light.lights * Math.max(0, 1 - apart(c, obj) / light.range));
  }
  return pull;
}

/** A rest's or a sleep's drive changes a second, with the tiredness it eases spoiled by any light it lies in. */
export function spoiled(s: SimState, me: Critter, perSec: NonNullable<Affordance['drivesPerSec']>): NonNullable<Affordance['drivesPerSec']> {
  const share = restShare(s, me);
  return share < 1 && (perSec.tiredness ?? 0) < 0 ? { ...perSec, tiredness: (perSec.tiredness ?? 0) * share } : perSec;
}

/**
 * The lava lamp is switched on or off (thirteenth pass, Rob), by you or by the critter pushing or hitting it. On, its
 * blobs start, which catches the eye (fading); no fun of its own: the fun is in watching it. Off, nothing.
 */
export function switchLamp(s: SimState, o: WorldObject, by: 'you' | 'it', ev: SimEvent[]): void {
  setState(o, o.state === 'on' ? 'off' : 'on');
  if (o.state === 'on') catchEye(s, o, worldGenome(s).world.lampOnCatch);
  ev.push({ type: 'toggled', tick: s.tick, kind: o.kind, state: o.state, by });
}

/**
 * A lit candle (SL, Rob 11/23; until then its whole glow made it drowsy): close to the flame it perks up (tiredness down,
 * unrewarded, so it isn't drawn to the flame by it); farther out in its glow it soothes: tired, scared and upset ease a
 * little, quietly. (HT: a lit candle lantern's glow is the same, the candle's light rules and Rob's numbers on them.)
 */
export function tickCandle(s: SimState, me: Critter): void {
  const w = me.genome.world;
  for (const c of s.objects) {
    if (!c.present || (c.kind !== 'candle' && c.kind !== 'lantern') || c.state !== 'lit' || me.pet.holding === c.id) continue;
    // (Up on the platform, the high shelf or the ladder it is above the glow.)
    if (upHigh(me)) continue;
    const d = apart(c, me.pet);
    // (Asleep that close, it doesn't perk up: its sleep just eases it less, `restShare`.)
    if (d <= w.candleWakesWithin) { if (!me.pet.asleep) driftChanges(me, nearbyChanges('flame', { tiredness: -w.candlePerkPerSec }), 1 / TICK_HZ); }
    else if (d <= lightRangeOf('candle', w.candleLightRange)) {
      driftChanges(me, nearbyChanges('glow', { tiredness: -w.candleRestPerSec, fear: -w.candleGlowBravePerSec, distress: -w.candleGlowCalmPerSec }), 1 / TICK_HZ);
    }
  }
}
