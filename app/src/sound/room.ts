// Sounds (SN part 3: finish SN "excluding Critter sounds"): what the room's things do when they are used,
// and what they give off all the time. Like the squeak and the fountain (things.ts), every one is made on the spot from
// numbers. The picks so far went lower, duller and quieter, so these are soft, rounded and short: struck sines and
// filtered hiss, no square or saw waves, nothing above a few thousand Hz that is not quiet, and none louder than a thing
// landing. A loop is built to run for an hour: its notes come at uneven moments, its hums never restart, and its hiss is
// two lengths of noise that drift against each other, so no stretch repeats that an ear could catch.

import type { Clock, Ctx } from './kit.ts';
import { burst, filter, gain, ping, tone, wobble } from './kit.ts';

/** A long time, for a loop's sources that run until the loop stops (the engine stops them). */
const FOREVER = 36000;

/** The brightness slider as a top: at the middle the sound as made, turned down duller. */
function top(c: Ctx, hz: number, to: AudioNode = c.out): AudioNode {
  return filter(c, 'lowpass', hz * c.k.bright, 0.3, to);
}

/** A soft knock: a low struck note with a short dull tap of air on it. */
function knock(c: Ctx, o: { f: number; t: number; peak: number; ring: number; to: AudioNode; air?: number }): void {
  ping(c, { f: o.f, f1: o.f * 0.8, t: o.t, peak: o.peak, ring: o.ring, to: o.to, type: 'triangle' });
  burst(c, { t: o.t, dur: 0.02, peak: o.peak * (o.air ?? 0.4), type: 'bandpass', f: o.f * 4, q: 0.8, to: o.to });
}

// --- The jack-in-the-box ----------------------------------------------------------------------------------------

/** It pops: the lid flies back and the jack springs up and wobbles on its spring. */
export function jackPop(c: Ctx): number {
  const { t } = c;
  const L = c.k.length;
  const P = c.k.pitch;
  const out = top(c, 3200);
  if (c.version === 'A') {
    // Spring and pop: a round pop, then the spring's boing, wobbling down.
    tone(c, { type: 'sine', f0: 420 * P, f1: 170 * P, t, dur: 0.07, peak: 0.12, attack: 0.004, to: out });
    burst(c, { t, dur: 0.03, peak: 0.04, type: 'lowpass', f: 900 * P, q: 0.5, to: out });
    const osc = tone(c, { type: 'triangle', f0: 240 * P, f1: 300 * P, t: t + 0.05, dur: 0.5 * L, peak: 0.075, attack: 0.02, to: out });
    wobble(c, { rate: 9, depth: 28 * P, t: t + 0.05, until: t + 0.05 + 0.5 * L, to: osc.frequency });
    return 0.06 + 0.5 * L;
  }
  if (c.version === 'B') {
    // A cork: one soft, hollow pop, and the lid's knock as it falls back.
    tone(c, { type: 'sine', f0: 620 * P, f1: 210 * P, t, dur: 0.09, peak: 0.1, attack: 0.003, to: out });
    burst(c, { t, dur: 0.05, peak: 0.035, type: 'bandpass', f: 700 * P, q: 0.7, to: out });
    knock(c, { f: 260 * P, t: t + 0.16 * L, peak: 0.07, ring: 0.09, to: out });
    return 0.3 * L;
  }
  // The box's chime: the last two notes of its little tune, plucked, the second up a fourth, as it springs.
  ping(c, { f: 392 * P, t, peak: 0.055, ring: 0.35 * L, to: out });
  ping(c, { f: 523.25 * P, t: t + 0.12 * L, peak: 0.06, ring: 0.5 * L, to: out });
  ping(c, { f: 1046.5 * P, t: t + 0.12 * L, peak: 0.015 * c.k.bright, ring: 0.2, to: out });
  return 0.65 * L;
}

