// Lab only: which gene has which control, and how a critter is rolled from random gene values (LK1, LK2, LK3).
// Nothing here touches the game's genome or its random stream.

import {
  BLUSH_SHAPES,
  EAR_SHAPES,
  LATER_EAR_SHAPES,
  LATER_TAIL_SHAPES,
  LATER_TOP_SHAPES,
  PAD_SHAPES,
  PATTERNS,
  TAIL_SHAPES,
  TOP_SHAPES,
  type LookGenes,
} from '../view/puppet.ts';

/** A small seeded generator (mulberry32), so a roll number always gives the same twelve critters. */
export function makeRng(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type GeneKey = keyof LookGenes;

export type GeneDef =
  | { key: GeneKey; label: string; group: 'today' | 'new'; kind: 'colour'; hint: string }
  | { key: GeneKey; label: string; group: 'today' | 'new'; kind: 'range'; min: number; max: number; step: number; hint: string }
  | {
      key: GeneKey;
      label: string;
      group: 'today' | 'new';
      kind: 'options';
      options: readonly string[];
      /** Parts held back for later (never rolled): shown only behind "Show later parts". */
      later?: readonly string[];
      hint: string;
    };

/** One control for every gene: today's eight, then LK2's six. */
export const GENES: readonly GeneDef[] = [
  { key: 'body', label: 'Body colour', group: 'today', kind: 'colour', hint: 'The skin, the arms and the ears.' },
  { key: 'belly', label: 'Belly colour', group: 'today', kind: 'colour', hint: 'The belly, and the pads on its feet.' },
  { key: 'spots', label: 'Pattern colour', group: 'today', kind: 'colour', hint: 'The pattern and the feet.' },
  { key: 'earUnderside', label: 'Ear underside', group: 'today', kind: 'colour', hint: 'The inner ears, the tail tip and the band on a bun.' },
  { key: 'size', label: 'Size', group: 'today', kind: 'range', min: 0.7, max: 1.35, step: 0.01, hint: 'The whole critter, eyes and parts too.' },
  { key: 'roundness', label: 'Roundness', group: 'today', kind: 'range', min: 0.72, max: 1.15, step: 0.01, hint: 'Height against width: low is a squashed bun, high is a tall egg.' },
  { key: 'earPetals', label: 'Ear count', group: 'today', kind: 'range', min: 1, max: 3, step: 1, hint: 'How many ears on each side (one to three). More means smaller ones.' },
  { key: 'eyeSize', label: 'Eye size', group: 'today', kind: 'range', min: 0.7, max: 1.5, step: 0.01, hint: 'Bigger eyes read as younger.' },
  { key: 'earShape', label: 'Ear shape', group: 'new', kind: 'options', options: EAR_SHAPES, later: LATER_EAR_SHAPES, hint: 'Lobe, round, pointed or floppy.' },
  { key: 'tailShape', label: 'Tail', group: 'new', kind: 'options', options: TAIL_SHAPES, later: LATER_TAIL_SHAPES, hint: 'Curl, puff, whip or none.' },
  { key: 'topShape', label: 'Top', group: 'new', kind: 'options', options: TOP_SHAPES, later: LATER_TOP_SHAPES, hint: 'Tuft, cowlick, bun or bare.' },
  { key: 'pattern', label: 'Pattern', group: 'new', kind: 'options', options: PATTERNS, hint: 'Spots, patches, stripes or none.' },
  { key: 'blushShape', label: 'Blush', group: 'new', kind: 'options', options: BLUSH_SHAPES, hint: 'The shape of the cheek mark.' },
  { key: 'padShape', label: 'Paw pad', group: 'new', kind: 'options', options: PAD_SHAPES, hint: 'The shape on the sole of each foot.' },
];

function hsl(h: number, s: number, l: number): string {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const k = (n: number): number => {
    const q = (n + h / 30) % 12;
    const v = l / 100 - a * Math.max(-1, Math.min(q - 3, 9 - q, 1));
    return Math.round(v * 255);
  };
  return `#${[k(0), k(8), k(4)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function pick<T>(rng: () => number, list: readonly T[]): T {
  return list[Math.floor(rng() * list.length)] as T;
}

/**
 * Roll one critter. The four colours are set by lightness as well as hue (belly lightest, pattern darkest), so the
 * parts stay apart in grayscale and for a red-green colour-blind eye.
 */
export function rollLook(rng: () => number, ear?: string, tail?: string): LookGenes {
  // Only game-set parts are ever rolled: the later parts (fins, leaves, sprout) are for the lab's switch alone.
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
  return out;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Twelve critters for one roll number. Each gets a different pairing of ear shape and tail, so two of them can always
 * be told apart by shape (LK3): there are sixteen pairings and twelve critters.
 */
export function rollSet(seed: number, count = 12): LookGenes[] {
  const rng = makeRng(seed * 7919 + 13);
  const pairs: [string, string][] = [];
  for (const e of EAR_SHAPES) for (const t of TAIL_SHAPES) pairs.push([e, t]);
  for (let i = pairs.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pairs[i], pairs[j]] = [pairs[j] as [string, string], pairs[i] as [string, string]];
  }
  return pairs.slice(0, count).map(([e, t]) => rollLook(rng, e, t));
}

/** Two made-up critters for the screen mock: Mo and Pip, told apart by ear shape, tail and top. */
export const MO_LOOK: LookGenes = {
  body: '#f1b58a',
  belly: '#fff3e2',
  spots: '#b86a3c',
  earUnderside: '#c9b8ff',
  size: 1.02,
  roundness: 0.92,
  earPetals: 1,
  eyeSize: 1.05,
  earShape: 'lobe',
  tailShape: 'curl',
  topShape: 'tuft',
  pattern: 'spots',
  blushShape: 'oval',
  padShape: 'star',
};

export const PIP_LOOK: LookGenes = {
  body: '#9fc4e8',
  belly: '#f3f8ff',
  spots: '#3f5f8a',
  earUnderside: '#ffd0a6',
  size: 0.9,
  roundness: 0.86,
  earPetals: 1,
  eyeSize: 1.2,
  earShape: 'pointed',
  tailShape: 'whip',
  topShape: 'cowlick',
  pattern: 'stripes',
  blushShape: 'heart',
  padShape: 'diamond',
};
