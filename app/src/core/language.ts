// Language: the pet starts with no words at all.
//
// A word is just a string with a link strength to each thing the brain can attend to (nouns),
// each thing it can do (verbs), each somebody (only itself, for now), each drive it can feel
// (feelings) and each of its two cries (yelps). All links start at zero.
// A "word" can be a short phrase: "wake up" is one word to the pet.
//
// When the pet hears a word:
//   - its link to whatever the pet is looking at and doing right now gets a bit stronger;
//   - its links to everything that isn't present get a bit weaker;
//   - if another word already means that thing, the new word sticks to it less;
//   - the word's strongest meaning pushes its other meanings down.
// Heard across different moments, a word ends up attached to the one thing that was
// always there when it was said. Nothing here knows any English.
//
// A word it doesn't know that is one sound off a word it does ("bad" for "bed") is taken for that word, unsure: it says
// "bed?" and acts on it at half strength. A pat means yes (the spelling joins the word); a scolding keeps the two apart.
//
// The player can answer the pet's guesses, the way you would with a dog:
//   - a pat just after an unsure word means "yes, that" and pins the word on what is present;
//   - a scolding means "no, not that" and unpins it.
//
// A word it knows can be wrong ("eat" learned for jumping). A scolding right after it acts on it weakens the word's link to
// what it did, less than for an unsure word, and puts the word in doubt: heard again, it tilts its head, asks ("eat?") and
// waits for a yes or a no, so a pat for the right thing moves the meaning over (pass 15).
//
// A word said straight after one of its cries, again and again, becomes its word for that cry: its praise word ("good")
// or its scold word ("no"). Any word works; nothing here knows English. Heard later, a cry word is a marker, not a name:
// it isn't relearned against whatever is going on (sim.ts gives it its effect: a little of the feeling, and an answer).

import { apart } from './place.ts';
import { asSpot } from './sight.ts';
import type { Spot } from './place.ts';
import type { Critter, HeardWord, MeaningKind, SimEvent, SimState, WordEntry, WorldObject } from './types.ts';
import { BODY_FEELS, CLASSES, DRIVES, FEELINGS, TICK_HZ, TRAITS, VERBS, WHO, YELPS } from './types.ts';
import { affordanceFor } from './world.ts';
import { thingOfClass } from './others.ts';
import { traitOf } from './heat.ts';
import { bodyFeelStrength } from './fever.ts';
import { heardCommand } from './teaching.ts';

export const MAX_WORDS_PER_UTTERANCE = 5;
export const MAX_WORD_LENGTH = 14;

/**
 * (H1: a trait a thing shows, and how its own body feels, come after the five older kinds. A word said at the hot soup is
 * about the soup and its heat at once; when the two are level, the thing wins, as a child's first guess at a new word is
 * the whole thing. Across different hot things the heat is what stays the same, and wins: TR2.)
 */
const KINDS: readonly MeaningKind[] = ['noun', 'verb', 'who', 'feel', 'yelp', 'trait', 'body'];
/** Kinds about its inside: how it feels, a cry, and (H1) how its body feels hot or cold. */
const INNER: readonly MeaningKind[] = ['feel', 'yelp', 'body'];
function inner(kind: MeaningKind): boolean {
  return INNER.includes(kind);
}
/**
 * One word, two senses (H1, TR4): a trait a thing shows and its body's feeling of the same trait ("hot" for the hot soup
 * and for itself hot) are not rivals. Neither pushes the other down, and holding both is not being torn.
 */
function sameSense(a: MeaningKind, ai: number, b: MeaningKind, bi: number): boolean {
  return ai === bi && ((a === 'trait' && b === 'body') || (a === 'body' && b === 'trait'));
}
/**
 * A thing and how it is are not rivals for a word (H1, TR2): said at the hot soup, "hot" may be about the soup or its
 * heat, and only another hot thing can tell which. So a word that is mostly about a thing doesn't push its trait down;
 * once the trait is what stays the same across things, it is the main meaning, and that pushes the things down.
 */
function spares(main: MeaningKind, kind: MeaningKind): boolean {
  return main === 'noun' && kind === 'trait';
}
/**
 * A word in doubt (pass 15) was about a thing or an action, and the doubt is about which: it moves only among those. (A
 * scolded pet is plainly upset and has just cried out, and without this the word it is being corrected on drifted to
 * "upset" or to its cry.)
 */
const OUTSIDE: readonly MeaningKind[] = ['noun', 'verb'];
/** What a word said straight after a cry is paired with: the cries, and the things and actions it pushes down. */
const PAIRED: readonly MeaningKind[] = ['noun', 'verb', 'yelp'];
const SELF = WHO.indexOf('self');
const HURT_CRY = YELPS.indexOf('hurt');
const DELIGHTED_CRY = YELPS.indexOf('delighted');
const SLEEP_VERB = VERBS.indexOf('sleep');
const WAIT = VERBS.indexOf('wait');
const COME = VERBS.indexOf('come');

/**
 * Split what the player typed into at most five words, each with the way it was spelled. Punctuation and digits are
 * dropped. `word` is lowercase, and is what the pet matches on; `shown` keeps the player's capitals ("Mochi"), and is
 * how the pet and the page show it.
 */
export function tokenizeCased(text: string): { word: string; shown: string }[] {
  const out: { word: string; shown: string }[] = [];
  if (typeof text !== 'string') return out;
  // Normalise first so "café" is one word however it was typed; keep accents and combining marks.
  // (Lowercasing never turns a letter into a non-letter, so splitting before or after it gives the same words.)
  for (const raw of text.normalize('NFC').split(/[^\p{L}\p{M}]+/u)) {
    if (!raw) continue;
    // Cut by whole characters, never through the middle of one.
    const word = Array.from(raw.toLowerCase()).slice(0, MAX_WORD_LENGTH).join('');
    const shown = Array.from(raw).slice(0, MAX_WORD_LENGTH).join('');
    if (!out.some((t) => t.word === word)) out.push({ word, shown });
    if (out.length >= MAX_WORDS_PER_UTTERANCE) break;
  }
  return out;
}

/** Split what the player typed into at most five lowercase words. Punctuation and digits are dropped. */
export function tokenize(text: string): string[] {
  return tokenizeCased(text).map((t) => t.word);
}

/** How a word is shown: the way the player spelled it ("Mochi"), or as stored when they never used capitals. */
export function shownOf(w: Pick<WordEntry, 'text' | 'spelling'>): string {
  return typeof w.spelling === 'string' && w.spelling.toLowerCase() === w.text ? w.spelling : w.text;
}

/**
 * Remember how the player spelled a word. The first spelling sticks, except that capitals win over none: a pet named
 * "mochi" by an earlier build (which lost capitals) shows "Mochi" once the player types it that way.
 */
function noteSpelling(w: WordEntry, shown: string): void {
  if (shown === w.text || shown.toLowerCase() !== w.text) return;
  const current = shownOf(w);
  if (current === w.text) w.spelling = shown;
}

function findWord(me: Critter, text: string): WordEntry | null {
  for (const w of me.lang.words) if (w.text === text) return w;
  return null;
}

/** A word it has met, shown as the player spelled it; the text itself if it has no such word. */
export function shownText(me: Critter, text: string): string {
  const w = findWord(me, text);
  return w ? shownOf(w) : text;
}

/**
 * Group what was typed into the units the pet treats as words.
 *
 * It keeps words it knows apart and takes a run of words it has never met as one new word,
 * so "wake up" is learned as a single thing while "push ball" stays two once it knows either.
 * In order of preference, at each position:
 *   1. a phrase it knows;
 *   2. a single word it knows;
 *   3. a phrase it has met but isn't sure of (unless a word it knows is hiding inside);
 *   4. a single word it has met;
 *   5. a new run of words it has never met.
 */
export function unitsOf(me: Critter, text: string): string[] {
  return unitsOfCased(me, text).map((u) => u.unit);
}

/** A spelling the player has confirmed ("bad" for "bed") is heard plainly as the word it joined. */
function heardAs(me: Critter, tokens: { word: string; shown: string }[]): { word: string; shown: string }[] {
  const out: { word: string; shown: string }[] = [];
  for (const t of tokens) {
    const owner = me.lang.words.find((w) => w.alsoSpelled?.includes(t.word));
    const next = owner ? { word: owner.text, shown: shownOf(owner) } : t;
    if (!out.some((o) => o.word === next.word)) out.push(next);
  }
  return out;
}

const VOWELS = 'aeiou';
/** Words of this many letters or more may be one letter more or less off. */
const NEAR_LONG = 7;

/** Is `a` one sound off `b`: one vowel swapped for another, same length, or (long words) one letter more or less? */
export function oneSoundOff(a: string, b: string): boolean {
  if (a === b || a.includes(' ') || b.includes(' ')) return false;
  // "baddie" and "beddy" end the same way ("-ie" and "-y" sound alike), so they differ by the one vowel.
  const ending = (w: string): string => (w.length >= 5 && w.endsWith('ie') ? `${w.slice(0, -2)}y` : w);
  const x = Array.from(ending(a));
  const y = Array.from(ending(b));
  if (x.length === y.length) {
    let swaps = 0;
    for (let i = 0; i < x.length; i++) {
      if (x[i] === y[i]) continue;
      if (!VOWELS.includes(x[i]) || !VOWELS.includes(y[i])) return false;
      swaps++;
    }
    return swaps === 1;
  }
  if (Math.abs(x.length - y.length) !== 1 || Math.max(x.length, y.length) < NEAR_LONG) return false;
  const [short, long] = x.length < y.length ? [x, y] : [y, x];
  let i = 0;
  while (i < short.length && short[i] === long[i]) i++;
  for (let j = i; j < short.length; j++) if (short[j] !== long[j + 1]) return false;
  return true;
}

