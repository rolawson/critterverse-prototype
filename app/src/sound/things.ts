// Sounds (SN): the room's things. What a thing does (the doll's squeak), what it gives off all the time (the fountain,
// the jambox's tune), a thing landing (made from what it is made of and how hard it landed), and the one alert so far.
// Version A of the squeak and of the tune is the sound the game makes today, number for number (view/main.ts).

import type { Clock, Ctx } from './kit.ts';
import { burst, filter, gain, ping, tone, wobble } from './kit.ts';

// --- The doll's squeak ----------------------------------------------------------------------------------------

export function squeak(c: Ctx): number {
  const { ac, t } = c;
  const L = c.k.length;
  const P = c.k.pitch;
  if (c.version === 'A') {
    // As in the game: a short rising chirp.
    const osc = ac.createOscillator();
    const env = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(900 * P, t);
    osc.frequency.exponentialRampToValueAtTime(1700 * P, t + 0.08 * L);
    osc.frequency.exponentialRampToValueAtTime(1200 * P, t + 0.16 * L);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(0.12, t + 0.02 * L);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.2 * L);
    osc.connect(env).connect(dull(c, c.out));
    osc.start(t);
    osc.stop(t + 0.22 * L);
    return 0.22 * L;
  }
  if (c.version === 'B') {
    // Squeeze and let go: the air out, a breath, the air back in.
    const out = filter(c, 'lowpass', 5200 * c.k.bright, 0.5, c.out);
    for (const type of ['triangle', 'sine'] as OscillatorType[]) {
      tone(c, { type, f0: 650 * P, f1: 1350 * P, t, dur: 0.11 * L, peak: 0.1, attack: 0.012, to: out });
      tone(c, { type, f0: 1300 * P, f1: 780 * P, t: t + 0.16 * L, dur: 0.15 * L, peak: 0.07, attack: 0.02, to: out });
    }
    burst(c, { t, dur: 0.3 * L, peak: 0.02, type: 'bandpass', f: 2500 * c.k.bright, q: 1, attack: 0.03 });
    return 0.33 * L;
  }
  // Low and round: a toy's honk more than a squeak.
  const out = filter(c, 'lowpass', 1800 * c.k.bright, 1, c.out);
  const osc = ac.createOscillator();
  const env = gain(c, 0.0001, out);
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(480 * P, t);
  osc.frequency.exponentialRampToValueAtTime(800 * P, t + 0.09 * L);
  osc.frequency.exponentialRampToValueAtTime(590 * P, t + 0.26 * L);
  wobble(c, { rate: 28, depth: 14 * P, t, until: t + 0.3 * L, to: osc.frequency });
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(0.24, t + 0.025 * L);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.28 * L);
  osc.connect(env);
  osc.start(t);
  osc.stop(t + 0.3 * L);
  return 0.3 * L;
}

/** The brightness slider turned down dulls a sound that has no filter of its own; at the middle and above it changes nothing. */
function dull(c: Ctx, to: AudioNode): AudioNode {
  if (c.k.bright >= 1) return to;
  return filter(c, 'lowpass', 20000 * c.k.bright ** 2, 0, to);
}

// --- The jambox's tune ----------------------------------------------------------------------------------------

/** The notes (Hz) and how long each lasts (seconds): the game's own tune. */
export const TUNE: [number, number][] = [
  [523.25, 0.3], [659.25, 0.3], [783.99, 0.3], [659.25, 0.3], [698.46, 0.45], [587.33, 0.3], [523.25, 0.6],
  [392.0, 0.3], [440.0, 0.3], [523.25, 0.3], [587.33, 0.3], [659.25, 0.6], [523.25, 0.6],
];

