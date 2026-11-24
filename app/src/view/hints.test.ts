// SC: a critter close to death still gets a hint with no thing named in it: what helps, as pictures, and the seconds left.

import { describe, expect, it } from 'vitest';
import { createSim, inspect } from '../core/index.ts';
import { hint } from './hints.ts';
import type { HintItem } from './hints.ts';

describe('SC: hints as pictures', () => {
  it('names no thing in the hint for a critter that is dying, and still says what helps', () => {
    const s = createSim(5, undefined, 'full');
    const t = { ...inspect(s, s.critters[0]), dying: { feeling: 'upset', drive: 'distress' as const, secondsLeft: 162.4 } } as ReturnType<typeof inspect>;
    const h = hint(t, { me: 0, sig: 'x' });
    expect(h.always).toBe(false);
    expect(h.seq.slice(0, 3)).toEqual([{ label: 'upset' }, { icon: 'clock' }, { label: '163 s' }]);
    expect(h.seq.filter((i) => 'pic' in i).length).toBeGreaterThan(0);
  });

  // (Rob, 11/23: "I cant tell what the words below the textbox are. theyre not tappable.")
  it('shows no row of words when all is well, and only buttons say words', () => {
    const s = createSim(5, undefined, 'full');
    const base = inspect(s, s.critters[0]);
    const word = (shown: string, kind: string, name: string): unknown => ({ shown, text: shown, known: true, meaning: { kind, name } });
    const calm = { ...base, words: [word('momo', 'who', 'it'), word('boba', 'noun', 'ball'), word('dapa', 'verb', 'push')], drives: base.drives.map((d) => ({ ...d, level: 0.1 })), feeling: null, lows: [], yelp: null, guessing: null, unsureOf: null, asleepFor: null, selected: false, dead: null, dying: null, ill: false } as unknown as ReturnType<typeof inspect>;
    expect(hint(calm, { me: 0, sig: 'x' }).seq).toEqual([]);
    // Hungry, with words for eating and food: one button that says both.
    const hungry = { ...calm, words: [word('momo', 'who', 'it'), word('nom', 'verb', 'eat'), word('pan', 'noun', 'food')], drives: base.drives.map((d) => ({ ...d, level: d.name === 'hunger' ? 0.8 : 0.1 })) } as unknown as ReturnType<typeof inspect>;
    expect(hint(hungry, { me: 0, sig: 'x' }).seq).toEqual([{ say: 'nom pan' }]);
    // Trying to work a word out: its face, the word with a question mark, and a Pat that can be pressed.
    const guess = hint({ ...calm, guessing: 'nini' } as typeof calm, { me: 0, sig: 'x' }).seq as HintItem[];
    expect(guess.slice(1)).toEqual([{ word: 'nini ?' }, { icon: 'arrow' }, { press: 'pat' }]);
  });
});
