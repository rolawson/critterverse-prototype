// Soft things and seats (HT, Rob 11/29: "big leaf is 'soft'"; research/ht-gp-gw-night.md "Rules that cover many things"),
// plain data with type imports only, so world.ts can build the things' rows from it. The rule is core/soft.ts.
//
// A kind that is soft says so here, with its own numbers: how far from its middle a fall lands on it (`catch`), and, when
// a critter can rest or bounce on it, its rest (tiredness eased a second) and its bounce (boredom and upset eased, and its
// effort, as times a jump). Every soft thing then does the same two things (soft.ts): a fall onto it doesn't hurt, and
// bouncing on it never makes a critter sore. A seat (the bench) is a rest without being soft.

import type { Genome } from './genome.ts';
import type { KindName } from './types.ts';

/** A rest on a seat or a soft thing: tiredness eased a second (above `world.restPaysAbove`, a little boring, as every lie-down). */
export interface Rest {
  perSec: (g: Genome) => number;
}

/** A bounce on a soft thing: boredom and upset eased, and its effort as times a jump (`body.effort`'s jump row). */
export interface Bounce {
  fun: (g: Genome) => number;
  calm: (g: Genome) => number;
  effort: (g: Genome) => number;
}

export interface Soft {
  /** A fall that lands within this many steps of its middle lands on it. */
  catch: (g: Genome) => number;
  rest?: Rest;
  bounce?: Bounce;
  /** It rests and bounces only up on it (the leaf, climbed onto), not from the floor beside it. */
  fromOnTop?: boolean;
}

/**
 * The stool's sit (research/ht-hearth-toys.md): tiredness −0.022 a second, between the floor's 0.015 and the bed's 0.03.
 * The leaf's rest and the bench's are the same sit (Rob's table: "Rest like the stool's sit").
 */
export const SIT: Rest = { perSec: () => 0.022 };

/** The bed's bounce, its own genome numbers (`world.bedJumpFun`, `bedJumpCalm`, `bedJumpEffort`): the leaf's too ("bounce gently like the bed"). */
export const BED_BOUNCE: Bounce = { fun: (g) => g.world.bedJumpFun, calm: (g) => g.world.bedJumpCalm, effort: (g) => g.world.bedJumpEffort };

/** The stool's bounce: boredom −0.35 (half the trampoline's 0.7, more than the bed's 0.2), upset −0.1, the bed's effort. */
export const STOOL_BOUNCE: Bounce = { fun: () => 0.35, calm: () => 0.1, effort: (g) => g.world.bedJumpEffort };

/**
 * The soft kinds. The bed keeps its own rest, sleep and bounce rows (world.ts); the numbers here are those. The leaf is
 * the floating platform: a fall onto it lands anywhere on its top (`PLATFORM_HALF_WIDTH`, 14: a test checks they match).
 * The stool: anywhere over its cap (`WHIMSY_HALF.stool`, 5).
 */
export const SOFTS: Partial<Record<KindName, Soft>> = {
  bed: { catch: (g) => g.world.bedCatch, rest: { perSec: (g) => g.world.bedRestPerSec }, bounce: BED_BOUNCE },
  platform: { catch: () => 14, rest: SIT, bounce: BED_BOUNCE, fromOnTop: true },
  stool: { catch: () => 5, rest: SIT, bounce: STOOL_BOUNCE },
};

/** The seats that aren't soft (HT): the potting bench, wood, a rest and no bounce. */
export const SEATS: Partial<Record<KindName, Rest>> = { bench: SIT };
