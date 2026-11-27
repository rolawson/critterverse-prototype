// Sounds (SN): the critters' voices. A word is a short melody of syllables, always the same for that word, so Rob can
// come to know a word by ear; asked, the last syllable rises. Each critter has its own voice (in the game it will come
// from the genome), and how it feels colours it: sore is lower and slower, scared is higher and shaky.
// The three versions are three kinds of voice: A babble (a buzz through a mouth shape), B whistle, C thumb piano.

import type { Ctx } from './kit.ts';
import { burst, filter, gain, hash, mulberry, ping, wobble } from './kit.ts';
import type { Mood, VoiceName } from './types.ts';

export type Vowel = 'a' | 'e' | 'i' | 'o' | 'u';
/** How a syllable starts: a hard letter (b, d, k), a soft one (m, l, w), a hiss (s, f, h), or straight into the vowel. */
export type Onset = 'hard' | 'soft' | 'hiss' | 'none';
export interface Syllable {
  onset: Onset;
  vowel: Vowel;
  /** A doubled vowel ("oo"): held longer. */
  long: boolean;
}

const HARD = 'bdgkpqtcjx';
const SOFT = 'mnlrwv';
function onsetOf(cluster: string): Onset {
  const last = cluster.slice(-1);
  if (!last) return 'none';
  if (HARD.includes(last)) return 'hard';
  if (SOFT.includes(last)) return 'soft';
  return 'hiss';
}
function letters(word: string): string {
  return word.toLowerCase().replace(/[^a-z]/g, '') || 'ba';
}

/** A word cut into syllables: each run of consonants with the vowels after it. At most six. */
export function syllables(word: string): Syllable[] {
  const w = letters(word);
  const out: Syllable[] = [];
  for (const m of w.matchAll(/([^aeiouy]*)([aeiouy]+)/g)) {
    const v = m[2][0] === 'y' ? 'i' : (m[2][0] as Vowel);
    out.push({ onset: onsetOf(m[1]), vowel: v, long: m[2].length > 1 });
  }
  // (No vowel in it: each letter is a short "uh".)
  if (out.length === 0) for (const ch of w) out.push({ onset: onsetOf(ch), vowel: 'u', long: false });
  return out.slice(0, 6);
}

/** The steps a melody moves on, in semitones from the voice's own note: five notes to the octave, so nothing clashes. */
const SCALE = [-5, -3, 0, 2, 4, 7, 9];
/** A word's melody: one step of the scale for each syllable. The same word always gives the same melody. */
export function melody(word: string, count: number): number[] {
  const rand = mulberry(hash(letters(word)));
  let i = 2 + Math.floor(rand() * 3);
  const out: number[] = [];
  for (let s = 0; s < count; s++) {
    out.push(SCALE[i]);
    const step = [-2, -1, 1, 2][Math.floor(rand() * 4)];
    i = Math.min(SCALE.length - 1, Math.max(0, i + step));
  }
  return out;
}

/** One syllable to sing: when, how long, from which note to which (semitones from the voice's own), and how. */
export interface Note {
  at: number;
  dur: number;
  from: number;
  to: number;
  vowel: Vowel;
  onset: Onset;
  gain: number;
  /** 0 to 1: a rough edge (a yelp). */
  harsh: number;
  /** 0 to 1: a tremble. */
  shake: number;
}

const SYLLABLE_SEC = 0.17;
const GAP_SEC = 0.035;
/** How far a syllable sags by its end, in semitones: speech falls a little. */
const SAG = -0.6;
/** How far the last syllable of a question climbs. */
const ASK_RISE = 5;

/** A word as notes. Asked, the same melody with the last syllable longer and rising. */
export function wordNotes(word: string, asking: boolean): Note[] {
  const syl = syllables(word);
  const tune = melody(word, syl.length);
  const out: Note[] = [];
  let at = 0;
  syl.forEach((s, i) => {
    const last = i === syl.length - 1;
    let dur = SYLLABLE_SEC * (s.long ? 1.4 : 1) * (last ? 1.25 : 1);
    if (last && asking) dur *= 1.3;
    out.push({ at, dur, from: tune[i], to: tune[i] + (last && asking ? ASK_RISE : SAG), vowel: s.vowel, onset: s.onset, gain: 1, harsh: 0, shake: 0 });
    at += dur + GAP_SEC;
  });
  return out;
}

