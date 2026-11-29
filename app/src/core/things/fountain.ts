// The fountain (H2a, 11/21; Rob's W3, on its defaults). Water that spills and splashes, always on (it can't be switched
// off for now). It fills the water urn put by it with tepid water, from empty to full in about `fountainFillSec`. It is
// something to watch and hear too: in senses terms it moves by itself and makes a sound. Watching it eases boredom, like
// the lava lamp (its `look`, in world.ts); its sound makes it a little sleepy, like the candle's glow (here). Both wear
// thin as it gets used to them: the look by the mind's one rule, as every look does, and the sound as one more go of
// "the fountain's sound" for every `fountainUsedEverySec` it hears it. Its sound doesn't keep it from sleeping.

import { apart } from '../place.ts';
import { driftChanges } from '../chemistry.ts';
import { nearRangeOf, nearbyChanges, tempOf } from '../overrides.ts';
import { freshness } from '../mind.ts';
import type { Critter, SimEvent, SimState } from '../types.ts';
import { TICK_HZ } from '../types.ts';
import { secToTicks } from '../base.ts';
import { fountainRim, setState, worldGenome } from '../room.ts';
import { catchEye } from '../sight.ts';
import { getUsedTo, usedTo } from '../used.ts';

/** What it gets used to, hearing the fountain: one source, however near. */
export const FOUNTAIN_SOUND = 'the fountain\'s sound';

/**
 * The fountain fills the urn standing by it (within `fountainFillRange` steps of its rim, GF: room.ts `fountainRim`, on the same level, not in anyone's paws or
 * your hand): a drink every `fountainFillSec / urnDrinks` seconds until it is full. Full, it catches the eye.
 */
export function tickFountain(s: SimState, ev: SimEvent[]): void {
  const w = worldGenome(s).world;
  const urn = s.objects.find((o) => o.kind === 'urn');
  if (!urn) return;
  const fountain = s.objects.find((o) => o.kind === 'fountain' && o.present && o.on === urn.on && apart(o, urn) - fountainRim(s) <= w.fountainFillRange);
  // (HC, Rob 11/23: in your hand, held by it, it fills sooner, and a full urn gone warm is swapped for fresh.)
  const yours = s.youHold === urn.id;
  const held = s.critters.some((c) => !c.pet.dead && c.pet.holding === urn.id);
  const water = tempOf('fountainWater', worldGenome(s).heat.fountainWater);
  const full = s.urn.drinks >= w.urnDrinks;
  const stale = yours && full && typeof urn.temp === 'number' && Math.abs(urn.temp - water) > 0.15;
  // (TE: tea stays tea; the fountain adds nothing to it.)
  if (!fountain || !urn.present || urn.state === 'tea' || held || urn.vx !== 0 || (full && !stale)) {
    if (s.fountain && s.fountain.fillSec !== 0) s.fountain.fillSec = 0;
    return;
  }
  s.fountain ??= { fillSec: 0 };
  s.fountain.fillSec += 1 / TICK_HZ;
  const perDrink = yours ? worldGenome(s).heat.heldFillSec / (stale ? 1 : Math.max(1, w.urnDrinks)) : w.fountainFillSec / Math.max(1, w.urnDrinks);
  // (Whole ticks, so a drink lands on the same tick every run.)
  if (s.fountain.fillSec + 1e-9 < perDrink) return;
  s.fountain.fillSec = 0;
  if (stale) {
    urn.temp = water;
    catchEye(s, urn, w.fillCatch);
    ev.push({ type: 'urnFilled', tick: s.tick });
    return;
  }
  // (H2b, TE18: the fountain's water, mixed with what is in the urn already.)
  const had = s.urn.drinks;
  urn.temp = had > 0 && typeof urn.temp === 'number' ? (urn.temp * had + water) / (had + 1) : water;
  s.urn.drinks = Math.min(w.urnDrinks, s.urn.drinks + 1);
  if (urn.state === 'empty') setState(urn, 'full');
  if (s.urn.drinks >= w.urnDrinks) {
    catchEye(s, urn, w.fillCatch);
    ev.push({ type: 'urnFilled', tick: s.tick });
  }
}

/**
 * Its sound, for one critter: within `fountainSoundRange` steps and awake, a little sleepy (quiet, like the candle's glow),
 * less as it gets used to it.
 */
export function tickFountainSound(s: SimState, me: Critter): void {
  if (me.pet.asleep || me.pet.dead) return;
  const w = me.genome.world;
  const near = s.objects.some((o) => o.kind === 'fountain' && o.present && apart(o, me.pet) - fountainRim(s) <= nearRangeOf('fountain', w.fountainSoundRange));
  if (!near) return;
  const f = freshness(me.genome, usedTo(me, FOUNTAIN_SOUND));
  driftChanges(me, nearbyChanges('fountain', { tiredness: w.fountainDrowsyPerSec }), f / TICK_HZ);
  const every = Math.max(1, secToTicks(w.fountainUsedEverySec));
  if (s.tick % every === 0) getUsedTo(me, FOUNTAIN_SOUND);
}
