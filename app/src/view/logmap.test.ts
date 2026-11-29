// SC: the log as picture rows. With Aa off, no thing and no action is named in English on any row, for every kind of event.

import { describe, expect, it } from 'vitest';
import { CLASSES, KINDS, VERBS } from '../core/index.ts';
import type { SimEvent } from '../core/index.ts';
import { KIND_NAMES } from '../core/kindnames.ts';
import { describeMeaning } from './meaning.ts';
import { feelingWord, mapEvent, micNote, noticeRow, visibleText, youSaid } from './logmap.ts';
import type { LogCtx } from './logmap.ts';

const ctx = (over: Partial<LogCtx> = {}): LogCtx => ({
  two: true,
  selected: 0,
  nameOf: (id) => (id === 0 ? 'Critter 1' : 'Critter 2'),
  thingLook: () => '',
  wordForThing: () => 'boba',
  wordForVerb: () => 'dapa',
  sigOf: (id) => `${id}.x`,
  otherOf: (id) => (id === 0 ? 1 : 0),
  meaning: describeMeaning,
  cryWornNow: () => true,
  youActed: false,
  squeaked: false,
  tepidFrom: 0.33,
  ...over,
});

const T = 100;
/** One event of every kind the game makes (the type makes sure none is left out). */
const SAMPLES: Record<SimEvent['type'], SimEvent[]> = {
  pulled: [{ type: 'pulled', tick: T, kind: 'leaf' }, { type: 'pulled', tick: T, kind: 'flower' }],
  tea: [{ type: 'tea', tick: T, by: 'you', part: 'leaf' }, { type: 'tea', tick: T, by: 'it', part: 'fruit', who: 0 }],
  stale: [{ type: 'stale', tick: T }],
  heard: [{ type: 'heard', tick: T, words: [] }],
  learned: [
    { type: 'learned', tick: T, word: 'boba', shown: 'boba', kind: 'noun', name: 'ball', who: 0 },
    { type: 'learned', tick: T, word: 'dapa', shown: 'dapa', kind: 'verb', name: 'push', who: 0 },
    { type: 'learned', tick: T, word: 'mo', shown: 'Mo', kind: 'who', name: 'itself', who: 0 },
    { type: 'learned', tick: T, word: 'nin', shown: 'nin', kind: 'feel', name: 'hungry', who: 0 },
    { type: 'learned', tick: T, word: 'yey', shown: 'yey', kind: 'yelp', name: 'hurt', who: 0 },
    { type: 'learned', tick: T, word: 'tok', shown: 'tok', kind: 'noun', name: 'critter', who: 0 },
    { type: 'learned', tick: T, word: 'zim', shown: 'zim', kind: 'trait', name: 'hot', who: 0 },
  ],
  said: [{ type: 'said', tick: T, text: 'boba', who: 0 }, { type: 'said', tick: T, text: 'mimi', to: 1, who: 0 }, { type: 'said', tick: T, text: 'boba', to: 1, taught: CLASSES.indexOf('ball'), who: 0 }],
  // (C3c: the teacher's "yes", close and apart.)
  yes: [
    { type: 'yes', tick: T, to: 1, word: 'boba', cls: CLASSES.indexOf('ball'), nuzzled: true, who: 0 },
    { type: 'yes', tick: T, to: 1, word: 'boba', cls: CLASSES.indexOf('ball'), nuzzled: false, who: 0 },
  ],
  followed: [{ type: 'followed', tick: T, by: 1, how: 'warn', who: 0 }, { type: 'followed', tick: T, by: 1, how: 'call', who: 0 }],
  // (C3b.)
  fed: [{ type: 'fed', tick: T, by: 1, kind: 'bread', who: 0 }],
  yelped: [{ type: 'yelped', tick: T, kind: 'hurt', word: null, who: 0 }, { type: 'yelped', tick: T, kind: 'delighted', word: null, who: 0 }],
  decided: [{ type: 'decided', tick: T, verb: 'eat', target: 'food' }],
  effect: [
    ...VERBS.map((verb) => ({ type: 'effect', tick: T, verb, target: 'lit candle', note: `${verb}s the lit candle`, who: 0 }) as SimEvent),
    // (C3b: a comfort and a gift.)
    { type: 'effect', tick: T, verb: 'push', target: 'critter', note: 'nuzzled the other critter', helped: 'comfort', who: 0 },
    { type: 'effect', tick: T, verb: 'drop', target: 'critter', note: 'brought the other critter food', helped: 'give', kind: 'bread', who: 0 },
  ],
  health: [{ type: 'health', tick: T, ill: false, who: 0 }],
  low: [{ type: 'low', tick: T, drive: 'hunger', state: 'stupor', on: true, who: 0 }, { type: 'low', tick: T, drive: 'hunger', state: 'stupor', on: false, who: 0 }],
  dying: [{ type: 'dying', tick: T, drive: 'hunger', who: 0 }],
  died: [{ type: 'died', tick: T, drive: 'hunger', who: 0 }],
  sob: [{ type: 'sob', tick: T, who: 0 }],
  thrown: [{ type: 'thrown', tick: T, kind: 'ball' }],
  music: [
    { type: 'music', tick: T, on: true, by: 'you' },
    { type: 'music', tick: T, on: true, by: 'it', who: 0 },
    { type: 'music', tick: T, on: false, by: 'you' },
    { type: 'music', tick: T, on: false, by: 'it', who: 0 },
    { type: 'music', tick: T, on: false, by: 'itself' },
  ],
  moved: [
    { type: 'moved', tick: T, kind: 'ball', x: 3, on: true },
    { type: 'moved', tick: T, kind: 'ball', x: 3, on: false, shelf: 'high' },
    { type: 'moved', tick: T, kind: 'torch', x: 3, on: false, wall: true },
    { type: 'moved', tick: T, kind: 'jack', x: 3, on: false },
  ],
  pieceMoved: [{ type: 'pieceMoved', tick: T, piece: 'ladder', x: 4 }],
  // (GF.)
  poured: [
    { type: 'poured', tick: T, x: 3, z: 4, by: 'you', wet: true, cooled: [], doused: [], puddle: false },
    { type: 'poured', tick: T, x: 3, z: 4, by: 'you', wet: false, cooled: [0], doused: [], puddle: false },
    { type: 'poured', tick: T, x: 3, z: 4, by: 'you', wet: false, cooled: [], doused: [7], puddle: false },
    { type: 'poured', tick: T, x: 3, z: 4, by: 1, wet: false, cooled: [], doused: [], puddle: true },
  ],
  gate: [
    { type: 'gate', tick: T, state: 'open', by: 'you' },
    { type: 'gate', tick: T, state: 'shut', by: 'you' },
    { type: 'gate', tick: T, state: 'locked', by: 'you' },
    { type: 'gate', tick: T, state: 'open', by: 1 },
  ],
  bowlMoved: [{ type: 'bowlMoved', tick: T, x: 40, z: 200 }],
  // (GF step B.)
  rang: [{ type: 'rang', tick: T, id: 9, by: 'you' }, { type: 'rang', tick: T, id: 9, by: 1, who: 1 }],
  gongMoved: [{ type: 'gongMoved', tick: T, id: 9, x: 200, z: 130 }],
  unseen: [{ type: 'unseen', tick: T, kind: 'lamp', who: 0 }],
  grew: ['sprout', 'seedling', 'leafy', 'bud', 'flower', 'one fruit', 'two fruit', 'one fruit left', 'spent'].map((stage) => ({ type: 'grew', tick: T, stage }) as SimEvent),
  watered: [{ type: 'watered', tick: T, by: 'you' }, { type: 'watered', tick: T, by: 'it', who: 0 }],
  glimmer: [
    { type: 'glimmer', tick: T, pair: 'plant and window', by: 'you', paid: 0 },
    { type: 'glimmer', tick: T, pair: 'doll and bed', by: 'it', paid: 0.1, who: 0 },
    { type: 'glimmer', tick: T, pair: 'doll and bed', by: 'you', paid: 0 },
  ],
  disappointed: [{ type: 'disappointed', tick: T, verb: 'eat', target: 'food', expected: 0.3, dip: 0.1 }],
  doubt: [
    { type: 'doubt', tick: T, word: 'boba', shown: 'boba', kind: 'noun', name: 'ball', known: true, who: 0 },
    { type: 'doubt', tick: T, word: 'dapa', shown: 'dapa', kind: 'verb', name: 'push', known: false, who: 0 },
  ],
  tilt: [{ type: 'tilt', tick: T, word: 'boba', shown: 'boba', who: 0 }],
  cryword: [{ type: 'cryword', tick: T, word: 'no', shown: 'no', kind: 'hurt', pull: 0.4, answered: false }],
  holding: [{ type: 'holding', tick: T, kind: 'jack', held: false, who: 0 }],
  toggled: [
    { type: 'toggled', tick: T, kind: 'candle', state: 'lit' },
    { type: 'toggled', tick: T, kind: 'candle', state: 'out' },
    { type: 'toggled', tick: T, kind: 'jack', state: 'shut' },
    { type: 'toggled', tick: T, kind: 'soup', state: 'full' },
    { type: 'toggled', tick: T, kind: 'urn', state: 'full' },
    { type: 'toggled', tick: T, kind: 'torch', state: 'lit' },
    { type: 'toggled', tick: T, kind: 'lamp', state: 'on' },
    { type: 'toggled', tick: T, kind: 'icebox', state: 'on' },
    { type: 'toggled', tick: T, kind: 'fan', state: 'flying' },
  ],
  handfed: [{ type: 'handfed', tick: T, who: 0 }],
  squeak: [{ type: 'squeak', tick: T, by: 'you', fright: 0.2 }, { type: 'squeak', tick: T, by: 'it', fright: 0.01 }],
  arrived: [{ type: 'arrived', tick: T, who: 1 }],
  fell: [{ type: 'fell', tick: T, from: 'ladder', who: 0 }, { type: 'fell', tick: T, who: 0 }],
  fire: [{ type: 'fire', tick: T, kind: 'candle', lit: true }, { type: 'fire', tick: T, kind: 'cauldron', lit: true }, { type: 'fire', tick: T, kind: 'cauldron', lit: false }],
  filled: [{ type: 'filled', tick: T, kind: 'soup', hot: true }, { type: 'filled', tick: T, kind: 'soup', hot: false, temp: 0.5 }, { type: 'filled', tick: T, kind: 'soup', hot: false, temp: 0 }],
  climbed: [{ type: 'climbed', tick: T, up: true }],
  sleep: [
    { type: 'sleep', tick: T, asleep: true, by: 'itself', who: 0 },
    { type: 'sleep', tick: T, asleep: false, by: 'you', who: 0 },
    { type: 'sleep', tick: T, asleep: false, by: 'other', who: 0 },
    { type: 'sleep', tick: T, asleep: false, by: 'itself', who: 0 },
  ],
  selfcare: [{ type: 'selfcare', tick: T, verb: 'eat', target: 'food', who: 0 }],
  reward: [{ type: 'reward', tick: T, amount: 0.2, source: 'a pat', who: 0 }],
  punishment: [{ type: 'punishment', tick: T, amount: 0.2, source: 'a scolding', who: 0 }],
  pressed: [
    { type: 'pressed', tick: T, by: 'you', gave: true },
    { type: 'pressed', tick: T, by: 'you', gave: false },
    { type: 'pressed', tick: T, by: 'it', gave: true, who: 0 },
    { type: 'pressed', tick: T, by: 'it', gave: false, who: 0 },
  ],
  urnFilled: [{ type: 'urnFilled', tick: T }],
  icebox: [{ type: 'icebox', tick: T, kind: 'ball', put: true }, { type: 'icebox', tick: T, kind: 'ball', put: false }],
  blownOut: [{ type: 'blownOut', tick: T, kind: 'torch' }, { type: 'blownOut', tick: T, kind: 'candle' }],
  fruit: [{ type: 'fruit', tick: T, what: 'fell' }, { type: 'fruit', tick: T, what: 'overripe' }, { type: 'fruit', tick: T, what: 'gone' }],
  sick: [{ type: 'sick', tick: T, sickness: 'fever', on: true, who: 0 }, { type: 'sick', tick: T, sickness: 'fever', on: false, who: 0 }],
};

