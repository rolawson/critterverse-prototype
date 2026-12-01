// Sounds (SN): which code makes each sound in the catalog. (Nothing here needs a browser, so a test can read it.)

import type { Recipe } from './kit.ts';
import { alertWorst, drop, fountain, squeak, tune } from './things.ts';
import { bounce, breadGive, cauldron, drink, fanHum, fire, gong, iceboxHum, iceboxSwitch, jackPop, jackShut, lampSwitch, melonCrack, slide, torchLight, beeHum, warbSong } from './room.ts';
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
  'jack-pop': { once: jackPop },
  'jack-shut': { once: jackShut },
  'lamp-switch': { once: lampSwitch },
  'bread-give': { once: breadGive },
  'icebox-switch': { once: iceboxSwitch },
  'torch-light': { once: torchLight },
  bounce: { once: bounce },
  slide: { once: slide },
  drink: { once: drink },
  gong: { once: gong },
  'melon-crack': { once: melonCrack },
  // (HT slice 4.)
  'warb-song': { once: warbSong },
  'bee-hum': { loop: beeHum },
  fire: { loop: fire },
  cauldron: { loop: cauldron },
  'fan-hum': { loop: fanHum },
  'icebox-hum': { loop: iceboxHum },
  fountain: { loop: fountain },
  tune: { loop: tune },
  'drop-wood': { once: (c) => drop(c, 'wood') },
  'drop-cloth': { once: (c) => drop(c, 'cloth') },
  'drop-ceramic': { once: (c) => drop(c, 'ceramic') },
  'drop-rubber': { once: (c) => drop(c, 'rubber') },
  'drop-metal': { once: (c) => drop(c, 'metal') },
  'drop-food': { once: (c) => drop(c, 'food') },
  'drop-leaf': { once: (c) => drop(c, 'leaf') },
  'alert-worst': { once: alertWorst },
};
