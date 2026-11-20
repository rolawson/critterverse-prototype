// The world as data: what each kind of object is and what it gives off when the pet acts on it.
//
// Objects never touch the brain. They only give off drive raisers and drive reducers.
// The chemistry turns those into reward or punishment, and that is what the brain learns from.
// So adding a new object later is a new entry here, not a brain change.

import type { ClassName, DriveName, VerbName, YelpName } from './types.ts';

/** Negative numbers reduce a drive, positive numbers raise it. */
export type DriveChanges = Partial<Record<DriveName, number>>;

export type PhysicalEffect = 'none' | 'consume' | 'roll' | 'kick' | 'nudge';

export interface Affordance {
  /** One-off drive changes at the moment the action lands. */
  drives?: DriveChanges;
  /** Drive changes per second for as long as the action lasts. */
  drivesPerSec?: DriveChanges;
  /**
   * What happens instead when the one-off reducers above had nothing to reduce:
   * eating when full, playing when not bored. This is the cost of pointless effort.
   */
  ifNoRelief?: DriveChanges;
  /** Relief smaller than this counts as "nothing was relieved". Defaults to NO_RELIEF_BELOW. */
  worthwhileAbove?: number;
  physical?: PhysicalEffect;
  /** Plain words for the event log. */
  note: string;
}

export interface ClassDef {
  startX: number;
  /** If the object gets used up, how long until a new one appears. */
  returnsAfterSec: number;
  affordances: Partial<Record<VerbName, Affordance>>;
}

export const CLASS_DEFS: Record<ClassName, ClassDef> = {
  food: {
    startX: 14,
    returnsAfterSec: 6,
    affordances: {
      eat: {
        drives: { hunger: -0.45 },
        // Eating when it is barely hungry gives it a tummy ache, so it learns to wait until it needs to.
        ifNoRelief: { distress: 0.04 },
        worthwhileAbove: 0.2,
        physical: 'consume',
        note: 'ate the food',
      },
      push: { physical: 'nudge', note: 'nudged the food' },
      hit: { physical: 'nudge', note: 'knocked the food' },
    },
  },
  ball: {
    startX: 50,
    returnsAfterSec: 0,
    affordances: {
      push: { drives: { boredom: -0.25 }, ifNoRelief: { tiredness: 0.03 }, physical: 'roll', note: 'rolled the ball' },
      hit: { drives: { boredom: -0.2 }, ifNoRelief: { tiredness: 0.04 }, physical: 'kick', note: 'whacked the ball' },
      eat: { drives: { distress: 0.15 }, note: 'bit the ball (yuck)' },
    },
  },
  bed: {
    startX: 86,
    returnsAfterSec: 0,
    affordances: {
      rest: { drivesPerSec: { tiredness: -0.13, boredom: 0.02 }, note: 'rested on the bed' },
      eat: { drives: { distress: 0.12 }, note: 'chewed the bed (yuck)' },
      hit: { drives: { distress: 0.1 }, note: 'hit the bed (ow)' },
      push: { drives: { tiredness: 0.03 }, note: 'pushed the bed (it did not move)' },
    },
  },
};

export interface VerbDef {
  /** The pet has to be next to the thing first, so it walks over before acting. */
  needsContact: boolean;
  /** What the action does when the object has nothing special to say about it. */
  anywhere?: Affordance;
}

export const VERB_DEFS: Record<VerbName, VerbDef> = {
  wait: { needsContact: false, anywhere: { drives: { boredom: 0.03 }, note: 'stood about' } },
  come: { needsContact: false },
  leave: { needsContact: false },
  push: { needsContact: true },
  hit: { needsContact: true },
  eat: { needsContact: true },
  rest: { needsContact: true, anywhere: { drivesPerSec: { tiredness: -0.03, boredom: 0.02 }, note: 'lay on the floor' } },
  jump: { needsContact: false, anywhere: { drives: { boredom: -0.08 }, ifNoRelief: { tiredness: 0.03 }, note: 'jumped' } },
  look: { needsContact: false, anywhere: { drives: { boredom: -0.04 }, note: 'had a good look' } },
};

/** Speeds the ball gets, in room units per second. */
export const BALL_ROLL_SPEED = 20;
export const BALL_KICK_SPEED = 45;
/** Fraction of its speed the ball keeps each second. */
export const BALL_FRICTION_PER_SEC = 0.35;
export const ROOM_MARGIN = 5;
/** Share of its speed a rolling thing keeps when it bounces off the mat's edge. */
export const BOUNCE_KEEP = 0.7;
/** Below this speed a rolling thing stops. */
export const STOP_SPEED = 1;
/** A nudged thing shifts this far, and never strays further than this from where it belongs. */
export const NUDGE_STEP = 2;
export const NUDGE_LIMIT = 4;
/** Relief at least this big, from something nobody told it to do, counts as looking after itself. */
export const SELF_CARE_RELIEF = 0.2;
/** A heard word or a pointing fainter than this is no longer what is driving it. */
export const HEARD_QUIET = 0.05;
/** Relief smaller than this counts as "nothing was relieved". */
export const NO_RELIEF_BELOW = 0.01;
/** The ball stays on the play mat in the middle of the room, clear of the food and the bed. */
export const MAT_LEFT = 32;
export const MAT_RIGHT = 68;

/** The sound each cry makes before it has a word for it. Shown in the speech bubble, in a different colour from words. */
export const YELP_SOUNDS: Record<YelpName, string> = {
  hurt: 'yelp!',
  delighted: 'wheee!',
};
