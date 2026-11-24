// The one next thing to try (SC): the hint, as the game's sentence (shown only with Aa on, or when it is a warning) and as a
// short row of icons and pictures (what shows otherwise). The sentences are as they were; the rows are new.

import type { ClassName, KindName, Thinking } from '../core/index.ts';
import type { IconName } from './icons.ts';
import { classRef, critterRef, thingRef } from './picref.ts';
import type { PicRef } from './picref.ts';

export const DOING: Record<string, string> = {
  wait: 'waiting',
  come: 'coming over',
  leave: 'walking away',
  push: 'pushing',
  hit: 'hitting',
  eat: 'eating',
  rest: 'resting',
  jump: 'jumping',
  look: 'having a look',
  grab: 'picking something up',
  carry: 'carrying something',
  drop: 'putting something down',
  sleep: 'going to sleep',
  'wake up': 'waking up',
  climb: 'climbing up',
  descend: 'climbing down',
  throw: 'throwing something',
};

/** The hint as plain text. Parts wrapped in *stars* are shown bold. */
export function hintFor(t: Thinking): string {
  const known = t.words.filter((w) => w.known);
  const nouns = known.filter((w) => w.meaning?.kind === 'noun');
  const verbs = known.filter((w) => w.meaning?.kind === 'verb');
  const name = known.find((w) => w.meaning?.kind === 'who');
  const wordFor = (kind: 'noun' | 'verb', what: string): string | null =>
    known.find((w) => w.meaning?.kind === kind && w.meaning.name === what)?.shown ?? null;
  const level = (drive: string): number => t.drives.find((d) => d.name === drive)?.level ?? 0;
  // Gone, or close to it: nothing else matters.
  if (t.dead) return `It has died: it was too ${t.dead.feeling} for too long. Press *Start a new pet* when you're ready.`;
  if (t.dying) {
    return `It is as ${t.dying.feeling} as it can be, and can't take much more (about ${Math.max(1, Math.ceil(t.dying.secondsLeft))} s while you watch). ${remedy(t, t.dying.drive, wordFor('verb', 'sleep'))}`;
  }
  if (t.guessing) {
    const feedTip = level('hunger') >= 0.6 && !wordFor('verb', 'eat') ? ' If you meant eating, *drag the food to it*.' : '';
    return `It's trying things to work out "${t.guessing}". *Press Pat the moment it does what you meant.* Scold means "no, not that".${feedTip}`;
  }
  if (t.unsureOf) {
    return `It's unsure about "${t.unsureOf}". *Press Pat* to say "yes, that". Or click the thing and say it once more.`;
  }
  // Asleep: a word or a pat stirs it, and it may get up. That is how "wake up" gets a meaning.
  if (t.asleepFor !== null) {
    const wake = wordFor('verb', 'wake up');
    const left = Math.max(1, Math.round(t.asleepFor));
    if (wake) return `It's asleep (it wakes by itself in about ${left} s). Say *${wake}* to wake it.`;
    return `It's asleep (it wakes by itself in about ${left} s). To teach *wake up*: say *wake up*. Talking stirs it; if it gets up, press *Pat*. If it sleeps on, say it again.`;
  }
  // Tapped: the next word is about the pet itself. Until it has a name, that is its name, whatever it feels.
  if (t.selected) {
    if (!name) return 'You tapped it: the next word is *its name*. Say the name, then press *Pat*.';
    return t.feeling
      ? `You tapped it, and it is feeling ${t.feeling.adjective}. Say a word for that, then press *Pat*.`
      : 'You tapped it: the next word is about the pet itself. Say it, then press *Pat*.';
  }
  const anyFeelingWord = known.some((w) => w.meaning?.kind === 'feel');
  // "Plainly" is the pet's own level for treating a word as being about the feeling. A tap means its name until it has one.
  const plainFeeling = name && t.feeling && t.feeling.plain && !t.feeling.wordKnown && !anyFeelingWord ? t.feeling : null;
  const teachFeeling = plainFeeling
    ? `*tap the pet*, say *${plainFeeling.adjective}*, then press *Pat*`
    : '';
  // A need comes before the next lesson.
  // An ill pet only mends once its needs are well down, so the hints start sooner for it.
  if (level('hunger') >= (t.ill ? 0.5 : 0.6) && !(t.doing === 'eat' && t.lookingAt === 'food')) {
    const eat = wordFor('verb', 'eat');
    const food = wordFor('noun', 'food');
    const state = t.lows.some((l) => l.drive === 'hunger') ? "It's in a stupor because it has gone hungry too long." : "It's hungry. It will bite things to find out what is food.";
    if (eat && food) {
      const more = plainFeeling?.drive === 'hunger' ? ` Or teach it to say so: ${teachFeeling}.` : '';
      return `${state} Tell it: *${eat} ${food}*.${more}`;
    }
    if (eat) return `${state} Tell it: *${eat}*. Or *drag the food to it*.`;
    return `${state} *Drag the food to it* and it will eat from your hand. While it chews, say *eat* and press *Pat*.`;
  }
  if (level('tiredness') >= (t.ill ? 0.5 : 0.75) && !(t.doing === 'rest' || t.doing === 'sleep')) {
    const sleep = wordFor('verb', 'sleep') ?? wordFor('verb', 'rest');
    const bed = wordFor('noun', 'bed');
    // (Rob, 11/20: by itself it only goes to sleep somewhere dark and quiet. Say what is keeping it off the bed.)
    if (t.bedKeptAwakeBy) {
      const [reason, fix] = keptAwake(t.bedKeptAwakeBy);
      const tell = sleep ? `tell it *${sleep}${bed ? ` ${bed}` : ''}*` : 'teach it a word for sleeping';
      return `It's worn out, and it won't go to sleep on the bed by itself while ${reason}. ${capFirst(fix ? `${fix}, or ${tell}` : tell)}.`;
    }
    if (sleep) {
      const more = plainFeeling?.drive === 'tiredness' ? ` Or teach it to say so: ${teachFeeling}.` : '';
      return `It's worn out. Tell it: *${sleep}${bed ? ` ${bed}` : ''}*.${more}`;
    }
    return "It's worn out. Teach it a word for sleeping: say *sleep* with nothing clicked, and *pat it the moment it curls up to sleep*.";
  }
  // In a low state (other than from hunger or tiredness, which have their own hints above): what helps.
  const low = t.lows.find((l) => l.drive !== 'hunger' && l.drive !== 'tiredness' && level(l.drive) > 0.6);
  if (low) return `It's in ${low.state}: it has been ${low.feeling} too long. ${remedy(t, low.drive, wordFor('verb', 'sleep'))}`;
  // It just cried out and has no word for that cry: a word said now, and a pat, becomes its word for it.
  if (t.yelp && !t.yelp.wordKnown && t.yelp.recent && known.length > 0 && !t.ill) {
    const hurt = t.yelp.name === 'hurt';
    // (Pass 15: no pat needed. Said straight after the cry a few times, the word becomes its word for it, and then saying
    // it works a little like the button. A word it doesn't know yet, since one it uses has to lose its meaning first.)
    return `It just ${hurt ? 'yelped' : 'squealed'}. *Say a word it doesn't know right now* (like *${hurt ? 'no' : 'good'}*). Do it each time it ${hurt ? 'yelps' : 'squeals'}: after about three, saying it works a little like *${hurt ? 'Scold' : 'Pat'}*.`;
  }
  if (level('loneliness') >= 0.6 && name && !t.ill && t.lookingAt !== 'hand') {
    return `It's lonely. Hold your pointer over the room (on a phone, touch the floor) and say *${name.shown}*: it comes to your hand. A pat helps too.`;
  }
  if (t.ill) {
    const names = [...new Set(t.lows.map((l) => l.state))].join(' and ');
    return `It's still in ${names}, but it has what it needs now. Give it a little while (soup helps it get over it faster).`;
  }
  if (known.length === 0) {
    return 'It knows no words yet. Give it a name: *tap the pet*, say a name (type it and press Enter, or use the mic), then press *Pat*.';
  }
  if (!name) {
    return 'Give it a name: *tap the pet*, say the name, then press *Pat*.';
  }
  if (nouns.length === 0) {
    return `It knows its name, "${name.shown}". Now a thing: *click the ball*, say *ball*, then press *Pat*.`;
  }
  if (verbs.length === 0) {
    return `It knows "${known[0].shown}". Now an action: *don't click anything*, just say a word like *push* or *sleep*. It will start trying things (right now it is ${DOING[t.doing] ?? t.doing}). *Pat it the moment it does what you meant.*`;
  }
  if (plainFeeling) {
    return `It's feeling ${plainFeeling.adjective}. To teach it a word for that: ${teachFeeling}.`;
  }
  if (nouns.length > 0) {
    return `Try *${name.shown} ${verbs[0].shown} ${nouns[0].shown}*. Two words can be one: try teaching *lie down* or *wake up*. Scold it when it does something you don't want.`;
  }
  return 'Click a thing and say its name. Say a word with no click to teach an action, then pat when it gets it right.';
}

