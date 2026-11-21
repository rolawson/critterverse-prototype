// How a critter looks: the look genes (C1b, 11/21). The lab (L1) tried them; the game's genome keeps them. Pure data and
// small functions, no drawing and no use of the simulation's random stream: a look is never rolled with `nextRandom`,
// only from a hash of numbers the run already has, so adding a look changes no number in any run.
//
// The game set only (Rob, 11/21): no fins, wings, leaves, petals or sprouts. Those parts are drawn by the puppet
// (`view/puppet.ts`) for the lab's "later" switch and are never rolled and never loaded.

// The game set: the options a critter can be born with. None of them reads as a plant or a fin (Rob, 11/21).
export const EAR_SHAPES = ['lobe', 'round', 'pointed', 'floppy'] as const;
export const TAIL_SHAPES = ['curl', 'puff', 'whip', 'none'] as const;
export const TOP_SHAPES = ['tuft', 'cowlick', 'bun', 'bare'] as const;
export const PATTERNS = ['spots', 'patches', 'stripes', 'none'] as const;
export const BLUSH_SHAPES = ['oval', 'heart', 'dots', 'lines'] as const;
export const PAD_SHAPES = ['star', 'heart', 'round', 'diamond'] as const;

export type EarShape = (typeof EAR_SHAPES)[number];
export type TailShape = (typeof TAIL_SHAPES)[number];
export type TopShape = (typeof TOP_SHAPES)[number];
export type Pattern = (typeof PATTERNS)[number];
export type BlushShape = (typeof BLUSH_SHAPES)[number];
export type PadShape = (typeof PAD_SHAPES)[number];

/** Every look gene of the game set. The first eight are the genome's own from before C1b; the last six are LK2's slots. */
export interface LookGenes {
  body: string;
  belly: string;
  /** The pattern colour (and the feet). */
  spots: string;
  earUnderside: string;
  size: number;
  roundness: number;
  /** How many ears on each side, 1 to 3. */
  earPetals: number;
  eyeSize: number;
  earShape: EarShape;
  tailShape: TailShape;
  topShape: TopShape;
  pattern: Pattern;
  blushShape: BlushShape;
  padShape: PadShape;
}

/**
 * Today's pet: the eight genes it has always had, with the six new ones at the plainest options that read well. Three
 * soft lobes a side and a bare top, so it is today's pet drawn as a puppet. (The lab's 3 ears plus a tuft crowded into a
 * crown, so a tuft goes with fewer ears, not with three: the roll below keeps that apart.)
 */
export const DEFAULT_LOOK: LookGenes = {
  body: '#f4a57a',
  belly: '#fff0dc',
  spots: '#c97a4f',
  earUnderside: '#c8b6ff',
  size: 1,
  roundness: 0.92,
  earPetals: 3,
  eyeSize: 1,
  earShape: 'lobe',
  tailShape: 'curl',
  topShape: 'bare',
  pattern: 'spots',
  blushShape: 'oval',
  padShape: 'round',
};

const OPTIONS: Partial<Record<keyof LookGenes, readonly string[]>> = {
  earShape: EAR_SHAPES,
  tailShape: TAIL_SHAPES,
  topShape: TOP_SHAPES,
  pattern: PATTERNS,
  blushShape: BLUSH_SHAPES,
  padShape: PAD_SHAPES,
};

/** What the sliders (and the game) allow for each number. */
export const LOOK_RANGES = {
  size: [0.7, 1.35],
  roundness: [0.72, 1.15],
  earPetals: [1, 3],
  eyeSize: [0.7, 1.5],
} as const;

const COLOURS = ['body', 'belly', 'spots', 'earUnderside'] as const;

/**
 * Fill in any gene a saved or older look is missing. A value that is not a game option (an old "petal", or a later
 * part like a fin) falls back to the default, so a later part never reaches the game.
 */
export function completeLook(given: Partial<Record<keyof LookGenes, unknown>> | null | undefined): LookGenes {
  const out: LookGenes = { ...DEFAULT_LOOK };
  if (!given) return out;
  for (const key of Object.keys(DEFAULT_LOOK) as (keyof LookGenes)[]) {
    const v = given[key];
    if (typeof v !== typeof DEFAULT_LOOK[key]) continue;
    if (typeof v === 'number' && !Number.isFinite(v)) continue;
    const options = OPTIONS[key];
    if (options && !options.includes(v as string)) continue;
    (out as unknown as Record<string, unknown>)[key] = v;
  }
  return out;
}

