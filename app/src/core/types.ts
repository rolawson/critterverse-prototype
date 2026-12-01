// Shared shapes for the simulation core.
// Everything in SimState is plain data (numbers, strings, arrays, objects),
// so the whole pet can be saved with JSON.stringify and loaded with JSON.parse.

import type { Genome } from './genome.ts';
import type { PieceName, Structure } from './world.ts';
import type { FaceTable } from './faces.ts';

/**
 * The rooms a pet can be born into. "classic" is the first three things; "full" is the room the page uses; "roam" is the
 * roaming room (RR), the full room's things over a floor with depth, which the 3D page uses; "hearth" is its successor
 * (HH), the fire-ring courtyard, with a bedroom deck for its up-high level.
 */
export type RoomName = 'classic' | 'full' | 'roam' | 'hearth';

/** The simulation advances in fixed steps: 10 per simulated second. */
export const TICK_HZ = 10;

/**
 * The classic room is a line from 0 to 100; the full room (the page's) is twice as wide since the tenth pass. See
 * ROOMS in world.ts. The view decides how to draw it.
 */

/**
 * Drives are chemicals. Each one is a level from 0 (absent) to 1 (overwhelming).
 * New ones are only ever added at the end: a save is upgraded by matching names (see `upgradeLayout` in sim.ts).
 * Pain (a lit candle) and fear (the jack-in-the-box) came in the ninth pass.
 */
export const DRIVES = ['hunger', 'tiredness', 'boredom', 'loneliness', 'distress', 'pain', 'fear'] as const;
export type DriveName = (typeof DRIVES)[number];

/**
 * The pet sees kinds of thing, not individual things. One attention cell per kind.
 * A thing with a state the pet can see looks like a different kind in each state: a lit candle is not the same sight
 * as an unlit one, and a jack-in-the-box that has popped open is not the same as a shut one. So it can learn to
 * leave one alone and not the other. Only ever added to at the end (saves are upgraded by name).
 */
export const CLASSES = [
  'food', 'ball', 'bed', 'candle', 'lit candle', 'jack', 'open jack', 'doll', 'lamp', 'trampoline', 'hand', 'platform', 'soup', 'empty bowl', 'jambox', 'playing jambox',
  // Thirteenth pass: the plant (sprout to bud, then in flower) and the glass urn (with water, or empty).
  'plant', 'plant in flower', 'water', 'empty urn',
  // Thirteenth pass, section 12: the lava lamp switched on ('lamp' is the lamp switched off).
  'glowing lamp',
  // C1a: the other critter (at most two in a room, so "the other" is one thing it can look at, come to, nuzzle or swat).
  'critter',
  // H1: the torch (on a wall spot, or anywhere Rob puts it) and the cauldron, each unlit or lit.
  'torch', 'lit torch', 'cauldron', 'lit cauldron',
  // H2a: the bread box (one class whether a loaf is out or not: it can't see inside), the fountain and the ice box. The
  // loaf is 'food' to it, as the apple is, so a word for the apple carries over to the bread.
  'bread box', 'fountain', 'ice box',
  // H2b: the plant's fruit, fallen and ripe, and the same fruit gone overripe (a different sight, so it can learn "no"
  // for the one and still eat the other).
  'fruit', 'overripe fruit',
  // H3 (11/22): the fan bot, still, and with its propellers turning (on, or flying along the room).
  'fan bot', 'turning fan bot',
  // TE (11/24): a leaf pulled off the plant, the flower picked off it, and the urn with tea in it.
  'leaf', 'picked flower', 'tea',
  // GA (11/28): the Garden's plants and what they give: the tomato plant, its tomatoes (unripe, ripe, overripe), the
  // dayflower (growing, and in flower), its picked flower, its seed head, a seed; the watering can, the basket, a pot
  // (empty, and with a dayflower in it).
  'tomato plant', 'unripe tomato', 'tomato', 'overripe tomato', 'dayflower', 'dayflower in flower', 'dayflower bloom', 'seed head', 'seed',
  'watering can', 'garden basket', 'flower pot', 'potted dayflower',
  // GB (11/28): the first animals: the goldfish, the shuffle bug, an egg, and the bugs' mound.
  'goldfish', 'shuffle bug', 'egg', 'mound',
  // GF (11/29): the fence's gate, standing open, and shut (shut or locked look the same to it: the latch is up out of its
  // reach and its sight).
  'gate', 'shut gate',
  // GF step B (11/29): the gong, a loud thing (core/loud.ts).
  'gong',
  // HT (11/29): the mushroom stool and the potting bench (seats: core/soft.ts), the candle lantern (out, and lit) and the
  // starfly jar (empty, and glowing with a starfly in it: slice 5).
  'stool', 'bench', 'lantern', 'lit lantern', 'jar', 'glowing jar',
  // HT slice 2 (11/30): the sweet melon's vine and its melon (small, whole, cracked open, overripe), the apple tree and its
  // apples (unripe, ripe, overripe), the rose bush (in bud, in bloom), a picked rose (fresh, wilted) and a potted rose.
  'melon vine', 'small melon', 'melon', 'cracked melon', 'overripe melon',
  'apple tree', 'unripe apple', 'apple', 'overripe apple',
  'rose bush', 'rose bush in bloom', 'rose', 'wilted rose', 'potted rose',
  // HT slice 3 (11/30): the corn stalk and its cob, the brassica (with leaves, bare, in flower) and its head, the datulip
  // (in bud, a closed tulip by day, an open trumpet at night).
  'corn stalk', 'corn cob', 'brassica', 'bare brassica', 'brassica in flower', 'brassica head', 'datulip bud', 'datulip', 'open datulip',
  // HT slice 4 (11/30): the hive, the spotted bee, the humming warb, the honey jar (with honey in it, or empty) and the warb
  // feeder (core/living/fliers.ts).
  'beehive', 'spotted bee', 'humming warb', 'honey jar', 'empty honey jar', 'warb feeder',
  // HT slice 5 (11/30): the starfly (core/living/starflies.ts).
  'starfly',
] as const;
export type ClassName = (typeof CLASSES)[number];

/**
 * The things the pet can do. One decision cell per verb. Added to at the end (saves are upgraded by name); a verb taken
 * out is listed in RETIRED below. grab, carry and drop came in the ninth pass; sleep and wake up in the tenth; climb and
 * descend in the eleventh, with the floating platform; throw in the twelfth. (The ninth pass's platform had climb and "get down"; the tenth
 * took them out; the eleventh brought climb back and renamed "get down" to descend: see RENAMED.) Some can only be done in some situations
 * (drop needs something held, wake up needs it asleep), and the pet never picks one it can't do (see `canDo` in
 * sim.ts), so more of them don't make guessing slower.
 */
export const VERBS = ['wait', 'come', 'leave', 'push', 'hit', 'eat', 'rest', 'jump', 'look', 'grab', 'carry', 'drop', 'sleep', 'wake up', 'climb', 'descend', 'throw'] as const;
export type VerbName = (typeof VERBS)[number];

/** Who a word can be about. Only the pet itself for now. (The owner's hand is a thing it sees, in CLASSES.) */
export const WHO = ['self'] as const;
export type WhoName = (typeof WHO)[number];

/** What each drive is called when the pet feels it: "spot hungry". Same words the player is taught to use. */
export const FEELINGS: Record<DriveName, string> = {
  hunger: 'hungry',
  tiredness: 'tired',
  boredom: 'bored',
  loneliness: 'lonely',
  distress: 'upset',
  pain: 'sore',
  fear: 'scared',
};

/**
 * Things about the pet itself that it can perceive, each an input cell of the decision layer: holding something, and
 * (since the tenth pass) being asleep, and (eleventh) being up high ('on platform': any high place). Added to at the end;
 * one taken out is listed in RETIRED. FL added being by an edge up there, and which high place it is up on, so that a
 * fall's lesson sticks to that one.
 */
/**
 * (GF step C: 'hungry by a new thing': hungrier than `brain.tryNewAbove`, and the thing it looks at is within
 * `brain.tryNewWithin` and new to its mouth, brain.ts `newToMouth`. Its instinct leans to eat it: a weight, never a push.)
 */
export const STATES = ['holding', 'asleep', 'on platform', 'at edge', 'on floating platform', 'on high shelf', 'hungry by a new thing'] as const;
export type StateName = (typeof STATES)[number];

/** The names every array in a save is laid out by. A save carries its own, so an older one can be upgraded by name. */
export interface Layout {
  classes: string[];
  verbs: string[];
  drives: string[];
  states: string[];
  /**
   * The brain has a "holding: X" input for each class (thirteenth pass), in both layers. Missing (false) in saves made
   * before, whose brains have none: they gain them, at zero, when they load.
   */
  holds?: boolean;
}