/** What helps each feeling, for the hints. */
const REMEDY: Record<string, string> = {
  hunger: '*Drag the apple to it*, or give it soup.',
  tiredness: 'Let it sleep: the bed is best. A *Pat* helps a little.',
  boredom: 'Give it something to do: the ball, *switch the lava lamp on*, or *press the jambox*.',
  loneliness: '*Pat it*, hold your pointer by it, or *squeeze the doll*.',
  distress: 'Soup calms it, and so do a squeak of the doll, the trampoline and music.',
  pain: 'Tea is the best thing for it (put a leaf, fruit or flower in hot water). Hot soup helps, and resting on the bed, slowly.',
  fear: '*Pat it*, or hold your pointer by it. Cuddling the doll, sleep and soup help too.',
};

/**
 * What to do about a feeling. For tiredness, when something keeps it from going to sleep on the bed by itself (Rob,
 * 11/20: it only sleeps by itself somewhere dark and quiet), name it and say how to fix it.
 */
function remedy(t: Thinking, drive: string, sleepWord: string | null): string {
  if (drive !== 'tiredness' || !t.bedKeptAwakeBy) return REMEDY[drive] ?? '';
  const [reason, fix] = keptAwake(t.bedKeptAwakeBy);
  const tell = sleepWord ? `say *${sleepWord}*` : 'teach it a word for sleep';
  return `It won't go to sleep on the bed by itself while ${reason}: ${fix ? `${fix}, or ${tell}` : tell}. By itself it only sleeps somewhere dark and quiet.`;
}