/** Its cries, which are no words: delighted (two quick climbing chirps), hurt (one sharp falling yelp), in trouble (three slow sinking sighs). */
export const CRIES: Record<'delighted' | 'hurt' | 'whimper', Note[]> = {
  delighted: [
    { at: 0, dur: 0.09, from: 7, to: 12, vowel: 'i', onset: 'hard', gain: 1, harsh: 0, shake: 0 },
    { at: 0.12, dur: 0.18, from: 12, to: 17, vowel: 'i', onset: 'none', gain: 1, harsh: 0, shake: 0 },
  ],
  hurt: [{ at: 0, dur: 0.27, from: 19, to: 6, vowel: 'a', onset: 'hard', gain: 1.1, harsh: 1, shake: 0 }],
  whimper: [
    { at: 0, dur: 0.3, from: 5, to: 3, vowel: 'u', onset: 'soft', gain: 0.6, harsh: 0, shake: 0.7 },
    { at: 0.42, dur: 0.32, from: 3, to: 1, vowel: 'u', onset: 'soft', gain: 0.6, harsh: 0, shake: 0.7 },
    { at: 0.86, dur: 0.46, from: 2, to: -3, vowel: 'u', onset: 'soft', gain: 0.55, harsh: 0, shake: 0.8 },
  ],
};

/** A critter's voice: its own note (Hz), the size of its mouth (bigger is lower and rounder), and how fast it talks. */
export const VOICE: Record<VoiceName, { note: number; mouth: number; pace: number }> = {
  small: { note: 500, mouth: 1.3, pace: 1.12 },
  mid: { note: 370, mouth: 1.1, pace: 1 },
  big: { note: 245, mouth: 0.92, pace: 0.88 },
};
/** What a feeling does to a voice: its pitch and pace (times), brightness (times), tremble (0 to 1), and how much further each syllable sags (semitones). */
export const MOOD: Record<Mood, { pitch: number; pace: number; bright: number; shake: number; sag: number; gain: number }> = {
  content: { pitch: 1, pace: 1, bright: 1, shake: 0, sag: 0, gain: 1 },
  sore: { pitch: 0.84, pace: 0.78, bright: 0.65, shake: 0.15, sag: -1.5, gain: 0.85 },
  scared: { pitch: 1.2, pace: 1.25, bright: 1.15, shake: 1, sag: 0.5, gain: 0.9 },
};

/** Where the mouth rings for each vowel (Hz): the two bands that make an "ah" an "ah". */
const MOUTH: Record<Vowel, [number, number]> = { a: [800, 1250], e: [520, 1900], i: [330, 2300], o: [500, 900], u: [360, 760] };

/** A note with the voice, the feeling and the sliders worked in: real times and pitches. */
interface Sung {
  t: number;
  dur: number;
  f0: number;
  f1: number;
  vowel: Vowel;
  onset: Onset;
  gain: number;
  harsh: number;
  shake: number;
  mouth: number;
  bright: number;
}

/** Sing these notes in the critter's voice. Returns how long it takes, in seconds. */
export function speak(c: Ctx, notes: Note[]): number {
  const voice = VOICE[c.x.voice ?? 'mid'];
  const mood = MOOD[c.x.mood ?? 'content'];
  const time = c.k.length / (voice.pace * mood.pace);
  const base = voice.note * mood.pitch * c.k.pitch;
  const sing = c.version === 'A' ? babble : c.version === 'B' ? whistle : pluck;
  let end = 0;
  for (const n of notes) {
    const s: Sung = {
      t: c.t + n.at * time,
      dur: n.dur * time,
      f0: base * 2 ** (n.from / 12),
      f1: base * 2 ** ((n.to + mood.sag) / 12),
      vowel: n.vowel,
      onset: n.onset,
      gain: n.gain * mood.gain,
      harsh: n.harsh,
      shake: Math.max(n.shake, mood.shake),
      mouth: voice.mouth,
      bright: mood.bright * c.k.bright,
    };
    sing(c, s);
    end = Math.max(end, (n.at + n.dur) * time);
  }
  // (A struck note rings on after its syllable.)
  return end + (c.version === 'C' ? 0.35 : 0.08);
}

