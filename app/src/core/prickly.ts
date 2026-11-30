// Prickly (HT slice 2, Rob 11/29: the rose bush; research/ht-gp-gw-night.md, "The Garden's plants"). One rule for every
// prickly thing: touching it (a push, a swat, a bite) hurts, as much as a fall (`world.fallHurt`), and the hurt starts a
// Caution as any hurt does (caution.ts), so it keeps away from it for a while. A kind that is prickly says so here; the
// rule is world.ts `affordanceFor`. Picking a rose off the bush is not touching the bush.

import type { Genome } from './genome.ts';
import type { KindName } from './types.ts';

export interface Prickly {
  /** How sore a touch makes it. */
  hurt: (g: Genome) => number;
}

export const PRICKLY: Partial<Record<KindName, Prickly>> = {
  rosebush: { hurt: (g) => g.world.fallHurt },
};

/** Is this kind prickly? */
export function isPrickly(kind: KindName): boolean {
  return PRICKLY[kind] !== undefined;
}
