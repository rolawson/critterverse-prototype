// Sounds (SN): the parts that need no browser. What a sound sounds like is checked by ear, on the sound board.

import { describe, expect, it } from 'vitest';
import { CATALOG } from './catalog.ts';
import { loudness, mults } from './kit.ts';
import { RECIPES } from './recipes.ts';
import { TUNE } from './things.ts';
import { DEFAULT_KNOBS, FAMILIES, knob } from './types.ts';
import { melody, syllables, wordNotes } from './voice.ts';

describe('the catalog', () => {
  it('every sound on the board has code that makes it, of the right kind', () => {
    for (const def of CATALOG) {
      const recipe = RECIPES[def.id];
      expect(recipe, def.id).toBeDefined();
      expect('loop' in recipe, def.id).toBe(def.loop);
      expect(def.versions, def.id).toHaveLength(3);
    }
    expect(Object.keys(RECIPES).sort()).toEqual(CATALOG.map((d) => d.id).sort());
  });
  it('has no two sounds with one id, and every family has a sound', () => {
    expect(new Set(CATALOG.map((d) => d.id)).size).toBe(CATALOG.length);
    for (const f of FAMILIES) expect(CATALOG.some((d) => d.family === f), f).toBe(true);
  });
});

describe('the sliders', () => {
  it('change nothing at the middle', () => {
    expect(mults(DEFAULT_KNOBS)).toEqual({ pitch: 1, length: 1, bright: 1 });
    expect(loudness(DEFAULT_KNOBS)).toBe(1);
  });
  it('go an octave each way, half to twice as long, and silent at the bottom', () => {
    expect(mults({ ...DEFAULT_KNOBS, pitch: 0 }).pitch).toBeCloseTo(0.5);
    expect(mults({ ...DEFAULT_KNOBS, pitch: 1 }).pitch).toBeCloseTo(2);
    expect(mults({ ...DEFAULT_KNOBS, length: 1 }).length).toBeCloseTo(2);
    expect(loudness({ ...DEFAULT_KNOBS, loud: 0 })).toBe(0);
  });
  it('a value that is no number, or out of range, is made safe', () => {
    expect(knob('loud')).toBe(0.5);
    expect(knob(NaN)).toBe(0.5);
    expect(knob(7)).toBe(1);
    expect(knob(-1)).toBe(0);
  });
});

describe('a word as a melody', () => {
  it('cuts a word into syllables by how each starts', () => {
    expect(syllables('babu')).toEqual([
      { onset: 'hard', vowel: 'a', long: false },
      { onset: 'hard', vowel: 'u', long: false },
    ]);
    expect(syllables('moo')).toEqual([{ onset: 'soft', vowel: 'o', long: true }]);
    expect(syllables('eat').map((s) => s.onset)).toEqual(['none']);
    expect(syllables('sisi').map((s) => s.onset)).toEqual(['hiss', 'hiss']);
  });
  it('gives a word with no vowel, and no word at all, something to say', () => {
    expect(syllables('grr')).toHaveLength(3);
    expect(syllables('')).toHaveLength(1);
    expect(syllables('!!')).toHaveLength(1);
  });
  it('never runs past six syllables', () => {
    expect(syllables('banananananana')).toHaveLength(6);
  });
  it('the same word always has the same melody, whatever the capitals', () => {
    expect(melody('babu', 2)).toEqual(melody('babu', 2));
    expect(melody('Babu', 2)).toEqual(melody('babu', 2));
  });
  it('different words mostly differ', () => {
    const words = ['babu', 'eat', 'ball', 'tiki', 'mono', 'lala', 'good', 'no', 'sleep', 'jump'];
    const tunes = new Set(words.map((w) => JSON.stringify([syllables(w), melody(w, syllables(w).length)])));
    expect(tunes.size).toBeGreaterThanOrEqual(9);
  });
  it('asked, it is the same word with the last syllable longer and rising', () => {
    const said = wordNotes('babu', false);
    const asked = wordNotes('babu', true);
    expect(asked.map((n) => n.from)).toEqual(said.map((n) => n.from));
    expect(asked[0]).toEqual(said[0]);
    expect(asked[1].to).toBeGreaterThan(asked[1].from);
    expect(said[1].to).toBeLessThan(said[1].from);
    expect(asked[1].dur).toBeGreaterThan(said[1].dur);
  });
});

describe('the tune', () => {
  it("is the game's own: thirteen notes, 4.95 seconds", () => {
    expect(TUNE).toHaveLength(13);
    expect(TUNE.reduce((a, [, len]) => a + len, 0)).toBeCloseTo(4.95);
  });
});
