// Sounds (SN): the small parts every sound is built from. No page, no simulation; a sound is told when to start and
// where to send itself, so the same code plays live and renders into a buffer for checking (engine.ts, `measure`).

import type { Extras, Knobs, Version } from './types.ts';
import { knob } from './types.ts';

/** The sliders as what a sound multiplies by: 1 is the sound as designed. */
export interface Mults {
  pitch: number;
  length: number;
  bright: number;
}
export function mults(k: Knobs): Mults {
  return {
    pitch: 2 ** ((knob(k.pitch) - 0.5) * 2),
    length: 2 ** ((knob(k.length) - 0.5) * 2),
    bright: 2 ** ((knob(k.bright) - 0.5) * 3),
  };
}
/** The loudness slider as a gain: 0 silent, 1 at the middle, about 3 at the top. */
export function loudness(k: Knobs): number {
  return (2 * knob(k.loud)) ** 1.6;
}

/** Calls `fn` with each time something is due, `gap()` seconds apart, for as long as the loop plays. */
export interface Clock {
  every(gap: () => number, fn: (t: number) => void): void;
}

/** What a sound is handed when it plays. */
export interface Ctx {
  ac: BaseAudioContext;
  /** Where it sends itself: already placed in the room and scaled by the loudness slider. */
  out: AudioNode;
  /** When it starts (audio time). */
  t: number;
  k: Mults;
  version: Version;
  x: Extras;
  /** Two seconds of hiss, to cut pieces from. */
  noise: AudioBuffer;
  rand: () => number;
  /** A source that runs until stopped (a loop's): the engine stops it when the loop stops. */
  keep(src: AudioScheduledSourceNode): void;
}

export type OneShot = (c: Ctx) => number;
export type Loop = (c: Ctx, clock: Clock) => void;
export type Recipe = { once: OneShot } | { loop: Loop };

/** A small repeatable random number maker. */
export function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** A number from a text: the same text, the same number. */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function noiseBuffer(ac: BaseAudioContext): AudioBuffer {
  const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * 2), ac.sampleRate);
  const data = buf.getChannelData(0);
  const rand = mulberry(20261127);
  for (let i = 0; i < data.length; i++) data[i] = rand() * 2 - 1;
  return buf;
}

const QUIET = 0.0001;

/** A filter, connected on to `to`. */
export function filter(c: Ctx, type: BiquadFilterType, f: number, q: number, to: AudioNode): BiquadFilterNode {
  const node = c.ac.createBiquadFilter();
  node.type = type;
  node.frequency.value = Math.min(20000, Math.max(20, f));
  node.Q.value = q;
  node.connect(to);
  return node;
}
export function gain(c: Ctx, value: number, to: AudioNode): GainNode {
  const node = c.ac.createGain();
  node.gain.value = value;
  node.connect(to);
  return node;
}

/**
 * A note that swells and fades: an oscillator gliding from `f0` to `f1` over `dur` seconds, up to `peak` in `attack`
 * seconds and gone by the end.
 */
export function tone(
  c: Ctx,
  o: { type: OscillatorType; f0: number; f1?: number; t: number; dur: number; peak: number; attack?: number; to?: AudioNode },
): OscillatorNode {
  const osc = c.ac.createOscillator();
  const env = c.ac.createGain();
  const attack = Math.min(o.attack ?? 0.01, o.dur * 0.5);
  osc.type = o.type;
  osc.frequency.setValueAtTime(o.f0, o.t);
  if (o.f1 !== undefined && o.f1 !== o.f0) osc.frequency.exponentialRampToValueAtTime(o.f1, o.t + o.dur);
  env.gain.setValueAtTime(QUIET, o.t);
  env.gain.exponentialRampToValueAtTime(Math.max(QUIET, o.peak), o.t + attack);
  env.gain.exponentialRampToValueAtTime(QUIET, o.t + o.dur);
  osc.connect(env).connect(o.to ?? c.out);
  osc.start(o.t);
  osc.stop(o.t + o.dur + 0.02);
  return osc;
}

/** A struck note: a sine at full strength at once, ringing away over `ring` seconds. */
export function ping(c: Ctx, o: { f: number; f1?: number; t: number; peak: number; ring: number; to?: AudioNode; type?: OscillatorType }): void {
  const osc = c.ac.createOscillator();
  const env = c.ac.createGain();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.f, o.t);
  if (o.f1 !== undefined && o.f1 !== o.f) osc.frequency.exponentialRampToValueAtTime(o.f1, o.t + o.ring);
  env.gain.setValueAtTime(QUIET, o.t);
  env.gain.linearRampToValueAtTime(Math.max(QUIET, o.peak), o.t + 0.003);
  env.gain.exponentialRampToValueAtTime(QUIET, o.t + Math.max(0.01, o.ring));
  osc.connect(env).connect(o.to ?? c.out);
  osc.start(o.t);
  osc.stop(o.t + o.ring + 0.02);
}

/** A short piece of hiss through a filter: a tick, a slap, a breath. */
export function burst(
  c: Ctx,
  o: { t: number; dur: number; peak: number; type: BiquadFilterType; f: number; q: number; attack?: number; to?: AudioNode },
): void {
  const src = c.ac.createBufferSource();
  const env = c.ac.createGain();
  src.buffer = c.noise;
  const attack = Math.min(o.attack ?? 0.002, o.dur * 0.5);
  env.gain.setValueAtTime(QUIET, o.t);
  env.gain.linearRampToValueAtTime(Math.max(QUIET, o.peak), o.t + attack);
  env.gain.exponentialRampToValueAtTime(QUIET, o.t + o.dur);
  env.connect(o.to ?? c.out);
  src.connect(filter(c, o.type, o.f, o.q, env));
  src.start(o.t, c.rand() * (1.9 - Math.min(1.5, o.dur)), o.dur + 0.05);
}

/** A slow wobble added to a number (a pitch, a loudness): `rate` times a second, `depth` each way. */
export function wobble(c: Ctx, o: { rate: number; depth: number; t: number; until: number; to: AudioParam }): void {
  const lfo = c.ac.createOscillator();
  const amount = c.ac.createGain();
  lfo.frequency.value = o.rate;
  amount.gain.value = o.depth;
  lfo.connect(amount).connect(o.to);
  lfo.start(o.t);
  lfo.stop(o.until);
}