/** You shut it: the jack pushed down and the lid closed on it. */
export function jackShut(c: Ctx): number {
  const { t } = c;
  const L = c.k.length;
  const P = c.k.pitch;
  const out = top(c, 2600);
  if (c.version === 'A') {
    // A soft wooden clap of the lid.
    knock(c, { f: 300 * P, t, peak: 0.12, ring: 0.1 * L, to: out, air: 0.5 });
    return 0.15 * L;
  }
  if (c.version === 'B') {
    // Pressed down, then the latch: a low squash of the spring and a small click.
    tone(c, { type: 'sine', f0: 260 * P, f1: 180 * P, t, dur: 0.12 * L, peak: 0.06, attack: 0.03, to: out });
    knock(c, { f: 520 * P, t: t + 0.14 * L, peak: 0.06, ring: 0.04, to: out, air: 0.3 });
    return 0.22 * L;
  }
  // Felted: a dull thud, as if the box were lined.
  ping(c, { f: 150 * P, f1: 100 * P, t, peak: 0.1, ring: 0.12 * L, to: filter(c, 'lowpass', 700 * c.k.bright, 0.3, c.out), type: 'triangle' });
  return 0.15 * L;
}

// --- Switches: the lamp, the ice box --------------------------------------------------------------------------

/** The lava lamp switched on or off. */
export function lampSwitch(c: Ctx): number {
  const { t } = c;
  const L = c.k.length;
  const P = c.k.pitch;
  const out = top(c, 2400);
  if (c.version === 'A') {
    // A soft click, and the glow's warm note swelling up under it.
    knock(c, { f: 700 * P, t, peak: 0.05, ring: 0.025, to: out, air: 0.3 });
    tone(c, { type: 'sine', f0: 196 * P, f1: 247 * P, t: t + 0.02, dur: 0.45 * L, peak: 0.06, attack: 0.15 * L, to: out });
    return 0.5 * L;
  }
  if (c.version === 'B') {
    // Two soft notes, a step apart, like a little bell in the lamp's foot.
    ping(c, { f: 440 * P, t, peak: 0.075, ring: 0.25 * L, to: out });
    ping(c, { f: 494 * P, t: t + 0.09 * L, peak: 0.065, ring: 0.3 * L, to: out });
    return 0.42 * L;
  }
  // A blob let go in the glass: one round bubble rising.
  tone(c, { type: 'sine', f0: 230 * P, f1: 420 * P, t, dur: 0.16 * L, peak: 0.1, attack: 0.02, to: out });
  return 0.18 * L;
}

/** The ice box switched on or off: its switch, and the cold coming on (or going). */
export function iceboxSwitch(c: Ctx): number {
  const { t } = c;
  const L = c.k.length;
  const P = c.k.pitch;
  const out = top(c, 2000);
  if (c.version === 'A') {
    // A low clunk, and its hum starting and dying away.
    knock(c, { f: 180 * P, t, peak: 0.1, ring: 0.08, to: out, air: 0.35 });
    tone(c, { type: 'sine', f0: 98 * P, f1: 110 * P, t: t + 0.04, dur: 0.6 * L, peak: 0.05, attack: 0.2 * L, to: out });
    tone(c, { type: 'sine', f0: 196 * P, f1: 220 * P, t: t + 0.04, dur: 0.6 * L, peak: 0.025, attack: 0.2 * L, to: out });
    return 0.66 * L;
  }
  if (c.version === 'B') {
    // The lid's seal: a soft suck of air and a latch.
    burst(c, { t, dur: 0.16 * L, peak: 0.035, type: 'bandpass', f: 800 * P, q: 0.8, attack: 0.05, to: out });
    knock(c, { f: 400 * P, t: t + 0.15 * L, peak: 0.07, ring: 0.05, to: out, air: 0.3 });
    return 0.24 * L;
  }
  // A cold glint: two high, quiet, glassy notes falling, under a low one.
  ping(c, { f: 262 * P, t, peak: 0.07, ring: 0.4 * L, to: out });
  ping(c, { f: 784 * P, t: t + 0.03, peak: 0.03 * c.k.bright, ring: 0.3 * L, to: out });
  ping(c, { f: 659 * P, t: t + 0.13 * L, peak: 0.025 * c.k.bright, ring: 0.35 * L, to: out });
  return 0.5 * L;
}

// --- The bread box ------------------------------------------------------------------------------------------------