/**
 * The one word it knows that this unknown spelling is one sound off, if there is exactly one. None if the spelling is
 * itself a word it knows (two known words are never mixed up), was scolded as that word, or two known words fit.
 */
function nearWordOf(me: Critter, unit: string): WordEntry | null {
  if (findWord(me, unit)?.known) return null;
  let found: WordEntry | null = null;
  for (const w of me.lang.words) {
    if (!w.known || w.keptApart?.includes(unit) || !oneSoundOff(unit, w.text)) continue;
    if (found) return null;
    found = w;
  }
  return found;
}

/** Like unitsOf, with each unit as the player spelled it. */
export function unitsOfCased(me: Critter, text: string): { unit: string; shown: string }[] {
  const cased = heardAs(me, tokenizeCased(text));
  const tokens = cased.map((t) => t.word);
  const maxLen = Math.max(1, Math.round(me.genome.lang.maxPhraseWords));
  const knownSingle = (i: number): boolean => findWord(me, tokens[i])?.known === true;
  const phraseAt = (i: number, mustBeKnown: boolean): number => {
    for (let n = Math.min(maxLen, tokens.length - i); n >= 2; n--) {
      const w = findWord(me, tokens.slice(i, i + n).join(' '));
      if (!w) continue;
      if (mustBeKnown) {
        if (w.known) return n;
        continue;
      }
      let hidesKnown = false;
      for (let j = i; j < i + n; j++) if (knownSingle(j)) hidesKnown = true;
      if (!hidesKnown) return n;
    }
    return 0;
  };
  const met = (i: number): boolean => findWord(me, tokens[i]) !== null || phraseAt(i, true) > 0 || phraseAt(i, false) > 0;

  const units: { unit: string; shown: string }[] = [];
  let i = 0;
  while (i < tokens.length) {
    let n = phraseAt(i, true);
    if (!n && knownSingle(i)) n = 1;
    if (!n) n = phraseAt(i, false);
    if (!n && findWord(me, tokens[i])) n = 1;
    if (!n) {
      n = 1;
      while (n < maxLen && i + n < tokens.length && !met(i + n)) n++;
    }
    const unit = tokens.slice(i, i + n).join(' ');
    const shown = cased.slice(i, i + n).map((t) => t.shown).join(' ');
    if (!units.some((u) => u.unit === unit)) units.push({ unit, shown });
    i += n;
  }
  return units;
}

export interface Meaning {
  kind: MeaningKind;
  index: number;
  strength: number;
}

type Links = Pick<WordEntry, 'noun' | 'verb' | 'who' | 'feel' | 'yelp' | 'trait' | 'body'>;

function linksOf(w: Links, kind: MeaningKind): number[] {
  switch (kind) {
    case 'noun':
      return w.noun;
    case 'verb':
      return w.verb;
    case 'who':
      return w.who;
    case 'feel':
      return w.feel;
    // (A word made by hand, in a test, may have none yet: H1.)
    case 'trait':
      return (w.trait ??= new Array<number>(TRAITS.length).fill(0));
    case 'body':
      return (w.body ??= new Array<number>(BODY_FEELS.length).fill(0));
    default:
      return w.yelp;
  }
}

/** The word's strongest link, or null if it has none yet. */
export function meaningOf(w: WordEntry): Meaning | null {
  let best: Meaning | null = null;
  for (const kind of KINDS) {
    const links = linksOf(w, kind);
    for (let i = 0; i < links.length; i++) {
      if (links[i] > (best?.strength ?? 0)) best = { kind, index: i, strength: links[i] };
    }
  }
  return best;
}

export function meaningName(m: Meaning): string {
  if (m.kind === 'noun') return CLASSES[m.index];
  if (m.kind === 'verb') return VERBS[m.index];
  if (m.kind === 'feel') return FEELINGS[DRIVES[m.index]];
  if (m.kind === 'yelp') return YELPS[m.index];
  // (H1: "hot" for a hot thing; "feeling hot" for itself.)
  if (m.kind === 'trait') return TRAITS[m.index];
  if (m.kind === 'body') return `feeling ${BODY_FEELS[m.index]}`;
  return 'itself';
}

/** Is the word in doubt: scolded right after it acted on it, and not settled since (pass 15)? */
export function inDoubt(s: SimState, w: WordEntry): boolean {
  return typeof w.doubtUntil === 'number' && s.tick < w.doubtUntil;
}

/** Is the word torn between two meanings: its second strongest link at least `tornAt` of its strongest, and not faint? */
export function torn(me: Critter, w: WordEntry): boolean {
  let first = 0;
  let second = 0;
  for (const kind of KINDS) {
    // (A trait and its body's feeling are one word's two senses, not two meanings: H1. Counted once, at the stronger.
    // Feeling sick, H2b, has no trait beside it: it counts on its own.)
    const links = kind === 'body' ? linksOf(w, kind).slice(TRAITS.length) : linksOf(w, kind);
    for (let i = 0; i < links.length; i++) {
      const v = kind === 'trait' ? Math.max(links[i], linksOf(w, 'body')[i] ?? 0) : links[i];
      if (v > first) {
        second = first;
        first = v;
      } else if (v > second) second = v;
    }
  }
  return second > me.genome.lang.quietBelow && second >= me.genome.lang.tornAt * first;
}

/** Which of its cries a word is its word for (index into YELPS): a known word whose main meaning is the cry. -1 if none. */
export function cryOf(w: WordEntry): number {
  if (!w.known) return -1;
  const m = meaningOf(w);
  return m && m.kind === 'yelp' ? m.index : -1;
}

/** Its words for its cries in what the player said, in order, before it hears it (pass 15: praise and scold words). */
export function cryWordsIn(me: Critter, text: string): { word: WordEntry; cry: number }[] {
  const out: { word: WordEntry; cry: number }[] = [];
  for (const unit of unitsOf(me, text)) {
    const w = findWord(me, unit);
    const cry = w ? cryOf(w) : -1;
    if (w && cry >= 0) out.push({ word: w, cry });
  }
  return out;
}

/** The thing a sentence names, if it has a word it knows for one ("no candle"): its class, or -1. */
export function thingNamedIn(me: Critter, text: string): number {
  for (const unit of unitsOf(me, text)) {
    const w = findWord(me, unit);
    const m = w?.known ? meaningOf(w) : null;
    if (m && m.kind === 'noun') return m.index;
  }
  return -1;
}

/** The cry whose word a word said now would be about: one it made within `yelpWordWindowSec`, or -1. */
function cryJustNow(s: SimState, me: Critter): number {
  const y = me.pet.lastYelp;
  if (y.kind < 0 || y.tick < 0 || s.tick - y.tick > me.genome.lang.yelpWordWindowSec * TICK_HZ) return -1;
  return y.kind;
}

/** The word the pet would use for a class, an action, itself, a feeling or a cry: a known word whose main meaning is that. */
export function wordFor(me: Critter, kind: MeaningKind, index: number): WordEntry | null {
  let best: WordEntry | null = null;
  let bestStrength = 0;
  for (const w of me.lang.words) {
    if (!w.known) continue;
    const m = meaningOf(w);
    if (!m || m.kind !== kind || m.index !== index) continue;
    if (m.strength > bestStrength) {
      best = w;
      bestStrength = m.strength;
    }
  }
  return best;
}

/**
 * Its word for its body hot or cold (H1, TR4): a known word mostly about that, or one mostly about the same trait in
 * things that it has also learned for itself (one word, two senses: "hot").
 */
export function bodyWordFor(me: Critter, trait: number): WordEntry | null {
  const own = wordFor(me, 'body', trait);
  if (own) return own;
  const g = me.genome.lang;
  let best: WordEntry | null = null;
  for (const w of me.lang.words) {
    if (!w.known || !((w.body?.[trait] ?? 0) >= g.knownThreshold)) continue;
    const m = meaningOf(w);
    if (m?.kind === 'trait' && m.index === trait && (!best || w.body[trait] > best.body[trait])) best = w;
  }
  return best;
}

