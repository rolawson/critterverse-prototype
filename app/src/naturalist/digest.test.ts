import { describe, expect, it } from 'vitest';
import type { SimEvent } from '../core/types.ts';
import { checkReceipts, clock, digest, formatDigest, meaningPhrase, parseEventLog } from './digest.ts';
import { SYSTEM_PROMPT, printablePrompt, userPrompt } from './prompt.ts';

// A small hand-written session, so these tests do not move when the pet's brain is retuned.
// The pet potters, is taught "apple", is taught "eat" by a pat, is told to eat, later feeds itself, is scolded.
const SESSION: SimEvent[] = [
  { type: 'decided', tick: 0, verb: 'push', target: 'ball' },
  { type: 'reward', tick: 15, amount: 0.25, source: 'rolled the ball' },
  { type: 'effect', tick: 15, verb: 'push', target: 'ball', note: 'rolled the ball' },
  { type: 'decided', tick: 20, verb: 'eat', target: 'ball' },
  { type: 'punishment', tick: 30, amount: 0.2, source: 'bit the ball (yuck)' },
  { type: 'effect', tick: 30, verb: 'eat', target: 'ball', note: 'bit the ball (yuck)' },
  { type: 'decided', tick: 35, verb: 'push', target: 'ball' },
  { type: 'reward', tick: 45, amount: 0.02, source: 'rolled the ball' },
  { type: 'effect', tick: 45, verb: 'push', target: 'ball', note: 'rolled the ball' },
  { type: 'decided', tick: 50, verb: 'look', target: 'food' },
  {
    type: 'heard',
    tick: 119,
    words: [{ text: 'apple', shown: 'apple', strength: 0.3, known: false, justLearned: false, meaning: { kind: 'noun', name: 'food' } }],
  },
  { type: 'said', tick: 119, text: 'apple?' },
  { type: 'learned', tick: 130, word: 'apple', shown: 'apple', kind: 'noun', name: 'food' },
  { type: 'reward', tick: 130, amount: 0.65, source: 'a pat' },
  { type: 'said', tick: 130, text: 'apple!' },
  { type: 'heard', tick: 146, words: [{ text: 'eat', shown: 'eat', strength: 0, known: false, justLearned: false, meaning: null }] },
  { type: 'said', tick: 146, text: 'eat?' },
  { type: 'decided', tick: 146, verb: 'jump', target: 'food' },
  { type: 'effect', tick: 160, verb: 'jump', target: 'food', note: 'jumped' },
  { type: 'said', tick: 176, text: 'eat?' },
  { type: 'decided', tick: 180, verb: 'eat', target: 'food' },
  { type: 'said', tick: 206, text: 'eat?' },
  { type: 'learned', tick: 210, word: 'eat', shown: 'eat', kind: 'verb', name: 'eat' },
  { type: 'reward', tick: 210, amount: 0.5, source: 'a pat' },
  { type: 'said', tick: 210, text: 'eat!' },
  { type: 'reward', tick: 215, amount: 0.4, source: 'ate the food' },
  { type: 'effect', tick: 215, verb: 'eat', target: 'food', note: 'ate the food' },
  {
    type: 'heard',
    tick: 600,
    words: [
      { text: 'eat', shown: 'eat', strength: 0.9, known: true, justLearned: false, meaning: { kind: 'verb', name: 'eat' } },
      { text: 'apple', shown: 'apple', strength: 0.9, known: true, justLearned: false, meaning: { kind: 'noun', name: 'food' } },
    ],
  },
  { type: 'decided', tick: 601, verb: 'eat', target: 'food' },
  { type: 'reward', tick: 640, amount: 0.4, source: 'ate the food' },
  { type: 'effect', tick: 640, verb: 'eat', target: 'food', note: 'ate the food' },
  { type: 'health', tick: 700, ill: true },
  { type: 'decided', tick: 900, verb: 'eat', target: 'food' },
  { type: 'reward', tick: 930, amount: 0.4, source: 'ate the food' },
  { type: 'effect', tick: 930, verb: 'eat', target: 'food', note: 'ate the food' },
  { type: 'selfcare', tick: 930, verb: 'eat', target: 'food' },
  { type: 'health', tick: 1000, ill: false },
  { type: 'decided', tick: 1100, verb: 'hit', target: 'bed' },
  { type: 'punishment', tick: 1105, amount: 0.6, source: 'a scolding' },
  { type: 'yelped', tick: 1105, kind: 'hurt', word: null },
  { type: 'handfed', tick: 1200 },
  { type: 'punishment', tick: 1260, amount: 0.1, source: 'jumped, for nothing' },
  { type: 'effect', tick: 1260, verb: 'jump', target: 'bed', note: 'jumped' },
];

