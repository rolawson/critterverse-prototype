// Living things (passes GA and GB, research/ga-gb-rules.md): the frame every plant and animal is made of (L1), and the
// first four kinds as data. A kind is data: its phases and their needs, its life force (animals only), its spacing or
// home, its max pop, how it reproduces, where it spawns, and (animals) its instincts. Every number lives here, in the
// kind, so the dashboard can edit it later. A new plant or animal is a new entry; new code only for something truly new.
//
// Three different words, never mixed (L2a, Rob 11/28): a critter has **life** (its own, elsewhere, unchanged); an animal
// has **life force** (one feeling, 0 to 1: LF1); a plant has **phases** and neither of the other two (LF2, PL4).
//
// Nothing here draws and nothing here runs: plants.ts grows the plants, animals.ts and instincts.ts run the animals.

import type { Spot } from '../place.ts';
import type { DriveName, KindName } from '../types.ts';
import { FISHBOWL, HOOK_REACH, WHIMSY, WHIMSY_HALF } from '../hearth.ts';
import { APPLE_TREE, FARM, MOUND, TRELLIS, gx, gz } from '../garden.ts';

/**
 * GF: food kinds (Rob, 11/29: "mayb ewe do broad food categories instead"; "make sure the food kinds are one word"). Every
 * food belongs to one, and each animal eats the kinds that suit it (`AnimalKind.eats`), never its own kind. Critters' own
 * eating doesn't read these: they learn by trying, as before.
 */
export type FoodKind = 'fruit' | 'greens' | 'grains' | 'meat' | 'sweets' | 'drinks';
export const FOOD_KINDS: readonly FoodKind[] = ['fruit', 'greens', 'grains', 'meat', 'sweets', 'drinks'];

/**
 * Which food kind each thing is (Rob's table, 11/29). The apple (`food`) is fruit, as the plant's fruit is. A picked
 * dayflower (`bloom`) is greens to an animal and still no food to a critter (GA). Sweets: none yet (nectar, honey later).
 */
export const FOOD_OF: Partial<Record<KindName, FoodKind>> = {
  fruit: 'fruit',
  tomato: 'fruit',
  food: 'fruit',
  // (HT slice 2: the sweet melon is a fruit, Rob 11/29, "sweet melon has to be a fruit"; and the apple tree's apples.)
  melon: 'fruit',
  apple: 'fruit',
  // (HT slice 3: a corn cob is grains, a brassica's head greens. The brassica itself and the datulip are rooted: no
  // animal carries them off.)
  cob: 'grains',
  brassicahead: 'greens',
  leaf: 'greens',
  flower: 'greens',
  bloom: 'greens',
  seed: 'grains',
  seedhead: 'grains',
  bread: 'grains',
  shufflebug: 'meat',
  urn: 'drinks',
  fountain: 'drinks',
  soup: 'drinks',
};

/** Does this animal eat this kind of thing (IN5)? Its food kinds, and never its own kind (GF, one rule for every animal). */
export function eatsThing(k: AnimalKind, kind: KindName): boolean {
  const f = FOOD_OF[kind];
  return !!f && k.eats.includes(f) && kind !== k.thing;
}

/** The living kinds there are (L1). */
export type LivingKindId = 'tomato' | 'dayflower' | 'goldfish' | 'shufflebug' | 'melon' | 'apple' | 'rose' | 'corn' | 'brassica' | 'datulip' | 'bee' | 'warb' | 'starfly';

// ---------- Plants: growth phases (PL) ----------

/** What kind of light a phase needs (PL2): the sun or the moon under open sky, a lamp or a fire near, or any (dark is fine). */
export type LightKind = 'sun' | 'moon' | 'lamp';

/** Where a plant can take root (SP2): a Garden bed, a pot, or any ground. */
export type SoilKind = 'bed' | 'pot' | 'any';

/**
 * What a phase needs (PL1). While every need is met the phase moves on; while one isn't, it only stalls (PL4). Water is
 * never a need (PL3, Rob 11/28: "there's no rain"): `water` is how wet its soil has to be to go `wetTimes` as fast.
 */
export interface PhaseNeeds {
  /** Light of one of these kinds, at least this much (the sun is 1, a lamp or a fire near `LIGHTS.lampAt`). Missing: any, or none. */
  light?: { from: readonly LightKind[]; at: number };
  /** A range on the hot-and-cold scale (0 cold, 0.5 the room's own air, 1 hot), from heat.ts `airAt`. Missing: any. */
  warmth?: readonly [number, number];
  /** Where it has to be. Missing: any ground. */
  soil?: SoilKind;
  /** Wet at least this (0 to 1), it goes `wetTimes` as fast. Missing: water makes no difference. */
  water?: number;
}

export interface PlantPhase {
  id: string;
  needs: PhaseNeeds;
  /** How long the phase takes while its needs are met, in seconds of good conditions (never time of day: PL2). 0: until its fruit are done. */
  sec: number;
  /** How much faster it goes while its soil is wet enough (`needs.water`). */
  wetTimes?: number;
  /** Its look (PL1), for the page: how big as a share of the grown plant, and what shape. */
  look: { size: number; shape: string };
  /** What it gives in this phase. */
  gives?: {
    /**
     * Fruit grow on it, one every `everySec` of growth, up to `most` (the tomato's 3). `steady` (HT slice 2, the apple
     * tree): it never runs out, it keeps up to `most` on it at once, one more every `everySec` while it has fewer.
     */
    fruit?: { most: number; everySec: number; steady?: boolean };
    /** A part hangs on it for the phase (the dayflower's flower, its seed head), to be picked. */
    part?: KindName;
    /** At the phase's end it drops this many seeds (RP2), `near` to `far` from its middle. */
    seeds?: { least: number; most: number; near: number; far: number };
  };
  /** The phase after it (or a step back to an earlier one: a tomato fruits again), or null: it is gone. */
  next: string | null;
  /** Picked (its part), it goes straight on to this phase instead (a picked dayflower goes to seed). */
  picked?: string;
}

/**
 * A fruit's ripeness, a phase of its own (PL5): unripe, ripe, overripe, then it falls, or rots once off the plant. GF step
 * C: rotten is a phase you can see ('rotten', `rotSec` long: shrivelled and dark), then it is gone.
 */
export interface FruitDef {
  thing: KindName;
  /** Its ripeness, in order. The last ends in rotten (fallen first, if it is still on the plant). */
  phases: readonly { id: string; sec: number }[];
  /**
   * HT slice 2, the sweet melon: whole it never spoils (its last phase lasts for ever); dropped, it cracks open into these
   * phases, `eats` eats in it (`Life.left`), and spoils through them like any fruit.
   */
  cracked?: { phases: readonly { id: string; sec: number }[]; eats: number };
  /**
   * HT slice 2, the apple tree: the spots its fruit hang at (round its middle, `up` above the ground), one fruit to a spot.
   * One hanging higher than `reachUp` falls as it turns ripe (out of a critter's reach, it would never be picked); a lower
   * one stays ripe on the tree, to be picked, and falls as it goes overripe (`fallsAfter`).
   */
  slots?: readonly { dx: number; dz: number; up: number }[];
  reachUp?: number;
  /**
   * HT slice 3, the corn cob: eaten in this many bites (`Life.left`, set as it grows on the stalk), each a go of its own;
   * the last eaten, it is gone.
   */
  bites?: number;
  /** HT slice 3, the corn cob: lying loose on the ground (not held, not in the basket, not in the ice box) this long, it is gone. */
  goneSec?: number;
  /** On the plant at the end of this phase it falls (and goes on to the next on the ground). Missing: the last (the tomato's overripe). */
  fallsAfter?: string;
  /** Past overripe (fallen from the plant, or off it already), it is rotten this long (GF step C), then rots away. */
  rotSec: number;
  /** A fallen fruit that rots on bed soil leaves a seed this often (RP2). */
  seedChance: number;
  /** Where on the plant they hang: this far round its middle, this high. */
  hangR: number;
  hangUp: number;
}

export interface PlantKind {
  id: LivingKindId;
  type: 'plant';
  name: string;
  /** The thing the plant is in the room (a WorldObject kind), and its seed's. */
  thing: KindName;
  seed: KindName;
  /** In order. The first is the seed's own phase (it runs on the seed, which then sprouts into the plant's second). */
  phases: readonly PlantPhase[];
  /** No other plant takes root closer than this to its middle (SP1); when two kinds meet, the larger counts. */
  spacing: number;
  /** Where it takes root (SP2). */
  soil: SoilKind;
  /** The most that can be alive in the place at once, growing plants and sprouting seeds included (MP1). */
  maxPop: number;
  /** Where its new ones appear (RP5), and after how long when none is left (RP6: never gone for good). */
  spawn: { points: readonly Spot[]; waitSec: number };
  /** A loose seed that can't sprout (too close, off its soil, at max pop) rots away after this (SP3). */
  seedKeepsSec: number;
  fruit?: FruitDef;
  /** What the Garden starts with: a plant in this phase at each of these spawn points. */
  start: readonly { point: number; phase: string }[];
}