function findOrAddWord(me: Critter, text: string, keep: readonly string[]): WordEntry | null {
  const found = findWord(me, text);
  if (found) return found;
  const words = me.lang.words;
  if (words.length >= me.genome.lang.maxWords) {
    // Memory is full: forget the weakest word it never properly learned.
    // Never one from the sentence it is hearing right now.
    let weakest = -1;
    let weakestStrength = Infinity;
    for (let i = 0; i < words.length; i++) {
      if (words[i].known || keep.includes(words[i].text)) continue;
      const strength = meaningOf(words[i])?.strength ?? 0;
      if (strength < weakestStrength) {
        weakest = i;
        weakestStrength = strength;
      }
    }
    if (weakest < 0) return null;
    words.splice(weakest, 1);
  }
  const fresh: WordEntry = {
    text,
    noun: new Array<number>(CLASSES.length).fill(0),
    verb: new Array<number>(VERBS.length).fill(0),
    who: new Array<number>(WHO.length).fill(0),
    feel: new Array<number>(DRIVES.length).fill(0),
    yelp: new Array<number>(YELPS.length).fill(0),
    trait: new Array<number>(TRAITS.length).fill(0),
    body: new Array<number>(BODY_FEELS.length).fill(0),
    timesHeard: 0,
    known: false,
  };
  words.push(fresh);
  return fresh;
}

/**
 * For the teaching report (11/22): the first time it knows a word, how many times it had heard it and how long after the
 * first. `again`: it has just worked out a word it knew is about how things are or how it feels (H1's "hot" said at a
 * second hot thing), which counts as learning it anew. A word from before the report kept count (no `heardAt`) stays
 * unknown.
 */
function noteLearned(s: SimState, w: WordEntry, again: boolean): void {
  if (typeof w.heardAt !== 'number' || (w.learnedIn && !again)) return;
  w.learnedIn = { goes: w.timesHeard, sec: Math.max(0, (s.tick - w.heardAt) / TICK_HZ) };
}

/** How loudly a link calls for its concept: silent below `quiet`, full volume from `full` up. */
function callVolume(link: number, quiet: number, full: number): number {
  if (link <= quiet) return 0;
  if (link >= full || full <= quiet) return 1;
  return (link - quiet) / (full - quiet);
}

/** Strongest claim any OTHER word has on a concept. */
function claimedByOthers(me: Critter, self: WordEntry, kind: MeaningKind, index: number): number {
  let max = 0;
  for (const w of me.lang.words) {
    if (w === self) continue;
    const v = linksOf(w, kind)[index];
    if (v > max) max = v;
  }
  return max;
}

/** How hard the player is pointing at a thing or calling the pet by name right now: this mutes feelings and cries too. */
function singledOutOutward(me: Critter): number {
  let pointing = me.brain.called;
  for (const p of me.brain.pointed) if (p > pointing) pointing = p;
  // (Showing a thing, twelfth pass, singles it out the same way, with its own gain.)
  let shown = 0;
  for (const p of me.brain.shown ?? []) if (p > shown) shown = p;
  return Math.min(1, Math.max(pointing * me.genome.lang.pointingGain, shown * me.genome.lang.showGain));
}

/** How hard the player has tapped the pet itself: "this is about you". */
export function selectedNow(me: Critter): number {
  return Math.min(1, me.brain.selected * me.genome.lang.pointingGain);
}

/** Does it have a name yet: a known word whose main meaning is itself? */
export function hasName(me: Critter): boolean {
  return wordFor(me, 'who', SELF) !== null;
}

/**
 * Tapped before it has a name: the word is its name, whatever it is feeling. A pet that is always hungry would
 * otherwise never get a name by tapping, because every tapped word would go to the hunger.
 */
function tappedForName(me: Critter): boolean {
  return selectedNow(me) > 0 && (!hasName(me) || insisted);
}

/**
 * BT (Rob 11/25: a new name took dozens of pats): the word being heard or confirmed now was said tapped a moment ago
 * (within `renameWithinSec`), and is said tapped again. You are insisting it is about the critter itself, so it counts as its name whatever it feels, as
 * before it had a name. Set only while one word's links are worked out (`hear`, `confirmPending`).
 */
let insisted = false;
function insisting(s: SimState, me: Critter, w: WordEntry): boolean {
  const last = w.tapped?.at ?? -1;
  return selectedNow(me) > 0 && last >= 0 && s.tick - last <= me.genome.lang.renameWithinSec * TICK_HZ && !(cryOf(w) >= 0);
}

/** How hard the player is singling something out right now: a thing they clicked, the pet they called or tapped. */
function singledOut(me: Critter): number {
  return Math.max(singledOutOutward(me), selectedNow(me));
}

/** Is what the pet is doing right now (or walking over to do) the thing that eases this drive? Eating, when hungry. */
export function easedByWhatItDoes(s: SimState, me: Critter, drive: number): boolean {
  const pet = me.pet;
  if (pet.attention < 0) return false;
  const verb = VERBS[pet.action];
  const obj = thingOfClass(s, me, pet.attention);
  const aff = affordanceFor(me.genome, verb, obj, me.pet.squeaksHeard > 0);
  const name = DRIVES[drive];
  const change = aff?.drives?.[name] ?? aff?.drivesPerSec?.[name];
  return change !== undefined && change < 0;
}

/**
 * How strongly the pet is plainly feeling a drive right now, 0 to 1: nothing below the genome's level
 * for that drive, then growing in proportion to how far above it the drive is.
 * Nothing while what it is doing is easing that very drive: a word said while it eats is about eating.
 * With the pet tapped ("this is about you") the player has said so, so the feeling counts a little lower
 * down and climbs faster, and what it happens to be doing no longer matters.
 */
export function feelStrength(s: SimState, me: Critter, drive: number): number {
  const g = me.genome.lang;
  const tapped = selectedNow(me) > 0;
  const above = g.feelAbove[DRIVES[drive]] - (tapped ? g.selectedFeelDrop : 0);
  const ramp = g.feelRamp * (tapped ? g.selectedRampShare : 1);
  const level = me.chem.drives[drive];
  if (!(level > above) || !(ramp > 0)) return 0;
  if (!tapped && easedByWhatItDoes(s, me, drive)) return 0;
  const strength = (level - above) / ramp;
  return strength > 1 ? 1 : strength;
}

/** The strongest feeling or cry on its mind right now, 0 to 1 (H1: feeling hot or cold too). */
function innerStrongest(s: SimState, me: Critter): number {
  let strongest = 0;
  for (let d = 0; d < DRIVES.length; d++) strongest = Math.max(strongest, feelStrength(s, me, d));
  for (const y of me.lang.yelpTrace) strongest = Math.max(strongest, y);
  for (let t = 0; t < BODY_FEELS.length; t++) strongest = Math.max(strongest, bodyFeelStrength(me, t));
  return strongest;
}

/**
 * Is something plainly going on inside it: a feeling it plainly has, or a cry it made a moment ago?
 * `scale` lets the same question be asked more loosely later, when a pat arrives and the feeling may
 * have faded a little (talking to it eases loneliness a touch).
 */
function plainInside(s: SimState, me: Critter, scale = 1): boolean {
  const g = me.genome.lang;
  for (let d = 0; d < DRIVES.length; d++) if (feelStrength(s, me, d) >= g.feelHoldAbove * scale) return true;
  for (let t = 0; t < BODY_FEELS.length; t++) if (bodyFeelStrength(me, t) >= g.feelHoldAbove * scale) return true;
  return me.lang.yelpTrace.some((y) => y >= g.yelpHoldAbove * scale);
}

/** A feeling, a cry or (H1) its body hot or cold, as it is in its mind right now, before any cap: 0 to 1. */
function innerOf(s: SimState, me: Critter, kind: MeaningKind, index: number): number {
  if (kind === 'body') return bodyFeelStrength(me, index);
  return kind === 'feel' ? feelStrength(s, me, index) : me.lang.yelpTrace[index];
}

/**
 * The trait a thing of this class shows right now (H1, TR1): hot, cold or -1. A word said at the thing is about this
 * too, as much as about the thing.
 */
export function traitOfClass(s: SimState, me: Critter, cls: number): number {
  const o = thingOfClass(s, me, cls);
  return o ? traitOf(s, o) : -1;
}

/**
 * Is it eating from the player's hand right now? Then the player has shown what is going on, as plainly as pointing:
 * a word said over it is about the eating, not about how lonely or bored it happens to be.
 */
export function handFedNow(me: Critter): boolean {
  return me.pet.handFed && VERBS[me.pet.action] === 'eat';
}

/** Pointing at a thing, calling the pet or feeding it by hand mutes its inside. Tapping the pet does not, once it has a name. */
function muteInner(me: Critter): number {
  const by = handFedNow(me) ? 1 : tappedForName(me) ? singledOut(me) : singledOutOutward(me);
  return 1 - me.genome.lang.pointingMutesOthers * by;
}

/**
 * How present a class, an action, the pet itself, a feeling or a cry is in its mind at the moment it hears a word, 0 to 1.
 *
 * The rule the player can rely on:
 *   - Point at a thing, then say a word: the word is about that thing. Everything else is muted.
 *   - Call the pet ("Name it"), then say a word: the word is about the pet. That is how it gets a name.
 *   - Tap the pet, then say a word: the word is about the pet itself. Things and actions are muted.
 *     Until it has a name, it is its name, whatever it is feeling. Once it has one, it is how it feels
 *     (or the cry it has just made) if it is feeling something, and otherwise its name.
 *   - Say a word without any of these: the word is mostly about what the pet is doing.
 *     What it is looking at counts too, but less.
 *   - A feeling counts only while it is strong, and pointing or calling mutes it like everything else.
 *     Heard in passing it never counts for more than an action in full swing (`innerCap`); a pat straight
 *     after the word is where a feeling is confirmed (see `answerPresence`).
 */
