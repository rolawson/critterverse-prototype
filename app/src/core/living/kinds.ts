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
import { FISHBOWL, WHIMSY, WHIMSY_HALF } from '../hearth.ts';
import { FARM, MOUND, TRELLIS, gx, gz } from '../garden.ts';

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
export type LivingKindId = 'tomato' | 'dayflower' | 'goldfish' | 'shufflebug';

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
    /** Fruit grow on it, one every `everySec` of growth, up to `most` (the tomato's 3). */
    fruit?: { most: number; everySec: number };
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
  phases: readonly { id: 'unripe' | 'ripe' | 'overripe'; sec: number }[];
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
  | { sense: 'store'; has: boolean };

/** What an instinct can do (IN4). */
export type Act = 'wander' | 'go to' | 'eat' | 'pick up' | 'carry home' | 'put down' | 'rest at home' | 'flee' | 'freeze' | 'stay near kin' | 'dig' | 'climb';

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
  home: 'bowl' | 'mound';
  range: number;
  speed: number;
  fleeTimes: number;
  /** How far it sees food and critters. */
  sees: number;
  /**
   * What it eats, by instinct (IN5): food kinds (GF, `FOOD_OF`), other animals among them (meat), never its own kind
   * (`eatsThing`). And from where: food in its water, or its home's store.
   */
  eats: readonly FoodKind[];
  eatsFrom: 'water' | 'store';
  /** The most alive in the place at once, eggs included (MP1). */
  maxPop: number;
  /** When none is left (no live ones, no eggs), an egg appears at a spawn point after this (RP6). */
  spawnWaitSec: number;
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
export const spoiled = (o: { kind: string; state: string }): boolean => (o.kind === 'tomato' || o.kind === 'fruit') && (o.state === 'overripe' || o.state === 'rotten');

/** Every living kind, by id. */
export const LIVING_KINDS: Record<LivingKindId, PlantKind | AnimalKind> = {
  tomato: TOMATO,
  dayflower: DAYFLOWER,
  goldfish: GOLDFISH,
  shufflebug: SHUFFLEBUG,
};
export const PLANT_KINDS: readonly PlantKind[] = [TOMATO, DAYFLOWER];
export const ANIMAL_KINDS: readonly AnimalKind[] = [GOLDFISH, SHUFFLEBUG];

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
 * What living things do to a critter (L3, section 8), by its sight of them (`CLASS_DEFS` in world.ts reads these). Eating
 * a bug is learned, never instinct (IN6, Rob 11/28): nothing here makes it want to.
 */
export const CRITTER_EFFECTS = {
  /** Tomatoes: ripe, "Great hunger reduction" (Rob); unripe, sour; overripe, a fever, as the plant's fruit does. */
  unripeTomato: { hunger: -0.1, distress: 0.08 },
  ripeTomato: { hunger: -0.6, distress: -0.05 },
  overripeTomato: { hunger: -0.3 },
  /** Looking at a flowering dayflower (or a picked one, or one in a pot) eases upset, lonely and bored (Rob). */
  dayflowerLook: { distress: -0.1, loneliness: -0.1, boredom: -0.1 },
  /** The seed head: "Eating it slightly increases hungry" (Rob). */
  seedheadEat: { hunger: 0.03 },
  seedEat: { hunger: -0.01 },
  /** The goldfish: eases lonely a lot, bored and upset a little, slightly raises hunger; two fish double it (Rob). */
  goldfishLook: { loneliness: -0.2, boredom: -0.04, distress: -0.04, hunger: 0.01 },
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