// ---------- Animals: life force (LF), phases (RP7) and instincts (IN) ----------

/** What an instinct can sense (IN3). */
export type Sense =
  /** Its own life force: low (under `life.low`), middle, or high (over `life.high`). */
  | { sense: 'life force'; is: 'low' | 'middle' | 'high' }
  /** Food it eats that it can see, within its sight: on the ground, up high, in its water, or anywhere. `none`: there is none anywhere it sees, nor in its store. */
  | { sense: 'food'; where?: 'ground' | 'up high' | 'water'; none?: boolean }
  /** A critter within this many steps; `coming`: and coming at it. */
  | { sense: 'critter'; within: number; coming?: boolean }
  /** A critter within this many steps of its home (a face at the fishbowl's glass). */
  | { sense: 'critter at home'; within: number }
  /** Its home further off than this (or within it, `within`). */
  | { sense: 'home'; farther?: number; within?: number }
  /** Others of its kind within this many steps (`none`: none). */
  | { sense: 'kin'; within: number; none?: boolean }
  /** Carrying something (or not). */
  | { sense: 'carrying'; is: boolean }
  /** Its phase. */
  | { sense: 'phase'; is: 'young' | 'adult' }
  /** The warmth where it stands outside its range (or inside it). */
  | { sense: 'warmth'; outside: boolean }
  /** Its home's food store has food (or not): the mound's. */
  | { sense: 'store'; has: boolean }
  /** HT slice 4: it is night (slice 5's button; `nightNow`). HT slice 5: `day`, it is day. */
  | { sense: 'night'; day?: boolean }
  /** HT slice 5: now and then: true at this chance each time it weighs what to do (a starfly drifting to the water). */
  | { sense: 'now and then'; chance: number }
  /** HT slice 4: nectar it can sip within its sight: in a flower, or (`feeder`) in the warb feeder. */
  | { sense: 'nectar'; feeder?: boolean }
  /** HT slice 4: carrying nectar home (a bee, from a flower), or not. */
  | { sense: 'laden'; is: boolean };

/** What an instinct can do (IN4). */
export type Act = 'wander' | 'go to' | 'eat' | 'pick up' | 'carry home' | 'put down' | 'rest at home' | 'flee' | 'freeze' | 'stay near kin' | 'dig' | 'climb'
  // HT slice 4: a flier sips nectar from a flower or the feeder.
  | 'sip';

/**
 * An instinct (IN1): *when* every sense in `when` is true, *lean toward* `act`, `weight` strongly. Fixed: it never
 * changes, the animal never learns. `urgent`: it breaks the hold on what the animal is doing (danger: IN2).
 */
export interface Instinct {
  when: readonly Sense[];
  act: Act;
  weight: number;
  urgent?: boolean;
  /** In plain words, for the page and the dashboard. */
  note: string;
}

export interface AnimalPhase {
  id: 'egg' | 'young' | 'adult';
  /** How long it lasts, in seconds (0: for good, the adult; growing old comes with the critters' ageing passes). */
  sec: number;
  /** Its upkeep, as a share of the adult's (RP7). */
  upkeepTimes: number;
  /** How big, as a share of the adult (the page draws it so). */
  size: number;
}

export interface AnimalKind {
  id: LivingKindId;
  type: 'animal';
  name: string;
  /** The thing it is in the room (a WorldObject kind), and its egg's. */
  thing: KindName;
  egg: KindName;
  phases: readonly AnimalPhase[];
  /**
   * An egg hatches sooner when warm (RP4, Rob: "Hatches more quickly when left alone in a warm area"), and is tough: cold or
   * heat only slows it (Rob: "resilient"). Warmth inside `warm`: `warmTimes` as fast; outside `tough`: `outsideTimes`.
   */
  egging: { warm: readonly [number, number]; warmTimes: number; tough: readonly [number, number]; outsideTimes: number };
  /** Its one feeling (LF1 to LF5), from 0 to 1. */
  life: {
    /** Upkeep (LF3): it falls this much a second all the time (an adult's; the phase scales it). */
    upkeepPerSec: number;
    /** It falls `outsideTimes` as fast while it stands outside this warmth (a fish in water too hot or too cold). */
    warmth: readonly [number, number];
    outsideTimes: number;
    /** A meal gives back this much (LF4). */
    foodGives: number;
    /** Rest at home gives back this much a second (LF4: the bug's sleeping hole). */
    restPerSec: number;
    /** Hurt (a critter's swat) takes this much in one go (LF3). */
    hurt: number;
    /** Under this it is low; over `high` it is high (IN3); lower than `slowBelow`, slower and paler (LF6). */
    low: number;
    high: number;
    slowBelow: number;
    /** Dead (LF5), it lies still this long, then sparkle-fades. */
    deadSec: number;
    /** A hatchling starts at this much. */
    start: number;
  };
  /** Its home (the fishbowl, the mound), how far from it it goes (SP4: unless food draws it), and how fast. */
  /** (HT slice 5: the starflies' `tree`, each its own spot in the apple tree's crown: starflies.ts `starflyPerch`.) */
  home: 'bowl' | 'mound' | 'hive' | 'nest' | 'tree';
  range: number;
  /**
   * HT slice 4: it flies (the bee, the warb, and slice 5's starfly): up at `cruise` while it travels, over things and over
   * the fence, never through a gate; down to what it goes to (a flower's height, the feeder's, its home's door) as it comes
   * within `landWithin`. It climbs and drops at its own pace. Missing: it walks or swims.
   */
  flies?: { cruise: number; landWithin: number };
  speed: number;
  fleeTimes: number;
  /** How far it sees food and critters. */
  sees: number;
  /**
   * What it eats, by instinct (IN5): food kinds (GF, `FOOD_OF`), other animals among them (meat), never its own kind
   * (`eatsThing`). And from where: food in its water, or its home's store.
   */
  eats: readonly FoodKind[];
  eatsFrom: 'water' | 'store' | 'nectar';
  /** The most alive in the place at once, eggs included (MP1). */
  maxPop: number;
  /** When none is left (no live ones, no eggs), an egg appears at a spawn point after this (RP6). */
  spawnWaitSec: number;
  /**
   * HT slice 2 (Rob, 11/29: "All animals ease loneliness"): watching it, as every animal (`ANIMAL_WATCH`): loneliness
   * eased `lonelyTimes` the one rule's; one that moves about (`moves`) eases boredom too. `more`: its own besides.
   */
  watch: { lonelyTimes: number; moves: boolean; more?: Partial<Record<DriveName, number>> };
  /** Its mind (IN1): its instincts, nothing else. */
  instincts: readonly Instinct[];
  /** IN2: a little chance (each instinct's weight plus up to this much at random) and a short hold on what it starts. */
  chance: number;
  holdSec: number;
}

// ---------- The first four kinds (section 8) ----------

/** Light (PL2): the sun is 1 under open sky by day; a lamp or a fire this near gives `lampAt`. */
export const LIGHTS = { sunAt: 1, moonAt: 0.4, lampAt: 0.5, lampWithin: 30 } as const;

/**
 * Wetness (PL3): each planted spot dries `dryPerSec` a second, `sunDryTimes` as fast under open sky, and faster again in
 * heat (`heatDryPerSec` more for each step of warmth over the room's own air). The can or the urn wets every planted spot
 * within `wetsWithin` of where it is poured to `wetTo`.
 */
export const WETNESS = { dryPerSec: 1 / 1200, sunDryTimes: 2, heatDryPerSec: 1 / 300, wetsWithin: 14, wetTo: 1 } as const;

/** While the game was closed (section 9): plants carry on with what their spot had, up to this many seconds; animals and critters wait. */
export const CLOSED = { capSec: 1200, stepSec: 5 } as const;

const TOMATO_WARM = [0.3, 0.85] as const;
const SUN = { from: ['sun'] as const, at: 0.5 };
const LOTS_OF_SUN = { from: ['sun'] as const, at: 1 };
const DAMP = 0.25;

