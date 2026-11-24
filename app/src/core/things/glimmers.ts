// Glimmers (thirteenth pass): two things that go together sparkle, and pay a critter that put them together. The doll and
// the bed, the urn and the plant, a thing put down or thrown landing.

import { applyDriveChanges } from '../chemistry.ts';
import { felt } from '../mind.ts';
import type { Critter, GlimmerPair, SimEvent, SimState, WorldObject } from '../types.ts';
import { secToTicks } from '../base.ts';
import { presentKind, setState, together, worldGenome } from '../room.ts';
import { catchEye } from '../sight.ts';
import { water } from './plant.ts';
import { getUsedTo, usedTo } from '../used.ts';
import { brew } from './tea.ts';

/** The pairs whose glimmer pays, in the order the old saves' `glimmer.habit` had them. (The plant and a window only ever hint.) */
export const GLIMMER_PAIRS: readonly GlimmerPair[] = ['doll and bed', 'water and plant'];

/**
 * Two things that go together glimmer (Rob): a sparkle over both for a moment, which catches its eye. When a critter
 * made the pair (`maker`; null when you did) and it does something, it eases that critter's boredom at once (a reward), a
 * little less each time, forgotten slowly.
 */
export function glimmer(s: SimState, maker: Critter | null, pair: GlimmerPair, ids: number[], window: number, pays: boolean, ev: SimEvent[]): void {
  const w = worldGenome(s).world;
  const by = maker ? 'it' : 'you';
  s.glimmer.shows = [...s.glimmer.shows.filter((x) => x.until > s.tick), { ids, window, until: s.tick + secToTicks(w.glimmerSec) }].slice(-6);
  for (const id of ids) {
    const o = s.objects.find((t) => t.id === id);
    if (o) catchEye(s, o, w.glimmerCatch);
  }
  let paid = 0;
  if (maker && pays && GLIMMER_PAIRS.includes(pair) && maker.genome.world.glimmerPay > 0) {
    // (It gets used to each pair's glimmer, the way it gets used to anything: mind.ts.)
    const source = glimmerSource(pair);
    paid = applyDriveChanges(s, maker, felt(maker.genome, { boredom: -maker.genome.world.glimmerPay }, usedTo(maker, source)), 1, 'a glimmer', ev);
    getUsedTo(maker, source);
  }
  ev.push({ type: 'glimmer', tick: s.tick, pair, by, paid, ...(maker ? { who: maker.id } : {}) });
}

/** The doll put down by the bed: it pays once, then not again until the two have been apart a while. */
function dollMeetsBed(s: SimState, maker: Critter | null, doll: WorldObject, ev: SimEvent[]): void {
  const bed = presentKind(s, 'bed');
  if (!bed || !together(s, doll, bed)) return;
  if (!maker) {
    glimmer(s, null, 'doll and bed', [doll.id, bed.id], -1, false, ev);
    return;
  }
  if (!s.glimmer.dollBedArmed) return;
  s.glimmer.dollBedArmed = false;
  s.glimmer.dollBedApartSince = -1;
  glimmer(s, maker, 'doll and bed', [doll.id, bed.id], -1, true, ev);
}

/** A thing was put down (by a critter, `maker`, or by you, null): next to a thing it goes with, it glimmers. */
export function placed(s: SimState, maker: Critter | null, o: WorldObject, ev: SimEvent[]): void {
  if (maker?.pet.dead || !o.present) return;
  if (o.kind === 'doll') dollMeetsBed(s, maker, o, ev);
  else if (o.kind === 'urn') water(s, maker, o, ev);
  // (TE: a part of the plant, put down at hot water.)
  else brew(s, maker, o, ev);
}

/**
 * A thrown thing has come to rest: the urn spills (watering the plant, if it landed by it); the doll may meet the bed.
 * `thrower` is the critter that threw it.
 */
export function landed(s: SimState, thrower: Critter, o: WorldObject, ev: SimEvent[]): void {
  if (o.kind === 'urn') {
    water(s, thrower, o, ev);
    if (s.urn.drinks > 0) {
      s.urn.drinks = 0;
      setState(o, 'empty');
    }
  } else if (o.kind === 'doll') dollMeetsBed(s, thrower, o, ev);
}

/** Glimmers fade, what it got used to is slowly forgotten, and the doll and the bed are ready again once long apart. */
export function tickGlimmer(s: SimState): void {
  const w = worldGenome(s).world;
  const g = s.glimmer;
  if (g.shows.some((x) => x.until <= s.tick)) g.shows = g.shows.filter((x) => x.until > s.tick);
  if (g.dollBedArmed) return;
  const doll = presentKind(s, 'doll');
  const bed = presentKind(s, 'bed');
  if (!doll || !bed) return;
  if (together(s, doll, bed)) g.dollBedApartSince = -1;
  else if (g.dollBedApartSince < 0) g.dollBedApartSince = s.tick;
  else if (s.tick - g.dollBedApartSince >= secToTicks(w.glimmerApartSec)) {
    g.dollBedArmed = true;
    g.dollBedApartSince = -1;
  }
}

/** A glimmer's source, to get used to. */
export function glimmerSource(pair: GlimmerPair): string {
  return `a glimmer: ${pair}`;
}