/** The bread box gives a loaf: it slides out of the slot and settles. */
export function breadGive(c: Ctx): number {
  const { t } = c;
  const L = c.k.length;
  const P = c.k.pitch;
  const out = top(c, 2200);
  if (c.version === 'A') {
    // Slide and settle: a soft shuffle out of the slot, and the loaf's soft landing.
    burst(c, { t, dur: 0.22 * L, peak: 0.03, type: 'bandpass', f: 700 * P, q: 0.6, attack: 0.08 * L, to: out });
    ping(c, { f: 130 * P, f1: 80 * P, t: t + 0.22 * L, peak: 0.11, ring: 0.09, to: out, type: 'triangle' });
    return 0.33 * L;
  }
  if (c.version === 'B') {
    // A spring in the box pushes it up: a low boing and a soft pat.
    const osc = tone(c, { type: 'triangle', f0: 160 * P, f1: 210 * P, t, dur: 0.2 * L, peak: 0.07, attack: 0.02, to: out });
    wobble(c, { rate: 12, depth: 14 * P, t, until: t + 0.2 * L, to: osc.frequency });
    ping(c, { f: 140 * P, f1: 90 * P, t: t + 0.2 * L, peak: 0.08, ring: 0.08, to: out, type: 'triangle' });
    return 0.3 * L;
  }
  // Ready: one low, soft bell, as from a kitchen.
  ping(c, { f: 587 * P, t, peak: 0.06, ring: 0.6 * L, to: out });
  ping(c, { f: 587 * P * 2.76, t, peak: 0.008 * c.k.bright, ring: 0.2, to: out });
  return 0.62 * L;
}

// --- The torch --------------------------------------------------------------------------------------------------

/** The torch lit (or a flame catching from it): the fire taking hold. */
export function torchLight(c: Ctx): number {
  const { t } = c;
  const L = c.k.length;
  const P = c.k.pitch;
  if (c.version === 'A') {
    // A soft whoomph: air drawn in and the flame rising, low and round.
    const out = filter(c, 'lowpass', 900 * P * c.k.bright, 0.6, c.out);
    burst(c, { t, dur: 0.5 * L, peak: 0.12, type: 'lowpass', f: 500 * P, q: 0.4, attack: 0.12 * L, to: out });
    tone(c, { type: 'sine', f0: 90 * P, f1: 130 * P, t, dur: 0.35 * L, peak: 0.04, attack: 0.1 * L, to: out });
    return 0.55 * L;
  }
  if (c.version === 'B') {
    // A match struck: a quiet short scratch, then a small flame.
    const out = top(c, 2400);
    burst(c, { t, dur: 0.07 * L, peak: 0.03, type: 'bandpass', f: 1600 * P, q: 0.9, attack: 0.01, to: out });
    burst(c, { t: t + 0.08 * L, dur: 0.32 * L, peak: 0.07, type: 'lowpass', f: 650 * P, q: 0.4, attack: 0.06 * L, to: out });
    return 0.42 * L;
  }
  // A puff: one short breath of flame, and a crackle.
  const out = top(c, 1800);
  burst(c, { t, dur: 0.18 * L, peak: 0.09, type: 'lowpass', f: 700 * P, q: 0.4, attack: 0.03, to: out });
  burst(c, { t: t + 0.15 * L, dur: 0.012, peak: 0.03, type: 'bandpass', f: 1300 * P, q: 1, to: out });
  return 0.22 * L;
}

// --- The trampoline, the slide ------------------------------------------------------------------------------------

/** A bounce on the trampoline. */
export function bounce(c: Ctx): number {
  const { t } = c;
  const L = c.k.length;
  const P = c.k.pitch;
  const out = top(c, 2000);
  if (c.version === 'A') {
    // The sheet's boing: a low note that stretches up and comes back.
    const osc = c.ac.createOscillator();
    const env = gain(c, 0.0001, out);
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(120 * P, t);
    osc.frequency.exponentialRampToValueAtTime(210 * P, t + 0.08 * L);
    osc.frequency.exponentialRampToValueAtTime(150 * P, t + 0.3 * L);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(0.105, t + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.32 * L);
    osc.connect(env);
    osc.start(t);
    osc.stop(t + 0.34 * L);
    return 0.34 * L;
  }
  if (c.version === 'B') {
    // A drum: a low soft thump of the sheet, with a breath of air.
    ping(c, { f: 110 * P, f1: 70 * P, t, peak: 0.11, ring: 0.18 * L, to: out, type: 'triangle' });
    burst(c, { t, dur: 0.06, peak: 0.03, type: 'lowpass', f: 500 * P, q: 0.4, to: out });
    return 0.2 * L;
  }
  // Its springs: a thump and the springs' soft ring round the frame.
  ping(c, { f: 130 * P, f1: 90 * P, t, peak: 0.1, ring: 0.12 * L, to: out, type: 'triangle' });
  for (const [f, at] of [[660, 0.01], [740, 0.03], [622, 0.05]] as [number, number][]) {
    ping(c, { f: f * P, t: t + at, peak: 0.016 * c.k.bright, ring: 0.3 * L, to: out });
  }
  return 0.36 * L;
}