export function tune(c: Ctx, clock: Clock): void {
  const out = c.version === 'A' ? dull(c, c.out) : c.version === 'C' ? filter(c, 'lowpass', 1400 * c.k.bright, 0.5, c.out) : c.out;
  const phrase = (): number => TUNE.reduce((a, [, len]) => a + len, 0) * c.k.length;
  clock.every(phrase, (start) => {
    let t = start;
    for (const [hz, sec] of TUNE) {
      const f = hz * c.k.pitch;
      const len = sec * c.k.length;
      if (c.version === 'A') {
        // As in the game: a soft square note.
        const osc = c.ac.createOscillator();
        const env = c.ac.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(f, t);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.exponentialRampToValueAtTime(0.035, t + 0.02);
        env.gain.exponentialRampToValueAtTime(0.0001, t + len * 0.9);
        osc.connect(env).connect(out);
        osc.start(t);
        osc.stop(t + len);
        c.keep(osc);
      } else if (c.version === 'B') {
        // Music box: a struck comb, an octave up, ringing past the next note.
        ping(c, { f: f * 2, t, peak: 0.06, ring: 0.9, to: out });
        ping(c, { f: f * 2 * 3.01, t, peak: 0.012 * c.k.bright, ring: 0.25, to: out });
        burst(c, { t, dur: 0.004, peak: 0.015 * c.k.bright, type: 'highpass', f: 4000, q: 0.5, to: out });
      } else {
        // Soft organ: a held, rounded note with a quiet octave under it.
        for (const [type, times, peak] of [['triangle', 1, 0.045], ['triangle', 1.003, 0.025], ['sine', 0.5, 0.025]] as [OscillatorType, number, number][]) {
          c.keep(tone(c, { type, f0: f * times, t, dur: len * 1.05, peak, attack: 0.05, to: out }));
        }
      }
      t += len;
    }
  });
}

// --- The fountain ---------------------------------------------------------------------------------------------

/** The water's steady bed, and the drips over it: how many a second, between which pitches, how far each chirps up. */
const WATER = {
  A: { bed: 'bandpass', f: 1700, q: 0.8, floor: 600, level: 0.05, rate: 7, lo: 700, hi: 1500, rise: 1.8, drip: 0.045, dripLevel: 0.05 },
  B: { bed: 'lowpass', f: 750, q: 0.5, floor: 120, level: 0.075, rate: 11, lo: 260, hi: 520, rise: 1.6, drip: 0.07, dripLevel: 0.075 },
  C: { bed: 'bandpass', f: 4200, q: 0.4, floor: 2200, level: 0.04, rate: 2.5, lo: 1500, hi: 2600, rise: 1.5, drip: 0.035, dripLevel: 0.025 },
} as const;

export function fountain(c: Ctx, clock: Clock): void {
  const w = WATER[c.version];
  const P = c.k.pitch;
  const out = filter(c, 'lowpass', 9000 * c.k.bright, 0.3, c.out);
  // The bed: hiss through the shape of the water, swelling and easing slowly.
  const bed = gain(c, w.level, out);
  wobble(c, { rate: 0.23, depth: w.level * 0.25, t: c.t, until: c.t + 36000, to: bed.gain });
  const src = c.ac.createBufferSource();
  src.buffer = c.noise;
  src.loop = true;
  src.connect(filter(c, w.bed, w.f * P * Math.sqrt(c.k.bright), w.q, filter(c, 'highpass', w.floor * P, 0.5, bed)));
  src.start(c.t);
  c.keep(src);
  // The drips: each a tiny note chirping up, at uneven moments. (The length slider is the pace: longer is slower.)
  const gap = (): number => (-Math.log(1 - c.rand() * 0.98) / w.rate) * c.k.length;
  clock.every(gap, (t) => {
    const f = (w.lo + c.rand() * (w.hi - w.lo)) * P;
    tone(c, { type: 'sine', f0: f, f1: f * w.rise, t, dur: w.drip, peak: w.dripLevel * (0.5 + 0.5 * c.rand()), attack: 0.004, to: out });
  });
}

// --- A thing landing ------------------------------------------------------------------------------------------

export type Material = 'wood' | 'cloth' | 'ceramic' | 'rubber' | 'metal' | 'food' | 'leaf';

/**
 * What a material sounds like, struck. A new thing only has to say what it is made of.
 * - `f` and `rings`: the notes it rings at (each a multiple of `f`, a level, and how long it rings, in seconds).
 * - `slap`: the hiss of the touch itself.
 * - `thump`: a low thud that falls in pitch (soft and bouncy things).
 * - `taps`: what comes after: a rattle as it settles, or bounces (each a wait in seconds and a level).
 */
