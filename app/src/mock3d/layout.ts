// The Hearth and the Garden mock-up (research/hearth-garden.md, section 11): where everything stands, in the rules' own
// room units. Look only: nothing here is the game. Every builder of the mock-up reads its spots from this one file, so
// the Hearth, the Garden and the plants line up.
//
// x runs 0 to 252, left to right as seen from the front (the camera's usual side).
// (The first mock-up's bungalow Hearth, 11/28 morning, is in git history: commit 515ab32.)
// z runs from the Hearth's back wall (0) toward the front gate (319). The Hearth is z 0 to 169 (its fence), the Garden 169 to 319.
// (HH, 11/28: the Hearth is 1.4 times bigger than the first mock-up's 180 by 120; the Garden, first drawn 180 wide, now
// spans the same width and sits behind the fence. Its spots below are written at the first size and mapped by `gx`/`gz`.)
// y is height above the ground. A critter is about 12 high and 12 across.

import { COURT, DECKS, FENCE, LEVELS, SLIDE, TORCH_POST, WHIMSY as CORE_WHIMSY, polar } from '../core/hearth.ts';
import { ROOMS } from '../core/world.ts';

/** The Garden's depth, from the fence back to the front hedge. */
const GARDEN_DEPTH = 150;
export const PLACE = { width: 252, depth: FENCE.z + GARDEN_DEPTH, hearthDepth: FENCE.z } as const;

/** The first mock-up's size (a Hearth 180 wide and 120 deep, then the Garden), which the Garden's spots are written at. */
const OLD = { width: 180, hearthDepth: 120 } as const;
const STRETCH = PLACE.width / OLD.width;
/** A Garden x written at the first size, in the room now (wider by the Hearth's 1.4). */
export const gx = (x: number): number => x * STRETCH;
/** A Garden z written at the first size, in the room now (behind the fence instead of the old 120). */
export const gz = (z: number): number => z + (PLACE.hearthDepth - OLD.hearthDepth);
/** A Hearth spot written at the first size, kept round the Hearth's middle. */
const hx = (x: number): number => COURT.cx + (x - OLD.width / 2) * STRETCH;
const hz = (z: number): number => COURT.cz + (z - OLD.hearthDepth / 2) * STRETCH;


export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}
/** A Garden rect written at the first size, in the room now. */
export const gRect = (x0: number, x1: number, z0: number, z1: number): Rect => ({ x0: gx(x0), x1: gx(x1), z0: gz(z0), z1: gz(z1) });

// ---------- The Hearth: a fire-ring courtyard (Rob, 11/28: "Fire-ring courtyard") ----------
//
// An open stone courtyard with the fire ring at its very middle, under a living tree whose crown is the roof. The back
// is hollow (Rob, 11/28: "directly behind the hearth could be more scaffolded, and the entire area below the bedroom
// could then be utilized"): the bedroom is a deck on lashed branch poles wrapped round the trunk, and the playroom is on
// the ground underneath it. A plank ramp on poles climbs the left side to a landing (where the slide starts) and on up
// to the bedroom deck. The pantry is on the ground at the right. The front is open toward the Garden, which a low fence
// and gate shut off (in the Garden's section). Natural things: stone, lashed poles, planks, woven willow, the tree.
//
// Angles are in degrees round the fire, seen from above: 0 is +x (right), 90 is +z (the front, toward the Garden),
// 180 is left, 270 the back. A spot at angle a and radius r is x = cx + r cos a, z = cz + r sin a.

// The Hearth's shape (LEVELS, COURT, Arc, DECKS, GROUND, STONES, STONE_R, TREE, FENCE, FISHBOWL) is rules data now,
// shared with the game: core/hearth.ts. Re-exported here so every builder of the mock-up still reads it from this file.
export { LEVELS, COURT, DECKS, GROUND, STONES, STONE_R, TREE, FENCE, FISHBOWL, SLIDE } from '../core/hearth.ts';
/** The rules' whimsy, with the slide (rules data now, `SLIDE` and `ROOMS.hearth.slide`) in the mock-up's old shape, until
 *  the mock-up draws it from `SLIDE` (HH, 11/28: the Hearth 1.4 times bigger, the slide a way down). */