/** The name lists of a layout (not its `holds`). */
export type LayoutKey = 'classes' | 'verbs' | 'drives' | 'states';

export function currentLayout(): Layout {
  return { classes: [...CLASSES], verbs: [...VERBS], drives: [...DRIVES], states: [...STATES], holds: true };
}

/**
 * Names taken out on purpose. A save that has them loads with them dropped: what it learned about them goes, and a
 * word that meant one of them is forgotten (the page says which). Anything else a save names that this build doesn't
 * know is still refused. (The tenth pass took out the platform and its actions; the eleventh brought them back, so
 * nothing is retired now. The machinery stays for next time.)
 */
export const RETIRED: Layout = { classes: [], verbs: [], drives: [], states: [] };
export const RETIRED_KINDS: readonly string[] = [];

/**
 * Names that changed. A save is read as if it had used the new name all along: what it learned, the words for it and
 * its instincts carry over. The ninth pass's "get down" is the eleventh pass's "descend".
 */
// (H3, 11/22: the basket became the ice box.)
export const RENAMED: Record<LayoutKey, Record<string, string>> = { classes: { basket: 'ice box' }, verbs: { 'get down': 'descend' }, drives: {}, states: {} };

/**
 * The things that can be in the room. Most look like one kind; the candle, the jack-in-the-box, the soup bowl and the
 * jambox (twelfth pass: a music speaker) have states.
 *
 * The hand (tenth pass) is the player's: it is in the room while the pointer is over the room (on a phone, for a few
 * seconds after a touch), and gone otherwise. The pet sees it like any thing.
 */
export const KINDS = ['food', 'ball', 'bed', 'candle', 'jack', 'doll', 'lamp', 'trampoline', 'hand', 'platform', 'soup', 'jambox', 'plant', 'urn', 'critter',
  // H1: the torch and the cauldron.
  'torch', 'cauldron',
  // H2a (11/21): the loaf of bread (it replaces the apple in the full room; 'food' to the critter), the bread box it comes
  // from, the fountain that fills the urn, and the ice box that keeps things out of sight.
  'bread', 'breadbox', 'fountain', 'icebox',
  // H2b (11/21): the plant's fruit, away until the plant drops them (two, then five since H3, so the plant fruits on while
  // Rob keeps some in the ice box).
  'fruit',
  // H3 (11/22): the fan bot, in the air.
  'fan',
  // TE (11/24): the leaf and the flower, away on the plant until pulled.
  'leaf', 'flower',
  // GA (11/28): the Garden's plants (living things: core/living/), what they give, and the Garden's things. Each pool of
  // them is in the Hearth only, away until it is needed (as the fruit are).
  'tomatoplant', 'tomato', 'dayflower', 'bloom', 'seedhead', 'seed', 'can', 'basket', 'pot',
  // GB (11/28): the first animals (living things too), their eggs and the bugs' mound.
  'goldfish', 'shufflebug', 'egg', 'mound',
  // GF (11/29): the gate in the Hearth's fence, open, shut or locked (core/living/gate.ts).
  'gate',
  // GF step B (11/29): the gong in the Hearth, a thing now (core/things/gong.ts).
  'gong',
  // HT (11/29): the stool and the bench, the candle lanterns and the starfly jars (core/things/lantern.ts).
  'stool', 'bench', 'lantern', 'jar',
  // HT slice 2 (11/30): the melon vine and its melons, the apple tree and its apples, the rose bushes and their roses
  // (living things: core/living/).
  'melonvine', 'melon', 'appletree', 'apple', 'rosebush', 'rose',
  // HT slice 3 (11/30): the corn stalks and their cobs, the brassicas and their heads, the datulip (living things).
  'cornstalk', 'cob', 'brassica', 'brassicahead', 'datulip',
  // HT slice 4 (11/30): the hive, the spotted bees and the humming warbs (living things, fliers), the honey jar and the
  // warb feeder.
  'hive', 'bee', 'warb', 'honeyjar', 'feeder',
  // HT slice 5 (11/30): the starflies (living things, fliers; core/living/starflies.ts).
  'starfly'] as const;
export type KindName = (typeof KINDS)[number];

/** The two innate cries: when it is hurt (a strong punishment) and when it is delighted (a strong reward). Not words. */
export const YELPS = ['hurt', 'delighted'] as const;
export type YelpName = (typeof YELPS)[number];

/**
 * Traits a thing can show (H1, TR1): how it is, not what it is. Temperature is the first: a hot thing steams or burns, a
 * cold one frosts, a tepid one shows nothing (so tepid is no trait). The same two are how its own body can feel (TR4).
 * Later traits (round, soft) go at the end.
 */
export const TRAITS = ['hot', 'cold'] as const;
export type TraitName = (typeof TRAITS)[number];

/**
 * How its own body can feel, for a word (TR4, SK4): hot and cold first, in the order of TRAITS (one word can mean a hot
 * thing and feeling hot), then (H2b) feeling sick, which no thing shows. A word's `body` links are laid out by this.
 */
export const BODY_FEELS = [...TRAITS, 'sick'] as const;
export type BodyFeelName = (typeof BODY_FEELS)[number];

/**
 * The kinds of thing a word can mean: a thing, an action, somebody, a feeling (one of the drives), one of its two cries,
 * and (H1) a trait a thing shows ("hot" soup) or how its own body feels in that trait (itself hot). A trait and the
 * body's feeling of it are two senses of one word (TR4): the tap decides which a word is learned about.
 */
export type MeaningKind = 'noun' | 'verb' | 'who' | 'feel' | 'yelp' | 'trait' | 'body';

/**
 * A bundle of connections from one layer of cells to another.
 * Connection (input i, output o) lives at index i * nOut + o in every array.
 *
 * Each connection has four weights and one marker:
 * - excFast / excSlow: how strongly this input pushes toward the output.
 * - inhFast / inhSlow: how strongly it holds the output back.
 * - responsible: the fading "this connection was recently responsible" marker.
 * The fast weights are the ones used to decide. The slow ones are the lasting opinion.
 */
export interface Tract {
  nIn: number;
  nOut: number;
  excFast: number[];
  excSlow: number[];
  inhFast: number[];
  inhSlow: number[];
  responsible: number[];
}