const text = (events: SimEvent[]): string[] => digest(events).lines.map((l) => l.text);

describe('clock', () => {
  it('turns ticks into minutes, seconds and tenths', () => {
    expect(clock(0)).toBe('0:00.0');
    expect(clock(119)).toBe('0:11.9');
    expect(clock(600)).toBe('1:00.0');
    expect(clock(6059)).toBe('10:05.9');
  });
});

describe('meaningPhrase', () => {
  it('names each kind of meaning in plain words', () => {
    expect(meaningPhrase('noun', 'food')).toBe('the thing "food"');
    expect(meaningPhrase('verb', 'eat')).toBe('the action "eat"');
    expect(meaningPhrase('who', 'itself')).toBe('its own name');
    expect(meaningPhrase('feel', 'hungry')).toBe('the feeling "hungry"');
    expect(meaningPhrase('yelp', 'hurt')).toBe('its "hurt" cry');
  });
});

describe('digest', () => {
  const lines = text(SESSION);

  it('gives the whole timeline for the sample session', () => {
    expect(lines).toEqual([
      '[0:01.5 to 0:04.5] it did: rolled the ball [liked it] x2; bit the ball (yuck) [disliked it]',
      '[0:11.9] heard: "apple" (not sure yet; best guess the thing "food", strength 0.30)',
      '[0:11.9] said "apple?"',
      '[0:13.0] PAT from the player (it was in the middle of: look, at the food)',
      '[0:13.0] LEARNED "apple" = the thing "food"',
      '[0:13.0] said "apple!"',
      '[0:14.6] heard: "eat" (no idea yet)',
      '[0:14.6] said "eat?" (3 times, the last at 0:20.6)',
      '[0:16.0] it did: jumped',
      '[0:21.0] PAT from the player (it was in the middle of: eat, at the food)',
      '[0:21.0] LEARNED "eat" = the action "eat"',
      '[0:21.0] said "eat!"',
      '[0:21.5] ate the food [liked it]',
      '[1:00.0] heard: "eat" (knows it: the action "eat") + "apple" (knows it: the thing "food")',
      '[1:04.0] ate the food [liked it]',
      '[1:10.0] FELL ILL',
      '[1:33.0] FED ITSELF without being told: ate the food [liked it]',
      '[1:40.0] got well again',
      '[1:50.5] SCOLDED by the player (it was in the middle of: hit, at the bed)',
      '[1:50.5] cried out (hurt)',
      "[2:00.0] took the food from the player's hand",
      '[2:06.0] it did: jumped [got little out of it]',
    ]);
  });

  it('puts the pat before the word it confirmed, and shows what the pet was doing', () => {
    const pat = lines.findIndex((l) => l.includes('PAT') && l.includes('eat, at the food'));
    const learned = lines.findIndex((l) => l.includes('LEARNED "eat"'));
    expect(pat).toBeGreaterThanOrEqual(0);
    expect(learned).toBe(pat + 1);
  });

  it('counts what happened', () => {
    const d = digest(SESSION);
    expect(d.counts).toEqual({
      events: SESSION.length,
      decisions: 9,
      wordsHeard: 2,
      wordsLearned: 2,
      pats: 2,
      scolds: 1,
      handFeeds: 1,
      meals: 3,
      ownMeals: 1,
      timesIll: 1,
      cries: 1,
    });
    expect(d.seconds).toBe(126);
    expect(d.summary[1]).toBe(
      'Words: 2 different words heard, 2 learned: "apple" = the thing "food" (at 0:13.0); "eat" = the action "eat" (at 0:21.0).',
    );
    expect(d.summary[3]).toBe('Food and health: 3 meals, 1 of them without being told; fell ill 1 time; cried out 1 time.');
  });

  it('is deterministic and leaves the events alone', () => {
    const before = JSON.stringify(SESSION);
    expect(formatDigest(digest(SESSION))).toBe(formatDigest(digest(SESSION)));
    expect(JSON.stringify(SESSION)).toBe(before);
  });

  it('copes with an empty log', () => {
    const d = digest([]);
    expect(d.lines).toEqual([]);
    expect(d.seconds).toBe(0);
    expect(formatDigest(d)).toContain('0 events');
  });

  it('cuts a long stretch of pottering into chunks of about thirty seconds', () => {
    const events: SimEvent[] = [];
    for (let t = 0; t <= 900; t += 100) events.push({ type: 'effect', tick: t, verb: 'jump', target: 'ball', note: 'jumped' });
    expect(text(events)).toEqual([
      '[0:00.0 to 0:30.0] it did: jumped x4',
      '[0:40.0 to 1:10.0] it did: jumped x4',
      '[1:20.0 to 1:30.0] it did: jumped x2',
    ]);
  });

  it('writes out a feeling that has no action to pin it on', () => {
    expect(text([{ type: 'reward', tick: 50, amount: 0.1, source: 'company' }])).toEqual(['[0:05.0] felt good: company']);
  });

  it('shows a cry that uses a taught word, and a word settled by hearing alone', () => {
    const out = text([
      { type: 'yelped', tick: 10, kind: 'delighted', word: 'yay' },
      { type: 'heard', tick: 20, words: [{ text: 'bed', shown: 'bed', strength: 0.8, known: true, justLearned: true, meaning: { kind: 'noun', name: 'bed' } }] },
    ]);
    expect(out).toEqual([
      '[0:01.0] cried out with its own word "yay" (delighted)',
      '[0:02.0] heard: "bed" (this hearing settled it: the thing "bed")',
    ]);
  });
});

