// The world as data: what each kind of object is and what it gives off when the pet acts on it.
//
// Objects never touch the brain. They only give off drive raisers and drive reducers.
// The chemistry turns those into reward or punishment, and that is what the brain learns from.
// So adding a new object later is a new entry here, not a brain change.

import type { Genome } from './genome.ts';
import type { ClassName, DriveName, KindName, RoomName, VerbName, WorldObject, YelpName } from './types.ts';
import { CLASSES } from './types.ts';

/** Negative numbers reduce a drive, positive numbers raise it. */
export type DriveChanges = Partial<Record<DriveName, number>>;

/**
 * 'pop': the jack-in-the-box springs open. 'grab': it picks the thing up. 'drop': it puts down what it holds.
 * 'climb': it jumps up onto the platform. 'getDown': it hops down.
 */
export type PhysicalEffect = 'none' | 'consume' | 'roll' | 'kick' | 'nudge' | 'pop' | 'grab' | 'drop' | 'climb' | 'getDown';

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
  /** Plain words for the event log. "{thing}" is filled in with what it was done to. */
  note: string;
}

/**
 * An affordance can read its numbers from the genome (the candle's burn, the jack's fright), so every number that
 * could differ between two pets lives in the genome. Older objects keep their fixed numbers here.
 */
export type AffordanceSource = Affordance | ((g: Genome) => Affordance);

export interface ClassDef {
  /** If the object gets used up, how long until a new one appears. */
  returnsAfterSec: number;
  affordances: Partial<Record<VerbName, AffordanceSource>>;
  /** How much it catches the eye just by being there, like something moving (a flickering flame). From the genome. */
  drawsEye?: (g: Genome) => number;
  /** Anything else it does that isn't one action (holding the doll is a comfort), in plain words, for its info card. */
  extras?: (g: Genome) => string[];
}

export const CLASS_DEFS: Record<ClassName, ClassDef> = {
  food: {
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
    returnsAfterSec: 0,
    affordances: {
      push: { drives: { boredom: -0.25 }, ifNoRelief: { tiredness: 0.03 }, physical: 'roll', note: 'rolled the ball' },
      hit: { drives: { boredom: -0.2 }, ifNoRelief: { tiredness: 0.04 }, physical: 'kick', note: 'whacked the ball' },
      eat: { drives: { distress: 0.15 }, note: 'bit the ball (yuck)' },
    },
  },
  bed: {
    returnsAfterSec: 0,
    affordances: {
      rest: { drivesPerSec: { tiredness: -0.13, boredom: 0.02 }, note: 'rested on the bed' },
      eat: { drives: { distress: 0.12 }, note: 'chewed the bed (yuck)' },
      hit: { drives: { distress: 0.1 }, note: 'hit the bed (ow)' },
      push: { drives: { tiredness: 0.03 }, note: 'pushed the bed (it did not move)' },
    },
  },
  // An unlit candle is harmless: it can be nudged about, and biting it is waxy like biting anything that isn't food.
  candle: {
    returnsAfterSec: 0,
    affordances: {
      push: { physical: 'nudge', note: 'nudged the candle' },
      hit: { physical: 'nudge', note: 'knocked the candle' },
      eat: (g) => ({ drives: { distress: g.world.toyBite }, note: 'bit the candle (waxy, yuck)' }),
    },
  },
  // A lit candle hurts to touch. Nothing special happens in the brain: the flame raises pain, the rise in pain
  // releases punishment, and punishment is what teaches it, as with everything else.
  'lit candle': {
    returnsAfterSec: 0,
    affordances: {
      push: (g) => ({ drives: { pain: g.world.candleBurn }, note: 'touched the lit candle (ow, hot!)' }),
      hit: (g) => ({ drives: { pain: g.world.candleBurn }, note: 'swatted the lit candle (ow, hot!)' }),
      eat: (g) => ({ drives: { pain: g.world.candleBurn }, note: 'bit the lit candle (ow, hot!)' }),
      // It can't be held lit: it burns and it lets go.
      grab: (g) => ({ drives: { pain: g.world.candleBurn }, note: 'grabbed the lit candle (ow, hot!)' }),
      carry: (g) => ({ drives: { pain: g.world.candleBurn }, note: 'grabbed the lit candle (ow, hot!)' }),
    },
    drawsEye: (g) => g.world.flameDrawsEye,
  },
  // Turning the handle (push) or whacking it (hit) makes it pop: a fright that follows what it did.
  jack: {
    returnsAfterSec: 0,
    affordances: {
      push: (g) => ({ drives: { fear: g.world.jackFright }, physical: 'pop', note: 'turned the handle and the jack-in-the-box popped out (eek!)' }),
      hit: (g) => ({ drives: { fear: g.world.jackFright }, physical: 'pop', note: 'whacked the jack-in-the-box and it popped out (eek!)' }),
      eat: (g) => ({ drives: { distress: g.world.toyBite }, note: 'bit the jack-in-the-box (yuck)' }),
      // Picking it up jolts the handle: it pops (and it is not picked up).
      grab: (g) => ({ drives: { fear: g.world.jackFright }, physical: 'pop', note: 'picked up the jack-in-the-box and it popped out (eek!)' }),
      carry: (g) => ({ drives: { fear: g.world.jackFright }, physical: 'pop', note: 'picked up the jack-in-the-box and it popped out (eek!)' }),
    },
  },
  // Once it has popped it is just a toy on a spring until the player shuts it again.
  'open jack': {
    returnsAfterSec: 0,
    affordances: {
      push: { physical: 'none', note: 'boinged the open jack-in-the-box' },
      hit: { physical: 'none', note: 'boinged the open jack-in-the-box' },
      eat: (g) => ({ drives: { distress: g.world.toyBite }, note: 'bit the jack-in-the-box (yuck)' }),
    },
  },
  // The doll: lying down with it is a cuddle, and a cuddle eases loneliness. A comfort it has to find for itself.
  doll: {
    returnsAfterSec: 0,
    affordances: {
      rest: (g) => ({ drivesPerSec: { loneliness: -g.world.dollCuddlePerSec, tiredness: -g.world.dollRestPerSec }, note: 'cuddled the doll' }),
      grab: { physical: 'grab', note: 'picked up the doll for a hug' },
      push: { physical: 'nudge', note: 'nudged the doll' },
      hit: { physical: 'nudge', note: 'bopped the doll' },
      eat: (g) => ({ drives: { distress: g.world.toyBite }, note: 'chewed the doll (yuck)' }),
    },
    extras: (g) => [`holding it: loneliness −${g.world.dollHoldPerSec} a second, for as long as it holds it`],
  },
  // The lava lamp: slow blobs rising and falling. Watching it (the look action) eases boredom while it lasts.
  lamp: {
    returnsAfterSec: 0,
    affordances: {
      look: (g) => ({ drivesPerSec: { boredom: -g.world.lampLookPerSec }, note: 'watched the lava lamp' }),
      push: { physical: 'nudge', note: 'bumped the lava lamp' },
      hit: { physical: 'nudge', note: 'knocked the lava lamp' },
      eat: (g) => ({ drives: { distress: g.world.toyBite }, note: 'licked the lava lamp (yuck)' }),
    },
    drawsEye: (g) => g.world.lampDrawsEye,
  },
  // A low wooden platform: it can jump up onto it (climb) and down again. Up there it can't walk anywhere.
  platform: {
    returnsAfterSec: 0,
    affordances: {
      climb: (g) => ({ drives: { boredom: -g.world.climbFun }, physical: 'climb', note: 'jumped up onto the platform' }),
      push: (g) => ({ drives: { tiredness: g.world.platformPushTire }, note: 'pushed the platform (it did not move)' }),
      hit: (g) => ({ drives: { distress: g.world.platformHitHurt }, note: 'hit the platform (ow)' }),
      eat: (g) => ({ drives: { distress: g.world.toyBite }, note: 'chewed the platform (yuck)' }),
    },
  },
};

