// Lab only: which gene has which control, and how a critter is rolled from random gene values (LK1, LK2, LK3).
// Nothing here touches the game's genome or its random stream.

import { makeRng, rollLook } from '../core/look.ts';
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

export { makeRng, rollLook };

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
