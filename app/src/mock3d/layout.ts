// The Hearth and the Garden mock-up (research/hearth-garden.md, section 11): where everything stands, in the rules' own
// room units. Look only: nothing here is the game. Every builder of the mock-up reads its spots from this one file, so
// the Hearth, the Garden and the plants line up.
//
// x runs 0 to 180, left to right as seen from the front (the camera's usual side).
// z runs from the Hearth's back wall (0) toward the front gate (270). The Hearth is z 0 to 120, the Garden 120 to 270.
// y is height above the ground. A critter is about 12 high and 12 across.

export const PLACE = { width: 180, depth: 270, hearthDepth: 120 } as const;

/** Heights of the Hearth's three levels. */
export const LEVELS = { ground: 0, deck: 14, loft: 28 } as const;

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

// ---------- The Hearth ----------

/** Playroom deck, over the back left. Rails on its front (z1) and right (x1) edges, open where the steps arrive. */
export const DECK = { x0: 0, x1: 90, z0: 0, z1: 80, y: LEVELS.deck, thick: 1.6 } as const;
/** Bedroom loft, back left corner, under the roof. Rails on its front (z1) and right (x1) edges, open at the ladder. */
export const LOFT = { x0: 0, x1: 46, z0: 0, z1: 38, y: LEVELS.loft, thick: 1.6 } as const;
/** Wide steps along the left wall: the ground at zBottom up to the deck's front edge at zTop. */
export const STEPS = { x0: 2, x1: 16, zTop: 80, zBottom: 110, count: 7 } as const;
/** Ladder from the deck up to the loft, leaning on the loft's right edge. */
export const LADDER = { x: 49, z: 20, from: LEVELS.deck, to: LEVELS.loft } as const;
/** Stone chimney and hearth fire at the kitchen's back. */
export const CHIMNEY = { x0: 136, x1: 172, z0: 0, z1: 14, top: 64 } as const;
/** Kitchen shelf for the ice box (today's low shelf). */
export const KITCHEN_SHELF = { x0: 160, x1: 180, z0: 0, z1: 12, y: 9 } as const;
/** Stoop for the bread box (today's stoop). */
export const STOOP = { x0: 162, x1: 180, z0: 30, z1: 50, y: 2.5 } as const;
/** Half walls at the sides: how high, and how far forward they run. */
export const HALF_WALL = { high: 8, z1: 84 } as const;
/** Back wall height under the roof, and the roofs (ridge heights). The kitchen's roof reaches further forward. */
export const BACK_WALL = { high: 44 } as const;
export const ROOF = {
  /** Gable over the deck and loft: eaves at the sides, ridge along x. */
  play: { x0: -4, x1: 94, z0: -4, z1: 86, eave: 40, ridge: 52 },
  /** Lean-to over the kitchen, high at the back wall, low at the front. */
  kitchen: { x0: 90, x1: 184, z0: -4, z1: 98, back: 44, front: 30 },
} as const;
/** Posts holding up the roofs' front edges (x, z). */
export const POSTS: readonly [number, number][] = [
  [0, 84],
  [46, 84],
  [90, 84],
  [90, 98],
  [136, 98],
  [180, 98],
];
/** Round window in the back wall of the loft. */
export const LOFT_WINDOW = { x: 22, y: LEVELS.loft + 9, r: 5 } as const;
/** The playroom's round rug. */
export const RUG = { x: 50, z: 46, r: 16 } as const;
/** The fishbowl on its stand, on the porch. */
export const FISHBOWL = { x: 60, z: 104, stand: 6, fish: 2 } as const;

export interface Spot {
  /** A thing kind from the game (core/types.ts KINDS), drawn by its own 3D shape (view3d/things3d.ts SHAPES). */
  kind: string;
  x: number;
  z: number;
  /** Height it stands at (a level, a shelf, the air). */
  y: number;
  /** A state to show, if the thing has one (lit, playing, on). */
  on?: boolean;
}

