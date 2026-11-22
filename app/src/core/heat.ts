// Hot and cold (H1, 11/21; Rob's TE1 to TE6, on HQ's defaults; the numbers are the genome's `heat`).
//
// Heat is a sense: a thing that gives off heat (its `senses.heat`) warms the air around it, less the further away, along
// the room and in height. Each critter's body drifts slowly toward the air where it stands; exercise and hot food warm it,
// cold food cools it. Inside the comfortable band (the middle third) its temperature changes nothing. Outside it, Rob's
// table speeds or slows how fast each feeling climbs by itself, up to ×1.5 or ×0.5 at the very ends. It never kills by
// itself (TE4). Food and drink carry their own temperature and drift toward the air where they stand.
//
// A thing's temperature shows (X1): that is its trait (TR1), hot or cold, which a word can be about (language.ts).

import type { Genome } from './genome.ts';
import type { Critter, DriveName, SimState, WorldObject } from './types.ts';
import { DRIVES, TICK_HZ, TRAITS } from './types.ts';
import { sensesOf } from './world.ts';
import { heightOf, worldGenome } from './room.ts';

export const HOT = TRAITS.indexOf('hot');
export const COLD = TRAITS.indexOf('cold');

/** The middle of the bar: neither hot nor cold. */
export const MIDDLE = 0.5;

/**
 * How high a thing's heat comes from: where it sits, or (in a critter's paws) at the critter's height. The lit torch can
 * never be held, so a held thing here is the candle, which can't be held lit either; kept for safety.
 */
function heightOfThing(s: SimState, o: WorldObject): number {
  const holder = s.critters.find((c) => c.pet.holding === o.id);
  return holder ? holder.pet.up : heightOf(s, o);
}

/**
 * The air where this spot is (TE5): the room's own, plus what each thing that gives off heat adds there, by its strength,
 * less the further away (along the room and in height), nothing at its range. Not clamped: right by a fire the air is
 * hotter than any body can get. `skip` is a thing whose own heat doesn't count (a bowl isn't warmed by itself).
 */
export function airAt(s: SimState, g: Genome, x: number, up: number, skip = -1): number {
  let air = g.heat.roomAir;
  for (const o of s.objects) {
    if (!o.present || o.id === skip) continue;
    const heat = sensesOf(o.cls).heat?.(g);
    if (!heat || !(heat.range > 0)) continue;
    const d = Math.hypot(o.x - x, heightOfThing(s, o) - up);
    if (d < heat.range) air += heat.strength * (1 - d / heat.range);
  }
  return air;
}

/** The air where this critter stands. */
export function airFor(s: SimState, me: Critter): number {
  return airAt(s, me.genome, me.pet.x, me.pet.up);
}

/** Move a temperature toward a target, at no more than `perSec` a second (full speed while the gap is `fullGap` or more). */
function toward(temp: number, target: number, perSec: number, fullGap: number): number {
  const gap = target - temp;
  const speed = perSec * Math.min(1, Math.abs(gap) / Math.max(1e-6, fullGap));
  const step = Math.sign(gap) * Math.min(Math.abs(gap), speed / TICK_HZ);
  return clampTemp(temp + step);
}

export function clampTemp(t: number): number {
  return !(t > 0) ? 0 : t > 1 ? 1 : t;
}

/**
 * One tick of its body's temperature (TE2, TE5): toward the air where it stands, slowly (a quarter of the slowest
 * feeling's own climb, at most). Exercise and food warm it where they happen (`warmBy`).
 */
export function tickBodyHeat(s: SimState, me: Critter): void {
  const h = me.genome.heat;
  if (typeof me.pet.temp !== 'number' || !Number.isFinite(me.pet.temp)) me.pet.temp = MIDDLE;
  me.pet.temp = toward(me.pet.temp, airFor(s, me), h.bodyPerSec, h.bodyFullGap);
}

/** Its body warms by this much (cools, if negative): exercise, food. */
export function warmBy(me: Critter, amount: number): void {
  if (!Number.isFinite(amount) || amount === 0) return;
  me.pet.temp = clampTemp((me.pet.temp ?? MIDDLE) + amount);
}

/** Eating something this warm moves its body this much (TE6): hot food warms it, cold food cools it. */
export function foodHeat(g: Genome, foodTemp: number): number {
  return (foodTemp - MIDDLE) * g.heat.foodWarms;
}

