// The lanterns' numbers (HT, Rob 11/29), plain data with no imports, so world.ts can read them. The rules are
// core/things/lantern.ts. A candle lantern's light is the lit candle's (the genome's `world.candle*`): only the starfly
// jar has numbers of its own.

/**
 * A starfly jar's glow, with a starfly in it at night (slice 5 switches it on; research/ht-gp-gw-night.md: "about half
 * the candle's calming, none of its waking"): within `range` steps fear eases `fearPerSec` a second (the candle's glow
 * eases 0.004); it widens the view `widens` (the candle's 0.1); its glow draws the eye `glowShare` of a flame's. It never
 * keeps a critter awake, never spoils a rest, and never burns.
 */
export const JAR_LIGHT = { range: 20, fearPerSec: 0.002, widens: 0.05, glowShare: 0.5 } as const;