export function presenceNow(s: SimState, me: Critter, kind: MeaningKind, index: number): number {
  const g = me.genome.lang;
  const mute = 1 - g.pointingMutesOthers * singledOut(me);
  // (H1: a trait is as present as the thing that shows it, pointed at or looked at: the hot soup's heat with the soup.)
  if (kind === 'trait') {
    let most = 0;
    for (let c = 0; c < CLASSES.length; c++) if (traitOfClass(s, me, c) === index) most = Math.max(most, presenceNow(s, me, 'noun', c));
    return most;
  }
  if (inner(kind)) {
    const cap = selectedNow(me) > 0 && !tappedForName(me) ? 1 : g.innerCap;
    return innerOf(s, me, kind, index) * muteInner(me) * cap;
  }
  if (kind === 'who') {
    if (index !== SELF) return 0;
    const byName = Math.min(1, me.brain.called * g.pointingGain);
    // (BT, Rob 11/25: tapped while it plainly feels something, a word still counts toward its name, at `renameShare`: a
    // new name said tapped over a few moments lands whatever it feels; a feeling word still goes to the feeling.)
    const byTap = tappedForName(me) || innerStrongest(s, me) < g.selectedNameBelow ? selectedNow(me) : selectedNow(me) * g.renameShare;
    return Math.max(byName, byTap);
  }
  if (kind === 'verb') return me.lang.verbTrace[index] * mute;
  const pointedHere = Math.min(1, Math.max(me.brain.pointed[index] * g.pointingGain, (me.brain.shown?.[index] ?? 0) * g.showGain));
  const lookedAt = me.lang.nounTrace[index] * g.nounSalienceUnpointed * mute;
  return Math.max(pointedHere, lookedAt);
}

/**
 * Presence used for learning a word.
 * If the pet noted the moment the player started typing, that moment counts in full
 * and the moment the word arrives counts for less. With no note, only the arrival counts.
 */
export function presence(s: SimState, me: Critter, kind: MeaningKind, index: number): number {
  const now = presenceNow(s, me, kind, index);
  const note = me.lang.listening;
  if (note.tick < 0 || s.tick - note.tick > me.genome.lang.listenWindowSec * TICK_HZ) return now;
  // (BT: insisting on its name, what it felt as you began typing is muted too.)
  if (insisted && inner(kind)) return now;
  const then = linksOf(note, kind)[index];
  const late = now * me.genome.lang.arrivalWeight;
  return then > late ? then : late;
}

/** The player has started typing: note what is present right now. */
export function startListening(s: SimState, me: Critter): void {
  me.lang.listening = {
    tick: s.tick,
    noun: CLASSES.map((_, c) => presenceNow(s, me, 'noun', c)),
    verb: VERBS.map((_, v) => presenceNow(s, me, 'verb', v)),
    who: WHO.map((_, p) => presenceNow(s, me, 'who', p)),
    feel: DRIVES.map((_, d) => presenceNow(s, me, 'feel', d)),
    yelp: YELPS.map((_, y) => presenceNow(s, me, 'yelp', y)),
    trait: TRAITS.map((_, t) => presenceNow(s, me, 'trait', t)),
    body: BODY_FEELS.map((_, t) => presenceNow(s, me, 'body', t)),
  };
}

/**
 * The action a pat or a scolding is about: what it is doing, or what it only just stopped doing.
 * A bite the player is feeding it by hand is the player's own doing, so a pat is about it from the first moment.
 */
export function actionInFocus(s: SimState, me: Critter, from = -1): number {
  if (me.pet.handFed) return me.pet.action;
  // (A spoken answer, "good", is about what it was doing when you started saying it: pass 15.)
  const late = s.tick - me.pet.actionStartedAt < me.genome.lang.patLagSec * TICK_HZ || (from >= 0 && me.pet.actionStartedAt > from);
  return late ? me.pet.previousAction : me.pet.action;
}

/** Is it still just listening, because it was plainly feeling something when it heard the word? */
function holding(s: SimState, me: Critter): boolean {
  return s.tick < me.lang.pending.holdUntil && !handFedNow(me) && plainInside(s, me, me.genome.lang.feelHoldKeep);
}

/**
 * Presence for a "yes" or a "no": like presenceNow, but sharply about the one action in focus.
 *
 * A pat straight after a word said while it was plainly feeling something is about the feeling, in full;
 * the action it happens to be doing counts for little. A pat that comes after it has gone off guessing
 * is about the action, as it always was, and the feeling counts for little.
 */
function answerPresence(s: SimState, me: Critter, kind: MeaningKind, index: number, held = holding(s, me), from = -1): number {
  const g = me.genome.lang;
  if (inner(kind)) {
    const full = innerOf(s, me, kind, index) * muteInner(me);
    // Tapped (once it has a name), or a pat straight after the word: it is about how it feels.
    return held || (selectedNow(me) > 0 && !tappedForName(me)) ? full : full * g.confirmSpill;
  }
  const here = presenceNow(s, me, kind, index);
  if (kind !== 'verb') return here;
  // (BT, the 11/22 plan: a pat while it sleeps is about its sleeping, so "sleep" can be taught while it sleeps. Hearing a
  // word over it still sticks to "sleep" only a little, so "wake up" isn't learned as sleep.)
  if (me.pet.asleep && index === SLEEP_VERB && me.pet.action === SLEEP_VERB) return 1;
  if (held) return here * g.confirmSpill;
  return index === actionInFocus(s, me, from) ? here : here * g.confirmSpill;
}

/**
 * "Yes, that", at `share` of a pat's strength: each link moves up by what is present and down by what is absent. A pat
 * is share 1; a word said straight after a cry (pass 15) is `cryPairShare` of one, as if the pat came straight away.
 */
function confirmLinks(s: SimState, me: Critter, w: WordEntry, share: number, kinds: readonly MeaningKind[], held?: boolean, from = -1, pat = false): void {
  const g = me.genome.lang;
  // (BT, the 11/22 plan, change 2: a pat is "this too", so a word another word already means is cut less. Only a pat, and
  // not a word in doubt.)
  const exclusive = pat && !inDoubt(s, w) ? g.mutualExclusivityPat : g.mutualExclusivity;
  const nameBefore = w.who[SELF];
  for (const kind of kinds) {
    const links = linksOf(w, kind);
    for (let i = 0; i < links.length; i++) {
      const a = links[i];
      const here = answerPresence(s, me, kind, i, held ?? holding(s, me), from);
      const claimed = claimedByOthers(me, w, kind, i);
      const next = a + share * g.confirmUp * here * (1 - exclusive * claimed) * (1 - a) - share * g.confirmDown * (1 - here) * a;
      links[i] = !(next > 0) ? 0 : next > 1 ? 1 : next;
    }
  }
  // (BT, its own name: one name at a time. A pat that firms a word up as its name, while you tap or call it, takes that
  // rise off its other words for itself, so a new name can overtake an old one and the old one doesn't come back.)
  const rise = w.who[SELF] - nameBefore;
  if (pat && rise > 0 && (selectedNow(me) > 0 || me.brain.called > 0) && g.nameTakesOver > 0) {
    for (const o of me.lang.words) {
      if (o === w || !(o.who[SELF] > 0)) continue;
      markName(o);
      o.who[SELF] = Math.max(0, o.who[SELF] - g.nameTakesOver * rise);
      if (o.known) o.known = (meaningOf(o)?.strength ?? 0) >= g.knownThreshold - g.knownSlack;
    }
  }
}

/** Is this word its name: a known word whose main meaning is itself? */
function isItsName(w: WordEntry): boolean {
  const m = w.known ? meaningOf(w) : null;
  return !!m && m.kind === 'who' && m.index === SELF;
}

/** TF: a word that is its name now is remembered as having been its name (`wasName`), however far the name wears later. */
function markName(w: WordEntry): void {
  if (isItsName(w)) w.wasName = true;
}

/** Once a name has landed, the pointing or calling that went with it has done its job. */
function nameLanded(me: Critter, w: WordEntry): void {
  const m = meaningOf(w);
  if (!w.known || !m) return;
  if (m.kind === 'noun') {
    me.brain.pointed[m.index] = 0;
    me.brain.shown[m.index] = 0;
  }
  if (m.kind === 'who') me.brain.called = 0;
  // Tapped for a name, a feeling or a cry (or feeling hot: H1): that has been used up.
  if (m.kind === 'who' || inner(m.kind)) me.brain.selected = 0;
}

/** Is the pet still waiting to find out what a word means? */
export function pendingLive(s: SimState, me: Critter): boolean {
  return (me.lang.pending.texts.length > 0 || !!me.lang.pending.near) && s.tick <= me.lang.pending.until;
}

/** Is it actively trying things to find out? */
export function isGuessing(s: SimState, me: Critter): boolean {
  return me.lang.pending.guessing && pendingLive(s, me) && !holding(s, me);
}

function clearPending(me: Critter): void {
  me.lang.pending = { texts: [], since: -1, until: -1, guessing: false, holdUntil: -1 };
}