/**
 * How far past the comfortable band a temperature is, toward an end: +1 at the hot end, -1 at the cold end, 0 inside the
 * band, a straight line between.
 */
export function pastBand(g: Genome, temp: number): number {
  const { bandLow, bandHigh } = g.heat;
  if (temp > bandHigh) return Math.min(1, (temp - bandHigh) / Math.max(1e-6, 1 - bandHigh));
  if (temp < bandLow) return -Math.min(1, (bandLow - temp) / Math.max(1e-6, bandLow));
  return 0;
}

/**
 * Rob's table (TE3): how many times as fast this feeling climbs by itself at this temperature. 1 inside the band; at the
 * hot end 1 + `endTimes` for a feeling that climbs faster when hot (tiredness, upset, soreness, fear) and 1 − `endTimes`
 * for one that climbs slower (hunger, boredom, loneliness); the other way round at the cold end.
 */
export function climbTimes(g: Genome, temp: number, drive: DriveName): number {
  const past = pastBand(g, temp);
  if (past === 0) return 1;
  return Math.max(0, 1 + g.heat.endTimes * past * (g.heat.climbs[drive] ?? 0));
}

/** The same, by drive index, for this critter now. */
export function climbTimesFor(me: Critter, drive: number): number {
  return climbTimes(me.genome, me.pet.temp ?? MIDDLE, DRIVES[drive]);
}

/** Is it hot (`HOT`), cold (`COLD`) or neither (-1)? Past the comfortable band's edge. */
export function tempTrait(g: Genome, temp: number): number {
  if (temp > g.heat.bandHigh) return HOT;
  if (temp < g.heat.bandLow) return COLD;
  return -1;
}

/** Its body is hot or cold (or neither, -1): the face, the card and "spot hot" go by this. */
export function bodyTrait(me: Critter): number {
  return tempTrait(me.genome, me.pet.temp ?? MIDDLE);
}

/**
 * How plainly it feels hot or cold right now, 0 to 1 (for a word: TR4): nothing inside the band, all of it `feelRamp`
 * past its edge.
 */
export function bodyStrength(me: Critter, trait: number): number {
  const h = me.genome.heat;
  const t = me.pet.temp ?? MIDDLE;
  const past = trait === HOT ? t - h.bandHigh : trait === COLD ? h.bandLow - t : 0;
  if (!(past > 0)) return 0;
  return Math.min(1, past / Math.max(1e-6, h.feelRamp));
}

/**
 * The trait a thing shows (TR1, X1): `HOT`, `COLD` or -1 for neither. A lit torch, cauldron or candle is hot (a flame);
 * the unlit cauldron holds cold soup (frost on it); a full bowl is as warm as its soup, and (H2b) the urn as its water;
 * anything else shows nothing.
 */
export function traitOf(s: SimState, o: WorldObject): number {
  const g = worldGenome(s);
  if (o.kind === 'torch' || o.kind === 'candle') return o.state === 'lit' ? HOT : -1;
  if (o.kind === 'cauldron') return o.state === 'lit' ? HOT : COLD;
  if (o.kind === 'soup') return o.state === 'full' && typeof o.temp === 'number' ? tempTrait(g, o.temp) : -1;
  // (H2b, TE18: the urn's water, as warm as it is: steam over warm water, frost on cold.)
  if (o.kind === 'urn') return o.state === 'full' && typeof o.temp === 'number' ? tempTrait(g, o.temp) : -1;
  return -1;
}

/**
 * Food and drink drift toward the air where they stand (TE6): the gap halves every `foodHalfLifeSec`, so a hot bowl is
 * tepid in about 2 minutes, unless it stands by a fire. (A thing in a critter's paws is at its height.)
 */
export function tickFoodHeat(s: SimState): void {
  const g = worldGenome(s);
  const keep = Math.pow(0.5, 1 / (Math.max(0.1, g.heat.foodHalfLifeSec) * TICK_HZ));
  for (const o of s.objects) {
    if (!o.present || typeof o.temp !== 'number') continue;
    if (!Number.isFinite(o.temp)) o.temp = MIDDLE;
    const air = Math.min(1, Math.max(0, airAt(s, g, o.x, heightOfThing(s, o), o.id)));
    o.temp = clampTemp(air + (o.temp - air) * keep);
  }
}