export const TOMATO: PlantKind = {
  id: 'tomato',
  type: 'plant',
  name: 'tomato',
  thing: 'tomatoplant',
  seed: 'seed',
  phases: [
    { id: 'seed', needs: { soil: 'bed', warmth: [0.45, 0.9], water: DAMP }, sec: 60, wetTimes: 2, look: { size: 0.05, shape: 'seed' }, next: 'sprout' },
    { id: 'sprout', needs: { light: SUN, warmth: TOMATO_WARM, water: DAMP }, sec: 180, wetTimes: 2, look: { size: 0.2, shape: 'sprout' }, next: 'bush' },
    { id: 'bush', needs: { light: SUN, warmth: TOMATO_WARM, water: DAMP }, sec: 300, wetTimes: 2, look: { size: 0.7, shape: 'bush' }, next: 'flowering' },
    { id: 'flowering', needs: { light: SUN, warmth: TOMATO_WARM, water: DAMP }, sec: 180, wetTimes: 2, look: { size: 0.9, shape: 'bush in flower' }, next: 'fruiting' },
    // (Until its fruit are done: back to flowering once its last is picked or has fallen, so it fruits again.)
    { id: 'fruiting', needs: { light: SUN, warmth: TOMATO_WARM, water: DAMP }, sec: 0, wetTimes: 2, look: { size: 1, shape: 'bush with fruit' }, gives: { fruit: { most: 3, everySec: 20 } }, next: 'flowering' },
  ],
  spacing: 22,
  soil: 'bed',
  maxPop: 4,
  // (Along the trellis in the vine bed, 22 apart.)
  spawn: { points: [0, 1, 2, 3].map((i) => ({ x: TRELLIS.x0 + 12 + i * 24, z: TRELLIS.z + 6 })), waitSec: 120 },
  seedKeepsSec: 600,
  fruit: {
    thing: 'tomato',
    phases: [
      { id: 'unripe', sec: 240 },
      // (GF step C, Rob 11/29: "should take a pretty long time": ripe a day, overripe half a day, rotten half a day, at a
      // 20-minute day. Were 360, 240 and 120.)
      { id: 'ripe', sec: 1200 },
      { id: 'overripe', sec: 600 },
    ],
    rotSec: 600,
    seedChance: 0.3,
    hangR: 3,
    hangUp: 6,
  },
  start: [
    { point: 0, phase: 'bush' },
    { point: 2, phase: 'sprout' },
  ],
};

const FLOWER_WARM = [0.25, 0.85] as const;

export const DAYFLOWER: PlantKind = {
  id: 'dayflower',
  type: 'plant',
  name: 'dayflower',
  thing: 'dayflower',
  seed: 'seed',
  phases: [
    { id: 'seed', needs: { soil: 'bed', warmth: FLOWER_WARM, water: DAMP }, sec: 60, wetTimes: 2, look: { size: 0.05, shape: 'seed' }, next: 'sprout' },
    { id: 'sprout', needs: { light: SUN, warmth: FLOWER_WARM, water: DAMP }, sec: 180, wetTimes: 2, look: { size: 0.15, shape: 'sprout' }, next: 'stalk' },
    { id: 'stalk', needs: { light: LOTS_OF_SUN, warmth: FLOWER_WARM, water: DAMP }, sec: 240, wetTimes: 2, look: { size: 0.7, shape: 'tall stalk' }, next: 'bud' },
    { id: 'bud', needs: { light: SUN, warmth: FLOWER_WARM }, sec: 120, look: { size: 0.85, shape: 'stalk with a bud' }, next: 'flower' },
    // (It faces the sun; looking at it eases upset, lonely and bored; nectar for bugs. Its flower can be picked: then it goes to seed.)
    { id: 'flower', needs: { light: SUN, warmth: FLOWER_WARM }, sec: 600, look: { size: 1, shape: 'big flower facing the sun' }, gives: { part: 'bloom' }, next: 'seed head', picked: 'seed head' },
    // (A bag of seeds, a snack that slightly raises hunger. Picked, it withers with nothing to drop.)
    { id: 'seed head', needs: {}, sec: 240, look: { size: 1, shape: 'drooping seed head' }, gives: { part: 'seedhead' }, next: 'withers', picked: 'spent' },
    { id: 'withers', needs: {}, sec: 120, look: { size: 0.8, shape: 'withered stalk' }, gives: { seeds: { least: 3, most: 5, near: 6, far: 18 } }, next: null },
    // (Withering after its seed head was picked: the seeds went with it.)
    { id: 'spent', needs: {}, sec: 120, look: { size: 0.8, shape: 'withered stalk' }, next: null },
  ],
  spacing: 14,
  soil: 'bed',
  maxPop: 6,
  // (Along the left hedge in the flower garden, 14 apart.)
  spawn: { points: [0, 1, 2, 3, 4, 5].map((i) => ({ x: gx(10), z: gz(150) + i * 14 })), waitSec: 120 },
  seedKeepsSec: 600,
  start: [
    { point: 0, phase: 'flower' },
    { point: 2, phase: 'stalk' },
    { point: 4, phase: 'sprout' },
  ],
};

// ---------- HT slice 2 (11/30): the sweet melon, the apple tree, the rose bush ----------

/**
 * The sweet melon (Rob 11/29: "sweet melon has to be a fruit"; research/ht-gp-gw-night.md, "The Garden's plants"). Its
 * vine grows on the ground at the mock-up's four melon spots in the vine garden (mock3d/layout.ts, 18 apart in front of
 * the trellis): seed, sprout, vine, then one melon on it, small (unripe) and then big and whole (ripe). Whole, it never
 * spoils and can't be eaten. Picked and let go, dropped from any height or falling off something, it cracks: three eats,
 * each like a ripe tomato, and then it spoils like the tomato (`cracked`). Once its melon is off, the vine grows another
 * (`vine` again, then fruiting).
 */
export const MELON: PlantKind = {
  id: 'melon',
  type: 'plant',
  name: 'sweet melon',
  thing: 'melonvine',
  seed: 'seed',
  phases: [
    { id: 'seed', needs: { soil: 'bed', warmth: [0.45, 0.9], water: DAMP }, sec: 60, wetTimes: 2, look: { size: 0.05, shape: 'seed' }, next: 'sprout' },
    { id: 'sprout', needs: { light: SUN, warmth: TOMATO_WARM, water: DAMP }, sec: 180, wetTimes: 2, look: { size: 0.2, shape: 'sprout' }, next: 'vine' },
    // (The vine, with no melon on it: after the sprout, and again once its melon has been picked, before the next.)
    { id: 'vine', needs: { light: SUN, warmth: TOMATO_WARM, water: DAMP }, sec: 300, wetTimes: 2, look: { size: 0.8, shape: 'vine on the ground' }, next: 'fruiting' },
    { id: 'fruiting', needs: { light: SUN, warmth: TOMATO_WARM, water: DAMP }, sec: 0, wetTimes: 2, look: { size: 1, shape: 'vine with a melon' }, gives: { fruit: { most: 1, everySec: 0 } }, next: 'vine' },
  ],
  spacing: 16,
  soil: 'bed',
  maxPop: 4,
  spawn: { points: [0, 1, 2, 3].map((i) => ({ x: gx(114 + i * 18), z: gz(182) })), waitSec: 120 },
  seedKeepsSec: 600,
  fruit: {
    thing: 'melon',
    phases: [
      { id: 'unripe', sec: 300 },
      // (Whole: big, and it keeps for ever, on the vine or off it, until it is dropped.)
      { id: 'ripe', sec: Infinity },
    ],
    // (Cracked: as long as a ripe tomato, then overripe; then rotten like any fruit.)
    cracked: { phases: [{ id: 'cracked', sec: 1200 }, { id: 'overripe', sec: 600 }], eats: 3 },
    rotSec: 600,
    seedChance: 0.3,
    hangR: 4,
    hangUp: 0,
  },
  start: [
    { point: 0, phase: 'fruiting' },
    { point: 1, phase: 'vine' },
    { point: 2, phase: 'fruiting' },
  ],
};

/**
 * The apple tree's apples (Rob's list, 11/29): up to eight on it at once, one more every two minutes of growth while it has
 * fewer. Unripe, ripe, overripe, rotten, like the tomato. The three low ones hang within a critter's reach from the
 * ground (`HOOK_REACH`, as the low lantern hook); the five high ones fall as they ripen. A low one left on the tree falls
 * as it goes overripe. The spots are round the trunk (garden.ts `APPLE_TREE`), under and in its crown.
 */
export const APPLE_SLOTS: readonly { dx: number; dz: number; up: number }[] = [
  { dx: -11, dz: 4, up: 12 },
  { dx: 12, dz: 2, up: 13 },
  { dx: 2, dz: 11, up: 12 },
  { dx: -16, dz: -6, up: 24 },
  { dx: 15, dz: -9, up: 28 },
  { dx: -6, dz: -15, up: 32 },
  { dx: 8, dz: 14, up: 26 },
  { dx: 0, dz: -4, up: 36 },
];

