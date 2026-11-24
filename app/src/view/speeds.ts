// The speeds the menu cycles through (SC): half, one, two, four times. It starts at one.

export const SPEEDS = [0.5, 1, 2, 4] as const;
export const START_SPEED_INDEX = 1;

/** The next index in the cycle, back to the first after the last. */
export function nextSpeedIndex(i: number): number {
  return (i + 1) % SPEEDS.length;
}

/** How a speed reads on the button: ".5×", "1×". */
export function speedLabel(x: number): string {
  return `${x < 1 ? String(x).replace(/^0/, '') : x}×`;
}

/** What a screen reader says for it. */
export function speedSpoken(x: number): string {
  return `Speed, now ${x === 0.5 ? 'half' : `${x} times`}`;
}