/** The pitch of a syllable over its length: a hard letter kicks it up for a moment, then it glides to where it ends. */
function glide(p: AudioParam, s: Sung, times = 1): void {
  if (s.onset === 'hard') {
    p.setValueAtTime(s.f0 * times * 1.22, s.t);
    p.exponentialRampToValueAtTime(s.f0 * times, s.t + Math.min(0.03, s.dur * 0.3));
  } else {
    p.setValueAtTime(s.f0 * times, s.t);
  }
  p.exponentialRampToValueAtTime(s.f1 * times, s.t + s.dur);
}
/** How fast a syllable comes in. */
function attackOf(s: Sung): number {
  return s.onset === 'hard' ? 0.008 : s.onset === 'soft' ? 0.045 : 0.02;
}
/** The loudness of a syllable over its length: in, held, out. With a tremble, it flutters. */
function shape(c: Ctx, s: Sung, peak: number): GainNode {
  const env = gain(c, 0.0001, c.out);
  const attack = Math.min(attackOf(s), s.dur * 0.4);
  const release = Math.min(0.07, s.dur * 0.4);
  env.gain.setValueAtTime(0.0001, s.t);
  env.gain.exponentialRampToValueAtTime(peak, s.t + attack);
  env.gain.setValueAtTime(peak, s.t + s.dur - release);
  env.gain.exponentialRampToValueAtTime(0.0001, s.t + s.dur + 0.03);
  if (s.shake <= 0) return env;
  const flutter = gain(c, 1, env);
  wobble(c, { rate: 11, depth: 0.4 * s.shake, t: s.t, until: s.t + s.dur + 0.05, to: flutter.gain });
  return flutter;
}
/** A hiss before the vowel ("s", "f", "h"). */
function hiss(c: Ctx, s: Sung): void {
  if (s.onset === 'hiss') burst(c, { t: s.t - 0.04, dur: 0.06, peak: 0.05 * s.gain, type: 'highpass', f: 3500, q: 0.7, attack: 0.02 });
}

/** A: babble. A buzz through the shape of a mouth, so "ba", "bi" and "bo" sound different. */
function babble(c: Ctx, s: Sung): void {
  const end = s.t + s.dur + 0.06;
  const body = shape(c, s, 0.22 * s.gain);
  const top = filter(c, 'lowpass', (3600 + 2600 * s.harsh) * s.bright, 0.5, body);
  const [m1, m2] = MOUTH[s.vowel];
  // (A note above the mouth's low band would fall outside it and go thin: the band rides up to the note, as a singer's does.)
  const lowBand = Math.max(m1 * s.mouth, Math.min(s.f0, s.f1));
  const low = filter(c, 'bandpass', lowBand, 4, gain(c, 1.5, top));
  const high = filter(c, 'bandpass', m2 * s.mouth, 7, gain(c, 1.1, top));
  const chest = gain(c, 0.1, top);
  // (A soft letter opens the mouth as it sounds: "m", "w".)
  if (s.onset === 'soft') {
    low.frequency.setValueAtTime(lowBand * 0.55, s.t);
    low.frequency.exponentialRampToValueAtTime(lowBand, s.t + Math.min(0.07, s.dur * 0.5));
  }
  for (const [type, level] of [['sawtooth', 1], ['triangle', 0.5 - 0.4 * s.harsh]] as [OscillatorType, number][]) {
    const osc = c.ac.createOscillator();
    osc.type = type;
    glide(osc.frequency, s);
    wobble(c, { rate: 5.5 + 4 * s.shake, depth: s.f0 * (0.012 + 0.035 * s.shake), t: s.t + 0.04, until: end, to: osc.frequency });
    const src = gain(c, level, low);
    src.connect(high);
    src.connect(chest);
    osc.connect(src);
    osc.start(s.t);
    osc.stop(end);
  }
  hiss(c, s);
}