/** What a thing in a given state looks like to the pet. */
export interface KindDef {
  /** The state it starts in, and the states it can be in. Empty for things with no state. */
  states: string[];
  classFor: (state: string) => ClassName;
}

export const KIND_DEFS: Record<KindName, KindDef> = {
  food: { states: [], classFor: () => 'food' },
  ball: { states: [], classFor: () => 'ball' },
  bed: { states: [], classFor: () => 'bed' },
  candle: { states: ['out', 'lit'], classFor: (state) => (state === 'lit' ? 'lit candle' : 'candle') },
  jack: { states: ['shut', 'open'], classFor: (state) => (state === 'open' ? 'open jack' : 'jack') },
  doll: { states: [], classFor: () => 'doll' },
  lamp: { states: [], classFor: () => 'lamp' },
  platform: { states: [], classFor: () => 'platform' },
};

export function classIndexFor(kind: KindName, state: string): number {
  return (CLASSES as readonly string[]).indexOf(KIND_DEFS[kind].classFor(state));
}

/** What is in each room, and where. The classic room is the first three things, at the places they always had. */
export const ROOMS: Record<RoomName, { kind: KindName; x: number }[]> = {
  classic: [
    { kind: 'food', x: 14 },
    { kind: 'ball', x: 50 },
    { kind: 'bed', x: 86 },
  ],
  full: [
    { kind: 'food', x: 14 },
    { kind: 'ball', x: 50 },
    { kind: 'bed', x: 86 },
    { kind: 'candle', x: 22 },
    { kind: 'jack', x: 65 },
    { kind: 'doll', x: 6 },
    { kind: 'lamp', x: 30 },
    { kind: 'platform', x: 74 },
  ],
};

/** What the pet doing `verb` to `obj` gives off, with any genome numbers filled in. Null if nothing. */
export function affordanceFor(g: Genome, verb: VerbName, obj: WorldObject | null): Affordance | null {
  const own = obj ? CLASS_DEFS[CLASSES[obj.cls] as ClassName].affordances[verb] : undefined;
  const found = own ?? VERB_DEFS[verb].anywhere ?? null;
  return typeof found === 'function' ? found(g) : found;
}

export interface VerbDef {
  /** The pet has to be next to the thing first, so it walks over before acting. */
  needsContact: boolean;
  /** It can only do this to something it can pick up (and, for drop, only while it holds something). */
  needsGrabbable?: boolean;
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
  grab: { needsContact: true, needsGrabbable: true, anywhere: { physical: 'grab', note: 'picked up the {thing}' } },
  carry: { needsContact: true, needsGrabbable: true, anywhere: { physical: 'grab', note: 'carried the {thing} about' } },
  drop: { needsContact: false, anywhere: { physical: 'drop', note: 'put it down' } },
  climb: { needsContact: true },
  'get down': { needsContact: false, anywhere: { physical: 'getDown', note: 'hopped down from the platform' } },
};

/** Things small enough to pick up and carry. (Not the bed or the lava lamp.) */
export const GRABBABLE: readonly KindName[] = ['food', 'ball', 'candle', 'jack', 'doll'];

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
/** (68 until the ninth pass; brought in so the jack-in-the-box has a place of its own beside the mat.) */
export const MAT_RIGHT = 60;

/** The sound each cry makes before it has a word for it. Shown in the speech bubble, in a different colour from words. */
export const YELP_SOUNDS: Record<YelpName, string> = {
  hurt: 'yelp!',
  delighted: 'wheee!',
};