/**
 * A single word has just become known. Any half-learned lump that contains it ("push ball",
 * said before it knew "ball") will never be heard as a lump again, so forget it.
 */
function dropStalePhrases(me: Critter, learned: string): void {
  if (learned.includes(' ')) return;
  const stale = (text: string): boolean => text.includes(' ') && text.split(' ').includes(learned);
  me.lang.words = me.lang.words.filter((w) => w.known || !stale(w.text));
  me.lang.pending.texts = me.lang.pending.texts.filter((t) => findWord(me, t) !== null);
}

/** Tidy up after a word's links changed: one meaning per word, known or not, and tell the brain. */
function afterChange(s: SimState, me: Critter, w: WordEntry, ev: SimEvent[]): HeardWord {
  const g = me.genome.lang;

  // One meaning per word: the strongest link pushes the others down.
  const after = meaningOf(w);
  if (after) {
    // A word for a feeling or a cry lets go of the thing or action it happened to be heard with, more firmly than usual.
    const squash = (inner(after.kind) ? g.innerOneMeaning : g.oneMeaningPerWord) * after.strength;
    for (const kind of KINDS) {
      const links = linksOf(w, kind);
      for (let i = 0; i < links.length; i++) {
        // (A trait's other sense, its body's feeling of it, stays: one word, two senses. H1, TR4.)
        // (BT: insisting on its name, the name it is becoming isn't pushed down by the feeling it was taken for.)
        if (insisted && kind === 'who') continue;
        // (BT fixes: a word moving over to a cry word keeps what it has of the cry while its old meaning is still the
        // stronger, or the old meaning would push the new one down at every go.)
        if (kind === 'yelp' && moving(s, me, w) && w.moveGoes!.cry === i) continue;
        if (!(after.kind === kind && after.index === i) && !sameSense(after.kind, after.index, kind, i) && !spares(after.kind, kind)) links[i] *= 1 - squash;
      }
    }
  }

  const wasKnown = w.known;
  const strength = after?.strength ?? 0;
  // A little slack below the threshold so a word doesn't flicker in and out of being known.
  w.known = wasKnown ? strength >= g.knownThreshold - g.knownSlack : strength >= g.knownThreshold;
  markName(w);
  const justLearned = !wasKnown && w.known;
  if (justLearned && after) {
    noteLearned(s, w, false);
    ev.push({ type: 'learned', tick: s.tick, word: w.text, shown: shownOf(w), kind: after.kind, name: meaningName(after) });
    dropStalePhrases(me, w.text);
  }
  return {
    text: w.text,
    shown: shownOf(w),
    strength,
    known: w.known,
    justLearned,
    meaning: after ? { kind: after.kind, name: meaningName(after) } : null,
  };
}

/**
 * Tell the brain what a word calls for. Faint links say nothing (so a stray association from one
 * unlucky moment doesn't steer the pet); a word at the "known" threshold calls at full volume.
 * Returns how loudly the word called the pet by name.
 */
function callBrain(s: SimState, me: Critter, w: WordEntry, share = 1): number {
  const g = me.genome.lang;
  for (let c = 0; c < w.noun.length; c++) {
    const call = callVolume(w.noun[c], g.quietBelow, g.knownThreshold) * share;
    if (call > me.brain.heardNoun[c]) me.brain.heardNoun[c] = call;
  }
  // A word for a trait calls for whatever shows it now (H1): "eat hot" turns its head to the hot things.
  for (let t = 0; t < (w.trait?.length ?? 0); t++) {
    const call = callVolume(w.trait[t], g.quietBelow, g.knownThreshold) * share;
    if (!(call > 0)) continue;
    for (let c = 0; c < CLASSES.length; c++) if (call > me.brain.heardNoun[c] && traitOfClass(s, me, c) === t) me.brain.heardNoun[c] = call;
  }
  for (let v = 0; v < w.verb.length; v++) {
    const call = callVolume(w.verb[v], g.quietBelow, g.knownThreshold) * share;
    if (call > me.brain.heardVerb[v]) me.brain.heardVerb[v] = call;
  }
  return callVolume(w.who[SELF], g.quietBelow, g.knownThreshold) * share;
}

/** `share`: how much of the usual learning (C2: words heard from the other critter teach at `social.hearShare`). */
function updateLinks(s: SimState, me: Critter, w: WordEntry, kind: MeaningKind, before: Meaning | null, plastic: number, share = 1): void {
  const g = me.genome.lang;
  const links = linksOf(w, kind);
  for (let i = 0; i < links.length; i++) {
    const a = links[i];
    const here = presence(s, me, kind, i);
    const isMainMeaning = before !== null && before.kind === kind && before.index === i;
    const claimed = claimedByOthers(me, w, kind, i);
    const up = g.learnUp * share * here * (1 - g.mutualExclusivity * claimed) * (1 - a) * (isMainMeaning ? 1 : plastic);
    const down = g.learnDown * share * (1 - here) * a * plastic;
    const next = a + up - down;
    links[i] = !(next > 0) ? 0 : next > 1 ? 1 : next;
  }
}

/**
 * The pet hears something the player typed.
 * Updates the word links, tells the brain what the words call for, and reports what happened.
 * Returns the strongest link among the words heard (0 if none meant anything yet).
 *
 * `overheard` (C1a, MC9): the words were aimed at the other critter by name ("mo eat", and Mo is the other). It still
 * hears them and they still teach it, but they call for nothing, leave nothing on its mind and don't make it tilt its head.
 */