export interface WorldObject {
  id: number;
  /** What it is. */
  kind: KindName;
  /** Its state, for a thing that has one ("lit" or "out" for the candle, "shut" or "open" for the jack-in-the-box). Empty otherwise. */
  state: string;
  /** Index into CLASSES: what it looks like to the pet right now, which for the candle depends on whether it is lit. */
  cls: number;
  x: number;
  /**
   * How deep into the room it is (RR): 0 at the back wall, growing toward the front. Only in a room with depth (the
   * roaming room); missing, it is 0. Read it with `depthOf`, and ask how far apart two things are with `apart` (place.ts).
   */
  z?: number;
  /** Speed along the room, in room units per second. */
  vx: number;
  /**
   * Speed into the room (RR), room units per second: only a thing rolling over the floor of a room with depth has one
   * (the ball, kicked or flicked). Never written in a room with no depth. Ask whether it rolls with `rolling` (room.ts).
   */
  vz?: number;
  homeX: number;
  /** How deep its home is (RR), with `homeX`. Missing in a room with no depth. */
  homeZ?: number;
  /** False while eaten food is waiting to come back. */
  present: boolean;
  /** Tick at which an absent object returns. -1 when not waiting. */
  returnsAt: number;
  /**
   * The level it is at (R1): the surface it sits on. -1 the floor (or held), the id of the floating platform it sits on
   * (since version 10), or a shelf (`HIGH_SHELF`, `LOW_SHELF` in world.ts, since version 15). With `x`, its place.
   */
  on: number;
  /**
   * Something just made it catch the eye (dropped, thrown, popped, filled, bounced on, music started): how strongly, and
   * when. It fades (see `eyeCatchHalfLifeSec` in the genome). Tick -1 for never. Since version 11.
   */
  catchAt: number;
  catchPull: number;
  /** The critter that last set it rolling (a push, a kick, a throw), for when it lands (C1a). Missing if none has. */
  movedBy?: number;
  /** GF step B: the gong, the tick it last rang (a second ring within `LOUDS.gong.againSec` adds nothing). Missing: never. */
  rangAt?: number;
  /**
   * How hot it is, 0 (cold) to 1 (hot), 0.5 the middle (H1, TE6): only food and drink carry one (the soup, the urn's
   * water; since 11/22 the loaf). It drifts toward the air where it is. Missing for a thing whose warmth is its own state
   * (a lit torch) or that has none.
   */
  temp?: number;
  /**
   * The cauldron's own warmth (11/22, since version 18): 0 cold to 1 at its hottest. It heats while its fire is lit and
   * cools slowly once it is out; its heat, its soup and its look follow it. Only the cauldron has one.
   */
  warmth?: number;
  /**
   * The cauldron's fire, lit (GF, Rob 11/29: "that fire should go out over time"): the tick it burns out, `cauldronBurnSec`
   * after it was lit or the lit torch was last near (fire.ts `fireLeft`). Missing while it is out. Only the cauldron has one.
   */
  burnsOutAt?: number;
  /**
   * A candle with the lit torch close by last tick (H1): it is lit as the torch comes close, not while it stays. The
   * cauldron too (GF): put out with the torch still close, it stays out until the torch goes and comes back.
   */
  byFire?: boolean;
  /** An empty bowl beside the cauldron (H1, TE8): the tick it is filled. Missing when it isn't waiting. */
  fillsAt?: number;
  /**
   * The fruit (H2b, TE14): the tick it fell from the plant. It is ripe for `fruitRipeSec`, then overripe for
   * `fruitRotSec`, then gone. Missing while it is on the plant (away).
   */
  fellAt?: number;
  /**
   * HT (Rob, 11/29: "make sure nothing spoils or goes overripe while in the powered ice box or after coming out of it"): a
   * food in the ice box, the seconds it has been in it switched on this time (`chill`); taken out, the tick it starts aging
   * again (`graceUntil`), as long after as it was in, up to `ICEBOX_GRACE_MAX_SEC` (things/icebox.ts `agesNow`). Missing:
   * none.
   */
  chill?: number;
  graceUntil?: number;
  /** The loaf (FD): seconds it has aged since it came out of the box (slower cold, not at all in the ice box switched on). Missing: none. */
  agedSec?: number;
  /** A leaf used up (TE): the tick another has grown on the plant in its place. Missing: it is on the plant, or in the room. */
  growsAt?: number;
  /** The fan bot (H3) while it flies: the way it is going along the room, 1 or -1. Missing while it isn't flying. */
  dir?: number;
  /**
   * GA, GB: a living thing's own state (core/living/), and that of what one gives (a fruit, a seed, an egg). Missing on
   * every other thing, and on a living thing's pool while it is away.
   */
  life?: Life;
}

/**
 * A living thing's state (GA, GB; research/ga-gb-rules.md). A plant has phases and nothing else (no life force: PL4); an
 * animal has one life force (LF1). Fruit, seeds and eggs carry the phase they are in too. Plain data, saved with the room.
 */
export interface Life {
  /** Its kind (core/living/kinds.ts `LIVING_KINDS`): the plant or animal it is, or whose fruit, seed or egg it is. */
  of: 'tomato' | 'dayflower' | 'goldfish' | 'shufflebug' | 'melon' | 'apple' | 'rose' | 'corn' | 'brassica' | 'datulip' | 'bee' | 'warb' | 'starfly';
  /** The phase it is in: a plant's or a seed's, a fruit's ripeness, an animal's (egg, young, adult). */
  phase: string;
  /** Seconds into the phase: of good conditions for a plant, a seed or a fruit on its plant; of time for an animal or an egg. */
  sec: number;
  /** A plant or a seed: how wet the soil where it stands is, 0 to 1 (PL3). */
  wet?: number;
  /** An animal: its life force, 0 to 1 (LF1). */
  force?: number;
  /** A fruit or a part on its plant: the plant's id (it hangs there until picked or it falls). */
  stem?: number;
  /** A loose seed or seed head: seconds it has lain where it can't sprout (it rots away). */
  more?: number;
  /** A plant: how many fruit it has grown this round (fruiting), or 1 once its part (flower, seed head) has hung on it. */
  grown?: number;
  /** An animal: what it is doing (an instinct's act), until when (tick: the hold, IN2), and where it is going. */
  act?: string;
  actUntil?: number;
  goal?: { x: number; z: number };
  /** An animal: the thing it is after or carrying (an id), -1 none. */
  target?: number;
  carrying?: number;
  /** An animal: dead (LF5), the tick it fades away. */
  fadesAt?: number;
  /** An animal: the weight of what it is doing (so only something stronger breaks the hold: IN2). */
  weight?: number;
  /**
   * GF: a shuffle bug playing rock (kinds.ts `SHUFFLEBUG_ROCK`): the tick it curled up (`at`), the tick it next peeks out
   * (`peek`), and the tick it gives up and runs whatever is close (`until`). Still, head and legs in, drawing no eye.
   * Missing: not a rock. `again`: after it ran, the tick it can curl up again (missing: any time).
   */
  rock?: { at: number; peek: number; until: number };
  again?: number;
  /**
   * GF step C (Rob, 11/29: "I should be able to easily separate them like ants"): a shuffle bug you carried
   * `BUG_KEEP.patchFrom` or more from its mound and put down takes where it landed as its patch. It forages, rests and
   * flees round there, and goes home (slowly) only to carry food back. Missing: its home is the mound (and in old saves).
   */
  patch?: { x: number; z: number };
  /** GF step C: a shuffle bug in your hand last tick (so it knows, put down, that you carried it). Missing: not. */
  inYourHand?: boolean;
  /** HT slice 2: a cracked sweet melon's eats left (3 when it cracks; the last eaten, it is gone). Missing: not cracked. */
  left?: number;
  /** HT slice 2: an apple on its tree, the spot it hangs at (kinds.ts `APPLE_SLOTS`, by index). Missing: not on the tree. */
  slot?: number;
  /** HT slice 2: a whole sweet melon last tick: in somebody's hands ('held'), or up on something ('up'). It cracks let go or falling off. */
  was?: 'held' | 'up';
  /** HT slice 3: a brassica's leaves on it now (0 to `BRASSICA_GROWS.leavesMost`). Missing: not a brassica, or a sprout. */
  leaves?: number;
  /** HT slice 3: a brassica in flower, its flowers left to eat. Missing: not in flower. */
  flowers?: number;
  /** HT slice 3: a flowering plant's nectar now, in sips (core/nectar.ts). Missing: not flowering. */
  nectar?: number;
  /** HT slice 4: a flier's height above the ground now (living/animals.ts `flyToward`). Missing: it doesn't fly. */
  up?: number;
  /** HT slice 4: a brassica whose head was taken (picked or eaten), until it grows its next head: the page draws a cut stump. */
  cut?: boolean;
  /** HT slice 4: a bee's nectar carried home, in sips. Missing: none. */
  bears?: number;
}

export type ActionPhase = 'approach' | 'act';

