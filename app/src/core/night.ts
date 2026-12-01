// The night switch (HT slice 5, Rob 11/29: "the day/night cycle and effect on critters stays out for now. just the toggle
// and object effects"): the sun-and-moon button turns `SimState.night` on and off, saved with the world. It is yours alone,
// like the harm dial: no critter presses it. It changes no critter's feelings or sleep. What reads it (things/fruit.ts
// `growsNow` and `nightNow`): most plants pause and the datulip grows and opens (living/plants.ts, crops.ts); the bees and
// the warb go home (kinds.ts instincts); the dayflower's by-day upset stops (things/affordance.ts `byDay`); the starflies
// come out and glow, and a starfly in a jar stays there till day (living/starflies.ts). The plants' spot cache asks again
// at once when it turns (living/plants.ts `spotHas`).

import type { SimState } from './types.ts';

/** Set night (true) or day (false). */
export function setNight(s: SimState, on: boolean): void {
  s.night = on;
}
