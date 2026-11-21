// What doing a verb to a thing gives, as this critter's body and mood change it (the doll by the bed, the flower).

import type { Critter, SimState, VerbName, WorldObject } from '../types.ts';
import { DRIVES } from '../types.ts';
import type { Affordance } from '../world.ts';
import { affordanceFor as affordanceFrom } from '../world.ts';
import { dollBeside } from './doll.ts';

export function affordanceFor(s: SimState, me: Critter, verb: VerbName, obj: WorldObject | null): Affordance | null {
  const a = affordanceFrom(me.genome, verb, obj, me.pet.squeaksHeard > 0);
  // Asleep on the bed with the doll beside it (within its reach), it sleeps best of all (thirteenth pass, Rob). The doll
  // just has to be there: you can drag it over.
  if (a && verb === 'sleep' && obj?.kind === 'bed' && a.drivesPerSec && dollBeside(s, me)) {
    return { ...a, drivesPerSec: { ...a.drivesPerSec, tiredness: -me.genome.world.sleepBedDollPerSec }, note: 'slept on the bed with the doll' };
  }
  // (The jack's pop frightening it less each time was its own rule here until 11/21: getting used to things is the mind's
  // one rule now, in applyEffect.)
  // Eating the flower (thirteenth pass, Rob): while it is low, each feeling it is low in eases a little at once (a
  // reward, so it can learn the flower helps; the rest of the cure follows, quietly). While it is well, it's bitter.
  if (a && verb === 'eat' && a.physical === 'flower') {
    const w = me.genome.world;
    const low = DRIVES.filter((_, d) => me.pet.low[d] > 0);
    if (low.length > 0) return { ...a, drives: Object.fromEntries(low.map((d) => [d, -w.flowerBite])), note: 'ate the flower (it feels better)' };
    return { ...a, drives: { distress: w.flowerBitter }, note: 'ate the flower (bitter)' };
  }
  return a;
}