export function hear(s: SimState, me: Critter, text: string, ev: SimEvent[], overheard = false, share = 1, from?: number, only?: MeaningKind): number {
  const g = me.genome.lang;
  const heard: HeardWord[] = [];
  const unsure: string[] = [];
  let loudest = 0;
  let nameCall = 0;
  let heardKnownVerb = false;
  /** The action a known word in this asks for (11/22, the teaching report), or -1. */
  let toldVerb = -1;
  let otherCall = false;
  const cased = unitsOfCased(me, text);
  const units = cased.map((u) => u.unit);

  // A word was waiting for a "yes" about the thing the player singled out, and the player has
  // moved on to saying something else: let go of that thing, or this would be taken as its name too.
  if (!overheard && pendingLive(s, me) && me.lang.pending.texts.length > 0 && !me.lang.pending.guessing && !units.some((u) => me.lang.pending.texts.includes(u))) {
    me.brain.pointed.fill(0);
    me.brain.shown.fill(0);
    me.brain.called = 0;
    me.brain.selected = 0;
  }
  const naming = singledOut(me) > g.namingAbove;
  // (BT fixes, 11/28: what was said, for a Scold a moment later.)
  if (!overheard) me.lang.lastSaid = { texts: [...units], tick: s.tick };
  // (BT fixes, Rob 11/28: "no eat fountain" is not "eat". In a sentence that holds its scold word, a word for an action
  // is heard and learned from as ever, but it isn't a command: what it was told to do before stays as it was.)
  const scolding = !overheard && units.some((u) => {
    const w = findWord(me, u);
    return !!w && cryOf(w) === HURT_CRY;
  });
  const verbsBefore = scolding ? [...me.brain.heardVerb] : null;
  // (BT fixes, Rob 11/28: "there doesn't seem to be a pat word at all". Said within `patPairSec` after a Pat, a word is
  // its praise word's, as one said before a Scold is its scold word's: a go at `cryPairShare`, settled, not learned as
  // what it is doing, so the next Pat doesn't take it for an action. Not when you tap, call, point or name, nor asleep
  // (a word then is about sleeping); not a word still on its mind; and not after a Pat that answered a word ("yes, that"
  // ends a lesson, and what you say next is the next lesson: measured, "ball" patted, then "push", went to the praise).)
  const patAt = me.pet.lastPattedAt;
  const lonePat = me.lang.patAnswered?.tick === patAt && me.lang.patAnswered.texts.length === 0;
  const afterPat =
    !overheard && lonePat && g.patPairSec > 0 && g.cryPairShare > 0 && patAt >= 0 && s.tick - patAt <= Math.round(g.patPairSec * TICK_HZ) && !naming && !(selectedNow(me) > 0) && !(me.brain.called > 0) && !me.pet.asleep;
  const onMind = afterPat && pendingLive(s, me) ? me.lang.pending.texts : [];
  const praiseIn = afterPat && units.some((u) => {
    const w = findWord(me, u);
    return !!w && cryOf(w) === DELIGHTED_CRY;
  });

  let near: { heard: string; word: string } | null = null;
  const knownNow: string[] = [];
  let tilt: WordEntry | null = null;
  /** Everything heard was its words for its cries ("good"): an answer, which leaves a word still being learned on its mind. */
  let onlyCryWords = true;
  for (const { unit, shown } of cased) {
    // One sound off a word it knows (and not itself a word it knows): it takes it for that word, unsure, and asks.
    const guess: WordEntry | null = near || overheard ? null : nearWordOf(me, unit);
    if (guess) {
      near = { heard: unit, word: guess.text };
      const m = meaningOf(guess);
      const called = callBrain(s, me, guess, g.nearStrength);
      if (called > nameCall) nameCall = called;
      if (m && m.kind === 'verb') heardKnownVerb = true;
      if (m && m.kind !== 'who') otherCall = true;
      const strength = m?.strength ?? 0;
      if (strength * g.nearStrength > loudest) loudest = strength * g.nearStrength;
      heard.push({ text: guess.text, shown: shownOf(guess), strength, known: false, justLearned: false, meaning: m ? { kind: m.kind, name: meaningName(m) } : null });
      continue;
    }
    const w = findOrAddWord(me, unit, units);
    if (!w) continue;
    // (C2: a word it first heard from the other critter is marked as the other's, for the panel: UI8.)
    if (from !== undefined && w.timesHeard === 0) w.from = from;
    w.timesHeard++;
    // (11/22: the first time it hears it, for the teaching report.)
    if (w.timesHeard === 1 && w.heardAt === undefined) w.heardAt = s.tick;
    noteSpelling(w, shown);
    // A word it was corrected on (pass 15): it isn't sure of it, so it asks and waits for a yes or a no.
    const doubted = inDoubt(s, w);

    const before = meaningOf(w);
    // A word it knows well changes slowly, so using it as a command doesn't unteach it.
    const plastic = 1 - g.stability * (before?.strength ?? 0);
    // Its word for a cry, heard other than straight after that cry, is a marker ("good!"), not a name for what is going on:
    // it isn't relearned against the moment, or using it would unteach it (pass 15).
    const cry = cryOf(w);
    // (BT: its name, heard when you neither tap nor call it, is you talking to it: answered, not relearned against what is
    // going on, or saying its name wore it away. Tapped or called, it is learned as before, so a name can be given anew.)
    const ownName = isItsName(w) && !(selectedNow(me) > 0) && !(me.brain.called > 0);
    const marker = (cry >= 0 && cryJustNow(s, me) !== cry) || ownName;
    // (C2: a word heard from the other about what both attend to is about that kind of thing only: the shared look
    // singles it out, as your tap does.)
    insisted = !overheard && insisting(s, me, w);
    if (!overheard && selectedNow(me) > 0) w.tapped = { at: s.tick, again: insisted };
    const praised =
      afterPat && !onMind.includes(w.text) && (!praiseIn || cry === DELIGHTED_CRY) && pairsWithCry(s, me, w, DELIGHTED_CRY, units.length === 1);
    if (praised) pairToCry(s, me, w, DELIGHTED_CRY, false);
    else {
      if (!marker) for (const kind of only ? [only] : doubted ? OUTSIDE : KINDS) updateLinks(s, me, w, kind, before, plastic, share);
      // Said straight after one of its cries, a word counts as part of a pat's "yes" straight away, with no pat: a few
      // pairings make it its word for the cry (pass 15). (Its cries, the things and the actions only: how it happens to
      // feel is left to the hearing, or a scolded pet's word for "no" would go to its upset.)
      // (BT fixes: not its name, said to it plainly: that is answered, as above, or a name said after each scolding drifted
      // toward the scold word.)
      if (cryJustNow(s, me) >= 0 && !doubted && !ownName && g.cryPairShare > 0) confirmLinks(s, me, w, g.cryPairShare * plastic, PAIRED, true);
    }

    const report = afterChange(s, me, w, ev);
    if (praised) settleCry(s, me, w, DELIGHTED_CRY, before, report, ev);
    // A word it knew for a thing that turns out to be about how things are (H1, TR2: "hot" said at the soup, then at the
    // torch): it has worked something out, and says so, as when it learns a word.
    const nowMain = meaningOf(w);
    if (w.known && !report.justLearned && before && nowMain && (nowMain.kind === 'trait' || nowMain.kind === 'body') && (nowMain.kind !== before.kind || nowMain.index !== before.index)) {
      report.justLearned = true;
      noteLearned(s, w, true);
      ev.push({ type: 'learned', tick: s.tick, word: w.text, shown: shownOf(w), kind: nowMain.kind, name: meaningName(nowMain) });
    }
    if (overheard) {
      insisted = false;
      heard.push(doubted ? { ...report, known: false } : report);
      continue;
    }
    // (Insisting on its name, the tap stays until the Pat, unless the word has already landed as its name; and the word,
    // whatever it was taken for, waits for the Pat as one it isn't sure of.)
    const renaming = insisted && !isItsName(w);
    if (!renaming) nameLanded(me, w);
    insisted = false;
    const called = callBrain(s, me, w, doubted ? g.doubtStrength : 1);
    if (called > nameCall) nameCall = called;
    if (w.known && report.meaning) {
      if (report.meaning.kind === 'verb' && !doubted) {
        heardKnownVerb = true;
        const m = meaningOf(w);
        if (toldVerb < 0 && m && m.kind === 'verb') toldVerb = m.index;
      }
      if (report.meaning.kind !== 'who') otherCall = true;
    }
    // (A word paired with a Pat is settled, like its cry words: not on its mind, not a command, nothing to think again over.)
    if (!praised && (!w.known || doubted || renaming)) unsure.push(w.text);
    // (Its cry words aren't commands: they are answered in sim.ts, and don't make it stop and think again.)
    const isCryWord = cryOf(w) >= 0 || praised;
    if (!isCryWord) onlyCryWords = false;
    if (w.known && !isCryWord) knownNow.push(w.text);
    // Torn between two meanings, or in doubt: it holds still a moment and tilts its head.
    if (!tilt && (doubted || (w.known && !isCryWord && torn(me, w)))) tilt = w;
    const strength = doubted ? report.strength * g.doubtStrength : isCryWord ? 0 : report.strength;
    if (strength > loudest) loudest = strength;
    heard.push(doubted ? { ...report, known: false } : report);
  }

  if (overheard) {
    me.lang.listening.tick = -1;
    if (heard.length > 0) ev.push(from === undefined ? { type: 'heard', tick: s.tick, words: heard, overheard: true } : { type: 'heard', tick: s.tick, words: heard, overheard: true, from });
    return 0;
  }

  if (verbsBefore) for (let v = 0; v < verbsBefore.length; v++) me.brain.heardVerb[v] = verbsBefore[v];
  if (scolding) toldVerb = -1;

  // Hearing its name: it stops and looks at you, unless you went on to ask for something. With your hand in the room
  // (the pointer over it), it comes to your hand.
  if (nameCall > 0) {
    me.pet.calledAt = s.tick;
    const hand = s.objects.find((o) => o.kind === 'hand' && o.present);
    // Its name said on its own with your hand on a thing means "come and look at this" (twelfth pass): it comes to the
    // thing and looks at it, not at your hand. (Only its name, alone: "Spot" and a new word together is not this.)
    const near = hand && heard.length === 1 ? thingNearHand(s, me, hand) : null;
    if (near) {
      if (nameCall > me.brain.heardNoun[near.cls]) me.brain.heardNoun[near.cls] = nameCall;
      if (nameCall > me.brain.heardVerb[COME]) me.brain.heardVerb[COME] = nameCall;
      // (Counted as showing the thing too, only if the genome says so: off by default, for the naming test.)
      if (g.nameNearShows > 0) {
        me.brain.shown.fill(0);
        me.brain.pointed.fill(0);
        me.brain.shown[near.cls] = Math.min(1, g.nameNearShows);
      }
    } else if (!otherCall && hand) {
      if (nameCall > me.brain.heardNoun[hand.cls]) me.brain.heardNoun[hand.cls] = nameCall;
      if (nameCall > me.brain.heardVerb[COME]) me.brain.heardVerb[COME] = nameCall;
    } else if (!otherCall && nameCall > me.brain.heardVerb[WAIT]) me.brain.heardVerb[WAIT] = nameCall;
  }

  // Words it isn't sure of stay on its mind for a while. If nothing told it what they are about,
  // it starts trying things to find out.
  if (unsure.length > 0) {
    // Said straight after one of its cries, a new word is about the cry (pass 15): nothing to work out by trying things,
    // and it waits only a moment for a pat, so the next cry can come and the next pairing with it.
    // (Only a word now mostly about the cry: one being taught as an action, say after a pat made it squeal, still guesses.)
    const afterCry =
      cryJustNow(s, me) >= 0 &&
      !naming &&
      unsure.every((t) => {
        const w = findWord(me, t);
        const m = w ? meaningOf(w) : null;
        return !!m && m.kind === 'yelp';
      });
    // (BT: asleep, it doesn't get up to try things: it waits for a pat, which is about its sleeping.)
    const guessing = !naming && !heardKnownVerb && !afterCry && !me.pet.asleep;
    // Plainly feeling something (or just cried out)? Then wait a moment for a pat before going off guessing. (Not for a
    // word in doubt: that one is about a thing or an action.)
    const onlyDoubted = unsure.every((t) => {
      const w = findWord(me, t);
      return !!w && inDoubt(s, w);
    });
    const feelingOn = (guessing || afterCry) && !handFedNow(me) && plainInside(s, me) && !onlyDoubted;
    me.lang.pending = {
      texts: unsure,
      since: s.tick,
      until: s.tick + Math.round((guessing ? g.guessSec : afterCry ? g.feelHoldSec : g.confirmWindowSec) * TICK_HZ),
      guessing,
      holdUntil: feelingOn ? s.tick + Math.round(g.feelHoldSec * TICK_HZ) : -1,
    };
  } else if (heard.length > 0 && !onlyCryWords) {
    clearPending(me);
  }
  // A near-word waits for its own pat or scolding, within the usual window.
  if (near) {
    const p = me.lang.pending;
    if (p.texts.length === 0) {
      p.since = s.tick;
      p.until = s.tick + Math.round(g.confirmWindowSec * TICK_HZ);
    }
    p.near = near;
  }

  // (11/22, the teaching report: a word it knows for an action, said to it, is a command to count.)
  if (toldVerb >= 0) heardCommand(s, me, toldVerb);

  // The words it knew in this, so a scolding right after it acts on one can be about the word (pass 15).
  if (knownNow.length > 0) me.lang.lastKnown = { texts: knownNow, tick: s.tick };
  // It answered to its name (BT, Rob 11/25): a scolding straight after is about the name, as for a word it carried out.
  if (nameCall > 0) {
    const names = knownNow.filter((t) => {
      const w = findWord(me, t);
      return !!w && isItsName(w);
    });
    if (names.length > 0) me.lang.actedOn = { texts: names, tick: s.tick, action: me.pet.action, cls: -1 };
  }
  if (tilt && !me.pet.asleep) {
    me.pet.tiltUntil = s.tick + Math.max(1, Math.round(g.tiltSec * TICK_HZ));
    ev.push({ type: 'tilt', tick: s.tick, word: tilt.text, shown: shownOf(tilt) });
  }

  // The note about when the player started typing has been used up.
  me.lang.listening.tick = -1;
  if (heard.length > 0) ev.push(from === undefined ? { type: 'heard', tick: s.tick, words: heard } : { type: 'heard', tick: s.tick, words: heard, from });
  return loudest;
}