/**
 * What keeps it from going to sleep on the bed by itself, in words, and what the player can do about it. (A thing's
 * light or sound does it, from its `senses`: a new thing that gives off either gets the plain words below until it has
 * its own here.)
 */
const KEPT_AWAKE_BY: Partial<Record<NonNullable<Thinking['bedKeptAwakeBy']>, [string, string | null]>> = {
  lamp: ["the lava lamp's light is on the bed", '*switch the lava lamp off*'],
  candle: ["the candle's light reaches the bed", '*blow the candle out*'],
  jambox: ['the music is playing near the bed', '*turn the jambox off*'],
  window: ['the bed is by a window', null],
};
const keptAwake = (by: NonNullable<Thinking['bedKeptAwakeBy']>): [string, string | null] =>
  KEPT_AWAKE_BY[by] ?? [`the ${by} is too near the bed`, `*move the ${by} away*`];

/** "*switch it off*" → "*Switch it off*". */
const capFirst = (text: string): string => text.replace(/^(\*?)(.)/, (_, star: string, c: string) => star + c.toUpperCase());

// --- The hint as icons and pictures (SC) -------------------------------------------------------

/**
 * One step of a hint: an icon, a picture, a word of the player's own, a feeling's label (feelings keep their English), or a
 * button: `say` says the words, `press` is Pat or Scold (Rob, 11/23: words below the box looked like buttons and weren't).
 */