export interface PetState {
  x: number;
  /** How deep into the room it stands (RR), as a thing's `z`. Missing in a room with no depth. */
  z?: number;
  /** -1 faces left, 1 faces right. */
  facing: number;
  /** Index into CLASSES of what it is attending to. -1 before the first decision. */
  attention: number;
  /** Index into VERBS of what it is doing. */
  action: number;
  /** What it was doing just before. A pat that lands a moment late is still about this. */
  previousAction: number;
  phase: ActionPhase;
  /** Ticks spent in the current phase. */
  phaseTicks: number;
  /** True once the action's effect on the world has been applied. */
  effectDone: boolean;
  /**
   * The thing the current action is about, by id: the one it began on (or first found), -1 until it has one. Its class
   * alone no longer says which since H2b, with two fruit that ripen and rot while it acts (H2b review, 11/21).
   */
  target: number;
  /** True if the player had a hand in this choice: a word still ringing, or a thing just pointed at. */
  prompted: boolean;
  /** Tick the current action started. */
  actionStartedAt: number;
  /** The last thing it said, and when. Empty text means it has said nothing yet. */
  said: { text: string; tick: number };
  lastSpokeAt: number;
  lastPattedAt: number;
  lastScoldedAt: number;
  /** Tick it was last called (by the Call button or by its name). -1 for never. */
  calledAt: number;
  /**
   * True while it is in any low state (see `low`). Kept from the passes that had one "ill" state; since the twelfth pass
   * it is worked out from `low` every tick.
   */
  ill: boolean;
  /**
   * How deep it is in each feeling's low state (twelfth pass), by drive: 0 is not in it, 1 is fully in it. It goes to 1
   * while the feeling is high, and back down slowly once the feeling has eased (soup speeds that up). Same order as
   * DRIVES. Stupor (hunger), languor (tiredness), depression (boredom, loneliness), anger (upset), handicapped (sore),
   * trauma (scared).
   */
  low: number[];
  /** Seconds each feeling has been at its worst, counted only while the game is in view. At the genome's limit it dies. */
  deathClock: number[];
  /** True once it has died. Nothing more happens to it; the page offers a new pet. */
  dead: boolean;
  /** The drive it died of (index into DRIVES), and the tick, or -1. */
  diedOf: number;
  diedAt: number;
  /** The tick it last sobbed (lonely and low), or -1. */
  lastSobAt: number;
  /**
   * How used it is to each source right now (Rob, 11/21: getting used to things, one rule; see mind.ts): one more for
   * each repeat of what it did to what ("jump bed", "the jack popping", "the doll squeaking", "a glimmer: doll and bed"),
   * forgotten by half every so often. It replaces the squeak's and the jack's own counts (`squeakHabit`, `jackHabit`)
   * and the glimmer's. `squeaksHeard` still counts every squeak ever, for the doll's comfort.
   */
  used: Record<string, number>;
  /** Its last cry (index into YELPS) and when. Kind -1 means it has never cried out. */
  lastYelp: { kind: number; tick: number };
  /** It will not cry out again before this tick. */
  yelpReadyAt: number;
  /** Tick it last said a feeling word by itself. -1 for never. */
  lastFeltAt: number;
  /** True while it eats food the player is holding up to its mouth. It chews for longer, so a word said over it lands. */
  handFed: boolean;
  /** True while it looks at a thing that made it jump (your squeeze of the doll). Not a guess at a word. */
  startled: boolean;
  /** The id of the thing it is holding in its mouth and paws, or -1. */
  holding: number;
  /** True while it is asleep (tenth pass). Only "sleep" (carry on) and "wake up" are open to it until it wakes. */
  asleep: boolean;
  /** The tick it will wake by itself, while asleep. -1 otherwise. */
  wakeAt: number;
  /**
   * The level it is at (R1): -1 the floor (the stoop is part of it), the id of the floating platform it is up on
   * (eleventh pass), the high shelf (`HIGH_SHELF`) or the ladder (`LADDER`, in world.ts). With `x`, its place.
   */
  perch: number;
  /**
   * How high it stands above the floor, in room units (R1): its level's height (on the stoop a little), and on the
   * ladder how far up it has climbed. Kept by the sim every tick, from its place; the page draws it there.
   */
  up: number;
  /**
   * Which way round it is going round something in its way on the floor (RR): 1 or -1, so it keeps to one side rather
   * than dithering between the two. Missing when nothing is in its way, and always in a room with no depth.
   */
  round?: number;
  /** On the ladder (R1): 1 going up, -1 coming down. 0 when it is not on it. */
  ladder: number;
  /** How much of its fear the edge it is by (or just was) gave it, still to be given back (FL). 0 when none. */
  edgeScare: number;
  /**
   * Caution (CN; caution.ts): what it is wary of (a thing's id, or a high place, or else a spot), ticks left of how many,
   * ticks of the jolt left, and which bars it shows on. `left` 0 when it isn't.
   */
  caution: { thing: number; place: number; x: number; /** RR: the spot's depth, in a room with depth. */ z?: number; left: number; total: number; flee: number; fear: boolean; pain: boolean };
  /** Its recent rises in scared and sore, fading in about a second; which rose this tick, and which crossed the low line (bits). */
  jolt: number[];
  rose: number;
  /** What this tick's rise came from, where the code says (-1 and -1 where it doesn't). */
  blame: { thing: number; place: number };
  /** The last thing it was acting on, and when. */
  actedOnThing: { id: number; tick: number };
  /**
   * Its body temperature (H1, TE1): 0 the cold end, 1 the hot end, 0.5 the middle. Inside the comfortable band (the
   * middle third) it changes nothing; outside it, it speeds or slows how fast each feeling climbs by itself (Rob's table,
   * `heat` in the genome). It drifts slowly toward the air where it stands, exercise warms it, and so does hot food.
   */
  temp: number;
  /**
   * A fever (H2b, SK3; since version 17): seconds of it left, 0 when it has none. The clock runs faster while it rests
   * and slower by a fire (`sick.fever` in the genome).
   */
  fever: number;
  /**
   * How much the fever has warmed its body (H2b): it climbs while the fever lasts, up to its share of the way to the hot
   * end, and is given back once the fever ends ("the fever breaks"). 0 when none.
   */
  feverWarmth: number;
  /**
   * GF step C (Rob, 11/29: "hungry critters should obviously try eating when presented with an unfamiliar object"): the
   * kinds it has tried eating, a bite landed, food or not. A kind not here is new to its mouth (brain.ts `newToMouth`).
   * Missing: none yet (and in saves from before, where what it learned to expect of eating a kind counts too).
   */
  tasted?: KindName[];
  /** How many times it has heard the doll squeak. Each squeak frightens it less, and the first makes the doll a comfort. */
  squeaksHeard: number;
  /** The tick the doll last squeaked, or -1. A squeak catches the eye for a little while. */
  squeakAt: number;
  /**
   * GF step B: the last loud sound it heard (core/loud.ts): the thing's id, the tick, and how much it caught its eye then
   * (more the nearer it was), fading with the squeak's half-life. Missing: none yet (and in saves from before).
   */
  heard?: { id: number; at: number; pull: number };
  /**
   * The ticks of the pats it has had while asleep, the latest few (thirteenth pass): one pat doesn't wake it, a few in
   * quick succession do (`patsToWake` within `patWakeWindowSec`). Emptied when it wakes.
   */
  patsAsleep: number[];
  /**
   * BT (the 11/22 plan): the ticks of the words said to it while asleep that only stirred it, the latest few; `wordsToWake`
   * inside `wordWakeWindowSec` wake it. Missing in a save from before BT: none. Emptied when it wakes.
   */
  wordsAsleep?: number[];
  /**
   * Eating the flower cures it at a rate (thirteenth pass): until this tick, each feeling marked in `cureDrives` (the ones
   * it was low in when it ate) eases a little more each second, down to `flowerCureFloor`. Quiet. -1 when not curing.
   */
  cureUntil: number;
  cureDrives: number[];
  /** The plant's slow cure (FD): until this tick every ailment eases a little (a ripe fruit or a flower eaten). -1 when not. */
  plantCureUntil: number;
  /**
   * What it has come to expect (Rob, 11/21: disappointment; see `mind` in the genome): for each thing it has done
   * something to ("eat soup", "jump bed"), how much that eased each feeling, by drive, before it got used to it; and for
   * each action on anything ("push (anything)"), the same. Until 11/21 it was the let-down's: for the soup, the water and
   * the flower, each feeling that thing had eased (1).
   */
  expects: Record<string, number[]>;
  /** The frown of its last disappointment: what let it down ('' for an action on nothing), the feeling, until when. */
  letDown: { kind: KindName | ''; drive: number; until: number };
  /**
   * What didn't work (NP, unpaid.ts): for each try at a thing ("eat critter"), how many times lately it eased nothing
   * while it needed something, forgotten by half every `mind.unpaidForgetSec`.
   */
  unpaid: Record<string, number>;
  /** The last try that paid nothing (NP): the action and the class it was at, and the tick it landed; -1s for none. */
  judged: { verb: number; cls: number; at: number };
  /**
   * Torn between two meanings of a word it heard (pass 15): until this tick it holds still and tilts its head, then acts.
   * -1 for not.
   */
  tiltUntil: number;
  /**
   * The teaching report (11/22, since version 18): the last command it heard (a word it knows for an action) and when,
   * until it does it or `lang.obeyWithinSec` passes. Verb -1 for none.
   */
  told: { verb: number; at: number };
  /** And how the latest commands went, oldest first: 1 it did it, 0 it didn't. At most `lang.obeyKeep`. */
  obeyed: number[];
}