/**
 * Do these words start with its name for the other critter (C1a, MC9: "mo eat", and Mo is the other)? Then they are aimed
 * at the other, and it only overhears them. A name it doesn't know yet aims nothing.
 */
export function aimedAtOther(me: Critter, text: string, otherCls: number): boolean {
  const first = unitsOf(me, text)[0];
  const w = first === undefined ? null : findWord(me, first);
  if (!w || !w.known || cryOf(w) >= 0) return false;
  const m = meaningOf(w);
  return !!m && m.kind === 'noun' && m.index === otherCls;
}

/** Does this start with its own name (TU)? Then it is for it, whichever critter you are tuned to. */
export function aimedAtSelf(me: Critter, text: string): boolean {
  const first = unitsOf(me, text)[0];
  const w = first === undefined ? null : findWord(me, first);
  if (!w || !w.known || cryOf(w) >= 0) return false;
  const m = meaningOf(w);
  return !!m && m.kind === 'who' && m.index === SELF;
}

/** Does this start with a word it knows (TU)? One it doesn't may be a name you are giving the other. */
export function startsKnown(me: Critter, text: string): boolean {
  const first = unitsOf(me, text)[0];
  return first !== undefined && !!findWord(me, first)?.known;
}

/** The thing your hand is on or right by (within `nameNearRange`), if any: the nearest one. Never the hand itself. */
export function thingNearHand(s: SimState, me: Critter, place: Spot | number): WorldObject | null {
  const at = asSpot(place);
  let best: WorldObject | null = null;
  let bestD = me.genome.lang.nameNearRange;
  for (const o of s.objects) {
    if (!o.present || o.kind === 'hand' || o.id === me.pet.holding) continue;
    const d = apart(o, at);
    if (d <= bestD) {
      best = o;
      bestD = d;
    }
  }
  return best;
}

/**
 * While it is guessing, the words on its mind keep calling for whatever they are faintly linked to,
 * so it tries its best guess first.
 */
export function recallPending(s: SimState, me: Critter): void {
  for (const text of me.lang.pending.texts) {
    const w = findWord(me, text);
    if (w) callBrain(s, me, w, inDoubt(s, w) ? me.genome.lang.doubtStrength : 1);
  }
}

/**
 * The answer to "bed?": a pat makes the heard spelling another way to say the word (and drops the heard word's own
 * half-learned entry); a scolding keeps the two apart for good. Returns the word, for the echo, on a yes.
 */
function settleNear(me: Critter, yes: boolean): HeardWord | null {
  const near = me.lang.pending.near;
  if (!near) return null;
  delete me.lang.pending.near;
  const k = findWord(me, near.word);
  if (!k) return null;
  if (!yes) {
    k.keptApart = [...(k.keptApart ?? []).filter((x) => x !== near.heard), near.heard];
    return null;
  }
  k.alsoSpelled = [...(k.alsoSpelled ?? []).filter((x) => x !== near.heard), near.heard];
  me.lang.words = me.lang.words.filter((w) => w.known || w.text !== near.heard);
  me.lang.pending.texts = me.lang.pending.texts.filter((t) => findWord(me, t) !== null);
  const m = meaningOf(k);
  return { text: k.text, shown: shownOf(k), strength: m?.strength ?? 0, known: true, justLearned: false, meaning: m ? { kind: m.kind, name: meaningName(m) } : null };
}

/**
 * "Yes, that." A pat while a word is still on its mind pins the word on what is present right now.
 * Returns what it now makes of each word, for the echo.
 */
export function confirmPending(s: SimState, me: Critter, ev: SimEvent[], from = -1): HeardWord[] {
  const out: HeardWord[] = [];
  if (!pendingLive(s, me)) return out;
  const near = settleNear(me, true);
  if (near) out.push(near);
  const still: string[] = [];
  for (const text of me.lang.pending.texts) {
    const w = findWord(me, text);
    if (!w) continue;
    insisted = selectedNow(me) > 0 && !!w.tapped?.again && w.tapped.at >= me.lang.pending.since;
    confirmLinks(s, me, w, 1, inDoubt(s, w) ? OUTSIDE : KINDS, undefined, from, true);
    const wasDoubted = inDoubt(s, w);
    const report = afterChange(s, me, w, ev);
    insisted = false;
    nameLanded(me, w);
    // "Yes, that" settles a word it was in doubt about (pass 15): known again, in its new meaning if that moved over.
    if (wasDoubted && w.known) {
      delete w.doubtUntil;
      if (!report.justLearned && report.meaning) {
        report.justLearned = true;
        noteLearned(s, w, false);
        ev.push({ type: 'learned', tick: s.tick, word: w.text, shown: shownOf(w), kind: report.meaning.kind, name: report.meaning.name });
      }
    }
    if (!w.known) still.push(text);
    out.push(report);
  }
  if (still.length > 0) me.lang.pending.texts = still;
  else clearPending(me);
  return out;
}

/**
 * C3c: the other critter's "yes, that" (its nuzzle) after it taught this critter a word for a thing of class `cls`: `share`
 * of what your pat does for a word ("half a pat"), for that word as the name of that thing only. It is the teacher's
 * answer, not this critter's own mind: the thing is taken as present whatever this critter looks at now, and the word's
 * other names for things are pressed down as a pat presses down what isn't there. Returns what it now makes of the word,
 * or null for a word it has never heard.
 */
export function yesFromOther(s: SimState, me: Critter, text: string, cls: number, share: number, ev: SimEvent[]): HeardWord | null {
  const w = findWord(me, text);
  if (!w || !(share > 0) || cls < 0 || cls >= w.noun.length) return null;
  const g = me.genome.lang;
  const exclusive = inDoubt(s, w) ? g.mutualExclusivity : g.mutualExclusivityPat;
  const links = w.noun;
  for (let i = 0; i < links.length; i++) {
    const a = links[i];
    const here = i === cls ? 1 : 0;
    const claimed = claimedByOthers(me, w, 'noun', i);
    const next = a + share * g.confirmUp * here * (1 - exclusive * claimed) * (1 - a) - share * g.confirmDown * (1 - here) * a;
    links[i] = !(next > 0) ? 0 : next > 1 ? 1 : next;
  }
  return afterChange(s, me, w, ev);
}

/** "No, not that." A scolding while a word is on its mind unpins it from what is present right now. */
export function denyPending(s: SimState, me: Critter): void {
  const g = me.genome.lang;
  if (!pendingLive(s, me)) return;
  settleNear(me, false);
  for (const text of me.lang.pending.texts) {
    const w = findWord(me, text);
    if (!w) continue;
    for (const kind of KINDS) {
      const links = linksOf(w, kind);
      for (let i = 0; i < links.length; i++) links[i] *= 1 - g.denyDown * answerPresence(s, me, kind, i);
    }
  }
}

/** Is this word moving over to a cry word (BT fixes): enough goes running, the latest within `moveWithinSec`? */
function moving(s: SimState, me: Critter, w: WordEntry): boolean {
  const m = w.moveGoes;
  const g = me.genome.lang;
  return !!m && m.n >= g.moveFromGoes && m.at >= 0 && s.tick - m.at <= Math.round(g.moveWithinSec * TICK_HZ);
}

/** One more go toward `cry` for a word it knows for something else (BT fixes); returns how many goes running. */
function countGo(s: SimState, me: Critter, w: WordEntry, cry: number): number {
  const m = w.moveGoes;
  const running = !!m && m.cry === cry && m.at >= 0 && s.tick - m.at <= Math.round(me.genome.lang.moveWithinSec * TICK_HZ);
  const n = running ? m!.n + 1 : 1;
  w.moveGoes = { cry, n, at: s.tick };
  return n;
}