/** Today's things in their new spots. */
export const HEARTH_THINGS: readonly Spot[] = [
  // Kitchen, on the ground.
  { kind: 'cauldron', x: 150, z: 14, y: 0, on: true },
  { kind: 'torch', x: 130, z: 2, y: 30, on: true },
  { kind: 'soup', x: 126, z: 24, y: 0 },
  { kind: 'urn', x: 112, z: 28, y: 0 },
  { kind: 'breadbox', x: 171, z: 40, y: STOOP.y },
  { kind: 'bread', x: 156, z: 44, y: 0 },
  { kind: 'icebox', x: 171, z: 6, y: KITCHEN_SHELF.y, on: true },
  // Porch, on the ground.
  { kind: 'plant', x: 30, z: 108, y: 0 },
  // Playroom, on the deck.
  { kind: 'ball', x: 58, z: 54, y: LEVELS.deck },
  { kind: 'trampoline', x: 22, z: 58, y: LEVELS.deck },
  { kind: 'jack', x: 74, z: 16, y: LEVELS.deck },
  { kind: 'doll', x: 38, z: 70, y: LEVELS.deck },
  { kind: 'jambox', x: 82, z: 72, y: LEVELS.deck, on: true },
  { kind: 'lamp', x: 8, z: 46, y: LEVELS.deck, on: true },
  { kind: 'fan', x: 44, z: 76, y: LEVELS.deck + 24 },
  { kind: 'platform', x: 70, z: 48, y: LEVELS.deck + 19 },
  // Bedroom, in the loft.
  { kind: 'bed', x: 22, z: 18, y: LEVELS.loft },
  { kind: 'candle', x: 40, z: 8, y: LEVELS.loft, on: true },
];

// ---------- The Garden ----------

export const GARDEN = { z0: 120, z1: 270 } as const;
/** Stepping stones from the porch step down the middle to the gate. */
export const PATH = { x0: 82, x1: 98, z0: 124, z1: 266 } as const;
/** The gate in the front hedge: the future way out to the rest of Hearthstead, shut for now. */
export const GATE = { x: 90, z: 270, wide: 20 } as const;
export const HEDGE = { high: 7, thick: 4 } as const;

export const FOUNTAIN = { x: 66, z: 134 } as const;
export const WATERING_CAN = { x: 54, z: 132 } as const;
/** Potting bench, with three pots on it (an empty one, a rose, a dayflower) and the basket beside it. */
export const BENCH = { x0: 108, x1: 134, z0: 126, z1: 134, y: 8 } as const;
export const POTS: readonly { x: number; z: number; flower: 'none' | 'rose' | 'dayflower' }[] = [
  { x: 112, z: 130, flower: 'none' },
  { x: 121, z: 130, flower: 'rose' },
  { x: 130, z: 130, flower: 'dayflower' },
];
export const BASKET = { x: 142, z: 132 } as const;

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

export const FLOWER_GARDEN: Rect = { x0: 4, x1: 78, z0: 142, z1: 222 };
export const DATULIP_BED: Rect = { x0: 28, x1: 66, z0: 150, z1: 172 };
export const VINE_GARDEN: Rect = { x0: 104, x1: 176, z0: 142, z1: 196 };
/** One long trellis, its posts and arches along x, the tomatoes growing up it. */
export const TRELLIS = { x0: 108, x1: 174, z: 150, high: 24 } as const;
export const FARM: Rect = { x0: 104, x1: 176, z0: 206, z1: 266 };
/** The apple tree: trunk and round canopy. Some apples hang low enough for a critter (below about 18). */
export const APPLE_TREE = { x: 40, z: 238, trunk: 5, canopy: 26, canopyY: 40 } as const;

function row(kind: PlantKind, x: number, z0: number, z1: number, stages: readonly string[]): PlantSpot[] {
  return stages.map((stage, i) => ({ kind, stage, x, z: z0 + ((z1 - z0) * i) / Math.max(1, stages.length - 1) }));
}

/** Every plant in the mock-up, each kind with its stages side by side. */
export const PLANTS: readonly PlantSpot[] = [
  ...row('dayflower', 10, 150, 214, PLANT_STAGES.dayflower),
  ...PLANT_STAGES.datulip.map((stage, i) => ({ kind: 'datulip' as const, stage, x: 34 + i * 13, z: 161 })),
  { kind: 'rosebush', stage: 'bloom', x: 66, z: 202 },
  { kind: 'rosebush', stage: 'buds', x: 50, z: 210 },
  ...PLANT_STAGES.tomato.map((stage, i) => ({ kind: 'tomato' as const, stage, x: 116 + i * 18, z: 152 })),
  ...PLANT_STAGES.melon.map((stage, i) => ({ kind: 'melon' as const, stage, x: 114 + i * 18, z: 182 })),
  ...row('corn', 168, 212, 262, PLANT_STAGES.corn),
  ...row('corn', 157, 212, 262, PLANT_STAGES.corn),
  ...row('brassica', 140, 214, 258, PLANT_STAGES.brassica),
  ...row('brassica', 124, 214, 258, PLANT_STAGES.brassica),
  { kind: 'appletree', stage: 'grown', x: APPLE_TREE.x, z: APPLE_TREE.z },
];