export const WHIMSY = {
  ...CORE_WHIMSY,
  slide: { topX: SLIDE.top.x, topZ: SLIDE.top.z, topY: SLIDE.top.up, footX: SLIDE.foot.x, footZ: SLIDE.foot.z },
} as const;
export type { Arc } from '../core/hearth.ts';
/** Poles under the decks and ramps: about this far apart, lashed with crossed braces. Low stone footings under each. */
export const POLES = { apart: 16, thick: 1.6 } as const;
/** Woven willow rails on every deck and ramp edge, open only where the spiral runs on, at the slide and at the trunk.
 *  How high above the walking surface. The pantry has a low stone kerb on its outer edge (kerb high). */
export const RAILS = { willow: 6, kerb: 2.5 } as const;

export interface Spot {
  /** A thing kind from the game (core/types.ts KINDS), drawn by its own 3D shape (view3d/things3d.ts SHAPES). */
  kind: string;
  x: number;
  z: number;
  /** Height it stands at (the ground, a deck, a stone, the air). */
  y: number;
  /** A state to show, if the thing has one (lit, playing, on). */
  on?: boolean;
}

/** Where the game puts a thing in the Hearth (core/world.ts ROOMS.hearth): the mock-up draws today's things there, so
 *  the two never drift apart (HH step 3 moved several, for the critters' sake). */
const gameSpot = (kind: string): { x: number; z: number } => {
  const t = ROOMS.hearth.things.find((r) => r.kind === kind && !r.away);
  return { x: t?.x ?? 0, z: t?.z ?? 0 };
};

/** Today's things in their new spots: where the game has them, at the height the mock-up shows. */
export const HEARTH_THINGS: readonly Spot[] = [
  // The fire ring, at the middle: the cauldron hangs over it on a tripod; the torch on its post at the ring's edge.
  { kind: 'cauldron', ...gameSpot('cauldron'), y: 0, on: true },
  { kind: 'torch', ...gameSpot('torch'), y: TORCH_POST.high, on: true },
  // Pantry, on the ground (right), and the soup by the fire.
  { kind: 'soup', ...gameSpot('soup'), y: 0 },
  { kind: 'urn', ...gameSpot('urn'), y: 0 },
  { kind: 'breadbox', ...gameSpot('breadbox'), y: 4 },
  { kind: 'bread', ...gameSpot('bread'), y: 0 },
  { kind: 'icebox', ...gameSpot('icebox'), y: 0, on: true },
  { kind: 'fountain', ...gameSpot('fountain'), y: 0 },
  // By the open front: today's potted plant.
  { kind: 'plant', ...gameSpot('plant'), y: 0 },
  // Playroom, on the ground under the bedroom deck.
  { kind: 'ball', ...gameSpot('ball'), y: 0 },
  { kind: 'trampoline', ...gameSpot('trampoline'), y: 0 },
  { kind: 'jack', ...gameSpot('jack'), y: 0 },
  { kind: 'doll', ...gameSpot('doll'), y: 0 },
  { kind: 'jambox', ...gameSpot('jambox'), y: 0, on: true },
  { kind: 'lamp', ...gameSpot('lamp'), y: 0, on: true },
  // The fan bot flies over the open courtyard; the floating platform hangs above the landing.
  { kind: 'fan', ...gameSpot('fan'), y: 24 },
  { kind: 'platform', ...gameSpot('platform'), y: 33 },
  // Bedroom, on the deck round the tree.
  { kind: 'bed', ...gameSpot('bed'), y: LEVELS.bed },
  { kind: 'candle', ...gameSpot('candle'), y: LEVELS.bed, on: true },
];

// (Whimsy, Rob 11/28, drawn by whimsy.ts: its spots are rules data now, core/hearth.ts, so the solid pieces the critters
// walk round stand where it is drawn. Re-exported above.)

// ---------- The Garden ----------

export const GARDEN = { z0: FENCE.z, z1: PLACE.depth } as const;
/** Stepping stones from the porch step down the middle to the gate, 16 wide, centred on the fence's gate. */
export const PATH = { x0: FENCE.gate.x - 8, x1: FENCE.gate.x + 8, z0: gz(124), z1: gz(266) } as const;
/** The gate in the front hedge: the future way out to the rest of Hearthstead, shut for now. */
export const GATE = { x: FENCE.gate.x, z: PLACE.depth, wide: 20 } as const;
export const HEDGE = { high: 7, thick: 4 } as const;
export const FOUNTAIN = { x: gx(66), z: gz(134) } as const;
export const WATERING_CAN = { x: gx(54), z: gz(132) } as const;
/** Potting bench, with three pots on it (an empty one, a rose, a dayflower) and the basket beside it. */
export const BENCH = { ...gRect(108, 134, 126, 134), y: 8 } as const;
export const POTS: readonly { x: number; z: number; flower: 'none' | 'rose' | 'dayflower' }[] = [
  { x: gx(112), z: gz(130), flower: 'none' },
  { x: gx(121), z: gz(130), flower: 'rose' },
  { x: gx(130), z: gz(130), flower: 'dayflower' },
];
export const BASKET = { x: gx(142), z: gz(132) } as const;