/** A critter going down the Hearth's slide. */
export function slide(c: Ctx): number {
  const { t } = c;
  const L = c.k.length;
  const P = c.k.pitch;
  const dur = 0.9 * L;
  if (c.version === 'A') {
    // A whoosh: air rushing, its pitch falling as it goes, and a soft bump at the foot.
    const out = top(c, 1800);
    const src = c.ac.createBufferSource();
    src.buffer = c.noise;
    const bp = c.ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.7;
    bp.frequency.setValueAtTime(1100 * P, t);
    bp.frequency.exponentialRampToValueAtTime(380 * P, t + dur);
    const env = gain(c, 0.0001, out);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(0.075, t + dur * 0.3);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(env);
    src.start(t, c.rand() * 0.8, dur + 0.05);
    ping(c, { f: 120 * P, f1: 80 * P, t: t + dur * 0.92, peak: 0.07, ring: 0.09, to: out, type: 'triangle' });
    return dur + 0.1;
  }
  if (c.version === 'B') {
    // Down the planks: a low rumble over the boards, each joint a soft bump, quicker as it goes.
    const out = top(c, 1200);
    burst(c, { t, dur, peak: 0.035, type: 'lowpass', f: 320 * P, q: 0.4, attack: 0.1 * L, to: out });
    let at = 0;
    for (let i = 0; i < 6; i++) {
      at += 0.17 * L * (1 - i * 0.09);
      ping(c, { f: 150 * P, f1: 110 * P, t: t + at, peak: 0.05, ring: 0.05, to: out, type: 'triangle' });
    }
    return dur + 0.05;
  }
  // A soft glide: one low round note sinking, with a little air in it.
  const out = top(c, 1500);
  tone(c, { type: 'sine', f0: 392 * P, f1: 220 * P, t, dur, peak: 0.05, attack: 0.12 * L, to: out });
  burst(c, { t, dur, peak: 0.02, type: 'bandpass', f: 900 * P, q: 0.8, attack: 0.2 * L, to: out });
  return dur + 0.02;
}

// --- Drinking from the urn ----------------------------------------------------------------------------------------

/** Water drunk from the urn: a few swallows. */
export function drink(c: Ctx): number {
  const { t } = c;
  const L = c.k.length;
  const P = c.k.pitch;
  const out = top(c, 1800);
  if (c.version === 'A') {
    // Gulps: three soft, low bloops, each a touch lower.
    [0, 0.22, 0.44].forEach((at, i) => {
      tone(c, { type: 'sine', f0: (330 - i * 25) * P, f1: (190 - i * 15) * P, t: t + at * L, dur: 0.08, peak: 0.09, attack: 0.008, to: out });
    });
    return 0.55 * L;
  }
  if (c.version === 'B') {
    // Lapping: small, quick wet touches at the water.
    for (let i = 0; i < 5; i++) {
      const at = t + i * 0.13 * L + c.rand() * 0.02;
      tone(c, { type: 'sine', f0: (520 + c.rand() * 60) * P, f1: 340 * P, t: at, dur: 0.04, peak: 0.05, attack: 0.004, to: out });
      burst(c, { t: at, dur: 0.03, peak: 0.012, type: 'bandpass', f: 1200 * P, q: 1, to: out });
    }
    return 0.7 * L;
  }
  // A sip: a soft breath drawn in, and one swallow.
  burst(c, { t, dur: 0.22 * L, peak: 0.025, type: 'bandpass', f: 900 * P, q: 1, attack: 0.1 * L, to: out });
  tone(c, { type: 'sine', f0: 280 * P, f1: 170 * P, t: t + 0.3 * L, dur: 0.1, peak: 0.09, attack: 0.01, to: out });
  return 0.45 * L;
}