export type HintItem = { icon: IconName } | { pic: PicRef } | { word: string } | { label: string } | { say: string } | { press: 'pat' | 'scold' };

export interface Hint {
  /** The steps, in order: critter, speech, Pat. */
  seq: HintItem[];
  /** The sentence, with *stars* for bold. */
  text: string;
  /** A warning, a death: the sentence shows whatever the Aa switch says. */
  always: boolean;
}

/** What the hint needs to know that Thinking does not say: which critter, and the other one. */
export interface HintCtx {
  me: number;
  sig: string;
}

const ico = (icon: IconName): HintItem => ({ icon });
const pic = (kind: KindName, look = ''): HintItem => ({ pic: thingRef(kind, look) });
const ARROW = ico('arrow');
/** Pat, as a button: pressing it is the step. */
const PAT: HintItem = { press: 'pat' };

/** What helps each feeling, as pictures. */
const REMEDY_SEQ: Record<string, HintItem[]> = {
  hunger: [pic('food'), ARROW, ico('eat')],
  tiredness: [pic('bed'), ARROW, ico('sleep')],
  boredom: [pic('ball'), pic('lamp', 'on'), pic('jambox', 'playing')],
  loneliness: [ico('pat'), ico('hand'), pic('doll')],
  distress: [pic('soup', 'full'), pic('doll'), pic('trampoline'), pic('jambox', 'playing')],
  pain: [pic('urn', 'tea'), pic('soup', 'full'), pic('bed')],
  fear: [ico('pat'), ico('hand'), pic('doll'), pic('soup', 'full')],
};