export interface WordEntry {
  /** The word in lowercase: what the pet matches what it hears against. */
  text: string;
  /**
   * How the player spelled it, when that had capitals ("Mochi"). Shown wherever the word is shown. Missing in saves
   * from before the tenth pass, and for words never typed with capitals.
   */
  spelling?: string;
  /**
   * Where it learned this word (C1b, UI8): the id of the critter it first heard it from, or missing for the player (Rob).
   * Set since C2, when the other critter's words teach it. Optional, so no save version changes.
   */
  from?: number;
  /** Other spellings the player confirmed mean this word ("bad" for "bed"), heard plainly as it. Near-words, 11/21. */
  alsoSpelled?: string[];
  /** Near-words the player scolded: spellings kept apart from this word for good. */
  keptApart?: string[];
  /**
   * In doubt (pass 15): scolded right after it acted on this word, so until this tick it isn't sure of it. Heard, it waits
   * for a yes or a no, as for a word it is still learning, and acts on it at half strength. A pat that confirms it settles
   * it. Missing for a word never corrected.
   */
  doubtUntil?: number;
  /**
   * A word for one of its cries (pass 15) brings back a little of that feeling when heard: this is how much, 0 to 1, of
   * the full share. It wears off each time it's heard without a real pat or scolding, and recovers when it is backed.
   * Missing means full (1).
   */
  pull?: number;
  /** The tick it was last heard as a cry word, while it waits to see whether a pat or scolding backs it. -1 or missing: none. */
  cryHeardAt?: number;
  /**
   * TF (11/28): this word was once its name. Kept however far the name wears later, so an old name never becomes its
   * scold or praise word. Missing for a word that never was its name, and in older saves.
   */
  wasName?: boolean;
  /** Link strength to each object class, 0 to 1. Same order as CLASSES. */
  noun: number[];
  /** Link strength to each action, 0 to 1. Same order as VERBS. */
  verb: number[];
  /** Link strength to each somebody, 0 to 1. Same order as WHO. A strong link to "self" makes this its name. */
  who: number[];
  /** Link strength to each drive, 0 to 1. Same order as DRIVES. A strong link to "hunger" makes this its word for being hungry. */
  feel: number[];
  /** Link strength to each cry, 0 to 1. Same order as YELPS. */
  yelp: number[];
  /** Link strength to each trait a thing shows (H1), 0 to 1. Same order as TRAITS: "hot" for the hot soup and the torch. */
  trait: number[];
  /**
   * Link strength to how its own body feels (H1, TR4; H2b, SK4), 0 to 1. Same order as BODY_FEELS: "hot" for itself hot,
   * "sick" for itself sick.
   */
  body: number[];
  timesHeard: number;
  /** True once the strongest link has crossed the genome's "known" threshold. */
  known: boolean;
  /**
   * For the teaching report (11/22): the tick it first heard the word, and, once it first knew it, how many times it had
   * heard it by then and how many seconds after the first. Missing in saves from before (version 17 and older): the
   * report then says it was learned before it kept count.
   */
  heardAt?: number;
  learnedIn?: { goes: number; sec: number };
  /**
   * BT (Rob 11/25, its own name): when it was last said with the critter tapped, and whether that time it was said tapped
   * again within `lang.renameWithinSec` (you insisting it is its name). Missing in saves from before BT: never.
   */
  tapped?: { at: number; again: boolean };
  /**
   * BT fixes (11/28): a word it knows for something else, said alone just before a Scold (`cry` hurt) or just after a Pat
   * (`cry` delighted): how many goes running (each within `lang.moveWithinSec` of the last, the latest at tick `at`). From
   * `lang.moveFromGoes` on, it moves over to being its word for that cry. Missing in saves from before: none.
   */
  moveGoes?: { cry: number; n: number; at: number };
}

/**
 * One critter (C1a, 11/21): its genes, body chemistry, brain, words and the state of its body. Everything here belongs to
 * this critter alone; the room it shares (the things, the clock, the random numbers) is in SimState.
 */
export interface Critter {
  /** Its number in the room: 0 for the first, 1 for the second. It never changes. */
  id: number;
  /**
   * The tick it was born (SC): 0 for one made with the room, the tick it came in for one added later. Its age is the room's
   * tick less this. A save from before this counts from 0, the start of the room.
   */
  born: number;
  genome: Genome;
  chem: {
    /** Drive levels, same order as DRIVES. */
    drives: number[];
    reward: number;
    punishment: number;
    /**
     * A yuck's own lesson (thirteenth pass, section 7): a punishment that reaches only the connections about the thing it
     * bit, and fades like punishment. It changes no drive. Saves without it load it as 0.
     */
    yuck: number;
    /**
     * A fall's own lesson (FL): a punishment that reaches only the connections about the high place it fell from, and fades
     * like punishment. Saves without it load it as 0.
     */
    fallLesson: number;
    /**
     * How much life it has left, 0 to 1 (twelfth pass). It stays at 1 until a feeling sits at its worst, then falls with
     * the death clock. (Until the eleventh pass this was a health level that fell while it went hungry or tired.)
     */
    health: number;
  };
  brain: {
    /** Drives and heard nouns -> which class to attend to. */
    attention: Tract;
    /** Situation and heard verbs -> which action to take. */
    decision: Tract;
    attentionFatigue: number[];
    actionFatigue: number[];
    /** How strongly a just-heard word is calling for each class / each action. Fades. */
    heardNoun: number[];
    heardVerb: number[];
    /** The player pointing at a class. Fades. */
    pointed: number[];
    /**
     * What the last tap or Snap on a thing did to it (TP): for a tap, 0 it took no notice, 1 it looks,
     * 2 it goes; for a Snap, 3 it comes, 4 it looks, 5 it took no notice (`gesture.ts`). The thing is still
     * what you singled out (`pointed`), so a word said then is about it either way.
     */
    drawn: number;
    /**
     * The player showing it a thing: holding it up in its sight (dragging it), or for a few seconds after putting it
     * down. It works like pointing, with its own genes. Same order as CLASSES. Fades. Since version 11.
     */
    shown: number[];
    /** The player calling the pet ("hey, you"). Fades. A word heard now is about the pet itself. */
    called: number;
    /**
     * The player has tapped the pet itself ("this is about you"). Fades. A word heard now is about the pet's inside:
     * its name, how it feels or a cry. Things and actions are muted, as when pointing at a thing.
     */
    selected: number;
    /** Actions it has already tried while guessing what a new word means. Fades. */
    tried: number[];
    /** Scores from the last decision, kept so the thinking panel can show them. */
    attentionScores: number[];
    actionScores: number[];
    /** Tick at which to stop and decide again. -1 for "when the current action ends". */
    redecideAt: number;
  };
  lang: {
    words: WordEntry[];
    /** How present each class / action is in the pet's mind right now. Fades. */
    nounTrace: number[];
    verbTrace: number[];
    /** How present each of its cries still is in its mind: 1 at the cry, fading. A word said soon after is about the cry. */
    yelpTrace: number[];
    /**
     * What was present at the moment the player started typing.
     * People type slowly, so the word is pinned on that moment as well as on the moment it arrives.
     */
    listening: { tick: number; noun: number[]; verb: number[]; who: number[]; feel: number[]; yelp: number[]; trait: number[]; body: number[] };
    /**
     * Words it has just heard and isn't sure about yet. Until `until`, a pat means "yes, that"
     * and a scolding means "no, not that". While `guessing`, it tries things to find out.
     * Until `holdUntil` it is still just listening: it was plainly feeling something when it heard the word,
     * so a pat straight away is about the feeling. -1 for no such moment.
     */
    pending: {
      texts: string[];
      since: number;
      until: number;
      guessing: boolean;
      holdUntil: number;
      /** A near-word it is asking about: the spelling heard, and the known word it took it for. A pat or scolding settles it. */
      near?: { heard: string; word: string };
      /**
       * BT (the 11/22 plan, change 3): a scolding opened this guess, about a word it had just carried out. A further
       * scolding is a "no" only for an act it started after this.
       */
      byScold?: boolean;
    };
    /** The words it knew in the last thing the player said, and when (pass 15). */
    lastKnown: { texts: string[]; tick: number };
    /**
     * BT fixes (11/28): the words of the last thing said to it (not overheard), and when, so a Scold a moment later can be
     * about them, known or not. A Scold uses them up. Missing in saves from before: nothing said.
     */
    lastSaid?: { texts: string[]; tick: number };
    /** BT fixes (11/28): the words the last Pat answered (on its mind when it came), and that Pat's tick. Missing: none. */
    patAnswered?: { texts: string[]; tick: number };
    /**
     * The words it knew that the action it began at `tick` carried out (`action` on `cls`): told "jump", it jumped. A
     * scolding right after is also about those words (pass 15: fixing a wrong word). Empty texts for none.
     */
    actedOn: { texts: string[]; tick: number; action: number; cls: number };
    /**
     * "no" and a thing ("no candle", pass 15): the scold word's punishment arrives at this tick, a moment after the sentence
     * so the look comes first, and spreads over every touching action on that thing (`cls`). -1 for none.
     */
    aim: { at: number; cls: number; amount: number };
  };
  pet: PetState;
  /** How it gets on with the other critter (C1a, MC3). */
  social: Social;
}

/**
 * How a critter gets on with the other one (C1a, MC3). One number each way: each critter keeps its own affinity for the
 * other, so the two can differ. The numbers that move it are the genome's `social`.
 */
