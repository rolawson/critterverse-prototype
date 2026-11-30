// What doing a verb to a thing gives, as this critter's body and mood change it (the doll by the bed, the flower).

import type { Critter, SimState, VerbName, WorldObject } from '../types.ts';
import { DRIVES } from '../types.ts';
import type { Affordance } from '../world.ts';
import { LOAF_STATES, affordanceFor as affordanceFrom, classIndexFor } from '../world.ts';
import { dollBeside } from './doll.ts';
import { staleLoaf } from './bread.ts';
import { withOverrides, tempOf } from '../overrides.ts';
import { GIVE, canGive } from '../helping.ts';
import { critterOfBody } from '../others.ts';
import { growsNow } from './fruit.ts';

/** What the verb does to the thing for this critter, with Rob's own numbers from the dashboard's edit mode swapped in last (overrides.ts). */
export function affordanceFor(s: SimState, me: Critter, verb: VerbName, obj: WorldObject | null): Affordance | null {
  return withOverrides(resolveAffordance(s, me, verb, obj), obj?.kind ?? null, obj?.state ?? '', verb);
}

function resolveAffordance(s: SimState, me: Critter, verb: VerbName, obj: WorldObject | null): Affordance | null {
  const a = likeBread(me, byDay(s, affordanceFrom(me.genome, verb, obj, me.pet.squeaksHeard > 0)));
  // (C3b: holding food, not very hungry, a put-down while it looks at the other critter is a gift: it takes it over.)
  if (verb === 'drop' && obj?.kind === 'critter' && canGive(s, me, critterOfBody(s, obj))) return GIVE;
  // Asleep on the bed with the doll beside it (within its reach), it sleeps best of all (thirteenth pass, Rob). The doll
  // just has to be there: you can drag it over.
  if (a && verb === 'sleep' && obj?.kind === 'bed' && a.drivesPerSec && dollBeside(s, me)) {
    // (SL, Rob 11/23: and the doll's comfort too: scared, upset, and lonely once it has heard it squeak, as with the doll
    // alone.)
    const w = me.genome.world;
    const per = a.drivesPerSec;
    return {
      ...a,
      drivesPerSec: {
        ...per,
        tiredness: -w.sleepBedDollPerSec,
        ...(me.pet.squeaksHeard > 0 ? { loneliness: (per.loneliness ?? 0) - w.dollSleepPerSec } : {}),
        fear: Math.min(per.fear ?? 0, -w.dollSleepBravePerSec),
        distress: (per.distress ?? 0) - w.dollSleepCalmPerSec,
      },
      note: 'slept on the bed with the doll',
    };
  }
  // (The jack's pop frightening it less each time was its own rule here until 11/21: getting used to things is the mind's
  // one rule now, in applyEffect.)
  // Eating the flower (thirteenth pass, Rob): while it is low, each feeling it is low in eases a little at once (a
  // reward, so it can learn the flower helps; the rest of the cure follows, quietly). While it is well, it's bitter.
  if (a && verb === 'eat' && a.physical === 'flower') {
    const w = me.genome.world;
    // (TE: picked, it says so, so the two are counted apart.)
    const what = obj?.kind === 'flower' ? 'picked flower' : 'flower';
    const low = DRIVES.filter((_, d) => me.pet.low[d] > 0);
    if (low.length > 0) return { ...a, drives: Object.fromEntries(low.map((d) => [d, -w.flowerBite])), note: `ate the ${what} (it feels better)` };
    return { ...a, drives: { distress: w.flowerBitter }, note: `ate the ${what} (bitter)` };
  }
  // LK: one it doesn't like it never nuzzles. A push is a push away (only while upset: canDo), no company in it.
  if (a && verb === 'push' && obj?.kind === 'critter' && me.social.affinity < me.genome.social.avoidBelow) return { physical: 'shove', note: 'pushed the other critter away' };
  // Soup by how hot it is (H1, TE17; HC): hot is the soup's own row (warm and cosy: medicine, it makes it sleepy, and eases
  // boredom); tepid only fills, with a small calm; cold too, and bores it a little and refreshes it (tiredness down).
  if (a && verb === 'eat' && obj?.kind === 'soup' && a.physical === 'empty') return soupByWarmth(me, obj, a);
  // Water by how warm it is (H2b, TE18): tepid only fills (the row as it is); cold eases tiredness too, warm tires it.
  if (a && verb === 'eat' && obj?.kind === 'urn' && a.physical === 'drink') return waterByWarmth(me, obj, a);
  // Bread by how warm it is (11/22, Rob: "let's add warm bread"): warm, a small comfort; otherwise it just fills.
  if (a && verb === 'eat' && obj?.kind === 'bread' && a.physical === 'bite') return breadByWarmth(me, obj, a);
  return a;
}

/** HT slice 2: by day (the sky's, `growsNow`: always day until slice 5), a thing's `byDay` comes on top of its drives. */
function byDay(s: SimState, a: Affordance | null): Affordance | null {
  if (!a?.byDay || !growsNow(s)) return a;
  const drives: NonNullable<Affordance['drives']> = { ...a.drives };
  for (const [d, v] of Object.entries(a.byDay) as [keyof typeof drives, number][]) drives[d] = (drives[d] ?? 0) + v;
  return { ...a, drives };
}

