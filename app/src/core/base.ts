// The small things every part of the sim reaches for: names for the numbers it keeps using (a drive, an action, a cry),
// the biggest sizes, and two helpers. No behaviour. Nothing here imports another part of the sim.

import { CLASSES, DRIVES, TICK_HZ, VERBS, WHO, YELPS } from './types.ts';

/** Score shown for a class the pet can't see right now. */
export const HIDDEN_SCORE = -99;

export const LONELINESS = DRIVES.indexOf('loneliness');

export const DISTRESS = DRIVES.indexOf('distress');

export const TIREDNESS = DRIVES.indexOf('tiredness');

export const HUNGER = DRIVES.indexOf('hunger');

export const BOREDOM = DRIVES.indexOf('boredom');

export const FEAR = DRIVES.indexOf('fear');

export const PAIN = DRIVES.indexOf('pain');

export const LEAVE = VERBS.indexOf('leave');

export const WAIT = VERBS.indexOf('wait');
export const COME = VERBS.indexOf('come');
export const LOOK = VERBS.indexOf('look');

export const SLEEP = VERBS.indexOf('sleep');

export const WAKE_UP = VERBS.indexOf('wake up');

export const EAT = VERBS.indexOf('eat');

export const FOOD = CLASSES.indexOf('food');

export const SELF = WHO.indexOf('self');

export const HURT = YELPS.indexOf('hurt');

export const DELIGHTED = YELPS.indexOf('delighted');

export function zeros(n: number): number[] {
  return new Array<number>(n).fill(0);
}

export function secToTicks(sec: number): number {
  return Math.max(1, Math.round(sec * TICK_HZ));
}

/** How many one-minute buckets the jambox keeps of how much it has played. */
export const JAM_MINUTES = 10;

/** No more than two critters for now (Rob, 11/21). */
export const MAX_CRITTERS = 2;

/** How many sources it can be used to at once, and how long a source's name can be (so a broken save can't be huge). */
export const USED_MAX = 200;

export const USED_NAME_MAX = 80;
