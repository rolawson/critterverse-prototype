// Seeded random numbers (the "mulberry32" generator).
// The generator's whole state is one integer kept inside SimState,
// so the same seed and the same player inputs always give the same run,
// and a saved pet carries on exactly where it left off.

export function seedRng(seed: number): number {
  return seed | 0;
}

/** Returns a number from 0 (inclusive) to 1 (exclusive) and advances the state. */
export function nextRandom(holder: { rng: number }): number {
  const a = (holder.rng + 0x6d2b79f5) | 0;
  holder.rng = a;
  let t = Math.imul(a ^ (a >>> 15), a | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** A number from -1 to 1. */
export function nextNoise(holder: { rng: number }): number {
  return nextRandom(holder) * 2 - 1;
}
