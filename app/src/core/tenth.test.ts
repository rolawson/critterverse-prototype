// Tenth pass (11/20, after Rob's play notes): the name keeps its capitals, info cards, two words for one action.

import { describe, expect, it } from 'vitest';
import { thingCard } from './describe.ts';
import { defaultGenome } from './genome.ts';
import { tokenize, tokenizeCased, unitsOf } from './language.ts';
import { createSim, deserialize, run, serialize, step } from './sim.ts';
import { knows, runUntil, teachName, teachNameByTap, teachVerbByPat, ticks, typeAndSay } from './testkit.ts';
import type { SimEvent, SimState } from './types.ts';
import { KINDS, VERBS } from './types.ts';

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const GRAB = VERBS.indexOf('grab');

describe('the name keeps its capitals', () => {
  it('matches in lowercase but keeps the spelling', () => {
    expect(tokenize('Mochi PUSH ball')).toEqual(['mochi', 'push', 'ball']);
    expect(tokenizeCased('Mochi push')).toEqual([
      { word: 'mochi', shown: 'Mochi' },
      { word: 'push', shown: 'push' },
    ]);
    // The same word twice, spelled two ways, is still one word.
    expect(tokenizeCased('Mochi mochi')).toEqual([{ word: 'mochi', shown: 'Mochi' }]);
  });

  it('a name typed with a capital is stored in lowercase and shown as typed: in the log, the panel and its own speech', () => {
    for (const seed of SEEDS.slice(0, 5)) {
      const s = createSim(seed);
      const r = teachNameByTap(s, 'Mochi');
      expect(r.learned).toBe(true);
      expect(knows(s, 'mochi', 'who', 'itself')).toBe(true);
      const w = s.lang.words.find((x) => x.text === 'mochi')!;
      expect(w.spelling).toBe('Mochi');
      const learned = r.events.find((e) => e.type === 'learned');
      expect(learned && learned.type === 'learned' && learned.shown).toBe('Mochi');
      // Lowercase still finds it, and calls it.
      typeAndSay(s, 'mochi');
      expect(s.pet.calledAt).toBe(s.tick - 1);
    }
  });

  it('it says its own name with the capital', () => {
    const s = createSim(3);
    teachName(s, 'Mochi', { pat: true });
    expect(knows(s, 'mochi', 'who', 'itself')).toBe(true);
    teachVerbByPat(s, 'jump', 'jump');
    const said: string[] = [];
    for (let t = 0; t < ticks(120); t++) for (const e of step(s)) if (e.type === 'said') said.push(e.text);
    expect(said.some((t) => t.startsWith('Mochi '))).toBe(true);
    expect(said.some((t) => t.startsWith('mochi'))).toBe(false);
  });

  it('a name first typed in lowercase (an older pet) takes the capital the first time it is typed with one, and keeps it', () => {
    const s = createSim(2);
    teachName(s, 'mochi', { pat: true });
    const w = s.lang.words.find((x) => x.text === 'mochi')!;
    expect(w.spelling).toBeUndefined();
    typeAndSay(s, 'Mochi');
    expect(w.spelling).toBe('Mochi');
    typeAndSay(s, 'MOCHI');
    expect(w.spelling).toBe('Mochi');
  });

  it('phrases keep their spelling too, and a save without spellings (older builds) still loads', () => {
    const s = createSim(4);
    typeAndSay(s, 'Wake Up');
    expect(unitsOf(s, 'wake up')).toEqual(['wake up']);
    expect(s.lang.words.find((x) => x.text === 'wake up')?.spelling).toBe('Wake Up');
    const old = JSON.parse(serialize(s)) as SimState;
    for (const w of old.lang.words) delete w.spelling;
    const back = deserialize(JSON.stringify(old));
    expect(back.lang.words.find((x) => x.text === 'wake up')?.spelling).toBeUndefined();
    // A spelling that isn't text is refused.
    const broken = JSON.parse(serialize(s)) as { lang: { words: { spelling: unknown }[] } };
    broken.lang.words[0].spelling = 7;
    expect(() => deserialize(JSON.stringify(broken))).toThrow();
  });
});

describe('info cards', () => {
  it('every thing has a card, read from the world data', () => {
    const g = defaultGenome();
    for (const kind of KINDS) {
      const card = thingCard(g, kind);
      expect(card.title.length).toBeGreaterThan(0);
      expect(card.lines.length).toBeGreaterThan(0);
    }
    const apple = thingCard(g, 'food');
    expect(apple.title).toBe('Apple');
    expect(apple.lines).toContain("eat: hunger −0.45; if it wasn't really hungry: upset +0.04 (a tummy ache); it's gone; another comes in 6 s");
  });

  it('numbers from the genome show as that pet has them', () => {
    const g = defaultGenome();
    g.world.candleBurn = 0.7;
    expect(thingCard(g, 'candle').lines).toContain('lit, push: soreness +0.7');
  });
});

describe('two words for one action', () => {
  // Rob's question (11/20): "play" for the doll and "pick up" for the apple. Each word is learned on its own, so both
  // can come to mean grab. (A word that means an action and a thing together is not built: "play" means grab, whatever
  // it is looking at.)
  it('"play" and "pick up", both taught for grab, both work', () => {
    let both = 0;
    let obeyed = 0;
    const tries = SEEDS.length * 2;
    for (const seed of SEEDS) {
      const s = createSim(seed, undefined, 'full');
      run(s, ticks(5));
      const a = teachVerbByPat(s, 'grab', 'play');
      run(s, ticks(3));
      const b = teachVerbByPat(s, 'grab', 'pick up');
      if (a.learned && b.learned && knows(s, 'play', 'verb', 'grab') && knows(s, 'pick up', 'verb', 'grab')) both++;
      for (const word of ['play', 'pick up']) {
        // Put down anything it holds, then ask.
        runUntil(s, () => s.pet.holding < 0, ticks(20));
        run(s, ticks(2));
        const events: SimEvent[] = typeAndSay(s, word);
        if (runUntil(s, () => s.pet.action === GRAB && s.pet.phase === 'act', ticks(12), events)) obeyed++;
      }
    }
    expect(both).toBe(SEEDS.length);
    expect(obeyed).toBeGreaterThanOrEqual(tries - 2);
  });
});