// --- Loops: what things give off all the time ---------------------------------------------------------------------

/**
 * A bed of hiss that never repeats where an ear could catch it: two stretches of the noise, of different lengths and
 * played at slightly different speeds, so the pair only lines up again after many minutes. Into `to`, at `level`.
 */
function bed(c: Ctx, level: number, shape: (src: AudioNode) => void): GainNode {
  const g = c.ac.createGain();
  // (A slow fade in, so starting it is no click.)
  g.gain.setValueAtTime(0, c.t);
  g.gain.linearRampToValueAtTime(level, c.t + 0.6);
  shape(g);
  const spans: [number, number, number][] = [
    [0, 1.93, 1],
    [0.31, 1.67, 0.973],
  ];
  for (const [from, to, rate] of spans) {
    const src = c.ac.createBufferSource();
    src.buffer = c.noise;
    src.loop = true;
    src.loopStart = from;
    src.loopEnd = to;
    src.playbackRate.value = rate;
    const half = c.ac.createGain();
    half.gain.value = 0.7;
    src.connect(half).connect(g);
    src.start(c.t, from + c.rand() * (to - from));
    c.keep(src);
  }
  return g;
}

/** A hum that never restarts: steady oscillators, each wandering a little on its own slow wobble. */
function hum(c: Ctx, parts: [OscillatorType, number, number, number][], to: AudioNode): void {
  // (Each: its wave, its pitch (Hz), its level, and how slowly it wavers (times a second).)
  for (const [type, hz, level, rate] of parts) {
    const osc = c.ac.createOscillator();
    osc.type = type;
    osc.frequency.value = hz * c.k.pitch;
    const g = gain(c, level, to);
    // (Swelling and easing by a fifth of its level, and the pitch drifting by a hair, so it breathes.)
    wobble(c, { rate, depth: level * 0.2, t: c.t, until: c.t + FOREVER, to: g.gain });
    wobble(c, { rate: rate * 0.61, depth: hz * c.k.pitch * 0.003, t: c.t, until: c.t + FOREVER, to: osc.frequency });
    osc.connect(g);
    // (A slow fade in, so starting it is no click.)
    g.gain.setValueAtTime(0, c.t);
    g.gain.linearRampToValueAtTime(level, c.t + 0.6);
    osc.start(c.t);
    c.keep(osc);
  }
}

/** Waits that are uneven, `rate` times a second on average; the length slider is the pace (longer is slower). */
function uneven(c: Ctx, rate: number): () => number {
  return () => (-Math.log(1 - c.rand() * 0.98) / rate) * c.k.length;
}

/** Fire: the lit torch, and the fire under the cauldron in the Hearth's ring. */
export function fire(c: Ctx, clock: Clock): void {
  const P = c.k.pitch;
  const v = ({
    // Crackling: a soft rush of flame, with small crackles and now and then a pop.
    A: { bed: 0.05, bedHz: 600, crack: 3.5, crackLevel: 0.035, crackHz: 1500, pop: 0.25 },
    // A low roar: more of the rush, lower, and few crackles.
    B: { bed: 0.075, bedHz: 320, crack: 1.2, crackLevel: 0.02, crackHz: 1000, pop: 0.15 },
    // Embers: hardly any rush, and sparse soft ticks.
    C: { bed: 0.018, bedHz: 450, crack: 1.8, crackLevel: 0.028, crackHz: 1900, pop: 0 },
  } as const)[c.version];
  const out = top(c, 3000);
  const g = bed(c, v.bed, (n) => n.connect(filter(c, 'lowpass', v.bedHz * P * Math.sqrt(c.k.bright), 0.4, filter(c, 'highpass', 70, 0.5, out))));
  // (The flame's rush swells and eases, at two slow rates, so it is never the same twice.)
  wobble(c, { rate: 0.17, depth: v.bed * 0.3, t: c.t, until: c.t + FOREVER, to: g.gain });
  wobble(c, { rate: 0.41, depth: v.bed * 0.15, t: c.t, until: c.t + FOREVER, to: g.gain });
  clock.every(uneven(c, v.crack), (t) => {
    burst(c, { t, dur: 0.006 + c.rand() * 0.01, peak: v.crackLevel * (0.4 + 0.6 * c.rand()), type: 'bandpass', f: v.crackHz * P * (0.7 + 0.6 * c.rand()), q: 1.2, to: out });
    // (A pop: a soft, low knock of a log settling.)
    if (c.rand() < v.pop) ping(c, { f: (140 + c.rand() * 60) * P, f1: 90 * P, t: t + 0.01, peak: 0.04, ring: 0.06, to: out, type: 'triangle' });
  });
}

