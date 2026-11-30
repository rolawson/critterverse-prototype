// Reach (RS, board 7): how far what a thing gives off carries, and which things are close enough to go together. The
// screen draws from this, nothing in the sim reads it: the same seed gives the same run. Each distance is the one the sim
// itself uses (named beside each), so a drawing ends where the game's effect does.

import { apart } from './place.ts';
import { bowlSpot, fountainRim, livedSpan, presentKind, roomWidth, worldGenome } from './room.ts';
import { CRITTER_EFFECTS, GARDEN_THINGS } from './living/kinds.ts';
import { cauldronHeatShare, heatOf } from './heat.ts';
import { fanTurning } from './things/fan.ts';
import { torchNear } from './things/fire.ts';
import { TEA_PARTS, brewable } from './things/tea.ts';
import { nearRangeOf, rangeOf } from './overrides.ts';
import type { SimState, WorldObject } from './types.ts';
import { TICK_HZ } from './types.ts';
import { sensesOf } from './world.ts';

/** How far a bowl of soup smells, for the drawing (RS). The sim has no smell range (a full bowl catches the eye from anywhere), so this is only the picture's. */
export const SOUP_SMELL_REACH = 25;

/** GF: 'calm', where looking at it comforts (the dayflower in flower, the goldfish in its bowl). */
export type GiveSense = 'sound' | 'smell' | 'light' | 'warmth' | 'cold' | 'wind' | 'calm';

/** What a thing gives off right now, and how far (steps along the room, each way). */
export interface Gives {
  sense: GiveSense;
  /** Where it fades to nothing. */
  range: number;
  /** Out to here it is at its strongest (the music's best distance; 0 for the others). */
  full: number;
  /** A sound's kind (AV): the jambox's music (waves and notes), the fountain's water (soft low waves), the doll's squeak (one burst). */
  tone?: 'music' | 'water' | 'squeak';
  /** (AV) How strong it is now, 0 to 1, where that changes (the cauldron as it warms or cools); missing is 1. */
  share?: number;
  /** (AV) The squeak only: seconds since it squeaked, for the burst. */
  age?: number;
  /** (GF) Where the reach is round, when that isn't the thing's own middle: the goldfish's calm is round its bowl. */
  at?: { x: number; z: number };
}

/** How long the doll's squeak shows, as one burst (AV). The picture's only: the sim's squeak is one moment. */
export const SQUEAK_BURST_SEC = 1.2;

/**
 * What this thing gives off right now that the screen draws: the playing jambox's music, a full soup bowl's smell, the
 * lava lamp's light. Null when it is off, empty or away. (RS's three; `givesOffAll` has every one.)
 * - Music: the sim's `inEarshot`, as far as a critter sees in the dark room (`brain.sightShare` of the lived span; the
 *   widest of the living critters), with its best distance `jamNearRange` (music.ts `hearMusic`).
 * - Light: the light's own `range` (light.ts), with Rob's override.
 */
export function givesOff(s: SimState, o: WorldObject): Gives | null {
  if (o.kind !== 'jambox' && o.kind !== 'lamp' && o.kind !== 'soup') return null;
  return givesOffAll(s, o)[0] ?? null;
}

/** When the doll last squeaked, as a tick (every living critter hears a squeak: commands.ts, effects.ts), or -1. */
function lastSqueak(s: SimState): number {
  let at = -1;
  for (const c of s.critters) if (c.pet.squeakAt > at) at = c.pet.squeakAt;
  return at;
}

/**
 * Everything this thing gives off right now (AV, Rob 11/27: "these help me understand the range of influence"), each to
 * the rules' own distance and only while the rules apply it. Nothing in the sim reads it. Empty when it gives off nothing.
 * - Sound: the jambox's music as `givesOff`; the fountain's water out to `fountainSoundRange` (with Rob's override: where
 *   it makes a critter drowsy and catches its eye, fountain.ts and `senses.within`; its lull, `fountainLullRange`, is
 *   for sleeping by it); the doll's squeak for `SQUEAK_BURST_SEC` after it squeaks, out to the far wall (every living
 *   critter hears a squeak, wherever it is).
 * - Light: any thing whose class gives off light (the glowing lamp, a lit candle, the lit torch), to its `range`.
 * - Warmth and cold: heat.ts `heatOf`, the sim's own (the bed always, a lit candle and the lit torch, the cauldron by its
 *   fire and pot (GH), the turning fan's cold, the ice box's chill while on), to its `range`.
 * - Wind: the turning fan, out to `fanBlowRange` (where it blows out a candle or the torch, fan.ts).
 * - Smell: any thing whose class has an aroma (a full bowl, an overripe fruit, a rose: HT slice 2), to its reach (aroma.ts):
 *   its own, or `SOUP_SMELL_REACH`.
 */
