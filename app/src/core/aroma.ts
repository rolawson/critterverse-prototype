// Aroma (HT slice 2; research/ht-gp-gw-night.md, "Rules that cover many things"): a shared property, one rule for every
// thing that has one (world.ts `Senses.aroma` says which, with its numbers). A smell that reaches: it catches the eye
// (`pull`, as smells always did: world.ts `givesOffPull`), and within its reach it eases or raises a feeling `perSec` a
// second, quietly (a drift, as the starfly jar's glow: nothing is learned from it). The reach is the page's
// `<Thing>|smell|range` when Rob sets one, else the aroma's own `reach`, else `SOUP_SMELL_REACH`: the drawing's and the
// rule's are the same number. Where two aromas reach it, the stronger counts, feeling by feeling. The soup's and the
// overripe fruit's aromas only catch the eye; the rose's eases upset (kinds.ts `CRITTER_EFFECTS.roseScent`).

import type { Critter, SimState } from './types.ts';
import { DRIVES, TICK_HZ } from './types.ts';
import type { DriveChanges } from './world.ts';
import { sensesOf } from './world.ts';
import { worldGenome } from './room.ts';
import { apart } from './place.ts';
import { rangeOf } from './overrides.ts';
import { driftChanges } from './chemistry.ts';
import { SOUP_SMELL_REACH } from './reach.ts';

/** What the aromas within reach do to this critter this tick (one it carries too). */
export function tickAroma(s: SimState, me: Critter): void {
  const g = worldGenome(s);
  const strongest: Record<string, number> = {};
  for (const o of s.objects) {
    if (!o.present) continue;
    const a = sensesOf(o.cls).aroma?.(g);
    if (!a?.perSec) continue;
    if (apart(o, me.pet) > rangeOf(o.kind, 'smell', a.reach ?? SOUP_SMELL_REACH)) continue;
    for (const [d, v] of Object.entries(a.perSec)) if (v && Math.abs(v) > Math.abs(strongest[d] ?? 0)) strongest[d] = v;
  }
  const changes: DriveChanges = {};
  for (const d of DRIVES) if (strongest[d]) changes[d] = strongest[d];
  if (Object.keys(changes).length) driftChanges(me, changes, 1 / TICK_HZ);
}
