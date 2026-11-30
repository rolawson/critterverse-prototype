// Hot and cold (H1, 11/21; Rob's TE1 to TE6, on HQ's defaults; the numbers are the genome's `heat`).
//
// Heat is a sense: a thing that gives off heat (its `senses.heat`) warms the air around it, less the further away, along
// the room and in height. Each critter's body drifts slowly toward the air where it stands; exercise and hot food warm it,
// cold food cools it. Inside the comfortable band (the middle third) its temperature changes nothing. Outside it, Rob's
// table speeds or slows how fast each feeling climbs by itself, up to ×1.5 or ×0.5 at the very ends. It never kills by
// itself (TE4). Food and drink carry their own temperature and drift toward the air where they stand.
//
// A thing's temperature shows (X1): that is its trait (TR1), hot or cold, which a word can be about (language.ts).

import { apart, depthOf } from './place.ts';
import type { Genome } from './genome.ts';
import type { Critter, DriveName, SimState, WorldObject } from './types.ts';
import { CLASSES, DRIVES, TICK_HZ, TRAITS, VERBS } from './types.ts';
import type { Heat } from './world.ts';
import { FLOOR, sensesOf } from './world.ts';
import { heightOf, onHighFloor, worldGenome } from './room.ts';
import { tempOf } from './overrides.ts';
import { fireLeft } from './things/fire.ts';

export const HOT = TRAITS.indexOf('hot');
export const COLD = TRAITS.indexOf('cold');

const LIT_CAULDRON = CLASSES.indexOf('lit cauldron');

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
 * The cauldron's warmth (11/22): 0 cold to 1 at its hottest, tepid in the middle (HC, 11/23). A room from before it had
 * one is as its fire is: lit, full; out, tepid.
 */
export function cauldronWarmth(o: WorldObject): number {
  return typeof o.warmth === 'number' && Number.isFinite(o.warmth) ? Math.min(1, Math.max(0, o.warmth)) : o.state === 'lit' ? 1 : MIDDLE;
}

/** The warmth a cauldron left alone settles at (HC): its soup as warm as the room's air, neither hot nor cold. */
export function potRest(g: Genome): number {
  const h = g.heat;
  const cold = tempOf('coldSoup', h.coldSoup);
  return Math.min(1, Math.max(0, (tempOf('roomAir', h.roomAir) - cold) / Math.max(1e-6, tempOf('hotSoup', h.hotSoup) - cold)));
}

/** How far from the room's warmth a cauldron is: 1 at its hottest, 0 as warm as the room, -1 at its coldest (HC). */
export function potHeat(g: Genome, o: WorldObject): number {
  const w = cauldronWarmth(o);
  const rest = potRest(g);
  return w >= rest ? (w - rest) / Math.max(1e-6, 1 - rest) : (w - rest) / Math.max(1e-6, rest);
}

/** The soup this cauldron fills a bowl with now (11/22): from cold soup to hot soup, by its warmth (H1: by its fire). */
export function cauldronSoup(s: SimState, o: WorldObject): number {
  const h = worldGenome(s).heat;
  const cold = tempOf('coldSoup', h.coldSoup);
  return cold + (tempOf('hotSoup', h.hotSoup) - cold) * cauldronWarmth(o);
}

/**
 * How much of the lit cauldron's heat its fire gives off now (GH, Rob 11/29: "being near the fire should increase hot"):
 * 0 while it is out; lit, 1 when fresh and down to `fireEmbers` as embers, by how much fire is left (fire.ts `fireLeft`).
 * Without a room to read the fire's clock from, a lit fire is full.
 */
export function fireShare(g: Genome, o: WorldObject, s?: SimState): number {
  if (o.kind !== 'cauldron' || o.state !== 'lit') return 0;
  const left = s ? fireLeft(s, o) : 1;
  if (!(left > 0)) return 0;
  const embers = Math.min(1, Math.max(0, g.heat.fireEmbers));
  return embers + (1 - embers) * Math.min(1, left);
}

/**
 * How much of the lit cauldron's heat the whole cauldron gives off now, -1 to 1 (GH): its fire's (`fireShare`) or, if
 * more, the pot's own leftover warmth at `potWarmShare` of it (so it stops warming the air soon after the fire goes out);
 * a pot the fan has chilled cools the air by its whole cold, as before (HC).
 */
export function cauldronHeatShare(g: Genome, o: WorldObject, s?: SimState): number {
  const fire = fireShare(g, o, s);
  const w = potHeat(g, o);
  return w < 0 ? fire + w : Math.max(fire, w * g.heat.potWarmShare);
}