export const APPLE: PlantKind = {
  id: 'apple',
  type: 'plant',
  name: 'apple tree',
  thing: 'appletree',
  seed: 'seed',
  phases: [
    { id: 'seed', needs: { warmth: [0.3, 0.9], water: DAMP }, sec: 60, wetTimes: 2, look: { size: 0.05, shape: 'seed' }, next: 'tree' },
    { id: 'tree', needs: { light: SUN, warmth: [0.2, 0.9] }, sec: 0, look: { size: 1, shape: 'grown tree' }, gives: { fruit: { most: APPLE_SLOTS.length, everySec: 120, steady: true } }, next: 'tree' },
  ],
  spacing: 30,
  soil: 'any',
  maxPop: 1,
  spawn: { points: [{ x: APPLE_TREE.x, z: APPLE_TREE.z }], waitSec: 600 },
  seedKeepsSec: 600,
  fruit: {
    thing: 'apple',
    phases: [
      { id: 'unripe', sec: 240 },
      { id: 'ripe', sec: 1200 },
      { id: 'overripe', sec: 600 },
    ],
    rotSec: 600,
    // (A rotting apple leaves no seed: one tree is the Garden's.)
    seedChance: 0,
    // (As far out as its farthest spot, so none counts as pulled off where it hangs.)
    hangR: 18,
    hangUp: 12,
    slots: APPLE_SLOTS,
    reachUp: HOOK_REACH,
    fallsAfter: 'ripe',
  },
  start: [{ point: 0, phase: 'tree' }],
};

/**
 * The rose bushes (Rob's list, 11/29), at the mock-up's two (mock3d/layout.ts): in bud, then in bloom with a rose on it to
 * pick. Picked, the bush is back in bud and blooms again after `buds`. A picked rose wilts after `ROSE.wiltSec` unless it
 * is put in a pot, where it keeps. Touching the bush hurts (prickly: core/prickly.ts).
 */
export const ROSE_BUSH: PlantKind = {
  id: 'rose',
  type: 'plant',
  name: 'rose bush',
  thing: 'rosebush',
  seed: 'seed',
  phases: [
    { id: 'seed', needs: { soil: 'bed', warmth: FLOWER_WARM, water: DAMP }, sec: 60, wetTimes: 2, look: { size: 0.05, shape: 'seed' }, next: 'buds' },
    { id: 'buds', needs: { light: SUN, warmth: FLOWER_WARM }, sec: 300, look: { size: 0.9, shape: 'bush in bud' }, next: 'bloom' },
    // (In bloom until its rose is picked; then back in bud.)
    { id: 'bloom', needs: { light: SUN, warmth: FLOWER_WARM }, sec: 0, look: { size: 1, shape: 'bush with a rose' }, gives: { part: 'rose' }, next: 'bloom', picked: 'buds' },
  ],
  spacing: 14,
  soil: 'bed',
  maxPop: 2,
  spawn: { points: [{ x: gx(74), z: gz(187) }, { x: gx(34), z: gz(213) }], waitSec: 300 },
  seedKeepsSec: 600,
  start: [
    { point: 0, phase: 'bloom' },
    { point: 1, phase: 'buds' },
  ],
};

/** A picked rose (HT slice 2): it wilts this long after it is picked, unless it is put in a pot; wilted, it is gone `goneSec` later. */
export const ROSE = { wiltSec: 180, goneSec: 600 } as const;

// ---------- HT slice 3 (11/30): corn, the brassica, the datulip ----------

/** Rows of spots `x` (each a Garden x at the first size) along z from `z0` to `z1` (`n` to a row), as mock3d/layout.ts `row` lays them. */
const rows = (xs: readonly number[], z0: number, z1: number, n: number): Spot[] => xs.flatMap((x) => Array.from({ length: n }, (_, i) => ({ x: gx(x), z: gz(z0 + ((z1 - z0) * i) / (n - 1)) })));

/**
 * Corn (food kind grains; research/ht-gp-gw-night.md, "The Garden's plants"): stalks in the farm's two rows by the right
 * hedge, at the mock-up's eight corn spots (mock3d/layout.ts: gx(168) and gx(157), z 212 to 262). Seed, sprout, a young
 * stalk, then tall, with up to `CORN_SLOTS.length` cobs on it, one more every `everySec` of growth while it has fewer (as
 * the apple tree keeps its apples). A cob never spoils on the stalk; it hangs low enough for a critter to reach
 * (`reachUp`, the low lantern hook's), so a critter picks one as you do. A cob is eaten in `bites` bites, each a go of its
 * own and each a bite of bread's hunger (`LIKE_BREAD.cob`). Left on the ground `goneSec`, it is gone (Rob:
 * "A cob on the ground will eventually disappear"); shuffle bugs may carry it home first (grains, the GF food rule).
 * Popcorn is CK's.
 */
export const CORN_SLOTS: readonly { dx: number; dz: number; up: number }[] = [
  { dx: -1.5, dz: 1, up: 9 },
  { dx: 1.5, dz: -1, up: 12 },
];

export const CORN: PlantKind = {
  id: 'corn',
  type: 'plant',
  name: 'corn',
  thing: 'cornstalk',
  seed: 'seed',
  phases: [
    { id: 'seed', needs: { soil: 'bed', warmth: [0.45, 0.9], water: DAMP }, sec: 60, wetTimes: 2, look: { size: 0.05, shape: 'seed' }, next: 'sprout' },
    { id: 'sprout', needs: { light: SUN, warmth: TOMATO_WARM, water: DAMP }, sec: 180, wetTimes: 2, look: { size: 0.15, shape: 'sprout' }, next: 'stalk' },
    { id: 'stalk', needs: { light: SUN, warmth: TOMATO_WARM, water: DAMP }, sec: 300, wetTimes: 2, look: { size: 0.6, shape: 'young stalk' }, next: 'tall' },
    { id: 'tall', needs: { light: SUN, warmth: TOMATO_WARM }, sec: 0, look: { size: 1, shape: 'tall stalk with cobs' }, gives: { fruit: { most: CORN_SLOTS.length, everySec: 180, steady: true } }, next: 'tall' },
  ],
  spacing: 12,
  soil: 'bed',
  maxPop: 8,
  spawn: { points: rows([168, 157], 212, 262, 4), waitSec: 120 },
  seedKeepsSec: 600,
  fruit: {
    thing: 'cob',
    // (On the stalk or off it, it never ripens on or spoils: off it on the ground, it is gone after `goneSec`.)
    phases: [{ id: 'ripe', sec: Infinity }],
    bites: 4,
    goneSec: 600,
    rotSec: 600,
    seedChance: 0,
    hangR: 3,
    hangUp: 10,
    slots: CORN_SLOTS,
    reachUp: HOOK_REACH,
  },
  // (As the mock-up shows them, row by row: a sprout, a young stalk, two tall ones.)
  start: [
    { point: 0, phase: 'sprout' },
    { point: 1, phase: 'stalk' },
    { point: 2, phase: 'tall' },
    { point: 3, phase: 'tall' },
    { point: 4, phase: 'sprout' },
    { point: 5, phase: 'stalk' },
    { point: 6, phase: 'tall' },
    { point: 7, phase: 'tall' },
  ],
};

/**
 * The brassica's leaves and flowers (HT slice 3): its leaves (`Life.leaves`) grow one every `leafEverySec` of growth, up to
 * `leavesMost`, while it is in leaf or has a head; a critter eats one by biting the plant (half a bite of bread,
 * `LIKE_BREAD.leaf`). In flower it has `flowers` flowers to eat (a snack too), and nectar (core/nectar.ts).
 */
export const BRASSICA_GROWS = { leavesMost: 6, leafEverySec: 60, flowers: 4 } as const;

/**
 * The brassica (food kind greens): in the farm's middle rows, at the mock-up's six spots (gx(140) and gx(124), z 214 to
 * 258). Seed, sprout, then in leaf; left to grow, a head (a part, `brassicahead`: eaten once, like a ripe tomato). If the
 * head isn't taken by the end of `head`, it flowers; cut, it is back in leaf. After flowering it is in leaf again (my call:
 * it doesn't seed or die; the Garden's respawn covers one lost).
 */