export type PlantKind = 'dayflower' | 'tomato' | 'brassica' | 'melon' | 'corn' | 'appletree' | 'rosebush' | 'datulip';
/** Each plant's stages, first to last. The mock-up shows them side by side. */
export const PLANT_STAGES = {
  dayflower: ['seedbag', 'sprout', 'young', 'flower', 'seedhead'],
  tomato: ['sprout', 'green', 'ripe', 'overripe'],
  brassica: ['leaves', 'head', 'flowering'],
  melon: ['vine', 'small', 'big', 'cracked'],
  corn: ['sprout', 'young', 'tall', 'cobs'],
  appletree: ['grown'],
  rosebush: ['buds', 'bloom'],
  datulip: ['bud', 'tulip', 'datura'],
} as const satisfies Record<PlantKind, readonly string[]>;
export type PlantStage<K extends PlantKind> = (typeof PLANT_STAGES)[K][number];

export interface PlantSpot {
  kind: PlantKind;
  stage: string;
  x: number;
  z: number;
}

export const FLOWER_GARDEN: Rect = gRect(4, 78, 142, 222);
export const DATULIP_BED: Rect = gRect(28, 66, 150, 172);
export const VINE_GARDEN: Rect = gRect(104, 176, 142, 196);
/** One long trellis, its posts and arches along x, the tomatoes growing up it. */
export const TRELLIS = { x0: gx(108), x1: gx(174), z: gz(150), high: 24 } as const;
export const FARM: Rect = gRect(104, 176, 206, 266);
/** The apple tree: trunk and round canopy. Some apples hang low enough for a critter (below about 18). */
export const APPLE_TREE = { x: gx(40), z: gz(238), trunk: 5, canopy: 26, canopyY: 40 } as const;

function row(kind: PlantKind, x: number, z0: number, z1: number, stages: readonly string[]): PlantSpot[] {
  return stages.map((stage, i) => ({ kind, stage, x: gx(x), z: gz(z0 + ((z1 - z0) * i) / Math.max(1, stages.length - 1)) }));
}

/** Every plant in the mock-up, each kind with its stages side by side. */
export const PLANTS: readonly PlantSpot[] = [
  ...row('dayflower', 10, 150, 214, PLANT_STAGES.dayflower),
  ...PLANT_STAGES.datulip.map((stage, i) => ({ kind: 'datulip' as const, stage, x: gx(34 + i * 13), z: gz(161) })),
  { kind: 'rosebush', stage: 'bloom', x: gx(66), z: gz(202) },
  { kind: 'rosebush', stage: 'buds', x: gx(50), z: gz(210) },
  ...PLANT_STAGES.tomato.map((stage, i) => ({ kind: 'tomato' as const, stage, x: gx(116 + i * 18), z: gz(152) })),
  ...PLANT_STAGES.melon.map((stage, i) => ({ kind: 'melon' as const, stage, x: gx(114 + i * 18), z: gz(182) })),
  ...row('corn', 168, 212, 262, PLANT_STAGES.corn),
  ...row('corn', 157, 212, 262, PLANT_STAGES.corn),
  ...row('brassica', 140, 214, 258, PLANT_STAGES.brassica),
  ...row('brassica', 124, 214, 258, PLANT_STAGES.brassica),
  { kind: 'appletree', stage: 'grown', x: APPLE_TREE.x, z: APPLE_TREE.z },
];

export type ProduceKind = 'apple' | 'tomato' | 'cob' | 'melon' | 'seedbag' | 'rose' | 'dayflower' | 'honey';
/** Loose things lying about: picked, fallen or in the basket. */
export const PRODUCE: readonly { kind: ProduceKind; stage: string; x: number; z: number; y?: number }[] = [
  { kind: 'apple', stage: 'unripe', x: gx(30), z: gz(256) },
  { kind: 'apple', stage: 'ripe', x: gx(38), z: gz(260) },
  { kind: 'apple', stage: 'overripe', x: gx(50), z: gz(258) },
  { kind: 'tomato', stage: 'ripe', x: gx(142), z: gz(132), y: 3 },
  { kind: 'cob', stage: 'ripe', x: gx(150), z: gz(240) },
  { kind: 'honey', stage: 'full', x: gx(20), z: gz(262) },
];