interface Struck {
  f: number;
  rings: [number, number, number][];
  /** (`attack`: how long the hiss takes to come up, for a rustle; a knock's is at once.) */
  slap: { type: BiquadFilterType; f: number; q: number; dur: number; level: number; attack?: number };
  thump?: { f0: number; f1: number; dur: number; level: number };
  taps: [number, number][];
  /** A thing with nothing ringing in it: the soft note it gives in the tuned version, as a toy would (Hz). */
  tunedNote?: number;
  /** How much the felted version keeps of its hiss (0.4 when it doesn't say): a rustle has nothing else, so keeps it all. */
  felt?: number;
}
export const MATERIALS: Record<Material, Struck> = {
  wood: { f: 430, rings: [[1, 1, 0.085], [2.6, 0.5, 0.05], [4.3, 0.25, 0.03]], slap: { type: 'bandpass', f: 2600, q: 1.2, dur: 0.012, level: 0.5 }, taps: [[0.1, 0.3]] },
  cloth: { f: 180, rings: [], slap: { type: 'lowpass', f: 650, q: 0.5, dur: 0.08, level: 1.3 }, thump: { f0: 160, f1: 90, dur: 0.11, level: 1 }, taps: [] },
  ceramic: { f: 1180, rings: [[1, 1, 0.32], [2.32, 0.55, 0.2], [3.9, 0.3, 0.11], [5.45, 0.15, 0.06]], slap: { type: 'bandpass', f: 5200, q: 1, dur: 0.006, level: 0.35 }, taps: [[0.12, 0.4], [0.2, 0.2]] },
  rubber: { f: 300, rings: [[1, 0.25, 0.06]], slap: { type: 'bandpass', f: 1300, q: 0.9, dur: 0.02, level: 0.45 }, thump: { f0: 220, f1: 100, dur: 0.13, level: 1 }, taps: [[0.36, 0.6], [0.63, 0.36], [0.83, 0.2], [0.97, 0.1]] },
  // (SN part 3.) Metal: the iron cauldron, the fan bot, the ice box. A low, rounded clang that rings a while, quietly, and
  // a little settle; its rings are not whole multiples, as a pot's are not.
  metal: { f: 330, rings: [[1, 0.55, 0.45], [2.71, 0.3, 0.26], [5.15, 0.12, 0.12]], slap: { type: 'bandpass', f: 2200, q: 1, dur: 0.008, level: 0.25 }, thump: { f0: 140, f1: 95, dur: 0.07, level: 0.45 }, taps: [[0.09, 0.25]] },
  // Food (the loaf, the apple, the fruit): a soft squash, a low thud with a muffled push of air and nothing ringing.
  food: { f: 120, rings: [], slap: { type: 'lowpass', f: 480, q: 0.4, dur: 0.07, level: 1.1, attack: 0.008 }, thump: { f0: 125, f1: 72, dur: 0.09, level: 0.85 }, taps: [] },
  // A leaf, the picked flower: a light rustle, the air through it, settling twice; no knock at all.
  leaf: { f: 1, rings: [], slap: { type: 'bandpass', f: 1200, q: 0.7, dur: 0.11, level: 0.7, attack: 0.03 }, taps: [[0.12, 0.5], [0.22, 0.25]], tunedNote: 660, felt: 1 },
};

/** The notes the "tuned" version snaps a thing to: five to the octave, so a room of falling things never clashes. */
const TUNED = [0, 2, 4, 7, 9].flatMap((s) => [1, 2, 3, 4, 5, 6].map((oct) => 32.703 * 2 ** oct * 2 ** (s / 12)));
function nearestTuned(f: number): number {
  return TUNED.reduce((best, n) => (Math.abs(Math.log(n / f)) < Math.abs(Math.log(best / f)) ? n : best), TUNED[0]);
}