export interface Social {
  /** Its affinity for the other critter, 0 to 1. It starts low, rises with time close and with meeting, falls with a swat. */
  affinity: number;
  /** C2: the things that hurt it when it touched them, and how they were then ("lit"): it warns the other off them. */
  hurtBy?: { cls: number; state: string }[];
  /** C2: when it last warned the other off a thing, and last called the other over (ticks; -1 never). */
  warnedAt?: number;
  calledOtherAt?: number;
  /** C2: what the other just told it to do, to see whether it follows: leave a thing alone, or come over. */
  told?: { how: 'warn' | 'call'; cls: number; at: number };
  /** LK: seconds of company added up (halving apart), for company wearing thin. Missing: none. */
  company?: number;
  /** LK: was the other walking last tick, as it saw it (so it counts each time it sets off)? Missing: no. */
  sawMoving?: boolean;
  /** C3a: what each face of the other's it has seen means to it (faces.ts). Missing: none yet, as at birth. */
  faces?: FaceTable;
  /** C3b: how much of each feeling it has caught from the other's face, never more than it feels (helping.ts). Missing: none. */
  caught?: number[];
  /** C3b: the tick it last read a face of the other's that needs it (sore, scared, upset, lonely, hungry): it catches its eye. */
  faceCaughtAt?: number;
  /** C3b: the food it last put down for the other, and when (to count a gift eaten). */
  gave?: { id: number; at: number };
  /** C3c: the urge to teach, 0 to `social.urgeCap` (talk.ts). Missing: none, as at birth. */
  urge?: number;
  /** C3c: the word it last taught the other (as it knows it), for what (a class), when (tick), to see whether it is followed. */
  taught?: { cls: number; text: string; at: number };
  /** C3c: when it last taught the other a word (tick). */
  taughtAt?: number;
}

export interface SimState {
  version: 20;
  /** The names its arrays are laid out by, so a save can be upgraded by name when the world grows. */
  layout: Layout;
  /** Which room it lives in. A save is given any thing of its room it is missing when it loads. */
  room: RoomName;
  tick: number;
  /** The random number generator's whole state: one 32-bit integer. */
  rng: number;
  /**
   * The critters in the room (C1a, 11/21): at most two. Everything that belongs to one body and mind is in its record;
   * the room keeps only what is shared. The first is always there; Rob adds the second.
   */
  critters: Critter[];
  /** The id of the critter that is selected: a pat or a scolding goes to it (MC9). One is always selected. */
  selected: number;
  objects: WorldObject[];
  /**
   * The room's structure (R1, since version 15): where the stoop, the ladder and the two shelves are now (Rob can drag
   * them). Missing in a room without (the classic room).
   */
  structure?: Structure;
  /**
   * Where the room's wall spots are along the wall (H1, since version 16): each is a level of its own, as the shelves are,
   * at `WALL_SPOT_HEIGHT`. Only the torch goes on one. Missing in a room without (the classic room).
   */
  wallSpots?: number[];
  /**
   * How deep into the room each piece of the structure is (RR): the same pieces as `structure`, their depth. Only in a
   * room with depth; missing, every piece is at depth 0.
   */
  structureZ?: Structure;
  /**
   * The place it is (HH6): its room's place id (`RoomDef.place`, the Hearth's `hearth`). Missing in a room that is no
   * place, and in saves from before HH, which load as they always did.
   */
  place?: string;
  /** Is the game in view (the page visible)? The death clock only counts while it is. Headless runs are always in view. */
  seen: boolean;
  /** The thing the player is holding up by hand (dragging), or -1. It moves with the hand; the pet can't touch it. */
  youHold: number;
  /**
   * The jambox's music: the tick it stops (-1 when it isn't playing), and how many seconds it played in each of the last
   * ten minutes (`log[i]` is minute `minute - i`), so it can tell when it has played too much.
   */
  jam: { until: number; log: number[]; minute: number };
  /**
   * The plant (thirteenth pass): seconds of growth toward its next stage (a second by a window or watered counts double,
   * both four times), and the tick its watering wears off (-1 for never watered).
   */
  plant: { grownSec: number; wateredUntil: number };
  /** The glass urn: how many drinks of water are left in it (0 is empty: the urn's state is "empty"). */
  urn: { drinks: number };
  /**
   * Glimmers (thirteenth pass): things that go together sparkle when they're next to each other. (How used it is to each
   * pair's payoff is in `pet.used` since 11/21.) Whether the doll and the bed will pay again (they
   * pay once, then not until they've been apart a while), and since when they've been apart (-1 while together); and the
   * sparkles showing now, over which things (and which window, -1 for none), until when.
   */
  glimmer: { dollBedArmed: boolean; dollBedApartSince: number; shows: { ids: number[]; window: number; until: number }[] };
  /**
   * The ice box (H2a's basket, the ice box since H3): the ids of the things in it, first put in first. A thing in it is out
   * of sight and out of reach (`present` false) until you take it out. Missing in a room without one, and in saves from
   * before it (then empty). Switched on (its state), it cools what is in it and keeps kept fruit from ripening on.
   */
  icebox?: number[];
  /** The fountain (H2a): seconds the urn has stood by it toward its next drink. Missing until it first fills (0). */
  fountain?: { fillSec: number };
  /** GA, GB: the Garden's living things' shared state (core/living/state.ts). Only in a room with a Garden (the Hearth). */
  garden?: GardenState;
  /**
   * HT slice 3: night (slice 5's sun-and-moon button sets it: the `night` command, core/night.ts). things/fruit.ts
   * `growsNow` and `nightNow` read it. Missing: day.
   */
  night?: boolean;
}

/** The Garden's shared state (GA, GB): what belongs to the place, not to one living thing. */
export interface GardenState {
  /** Its own random numbers, so the critters' own run as they would without it. */
  rng: number;
  /**
   * The fishbowl: its water level (1, or 2 topped up), the tick the food button's meal wears off (-1 none), the morsels of
   * food in its water (food that fell in is used up as it falls, and waits there as a morsel), and the shuffle bugs that fell
   * in (ids: out of the room, in the water, until a fish eats one or it drowns).
   */
  bowl: {
    level: number;
    fedUntil: number;
    meals: number;
    food: number[];
    /**
     * GF: where the bowl and its stump stand (the Move button moves them, with the water and the fish). Missing in saves
     * from before GF: then the stump's first spot (hearth.ts `FISHBOWL`).
     */
    x?: number;
    z?: number;
  };
  /** The bugs' mound: its food store (meals), the ticks of the latest pushes, the tick it was flattened (-1 whole), the tick of the colony's last egg. */
  mound: { store: number; pushes: number[]; flatAt: number; lastEgg: number };
  /** For each living kind with none left in the place: the tick one appears again at a spawn point (RP6). Missing: some are left. */
  respawn: Record<string, number>;
  /** The basket's things (ids), first put in first: out of sight and reach until taken out. */
  basket: number[];
  /** The watering can: seconds it has stood by the fountain or the barrel toward full. */
  canFill: number;
  /**
   * GF step C: pours a full can has left (`GARDEN_THINGS.can.pours` when filled). Missing: a full can has all of them
   * (and in saves from before).
   */
  canPours?: number;
  /** Where the can and the urn last stood, and whether someone held them: put down by a plant, they water it. */
  last: Record<string, { x: number; z: number; held: boolean; /** The critter holding it (its id); missing: you, or nobody. */ by?: number }>;
  /**
   * What happened to living things lately, newest last, at most `LOG_MOST` (core/living/state.ts): it grew to a phase,
   * sprouted, hatched, ate, died. Kept here, not as the room's events, so the flat page's log has nothing new to show.
   */
  log: LivingHappening[];
  /**
   * HT slice 4 (core/living/fliers.ts). The hive's store, in honeys (0 to `HIVE_DEF.most`, in sixths as the bees bring
   * nectar). The honey jar's honeys (0 to `HONEY_JAR_DEF.most`) and seconds toward the next while it stands by the hive. The
   * warb's nest: its eggs (seconds each has been laid) and the tick of the last laid. The feeder: empty, food in it
   * (`sec` toward turning), or nectar (`sips` left). Each missing in saves from before slice 4: empty.
   */
  hive?: { honey: number };
  jar?: { honeys: number; fill: number };
  nest?: { eggs: number[]; lastEgg: number };
  feeder?: { state: 'empty' | 'food' | 'nectar'; sec: number; sips: number };
  /**
   * HT slice 5 (core/living/starflies.ts): the starfly jars holding a starfly, the jar's id (as a string) to the starfly's.
   * A starfly in a jar is away from the room (not present), its life kept; it flies out when day comes. Missing: none.
   */
  jarred?: Record<string, number>;
}