/**
 * The heat a thing gives off now: its senses' (by its class), but the cauldron's by its fire and its pot (GH,
 * `cauldronHeatShare`): lit or not, the lit cauldron's heat (Rob's `Cauldron|heat|strength` and `range`) times that share.
 * The ice box cools the air only while it is on. Pass the room so the fire's burn-down counts.
 */
export function heatOf(g: Genome, o: WorldObject, s?: SimState): Heat | undefined {
  if (o.kind === 'cauldron') {
    const k = cauldronHeatShare(g, o, s);
    const lit = sensesOf(LIT_CAULDRON).heat?.(g);
    return lit && k !== 0 ? { ...lit, strength: lit.strength * k } : undefined;
  }
  if (o.kind === 'icebox' && o.state !== 'on') return undefined;
  return sensesOf(o.cls).heat?.(g);
}

/** The heat of the cauldron's fire alone (GH): the lit cauldron's, times `fireShare`. None while it is out. */
function fireHeatOf(s: SimState, g: Genome, o: WorldObject): Heat | undefined {
  const share = fireShare(g, o, s);
  if (!(share > 0)) return undefined;
  const lit = sensesOf(LIT_CAULDRON).heat?.(g);
  return lit ? { ...lit, strength: lit.strength * share } : undefined;
}

/**
 * What the things that give off heat add to the air at this spot: by each one's strength, less the further away (along
 * the room and in height), nothing at its range. `skip` is a thing whose own heat doesn't count (a bowl isn't warmed by
 * itself).
 */
export function warmthAt(s: SimState, g: Genome, x: number, up: number, skip = -1, z = 0): number {
  return heatAround(s, x, up, skip, z, (o) => heatOf(g, o, s));
}

/** What the cauldrons' fires alone add to the air at this spot (GH): the heat that warms a body by them faster. */
export function fireWarmthAt(s: SimState, g: Genome, x: number, up: number, z = 0): number {
  return heatAround(s, x, up, -1, z, (o) => (o.kind === 'cauldron' ? fireHeatOf(s, g, o) : undefined));
}

function heatAround(s: SimState, x: number, up: number, skip: number, z: number, heatOfThing: (o: WorldObject) => Heat | undefined): number {
  let warmth = 0;
  for (const o of s.objects) {
    if (!o.present || o.id === skip) continue;
    const heat = heatOfThing(o);
    if (!heat || !(heat.range > 0)) continue;
    const dz = depthOf(o) - z;
    const d = dz === 0 ? Math.hypot(o.x - x, heightOfThing(s, o) - up) : Math.hypot(o.x - x, dz, heightOfThing(s, o) - up);
    if (d < heat.range) warmth += heat.strength * (1 - d / heat.range);
  }
  return warmth;
}

/**
 * The air where this spot is (TE5): the room's own, plus what each thing that gives off heat adds there (`warmthAt`).
 * Not clamped: right by a fire the air is hotter than any body can get.
 */
export function airAt(s: SimState, g: Genome, x: number, up: number, skip = -1, z = 0): number {
  return tempOf('roomAir', g.heat.roomAir) + warmthAt(s, g, x, up, skip, z);
}

/** Resting or asleep on the bed (11/22): its blanket. On the floor, within the bed's warmth. */
export function onBed(s: SimState, me: Critter): boolean {
  const verb = VERBS[me.pet.action];
  const lying = me.pet.asleep || ((verb === 'rest' || verb === 'sleep') && me.pet.phase === 'act');
  // (HH: or up on a high floor with an area, the Hearth's deck, by a bed up there: the bed on its own level.)
  if (!lying || (me.pet.perch !== FLOOR && !onHighFloor(s, me))) return false;
  const range = me.genome.heat.bedRange;
  return s.objects.some((o) => o.present && o.kind === 'bed' && o.on === me.pet.perch && apart(o, me.pet) <= range);
}

/**
 * How much a warm thing is warming it right now, 0 to 1 (11/22): the heat its things add where it stands, and the bed's
 * blanket while it lies on it, as a share of `warmFull`.
 */
export function warmedBy(s: SimState, me: Critter): number {
  const h = me.genome.heat;
  const warmth = Math.max(0, warmthAt(s, me.genome, me.pet.x, me.pet.up, -1, depthOf(me.pet))) + (onBed(s, me) ? h.bedBlanket : 0);
  return Math.min(1, warmth / Math.max(1e-6, h.warmFull));
}

/** How much a cold thing (the fan, a chilled pot) is cooling it right now, 0 to 1 (HC): as `warmedBy`, the other way. */
export function cooledBy(s: SimState, me: Critter): number {
  const cold = Math.max(0, -warmthAt(s, me.genome, me.pet.x, me.pet.up, -1, depthOf(me.pet)));
  return Math.min(1, cold / Math.max(1e-6, me.genome.heat.warmFull));
}

