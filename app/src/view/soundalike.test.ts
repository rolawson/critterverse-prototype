import { describe, expect, it } from 'vitest';
import { pickHeard, soundKey } from './soundalike.ts';

describe('soundKey', () => {
  it('treats the ways of writing an ending "-y" sound as one word', () => {
    const key = soundKey('rolly');
    for (const w of ['rollie', 'rolley', 'rolli', 'Rollie', 'ROLLY']) expect(soundKey(w), w).toBe(key);
    expect(soundKey('doggie')).toBe(soundKey('doggy'));
    expect(soundKey('cookie')).toBe(soundKey('cooky'));
  });

  it('keeps different words apart', () => {
    const apart: [string, string][] = [
      ['ball', 'bell'],
      ['ball', 'bill'],
      ['hit', 'hat'],
      ['eat', 'it'],
      ['push', 'pull'],
      ['bed', 'bad'],
      // Doubled letters are not folded: these sound different.
      ['dinner', 'diner'],
      ['hopping', 'hoping'],
      ['latter', 'later'],
      ['supper', 'super'],
      ['dessert', 'desert'],
      ['off', 'of'],
      ['butt', 'but'],
      ['hiss', 'his'],
      ['inn', 'in'],
      ['holly', 'holy'],
      ['feel', 'fell'],
      // "-ee" and a bare "-y" after consonants are other sounds.
      ['spree', 'spry'],
      ['decree', 'decry'],
      ['bee', 'by'],
      ['tree', 'try'],
      ['cook', 'kook'],
      // Short words where "ie", "ey" or "i" is the whole vowel.
      ['pie', 'py'],
      ['key', 'ky'],
      ['ski', 'sky'],
      ['they', 'thy'],
      ['hi', 'hy'],
    ];
    for (const [a, b] of apart) expect(soundKey(a), `${a} / ${b}`).not.toBe(soundKey(b));
  });

  it('keeps letters from other alphabets, and never throws on odd input', () => {
    expect(soundKey('café')).toBe('café');
    expect(soundKey('über')).toBe('über');
    expect(soundKey('')).toBe('');
    expect(soundKey('!!!')).toBe('');
    expect(soundKey(undefined as unknown as string)).toBe('');
  });
});

describe('pickHeard', () => {
  it('uses the spelling the pet knows', () => {
    const r = pickHeard(['rollie'], ['rolly']);
    expect(r).toEqual({ text: 'rolly', fixes: [{ heard: 'rollie', used: 'rolly' }], changed: true });
  });

  it('corrects one word and leaves the rest of the sentence', () => {
    const r = pickHeard(['Rollie, come here!'], ['Rolly', 'come']);
    expect(r.text).toBe('rolly come here');
    expect(r.fixes).toEqual([{ heard: 'rollie', used: 'rolly' }]);
  });

  it('works on the words inside a known phrase', () => {
    expect(pickHeard(['lie down rollie'], ['lie down', 'rolly']).text).toBe('lie down rolly');
  });

  it('picks the guess made of words the pet knows: "eat" over "it"', () => {
    const r = pickHeard(['it apple', 'eat apple'], ['eat', 'apple']);
    expect(r.text).toBe('eat apple');
    expect(r.changed).toBe(true);
    expect(r.fixes).toEqual([]);
  });

  it('keeps the first guess on a tie', () => {
    const r = pickHeard(['push ball', 'pull ball'], ['push', 'pull', 'ball']);
    expect(r.text).toBe('push ball');
    expect(r.changed).toBe(false);
  });

  it('never lets a longer or shorter guess win, so no word is added or dropped', () => {
    // A longer guess full of known words must not beat the first guess.
    expect(pickHeard(['eat apple', 'it eat apple'], ['eat', 'apple', 'it']).text).toBe('eat apple');
    expect(pickHeard(['blorp apple', 'please eat the apple'], ['please', 'eat', 'the', 'apple']).text).toBe('blorp apple');
    // A shorter guess must not drop the new word the player is teaching.
    const r = pickHeard(['blorp ball', 'ball'], ['ball']);
    expect(r.text).toBe('blorp ball');
    expect(r.changed).toBe(false);
  });

  it('leaves a word alone when two known words sound like it', () => {
    const r = pickHeard(['rolley'], ['rolly', 'rollie']);
    expect(r.text).toBe('rolley');
    expect(r.changed).toBe(false);
  });

  it('says nothing changed when the first guess is kept as it is', () => {
    expect(pickHeard(['Hello!'], ['ball']).changed).toBe(false);
    expect(pickHeard(['ball'], ['ball']).changed).toBe(false);
    expect(pickHeard(['  Hello There ', 'other'], [])).toEqual({ text: 'hello there', fixes: [], changed: false });
  });

  it('keeps accented letters', () => {
    expect(pickHeard(['café über'], ['ball']).text).toBe('café über');
  });

  it('never throws on empty or odd input', () => {
    expect(pickHeard([], ['eat'])).toEqual({ text: '', fixes: [], changed: false });
    expect(pickHeard([], [])).toEqual({ text: '', fixes: [], changed: false });
    expect(pickHeard([''], ['eat']).text).toBe('');
    expect(pickHeard(['?!', '...'], ['eat']).text).toBe('');
    expect(() => pickHeard(['!!! ??? 123'], ['eat', '', '!!'])).not.toThrow();
    expect(() => pickHeard(null as unknown as string[], null as unknown as string[])).not.toThrow();
  });
});