export const BRASSICA: PlantKind = {
  id: 'brassica',
  type: 'plant',
  name: 'brassica',
  thing: 'brassica',
  seed: 'seed',
  phases: [
    { id: 'seed', needs: { soil: 'bed', warmth: FLOWER_WARM, water: DAMP }, sec: 60, wetTimes: 2, look: { size: 0.05, shape: 'seed' }, next: 'sprout' },
    { id: 'sprout', needs: { light: SUN, warmth: FLOWER_WARM, water: DAMP }, sec: 180, wetTimes: 2, look: { size: 0.2, shape: 'sprout' }, next: 'leaves' },
    { id: 'leaves', needs: { light: SUN, warmth: FLOWER_WARM, water: DAMP }, sec: 300, wetTimes: 2, look: { size: 0.8, shape: 'leafy rosette' }, next: 'head' },
    { id: 'head', needs: { light: SUN, warmth: FLOWER_WARM, water: DAMP }, sec: 300, wetTimes: 2, look: { size: 1, shape: 'rosette with a head' }, gives: { part: 'brassicahead' }, next: 'flowering', picked: 'leaves' },
    { id: 'flowering', needs: { light: SUN, warmth: FLOWER_WARM }, sec: 600, look: { size: 1, shape: 'tall, in flower' }, next: 'leaves' },
  ],
  spacing: 14,
  soil: 'bed',
  maxPop: 6,
  spawn: { points: rows([140, 124], 214, 258, 3), waitSec: 120 },
  seedKeepsSec: 600,
  // (As the mock-up shows them, row by row: in leaf, with a head, in flower.)
  start: [
    { point: 0, phase: 'leaves' },
    { point: 1, phase: 'head' },
    { point: 2, phase: 'flowering' },
    { point: 3, phase: 'leaves' },
    { point: 4, phase: 'head' },
    { point: 5, phase: 'flowering' },
  ],
};

const MOONLIGHT = { from: ['moon'] as const, at: LIGHTS.moonAt };

/**
 * The datulip (Rob, 11/29: "Your datulip reqs are great"): one, at the mock-up's datulip bed (mock3d/layout.ts, the middle
 * of its three, gx(47), gz(161)). It grows only by moonlight (its phases need the moon: plants.ts `lightAt`, night by
 * things/fruit.ts `nightNow`), and starts grown, so it is in the Garden from the first play. Grown, by day it is a closed
 * tulip; at night an open, pale trumpet, with an aroma that helps a critter nearby fall asleep as the fountain's sound does
 * (core/sleep.ts `lulledAt`). Eaten, a fever, as spoiled food (never deadly); bitten, it isn't eaten up.
 */
export const DATULIP: PlantKind = {
  id: 'datulip',
  type: 'plant',
  name: 'datulip',
  thing: 'datulip',
  seed: 'seed',
  phases: [
    { id: 'seed', needs: { soil: 'bed', light: MOONLIGHT, warmth: FLOWER_WARM, water: DAMP }, sec: 60, wetTimes: 2, look: { size: 0.05, shape: 'seed' }, next: 'sprout' },
    { id: 'sprout', needs: { light: MOONLIGHT, warmth: FLOWER_WARM, water: DAMP }, sec: 180, wetTimes: 2, look: { size: 0.2, shape: 'sprout' }, next: 'bud' },
    { id: 'bud', needs: { light: MOONLIGHT, warmth: FLOWER_WARM }, sec: 240, look: { size: 0.8, shape: 'stalk with a bud' }, next: 'grown' },
    // (Grown for good: by day a closed tulip, at night an open trumpet: its state, crops.ts `tickDatulip`.)
    { id: 'grown', needs: {}, sec: 0, look: { size: 1, shape: 'tulip, open at night' }, next: 'grown' },
  ],
  spacing: 14,
  soil: 'bed',
  maxPop: 1,
  spawn: { points: [{ x: gx(47), z: gz(161) }], waitSec: 600 },
  seedKeepsSec: 600,
  start: [{ point: 0, phase: 'grown' }],
};

/** The fishbowl (GB): its water as warm as its spot; topped up, it holds two (MP3). */
export const BOWL = {
  x: FISHBOWL.x,
  z: FISHBOWL.z,
  /** How high its water is, and how wide inside. */
  up: FISHBOWL.stand + 3,
  r: 3,
  /** Food put down this near it falls in (Rob: "any food dropped on the fish tank"); a bug that wanders this near falls in too. */
  catchWithin: 7,
  /** Its two water levels: 1, and 2 once topped up with the can (Rob: "Max two fish"). */
  levels: 2,
  /** The food button keeps a fish full this long (Rob: "satiates the fish for a long time"). */
  buttonSec: 600,
} as const;

export const GOLDFISH: AnimalKind = {
  id: 'goldfish',
  type: 'animal',
  name: 'goldfish',
  thing: 'goldfish',
  egg: 'egg',
  phases: [
    { id: 'egg', sec: 120, upkeepTimes: 0, size: 0.2 },
    { id: 'young', sec: 300, upkeepTimes: 0.7, size: 0.55 },
    { id: 'adult', sec: 0, upkeepTimes: 1, size: 1 },
  ],
  egging: { warm: [0.55, 0.8], warmTimes: 2, tough: [0.3, 0.85], outsideTimes: 0.5 },
  life: {
    // (Full to empty in about 30 minutes with no food; too hot or too cold, about six times faster.)
    upkeepPerSec: 1 / 1800,
    warmth: [0.3, 0.75],
    outsideTimes: 6,
    foodGives: 0.6,
    restPerSec: 0,
    hurt: 0.3,
    low: 0.3,
    high: 0.7,
    slowBelow: 0.3,
    deadSec: 8,
    start: 0.8,
  },
  home: 'bowl',
  range: BOWL.r,
  speed: 3,
  fleeTimes: 1,
  sees: BOWL.r * 2,
  // (Any food dropped in, and a shuffle bug that falls in: IN5. GF: fruit, greens, grains and meat, by its food kinds.)
  eats: ['fruit', 'greens', 'grains', 'meat'],
  eatsFrom: 'water',
  // (HT slice 2: its look as it was, now from the one rule: loneliness −0.2 (4 times the rule's), boredom −0.04, and its
  // own upset −0.04 and a touch of hunger.)
  watch: { lonelyTimes: 4, moves: true, more: { distress: -0.04, hunger: 0.01 } },
  maxPop: 2,
  spawnWaitSec: 300,
  instincts: [
    { when: [{ sense: 'food', where: 'water' }], act: 'eat', weight: 1, note: 'food in the water: swim to it and eat' },
    { when: [{ sense: 'critter at home', within: 14 }], act: 'go to', weight: 0.6, note: "a critter's face at the glass: swim to that side" },
    { when: [{ sense: 'life force', is: 'low' }], act: 'freeze', weight: 0.8, note: 'low life force: hang still near the bottom' },
    { when: [], act: 'wander', weight: 0.2, note: 'otherwise: swim about the bowl' },
  ],
  chance: 0.15,
  holdSec: 3,
};

/** The shuffle bugs' mound (GB): its food store, and how it comes down (RP8). */
export const MOUND_DEF = {
  /** The store holds this many meals at most; full (`layAt`), the colony lays an egg (RP3), after `eggWaitSec` since the last. */
  storeMost: 6,
  layAt: 4,
  /** Laying takes this many meals out of the store. */
  layCost: 2,
  eggWaitSec: 180,
  /** A critter pushing it this many times within `pushWindowSec`, or jumping on it once, flattens it. */
  pushes: 3,
  pushWindowSec: 60,
  /** How near it a critter's jump has to land to flatten it. */
  jumpWithin: 6,
  /** Flattened, a new-mound egg appears at another of its spawn points after this (Rob: "randomly appears elsewhere in the garden"). */
  newMoundSec: 20,
  /** Its spawn points: where it is, and a few marked spots in the farm. */
  points: [
    { x: MOUND.x, z: MOUND.z },
    { x: FARM.x1 - 14, z: FARM.z1 - 8 },
    { x: (FARM.x0 + FARM.x1) / 2, z: FARM.z1 - 6 },
    { x: FARM.x0 + 16, z: FARM.z0 + 14 },
  ] as readonly Spot[],
  /** How near the mound a bug is home, and where it digs its sleeping hole. */
  homeWithin: 5,
  holeWithin: 9,
  digSec: 3,
} as const;

