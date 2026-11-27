// Sounds (SN): which code makes each sound in the catalog. (Nothing here needs a browser, so a test can read it.)

import type { Recipe } from './kit.ts';
import { alertWorst, drop, fountain, squeak, tune } from './things.ts';
import { CRIES, speak, wordNotes } from './voice.ts';

/** The word a critter says on the board when none is given: a made-up one. */
export const SAMPLE_WORD = 'babu';

export const RECIPES: Record<string, Recipe> = {
  say: { once: (c) => speak(c, wordNotes(c.x.word || SAMPLE_WORD, false)) },
  ask: { once: (c) => speak(c, wordNotes(c.x.word || SAMPLE_WORD, true)) },
  'cry-delighted': { once: (c) => speak(c, CRIES.delighted) },
  'cry-hurt': { once: (c) => speak(c, CRIES.hurt) },
  whimper: { once: (c) => speak(c, CRIES.whimper) },
  squeak: { once: squeak },
  fountain: { loop: fountain },
  tune: { loop: tune },
  'drop-wood': { once: (c) => drop(c, 'wood') },
  'drop-cloth': { once: (c) => drop(c, 'cloth') },
  'drop-ceramic': { once: (c) => drop(c, 'ceramic') },
  'drop-rubber': { once: (c) => drop(c, 'rubber') },
  'alert-worst': { once: alertWorst },
};