/**
 * HT slice 3: something eaten like a bite of bread (a corn cob's bite, a brassica leaf): its hunger is the bread's bite's,
 * Rob's own number for it when he set one, times its share (`likeBread`). Its own row can still be set apart by Rob (the
 * overrides come last).
 */
function likeBread(me: Critter, a: Affordance | null): Affordance | null {
  if (!a || a.likeBread === undefined) return a;
  const bread = affordanceFrom(me.genome, 'eat', { kind: 'bread', cls: classIndexFor('bread', LOAF_STATES[0]), state: LOAF_STATES[0] } as WorldObject, false);
  const bite = withOverrides(bread, 'bread', LOAF_STATES[0], 'eat') ?? bread;
  const hunger = (bite?.drives?.hunger ?? 0) * a.likeBread;
  return { ...a, drives: { ...a.drives, hunger } };
}

/** The note a bite of warm bread reports under (11/22). Tepid or cold it is the row's own, "ate a bite of the bread". */
export const BREAD_WARM = 'ate a bite of the warm bread (warm and cosy)';

/** The note a bite of stale bread reports under, at any warmth (FD). */
export const BREAD_STALE = 'ate a bite of the stale bread';

/** A bite of stale bread (FD): a share of what a fresh bite fills, by Rob's own number for that if he set one, and no more. */
function staleBite(me: Critter, obj: WorldObject, a: Affordance): Affordance {
  const share = me.genome.world.breadStaleShare;
  const fresh = withOverrides(a, obj.kind, obj.state, 'eat') ?? a;
  return { ...a, drives: { hunger: (fresh.drives?.hunger ?? 0) * share }, worthwhileAbove: (a.worthwhileAbove ?? 0) * share, note: BREAD_STALE };
}

/** What a bite of the loaf does at its age and warmth (11/22): warm, like hot soup but less (upset and boredom ease). FD: stale, it only fills a little. */
export function breadByWarmth(me: Critter, obj: WorldObject, a: Affordance): Affordance {
  if (staleLoaf(me.genome, obj)) return staleBite(me, obj, a);
  const h = me.genome.heat;
  if (!(typeof obj.temp === 'number' && obj.temp > h.bandHigh)) return a;
  const d = a.drives ?? {};
  return { ...a, drives: { ...d, distress: (d.distress ?? 0) - h.hotBreadCalm, boredom: (d.boredom ?? 0) - h.hotBreadFun }, note: BREAD_WARM };
}

/** The notes the urn's cold and warm water report under (H2b). Tepid is the row's own, "drank the water". */
export const WATER_COLD = 'drank the cold water (refreshing)';
export const WATER_WARM = 'drank the warm water';
/** Cold tea's (TE). Hot or tepid is the row's own, "drank the tea (soothing)". */
export const TEA_COLD = 'drank the cold tea (soothing)';

/** What a drink of water does at its warmth (H2b, TE18). */
export function waterByWarmth(me: Critter, obj: WorldObject, a: Affordance): Affordance {
  const h = me.genome.heat;
  const t = typeof obj.temp === 'number' ? obj.temp : tempOf('fountainWater', h.fountainWater);
  // (TE, Rob 11/23: "cold tea soothes sore a little less but upset and boredom more".)
  if (obj.state === 'tea') {
    const w = me.genome.world;
    return t < h.bandLow ? { ...a, drives: { ...a.drives, pain: -w.teaColdSore, distress: -w.teaColdCalm, boredom: -w.teaColdFun }, note: TEA_COLD } : a;
  }
  if (t < h.bandLow) return { ...a, drives: { ...a.drives, tiredness: -me.genome.world.waterRefresh }, note: WATER_COLD };
  // (Warm, it makes it a little sleepy, as hot soup does: not unpleasant, so unpunished.)
  if (t > h.bandHigh) return { ...a, sleepy: h.waterWarmTires, note: WATER_WARM };
  return a;
}

/** The notes the soup's tepid and cold bowls report under (H1). */
export const SOUP_TEPID = 'ate the tepid soup';
export const SOUP_COLD = 'ate the cold soup (refreshing)';

/** What eating a bowl of soup does at its temperature (H1, TE17). */
export function soupByWarmth(me: Critter, obj: WorldObject, a: Affordance): Affordance {
  const h = me.genome.heat;
  const t = typeof obj.temp === 'number' ? obj.temp : 0.5;
  if (t > h.bandHigh) return a;
  // (HC, Rob 11/23: "hot soup is medicinal". Only hot heals soreness and fear and mends; the rest fill, with a small calm.)
  const plain = { hunger: a.drives?.hunger ?? 0, distress: -h.soupPlainCalm };
  if (t < h.bandLow) return { ...a, drives: { ...plain, boredom: h.soupColdBored, tiredness: -h.soupColdRefresh }, sleepy: 0, mends: 0, note: SOUP_COLD };
  return { ...a, drives: plain, sleepy: 0, mends: 0, note: SOUP_TEPID };
}
