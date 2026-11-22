// How well it is taught (11/22, Rob: "can my teaching of a critter be assessed?"). The report on each critter's panel,
// and what the page writes for Claude to read from Rob's phone (view/cloud.ts): each word it knows, what it means and how
// sure it is, how fast it was learned against the game's test critters; the words it has wrong or is unsure of; and how
// often, lately, it did what it was told.
//
// Nearly all of it is read from what the simulation already keeps (each word's links, `known`, `timesHeard`, a doubt).
// Three small counts are new, all saved (version 18): when a word was first heard and how it was learned (`heardAt`,
// `learnedIn`, set in language.ts), and the latest commands and whether it carried them out (`pet.told`, `pet.obeyed`).

import type { Critter, MeaningKind, SimState, WordEntry } from './types.ts';
import { TICK_HZ } from './types.ts';
import { cryOf, inDoubt, meaningName, meaningOf, shownOf, torn } from './language.ts';

/**
 * A word it knows for an action was said to it (not overheard, not in doubt): count it as a command, carried out if it
 * starts that action within `lang.obeyWithinSec`. One still waiting for an answer is settled first: the same action asked
 * again keeps waiting from the first time; another one asked for instead counts as not done.
 */
export function heardCommand(s: SimState, me: Critter, verb: number): void {
  const told = me.pet.told;
  if (told.verb >= 0 && (told.verb !== verb || expired(s, me))) settle(me, 0);
  if (me.pet.told.verb === verb) return;
  me.pet.told = { verb, at: s.tick };
}

/** It started an action (action.ts): if it is the one it was told, the command was carried out. */
export function startedAction(s: SimState, me: Critter): void {
  const told = me.pet.told;
  if (told.verb < 0) return;
  if (expired(s, me)) settle(me, 0);
  else if (me.pet.action === told.verb) settle(me, 1);
}

function expired(s: SimState, me: Critter): boolean {
  return s.tick - me.pet.told.at > Math.round(me.genome.lang.obeyWithinSec * TICK_HZ);
}

function settle(me: Critter, did: 0 | 1): void {
  const keep = Math.max(1, Math.min(200, Math.round(me.genome.lang.obeyKeep)));
  me.pet.obeyed.push(did);
  while (me.pet.obeyed.length > keep) me.pet.obeyed.shift();
  me.pet.told = { verb: -1, at: -1 };
}

/**
 * The game's test critters, each kind of word (the measured norms in app/NOTES.md, the scripted player's teaching in
 * `npm run measure`): how many goes, or for an action how many seconds of teaching, most of them took.
 */
export const NORMS: Record<MeaningKind, { goes?: number; sec?: number; text: string }> = {
  noun: { goes: 1, text: 'a thing\'s name: one go (tap it, say it, Pat) for 9 in 10 test critters' },
  who: { goes: 1, text: 'its name: one go (tap it, say it, Pat) for every test critter' },
  verb: { sec: 13, text: 'an action: about 10 to 13 s of teaching (say it, Pat when it does it)' },
  feel: { goes: 1, text: 'a feeling: one go, said while it plainly feels it and patted straight away' },
  yelp: { goes: 3, text: 'a word for a cry: three goes, each said straight after the cry' },
  trait: { goes: 2, text: '"hot" or "cold" for things: two different hot (or cold) things, a median of 2 goes' },
  body: { goes: 1, text: 'hot, cold or sick about itself: one go, tapped while it feels it' },
};

/**
 * How often a test critter did what it was told, once it knew the word (`npm run measure -- wl`, section 6: 11 actions
 * taught in turn, then each said once): median 90% over 30 critters, range 78% to 100% (11/22).
 */
export const OBEY_NORM = 0.9;

export type Pace = 'faster' | 'as fast' | 'a little slower' | 'slower' | 'not counted';

export interface TaughtWord {
  word: string;
  shown: string;
  kind: MeaningKind;
  /** What it means, by name ("ball", "push", "hungry"). */
  name: string;
  /** How strongly it holds that meaning, 0 to 1 (it knows a word from `lang.knownThreshold`). */
  sure: number;
  /** How many times it heard it before it knew it, and how many seconds after the first; null if not counted. */
  goes: number | null;
  sec: number | null;
  pace: Pace;
  /** What the test critters took, in words. */
  norm: string;
  /** One word, two senses (H1: "hot" for hot things and for feeling hot). */
  alsoBody: boolean;
}

