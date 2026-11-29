// What happened, as a row of the page's log (SC): the parts of each line and not a sentence. A row is a little picture
// story: who did it, the action as an icon, the player's own word for it once the critter has one, and a picture of the
// thing (or the critter) it was done to. The sentence the game used to print is kept on the row as `english`, and the page
// shows it only while its Aa switch is on. Pure: nothing here touches the page, so every kind of event can be tested.

import { CLASSES, KIND_DEFS } from '../core/index.ts';
import type { ClassName, KindName, MeaningKind, SimEvent, VerbName } from '../core/index.ts';
import type { IconName } from './icons.ts';
import { classRef, critterRef, thingRef } from './picref.ts';
import type { PicRef } from './picref.ts';

export type Tone = 'you' | 'pet' | 'learned' | 'bad' | '';

export interface LogRow {
  /** Which kind of event made it (for tests and for the page to tell rows apart). */
  key: string;
  tone: Tone;
  /** The critter that did it, when two are alive and it was one of them (shown as its portrait). Null for you or the room. */
  actor: number | null;
  /** The critter the event says it happened to (alone too), or null: for the critter line to know whose moment it is. */
  who: number | null;
  /** Icons first: the action, or a mark such as a speech bubble. */
  icons: IconName[];
  /** A word of the player's own (or one it said): made up, never English. */
  word: string | null;
  /** A feeling or low state's label. Feelings keep their English labels everywhere. */
  feel: string | null;
  /** Pictures, in order: the thing (in the look it had) or the critter. */
  pics: PicRef[];
  /** The line as the game used to print it: only with Aa on. */
  english: string;
  /** A system notice (death, storage, a microphone that is blocked): words, always shown. */
  notice: string | null;
  /** It is worth the critter line's attention for a few seconds (a word learned, a cry, a fall, a death). */
  notable: boolean;
}

/** What the mapper needs to know about the room. The page fills it in; a test fills it with plain numbers. */
export interface LogCtx {
  /** More than one critter is alive. */
  two: boolean;
  selected: number;
  /** What the page calls critter `id`: its name, or "It", or "Critter 2". `ever` is for one that has just died. */
  nameOf: (id: number, ever?: boolean) => string;
  /** The look a kind of thing has right now ('lit', 'open', ''), for the picture. */
  thingLook: (kind: KindName) => string;
  /** The word critter `id` has learned for a kind of thing, or a verb, or null. */
  wordForThing: (id: number | undefined, kind: KindName) => string | null;
  wordForVerb: (id: number | undefined, verb: VerbName) => string | null;
  /** A critter's look signature, for its picture. */
  sigOf: (id: number) => string;
  /** The id of the critter that is not `id`, if there is one. */
  otherOf: (id: number) => number | null;
  /** How a learned meaning reads in English (describeMeaning). */
  meaning: (kind: MeaningKind, name: string, known: boolean) => string;
  /** One of its cry words has worn thin, for the first time. */
  cryWornNow: (e: { word: string; pull: number }) => boolean;
  /** Was a thing moved or toggled in the same batch (a let-go that you caused is not reported). */
  youActed: boolean;
  /** The doll's squeak was already reported in this batch. */
  squeaked: boolean;
  /** How warm a cauldron is, for the filled-soup line (the lowest the soup counts as tepid at). */
  tepidFrom: number;
}

const FEELING_WORDS: Record<string, string> = { hunger: 'hungry', tiredness: 'tired', boredom: 'bored', loneliness: 'lonely', distress: 'upset', pain: 'sore', fear: 'scared' };

export function feelingWord(drive: string): string {
  return FEELING_WORDS[drive] ?? drive;
}

function row(key: string, p: Partial<LogRow> & { english: string }): LogRow {
  return { key, tone: '', actor: null, who: null, icons: [], word: null, feel: null, pics: [], notice: null, notable: false, ...p };
}

/** Does the row's text show with Aa off? Only the made-up word, a feeling's label and a system notice. */
export function visibleText(r: LogRow, english: boolean): string {
  return [r.word, r.feel, r.notice, english ? r.english : null].filter(Boolean).join(' ');
}

const thingName = (kind: string): string =>
  kind === 'jack' ? 'jack-in-the-box' : kind === 'lamp' ? 'lava lamp' : kind === 'food' ? 'apple' : kind === 'soup' ? 'soup bowl' : kind === 'urn' ? 'water urn' : kind === 'breadbox' ? 'bread box' : kind;