export const SHUFFLEBUG: AnimalKind = {
  id: 'shufflebug',
  type: 'animal',
  name: 'shuffle bug',
  thing: 'shufflebug',
  egg: 'egg',
  phases: [
    { id: 'egg', sec: 180, upkeepTimes: 0, size: 0.3 },
    { id: 'young', sec: 240, upkeepTimes: 0.7, size: 0.6 },
    { id: 'adult', sec: 0, upkeepTimes: 1, size: 1 },
  ],
  egging: { warm: [0.55, 0.85], warmTimes: 2, tough: [0.2, 0.9], outsideTimes: 0.5 },
  life: {
    // (Full to empty in about 15 minutes. A meal from the store gives a lot back; sleeping in its hole, slowly.)
    upkeepPerSec: 1 / 900,
    warmth: [0.15, 0.9],
    outsideTimes: 3,
    foodGives: 0.5,
    restPerSec: 1 / 120,
    hurt: 0.5,
    low: 0.35,
    high: 0.75,
    slowBelow: 0.3,
    deadSec: 6,
    start: 0.7,
  },
  home: 'mound',
  // (From the mound at the farm's far corner, about as far as the vine bed, where fallen tomatoes are.)
  range: 100,
  // (It scuttles; fleeing, it runs a little faster than a critter walks, 24, so one that keeps its head can get away.)
  speed: 5,
  fleeTimes: 5.2,
  sees: 32,
  // (Fallen fruit, seeds and dropped bread all count; picked things in the basket don't: Rob, "Eats plants from the ground".
  // GF: fruit, greens and grains, by its food kinds: so a pulled leaf, the plant's picked flower and a picked dayflower too.)
  eats: ['fruit', 'greens', 'grains'],
  eatsFrom: 'store',
  // (HT slice 2: watching it scuttle about eases loneliness and boredom a little; curled up as a rock, only loneliness.)
  watch: { lonelyTimes: 1, moves: true },
  maxPop: 5,
  spawnWaitSec: 300,
  instincts: [
    { when: [{ sense: 'critter', within: 30, coming: true }], act: 'flee', weight: 1, urgent: true, note: 'a critter near and coming at it: scurry home' },
    { when: [{ sense: 'carrying', is: true }], act: 'carry home', weight: 0.9, note: 'carrying food: take it home and put it in the store' },
    { when: [{ sense: 'life force', is: 'low' }, { sense: 'store', has: true }], act: 'eat', weight: 0.8, note: 'life force low and the store has food: go home and eat, the colony together' },
    { when: [{ sense: 'life force', is: 'low' }, { sense: 'food', none: true }], act: 'dig', weight: 0.7, note: 'life force low and no food anywhere: dig a hole by the mound and sleep in it' },
    { when: [{ sense: 'food', where: 'ground' }], act: 'pick up', weight: 0.6, note: 'food seen on the ground: go and pick it up' },
    { when: [{ sense: 'food', where: 'up high' }], act: 'climb', weight: 0.55, note: 'food seen up high: climb to it and carry it down' },
    { when: [{ sense: 'kin', within: 40 }], act: 'stay near kin', weight: 0.28, note: 'otherwise: wander near the others' },
    { when: [], act: 'wander', weight: 0.3, note: 'otherwise: wander near home' },
  ],
  chance: 0.15,
  holdSec: 3,
};

/**
 * GF: the shuffle bug plays rock (Rob, 11/29 defaults). Far off, a critter coming at it still makes it flee; once it is
 * too late to run (a critter coming at it within `within`), or it is pushed, hit, patted, picked up or carried, it curls
 * up: still, head and legs in, catching no critter's eye. Bitten, it is hard: upset as chewing a toy (`world.toyBite`),
 * and not eaten. After `peekSec` it peeks out: nothing within `closeWithin`, it runs; something there, it stays a rock,
 * up to `mostSec` in all, then runs whatever is close, and can't curl up again for `againSec`. Held, it stays a rock;
 * put down, it waits `downSec`, then peeks.
 */
export const SHUFFLEBUG_ROCK = {
  within: 10,
  closeWithin: 16,
  peekSec: 8,
  mostSec: 30,
  downSec: 1.5,
  againSec: 5,
} as const;

/**
 * GF step C (Rob, 11/29, note 15: "I should be able to easily separate them like ants. Id also like to be able to basket
 * them ... Ice boxing--another way to reduce population"; and note 3, the bite at home; and note 12, rotten food).
 * - `patchFrom`: a bug you carry this far or more from its mound and put down takes where it landed as its patch; put
 *   down nearer, its patch clears. `carrySlow`: patched, it carries food home at this share of its pace, ant-like.
 * - `basketDrainPerSec`: kept in the Garden basket it stays a rock, with no food and no rest: its life force drains this
 *   much a second instead of its upkeep (full to fading in about 10 minutes). `iceboxTimes`: in the ice box switched on,
 *   this many times as fast (about 3 minutes); switched off, as in the basket.
 * - `rottenMeals`: a rotten food is this many meals to a bug (the store gets them all); `biteMeals`: what a bug bringing
 *   food home eats of it on arrival (its life force fills by this many meals), on top of what goes in the store.
 */
export const BUG_KEEP = {
  patchFrom: 40,
  carrySlow: 0.5,
  basketDrainPerSec: 1 / 600,
  iceboxTimes: 3,
  rottenMeals: 2,
  biteMeals: 1,
} as const;

/** GF step C (note 12): overripe or rotten food, a bug's first pick when it forages. */
export const spoiled = (o: { kind: string; state: string }): boolean => (o.kind === 'tomato' || o.kind === 'fruit' || o.kind === 'apple' || o.kind === 'melon') && (o.state === 'overripe' || o.state === 'rotten');

/**
 * HT slice 2: does this fruit hang out of a critter's reach from the ground (an apple high in its tree: its spot higher
 * than the kind's `reachUp`)? Your hand reaches it anywhere. HT slice 5: or a starfly flying higher than the low lantern
 * hook (`HOOK_REACH`): in the tree, or drifting high; one low over the fountain, or drifting low at night, is in reach.
 */
export function hangsOutOfReach(o: { life?: { of: LivingKindId; stem?: number; slot?: number; up?: number } }): boolean {
  const l = o.life;
  if (l?.of === 'starfly') return (l.up ?? 0) > HOOK_REACH;
  if (!l || l.stem === undefined || l.slot === undefined) return false;
  const f = (LIVING_KINDS[l.of] as PlantKind).fruit;
  return (f?.slots?.[l.slot]?.up ?? 0) > (f?.reachUp ?? Infinity);
}

/** HT slice 2: a whole sweet melon (small or big, not cracked): no food to anyone, the bugs and the fish included. */
export const wholeMelon = (o: { kind: string; state: string }): boolean => o.kind === 'melon' && (o.state === 'unripe' || o.state === 'ripe');

// ---------- HT slice 4: the fliers (research/ht-gp-gw-night.md, "The fliers") ----------

/**
 * The hive (Rob's plan): it holds what the bees bring home, up to `most` honeys; `sipsPerHoney` sips of nectar make one
 * (my number: four bees on the Garden's flowers bring in about one a minute or two while flowers are out). A new bee comes
 * out of it, young, `spawnWaitSec` after there are fewer than the bees' most (no eggs to see).
 */
export const HIVE_DEF = { most: 6, sipsPerHoney: 6, startHoney: 2 } as const;

/**
 * A bee isn't usually aggressive (Rob): a critter within `within` of the hive, on the ground and awake, may get stung, by
 * chance (`perSec`, a chance a second; pushing or hitting the hive, `poked`), only while a bee is home or about it (within
 * `beesWithin`), and never more than once in `againSec`. Never away from the hive; you never get stung. A sting is the
 * hot cauldron's pain (genome `heat.cauldronBurn`, 0.3) and a fall's fright (`world.fallScare`), blamed on the hive, so a
 * Caution starts on it.
 */
export const STING = { within: 12, perSec: 0.03, poked: 0.6, beesWithin: 30, againSec: 20 } as const;

/**
 * The warb's nest, on top of the apple tree's crown (garden.ts `NEST`), out of a critter's reach: up to `most` eggs. An
 * adult warb at its nest, its life force high, lays one `eggWaitSec` after the last while warbs and eggs together are
 * fewer than its most; an egg hatches after `hatchSec`, a young warb in the nest.
 */
export const NEST_DEF = { most: 3, eggWaitSec: 240, hatchSec: 180, atWithin: 3 } as const;

/**
 * The warb sings now and then while awake (`everySec` on average): heard within `reach`, fading to nothing at its edge,
 * it eases loneliness and boredom a little (at its full, `eases`), less than watching the goldfish does. The page gets `sang`
 * in the Garden's log.
 */
export const SONG = { everySec: 30, reach: 60, eases: { loneliness: -0.03, boredom: -0.02 } } as const;

/**
 * The warb feeder (Rob's plan): you or a critter puts in honey, any sweet, or a small fruit (`takes`: a tomato, the
 * houseplant's fruit; an apple or a melon is too big). After `turnSec` it is nectar, `sips` sips' worth (one fill feeds a
 * warb several times); more food put in while it is nectar tops it up by as much, up to `mostSips`. Put in within
 * `within` of its spot. A critter can't drink from it: it is sized for a warb.
 */
export const FEEDER_DEF = { takes: ['tomato', 'fruit'] as readonly KindName[], turnSec: 30, sips: 4, mostSips: 8, within: 7 } as const;

/**
 * The honey jar (Rob's plan): it fills standing by the hive (within `fillWithin`, not in a critter's paws), the way the
 * urn fills at the fountain, one honey every `fillSec` (in your hand, `heldFillSec`), but only with what the hive holds;
 * it holds up to `most`. Eaten from, one honey at a time; put down by the feeder, it pours one honey in.
 */
export const HONEY_JAR_DEF = { most: 6, fillWithin: 14, fillSec: 4, heldFillSec: 2 } as const;