export interface UnsureWord {
  word: string;
  shown: string;
  /** Corrected (scolded after acting on it, pass 15), torn between two meanings, or still being learned. */
  why: 'corrected' | 'torn' | 'learning';
  /** Its best guess, if it has one. */
  guess: { kind: MeaningKind; name: string } | null;
  sure: number;
  timesHeard: number;
}

export interface TeachingReport {
  words: TaughtWord[];
  unsure: UnsureWord[];
  /** The latest commands (at most `lang.obeyKeep`): how many, how many it carried out, and the test critters' share. */
  obeyed: { told: number; did: number; norm: number };
  /** How many of its known words were learned as fast as the test critters (of those counted). */
  asFast: number;
  counted: number;
}

function paceOf(kind: MeaningKind, goes: number | null, sec: number | null): Pace {
  const n = NORMS[kind];
  if (n.sec !== undefined) {
    if (sec === null) return 'not counted';
    return sec <= n.sec / 2 ? 'faster' : sec <= n.sec ? 'as fast' : sec <= n.sec * 2 ? 'a little slower' : 'slower';
  }
  if (goes === null || n.goes === undefined) return 'not counted';
  return goes < n.goes ? 'faster' : goes <= n.goes ? 'as fast' : goes <= n.goes * 2 ? 'a little slower' : 'slower';
}

/** Its second sense, when one word has two (H1: a trait and its body's feeling of it). */
function bodyToo(w: WordEntry, kind: MeaningKind, index: number): boolean {
  if (kind !== 'trait' || !Array.isArray(w.body)) return false;
  return (w.body[index] ?? 0) >= 0.5 * (meaningOf(w)?.strength ?? 1);
}

/** The teaching report for one critter, now. Reads only: it changes nothing. */
export function teachingReport(s: SimState, me: Critter): TeachingReport {
  const words: TaughtWord[] = [];
  const unsure: UnsureWord[] = [];
  for (const w of me.lang.words) {
    const m = meaningOf(w);
    const doubted = inDoubt(s, w);
    if (w.known && m && !doubted) {
      const goes = w.learnedIn ? w.learnedIn.goes : null;
      const sec = w.learnedIn ? Math.round(w.learnedIn.sec * 10) / 10 : null;
      const kind = cryOf(w) >= 0 ? 'yelp' : m.kind;
      words.push({ word: w.text, shown: shownOf(w), kind, name: meaningName(m), sure: Math.round(m.strength * 100) / 100, goes, sec, pace: paceOf(kind, goes, sec), norm: NORMS[kind].text, alsoBody: bodyToo(w, m.kind, m.index) });
      if (torn(me, w)) unsure.push({ word: w.text, shown: shownOf(w), why: 'torn', guess: { kind: m.kind, name: meaningName(m) }, sure: Math.round(m.strength * 100) / 100, timesHeard: w.timesHeard });
      continue;
    }
    unsure.push({
      word: w.text,
      shown: shownOf(w),
      why: doubted ? 'corrected' : 'learning',
      guess: m ? { kind: m.kind, name: meaningName(m) } : null,
      sure: Math.round((m?.strength ?? 0) * 100) / 100,
      timesHeard: w.timesHeard,
    });
  }
  // (A command still waiting, past its time, counts as not done; one still in time isn't counted yet.)
  const late = me.pet.told.verb >= 0 && s.tick - me.pet.told.at > Math.round(me.genome.lang.obeyWithinSec * TICK_HZ);
  const told = me.pet.obeyed.length + (late ? 1 : 0);
  const did = me.pet.obeyed.reduce((a, b) => a + b, 0);
  const counted = words.filter((w) => w.pace !== 'not counted');
  return {
    words,
    unsure,
    obeyed: { told, did, norm: OBEY_NORM },
    asFast: counted.filter((w) => w.pace === 'faster' || w.pace === 'as fast').length,
    counted: counted.length,
  };
}
