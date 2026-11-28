// The Hearth and the Garden mock-up (research/hearth-garden.md, section 11): where everything stands, in the rules' own
// room units. Look only: nothing here is the game. Every builder of the mock-up reads its spots from this one file, so
// the Hearth, the Garden and the plants line up.
//
// x runs 0 to 180, left to right as seen from the front (the camera's usual side).
// (The first mock-up's bungalow Hearth, 11/28 morning, is in git history: commit 515ab32.)
// z runs from the Hearth's back wall (0) toward the front gate (270). The Hearth is z 0 to 120, the Garden 120 to 270.
// y is height above the ground. A critter is about 12 high and 12 across.

export const PLACE = { width: 180, depth: 270, hearthDepth: 120 } as const;


export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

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

export const LEVELS = { ground: 0, landing: 14, bed: 28 } as const;

/** The courtyard's middle and rings: the fire ring and the open flagstone floor round it. */
export const COURT = { cx: 90, cz: 60, fire: 9, floor: 24 } as const;

export interface Arc {
  /** Start and end angle (degrees, as above), going the way the numbers grow. */
  from: number;
  to: number;
  /** Inner and outer radius. */
  r0: number;
  r1: number;
  /** Height at the start and at the end (the same for a flat deck, different for a ramp). */
  y0: number;
  y1: number;
}

/** The decks and ramps: plank surfaces on lashed poles, open underneath. In order up the spiral. */
export const DECKS = {
  ramp1: { from: 120, to: 160, r0: 48, r1: 60, y0: LEVELS.ground, y1: LEVELS.landing },
  landing: { from: 160, to: 185, r0: 46, r1: 62, y0: LEVELS.landing, y1: LEVELS.landing },
  ramp2: { from: 185, to: 215, r0: 48, r1: 60, y0: LEVELS.landing, y1: LEVELS.bed },
  bed: { from: 215, to: 325, r0: 24, r1: 58, y0: LEVELS.bed, y1: LEVELS.bed },
} as const satisfies Record<string, Arc>;

/** Ground areas. The playroom is under the bedroom deck; the pantry at the right, paved, with a low stone kerb. */
export const GROUND = {
  playroom: { from: 200, to: 320, r0: 20, r1: 58 },
  pantry: { from: -40, to: 40, r0: 24, r1: 58 },
} as const;

/** Poles under the decks and ramps: about this far apart, lashed with crossed braces. Low stone footings under each. */
export const POLES = { apart: 16, thick: 1.6 } as const;
/** Woven willow rails on every deck and ramp edge, open only where the spiral runs on, at the slide and at the trunk.
 *  How high above the walking surface. The pantry has a low stone kerb on its outer edge (kerb high). */
export const RAILS = { willow: 6, kerb: 2.5 } as const;

/** Standing stones round the outside, flanking the open front and at the back. Angles; height above the ground. */
export const STONES: readonly { at: number; high: number }[] = [
  { at: 40, high: 22 },
  { at: 128, high: 20 },
  { at: 200, high: 30 },
  { at: 255, high: 40 },
  { at: 330, high: 36 },
];
export const STONE_R = 65;

/** The living tree at the back: its trunk rises through the bedroom deck; its round crown is the roof over the back
 *  half of the courtyard (the page's Roof button hides it, as roofs). Roots spread over the back corners. */
export const TREE = { x: 90, z: 9, trunk: 7, crownX: 90, crownZ: 30, crownR: 50, crownY: 64 } as const;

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

/** Today's things in their new spots. */
export const HEARTH_THINGS: readonly Spot[] = [
  // The fire ring, at the middle: the cauldron hangs over it on a tripod.
  { kind: 'cauldron', x: 90, z: 60, y: 0, on: true },
  // The torch on the standing stone at the front right of the opening.
  { kind: 'torch', x: 139, z: 101, y: 16, on: true },
  // Pantry, on the ground (right).
  { kind: 'soup', x: 119, z: 66, y: 0 },
  { kind: 'urn', x: 126, z: 45, y: 0 },
  { kind: 'breadbox', x: 135, z: 81, y: 4 },
  { kind: 'bread', x: 126, z: 80, y: 0 },
  { kind: 'icebox', x: 142, z: 50, y: 0, on: true },
  // By the open front: today's potted plant.
  { kind: 'plant', x: 112, z: 98, y: 0 },
  // Playroom, on the ground under the bedroom deck.
  { kind: 'ball', x: 76, z: 32, y: 0 },
  { kind: 'trampoline', x: 54, z: 35, y: 0 },
  { kind: 'jack', x: 110, z: 26, y: 0 },
  { kind: 'doll', x: 66, z: 42, y: 0 },
  { kind: 'jambox', x: 43, z: 40, y: 0, on: true },
  { kind: 'lamp', x: 109, z: 8, y: 0, on: true },
  // The fan bot flies over the open courtyard; the floating platform hangs above the landing.
  { kind: 'fan', x: 64, z: 76, y: 24 },
  { kind: 'platform', x: 50, z: 64, y: 33 },
  // Bedroom, on the deck round the tree.
  { kind: 'bed', x: 112, z: 24, y: LEVELS.bed },
  { kind: 'candle', x: 74, z: 20, y: LEVELS.bed, on: true },
];

