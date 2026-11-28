// Getting used to things (Rob, 11/21: the mind's one rule; see mind.ts): how used it is to a source, one more repeat, and
// forgetting by half every so often.

import { fadePerTick } from './chemistry.ts';
import type { Critter } from './types.ts';
import { USED_MAX } from './base.ts';

/** How used it is to a source right now (0: fresh). */
export function usedTo(me: Critter, source: string): number {
  return me.pet.used[source] ?? 0;
}

/**
 * One more repeat of a source. (The most worn are forgotten first if it ever knows too many.) `by`: how much of a repeat
 * it counts (NP: a bounce on the trampoline, `world.trampolineWears`); 1 for anything else.
 */
export function getUsedTo(me: Critter, source: string, by = 1): void {
  const used = me.pet.used;
  used[source] = (used[source] ?? 0) + by;
  const keys = Object.keys(used);
  if (keys.length > USED_MAX) delete used[keys.reduce((a, b) => (used[a] <= used[b] ? a : b))];
}

/** It forgets by half every `mind.forgetHalfLifeSec`, whatever it does meanwhile. */
export function forgetUsed(me: Critter): void {
  const f = fadePerTick(me.genome.mind.forgetHalfLifeSec);
  const used = me.pet.used;
  for (const k in used) {
    const v = used[k] * f;
    if (v < 1e-3) delete used[k];
    else used[k] = v;
  }
}