/** Something that happened to a living thing (GA, GB). */
export interface LivingHappening {
  tick: number;
  /** The thing's id and kind, and what happened ("sprouted", "ripe", "fell", "hatched", "ate", "died", "flattened"...). */
  id: number;
  kind: KindName;
  what: string;
  /** Who did it, when someone did: you, or a critter (its id). */
  by?: 'you' | number;
}

/** The pairs of things that glimmer when they're together (thirteenth pass, Rob). */
export type GlimmerPair = 'doll and bed' | 'water and plant' | 'plant and window';

/** What the player can do. The view sends these; the core never reads the mouse or keyboard. */
export type Command =
  /** The player has started typing. The pet notes what it is looking at and doing right now. */
  | { type: 'listen' }
  | { type: 'say'; text: string }
  | { type: 'pat'; /** The critter it is for (C1a); the selected one if missing. */ who?: number }
  | { type: 'scold'; who?: number }
  | { type: 'point'; cls: number }
  /** TU: Snap, "come to this", and Wag, "stay off this", both on a thing, both for the selected critter. */
  | { type: 'snap'; cls: number }
  | { type: 'wag'; cls: number }
  /** Get the pet's attention: "hey, you". The next word is taken as its name. */
  | { type: 'call'; who?: number }
  /** Tap the pet: the next word is about the pet itself. Its name, until it has one; after that its name or how it feels. */
  | { type: 'select'; /** The critter tapped (C1a); it becomes the selected one. */ who?: number }
  /** Hold the food up to its mouth (drag it to the pet): it takes a bite. A way to get it eating with no words at all. */
  | { type: 'feed'; who?: number }
  /**
   * Light or blow out the candle; close the jack-in-the-box again once it has popped; squeak the doll; refill the soup; press
   * the jambox; light or put out the torch (H1). (Since H1 the page only lights the candle and refills the soup with the
   * debug switch on: the torch lights the candle, the cauldron fills the bowl.)
   */
  | { type: 'toggle'; id: number }
  /** Take back a pointing: the tap that opened a thing's button was about the button, not about naming the thing. */
  | { type: 'unpoint' }
  /** The player is holding a thing in the room by hand (dragging it) at x; it moves with the hand. Id -1: let go of it where it is. */
  | { type: 'hold'; id: number; x?: number; /** RR: and how deep into the room, in a room with depth. */ z?: number }
  /** The game has come into view, or gone out of it (another tab, a minimised window). */
  | { type: 'seen'; on: boolean }
  /** Pick a thing up and put it down somewhere else in the room. */
  | {
      type: 'move';
      id: number;
      x: number;
      /** Put up on a surface: the platform's id, or a shelf (R1). */ onto?: number;
      /** RR: how deep into the room. */ z?: number;
      /** RR, a flick: the speed it leaves the finger at, room units a second, along the room and into it. Only a thing that rolls, put down on the floor of a room with depth, takes it. */
      vx?: number;
      vz?: number;
    }
  /** Move a piece of the room's structure (R1, RL4): the stoop, the ladder or a shelf, its middle to x. */
  | { type: 'piece'; piece: PieceName; x: number; /** RR: how deep into the room. */ z?: number }
  /** The player's hand is in the room at x (the pointer is over the room), or has left it (null). */
  | { type: 'hand'; x: number | null; /** RR: how deep into the room. */ z?: number }
  /** Wipe one word from the pet's memory (a correction tool in the thinking panel). */
  | { type: 'forget'; word: string; who?: number }
  /** Bring another critter into the room (C1a, UI9): a newborn with no words. Never more than two. */
  | { type: 'add' }
  /** Put a thing in the ice box (H2a), or take it out (put false: it comes out at the ice box, in your hand if you then hold it). */
  | { type: 'icebox'; id: number; put: boolean }
  /** Pull a leaf or the flower off the plant (TE), by its id. */
  | { type: 'pull'; id: number }
  /**
   * HT slice 5: the sun-and-moon button. Night (on) or day, in both worlds, saved with the world (`SimState.night`). Yours
   * alone, like the harm dial: it is not a thing in the world. It changes no critter's feelings or sleep (Rob, 11/29).
   */
  | { type: 'night'; on: boolean }
  /** GA, GB: the Garden's actions, for the page (core/living/actions.ts `gardenCommand`). */
  | GardenCommand;

/** The Garden's actions (GA, GB): what the player does there. */
export type GardenCommand =
  /** Pick a fruit, a flower or a seed head off its plant (tap it): it comes off beside the plant, in your hand if you then hold it. */
  | { type: 'pick'; id: number }
  /** Pour the watering can (it must be full) on a spot: every planted spot near there is wet. The can goes there. */
  | { type: 'water'; x: number; z: number }
  /** The fishbowl's food button: the fish is kept full for a long while. */
  | { type: 'feedFish' }
  /** Top up the fishbowl with the full can: its water rises to the second level, with room for a second fish. */
  | { type: 'topUp' }
  /** Put a seed or an egg (or any small thing) down on a spot (as `move`, kept for the page's words). */
  | { type: 'plant'; id: number; x: number; z: number }
  /** Push the mound (the player's own push: a few flatten it, RP8). */
  | { type: 'pushMound' }
  /** Put a picked thing in the basket, or take it out (put false: beside the basket). */
  | { type: 'basket'; id: number; put: boolean }
  /** Put a picked flower in a pot. */
  | { type: 'pot'; id: number; pot: number }
  /**
   * GF: the gate in the fence (its two picture buttons): open it, shut it, lock it (shut, and the latch up out of a
   * critter's reach) or unlock it (still shut). Open on a locked gate unlocks it too: you can reach the latch.
   */
  | { type: 'gate'; act: 'open' | 'shut' | 'lock' | 'unlock' }
  /** GF: move the fishbowl and its stump (the Move button), with its water, its fish and what is in it. Only onto clear floor; else nothing moves. */
  | { type: 'moveBowl'; x: number; z: number }
  /** GF: pat (tap) a shuffle bug: it curls up into a rock. */
  | { type: 'patBug'; id: number }
  /** GF step B: ring the gong (its button). `id` the gong's; missing, the room's one. */
  | { type: 'ring'; id?: number }
  /** GF step B: move the gong (the Move button: it's heavy, not dragged). Only onto clear floor; else nothing moves. */
  | { type: 'moveGong'; x: number; z: number };

export interface HeardWord {
  text: string;
  /** As the player spelled it ("Mochi"). */
  shown: string;
  strength: number;
  known: boolean;
  justLearned: boolean;
  /** What the pet currently thinks the word means, if it has any idea. */
  meaning: { kind: MeaningKind; name: string } | null;
}

/**
 * Things that happened during a tick. The view uses them for the log and for effects. `who` is the id of the critter it
 * happened to (or that did it), since C1a; missing for what happened to the room alone (the plant grew, the music stopped).
 */
export type SimEvent = SimEventOf & { who?: number };

