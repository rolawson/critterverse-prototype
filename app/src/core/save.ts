// Saving and loading, the doors: writing a save, and reading one (any version: a save from before C1a is one critter,
// and is made a room of critters first). The steps are in upgrade.ts (older versions) and load.ts (checking and finishing).

import { completeGenome } from './genome.ts';
import type { Critter, KindName, SimState } from './types.ts';
import { MAX_CRITTERS } from './base.ts';
import { loadRoom } from './load.ts';
import { fillCritter, upgradeOneCritterSave, upgradeToFruit, upgradeToHeat, upgradeToIceBox, upgradeToTepid, upgradeToLevels, upgradeToWarmth } from './upgrade.ts';

export function serialize(s: SimState): string {
  return JSON.stringify(s);
}

/** What loading an older save changed, so the page can say so. */
export interface LoadNotes {
  /** It was born without the urge to eat when hungry (a pet from before the 5th pass), and has been given it. */
  gaveEatingUrge: boolean;
  /**
   * The instincts it was born without and has now been given, as "input -> output": the urge to eat (a pet from before
   * the 5th pass), and listening for words about things and actions that are new since it was saved.
   */
  addedInstincts: string[];
  /** Things its room has now that it was saved without (a candle, a jack-in-the-box...). */
  addedThings: KindName[];
  /** Things taken out of the room since it was saved (the platform, in the tenth pass). */
  removedThings: string[];
  /** Words it knew for something taken out (the platform, climb, get down), now forgotten. As the player spelled them. */
  forgotWords: string[];
  /** The room got bigger since it was saved, and each thing is in its new place. */
  respread: boolean;
  /** The lava lamp turns on and off now (thirteenth pass), and it came in switched off. */
  lampOff: boolean;
  /**
   * A feeling was at its worst when it was saved (twelfth pass: a feeling at its worst too long now kills it), and has
   * been brought down to just inside its low state, so there is time to help.
   */
  eased: boolean;
  /** H2a: its apple became the loaf (the full room's food comes from the bread box now). Missing means no. */
  breadForApple?: boolean;
  /** H3: the full room was laid out in Rob's areas, and its basket became the ice box. Missing means no. */
  house?: boolean;
}

/**
 * Load a save. A save from an older build gets any missing genome numbers filled in from the
 * defaults, and the urge to eat when hungry if it was born without it. Anything whose shape doesn't
 * match what this build expects is refused, so a broken save can never half-load and poison the maths.
 */
export function deserialize(json: string): SimState {
  return deserializeWithNotes(json).state;
}

/**
 * A save from before C1a (version 13 and older): one pet, whose genes, body and mind were kept on the room itself. Since
 * version 14 they are the room's first critter.
 */
export type OneCritterSave = Omit<SimState, 'version' | 'critters' | 'selected'> & Omit<Critter, 'id' | 'social'> & { version: number };

export function notASave(): never {
  throw new Error('Not a Critters save this version can read');
}

export function deserializeWithNotes(json: string): { state: SimState; notes: LoadNotes } {
  const bad = notASave;
  const raw = JSON.parse(json) as { version?: unknown; critters?: unknown; selected?: unknown } | null;
  if (!raw || typeof raw !== 'object') bad();
  /** The version it was saved as, before the upgrades below. */
  const savedVersion = raw!.version as number;
  let respread = false;
  let capped = false;
  let s: SimState;
  if (savedVersion === 14 || savedVersion === 15 || savedVersion === 16 || savedVersion === 17 || savedVersion === 18 || savedVersion === 19 || savedVersion === 20) {
    s = raw as SimState;
    const ids = Array.isArray(s.critters) ? s.critters.map((c) => (c && typeof c === 'object' ? c.id : NaN)) : [];
    if (
      !Array.isArray(s.critters) ||
      s.critters.length < 1 ||
      s.critters.length > MAX_CRITTERS ||
      !ids.every((id) => Number.isInteger(id) && id >= 0 && id < MAX_CRITTERS) ||
      new Set(ids).size !== ids.length ||
      !ids.every((id, i) => i === 0 || id > ids[i - 1]) ||
      !Number.isInteger(s.selected) ||
      !ids.includes(s.selected)
    )
      bad();
    for (const me of s.critters) if (!me.genome || !me.brain || !me.pet || !me.chem || !me.lang) bad();
    for (const me of s.critters) me.genome = completeGenome(me.genome);
  } else {
    const flat = raw as OneCritterSave;
    if (!flat.genome || !flat.brain || !flat.pet || !flat.chem || !flat.lang) bad();
    ({ respread, capped } = upgradeOneCritterSave(flat));
    s = oneCritterRoom(flat);
  }
  for (const me of s.critters) fillCritter(s, me);
  // (Version 14, before R1: no structure and no levels yet. Everything stays where it was.)
  if ((s.version as number) === 14) upgradeToLevels(s);
  // (Version 15, before H1: no wall spots in the save, no temperatures. Everything is in the middle: neither hot nor cold.)
  if ((s.version as number) === 15) upgradeToHeat(s);
  // (Version 16, before H2b: no fever, the urn's water tepid, the plant's fruit not yet in the room.)
  if ((s.version as number) === 16) upgradeToFruit(s);
  // (Version 17, before 11/22: the cauldron as warm as its fire, the loaf as warm as the room; no commands counted yet.)
  if ((s.version as number) === 17) upgradeToWarmth(s);
  // (Version 18, before H3: the basket becomes the ice box, the fountain's water cold, the full room in Rob's areas.)
  const house = (s.version as number) === 18 && s.room === 'full';
  if ((s.version as number) === 18) upgradeToIceBox(s);
  // (Version 19, before HC: the cauldron's warmth was 0 left alone, where tepid is the middle now; some numbers retuned.)
  if ((s.version as number) === 19) upgradeToTepid(s);
  if (s.glimmer && typeof s.glimmer === 'object') delete (s.glimmer as { habit?: unknown }).habit;
  const done = loadRoom(s, savedVersion, respread, capped);
  if (house) done.notes.house = true;
  return done;
}

/**
 * The room as a one-critter save (version 13 and older) had it: the first critter's genes, body and mind on the room
 * itself. For tests and measurements that make a save the way an older build wrote it; the game never writes one.
 */
// (Typed as JSON.parse is, since a test then edits it by hand.)
export function asOneCritterSave(s: SimState): ReturnType<typeof JSON.parse> {
  const copy = JSON.parse(JSON.stringify(s)) as Record<string, unknown> & SimState;
  const first = copy.critters[0] as unknown as Record<string, unknown>;
  delete first.id;
  delete first.social;
  delete (copy as Partial<SimState>).critters;
  delete (copy as Partial<SimState>).selected;
  return { ...copy, ...first, version: 13 };
}

/** A version 13 save, up to date, as a room whose first (and only) critter is its pet. */
function oneCritterRoom(flat: OneCritterSave): SimState {
  const { genome, chem, brain, lang, pet, ...room } = flat;
  // (Version 14, the first with critters; brought up to 15 with every other version 14 save.)
  return { ...room, version: 14 as unknown as SimState['version'], critters: [{ id: 0, born: 0, genome, chem, brain, lang, pet, social: { affinity: genome.social.affinityStart } }], selected: 0 };
}