export type AnimalKind = 'goldfish' | 'fishbowl' | 'shufflebug' | 'mound' | 'bugegg' | 'bee' | 'hive' | 'warb' | 'nest';
export const HIVE = { x: gx(12), z: gz(256), stool: 7 } as const;
export const MOUND = { x: gx(114), z: gz(260) } as const;
/** On top of the crown, where a camera from above sees it (inside the crown it would be hidden). */
export const NEST = { x: gx(40), z: gz(238), y: 64 } as const;
export const ANIMALS: readonly { kind: AnimalKind; x: number; z: number; y: number; turn?: number; note?: string }[] = [
  { kind: 'hive', x: HIVE.x, z: HIVE.z, y: 0 }, // its stool is part of its shape
  { kind: 'bee', x: gx(18), z: gz(246), y: 14, turn: 0.6 },
  { kind: 'bee', x: gx(13), z: gz(204), y: 26, turn: 2.0, note: 'at the dayflower' },
  { kind: 'bee', x: gx(36), z: gz(228), y: 18, turn: -1.2 },
  { kind: 'mound', x: MOUND.x, z: MOUND.z, y: 0 },
  { kind: 'shufflebug', x: gx(122), z: gz(252), y: 0, turn: 2.4 },
  { kind: 'shufflebug', x: gx(130), z: gz(240), y: 0, turn: 0.4 },
  { kind: 'shufflebug', x: gx(126), z: gz(232), y: 0, turn: -0.8, note: 'carrying a fallen tomato' },
  { kind: 'bugegg', x: gx(64), z: gz(186), y: 0 },
  { kind: 'nest', x: NEST.x, z: NEST.z, y: NEST.y },
  { kind: 'warb', x: gx(15), z: gz(196), y: 24, turn: 1.6, note: 'sipping a dayflower' },
];

/** Two critters (the rules allow two in a place). */
export const CRITTERS: readonly { x: number; z: number; y: number; seed: number; state: string; action?: string; turn: number }[] = [
  { x: hx(84), z: hz(40), y: 0, seed: 11, state: 'happy', turn: 0.4 }, // in the playroom, under the bedroom deck
  { x: gx(78), z: gz(146), y: 0, seed: 23, state: 'content', turn: -0.6 }, // on the path, by the fountain and the watering can
];

// ---------- Labels (for reading the plan only; the game itself keeps its no-English rule) ----------

const landingMid = polar((DECKS.landing.from + DECKS.landing.to) / 2, (DECKS.landing.r0 + DECKS.landing.r1) / 2);
const slideMid = { x: (SLIDE.top.x + SLIDE.foot.x) / 2, z: (SLIDE.top.z + SLIDE.foot.z) / 2 };

export const LABELS: readonly { text: string; sub: string; x: number; z: number; y: number }[] = [
  { text: 'Fire ring', sub: 'cooking, the middle', x: hx(90), z: hz(60), y: 22 },
  { text: 'Pantry', sub: 'ground, root cellar', x: hx(146), z: hz(64), y: 20 },
  { text: 'Playroom', sub: 'ground, under the bedroom', x: hx(62), z: hz(30), y: 18 },
  { text: 'Bedroom', sub: `deck, ${LEVELS.bed} up, round the tree`, x: hx(104), z: hz(18), y: LEVELS.bed + 18 },
  { text: 'Landing', sub: `${LEVELS.landing} up, the slide`, x: landingMid.x, z: landingMid.z, y: LEVELS.landing + 12 },
  { text: 'Slide', sub: 'down from the bedroom', x: slideMid.x, z: slideMid.z, y: LEVELS.bed + 2 },
  { text: 'Fence and gate', sub: 'keeps animals out', x: hx(140), z: FENCE.z, y: 14 },
  { text: 'Flower garden', sub: 'dayflowers, datulips, roses, bees', x: gx(44), z: gz(158), y: 34 },
  { text: 'Vine garden', sub: 'tomatoes, melons', x: gx(140), z: gz(166), y: 32 },
  { text: 'Farm', sub: 'corn, brassica, shuffle bugs', x: gx(140), z: gz(236), y: 30 },
  { text: 'Apple tree', sub: 'warb nest on top', x: gx(40), z: gz(250), y: 72 },
  { text: 'Gate', sub: 'to Hearthstead (shut)', x: GATE.x, z: GATE.z, y: 14 },
];