/**
 * What a word said just before a Scold (`cry` hurt) or just after a Pat (`cry` delighted) does toward that cry's word (BT
 * fixes, 11/28). True: it counts a go toward the cry. Its word for that cry, or one it doesn't know yet, always does (so a
 * scold or praise word firms up with repeats). One it knows for something else, said alone, counts its goes and moves over
 * from `moveFromGoes` on; before that it is what it always was. Never its name, never its other cry's word, and after a
 * Pat never a word for an action (that is the command) or a word in doubt (the scold-then-pat lesson).
 */
function pairsWithCry(s: SimState, me: Critter, w: WordEntry, cry: number, alone: boolean): boolean {
  // (Nor a name a scolding has worn below known, however far: scolded, its name becomes no word, not the scold word. TF:
  // `wasName` remembers it was its name, so this holds after the name has worn below `quietBelow` too.)
  markName(w);
  if (w.wasName || w.who[SELF] > me.genome.lang.quietBelow) return false;
  const c = cryOf(w);
  if (c === cry) return true;
  if (c >= 0) return false;
  const doubted = inDoubt(s, w);
  if (cry === DELIGHTED_CRY && doubted) return false;
  if (!w.known && !doubted) return true;
  if (cry === DELIGHTED_CRY && meaningOf(w)?.kind === 'verb') return false;
  if (!alone) return false;
  return countGo(s, me, w, cry) >= me.genome.lang.moveFromGoes;
}

/**
 * A go toward a cry's word, at `cryPairShare`: the cry's link up, as a word said straight after the cry; every other link
 * down. `deny` (a Scold): what is present also gets the scolding's "no, not that" (`denyDown`), as `denyPending` does.
 */
function pairToCry(s: SimState, me: Critter, w: WordEntry, cry: number, deny: boolean): void {
  const g = me.genome.lang;
  const share = g.cryPairShare;
  for (const kind of KINDS) {
    const links = linksOf(w, kind);
    for (let i = 0; i < links.length; i++) {
      const a = links[i];
      const here = kind === 'yelp' && i === cry ? 1 : 0;
      const claimed = here ? claimedByOthers(me, w, kind, i) : 0;
      const kept = here || !deny ? a : a * (1 - g.denyDown * answerPresence(s, me, kind, i));
      const next = kept + share * g.confirmUp * here * (1 - g.mutualExclusivityPat * claimed) * (1 - a) - share * g.confirmDown * (1 - here) * kept;
      links[i] = !(next > 0) ? 0 : next > 1 ? 1 : next;
    }
  }
}

/**
 * After a go toward a cry: a word that has just become that cry's word (known before for something else) is settled, out
 * of doubt, and says so as when it learns a word. `before`: its main meaning before the go.
 */
function settleCry(s: SimState, me: Critter, w: WordEntry, cry: number, before: Meaning | null, report: HeardWord, ev: SimEvent[]): void {
  if (cryOf(w) !== cry) return;
  delete w.doubtUntil;
  delete w.moveGoes;
  me.lang.pending.texts = me.lang.pending.texts.filter((t) => t !== w.text);
  if (report.justLearned || (before && before.kind === 'yelp' && before.index === cry)) return;
  report.justLearned = true;
  noteLearned(s, w, true);
  ev.push({ type: 'learned', tick: s.tick, word: w.text, shown: shownOf(w), kind: 'yelp', name: YELPS[cry] });
}

/**
 * "no" as a scold (BT, Rob 11/25: "no" couldn't be taught as a scold). A word said within `scoldPairSec` before the Scold
 * button counts toward its scold word (its word for the hurt cry) at `cryPairShare` a go, as a word said straight after
 * the cry does, and never toward a feeling, a thing or an action: those links fall. BT fixes (11/28): every go counts, its
 * scold word's too, so it firms with repeats; a word it knows for something else moves over with repeats (`pairsWithCry`).
 * In a sentence that holds its scold word, only that word ("no eat": "eat" is what is scolded). One saying, one go: the
 * Scold uses it up. Returns the words paired.
 */
export function pairScoldWord(s: SimState, me: Critter, ev: SimEvent[]): string[] {
  const g = me.genome.lang;
  const said = me.lang.lastSaid;
  if (!said || said.texts.length === 0 || said.tick < 0 || !(g.cryPairShare > 0)) return [];
  const texts = said.texts;
  said.texts = [];
  if (s.tick - said.tick > Math.round(g.scoldPairSec * TICK_HZ)) return [];
  const words = texts.map((t) => findWord(me, t)).filter((w): w is WordEntry => !!w);
  const scoldIn = words.some((w) => cryOf(w) === HURT_CRY);
  const paired: string[] = [];
  for (const w of words) {
    if (scoldIn && cryOf(w) !== HURT_CRY) continue;
    if (!pairsWithCry(s, me, w, HURT_CRY, texts.length === 1)) continue;
    const before = meaningOf(w);
    pairToCry(s, me, w, HURT_CRY, true);
    settleCry(s, me, w, HURT_CRY, before, afterChange(s, me, w, ev), ev);
    paired.push(w.text);
  }
  if (paired.length === 0) return paired;
  const p = me.lang.pending;
  p.texts = p.texts.filter((t) => !paired.includes(t));
  if (p.texts.length === 0 && !p.near) clearPending(me);
  return paired;
}

/**
 * Is a scolding now about the same act a scolding has just opened a guess about (BT, the 11/22 plan)? Then it leaves the
 * guess alone: one correction per act.
 */
export function sameScoldedAct(me: Critter): boolean {
  return !!me.lang.pending.byScold && me.pet.actionStartedAt <= me.lang.pending.since;
}

/**
 * A scolding has just put a word it carried out in doubt (BT, the 11/22 plan, change 3: scold, then pat): it starts
 * guessing what the word is about at once, so the player's next pat, on the right act, is the "yes".
 */
export function guessAfterScold(s: SimState, me: Critter, text: string): void {
  me.lang.pending = { texts: [text], since: s.tick, until: s.tick + Math.round(me.genome.lang.guessSec * TICK_HZ), guessing: true, holdUntil: -1, byScold: true };
}

/** A guess came and went with no pat: a quiet "no". The words on its mind loosen their hold on that action. */
export function missPending(me: Critter, action: number): void {
  const keep = 1 - me.genome.lang.guessMiss;
  for (const text of me.lang.pending.texts) {
    const w = findWord(me, text);
    if (w) w.verb[action] *= keep;
  }
}

/**
 * "No, not that", about a word it knows (pass 15): scolded right after it carried out `text` by doing `action` to `cls`.
 * The word's link to what it did weakens by `wrongWordDown` (less than for a word it is still learning: old habits stick),
 * and the word is in doubt for a while. Returns false if the word wasn't one it knew, or it didn't mean what it did.
 */
export function doubtWord(s: SimState, me: Critter, text: string, action: number, cls: number, ev: SimEvent[]): boolean {
  const g = me.genome.lang;
  const w = findWord(me, text);
  const m = w ? meaningOf(w) : null;
  if (!w || !m || !w.known) return false;
  // (BT: scolded straight after it answered to its name, the name weakens as a wrong word does. Not put in doubt: a name
  // in doubt would be relearned as a thing or an action.)
  if (m.kind === 'who' && m.index === SELF) {
    w.wasName = true;
    w.who[SELF] *= 1 - g.wrongWordDown;
    w.known = (meaningOf(w)?.strength ?? 0) >= g.knownThreshold - g.knownSlack;
    ev.push({ type: 'doubt', tick: s.tick, word: w.text, shown: shownOf(w), kind: m.kind, name: meaningName(m), known: w.known });
    return false;
  }
  const did = (m.kind === 'verb' && m.index === action) || (m.kind === 'noun' && m.index === cls);
  if (!did) return false;
  linksOf(w, m.kind)[m.index] *= 1 - g.wrongWordDown;
  const after = meaningOf(w);
  const strength = after?.strength ?? 0;
  w.known = strength >= g.knownThreshold - g.knownSlack;
  w.doubtUntil = s.tick + Math.max(1, Math.round(g.doubtSec * TICK_HZ));
  ev.push({ type: 'doubt', tick: s.tick, word: w.text, shown: shownOf(w), kind: m.kind, name: meaningName(m), known: w.known });
  return true;
}

/** Wipe a word from memory. A debugging tool for the player, not something the pet does. */
export function forgetWord(me: Critter, text: string): boolean {
  const i = me.lang.words.findIndex((w) => w.text === text);
  if (i < 0) return false;
  me.lang.words.splice(i, 1);
  me.lang.pending.texts = me.lang.pending.texts.filter((t) => t !== text);
  return true;
}

/** What the pet says back straight after hearing: "ball?" while unsure, "ball!" the moment it clicks. */
export function echoFor(heard: readonly HeardWord[]): string {
  const parts: string[] = [];
  for (const h of heard) {
    if (h.justLearned) parts.push(`${h.shown}!`);
    else if (!h.known) parts.push(`${h.shown}?`);
  }
  return parts.join(' ');
}