export function givesOffAll(s: SimState, o: WorldObject): Gives[] {
  const out: Gives[] = [];
  if (!o.present) return out;
  const senses = sensesOf(o.cls);
  const g = worldGenome(s);
  if (o.kind === 'jambox' && senses.sound) {
    const share = Math.max(0, ...s.critters.filter((c) => !c.pet.dead).map((c) => c.genome.brain.sightShare));
    out.push({ sense: 'sound', range: share * livedSpan(s), full: nearRangeOf('jambox', g.world.jamNearRange), tone: 'music' });
  } else if (o.kind === 'fountain' && senses.sound) {
    // (GF: counted from its rim, so the Hearth's big fountain reaches as far past its edge as the Room's does.)
    out.push({ sense: 'sound', range: nearRangeOf('fountain', g.world.fountainSoundRange) + fountainRim(s), full: 0, tone: 'water' });
  } else if (o.kind === 'doll') {
    const at = lastSqueak(s);
    const age = at < 0 ? -1 : (s.tick - at) / TICK_HZ;
    if (age >= 0 && age < SQUEAK_BURST_SEC) out.push({ sense: 'sound', range: Math.max(o.x, roomWidth(s) - o.x), full: 0, tone: 'squeak', age });
  }
  const light = senses.light?.(g);
  if (light && light.range > 0) out.push({ sense: 'light', range: light.range, full: 0 });
  const heat = heatOf(g, o, s);
  if (heat && heat.range > 0 && heat.strength !== 0) {
    const share = o.kind === 'cauldron' ? Math.min(1, Math.abs(cauldronHeatShare(g, o, s))) : undefined;
    out.push({ sense: heat.strength > 0 ? 'warmth' : 'cold', range: heat.range, full: 0, ...(share !== undefined ? { share } : {}) });
  }
  if (fanTurning(o) && rangeOf('fan', 'wind', g.world.fanBlowRange) > 0) out.push({ sense: 'wind', range: rangeOf('fan', 'wind', g.world.fanBlowRange), full: 0 });
  // (HT slice 2: an aroma, to its own reach, the one the rule uses: core/aroma.ts.)
  const aroma = senses.aroma?.(g);
  if (aroma) out.push({ sense: 'smell', range: rangeOf(o.kind, 'smell', aroma.reach ?? SOUP_SMELL_REACH), full: 0 });
  // (GF: the dayflower in flower's calm, and the goldfish's (watching it: round its bowl). Looking at either comforts; the
  // reach is how far its sight catches a critter's eye (`CRITTER_EFFECTS.colourSeenWithin`, `fishSeenWithin`).)
  // (HT slice 2: and the rose bush in bloom, a picked rose: flowering plants, looked at. HT slice 3: the datulip, grown.)
  if ((o.kind === 'dayflower' && o.state === 'flower') || (o.kind === 'rosebush' && o.state === 'bloom') || (o.kind === 'rose' && o.state !== 'wilted') || (o.kind === 'datulip' && (o.state === 'closed' || o.state === 'open'))) out.push({ sense: 'calm', range: CRITTER_EFFECTS.colourSeenWithin, full: 0 });
  if (o.kind === 'goldfish' && o.state !== 'dead' && o.life) out.push({ sense: 'calm', range: CRITTER_EFFECTS.fishSeenWithin, full: 0, at: bowlSpot(s) });
  return out;
}

/** Two things close enough that the game does something with them (a hint on the screen, nothing more). */
export type TogetherKind = 'urn and fountain' | 'bowl and cauldron' | 'torch and candle' | 'torch and cauldron' | 'can and fountain';

export interface Together {
  kind: TogetherKind;
  /** The two things' ids: the one that is acted on first (the urn, the bowl, the candle, the cauldron), then the other. */
  a: number;
  b: number;
}

const heldBy = (s: SimState, o: WorldObject): boolean => s.youHold === o.id || s.critters.some((c) => c.pet.holding === o.id);