/** A thing of this material lands. `x.force` is how hard: 0 set down, 1 thrown. */
export function drop(c: Ctx, material: Material): number {
  const m = MATERIALS[material];
  const force = Math.min(1, Math.max(0, c.x.force ?? 0.5));
  const felted = c.version === 'B';
  const tuned = c.version === 'C';
  const P = c.k.pitch * (felted ? 0.84 : 1);
  const base = tuned ? nearestTuned(m.f * P) : m.f * P;
  const out = felted ? filter(c, 'lowpass', 2400 * c.k.bright, 0.3, c.out) : c.out;
  // Harder is louder, and brighter: the upper rings and the slap grow faster than the rest.
  const hard = 0.25 + 0.75 * force ** 1.3;
  // (A rustle is all hiss: dulled by its filters, never turned down to nothing by the brightness slider as well.)
  const allHiss = !m.rings.length && !m.thump;
  const edge = (0.4 + 0.9 * force) * (allHiss ? 1 : c.k.bright) * (felted ? (m.felt ?? 0.4) : 1);
  const hit = (t: number, level: number): void => {
    m.rings.forEach(([times, lvl, ring], i) => {
      // (Tuned: its rings are whole multiples, like a bar of a toy xylophone, and the lowest rings longer.)
      const f = base * (tuned ? i + 1 : times);
      const sec = ring * (felted ? 0.6 : tuned && i === 0 ? 1.6 : 1) * (0.6 + 0.4 * c.k.length);
      ping(c, { f, t, peak: 0.3 * level * lvl * (i === 0 ? 1 : edge), ring: sec, to: out });
    });
    if (m.thump) {
      const th = m.thump;
      const f0 = tuned ? nearestTuned(th.f0 * P) : th.f0 * P;
      ping(c, { f: f0, f1: f0 * (th.f1 / th.f0), t, peak: 0.34 * level * th.level, ring: th.dur * (felted ? 0.8 : 1), to: out, type: 'triangle' });
    }
    if (tuned && m.tunedNote) ping(c, { f: nearestTuned(m.tunedNote * P), t, peak: 0.12 * level, ring: 0.18 * (0.6 + 0.4 * c.k.length), to: out });
    burst(c, { t, dur: m.slap.dur, peak: 0.22 * level * m.slap.level * edge, type: m.slap.type, f: m.slap.f * P, q: m.slap.q, attack: m.slap.attack, to: out });
  };
  hit(c.t, hard);
  const tail = Math.max(m.thump?.dur ?? 0, m.slap.dur, ...m.rings.map((r) => r[2] * 1.6)) + 0.05;
  // What comes after: a bounce is higher, so longer in the air, the harder it landed.
  const air = c.k.length * (0.7 + 0.6 * force);
  let end = tail;
  for (const [wait, level] of m.taps) {
    hit(c.t + wait * air, hard * level);
    end = wait * air + tail;
  }
  return end;
}

// --- Alerts ---------------------------------------------------------------------------------------------------

/** A feeling at its worst. Unlike anything in the room, and never shrill. */
export function alertWorst(c: Ctx): number {
  const { t } = c;
  const L = c.k.length;
  const P = c.k.pitch;
  if (c.version === 'A') {
    // Two low wooden notes, the second a step lower: "uh-oh".
    [392, 329.63].forEach((f, i) => {
      const at = t + i * 0.3 * L;
      ping(c, { f: f * P, t: at, peak: 0.24, ring: 0.6 * L });
      ping(c, { f: f * P * 4, t: at, peak: 0.05 * c.k.bright, ring: 0.09 });
    });
    return 0.95 * L;
  }
  if (c.version === 'B') {
    // A heartbeat, twice. (Not too low: a phone's speaker has no bass.)
    const out = filter(c, 'lowpass', 520 * c.k.bright, 0.7, c.out);
    for (const beat of [0, 0.85 * L]) {
      ping(c, { f: 150 * P, f1: 95 * P, t: t + beat, peak: 0.36, ring: 0.14, to: out, type: 'triangle' });
      ping(c, { f: 135 * P, f1: 85 * P, t: t + beat + 0.2 * L, peak: 0.26, ring: 0.16, to: out, type: 'triangle' });
    }
    return 1.3 * L;
  }
  // A falling breath: a soft whistle sinking, with air in it.
  tone(c, { type: 'sine', f0: 880 * P, f1: 590 * P, t, dur: 0.75 * L, peak: 0.16, attack: 0.1 });
  burst(c, { t, dur: 0.75 * L, peak: 0.05 * c.k.bright, type: 'bandpass', f: 1200 * P, q: 2, attack: 0.12 });
  return 0.8 * L;
}
