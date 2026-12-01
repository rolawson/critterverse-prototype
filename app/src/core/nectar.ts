// Nectar (HT slice 3; research/ht-gp-gw-night.md, "The Garden's plants" and "The fliers"): a shared property, one rule for
// every flowering plant. A plant whose look is in `NECTAR` carries nectar (`Life.nectar`, in sips): a store that refills
// slowly, `refillSec` a sip, up to `most`. It is full when the plant comes into flower, and gone when it stops flowering.
// The bees and the warb sip it (HT slice 4: living/fliers.ts `sipAt`, a sip at a time). A critter never does: it is sized
// for a bee.

import type { ClassName, SimState, WorldObject } from './types.ts';
import { CLASSES } from './types.ts';

export interface Nectar {
  /** The most it holds, in sips. */
  most: number;
  /** Seconds to make one sip again. */
  refillSec: number;
  /** HT slice 4: how high its flower is, where a flier hovers to sip (the mock-up's flower heights, roughly). */
  up: number;
}

/** Each flowering look's nectar (my numbers: a sip is one bee's visit). */
export const NECTAR: Partial<Record<ClassName, Nectar>> = {
  'dayflower in flower': { most: 3, refillSec: 60, up: 24 },
  'brassica in flower': { most: 4, refillSec: 45, up: 9 },
  'rose bush in bloom': { most: 2, refillSec: 120, up: 12 },
  'open datulip': { most: 3, refillSec: 60, up: 10 },
};

/** This thing's nectar, if its look has any (in flower, now). */
export function nectarOf(o: WorldObject): Nectar | undefined {
  return NECTAR[CLASSES[o.cls] as ClassName];
}

/** Every plant's nectar this tick: refilling while in flower (full as it comes into flower), gone once it isn't. */
export function tickNectar(s: SimState, dt: number): void {
  for (const o of s.objects) {
    const l = o.life;
    if (!l || !o.present) continue;
    const n = nectarOf(o);
    if (!n) {
      delete l.nectar;
      continue;
    }
    l.nectar = Math.min(n.most, l.nectar === undefined ? n.most : l.nectar + dt / n.refillSec);
  }
}

/** Sip up to `sips` from a plant (slice 4's bees and warb): what it gave, never more than it has. */
export function sipNectar(o: WorldObject, sips = 1): number {
  const l = o.life;
  if (!l || l.nectar === undefined || !nectarOf(o)) return 0;
  const got = Math.max(0, Math.min(sips, l.nectar));
  l.nectar -= got;
  return got;
}