/**
 * The pairs that are right now close enough to be refilled or lit, by the sim's own tests:
 * - urn and fountain: within `fountainFillRange`, same level, the urn not full, still and in no one's hands (fountain.ts);
 * - bowl and cauldron: within `heat.fillRange`, same level, the bowl empty and in no one's hands (fire.ts);
 * - torch and candle, torch and cauldron: the torch lit and within `heat.lightsWithin`, a candle not held (fire.ts `torchNear`).
 * A handful of fixed pairs, so the work does not grow with the room.
 */
export function togethers(s: SimState): Together[] {
  const out: Together[] = [];
  const w = worldGenome(s).world;
  const h = worldGenome(s).heat;
  const urn = s.objects.find((o) => o.kind === 'urn' && o.present);
  if (urn && !heldBy(s, urn) && urn.vx === 0 && urn.state !== 'tea' && s.urn.drinks < w.urnDrinks) {
    const fountain = s.objects.find((o) => o.kind === 'fountain' && o.present && o.on === urn.on && apart(o, urn) - fountainRim(s) <= w.fountainFillRange);
    if (fountain) out.push({ kind: 'urn and fountain', a: urn.id, b: fountain.id });
  }
  // (GF: the watering can filling by the fountain, as the urn does: living/things.ts, within `can.fillWithin` of its rim.)
  const can = s.garden ? s.objects.find((o) => o.kind === 'can' && o.present && o.state !== 'full') : undefined;
  if (can) {
    const fountain = s.objects.find((o) => o.kind === 'fountain' && o.present && apart(o, can) - fountainRim(s) <= GARDEN_THINGS.can.fillWithin);
    if (fountain) out.push({ kind: 'can and fountain', a: can.id, b: fountain.id });
  }
  const pot = presentKind(s, 'cauldron');
  for (const bowl of s.objects) {
    if (!bowl.present || bowl.kind !== 'soup' || bowl.state !== 'empty' || heldBy(s, bowl)) continue;
    if (pot && pot.on === bowl.on && apart(pot, bowl) <= h.fillRange) out.push({ kind: 'bowl and cauldron', a: bowl.id, b: pot.id });
  }
  const torch = s.objects.find((o) => o.kind === 'torch' && o.present && o.state === 'lit');
  if (torch) {
    for (const o of s.objects) {
      if (!o.present || o.id === torch.id) continue;
      if (o.kind === 'candle' && !heldBy(s, o) && torchNear(s, o)) out.push({ kind: 'torch and candle', a: o.id, b: torch.id });
      else if (o.kind === 'cauldron' && torchNear(s, o)) out.push({ kind: 'torch and cauldron', a: o.id, b: torch.id });
    }
  }
  return out;
}

/** What a thing does something with when it is put near enough (RR, for the picture's rings while you carry it). */
export interface GoesWith {
  /** The other thing's id. */
  id: number;
  /** How near it has to be put, in steps on the floor: the sim's own distance for this pair. */
  range: number;
  /** What then happens. */
  does: 'fills' | 'waters' | 'lights' | 'brews';
}

/**
 * What this thing would do something with if you put it down near enough, right now: each other thing, how near, and
 * what happens. Nothing in the sim reads it. Both ways round: carrying either of a pair lists the other. The thing is in
 * the hand, so it has no level yet and the "same level" tests are left out; `o` itself may be "held", the others may not
 * be in a critter's paws. The tests, by the sim's own:
 * - urn and fountain ('fills'): the urn present, not tea, not full (`s.urn.drinks < urnDrinks`), within `fountainFillRange` (fountain.ts);
 * - urn and plant ('waters'): the urn with water in it (`s.urn.drinks > 0`), not tea, within the body's `reach` (plant.ts `water`, `together` in room.ts);
 * - empty bowl and cauldron ('fills'): within `heat.fillRange` (fire.ts);
 * - a lit torch and an unlit candle or the cauldron ('lights'): within `heat.lightsWithin` (fire.ts `torchNear`);
 * - HT: a candle lantern and a flame that lights it, or a lit one and an unlit candle or lantern ('lights'): the same
 *   distance (things/lantern.ts);
 * - a leaf, a ripe fruit or the flower and a brewable urn ('brews'): within `teaRange` (tea.ts `brew`, `brewable`).
 */
