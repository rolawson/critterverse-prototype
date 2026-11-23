// The harm dial (roadmap pass HD; Rob, 11/23: "critters dying is fine, critters dying too quickly is not"). One setting for
// how much of every rise of a feeling lands: its own build-up, what hurts or frightens it, and what being low does to it.
// 1 is the game's own numbers. At 0.75, hunger builds at 75% and a fall from the high shelf is 75% as sore.
//
// What it doesn't touch: anything that eases a feeling (food, a pat, sleep), the low and death lines, the death clock, and
// how much a hurt teaches (chemistry.ts: the punishment released stays as it is at 1).
//
// It is a setting of the game, not a gene, so it reaches every critter a player already has. Like Rob's effect numbers
// (overrides.ts), only the game's entry (view/main.ts), `npm run measure` and the dashboard's build set it. The tests never
// do, so they run at 1. Light on purpose: no imports.

/** The game's own setting: how much of every rise lands (11/23, Rob's go). */
export const HARM = 0.75;
/** The dial's name in effects.json, where the dashboard's edit mode saves Rob's own setting if it isn't `HARM`. */
export const HARM_KEY = 'Harm dial';
export const HARM_MIN = 0.25;
export const HARM_MAX = 1.5;

let dial = 1;

/** Set the dial. Anything that isn't a number from `HARM_MIN` to `HARM_MAX` leaves the game's own numbers (1). */
export function setHarmDial(value: number): void {
  dial = Number.isFinite(value) && value >= HARM_MIN && value <= HARM_MAX ? value : 1;
}

/** How much of every rise lands now. */
export const harmDial = (): number => dial;

/** The dial in a map of Rob's effect numbers (effects.json): his own, or the game's. */
export function harmFrom(map: Readonly<Record<string, number>>): number {
  const v = map[HARM_KEY];
  return typeof v === 'number' && Number.isFinite(v) && v >= HARM_MIN && v <= HARM_MAX ? v : HARM;
}