/** A line about a critter starts with its name: "It ..." becomes "Mo ...", and "the other critter" the other's name. */
function about(ctx: LogCtx, who: number | undefined, text: string, ever = false): string {
  if (who === undefined) return text;
  const other = ctx.otherOf(who);
  let out = text.replace(/^It\b/, ctx.nameOf(who, ever));
  if (other !== null) out = out.replace(/the other critter/g, ctx.nameOf(other));
  return out;
}

/**
 * The row for one event, or null when the page says nothing about it. `batch` is every event of the same moment (a let-go that
 * came with your own move is not told twice).
 */
export function mapEvent(e: SimEvent, ctx: LogCtx): LogRow | null {
  const r = mapInner(e, ctx);
  if (r) r.who = typeof e.who === 'number' ? e.who : null;
  return r;
}

function mapInner(e: SimEvent, ctx: LogCtx): LogRow | null {
  const who = typeof e.who === 'number' ? e.who : undefined;
  const actor = ctx.two && who !== undefined ? who : null;
  const thing = (kind: KindName, look?: string): PicRef => thingRef(kind, look ?? ctx.thingLook(kind));
  const classPic = (cls: ClassName): PicRef | null => {
    if (cls === 'critter') {
      const other = who !== undefined ? ctx.otherOf(who) : null;
      return other !== null ? critterRef(other, ctx.sigOf(other)) : null;
    }
    const ref = classRef(cls);
    if (!ref || ref.type !== 'thing') return null;
    // (The kind's picture as it is now, when the class is the look it has now.)
    return KIND_DEFS[ref.kind].classFor(ctx.thingLook(ref.kind)) === cls ? thingRef(ref.kind, ctx.thingLook(ref.kind)) : ref;
  };

  switch (e.type) {
    case 'said': {
      const to = typeof e.to === 'number' ? e.to : undefined;
      const mine = who !== undefined ? ctx.nameOf(who) : 'It';
      const english =
        who !== undefined && to !== undefined
          ? `${mine} to ${ctx.nameOf(to)}: ${e.text}`
          : who !== undefined && (ctx.two || mine !== 'It')
            ? `${mine}: ${e.text}`
            : `It said: ${e.text}`;
      // (C3c: a word taught to the other: the speech mark and the learn mark, the word, the thing it names, then the other.)
      if (typeof e.taught === 'number' && to !== undefined) {
        const cls = CLASSES[e.taught] as ClassName;
        const p = classPic(cls);
        return row('taught', {
          tone: 'learned',
          actor,
          icons: ['say', 'learn'],
          word: e.text,
          pics: [...(p ? [p] : []), critterRef(to, ctx.sigOf(to))],
          english: who !== undefined ? `${mine} taught ${ctx.nameOf(to)} "${e.text}": the ${cls}.` : `It taught the other critter "${e.text}": the ${cls}.`,
          notable: true,
        });
      }
      return row('said', { tone: 'pet', actor, icons: ['say'], word: e.text, pics: to !== undefined ? [critterRef(to, ctx.sigOf(to))] : [], english, notable: true });
    }
    case 'yes': {
      // (C3c: the other followed a word it taught it. Close, a nuzzle with the heart, as a comfort is drawn; apart, the
      // learn mark alone. The word, the thing, then the other.)
      const cls = CLASSES[e.cls] as ClassName;
      const p = classPic(cls);
      return row('yes', {
        tone: 'learned',
        actor,
        icons: e.nuzzled ? ['push', 'heart'] : ['learn', 'heart'],
        word: e.word,
        pics: [...(p ? [p] : []), critterRef(e.to, ctx.sigOf(e.to))],
        english: about(ctx, who, e.nuzzled ? `It nuzzled the other critter: yes, "${e.word}" is the ${cls}.` : `It saw the other critter follow "${e.word}" (the ${cls}).`),
        notable: true,
      });
    }
    case 'followed': {
      const by = e.by;
      return row('followed', {
        tone: 'learned',
        actor,
        icons: [e.how === 'warn' ? 'leave' : 'come'],
        pics: [critterRef(by, ctx.sigOf(by))],
        english: about(ctx, who, e.how === 'warn' ? 'It did what the other critter said and left it alone.' : 'It came when the other critter called.'),
        notable: true,
      });
    }
    case 'arrived':
      return row('arrived', {
        tone: 'learned',
        icons: ['come'],
        pics: who !== undefined ? [critterRef(who, ctx.sigOf(who))] : [],
        english: 'A second critter has come into the room, a newborn. Tap it, say a name, then press Pat.',
        notable: true,
      });
    case 'learned': {
      const pics: PicRef[] = [];
      const icons: IconName[] = ['learn'];
      let feel: string | null = null;
      let english: string;
      if (e.kind === 'who') english = about(ctx, who, `It learned its name: "${e.shown}"`);
      else if (e.kind === 'noun' && e.name === 'critter') {
        const other = who !== undefined ? ctx.otherOf(who) : null;
        if (other !== null) pics.push(critterRef(other, ctx.sigOf(other)));
        english = about(ctx, who, `It learned "${e.shown}" is the other critter's name`);
      } else {
        english = about(ctx, who, `It learned "${e.shown}" = ${ctx.meaning(e.kind, e.name, true)}`);
        if (e.kind === 'noun') {
          const p = classPic(e.name as ClassName);
          if (p) pics.push(p);
        } else if (e.kind === 'verb') icons.push(e.name as VerbName);
        else if (e.kind === 'feel') feel = e.name;
        else if (e.kind === 'yelp') icons.push('cry');
      }
      return row('learned', { tone: 'learned', actor, icons, word: e.shown, feel, pics, english, notable: true });
    }
    case 'doubt': {
      const pics: PicRef[] = [];
      const icons: IconName[] = ['doubt'];
      if (e.kind === 'noun') {
        const p = classPic(e.name as ClassName);
        if (p) pics.push(p);
      } else if (e.kind === 'verb') icons.push(e.name as VerbName);
      return row('doubt', {
        tone: 'bad',
        actor,
        icons,
        word: e.shown,
        pics,
        english: about(ctx, who, e.known ? `It isn't so sure "${e.shown}" means ${ctx.meaning(e.kind, e.name, true)} now.` : `It no longer thinks "${e.shown}" means ${ctx.meaning(e.kind, e.name, true)}.`),
        notable: true,
      });
    }
    case 'tilt':
      return row('tilt', { tone: 'pet', actor, icons: ['doubt'], word: e.shown, english: about(ctx, who, `It tilted its head: it isn't sure what "${e.shown}" means.`), notable: true });
    case 'cryword':
      if (!ctx.cryWornNow(e)) return null;
      return row('cryword', { icons: ['cry'], word: e.shown, english: `"${e.shown}" means less to it now: back it up with ${e.kind === 'hurt' ? 'Scold' : 'Pat'} now and then.` });
    case 'yelped':
      // (With a word for the cry, the said line already says it.)
      if (e.word) return null;
      return row('yelped', { tone: e.kind === 'hurt' ? 'bad' : 'learned', actor, icons: ['cry'], english: about(ctx, who, e.kind === 'hurt' ? 'It yelped: that hurt.' : 'It squealed with delight.'), notable: true });
    case 'effect': {
      const p = classPic(e.target);
      // (C3b: a nuzzle that comforted the other, marked with the heart; food put down for it, the food and then the other.)
      if (e.helped === 'comfort') return row('comforted', { tone: 'learned', actor, icons: [e.verb, 'heart'], word: ctx.wordForVerb(who, e.verb), pics: p ? [p] : [], english: about(ctx, who, 'It nuzzled the other critter and comforted it.'), notable: true });
      if (e.helped === 'give' && e.kind) return row('gave', { tone: 'learned', actor, icons: [e.verb], word: ctx.wordForVerb(who, e.verb), pics: [thing(e.kind), ...(p ? [p] : [])], english: about(ctx, who, `It brought the other critter the ${thingName(e.kind)}.`), notable: true });
      return row('effect', { actor, icons: [e.verb], word: ctx.wordForVerb(who, e.verb), pics: p ? [p] : [], english: about(ctx, who, `It ${e.note}.`) });
    }
    case 'fed':
      // (C3b: it ate what the other brought it.)
      return row('fed', { tone: 'learned', actor, icons: ['eat', 'heart'], pics: [thing(e.kind), critterRef(e.by, ctx.sigOf(e.by))], english: about(ctx, who, `It ate the ${thingName(e.kind)} the other critter brought.`), notable: true });
    case 'health':
      if (e.ill) return null;
      return row('health', { tone: 'learned', actor, icons: ['heart'], english: about(ctx, who, 'It is well again.') });
    case 'low':
      return row('low', {
        tone: e.on ? 'bad' : 'learned',
        actor,
        icons: ['heart'],
        feel: e.on ? e.state : `✓ ${e.state}`,
        english: about(ctx, who, e.on ? `It has sunk into ${e.state}: it has been ${feelingWord(e.drive)} too long.` : `It is over its ${e.state}.`),
        notable: e.on,
      });
    case 'dying':
      return row('dying', { tone: 'bad', actor, icons: ['cry'], feel: feelingWord(e.drive), english: about(ctx, who, `It can't take much more: it is as ${feelingWord(e.drive)} as it can be.`), notable: true });
    case 'died':
      return row('died', {
        tone: 'bad',
        actor,
        icons: ['gone'],
        pics: who !== undefined ? [critterRef(who, ctx.sigOf(who))] : [],
        english: about(ctx, who, 'It has died.', true),
        notable: true,
      });
    case 'sob':
      return row('sob', { tone: 'pet', actor, icons: ['cry'], english: about(ctx, who, 'It sobbed.'), notable: true });
    case 'music':
      if (e.on) {
        return row('music', {
          tone: e.by === 'you' ? 'you' : 'learned',
          actor: e.by === 'you' ? null : actor,
          icons: [...(e.by === 'you' ? (['hand'] as IconName[]) : []), 'music'],
          pics: [thing('jambox', 'playing')],
          english: e.by === 'you' ? 'You pressed the jambox: music!' : about(ctx, who, 'It pressed the jambox: music!'),
        });
      }
      return row('music', {
        tone: e.by === 'you' ? 'you' : e.by === 'it' ? 'learned' : '',
        actor: e.by === 'it' ? actor : null,
        icons: [...(e.by === 'you' ? (['hand'] as IconName[]) : []), 'music', 'gone'],
        pics: [thing('jambox', 'off')],
        english: e.by === 'you' ? 'You turned the jambox off.' : e.by === 'it' ? about(ctx, who, 'It turned the jambox off.') : 'The music stopped.',
      });
    case 'moved':
      return row('moved', {
        tone: 'you',
        icons: ['hand', 'drop'],
        pics: [thing(e.kind)],
        english: e.on ? `You put the ${thingName(e.kind)} up on the platform.` : e.shelf ? `You put the ${thingName(e.kind)} on the ${e.shelf} shelf.` : e.wall ? `You put the ${thingName(e.kind)} in the ring on the wall.` : `You moved the ${thingName(e.kind)}.`,
      });
    case 'holding':
      // (Not when it is you who took it: the moved line says so.)
      // (C3b: nor food put down for the other critter: the gift's row says so.)
      if (e.held || ctx.youActed || e.given) return null;
      return row('holding', { actor, icons: ['drop'], word: ctx.wordForVerb(who, 'drop'), pics: [thing(e.kind)], english: about(ctx, who, `It let go of the ${e.kind === 'jack' ? 'jack-in-the-box' : e.kind}.`) });
    case 'toggled': {
      const pic = [thing(e.kind, e.state)];
      const base = { tone: 'you' as Tone, icons: ['hand'] as IconName[], pics: pic };
      if (e.kind === 'candle') return row('toggled', { ...base, english: e.state === 'lit' ? 'You lit the candle.' : 'You blew the candle out.' });
      if (e.kind === 'jack') return row('toggled', { ...base, english: 'You shut the jack-in-the-box.' });
      if (e.kind === 'soup') return row('toggled', { ...base, english: 'You filled the soup bowl.' });
      if (e.kind === 'urn') return row('toggled', { ...base, english: 'You filled the water urn.' });
      if (e.kind === 'torch') return row('toggled', { ...base, english: e.state === 'lit' ? 'You lit the torch.' : 'You put the torch out.' });
      // (When it switches the lamp itself, its own line says so.)
      if (e.kind === 'lamp' && e.by !== 'it') return row('toggled', { ...base, english: e.state === 'on' ? 'You switched the lava lamp on.' : 'You switched the lava lamp off.' });
      if (e.kind === 'icebox') return row('toggled', { ...base, english: e.state === 'on' ? 'You switched the ice box on: it cools what is in it.' : 'You switched the ice box off: it only keeps things now.' });
      if (e.kind === 'fan') return row('toggled', { ...base, english: e.state === 'on' ? 'You switched the fan bot on: it cools the air below it.' : e.state === 'flying' ? 'The fan bot is flying along the room.' : 'You switched the fan bot off.' });
      return null;
    }
    case 'handfed':
      return row('handfed', {
        tone: 'you',
        icons: ['hand', 'eat'],
        pics: [thing('food')],
        english: ctx.two ? `You held the food out and ${ctx.nameOf(who ?? ctx.selected)} took it from your hand.` : 'You held the food out and it took it from your hand.',
      });
    case 'fire':
      // (The lit torch lights the candle as it comes close, and keeps the cauldron lit while it stays.)
      if (e.kind === 'candle') return row('fire', { icons: ['arrow'], pics: [thing('torch', 'lit'), thing('candle', 'lit')], english: 'The torch lit the candle.' });
      if (e.kind === 'cauldron') {
        return row('fire', {
          icons: e.lit ? ['arrow'] : ['arrow', 'gone'],
          pics: e.lit ? [thing('torch', 'lit'), thing('cauldron', 'lit')] : [thing('cauldron', 'out')],
          english: e.lit ? 'The cauldron is lit: the torch is close.' : "The cauldron's fire went out: the lit torch is too far from it. The pot stays hot a while, then goes tepid.",
        });
      }
      return null;
    case 'filled':
      return row('filled', {
        icons: ['arrow'],
        pics: [thing('cauldron', e.hot ? 'lit' : 'out'), thing('soup', 'full')],
        english: e.hot ? 'The cauldron filled the soup bowl: hot soup.' : (e.temp ?? 0) >= ctx.tepidFrom ? 'The cauldron filled the soup bowl: tepid soup.' : 'The cauldron filled the soup bowl: cold soup (the pot is chilled).',
      });
    case 'grew': {
      const plant = (look: string): PicRef[] => [thing('plant', look)];
      if (e.stage === 'flower') return row('grew', { tone: 'learned', icons: ['learn'], pics: plant('flower'), english: 'The plant is in flower!', notable: false });
      if (e.stage === 'one fruit') return row('grew', { icons: ['arrow'], pics: plant('one fruit'), english: 'A fruit is growing on the plant.' });
      if (e.stage === 'two fruit') return row('grew', { icons: ['arrow'], pics: plant('two fruit'), english: 'A second fruit is growing on the plant.' });
      if (e.stage === 'spent') return row('grew', { icons: ['gone'], pics: plant('spent'), english: 'The flower is over: the plant will bud again.' });
      if (e.stage === 'one fruit left' || e.stage === 'sprout') return null;
      return row('grew', { icons: ['arrow'], pics: plant(e.stage), english: `The plant grew: it is ${e.stage === 'leafy' ? 'leafy' : `a ${e.stage}`} now.` });
    }
    case 'watered':
      return row('watered', {
        tone: e.by === 'you' ? 'you' : 'learned',
        actor: e.by === 'you' ? null : actor,
        icons: e.by === 'you' ? ['hand'] : [],
        pics: [thing('urn', 'full'), thing('plant')],
        english: e.by === 'you' ? 'You watered the plant.' : about(ctx, who, 'It watered the plant!'),
      });
    case 'glimmer':
      // Two things that go together: said once it was the critter's doing, or the plant under a window.
      if (e.pair === 'plant and window') return row('glimmer', { icons: ['learn'], pics: [thing('plant')], english: 'The plant glimmers under the window: it grows faster there.' });
      if (e.pair === 'doll and bed' && e.by === 'it') return row('glimmer', { tone: 'learned', actor, icons: ['learn'], pics: [thing('doll'), thing('bed')], english: about(ctx, who, 'It put the doll by the bed. They glimmer.') });
      if (e.pair === 'doll and bed') return row('glimmer', { icons: ['learn'], pics: [thing('doll'), thing('bed')], english: 'The doll and the bed glimmer: they go together.' });
      return null;
    case 'squeak':
      // (Every critter hears a squeak: once is enough in the log.)
      if (ctx.squeaked) return null;
      return row('squeak', {
        tone: e.by === 'you' ? 'you' : '',
        icons: e.by === 'you' ? ['hand', 'squeeze'] : ['sound'],
        pics: [thing('doll')],
        english: `${e.by === 'you' ? 'You squeezed the doll.' : 'The doll squeaked.'} ${e.fright >= 0.15 ? 'It jumped!' : e.fright >= 0.05 ? 'It flinched.' : 'It barely noticed.'}`,
      });
    case 'fell':
      return row('fell', { tone: 'bad', actor, icons: ['descend', 'cry'], english: about(ctx, who, `It fell off the ${e.from ?? 'platform'}!`), notable: true });
    case 'unseen': {
      // A tap on a thing it can't see from where it is. With two, only the selected one's says so.
      if (who !== undefined && who !== ctx.selected) return null;
      return row('unseen', { actor, icons: ['unseen'], pics: [thing(e.kind)], english: about(ctx, who, `It can't see the ${thingName(e.kind)} from here.`) });
    }
    case 'reward':
      if (e.source !== 'a pat') return null;
      return row('pat', { icons: ['pat'], pics: ctx.two && who !== undefined ? [critterRef(who, ctx.sigOf(who))] : [], english: ctx.two ? `You patted ${ctx.nameOf(who ?? ctx.selected)}.` : 'You patted it.' });
    case 'punishment':
      if (e.source !== 'a scolding') return null;
      return row('scold', { tone: 'bad', icons: ['scold'], pics: ctx.two && who !== undefined ? [critterRef(who, ctx.sigOf(who))] : [], english: ctx.two ? `You scolded ${ctx.nameOf(who ?? ctx.selected)}.` : 'You scolded it.' });
    case 'pressed':
      return row('pressed', {
        tone: e.by === 'you' ? 'you' : e.gave ? 'learned' : '',
        actor: e.by === 'you' ? null : actor,
        icons: e.by === 'you' ? ['hand', 'push'] : ['push'],
        pics: e.gave ? [thing('breadbox'), thing('bread')] : [thing('breadbox')],
        english:
          e.by === 'you'
            ? e.gave ? 'You pressed the bread box, and out came a loaf of bread.' : 'You pressed the bread box: clunk. A loaf is already out.'
            : e.gave ? 'It pressed the bread box, and out came a loaf of bread!' : 'It pressed the bread box: clunk, nothing came out.',
      });
    case 'urnFilled':
      return row('urnFilled', { icons: ['arrow'], pics: [thing('fountain'), thing('urn', 'full')], english: 'The fountain filled the water urn.' });
    case 'icebox':
      return row('icebox', {
        tone: 'you',
        icons: ['hand', e.put ? 'drop' : 'grab'],
        pics: [thing(e.kind), thing('icebox')],
        english: e.put ? `You put the ${thingName(e.kind)} in the ice box.` : `You took the ${thingName(e.kind)} out of the ice box.`,
      });
    case 'blownOut':
      return row('blownOut', { icons: ['hit', 'gone'], pics: [thing('fan', 'on'), thing(e.kind === 'torch' ? 'torch' : 'candle', 'out')], english: `The fan bot blew out the ${e.kind === 'torch' ? 'torch' : 'candle'}.` });
    // (GF: the Garden's can, gate and bowl are the Hearth's only, with no flat picture: the row is icons alone.)
    case 'poured': {
      const mine = e.by === 'you';
      const what = e.doused.length ? 'and put out a fire' : e.cooled.length ? 'over a critter: it cooled a little' : e.wet ? 'over the plants' : 'onto the ground: a puddle';
      return row('poured', { tone: mine ? 'you' : '', actor: mine ? null : ctx.two ? e.by as number : null, icons: mine ? ['hand', 'drop'] : ['drop'], english: `${mine ? 'You' : 'It'} poured the watering can ${what}.` });
    }
    case 'gate': {
      const mine = e.by === 'you';
      const said = e.state === 'open' ? 'opened' : e.state === 'shut' ? 'shut' : 'locked';
      return row('gate', { tone: mine ? 'you' : 'learned', actor: mine ? null : ctx.two ? e.by as number : null, icons: mine ? ['hand', 'push'] : ['push'], english: mine ? `You ${said} the garden gate.` : 'It pushed the garden gate open.', notable: !mine });
    }
    // (GF step B: the gong, the Hearth's only, with no flat picture: icons alone, the sound icon for its bong.)
    case 'rang': {
      const mine = e.by === 'you';
      return row('rang', { tone: mine ? 'you' : 'learned', actor: mine ? null : ctx.two ? (e.by as number) : null, icons: mine ? ['hand', 'sound'] : ['hit', 'sound'], english: mine ? 'You rang the gong: bong.' : 'It hit the gong: bong!', notable: !mine });
    }
    case 'gongMoved':
      return row('gongMoved', { tone: 'you', icons: ['hand', 'carry'], english: 'You moved the gong.' });
    case 'bowlMoved':
      return row('bowlMoved', { tone: 'you', icons: ['hand', 'carry'], english: 'You moved the fishbowl and its stump.' });
    case 'pulled':
      return row('pulled', { tone: 'you', icons: ['hand', 'grab'], pics: [thing(e.kind), thing('plant', 'leafy')], english: `You pulled ${e.kind === 'leaf' ? 'a leaf' : 'the flower'} off the plant.` });
    case 'tea':
      return row('tea', {
        tone: e.by === 'you' ? 'you' : 'learned',
        actor: e.by === 'you' ? null : actor,
        icons: e.by === 'you' ? ['hand', 'arrow'] : ['arrow'],
        pics: [thing(e.part, e.part === 'fruit' ? 'ripe' : ''), thing('urn', 'tea')],
        english: e.by === 'you' ? `You put the ${thingName(e.part)} in the hot water: tea.` : about(ctx, who, `It put the ${thingName(e.part)} in the hot water: tea!`),
        notable: e.by === 'it',
      });
    case 'stale':
      return row('stale', { icons: ['arrow'], pics: [thing('bread', 'stale')], english: 'The loaf has gone stale: sunken and cracked, with crumbs round it.' });
    case 'fruit':
      return row('fruit', {
        icons: e.what === 'gone' ? ['gone'] : ['arrow'],
        pics: [thing('plant', e.what === 'fell' ? 'one fruit' : 'spent')],
        english: e.what === 'fell' ? 'A ripe fruit fell from the plant.' : e.what === 'overripe' ? 'A fruit has gone overripe: wrinkled, with flies over it.' : 'The overripe fruit is gone.',
      });
    case 'sick':
      return row('sick', {
        tone: e.on ? 'bad' : '',
        actor,
        icons: ['heart'],
        feel: e.on ? 'fever' : '✓ fever',
        english: about(ctx, who, e.on ? 'It has a fever: it feels hot and achy. Rest, away from the fire, helps.' : 'Its fever is over.'),
        notable: e.on,
      });
    case 'selfcare':
      if (e.verb !== 'eat') return null;
      return row('selfcare', { tone: 'learned', actor, icons: ['eat'], word: ctx.wordForVerb(who, 'eat'), pics: classPic(e.target) ? [classPic(e.target)!] : [], english: about(ctx, who, 'It was hungry and fed itself, without being told.'), notable: true });
    case 'sleep': {
      if (e.asleep) return row('sleep', { tone: 'pet', actor, icons: ['sleep'], english: about(ctx, who, 'It fell asleep.'), notable: true });
      if (e.by === 'you') {
        return row('sleep', { tone: 'you', icons: ['hand', 'wake up'], pics: ctx.two && who !== undefined ? [critterRef(who, ctx.sigOf(who))] : [], english: ctx.two ? `You woke ${ctx.nameOf(who ?? ctx.selected)} up.` : 'You woke it up.', notable: true });
      }
      if (e.by === 'other') return row('sleep', { tone: 'bad', actor, icons: ['wake up'], pics: [], english: about(ctx, who, 'It was woken by the other critter.'), notable: true });
      return row('sleep', { actor, icons: ['wake up'], english: about(ctx, who, 'It woke up.'), notable: true });
    }
    default:
      return null;
  }
}

/** Lines the page itself makes (what you said, the microphone's notes, a crash): the same row shape. */
export function youSaid(text: string): LogRow {
  return row('you', { tone: 'you', icons: ['say'], word: text, english: `You: ${text}` });
}

export function micNote(wrote: string, said: string): LogRow {
  return row('mic', { icons: ['say'], word: said, english: `The mic wrote "${wrote}". Taken as "${said}".` });
}

/** A system notice as a row: words, always shown (a blocked microphone, a pet that could not be loaded). */
export function noticeRow(text: string, tone: Tone = 'bad'): LogRow {
  return row('notice', { tone, notice: text, english: text });
}

/** The pictures a row asks for, to make before it is drawn. */
export function rowPics(r: LogRow): PicRef[] {
  return r.pics;
}