export function goesWith(s: SimState, o: WorldObject): GoesWith[] {
  const out: GoesWith[] = [];
  if (!o.present) return out;
  const g = worldGenome(s);
  const w = g.world;
  const inPaws = (t: WorldObject): boolean => s.critters.some((c) => c.pet.holding === t.id);
  const others = s.objects.filter((t) => t.present && t.id !== o.id);
  const fillable = (u: WorldObject): boolean => u.state !== 'tea' && s.urn.drinks < w.urnDrinks;
  const isPart = (t: WorldObject): boolean => TEA_PARTS.includes(t.kind) && (t.kind !== 'fruit' || t.state === 'ripe');
  // (Every pair is listed whatever the distance now: the picture draws a ring of `range` round the other thing.)
  const list = (t: WorldObject, range: number, does: GoesWith['does']): void => void out.push({ id: t.id, range, does });
  for (const t of others) {
    if (o.kind === 'urn') {
      if (t.kind === 'fountain' && fillable(o)) list(t, w.fountainFillRange + fountainRim(s), 'fills');
      else if (t.kind === 'plant' && o.state !== 'tea' && s.urn.drinks > 0) list(t, g.body.reach, 'waters');
      else if (isPart(t) && brewable(s, o)) list(t, w.teaRange, 'brews');
    } else if (o.kind === 'fountain') {
      if (t.kind === 'urn' && !inPaws(t) && t.vx === 0 && fillable(t)) list(t, w.fountainFillRange + fountainRim(s), 'fills');
      else if (t.kind === 'can' && s.garden && t.state !== 'full') list(t, GARDEN_THINGS.can.fillWithin + fountainRim(s), 'fills');
    } else if (o.kind === 'can') {
      if (t.kind === 'fountain' && s.garden && o.state !== 'full') list(t, GARDEN_THINGS.can.fillWithin + fountainRim(s), 'fills');
    } else if (o.kind === 'plant') {
      if (t.kind === 'urn' && !inPaws(t) && t.state !== 'tea' && s.urn.drinks > 0) list(t, g.body.reach, 'waters');
    } else if (o.kind === 'soup') {
      if (t.kind === 'cauldron' && o.state === 'empty') list(t, g.heat.fillRange, 'fills');
    } else if (o.kind === 'cauldron') {
      if (t.kind === 'soup' && t.state === 'empty' && !inPaws(t)) list(t, g.heat.fillRange, 'fills');
      else if (t.kind === 'torch' && t.state === 'lit') list(t, g.heat.lightsWithin, 'lights');
    } else if (o.kind === 'torch') {
      if (o.state === 'lit' && t.kind === 'candle' && t.state !== 'lit' && !inPaws(t)) list(t, g.heat.lightsWithin, 'lights');
      else if (o.state === 'lit' && t.kind === 'cauldron') list(t, g.heat.lightsWithin, 'lights');
      // (HT: and an unlit candle lantern, wherever it is.)
      else if (o.state === 'lit' && t.kind === 'lantern' && t.state !== 'lit') list(t, g.heat.lightsWithin, 'lights');
    } else if (o.kind === 'candle') {
      if (o.state !== 'lit' && t.kind === 'torch' && t.state === 'lit') list(t, g.heat.lightsWithin, 'lights');
      // (HT: a lit candle lantern lights an unlit candle; a lit candle lights an unlit lantern.)
      else if (o.state !== 'lit' && t.kind === 'lantern' && t.state === 'lit') list(t, g.heat.lightsWithin, 'lights');
      else if (o.state === 'lit' && t.kind === 'lantern' && t.state !== 'lit') list(t, g.heat.lightsWithin, 'lights');
    } else if (o.kind === 'lantern') {
      // (HT: lit, it lights an unlit candle (not in a paw) or lantern; unlit, a flame lights it: things/lantern.ts.)
      const flame = (x: WorldObject): boolean => x.state === 'lit' && (x.kind === 'torch' || x.kind === 'candle' || x.kind === 'lantern');
      if (o.state === 'lit' && ((t.kind === 'candle' && !inPaws(t)) || t.kind === 'lantern') && t.state !== 'lit') list(t, g.heat.lightsWithin, 'lights');
      else if (o.state !== 'lit' && flame(t)) list(t, g.heat.lightsWithin, 'lights');
    } else if (isPart(o)) {
      if (t.kind === 'urn' && brewable(s, t) && !inPaws(t)) list(t, w.teaRange, 'brews');
    }
  }
  return out;
}