/** The playroom's round rug (on the ground under the deck). */
export const RUG = { x: 72, z: 30, r: 12, y: 0 } as const;
/** The fishbowl on a stump against a pole in the playroom, off every path (Rob, 11/28: "that fishbowl cant block the path"). */
export const FISHBOWL = { x: 58, z: 22, stand: 6, fish: 2 } as const;

/** Whimsy (Rob, 11/28), drawn by whimsy.ts. */
export const WHIMSY = {
  /** A slide from the landing's outer edge down onto the grass outside the ring, toward the Garden. */
  slide: { topX: 30, topZ: 76, topY: LEVELS.landing, footX: 14, footZ: 104 },
  /** Bouncing mushroom stools on the courtyard floor round the fire. */
  stools: [
    { x: 76, z: 74 },
    { x: 104, z: 77 },
    { x: 106, z: 46 },
  ],
  /** Jar lanterns: two hanging under the bedroom deck over the playroom, one from the crown over the landing. */
  lanterns: [
    { x: 78, z: 34, y: 25 },
    { x: 104, z: 36, y: 25 },
    { x: 48, z: 66, y: 46 },
  ],
  /** A gong by the fire, to call the critters. */
  gong: { x: 98, z: 38 },
  /** A pulley basket from the pantry floor up to the bedroom deck's right end. */
  pulley: { x: 134, z: 28, high: 38 },
  /** The root-cellar hatch in the pantry floor, beside the ice box. */
  cellar: { x: 134, z: 40 },
  /** A rain barrel at the crown's right edge, with a rain chain hanging into it from a branch. */
  rainBarrel: { x: 152, z: 26, chain: 44 },
} as const;

// ---------- The Garden ----------

export const GARDEN = { z0: 120, z1: 270 } as const;
/** Stepping stones from the porch step down the middle to the gate. */
export const PATH = { x0: 82, x1: 98, z0: 124, z1: 266 } as const;
/** The gate in the front hedge: the future way out to the rest of Hearthstead, shut for now. */
export const GATE = { x: 90, z: 270, wide: 20 } as const;
export const HEDGE = { high: 7, thick: 4 } as const;
/** A low woven fence right across the front of the courtyard, hedge to hedge, with a gate on the path, so walking
 *  animals stay in the Garden and out of the pantry (Rob, 11/28). With the hedge it closes the Garden in. */
export const FENCE = { z: 121, x0: 4, x1: 176, high: 8, gate: { x: 90, wide: 16 } } as const;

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
  { x: 84, z: 40, y: 0, seed: 11, state: 'happy', turn: 0.4 }, // in the playroom, under the bedroom deck
  { x: 78, z: 146, y: 0, seed: 23, state: 'content', turn: -0.6 }, // on the path, by the fountain and the watering can
];

// ---------- Labels (for reading the plan only; the game itself keeps its no-English rule) ----------

export const LABELS: readonly { text: string; sub: string; x: number; z: number; y: number }[] = [
  { text: 'Fire ring', sub: 'cooking, the middle', x: 90, z: 60, y: 22 },
  { text: 'Pantry', sub: 'ground, root cellar', x: 146, z: 64, y: 20 },
  { text: 'Playroom', sub: 'ground, under the bedroom', x: 62, z: 30, y: 18 },
  { text: 'Bedroom', sub: 'deck, 28 up, round the tree', x: 104, z: 18, y: 46 },
  { text: 'Landing', sub: '14 up, the slide', x: 36, z: 70, y: 26 },
  { text: 'Fence and gate', sub: 'keeps animals out', x: 140, z: 121, y: 14 },
  { text: 'Flower garden', sub: 'dayflowers, datulips, roses, bees', x: 44, z: 158, y: 34 },
  { text: 'Vine garden', sub: 'tomatoes, melons', x: 140, z: 166, y: 32 },
  { text: 'Farm', sub: 'corn, brassica, shuffle bugs', x: 140, z: 236, y: 30 },
  { text: 'Apple tree', sub: 'warb nest on top', x: 40, z: 250, y: 72 },
  { text: 'Gate', sub: 'to Hearthstead (shut)', x: 90, z: 270, y: 14 },
];
