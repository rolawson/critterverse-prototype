// Sweet (HT slice 4, Rob 11/29: "sweet foods generally ease a little less hunger, a little more upset, and a little more
// tired"; research/ht-gp-gw-night.md, "Rules that cover many things"). One rule for every sweet food: eaten, it eases
// hunger `hungerShare` of a bite of bread (Rob's own number for the bread when he set one: things/affordance.ts
// `likeBread`), and upset and tiredness a little besides. Honey (from the honey jar) is the first; ice cream later. Fruit,
// the sweet melon among them, is not a sweet. A kind that is sweet says so in `SWEETS`; the rule is `sweetEat`.

import type { Genome } from './genome.ts';
import type { KindName } from './types.ts';
import type { Affordance } from './world.ts';

/** A sweet's eat, against a bite of bread: this share of its hunger, and this much upset and tiredness eased. */
export const SWEET = { hungerShare: 0.8, calm: 0.06, rest: 0.05 } as const;

/** The sweet kinds: the honey jar (a honey eaten from it). */
export const SWEETS: readonly KindName[] = ['honeyjar'];

export function isSweetKind(kind: KindName): boolean {
  return SWEETS.includes(kind);
}

/**
 * A sweet eaten (the one rule): hunger a bread bite's times `hungerShare` (the genome's bread bite stands in until
 * things/affordance.ts swaps in Rob's), upset −`calm`, tiredness −`rest`. Not worth it barely hungry: the bread's line.
 */
export function sweetEat(physical: NonNullable<Affordance['physical']>, note: string): (g: Genome) => Affordance {
  return (g) => ({
    drives: { hunger: -g.world.breadBiteFill * SWEET.hungerShare, distress: -SWEET.calm, tiredness: -SWEET.rest },
    likeBread: SWEET.hungerShare,
    ifNoRelief: { distress: g.world.tummyAche },
    worthwhileAbove: (0.2 / 3) * SWEET.hungerShare,
    physical,
    note,
  });
}