/** The cauldron bubbling while it is hot. */
export function cauldron(c: Ctx, clock: Clock): void {
  const P = c.k.pitch;
  const v = ({
    // Simmer: small bubbles, often, over a faint low seethe.
    A: { rate: 4, lo: 200, hi: 380, rise: 1.6, dur: 0.05, level: 0.045, bed: 0.012 },
    // Slow blub: fewer, bigger, lower bubbles, like porridge.
    B: { rate: 1.3, lo: 110, hi: 190, rise: 1.8, dur: 0.11, level: 0.07, bed: 0.008 },
    // A rolling boil, kept soft: many small bubbles at once, more seethe.
    C: { rate: 9, lo: 260, hi: 520, rise: 1.4, dur: 0.035, level: 0.028, bed: 0.022 },
  } as const)[c.version];
  const out = top(c, 2400);
  bed(c, v.bed, (n) => n.connect(filter(c, 'lowpass', 420 * P, 0.4, filter(c, 'highpass', 90, 0.5, out))));
  clock.every(uneven(c, v.rate), (t) => {
    const f = (v.lo + c.rand() * (v.hi - v.lo)) * P;
    tone(c, { type: 'sine', f0: f, f1: f * v.rise, t, dur: v.dur * (0.7 + 0.6 * c.rand()), peak: v.level * (0.5 + 0.5 * c.rand()), attack: 0.008, to: out });
  });
}

/** The fan bot's hum while its propellers turn. */
export function fanHum(c: Ctx, _clock: Clock): void {
  const out = top(c, 1600);
  if (c.version === 'A') {
    // A soft hum: a low round note and its octave, and the faint air off the blades.
    hum(c, [['sine', 147, 0.014, 0.13], ['sine', 294, 0.006, 0.19]], out);
    bed(c, 0.012, (n) => n.connect(filter(c, 'bandpass', 700 * c.k.pitch, 0.6, out)));
    return;
  }
  if (c.version === 'B') {
    // A breeze: mostly moving air, with only a breath of the motor.
    const g = bed(c, 0.04, (n) => n.connect(filter(c, 'lowpass', 900 * c.k.pitch, 0.4, filter(c, 'highpass', 150, 0.5, out))));
    wobble(c, { rate: 0.23, depth: 0.012, t: c.t, until: c.t + FOREVER, to: g.gain });
    hum(c, [['sine', 165, 0.012, 0.11]], out);
    return;
  }
  // A purr: two low notes a hair apart, so they beat slowly, like a cat.
  hum(c, [['triangle', 110, 0.012, 0.07], ['triangle', 110.9, 0.012, 0.09], ['sine', 220, 0.004, 0.15]], filter(c, 'lowpass', 700 * c.k.bright, 0.3, c.out));
}

/** The ice box's hum while it is on. */
export function iceboxHum(c: Ctx, clock: Clock): void {
  const out = top(c, 1200);
  if (c.version === 'A') {
    // A low hum, steady, the way a cold box hums.
    hum(c, [['sine', 110, 0.014, 0.05], ['sine', 220, 0.005, 0.08], ['sine', 330, 0.002, 0.11]], out);
    return;
  }
  if (c.version === 'B') {
    // The hum, quieter, and now and then a soft tick of the cold settling in its walls.
    hum(c, [['sine', 104, 0.013, 0.06], ['sine', 208, 0.005, 0.09]], out);
    clock.every(uneven(c, 0.18), (t) => ping(c, { f: 900 * c.k.pitch, t, peak: 0.012, ring: 0.05, to: out }));
    return;
  }
  // A deep drone: one low note with a slow breath of air through the vents.
  hum(c, [['sine', 98, 0.015, 0.04]], out);
  const g = bed(c, 0.01, (n) => n.connect(filter(c, 'lowpass', 400 * c.k.pitch, 0.4, out)));
  wobble(c, { rate: 0.09, depth: 0.006, t: c.t, until: c.t + FOREVER, to: g.gain });
}