/** Every English name for a thing or an action the page used to print. */
const NAMES = [
  ...VERBS,
  ...KINDS.map((k) => KIND_NAMES[k]),
  ...CLASSES,
  'apple', 'loaf', 'bowl', 'lava', 'jack-in-the-box', 'ice box', 'bread box', 'water urn', 'cauldron', 'fountain', 'fan bot', 'platform', 'shelf', 'ladder', 'plant', 'doll', 'torch', 'candle',
  'It ', 'It.', 'You ', 'the other critter',
]
  .map((n) => n.toLowerCase())
  // ("critter" and "hand" are what the page itself is about; a row never names them in English with Aa off either.)
  .filter((n) => n.length > 1);

describe('SC: log rows', () => {
  for (const [type, events] of Object.entries(SAMPLES)) {
    it(`${type}: with Aa off no thing or action is named in English`, () => {
      for (const e of events) {
        const r = mapEvent(e, ctx());
        if (!r) continue;
        const text = ` ${visibleText(r, false).toLowerCase()} `;
        for (const name of NAMES) expect(text, `${type} shows "${name}": ${text}`).not.toContain(` ${name.trim()} `);
        // The English is still there for Aa.
        expect(r.english.length).toBeGreaterThan(0);
      }
    });
  }

  it('says something for every kind of event the game makes, except the ones it always passed over', () => {
    const silent = new Set(['heard', 'decided', 'thrown', 'pieceMoved', 'disappointed', 'climbed']);
    for (const [type, events] of Object.entries(SAMPLES)) {
      const rows = events.map((e) => mapEvent(e, ctx()));
      if (silent.has(type)) expect(rows.every((r) => r === null), type).toBe(true);
      else expect(rows.some((r) => r !== null), type).toBe(true);
    }
  });

  it('keeps today\'s sentences for Aa, with the critter\'s name in them', () => {
    const r = mapEvent({ type: 'fell', tick: T, from: 'ladder', who: 1 }, ctx())!;
    expect(r.english).toBe('Critter 2 fell off the ladder!');
    expect(visibleText(r, true)).toContain('Critter 2 fell off the ladder!');
    expect(mapEvent({ type: 'reward', tick: T, amount: 0.2, source: 'a pat', who: 0 }, ctx({ two: false }))!.english).toBe('You patted it.');
  });

  it('puts a word of the player\'s, an action icon and a picture on a row', () => {
    const r = mapEvent({ type: 'effect', tick: T, verb: 'push', target: 'ball', note: 'pushed the ball', who: 0 }, ctx())!;
    expect(r.icons).toEqual(['push']);
    expect(r.word).toBe('dapa');
    expect(r.pics).toEqual([{ type: 'thing', kind: 'ball', look: '' }]);
    expect(r.actor).toBe(0);
    // Alone, the actor is not shown.
    expect(mapEvent({ type: 'effect', tick: T, verb: 'push', target: 'ball', note: 'pushed the ball', who: 0 }, ctx({ two: false }))!.actor).toBeNull();
  });

  it('shows a picture of the thing in the look it had', () => {
    const r = mapEvent({ type: 'toggled', tick: T, kind: 'candle', state: 'lit' }, ctx())!;
    expect(r.pics).toEqual([{ type: 'thing', kind: 'candle', look: 'lit' }]);
  });

  it('marks the moments worth the critter line', () => {
    const notable = ['learned', 'yelped', 'fell', 'died', 'sleep', 'doubt', 'tilt', 'low', 'dying', 'sob', 'said', 'selfcare', 'arrived'];
    for (const type of notable) {
      const rows = SAMPLES[type as SimEvent['type']].map((e) => mapEvent(e, ctx())).filter(Boolean);
      expect(rows.some((r) => r!.notable), type).toBe(true);
    }
    expect(mapEvent({ type: 'reward', tick: T, amount: 0.2, source: 'a pat', who: 0 }, ctx())!.notable).toBe(false);
  });

  it('feelings keep their English labels, and notices are words', () => {
    expect(feelingWord('hunger')).toBe('hungry');
    const low = mapEvent({ type: 'low', tick: T, drive: 'hunger', state: 'stupor', on: true, who: 0 }, ctx())!;
    expect(visibleText(low, false)).toContain('stupor');
    expect(visibleText(noticeRow('The mic is blocked'), false)).toBe('The mic is blocked');
    expect(visibleText(youSaid('boba'), false)).toBe('boba');
    expect(visibleText(micNote('bobba', 'boba'), false)).toBe('boba');
  });

  it('does not tell a let-go you caused, a second squeak, or a cry word that has not worn thin', () => {
    expect(mapEvent({ type: 'holding', tick: T, kind: 'ball', held: false, who: 0 }, ctx({ youActed: true }))).toBeNull();
    expect(mapEvent({ type: 'squeak', tick: T, by: 'you', fright: 0.2 }, ctx({ squeaked: true }))).toBeNull();
    expect(mapEvent({ type: 'cryword', tick: T, word: 'no', shown: 'no', kind: 'hurt', pull: 0.9, answered: false }, ctx({ cryWornNow: () => false }))).toBeNull();
  });
});