describe('parseEventLog', () => {
  it('reads a bare array or an object with events, through JSON', () => {
    const viaJson = JSON.parse(JSON.stringify(SESSION));
    expect(parseEventLog(viaJson)).toEqual(SESSION);
    expect(parseEventLog({ seed: 4, events: viaJson })).toEqual(SESSION);
    expect(formatDigest(digest(parseEventLog(viaJson)))).toBe(formatDigest(digest(SESSION)));
  });

  it('says plainly when the file is not an event log', () => {
    expect(() => parseEventLog({ pet: {} })).toThrow(/array of events/);
    expect(() => parseEventLog([{ type: 'heard' }])).toThrow(/Event 0/);
    expect(() => parseEventLog([{ type: 'exploded', tick: 1 }])).toThrow(/Event 0/);
  });
});

describe('checkReceipts', () => {
  const d = digest(SESSION);

  it('passes quotes copied from the timeline, whole, in part or shortened', () => {
    const notes = [
      '## What it learned',
      'It learned that "eat" means eating.',
      '> [0:21.0] LEARNED "eat" = the action "eat"',
      '>   [0:21.0] PAT from the player ... eat, at the food)',
      '> `FED ITSELF without being told`',
    ].join('\n');
    expect(checkReceipts(notes, d)).toEqual({ quoted: 3, missing: [], unbacked: [] });
  });

  it('catches a quote that is not in the timeline', () => {
    const notes = '> [0:21.0] LEARNED "eat" = the action "eat"\n> [0:30.0] LEARNED "ball" = the thing "ball"\n> ate';
    const check = checkReceipts(notes, d);
    expect(check.quoted).toBe(3);
    expect(check.missing).toEqual(['[0:30.0] LEARNED "ball" = the thing "ball"', 'ate']);
  });

  it('takes off quotation marks wrapped round a whole line, and still catches a wrong clock time', () => {
    const notes = '> "[0:21.0] LEARNED "eat" = the action "eat""\n> "[2:00.5] took the food from the player\'s hand"';
    expect(checkReceipts(notes, d)).toEqual({ quoted: 2, missing: ["[2:00.5] took the food from the player's hand"], unbacked: [] });
  });

  it('counts no receipts when the notes quote nothing', () => {
    expect(checkReceipts('It seemed happy.', d)).toEqual({ quoted: 0, missing: [], unbacked: ['It seemed happy.'] });
  });

  it('flags a paragraph with no quote in it or under it, but not a suggestion', () => {
    const notes = [
      '## What it learned',
      'It learned two words.',
      '',
      '> [0:13.0] LEARNED "apple" = the thing "food"',
      '',
      '## Odd or wrong',
      'Nothing odd. It never bit the ball again.',
      '',
      '## One thing to try next',
      'Teach it a word for jumping.',
    ].join('\n');
    expect(checkReceipts(notes, d)).toEqual({ quoted: 1, missing: [], unbacked: ['Nothing odd. It never bit the ball again.'] });
  });
});

describe('the prompt', () => {
  it('carries the digest, the receipts rule and the only-what-the-log-shows rule', () => {
    const d = digest(SESSION);
    expect(userPrompt(d, 'test')).toContain(formatDigest(d));
    expect(SYSTEM_PROMPT).toContain('Claim only what the log shows');
    expect(SYSTEM_PROMPT).toContain('Every claim needs a receipt');
    expect(printablePrompt(d, 'test')).toContain('=== SYSTEM ===');
  });
});
