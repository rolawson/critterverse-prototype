// Near-words (11/21, Rob): a word it doesn't know that is one sound off a word it does ("bad" for "bed") is taken for
// that word, unsure. It says "bed?" and acts on it at half strength; a pat makes the spelling another way to say the
// word, a scolding keeps the two apart for good.

import { describe, expect, it } from 'vitest';
import { defaultGenome } from './genome.ts';
import { oneSoundOff } from './language.ts';
import { createSim, deserialize, run, serialize, step } from './sim.ts';
import { ELEVENTH_PASS_ALONE } from './fixtures/eleventh-pass-saves.ts';
import { noDeath, teachNoun, ticks, typeAndSay } from './testkit.ts';
import type { SimEvent, SimState } from './types.ts';
import { CLASSES } from './types.ts';

const BED = CLASSES.indexOf('bed');

/** A pet that knows "bed" (and, if asked, two more words one vowel apart). */
function petKnowing(seed: number, words: Record<string, 'food' | 'ball' | 'bed'> = { bed: 'bed' }): SimState {
  // It has to be awake to answer. Since the thirteenth pass (getting about tires it), a newborn taught a few words can
  // be asleep by now, so this one never gets sleepy enough to drop off.
  const g = noDeath(defaultGenome());
  g.body.sleepAbove = 1.01;
  const s = createSim(seed, g);
  run(s, ticks(5));
  const taught: string[] = [];
  for (const [word, cls] of Object.entries(words)) {
    // Teaching a word one vowel off one it knows makes it ask first; the player's scolding is what lets the new one in.
    for (const k of s.critters[0].lang.words) if (taught.includes(k.text)) k.keptApart = [word];
    expect(teachNoun(s, cls, word).learned, word).toBe(true);
    taught.push(word);
  }
  for (const k of s.critters[0].lang.words) delete k.keptApart;
  run(s, ticks(30));
  return s;
}

/** Say a word and report what it answered, plus the events. */
function sayIt(s: SimState, word: string): { said: string; events: SimEvent[] } {
  const before = s.critters[0].pet.said.tick;
  const events = typeAndSay(s, word);
  const said = s.critters[0].pet.said.tick > before ? s.critters[0].pet.said.text : '';
  return { said, events };
}

const heardWords = (events: SimEvent[]) => events.flatMap((e) => (e.type === 'heard' ? e.words : []));

describe('one sound off', () => {
  it('is one vowel swapped, or one letter more or less in a long word', () => {
    expect(oneSoundOff('bad', 'bed')).toBe(true);
    expect(oneSoundOff('baddy', 'beddy')).toBe(true);
    expect(oneSoundOff('baddie', 'beddy')).toBe(true);
    expect(oneSoundOff('bedtime', 'bedtimes')).toBe(true);
    expect(oneSoundOff('bedtim', 'bedtime')).toBe(true);
    expect(oneSoundOff('bedtime', 'bedtame')).toBe(true);
  });

  it('is not a consonant swap, two swaps, a short word with a letter off, or two words', () => {
    expect(oneSoundOff('bat', 'bed')).toBe(false);
    expect(oneSoundOff('bid', 'bad')).toBe(true);
    expect(oneSoundOff('bod', 'bad'.replace('d', 't'))).toBe(false);
    expect(oneSoundOff('baddo', 'beddy')).toBe(false);
    expect(oneSoundOff('bidda', 'bedde')).toBe(false);
    expect(oneSoundOff('beds', 'bed')).toBe(false);
    expect(oneSoundOff('sleepa', 'sleeper')).toBe(false);
    expect(oneSoundOff('bed', 'bed')).toBe(false);
    expect(oneSoundOff('big bad', 'big bed')).toBe(false);
  });
});