// --- The gong (GF step B) ------------------------------------------------------------------------------------------

/**
 * The gong rung: a soft, low, warm bong. A padded mallet (a dull thump of air), a low round note that sinks a hair as it
 * rings, and a few quiet partials above it, a gong's uneven ones, dying away first so the warm low note is left.
 */
export function gong(c: Ctx): number {
  const { t } = c;
  const L = c.k.length;
  const P = c.k.pitch;
  const out = top(c, 1400);
  burst(c, { t, dur: 0.06, peak: 0.03, type: 'lowpass', f: 380 * P, q: 0.5, to: out });
  if (c.version === 'A') {
    // A warm bong: 98 Hz, its partials at a gong's ratios.
    ping(c, { f: 98 * P, f1: 94 * P, t, peak: 0.16, ring: 3.2 * L, to: out });
    ping(c, { f: 196.5 * P, f1: 191 * P, t, peak: 0.05, ring: 2.0 * L, to: out });
    ping(c, { f: 270 * P, t, peak: 0.03 * c.k.bright, ring: 1.3 * L, to: out });
    ping(c, { f: 529 * P, t, peak: 0.012 * c.k.bright, ring: 0.7 * L, to: out });
    return 3.2 * L;
  }
  if (c.version === 'B') {
    // Deeper and slower, with two notes a hair apart that beat as it rings (a big temple gong, far off).
    ping(c, { f: 73 * P, f1: 70 * P, t, peak: 0.15, ring: 4.2 * L, to: out });
    ping(c, { f: 73.8 * P, f1: 70.6 * P, t, peak: 0.08, ring: 4.0 * L, to: out });
    ping(c, { f: 160 * P, t, peak: 0.03 * c.k.bright, ring: 1.8 * L, to: out });
    return 4.2 * L;
  }
  // A bowl: rounder and a little higher, its overtone singing on softly.
  ping(c, { f: 131 * P, t, peak: 0.13, ring: 2.6 * L, to: out });
  tone(c, { type: 'sine', f0: 393 * P, t: t + 0.05, dur: 2.2 * L, peak: 0.02 * c.k.bright, attack: 0.3, to: out });
  return 2.6 * L;
}

// --- The sweet melon cracking (HT slice 2) ------------------------------------------------------------------------

/**
 * A whole melon let go cracks open where it lands: soft and quiet to start (the player tames it in the Sound fold). A muffled
 * thump of its weight, the rind giving with a short dull split, and its wedges settling. No high, bright crack.
 */
export function melonCrack(c: Ctx): number {
  const { t } = c;
  const L = c.k.length;
  const P = c.k.pitch;
  const out = top(c, 1800);
  if (c.version === 'A') {
    // A soft crack: the thump, then a few small dull splits close together.
    knock(c, { f: 130 * P, t, peak: 0.05, ring: 0.14 * L, to: out, air: 0.3 });
    for (const [dt, peak] of [[0.012, 0.016], [0.03, 0.011], [0.055, 0.007]] as const) burst(c, { t: t + dt * L, dur: 0.02, peak, type: 'bandpass', f: 1300 * P, q: 1.4, to: out });
    return 0.2 * L;
  }
  if (c.version === 'B') {
    // Split and settle: a hollow thock, then the wedges falling apart, two soft knocks.
    knock(c, { f: 210 * P, t, peak: 0.045, ring: 0.09 * L, to: out, air: 0.25 });
    burst(c, { t: t + 0.03, dur: 0.14 * L, peak: 0.008, type: 'bandpass', f: 900 * P, q: 0.7, attack: 0.02, to: out });
    knock(c, { f: 170 * P, t: t + 0.11 * L, peak: 0.02, ring: 0.06, to: out, air: 0.2 });
    knock(c, { f: 190 * P, t: t + 0.19 * L, peak: 0.014, ring: 0.05, to: out, air: 0.2 });
    return 0.28 * L;
  }
  // A juicy thud: low and round, a short wet squelch on it.
  ping(c, { f: 92 * P, f1: 70 * P, t, peak: 0.06, ring: 0.2 * L, to: out, type: 'triangle' });
  burst(c, { t: t + 0.01, dur: 0.09 * L, peak: 0.018, type: 'bandpass', f: 650 * P, q: 2.2, attack: 0.008, to: out });
  return 0.22 * L;
}