export const BEE: AnimalKind = {
  id: 'bee',
  type: 'animal',
  name: 'spotted bee',
  thing: 'bee',
  egg: 'egg',
  phases: [
    { id: 'egg', sec: 0, upkeepTimes: 0, size: 0.3 },
    { id: 'young', sec: 120, upkeepTimes: 0.7, size: 0.7 },
    { id: 'adult', sec: 0, upkeepTimes: 1, size: 1 },
  ],
  egging: { warm: [0.5, 0.85], warmTimes: 1, tough: [0.2, 0.9], outsideTimes: 1 },
  life: {
    // (Full to empty in about 25 minutes with no nectar; each sip at a flower feeds it; asleep in the hive, slowly back.)
    upkeepPerSec: 1 / 1500,
    warmth: [0.2, 0.9],
    outsideTimes: 2,
    foodGives: 0.15,
    restPerSec: 1 / 300,
    hurt: 0.5,
    low: 0.3,
    high: 0.8,
    slowBelow: 0.2,
    deadSec: 6,
    start: 0.7,
  },
  home: 'hive',
  // (Over the whole Garden from the hive by the left hedge, and over the fence into the Hearth.)
  range: 160,
  // (Slowly: a quarter of a critter's walk.)
  speed: 6,
  fleeTimes: 1,
  sees: 160,
  flies: { cruise: 16, landWithin: 10 },
  eats: ['sweets'],
  eatsFrom: 'nectar',
  // (Rob: watching one eases loneliness a little, and boredom a little while it moves.)
  watch: { lonelyTimes: 1, moves: true },
  maxPop: 4,
  spawnWaitSec: 120,
  instincts: [
    { when: [{ sense: 'night' }], act: 'rest at home', weight: 1, urgent: true, note: 'night: fly home to the hive and sleep' },
    { when: [{ sense: 'laden', is: true }], act: 'carry home', weight: 0.9, note: 'carrying nectar: fly it home to the hive' },
    { when: [{ sense: 'nectar' }], act: 'sip', weight: 0.6, note: 'a flower with nectar: fly to it and sip' },
    { when: [{ sense: 'life force', is: 'low' }], act: 'rest at home', weight: 0.4, note: 'life force low: rest in the hive' },
    { when: [], act: 'wander', weight: 0.2, note: 'otherwise: fly about near the hive' },
  ],
  chance: 0.15,
  holdSec: 4,
};

export const WARB: AnimalKind = {
  id: 'warb',
  type: 'animal',
  name: 'humming warb',
  thing: 'warb',
  egg: 'egg',
  phases: [
    { id: 'egg', sec: NEST_DEF.hatchSec, upkeepTimes: 0, size: 0.25 },
    { id: 'young', sec: 300, upkeepTimes: 0.7, size: 0.65 },
    { id: 'adult', sec: 0, upkeepTimes: 1, size: 1 },
  ],
  egging: { warm: [0.5, 0.85], warmTimes: 1, tough: [0.2, 0.9], outsideTimes: 1 },
  life: {
    // (Full to empty in about 20 minutes with no nectar; a sip gives a fifth back.)
    upkeepPerSec: 1 / 1200,
    warmth: [0.2, 0.9],
    outsideTimes: 2,
    foodGives: 0.2,
    restPerSec: 1 / 300,
    hurt: 0.5,
    low: 0.35,
    high: 0.75,
    slowBelow: 0.2,
    deadSec: 6,
    start: 0.7,
  },
  home: 'nest',
  range: 200,
  // (It darts, but no faster than a third of a critter's walk.)
  speed: 8,
  fleeTimes: 1,
  sees: 200,
  flies: { cruise: 22, landWithin: 12 },
  eats: ['sweets'],
  eatsFrom: 'nectar',
  // (Rob: less than the goldfish: the one rule's loneliness, and boredom while it moves; its song besides, `SONG`.)
  watch: { lonelyTimes: 1, moves: true },
  maxPop: NEST_DEF.most,
  spawnWaitSec: 300,
  instincts: [
    { when: [{ sense: 'night' }], act: 'rest at home', weight: 1, urgent: true, note: 'night: fly home to the nest and sleep' },
    { when: [{ sense: 'life force', is: 'low' }, { sense: 'nectar', feeder: true }], act: 'sip', weight: 0.75, note: 'life force low and nectar in the feeder: fly to it and sip' },
    { when: [{ sense: 'life force', is: 'low' }, { sense: 'nectar' }], act: 'sip', weight: 0.7, note: 'life force low: fly to a flower with nectar and sip' },
    { when: [{ sense: 'life force', is: 'middle' }, { sense: 'nectar', feeder: true }], act: 'sip', weight: 0.5, note: 'nectar in the feeder: fly to it and sip' },
    { when: [{ sense: 'life force', is: 'middle' }, { sense: 'nectar' }], act: 'sip', weight: 0.45, note: 'a flower with nectar: fly to it and sip' },
    { when: [{ sense: 'life force', is: 'high' }, { sense: 'phase', is: 'adult' }], act: 'rest at home', weight: 0.35, note: 'full and grown: sit on the nest (and lay, now and then)' },
    { when: [], act: 'wander', weight: 0.3, note: 'otherwise: flit about the Garden and the Hearth, singing' },
  ],
  chance: 0.15,
  holdSec: 4,
};

// ---------- HT slice 5: the starflies (research/ht-gp-gw-night.md, "Night") ----------

/**
 * The starflies (Rob, 11/29: "When it's night, the starflies light up like fireflies"; "starflies are sometimes out during
 * the day. they like water (fountain)"). `count` of them, solitary and slow. By day each rests still at its own spot in the
 * apple tree's crown (`perchR` from the trunk, `perchBelow` under the canopy's height), out of reach; now and then
 * (`visitChance` each time it weighs what to do, about every `STARFLY.holdSec`) one drifts over to the fountain and hovers
 * low over its water (`waterUp`), and back. At night they come out and drift about: `fountainShare` of their drifts round
 * the fountain (within `fountainWithin`, `lowUp` high), the rest anywhere over the Garden (`highUp`). They glow at night
 * only (moonlight): nothing else about them changes by day. Held, one is at `heldUp` (in a critter's paws).
 *
 * A starfly in a jar (Rob, "correct"): put down (by you, or a critter that carried it) within `jarWithin` of an empty
 * starfly jar, at night, it goes in; by day it flies straight out. When day comes, every one in a jar flies out. A jar
 * hung on a hook holds it at the hook's height (hearth.ts `HOOKS`, less `HOOK_DROP`); on the ground, `jarUp`.
 * Fewer than `count` (in the room and in jars), one comes out at its spot in the tree `STARFLY.spawnWaitSec` later.
 */
export const STARFLY_DEF = {
  count: 5,
  perchR: 14,
  perchBelow: 6,
  visitChance: 0.04,
  waterUp: 5,
  fountainShare: 0.5,
  fountainWithin: 20,
  lowUp: [3, 10] as const,
  highUp: [6, 18] as const,
  heldUp: 6,
  jarWithin: 8,
  jarUp: 3,
} as const;

export const STARFLY: AnimalKind = {
  id: 'starfly',
  type: 'animal',
  name: 'starfly',
  thing: 'starfly',
  egg: 'egg',
  phases: [
    { id: 'egg', sec: 0, upkeepTimes: 0, size: 0.3 },
    { id: 'young', sec: 120, upkeepTimes: 0.7, size: 0.7 },
    { id: 'adult', sec: 0, upkeepTimes: 1, size: 1 },
  ],
  egging: { warm: [0.5, 0.85], warmTimes: 1, tough: [0.2, 0.9], outsideTimes: 1 },
  life: {
    // (It eats nothing it can be given: it tires slowly drifting about, an hour full to empty, and rests in the tree,
    // back in about five minutes. So a whole night left on doesn't harm it.)
    upkeepPerSec: 1 / 3600,
    warmth: [0.1, 0.95],
    outsideTimes: 1.5,
    foodGives: 0,
    restPerSec: 1 / 300,
    hurt: 0.5,
    low: 0.3,
    high: 0.7,
    slowBelow: 0.2,
    deadSec: 6,
    start: 0.8,
  },
  home: 'tree',
  range: 200,
  // (Slow: a sixth of a critter's walk, slower than the bee.)
  speed: 4,
  fleeTimes: 1,
  sees: 0,
  // (Low: it drifts at about a critter's height, so now and then one is in its reach.)
  flies: { cruise: 8, landWithin: 8 },
  eats: [],
  eatsFrom: 'nectar',
  // (Rob's plan: watching one eases loneliness and boredom a little, the one rule's.)
  watch: { lonelyTimes: 1, moves: true },
  maxPop: STARFLY_DEF.count,
  spawnWaitSec: 60,
  instincts: [
    { when: [{ sense: 'night' }, { sense: 'life force', is: 'low' }], act: 'rest at home', weight: 0.8, note: 'night, and tired: rest in the apple tree a while, glowing' },
    { when: [{ sense: 'night' }], act: 'wander', weight: 0.6, urgent: true, note: 'night: come out, glowing, and drift about, often round the fountain' },
    { when: [{ sense: 'night', day: true }, { sense: 'now and then', chance: STARFLY_DEF.visitChance }], act: 'go to', weight: 0.7, note: 'by day, now and then: drift over to the fountain (it likes water), then back' },
    { when: [{ sense: 'night', day: true }], act: 'rest at home', weight: 0.5, urgent: true, note: 'by day: rest still in the apple tree, hard to see' },
  ],
  chance: 0.05,
  // (Solitary and slow: what it starts it keeps at half a minute.)
  holdSec: 30,
};