export type ProduceKind = 'apple' | 'tomato' | 'cob' | 'melon' | 'seedbag' | 'rose' | 'dayflower' | 'honey';
/** Loose things lying about: picked, fallen or in the basket. */
export const PRODUCE: readonly { kind: ProduceKind; stage: string; x: number; z: number; y?: number }[] = [
  { kind: 'apple', stage: 'unripe', x: 30, z: 256 },
  { kind: 'apple', stage: 'ripe', x: 38, z: 260 },
  { kind: 'apple', stage: 'overripe', x: 50, z: 258 },
  { kind: 'tomato', stage: 'ripe', x: 142, z: 132, y: 3 },
  { kind: 'cob', stage: 'ripe', x: 150, z: 240 },
  { kind: 'honey', stage: 'full', x: 20, z: 262 },
];

export type AnimalKind = 'goldfish' | 'fishbowl' | 'shufflebug' | 'mound' | 'bugegg' | 'bee' | 'hive' | 'warb' | 'nest';
export const HIVE = { x: 12, z: 256, stool: 7 } as const;
export const MOUND = { x: 114, z: 260 } as const;
/** On top of the crown, where a camera from above sees it (inside the crown it would be hidden). */
export const NEST = { x: 40, z: 238, y: 64 } as const;
export const ANIMALS: readonly { kind: AnimalKind; x: number; z: number; y: number; turn?: number; note?: string }[] = [
  { kind: 'hive', x: HIVE.x, z: HIVE.z, y: 0 }, // its stool is part of its shape
  { kind: 'bee', x: 18, z: 246, y: 14, turn: 0.6 },
  { kind: 'bee', x: 13, z: 204, y: 26, turn: 2.0, note: 'at the dayflower' },
  { kind: 'bee', x: 36, z: 228, y: 18, turn: -1.2 },
  { kind: 'mound', x: MOUND.x, z: MOUND.z, y: 0 },
  { kind: 'shufflebug', x: 122, z: 252, y: 0, turn: 2.4 },
  { kind: 'shufflebug', x: 130, z: 240, y: 0, turn: 0.4 },
  { kind: 'shufflebug', x: 126, z: 232, y: 0, turn: -0.8, note: 'carrying a fallen tomato' },
  { kind: 'bugegg', x: 64, z: 186, y: 0 },
  { kind: 'nest', x: NEST.x, z: NEST.z, y: NEST.y },
  { kind: 'warb', x: 15, z: 196, y: 24, turn: 1.6, note: 'sipping a dayflower' },
];

/** Two critters (the rules allow two in a place). */
export const CRITTERS: readonly { x: number; z: number; y: number; seed: number; state: string; action?: string; turn: number }[] = [
  { x: 46, z: 52, y: LEVELS.deck, seed: 11, state: 'happy', turn: 0.3 },
  { x: 78, z: 146, y: 0, seed: 23, state: 'content', turn: -0.6 }, // on the path, by the fountain and the watering can
];

// ---------- Labels (for reading the plan only; the game itself keeps its no-English rule) ----------

export const LABELS: readonly { text: string; sub: string; x: number; z: number; y: number }[] = [
  { text: 'Kitchen', sub: 'ground', x: 120, z: 60, y: 22 },
  { text: 'Playroom', sub: 'deck, 14 up', x: 64, z: 60, y: 34 },
  { text: 'Bedroom', sub: 'loft, 28 up', x: 22, z: 24, y: 46 },
  { text: 'Porch', sub: 'ground', x: 50, z: 110, y: 14 },
  { text: 'Flower garden', sub: 'dayflowers, datulips, roses, bees', x: 44, z: 158, y: 34 },
  { text: 'Vine garden', sub: 'tomatoes, melons', x: 140, z: 166, y: 32 },
  { text: 'Farm', sub: 'corn, brassica, shuffle bugs', x: 140, z: 236, y: 30 },
  { text: 'Apple tree', sub: 'warb nest on top', x: 40, z: 250, y: 72 },
  { text: 'Gate', sub: 'to Hearthstead (shut)', x: 90, z: 270, y: 14 },
];