// --- The bees and the warb (HT slice 4) ---------------------------------------------------------------------------

/**
 * The bees' hum near the hive while bees are out: soft and low to start (the player tames it in the Sound fold). No saw: a
 * triangle's buzz is a quick flutter on its level, and the bees' coming and going a slow swell over it.
 */
export function beeHum(c: Ctx, clock: Clock): void {
  const out = top(c, 1400);
  const P = c.k.pitch;
  // (One bee's note: a soft triangle, its level fluttering quickly the way wings beat, wandering slowly in pitch.)
  const bee = (hz: number, level: number, beat: number, to: AudioNode): void => {
    const osc = c.ac.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = hz * P;
    const g = gain(c, 0, to);
    g.gain.setValueAtTime(0, c.t);
    g.gain.linearRampToValueAtTime(level, c.t + 0.8);
    wobble(c, { rate: beat, depth: level * 0.45, t: c.t, until: c.t + FOREVER, to: g.gain });
    wobble(c, { rate: 0.13 + beat * 0.003, depth: hz * P * 0.02, t: c.t, until: c.t + FOREVER, to: osc.frequency });
    osc.connect(g);
    osc.start(c.t);
    c.keep(osc);
  };
  if (c.version === 'A') {
    // A soft buzz: two bees a little apart, and a breath of air off their wings.
    bee(196, 0.008, 23, out);
    bee(233, 0.005, 27, out);
    bed(c, 0.006, (n) => n.connect(filter(c, 'bandpass', 420 * P, 1.2, out)));
    return;
  }
  if (c.version === 'B') {
    // A drowsy drone: lower and duller, swelling and easing as they come and go.
    const swell = gain(c, 1, filter(c, 'lowpass', 700 * c.k.bright, 0.4, c.out));
    wobble(c, { rate: 0.09, depth: 0.4, t: c.t, until: c.t + FOREVER, to: swell.gain });
    bee(147, 0.009, 19, swell);
    bee(165, 0.006, 21, swell);
    return;
  }
  // Now and then: one bee passing close, louder for a moment and away, over a faint hum of the rest.
  bee(208, 0.004, 25, out);
  clock.every(uneven(c, 0.12), (t) => tone(c, { type: 'triangle', f0: 220 * P, f1: 196 * P, t, dur: 1.6 * c.k.length, peak: 0.01, attack: 0.6, to: out }));
}

/**
 * The humming warb singing: a few quick, high, soft notes (a sweet little bird), quiet to start. Sines only, short, and
 * never as loud as a thing landing.
 */
export function warbSong(c: Ctx): number {
  const { t } = c;
  const L = c.k.length;
  const P = c.k.pitch;
  const out = top(c, 5200);
  if (c.version === 'A') {
    // Three rising chirps.
    [0, 0.13, 0.26].forEach((dt, i) => tone(c, { type: 'sine', f0: (2100 + i * 180) * P, f1: (2700 + i * 220) * P, t: t + dt * L, dur: 0.07, peak: 0.016, attack: 0.008, to: out }));
    return 0.4 * L;
  }
  if (c.version === 'B') {
    // A trill: two notes in turn, quickly, and a falling one to end.
    for (let i = 0; i < 6; i++) tone(c, { type: 'sine', f0: (i % 2 ? 2500 : 2900) * P, t: t + i * 0.055 * L, dur: 0.045, peak: 0.012, attack: 0.005, to: out });
    tone(c, { type: 'sine', f0: 2800 * P, f1: 1900 * P, t: t + 0.36 * L, dur: 0.16, peak: 0.014, attack: 0.01, to: out });
    return 0.55 * L;
  }
  // A soft whistle: two notes, up and down.
  tone(c, { type: 'sine', f0: 1800 * P, f1: 2400 * P, t, dur: 0.14 * L, peak: 0.015, attack: 0.02, to: out });
  tone(c, { type: 'sine', f0: 2300 * P, f1: 1700 * P, t: t + 0.2 * L, dur: 0.18 * L, peak: 0.013, attack: 0.02, to: out });
  return 0.45 * L;
}