/** The air where this critter stands. */
export function airFor(s: SimState, me: Critter): number {
  return airAt(s, me.genome, me.pet.x, me.pet.up, -1, depthOf(me.pet));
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
 * One tick of its body's temperature (TE2, TE5): toward the air where it stands, slowly (half the slowest feeling's own
 * climb, at most). Exercise and food warm it where they happen (`warmBy`). And (11/22, Rob's warming
 * things) a cold body in a warm thing's heat, or lying on the bed, warms faster, up to the middle (`warmPerSec`).
 */
export function tickBodyHeat(s: SimState, me: Critter): void {
  const h = me.genome.heat;
  if (typeof me.pet.temp !== 'number' || !Number.isFinite(me.pet.temp)) me.pet.temp = MIDDLE;
  const air = airFor(s, me);
  me.pet.temp = toward(me.pet.temp, air, h.bodyPerSec, h.bodyFullGap);
  // (The blanket keeps it as warm as the middle even where the air is cooler; a fire's warmth only up to its air.)
  const blanket = onBed(s, me);
  const upTo = blanket ? h.warmUpTo : Math.min(air, h.warmUpTo);
  if (me.pet.temp < upTo && h.warmPerSec > 0) {
    const share = warmedBy(s, me);
    if (share > 0) me.pet.temp = toward(me.pet.temp, upTo, h.warmPerSec * share, h.bodyFullGap);
  }
  // (HC, Rob 11/23: "fan should be great at cooling down". A hot body in a cold thing's cold cools as fast, to the middle.)
  const downTo = Math.max(air, h.warmUpTo);
  if (me.pet.temp > downTo && h.warmPerSec > 0) {
    const share = cooledBy(s, me);
    if (share > 0) me.pet.temp = toward(me.pet.temp, downTo, h.warmPerSec * share, h.bodyFullGap);
  }
  // (GH, Rob 11/29: "being near the fire should increase hot". By the cauldron's lit fire it warms `fireWarmsPerSec` a
  // second faster at full (`warmFull` of the fire's heat where it stands; less, the less), up to the air there: so one
  // lingering at the ring's edge goes hot within a minute. Away from it, it cools back at the plain pace.)
  if (me.pet.temp < air && h.fireWarmsPerSec > 0) {
    const fire = fireWarmthAt(s, me.genome, me.pet.x, me.pet.up, depthOf(me.pet));
    const share = Math.min(1, fire / Math.max(1e-6, h.warmFull));
    if (share > 0) me.pet.temp = toward(me.pet.temp, air, h.fireWarmsPerSec * share, h.bodyFullGap);
  }
}

/** Its body warms by this much (cools, if negative): exercise, food. */
export function warmBy(me: Critter, amount: number): void {
  if (!Number.isFinite(amount) || amount === 0) return;
  me.pet.temp = clampTemp((me.pet.temp ?? MIDDLE) + amount);
}

/** GF: how warm the fountain's water is (its own, with Rob's override if he set one). */
export function fountainWaterTemp(g: Genome): number {
  return tempOf('fountainWater', g.heat.fountainWater);
}

/** Eating something this warm moves its body this much (TE6): hot food warms it, cold food cools it, tepid does nothing (HC). */
export function foodHeat(g: Genome, foodTemp: number): number {
  if (foodTemp >= g.heat.bandLow && foodTemp <= g.heat.bandHigh) return 0;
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
 * a hot cauldron steams and one the fan has chilled has frost on it; a full bowl is as warm as its soup, and (H2b) the urn as its water;
 * anything else shows nothing.
 */
export function traitOf(s: SimState, o: WorldObject): number {
  const g = worldGenome(s);
  if (o.kind === 'torch' || o.kind === 'candle') return o.state === 'lit' ? HOT : -1;
  // (11/22: the cauldron by its own warmth, as the soup it would fill: steam while hot, frost while cold, neither between.)
  if (o.kind === 'cauldron') return tempTrait(g, cauldronSoup(s, o));
  // (11/22: warm bread. A loaf from before it had a temperature is the room's.)
  if (o.kind === 'bread') return typeof o.temp === 'number' ? tempTrait(g, o.temp) : -1;
  if (o.kind === 'soup') return o.state === 'full' && typeof o.temp === 'number' ? tempTrait(g, o.temp) : -1;
  // (H2b, TE18: the urn's water, as warm as it is: steam over warm water, frost on cold.)
  if (o.kind === 'urn') return o.state !== 'empty' && typeof o.temp === 'number' ? tempTrait(g, o.temp) : -1;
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
    const air = Math.min(1, Math.max(0, airAt(s, g, o.x, heightOfThing(s, o), o.id, depthOf(o))));
    o.temp = clampTemp(air + (o.temp - air) * keep);
  }
}
