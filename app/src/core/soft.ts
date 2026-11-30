// Soft (HT, Rob 11/29: "big leaf is 'soft'"; research/ht-gp-gw-night.md "Rules that cover many things"). One rule for
// every soft thing (the bed, the leaf, the stool: core/softs.ts says which, with their own numbers):
// - a fall onto it doesn't hurt: nothing of the landing lands (no soreness, fright or upset), so nothing is learned from it;
// - bouncing on it never makes a critter sore (a jump's soreness is dropped: world.ts `affordanceFor`).
// Until HT only the bed broke a fall, and then a quarter of it still landed (`world.bedFallShare`, unused since).

import { apart } from './place.ts';
import type { Spot } from './place.ts';
import type { Genome } from './genome.ts';
import type { KindName, SimState, WorldObject } from './types.ts';
import { SEATS, SOFTS, type Rest, type Soft } from './softs.ts';

export { SOFTS, SEATS, SIT, type Soft, type Rest, type Bounce } from './softs.ts';

/** Is this kind soft? */
export function isSoft(kind: KindName): boolean {
  return SOFTS[kind] !== undefined;
}

/** This kind's soft numbers, if it is soft. */
export function softOf(kind: KindName): Soft | undefined {
  return SOFTS[kind];
}

/** The rest a seat or a soft thing gives (HT): the bed's, the leaf's, the stool's, the bench's. */
export function restOf(kind: KindName): Rest | undefined {
  return SOFTS[kind]?.rest ?? SEATS[kind];
}

/**
 * The soft thing a fall landing here lands on, if any: one in the room, standing on the floor, in nobody's hands, whose
 * middle is within its `catch`. (The leaf floats above the floor, so a fall from it onto the floor never lands on it; the
 * rule holds for anything that would.)
 */
export function softUnder(s: SimState, g: Genome, at: Spot): WorldObject | undefined {
  return s.objects.find((o) => {
    const soft = SOFTS[o.kind];
    if (!soft || !o.present || o.on !== -1 || o.id === s.youHold || s.critters.some((c) => c.pet.holding === o.id)) return false;
    return apart(o, at) <= soft.catch(g);
  });
}
