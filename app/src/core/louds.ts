// The loud things' numbers (GF step B), plain data with no imports, so world.ts can read the gong's too. The rule is core/loud.ts.

/** A loud sound's reach: how far it is heard, how near is very close, and a scale on its effects. */
export interface Loud {
  reach: number;
  close: number;
  strength: number;
}

/**
 * The loud things (GF step B). The squeak and the pop take their fright, perk and eye-catch from the genome as before
 * (`world.squeakFright`, `squeakWakes`, `squeakDrawsEye`, `jackFright`); the gong has its own numbers here.
 * - squeak: heard 80 off, fading (it reached every critter in full before); very close within 20.
 * - pop: heard 60 off by the others (only the one popping it felt it before); very close within 15.
 * - gong (Rob's plan): heard 160 off, the whole Hearth and the near Garden; very close within 15, scared +0.3 there;
 *   tiredness eases up to 0.05 near; a second ring within `againSec` adds nothing; a critter that hits it gets `fun`.
 */
export const LOUDS = {
  squeak: { reach: 80, close: 20, strength: 1 },
  pop: { reach: 60, close: 15, strength: 1 },
  gong: { reach: 160, close: 15, strength: 1, fright: 0.3, perk: 0.05, againSec: 3, fun: 0.1 },
} as const;

/** The gong's (world.ts reads these for its rows). */
export const GONG_LOUD = LOUDS.gong;
export const GONG_FUN = LOUDS.gong.fun;