describe('near-words', () => {
  it('asks "bed?" for "bad" and goes toward the bed at half strength', () => {
    const s = petKnowing(3);
    const { said, events } = sayIt(s, 'bad');
    expect(said).toBe('bed?');
    const w = heardWords(events);
    expect(w).toHaveLength(1);
    expect(w[0].text).toBe('bed');
    expect(w[0].known).toBe(false);
    // It acts on "bed" at half the volume, and has not learned "bad" as a word.
    expect(s.critters[0].genome.lang.nearStrength).toBe(0.5);
    expect(s.critters[0].lang.words.some((x) => x.text === 'bad')).toBe(false);
    expect(s.critters[0].lang.pending.near).toEqual({ heard: 'bad', word: 'bed' });
    expect(s.critters[0].brain.heardNoun[BED]).toBeGreaterThan(0.2);
    expect(s.critters[0].brain.heardNoun[BED]).toBeLessThanOrEqual(0.5);
    // And it turns toward the bed.
    let atBed = s.critters[0].pet.attention === BED;
    for (let i = 0; i < ticks(6) && !atBed; i++) {
      step(s);
      atBed = s.critters[0].pet.attention === BED;
    }
    expect(atBed).toBe(true);
  });

  it('a pat means yes: "bad" is then heard plainly as "bed", with no question', () => {
    const s = petKnowing(3);
    sayIt(s, 'bad');
    run(s, ticks(1));
    const patEvents = step(s, [{ type: 'pat' }]);
    expect(patEvents.some((e) => e.type === 'said')).toBe(false);
    const bed = s.critters[0].lang.words.find((x) => x.text === 'bed')!;
    expect(bed.alsoSpelled).toEqual(['bad']);
    expect(s.critters[0].lang.pending.near).toBeUndefined();
    run(s, ticks(15));
    const again = sayIt(s, 'bad');
    expect(again.said).not.toContain('?');
    const w = heardWords(again.events);
    expect(w).toHaveLength(1);
    expect(w[0].text).toBe('bed');
    expect(w[0].known).toBe(true);
    expect(s.critters[0].lang.words.some((x) => x.text === 'bad')).toBe(false);
  });

  it('drops the heard word\'s own half-learned entry on a pat', () => {
    const s = petKnowing(4);
    // It has met "bad" before (scolded as "bed", so learned on its own) and half learned it, without knowing it.
    sayIt(s, 'bad');
    step(s, [{ type: 'scold' }]);
    run(s, ticks(15));
    sayIt(s, 'bad');
    const met = s.critters[0].lang.words.find((x) => x.text === 'bad')!;
    expect(met.known).toBe(false);
    // The player changes their mind: forget that they were kept apart, and it asks again.
    s.critters[0].lang.words.find((x) => x.text === 'bed')!.keptApart = [];
    run(s, ticks(15));
    expect(sayIt(s, 'bad').said).toBe('bed?');
    step(s, [{ type: 'pat' }]);
    expect(s.critters[0].lang.words.some((x) => x.text === 'bad')).toBe(false);
  });

  it('a scolding means no: "bad" is kept apart and learned as a word of its own', () => {
    const s = petKnowing(3);
    sayIt(s, 'bad');
    run(s, ticks(1));
    step(s, [{ type: 'scold' }]);
    const bed = s.critters[0].lang.words.find((x) => x.text === 'bed')!;
    expect(bed.keptApart).toEqual(['bad']);
    expect(bed.alsoSpelled).toBeUndefined();
    run(s, ticks(15));
    const again = sayIt(s, 'bad');
    expect(again.said).not.toContain('bed');
    expect(heardWords(again.events).map((x) => x.text)).toEqual(['bad']);
    expect(s.critters[0].lang.words.some((x) => x.text === 'bad')).toBe(true);
    expect(s.critters[0].lang.pending.near).toBeUndefined();
  });

  it('never mixes up two words it knows, "buddy" and "beddy"', () => {
    const s = petKnowing(5, { beddy: 'bed', buddy: 'ball' });
    for (const word of ['buddy', 'beddy']) {
      const r = sayIt(s, word);
      expect(r.said).not.toContain('?');
      expect(heardWords(r.events).map((x) => x.text)).toEqual([word]);
      expect(s.critters[0].lang.pending.near).toBeUndefined();
      run(s, ticks(15));
    }
    for (const w of s.critters[0].lang.words) {
      expect(w.alsoSpelled).toBeUndefined();
      expect(w.keptApart).toBeUndefined();
    }
  });

  it('does not guess when two known words are both one sound off', () => {
    const s = petKnowing(5, { beddy: 'bed', buddy: 'ball' });
    const r = sayIt(s, 'baddy');
    expect(r.said).not.toBe('beddy?');
    expect(r.said).not.toBe('buddy?');
    expect(s.critters[0].lang.pending.near).toBeUndefined();
    expect(heardWords(r.events).map((x) => x.text)).toEqual(['baddy']);
  });

  it('works for a long word one letter off, typed', () => {
    const s = petKnowing(6, { bedtime: 'bed' });
    const r = sayIt(s, 'bedtimes');
    expect(r.said).toBe('bedtime?');
  });

  it('an old save without the new fields loads unchanged', () => {
    const s = petKnowing(3);
    const saved = serialize(s);
    expect(saved).not.toContain('alsoSpelled');
    expect(saved).not.toContain('keptApart');
    expect(serialize(deserialize(saved))).toBe(saved);
    // A real save from an older build loads too, and has none of the new fields.
    const old = deserialize(ELEVENTH_PASS_ALONE);
    for (const w of old.critters[0].lang.words) {
      expect(w.alsoSpelled).toBeUndefined();
      expect(w.keptApart).toBeUndefined();
    }
  });

  it('keeps what it was told across a save, and refuses a bad list', () => {
    const s = petKnowing(3);
    sayIt(s, 'bad');
    step(s, [{ type: 'pat' }]);
    const back = deserialize(serialize(s));
    expect(back.critters[0].lang.words.find((x) => x.text === 'bed')!.alsoSpelled).toEqual(['bad']);
    const broken = JSON.parse(serialize(s));
    broken.critters[0].lang.words.find((x: { text: string }) => x.text === 'bed').alsoSpelled = [7];
    expect(() => deserialize(JSON.stringify(broken))).toThrow();
  });

  it('is deterministic', () => {
    const play = (): string => {
      const s = petKnowing(7);
      sayIt(s, 'bad');
      step(s, [{ type: 'pat' }]);
      run(s, ticks(10));
      sayIt(s, 'bad');
      sayIt(s, 'bid');
      step(s, [{ type: 'scold' }]);
      run(s, ticks(20));
      return serialize(s);
    };
    expect(play()).toBe(play());
  });
});