/** Every living kind, by id. */
export const LIVING_KINDS: Record<LivingKindId, PlantKind | AnimalKind> = {
  tomato: TOMATO,
  dayflower: DAYFLOWER,
  goldfish: GOLDFISH,
  shufflebug: SHUFFLEBUG,
  melon: MELON,
  apple: APPLE,
  rose: ROSE_BUSH,
  corn: CORN,
  brassica: BRASSICA,
  datulip: DATULIP,
  bee: BEE,
  warb: WARB,
  starfly: STARFLY,
};
export const PLANT_KINDS: readonly PlantKind[] = [TOMATO, DAYFLOWER, MELON, APPLE, ROSE_BUSH, CORN, BRASSICA, DATULIP];
export const ANIMAL_KINDS: readonly AnimalKind[] = [GOLDFISH, SHUFFLEBUG, BEE, WARB, STARFLY];

/** Bugs wandering: now and then one sets off anywhere in the place, over the fence (Rob's fence note): this often a wander. */
export const ROAMS = { chance: 0.02 } as const;

/**
 * GF step B: the shuffle bugs forage (Rob, 11/29: they felt half-done; left alone they carried nothing in 20 or 60
 * minutes, staying by the mound). While the colony's store isn't full and a bug sees no food, this share of its wanders
 * go out over the Garden's beds, within its range of the mound, looking; once there, food in sight draws it as before.
 * `overripeOnPlant`: an overripe tomato still hanging (about to fall) is food up high it climbs to and carries down
 * (Rob: "Can crawl up things and carry things down"); ripe and unripe ones it leaves, so it doesn't strip the plants.
 */
export const FORAGE = { chance: 0.8, overripeOnPlant: true } as const;

// ---------- The Garden's things (GA) ----------

/**
 * The watering can: fills by the fountain or the rain barrel (`fillWithin`, in `fillSec`, as the urn fills), and is
 * poured on a spot (`WETNESS.wetsWithin`). The basket holds `basketHolds` picked things. A picked flower in a pot keeps.
 */
export const GARDEN_THINGS = {
  /**
   * GF: poured (let go full), it waters the plants within `WETNESS.wetsWithin`, cools a critter within `pourWithin` (by as
   * much as a cold drink of the fountain's water does: heat.ts `foodHeat`), and puts out a lit torch, a lit candle or the
   * cauldron's fire (its own, GF) within `pourWithin`; none of those, it runs out onto the ground. GF step C (Rob 11/29,
   * note 4): a full can holds `pours` pours (6, GF, Rob 11/29: "double the water can's capacity"; was 3), one each time it is poured (the page's hold to pour sends `water`); filled at
   * the fountain or the barrel, it has all of them again. Poured within `BOWL.catchWithin` of the fishbowl, it tops the
   * bowl up, as its button does. Let go, it just sets down.
   */
  can: { fillSec: 10, fillWithin: 10, fillFrom: [{ x: WHIMSY.rainBarrel.x, z: WHIMSY.rainBarrel.z }] as readonly Spot[], pourWithin: 6, pours: 6 },
  /**
   * GF: the gate in the fence. A critter pushing it while it is shut (not locked) pushes it open, and that is a little fun
   * (`pushFun`, boredom down: so it can learn the push, as it learns any push). Locked, the latch is up out of its reach.
   */
  gate: { pushFun: 0.04 },
  /** GF: the fishbowl's stump is this far round (hearth.ts `WHIMSY_HALF.stump`): moved, it lands only where that much floor is clear. */
  bowlClear: WHIMSY_HALF.stump,
  basketHolds: 4,
  /** How near a pot a picked flower put down goes into it. */
  potWithin: 4,
  /** How near a plant a picker has to be to pick its fruit or flower by tap (the player's reach is anywhere). */
  pickWithin: 6,
} as const;

/**
 * HT slice 3: what's eaten like a bite of bread, as a share of the bread's bite (its hunger, Rob's own number for it when he
 * set one: things/affordance.ts `likeBread`): a corn cob's bite is one; a brassica leaf, and a brassica flower, half.
 */
export const LIKE_BREAD = { cob: 1, leaf: 0.5, flower: 0.5 } as const;

/** HT slice 2: how much a ripe apple eases hunger, the room's apple's (world.ts 'food') and the apple tree's alike. */
export const APPLE_FILL = 0.45;

/**
 * What living things do to a critter (L3, section 8), by its sight of them (`CLASS_DEFS` in world.ts reads these). Eating
 * a bug is learned, never instinct (IN6, Rob 11/28): nothing here makes it want to.
 */
export const CRITTER_EFFECTS = {
  /** Tomatoes: ripe, "Great hunger reduction" (Rob); unripe, sour; overripe, a fever, as the plant's fruit does. */
  unripeTomato: { hunger: -0.1, distress: 0.08 },
  ripeTomato: { hunger: -0.6, distress: -0.05 },
  overripeTomato: { hunger: -0.3 },
  /**
   * HT slice 2, looking at plants (Rob, 11/29: "Looking at a rose bush (or any plant) should not ease boredom. Only potted
   * plants ease a bit of loneliness"; "dayflowers ease a little more upset by day"). A flowering plant (the dayflower in
   * flower or picked, the rose bush in bloom, a picked rose) eases upset when looked at, `flowerLook`; the dayflower by day
   * `dayflowerByDay` more (by day it is the dayflower's −0.1 of before). A potted one, the houseplant's numbers instead
   * (world.ts 'plant in flower'). No plant eases boredom. Until GF the dayflower eased loneliness and boredom −0.1 too.
   */
  flowerLook: { distress: -0.07 },
  dayflowerByDay: { distress: -0.03 },
  /** The seed head: "Eating it slightly increases hungry" (Rob). */
  seedheadEat: { hunger: 0.03 },
  seedEat: { hunger: -0.01 },
  /**
   * HT slice 2, watching animals (Rob, 11/29: "All animals ease loneliness"): every animal eases loneliness this much when
   * a critter watches it, times its kind's `watch.lonelyTimes`; one that moves about eases boredom this much too. The
   * goldfish: 4 times, and its own upset −0.04 and hunger +0.01 (as before); two fish double it (Rob).
   */
  animalWatch: { loneliness: -0.05, boredom: -0.04 },
  /** HT slice 2: a cracked sweet melon's eat (each of three) is a ripe tomato's; a whole one bitten is hard rind (a toy's bite). */
  crackedMelon: { hunger: -0.6, distress: -0.05 },
  /** HT slice 2: the apples. Ripe, the room's apple's (`APPLE_FILL`, its calm the genome's `appleCalm`); unripe and overripe, the tomato's. */
  unripeApple: { hunger: -0.1, distress: 0.08 },
  overripeApple: { hunger: -0.3 },
  /** HT slice 2: the rose's scent (its `aroma`): within `roseScentReach` upset eases this much a second (the candle's glow eases 0.004). */
  roseScent: { distress: -0.002 },
  roseScentReach: 20,
  roseColour: 0.2,
  /** HT slice 3: a brassica's head, eaten once: a ripe tomato's. */
  brassicaHead: { hunger: -0.6, distress: -0.05 },
  /** HT slice 3: the datulip bitten: bitter (the fruits' upset when a food eases nothing), and a fever, as spoiled food. */
  datulipBitter: { distress: 0.05 },
  /** A shuffle bug eaten: a small snack, and the bug dies (Rob). */
  bugEat: { hunger: -0.08 },
  /** Small things: their moving catches its eye only this near (a bug scuttling, a fish swimming), not across the place. */
  bugSeenWithin: 40,
  fishSeenWithin: 30,
  /**
   * And the Garden's colours and smells (a ripe tomato, a flower, an overripe tomato) catch its eye only this near: from
   * the Hearth they don't draw it out across the place, away from its food (GA balance, step 4).
   */
  colourSeenWithin: 60,
  /** How much each catches its eye: a ripe tomato's and a flower's colour, an overripe tomato's smell. */
  tomatoColour: 0.15,
  flowerColour: 0.2,
  overripeSmell: 0.15,
} as const satisfies Record<string, Partial<Record<DriveName, number>> | number>;