/** B: whistle. A clear note that bends into each syllable, with a little breath in it. An octave above the voice. */
function whistle(c: Ctx, s: Sung): void {
  const end = s.t + s.dur + 0.06;
  const body = shape(c, s, 0.22 * s.gain);
  const up = 2;
  const bendFrom = s.vowel === 'i' || s.vowel === 'e' ? 0.86 : 1.1;
  const voices: [OscillatorType, number, number][] = [['sine', 1, 1], ['triangle', 0.16 * s.bright, 1]];
  // (A rough edge: a second note close beside the first, so they beat.)
  if (s.harsh > 0) voices.push(['sine', 0.6 * s.harsh, 1.07]);
  for (const [type, level, times] of voices) {
    const osc = c.ac.createOscillator();
    osc.type = type;
    const p = osc.frequency;
    const settle = s.t + Math.min(0.06, s.dur * 0.4);
    p.setValueAtTime(s.f0 * up * times * (s.onset === 'hard' ? bendFrom * (bendFrom > 1 ? 1.1 : 0.92) : bendFrom), s.t);
    p.exponentialRampToValueAtTime(s.f0 * up * times, settle);
    p.exponentialRampToValueAtTime(s.f1 * up * times, s.t + s.dur);
    wobble(c, { rate: 6 + 4 * s.shake, depth: s.f0 * up * (0.008 + 0.03 * s.shake), t: s.t + 0.04, until: end, to: p });
    osc.connect(gain(c, level, body));
    osc.start(s.t);
    osc.stop(end);
  }
  // Breath: hiss around the note itself.
  burst(c, { t: s.t, dur: s.dur, peak: 0.07 * s.gain * (1 + s.shake + s.harsh) * Math.sqrt(s.bright), type: 'bandpass', f: s.f0 * up, q: 5, attack: 0.02 });
  if (s.onset === 'hard') burst(c, { t: s.t, dur: 0.03, peak: 0.06 * s.gain, type: 'bandpass', f: s.f0 * up * 2, q: 2 });
  hiss(c, s);
}

/** C: thumb piano. Each syllable is a struck note that rings; a rise or a fall is two or three notes. */
function pluck(c: Ctx, s: Sung): void {
  // (Soft, a tremble flutters the ring.)
  const to = s.shake > 0 ? gain(c, 1, c.out) : c.out;
  if (s.shake > 0 && 'gain' in to) wobble(c, { rate: 12, depth: 0.5 * s.shake, t: s.t, until: s.t + s.dur + 0.6, to: (to as GainNode).gain });
  const ring = Math.max(0.14, s.dur * 1.6);
  const strike = (t: number, f: number, level: number, f1?: number): void => {
    const peak = 0.28 * s.gain * level * (s.onset === 'soft' ? 0.85 : 1);
    ping(c, { f, f1, t, peak, ring, to });
    ping(c, { f: f * 2, t, peak: peak * 0.22, ring: ring * 0.45, to });
    ping(c, { f: f * 5.4, t, peak: peak * 0.1 * s.bright * (1 + s.harsh), ring: 0.05, to });
    if (s.onset === 'hard' || s.harsh > 0) burst(c, { t, dur: 0.008, peak: 0.07 * s.gain * (1 + s.harsh), type: 'bandpass', f: 3200 * Math.sqrt(s.bright), q: 1, to });
  };
  const ratio = s.f1 / s.f0;
  if (ratio > 1.12) {
    strike(s.t, s.f0, 1);
    strike(s.t + s.dur * 0.5, s.f1, 0.9);
  } else if (ratio < 0.8) {
    strike(s.t, s.f0, 1);
    strike(s.t + s.dur * 0.35, Math.sqrt(s.f0 * s.f1), 0.8);
    strike(s.t + s.dur * 0.7, s.f1, 0.65);
  } else {
    strike(s.t, s.f0, 1, s.f1);
  }
  hiss(c, s);
}