type SimEventOf =
  | { type: 'heard'; tick: number; words: HeardWord[]; /** It only overheard: the words were aimed at the other critter by name (C1a). */ overheard?: boolean; /** The other critter said them (C2). */ from?: number }
  | { type: 'learned'; tick: number; word: string; /** As the player spelled it. */ shown: string; kind: MeaningKind; name: string }
  | { type: 'said'; tick: number; text: string; /** Said to the other critter (C2): a warning or a call. */ to?: number; /** C3c: a word taught to the other, for this class of thing. */ taught?: number }
  /**
   * C3c: the other critter (`to`) followed a word it taught it (`word`, as the teacher spells it, for class `cls`): its
   * "yes, that". `nuzzled`: they were close and it nuzzled the other, which counts as half a pat for that word.
   */
  | { type: 'yes'; tick: number; to: number; word: string; cls: number; nuzzled: boolean }
  /** It did what the other critter told it to (C2): left the thing alone, or came over. `by` is the one that told it. */
  | { type: 'followed'; tick: number; by: number; how: 'warn' | 'call' }
  /** It cried out. `word` is the word it used instead, if it has been taught one for that cry. */
  | { type: 'yelped'; tick: number; kind: YelpName; word: string | null }
  | { type: 'decided'; tick: number; verb: VerbName; target: ClassName }
  | { type: 'effect'; tick: number; verb: VerbName; target: ClassName; note: string; /** C3b: a nuzzle that comforted the other, or food put down for it (`kind`). */ helped?: 'comfort' | 'give'; kind?: KindName }
  /** C3b: it ate the food the other critter (`by`) put down for it. */
  | { type: 'fed'; tick: number; by: number; kind: KindName }
  /** It went into its first low state (ill), or came out of the last one. */
  | { type: 'health'; tick: number; ill: boolean }
  /** It went into a feeling's low state, or came out of it. `state` is its name ("stupor"). */
  | { type: 'low'; tick: number; drive: DriveName; state: string; on: boolean }
  /** A feeling has been at its worst a while: it is close to the end. Once, when the death clock starts. */
  | { type: 'dying'; tick: number; drive: DriveName }
  /** It died: a feeling stayed at its worst too long. */
  | { type: 'died'; tick: number; drive: DriveName }
  /** Lonely and low, it sobbed. */
  | { type: 'sob'; tick: number }
  /** It threw a thing. */
  | { type: 'thrown'; tick: number; kind: KindName }
  /** The jambox started playing (or started again), or stopped. */
  | { type: 'music'; tick: number; on: boolean; by: 'you' | 'it' | 'itself' }
  /** The player moved a thing. */
  | { type: 'moved'; tick: number; kind: KindName; x: number; /** RR: how deep, in a room with depth. */ z?: number; /** Put up on the platform. */ on: boolean; /** Put on a shelf (R1). */ shelf?: 'high' | 'low'; /** Put in a wall spot's ring (H1: the torch). */ wall?: boolean; /** HT: hung on this lantern hook (its index in `RoomDef.hooks`), by you or (`by`) a critter. */ hook?: number; by?: number }
  /** The player moved a piece of the room's structure (R1). */
  | { type: 'pieceMoved'; tick: number; piece: PieceName; x: number; z?: number }
  /** The player tapped a thing it can't see from where it is (thirteenth pass): no point was made, and any earlier one is gone. */
  | { type: 'unseen'; tick: number; kind: KindName }
  /** The plant grew to its next stage, or was cut back to a sprout. */
  | { type: 'grew'; tick: number; stage: string }
  /** The water urn watered the plant: the critter put it down (or threw it) there, or you did. */
  | { type: 'watered'; tick: number; by: 'it' | 'you' }
  /** Two things that go together glimmered. `paid` is how much it eased boredom (0 when you made the pair). */
  | { type: 'glimmer'; tick: number; pair: GlimmerPair; by: 'it' | 'you'; paid: number }
  /** An action that paid before paid nothing (Rob, 11/21): how much it expected, and the dip it felt. */
  | { type: 'disappointed'; tick: number; verb: VerbName; target: ClassName | null; expected: number; dip: number }
  /** A scolding right after it acted on a word it knew: it isn't sure of the word any more (pass 15). */
  | { type: 'doubt'; tick: number; word: string; shown: string; kind: MeaningKind; name: string; known: boolean }
  /** It heard a word it is torn about: it holds still and tilts its head (pass 15). */
  | { type: 'tilt'; tick: number; word: string; shown: string }
  /** It heard one of its cry words ("good", "no"): a little of the feeling comes back (pass 15). `pull` 0 to 1. */
  | { type: 'cryword'; tick: number; word: string; shown: string; kind: YelpName; pull: number; answered: boolean }
  /** It picked a thing up, or let go of it. */
  | { type: 'holding'; tick: number; kind: KindName; held: boolean; /** C3b: put down for the other critter (the effect row says so). */ given?: boolean }
  /** The player lit or blew out the candle, or shut the jack-in-the-box. */
  | { type: 'toggled'; tick: number; kind: KindName; state: string; /** Who: you, unless it says (the lamp, thirteenth pass). */ by?: 'you' | 'it' }
  /** The player held the food up to it and it took it. */
  | { type: 'handfed'; tick: number }
  /** The doll squeaked: the player squeezed it, or the pet pushed or hit it. `fright` is how much it scared the pet. */
  | { type: 'squeak'; tick: number; by: 'you' | 'it'; fright: number }
  /** It fell off the floating platform. */
  /** Another critter came into the room (C1a): `who` is it. */
  | { type: 'arrived'; tick: number }
  /** It fell (R1: from the ladder or the high shelf too, or it hopped down with no ladder there: a small knock). */
  | { type: 'fell'; tick: number; from?: 'platform' | 'ladder' | 'high shelf'; /** It landed on the bed (FL). */ onBed?: true; /** HT: the soft thing it landed on (the bed, the stool): nothing of the fall landed. */ onto?: KindName }
  /**
   * A fire came or went (H1): the lit torch lit a candle or the cauldron close by, or a fire went out. `why` (GF, Rob
   * 11/29), for the cauldron's fire going out: it burnt down, a pour doused it, or the fan's wind blew it out.
   */
  | { type: 'fire'; tick: number; kind: KindName; lit: boolean; why?: 'burnt out' | 'doused' | 'blown out' | 'lifted off' | 'knocked' | 'snuffed' }
  /** The cauldron filled the bowl beside it (H1, TE8): hot soup while it is lit, cold while it is not. */
  | { type: 'filled'; tick: number; kind: KindName; hot: boolean; /** (11/22) How warm the soup is: from a cooling cauldron, tepid. */ temp?: number }
  /** It went up the ladder onto the high shelf, or down it to the floor (R1). */
  | { type: 'climbed'; tick: number; up: boolean }
  /** It fell asleep, or woke up: by itself, or because the player woke it. */
  | { type: 'sleep'; tick: number; asleep: boolean; by: 'itself' | 'you' | 'other' }
  /** It met a need of its own without being told to. */
  | { type: 'selfcare'; tick: number; verb: VerbName; target: ClassName }
  | { type: 'reward'; tick: number; amount: number; source: string }
  | { type: 'punishment'; tick: number; amount: number; source: string }
  /** The bread box was pressed (H2a): a loaf came out (`gave`), or it clunked, a loaf being out already. */
  | { type: 'pressed'; tick: number; by: 'you' | 'it'; gave: boolean }
  /** The fountain filled the urn standing by it (H2a). */
  | { type: 'urnFilled'; tick: number }
  /** You put a thing in the ice box, or took one out (H2a). */
  | { type: 'icebox'; tick: number; kind: KindName; put: boolean }
  /** You pulled a leaf or the flower off the plant (TE). */
  | { type: 'pulled'; tick: number; kind: KindName }
  /** A part of the plant was put in the urn's hot water and made tea (TE). */
  | { type: 'tea'; tick: number; by: 'it' | 'you'; part: KindName }
  /** A loaf went stale (FD). */
  | { type: 'stale'; tick: number }
  /** The plant dropped a fruit, a fruit went overripe, or an overripe one was gone (H2b, TE14). */
  | { type: 'fruit'; tick: number; what: 'fell' | 'overripe' | 'rotten' | 'gone' }
  /** The fan bot blew out a lit candle or the lit torch (H3). */
  | { type: 'blownOut'; tick: number; kind: KindName }
  /**
   * GF: the watering can was poured (you let it go full, or it was put down by plants): `wet` the plants near were
   * watered; `cooled` the critters it was poured on (their ids); `doused` the fires it put out (the torch's, a candle's:
   * their ids; the cauldron goes out as its torch does); `puddle` none of those, so the water ran out onto the ground at
   * x, z (the page draws a small puddle that fades). Always empty after.
   */
  | {
      type: 'poured'; tick: number; x: number; z: number; by: 'you' | number;
      /** Something took water: a planted spot, or the houseplant (GF). The same as `watered` not being empty. */
      wet: boolean;
      /**
       * GF: the things that took water, by id: each planted spot within `WETNESS.wetsWithin`, and the houseplant. The can
       * always sends it; optional only so an event written before it (the view's tests) still reads.
       */
      watered?: number[];
      cooled: number[]; doused: number[]; puddle: boolean;
    }
  /** GF: the gate opened, shut, was locked or unlocked, by you or a critter pushing it open (`by` its id). */
  | { type: 'gate'; tick: number; state: 'open' | 'shut' | 'locked'; by: 'you' | number }
  /** GF step B: the gong rang, rung by you or by a critter hitting it (`by` its id). */
  | { type: 'rang'; tick: number; id: number; by: 'you' | number }
  /** GF step B: the gong was moved (the Move button). */
  | { type: 'gongMoved'; tick: number; id: number; x: number; z: number }
  /** GF: the fishbowl and its stump were moved (the Move button). */
  | { type: 'bowlMoved'; tick: number; x: number; z: number }
  /** It fell sick (a fever, H2b), or the sickness ended. */
  | { type: 'sick'; tick: number; sickness: string; on: boolean };