/**
 * The six new genes of a critter saved before there were any (no save version bump: C1b, 11/21). Deterministic from the
 * eight it had: a coat that is today's colour gets today's pet's genes, and any other coat (the C1a second critter was
 * blue) gets this second look, which differs from today's in ear shape, tail, top and pattern, so the pair still tell
 * apart by shape.
 */
export const LEGACY_SECOND: Pick<LookGenes, 'earShape' | 'tailShape' | 'topShape' | 'pattern' | 'blushShape' | 'padShape'> = {
  earShape: 'pointed',
  tailShape: 'whip',
  topShape: 'cowlick',
  pattern: 'stripes',
  blushShape: 'heart',
  padShape: 'diamond',
};

/**
 * A critter's look as the game takes it from a save or a genome: every gene a valid option or in range, the six new
 * ones filled in from the old eight when they are missing, the ear count 1 to 3 (it was 3 or 5).
 */
export function completeGameLook(given: unknown): LookGenes {
  const g = given !== null && typeof given === 'object' && !Array.isArray(given) ? (given as Record<string, unknown>) : null;
  const hasNew = !!g && typeof g.earShape === 'string';
  const out = completeLook(g);
  for (const key of COLOURS) if (!/^#[0-9a-f]{6}$/i.test(out[key])) out[key] = DEFAULT_LOOK[key];
  for (const key of Object.keys(LOOK_RANGES) as (keyof typeof LOOK_RANGES)[]) {
    const [lo, hi] = LOOK_RANGES[key];
    out[key] = Math.min(hi, Math.max(lo, out[key]));
  }
  out.earPetals = Math.round(out.earPetals);
  if (g && !hasNew && g.body !== undefined && String(g.body).toLowerCase() !== DEFAULT_LOOK.body) {
    Object.assign(out, LEGACY_SECOND);
    // A second look has fewer ears than five: one a side keeps the pointed ears clear of each other.
    if (typeof g.earPetals === 'number' && g.earPetals > 3) out.earPetals = 1;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Rolling a look. Never from the simulation's own random stream.

/**
 * A number from some numbers, the same every time (FNV-1a with a final mix). The way a look comes from a run: the
 * simulation's generator is only ever read for it (`s.rng`), never advanced.
 */
export function hashSeed(...parts: number[]): number {
  let h = 0x811c9dc5;
  for (const p of parts) {
    h ^= p | 0;
    h = Math.imul(h, 0x01000193);
    h ^= h >>> 15;
    h = Math.imul(h, 0x2c1b3c6d);
  }
  h ^= h >>> 13;
  return h >>> 0;
}

/** A small seeded generator (mulberry32) of its own, so a roll never touches the simulation's. */
export function makeRng(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hsl(h: number, s: number, l: number): string {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const k = (n: number): number => {
    const q = (((n + h / 30) % 12) + 12) % 12;
    const v = l / 100 - a * Math.max(-1, Math.min(q - 3, 9 - q, 1));
    return Math.round(v * 255);
  };
  return `#${[k(0), k(8), k(4)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** How light a colour looks in grayscale, 0 (black) to 1 (white). */
export function lightness(colour: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(colour);
  const n = m && m[1] ? parseInt(m[1], 16) : 0x888888;
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}

function pick<T>(rng: () => number, list: readonly T[]): T {
  return list[Math.floor(rng() * list.length)] as T;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Roll one critter. The four colours are set by lightness as well as hue (belly lightest, pattern darkest), so the
 * parts stay apart in grayscale and for a red-green colour-blind eye. Only game-set parts are ever rolled: the later
 * parts (fins, leaves, sprout) are for the lab's switch alone.
 */
export function rollLook(rng: () => number, ear?: string, tail?: string): LookGenes {
  const h = rng() * 360;
  const out: LookGenes = {
    body: hsl(h, 45 + rng() * 30, 64 + rng() * 12),
    belly: hsl(h + (rng() - 0.5) * 40, 50 + rng() * 40, 91 + rng() * 5),
    spots: hsl(h + (rng() - 0.5) * 60, 35 + rng() * 30, 34 + rng() * 14),
    earUnderside: hsl(h + 100 + rng() * 140, 50 + rng() * 35, 76 + rng() * 10),
    size: round2(0.8 + rng() * 0.45),
    roundness: round2(0.8 + rng() * 0.3),
    earPetals: 1 + Math.floor(rng() * 3),
    eyeSize: round2(0.8 + rng() * 0.6),
    earShape: (ear as LookGenes['earShape']) ?? pick(rng, EAR_SHAPES),
    tailShape: (tail as LookGenes['tailShape']) ?? pick(rng, TAIL_SHAPES),
    topShape: pick(rng, TOP_SHAPES),
    pattern: pick(rng, PATTERNS),
    blushShape: pick(rng, BLUSH_SHAPES),
    padShape: pick(rng, PAD_SHAPES),
  };
  return keepCrownClear(out);
}

/** Three ears a side and a top of hair crowd into a crown (the lab's finding): with three, the top is bare. */
function keepCrownClear(look: LookGenes): LookGenes {
  if (look.earPetals >= 3 && (look.topShape === 'tuft' || look.topShape === 'bun')) look.topShape = 'bare';
  return look;
}

/**
 * A look for a newcomer that has to differ from `first` (LK3, C1b): a different ear shape AND tail, a different
 * pattern, and a body that is lighter or darker by a clear step, so the two tell apart by shape, by pattern and in
 * grayscale, not by colour alone. The coat is blue to violet, which a red-green colour-blind eye still tells from
 * today's orange (and which is never paired with a green). `h` is a hash (`hashSeed`), not a draw from the run.
 */
export function lookApart(first: LookGenes, h: number): LookGenes {
  const rng = makeRng(h);
  const ear = pick(
    rng,
    EAR_SHAPES.filter((e) => e !== first.earShape),
  );
  const tail = pick(
    rng,
    TAIL_SHAPES.filter((t) => t !== first.tailShape),
  );
  const look = rollLook(rng, ear, tail);
  if (look.pattern === first.pattern)
    look.pattern = pick(
      rng,
      PATTERNS.filter((p) => p !== first.pattern),
    );
  // A blue or violet coat, a clear step lighter or darker than the first's.
  const hue = 205 + rng() * 75;
  const darker = lightness(first.body) > 0.55;
  const sat = 45 + rng() * 20;
  // The smallest step that shows in grayscale (0.17), so the face (dark ink) stays readable on a darker coat and the
  // pattern on a lighter one.
  const target = darker ? lightness(first.body) - 0.17 : lightness(first.body) + 0.17;
  let bodyL = darker ? 74 : 72;
  look.body = hsl(hue, sat, bodyL);
  while (darker ? lightness(look.body) > target && bodyL > 30 : lightness(look.body) < target && bodyL < 94) {
    bodyL += darker ? -2 : 2;
    look.body = hsl(hue, sat, bodyL);
  }
  // The pattern is darker than the body by a clear step in grayscale too (the hue shifts how light a colour looks, so
  // step it down until it shows).
  const spotHue = hue + (rng() - 0.5) * 30;
  const spotSat = 38 + rng() * 25;
  let spotL = darker ? bodyL - 22 : bodyL - 38;
  look.spots = hsl(spotHue, spotSat, spotL);
  while (lightness(look.body) - lightness(look.spots) < 0.2 && spotL > 6) {
    spotL -= 3;
    look.spots = hsl(spotHue, spotSat, spotL);
  }
  look.belly = hsl(hue + (rng() - 0.5) * 30, 40 + rng() * 40, darker ? 92 + rng() * 4 : 96 + rng() * 3);
  // (A critter smaller than the first would read as younger; keep to its own size, a little under or over.)
  look.size = round2(Math.min(1.1, Math.max(0.86, look.size)));
  return keepCrownClear(look);
}

/** A look rolled from a seed number alone, never from a run's random stream (for a page that wants a new face). */
export function lookFromSeed(seed: number): LookGenes {
  return rollLook(makeRng(hashSeed(seed, 0x100c)));
}