/** The hint: the game's sentence, and the same as a row of icons and pictures. */
export function hint(t: Thinking, c: HintCtx): Hint {
  const text = hintFor(t);
  const mk = (seq: HintItem[], always = false): Hint => ({ seq, text, always });
  const me: HintItem = { pic: critterRef(c.me, c.sig) };
  const known = t.words.filter((w) => w.known);
  const nouns = known.filter((w) => w.meaning?.kind === 'noun');
  const verbs = known.filter((w) => w.meaning?.kind === 'verb');
  const name = known.find((w) => w.meaning?.kind === 'who');
  const wordFor = (kind: 'noun' | 'verb', what: string): string | null => known.find((w) => w.meaning?.kind === kind && w.meaning.name === what)?.shown ?? null;
  const level = (drive: string): number => t.drives.find((d) => d.name === drive)?.level ?? 0;
  if (t.dead) return mk([ico('gone')], true);
  // (What helps, as pictures, and how long: the sentence names things, so it waits for Aa. The life bar says the seconds too.)
  if (t.dying) {
    const left = `${Math.max(1, Math.ceil(t.dying.secondsLeft))} s`;
    return mk([{ label: t.dying.feeling }, ico('clock'), { label: left }, ARROW, ...(REMEDY_SEQ[t.dying.drive] ?? [ico('pat')])]);
  }
  if (t.guessing) {
    const feed = level('hunger') >= 0.6 && !wordFor('verb', 'eat');
    return mk([me, { word: `${t.guessing} ?` }, ARROW, PAT, ...(feed ? [pic('food'), ARROW, me] : [])]);
  }
  if (t.unsureOf) return mk([me, { word: `${t.unsureOf} ?` }, ARROW, PAT]);
  if (t.asleepFor !== null) {
    const wake = wordFor('verb', 'wake up');
    return mk(wake ? [ico('sleep'), { say: wake }, ARROW, ico('wake up')] : [ico('sleep'), ico('say'), ARROW, PAT]);
  }
  if (t.selected) {
    const feel = name && t.feeling ? t.feeling.adjective : null;
    return mk([me, ARROW, ...(feel ? [{ label: feel }] : []), ico('say'), ARROW, PAT]);
  }
  const anyFeelingWord = known.some((w) => w.meaning?.kind === 'feel');
  const plainFeeling = name && t.feeling && t.feeling.plain && !t.feeling.wordKnown && !anyFeelingWord ? t.feeling : null;
  if (level('hunger') >= (t.ill ? 0.5 : 0.6) && !(t.doing === 'eat' && t.lookingAt === 'food')) {
    const eat = wordFor('verb', 'eat');
    const food = wordFor('noun', 'food');
    if (eat && food) return mk([{ say: `${eat} ${food}` }]);
    if (eat) return mk([{ say: eat }, pic('food'), ARROW, me]);
    return mk([pic('food'), ARROW, me]);
  }
  if (level('tiredness') >= (t.ill ? 0.5 : 0.75) && !(t.doing === 'rest' || t.doing === 'sleep')) {
    const sleep = wordFor('verb', 'sleep') ?? wordFor('verb', 'rest');
    if (t.bedKeptAwakeBy && t.bedKeptAwakeBy !== 'window') return mk([pic(t.bedKeptAwakeBy), ico('gone'), ...(sleep ? [{ say: sleep }, pic('bed')] : [])]);
    if (t.bedKeptAwakeBy) return mk([pic('bed'), ico('look')]);
    return mk(sleep ? [{ say: sleep }, pic('bed')] : [ico('sleep'), ico('say'), ARROW, PAT]);
  }
  const low = t.lows.find((l) => l.drive !== 'hunger' && l.drive !== 'tiredness' && level(l.drive) > 0.6);
  if (low) return mk([{ label: low.state }, ARROW, ...(REMEDY_SEQ[low.drive] ?? [ico('pat')])]);
  if (t.yelp && !t.yelp.wordKnown && t.yelp.recent && known.length > 0 && !t.ill) return mk([ico('cry'), ARROW, ico('say'), ARROW, ico(t.yelp.name === 'hurt' ? 'scold' : 'pat')]);
  if (level('loneliness') >= 0.6 && name && !t.ill && t.lookingAt !== 'hand') return mk([ico('hand'), { say: name.shown }]);
  if (t.ill) return mk([ico('heart'), ico('clock')]);
  if (known.length === 0 || !name) return mk([me, ARROW, ico('say'), ARROW, PAT]);
  if (nouns.length === 0) return mk([pic('ball'), ARROW, ico('say'), ARROW, PAT]);
  if (verbs.length === 0) return mk([ico('say'), ARROW, PAT]);
  if (plainFeeling) return mk([me, ARROW, { label: plainFeeling.adjective }, ARROW, ico('say'), ARROW, PAT]);
  // (It knows a name, a thing and an action and wants nothing: the row goes away. Aa still has its sentence.)
  return mk([]);
}

/** A tap on the empty soup bowl or urn: bring it to what refills it, as picture, arrow, picture. */
export function refillHint(kind: 'soup' | 'urn'): Hint {
  return {
    seq: kind === 'soup' ? [pic('soup', 'empty'), ARROW, pic('cauldron', 'lit')] : [pic('urn', 'empty'), ARROW, pic('fountain')],
    text: kind === 'soup' ? 'Empty: hold it over the cauldron for 2 seconds, or drag it right next to it, and it refills.' : 'Empty: hold it over the fountain for 2 seconds, or drag it next to it, to refill it.',
    always: false,
  };
}

/** A tap on a thing it can't see: a crossed eye and the picture of it. */
export function unseenHint(kind: KindName, look = ''): Hint {
  return { seq: [ico('unseen'), pic(kind, look)], text: "It can't see that from here. Tap something nearer, or drag it closer. (Its button still works.)", always: false };
}

/** The classes a hint may point at, for the page's own use. */
export function classHintPic(cls: ClassName): PicRef | null {
  return classRef(cls);
}
