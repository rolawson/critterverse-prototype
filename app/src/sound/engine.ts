// Sounds (SN): the engine. It owns the browser's sound output, places each sound in the room (left or right, near
// or far), and runs the loops. The sounds themselves are in voice.ts and things.ts.

import type { Clock, Ctx } from './kit.ts';
import { loudness, mulberry, mults, noiseBuffer } from './kit.ts';
import { RECIPES } from './recipes.ts';
import type { Extras, Knobs, LoopHandle, Sound, Version, Where } from './types.ts';
import { DEFAULT_KNOBS, HERE } from './types.ts';

/** How far ahead a loop's notes are laid down, and how often it looks (seconds, milliseconds). */
const AHEAD_SEC = 0.3;
const LOOK_MS = 100;
/** A slider that changes the sound's make-up (pitch, length, brightness) restarts a loop, this long after the last move. */
const RESTART_MS = 150;

/**
 * Far is quieter and duller, as across a room: at the far side a sound is about a sixth as loud and has lost its top.
 */
function nearness(dist: number): { level: number; top: number } {
  const d = Math.min(1, Math.max(0, dist));
  return { level: 1 / (1 + 5 * d * d), top: 1800 + 16000 * (1 - d) ** 2 };
}

/** One sound's path to the output: its loudness slider, then where it is in the room. */
interface Path {
  input: GainNode;
  loud(k: Knobs, now: number): void;
  place(w: Where, now: number): void;
  close(now: number): void;
}
function path(ac: BaseAudioContext, to: AudioNode, k: Knobs, w: Where): Path {
  const input = ac.createGain();
  const air = ac.createBiquadFilter();
  const far = ac.createGain();
  air.type = 'lowpass';
  air.Q.value = 0;
  input.gain.value = loudness(k);
  const n = nearness(w.dist);
  air.frequency.value = n.top;
  input.connect(air).connect(far);
  // (An old browser without a left-right node: it plays in the middle.)
  const pan = typeof ac.createStereoPanner === 'function' ? ac.createStereoPanner() : null;
  // The left-right node plays a sound in the middle at 0.7 of its strength in each ear: make that up, so a sound
  // beside you in the middle is exactly as loud as it was made.
  const makeUp = pan ? Math.SQRT2 : 1;
  far.gain.value = n.level * makeUp;
  if (pan) {
    pan.pan.value = Math.min(1, Math.max(-1, w.pan));
    far.connect(pan).connect(to);
  } else {
    far.connect(to);
  }
  return {
    input,
    loud: (knobs, now) => input.gain.setTargetAtTime(loudness(knobs), now, 0.03),
    place: (where, now) => {
      const next = nearness(where.dist);
      air.frequency.setTargetAtTime(next.top, now, 0.05);
      far.gain.setTargetAtTime(next.level * makeUp, now, 0.05);
      pan?.pan.setTargetAtTime(Math.min(1, Math.max(-1, where.pan)), now, 0.05);
    },
    close: (now) => {
      input.gain.cancelScheduledValues(now);
      input.gain.setTargetAtTime(0, now, 0.02);
      setTimeout(() => (pan ?? far).disconnect(), 250);
    },
  };
}

/**
 * The last thing before the speaker: quiet sounds pass untouched (so "as in the game" is as in the game), and several
 * loud ones together are rounded off instead of crackling.
 */
function ceiling(ac: BaseAudioContext, to: AudioNode): AudioNode {
  const RANGE = 3;
  const KNEE = 0.6;
  const shaper = ac.createWaveShaper();
  const curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++) {
    const x = ((i / (curve.length - 1)) * 2 - 1) * RANGE;
    const a = Math.abs(x);
    curve[i] = Math.sign(x) * (a <= KNEE ? a : KNEE + (1 - KNEE) * Math.tanh((a - KNEE) / (1 - KNEE)));
  }
  shaper.curve = curve;
  const input = ac.createGain();
  input.gain.value = 1 / RANGE;
  input.connect(shaper).connect(to);
  return input;
}

let plays = 0;
function context(ac: BaseAudioContext, out: AudioNode, t: number, k: Knobs, version: Version, x: Extras, noise: AudioBuffer, seed: number, keep: Ctx['keep']): Ctx {
  return { ac, out, t, k: mults(k), version, x, noise, rand: mulberry(seed), keep };
}

/**
 * `asMedia`: ask an iPhone to play even with its ring switch off (iOS 17 on). Only for a page with no microphone: the
 * game listens too, and a page that says it only plays may lose its microphone.
 */
export function createSound(opts: { asMedia?: boolean } = {}): Sound {
  let ac: AudioContext | null = null;
  let master: AudioNode | null = null;
  let meter: AnalyserNode | null = null;
  let noise: AudioBuffer | null = null;
  let scope: Float32Array<ArrayBuffer> | null = null;
  /** Everything the page plays goes through this, so all of it can be turned down at once (`duck`). */
  let trim: GainNode | null = null;
  let trimTo = 1;
  /** Everything sounding now, each with how to silence it. */
  const sounding = new Set<() => void>();

  function unlock(): void {
    try {
      if (!ac) {
        // An iPhone's ring switch silences a page's sounds unless the page says it is playing something (iOS 17 on).
        const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
        try {
          if (session && opts.asMedia) session.type = 'playback';
        } catch {
          // Not allowed here: the ring switch decides.
        }
        ac = new AudioContext();
        meter = ac.createAnalyser();
        meter.fftSize = 512;
        scope = new Float32Array(meter.fftSize);
        meter.connect(ac.destination);
        trim = ac.createGain();
        trim.gain.value = trimTo;
        trim.connect(ceiling(ac, meter));
        master = trim;
        noise = noiseBuffer(ac);
      }
      if (ac.state === 'suspended') void ac.resume();
    } catch {
      // No sound in this browser.
    }
  }

  function play(id: string, version: Version, k: Knobs = DEFAULT_KNOBS, x: Extras = {}, w: Where = HERE): number {
    const recipe = RECIPES[id];
    if (!ac || !master || !noise || !recipe || !('once' in recipe)) return 0;
    try {
      const now = ac.currentTime;
      const p = path(ac, master, k, w);
      const lasts = recipe.once(context(ac, p.input, now + 0.03, k, version, x, noise, ++plays * 7919, () => {}));
      const hush = (): void => {
        if (!sounding.delete(hush)) return;
        window.clearTimeout(timer);
        p.close(ac!.currentTime);
      };
      const timer = window.setTimeout(hush, (lasts + 0.8) * 1000);
      sounding.add(hush);
      return lasts;
    } catch {
      return 0;
    }
  }

  function start(id: string, version: Version, k: Knobs = DEFAULT_KNOBS, x: Extras = {}, w: Where = HERE): LoopHandle | null {
    const recipe = RECIPES[id];
    if (!ac || !master || !noise || !recipe || !('loop' in recipe)) return null;
    const audio = ac;
    const to = master;
    const hiss = noise;
    let knobs = { ...k };
    let where = { ...w };
    let restart = 0;
    let stopped = false;
    /** The loop as it runs now: its path, its timers, and its sources that run until stopped. */
    let run: { p: Path; timers: number[]; kept: Set<AudioScheduledSourceNode> } | null = null;

    const begin = (): void => {
      const p = path(audio, to, knobs, where);
      const timers: number[] = [];
      const kept = new Set<AudioScheduledSourceNode>();
      const t0 = audio.currentTime + 0.03;
      const clock: Clock = {
        every: (gap, fn) => {
          let next = t0;
          const look = (): void => {
            // (A page in the background looks rarely: don't lay down what is already past.)
            if (next < audio.currentTime - 0.1) next = audio.currentTime + 0.02;
            while (next < audio.currentTime + AHEAD_SEC) {
              fn(next);
              next += Math.max(0.01, gap());
            }
          };
          look();
          timers.push(window.setInterval(look, LOOK_MS));
        },
      };
      const keep = (src: AudioScheduledSourceNode): void => {
        kept.add(src);
        src.addEventListener('ended', () => kept.delete(src));
      };
      run = { p, timers, kept };
      recipe.loop(context(audio, p.input, t0, knobs, version, x, hiss, ++plays * 7919, keep), clock);
    };
    const end = (): void => {
      if (!run) return;
      const { p, timers, kept } = run;
      run = null;
      for (const id of timers) window.clearInterval(id);
      p.close(audio.currentTime);
      for (const src of kept) {
        try {
          src.stop(audio.currentTime + 0.2);
        } catch {
          // Already over.
        }
      }
    };
    const stop = (): void => {
      if (stopped) return;
      stopped = true;
      window.clearTimeout(restart);
      sounding.delete(stop);
      end();
    };

    try {
      begin();
    } catch {
      end();
      return null;
    }
    sounding.add(stop);
    return {
      set: (nextKnobs, nextWhere) => {
        if (stopped || !run) return;
        const remake = nextKnobs.pitch !== knobs.pitch || nextKnobs.length !== knobs.length || nextKnobs.bright !== knobs.bright;
        knobs = { ...nextKnobs };
        if (nextWhere) where = { ...nextWhere };
        run.p.loud(knobs, audio.currentTime);
        run.p.place(where, audio.currentTime);
        if (!remake) return;
        window.clearTimeout(restart);
        restart = window.setTimeout(() => {
          if (stopped) return;
          end();
          try {
            begin();
          } catch {
            stop();
          }
        }, RESTART_MS);
      },
      stop,
    };
  }

  return {
    unlock,
    ready: () => !!ac && ac.state !== 'closed',
    play,
    start,
    stopAll: () => {
      for (const hush of [...sounding]) hush();
    },
    duck: (to) => {
      trimTo = Math.min(1, Math.max(0, to));
      // (Down quickly, so the first word isn't heard over the room; back up more gently.)
      if (ac && trim) trim.gain.setTargetAtTime(trimTo, ac.currentTime, trimTo < 1 ? 0.08 : 0.3);
    },
    level: () => {
      if (!meter || !scope) return 0;
      meter.getFloatTimeDomainData(scope);
      let sum = 0;
      for (const v of scope) sum += v * v;
      return Math.min(1, Math.sqrt(sum / scope.length) * 3);
    },
  };
}

/** What `measure` found in a sound: how loud at its loudest and on average, and when it had died away. */
export interface Measured {
  peak: number;
  rms: number;
  /** Seconds until the last moment above a whisper. */
  heardFor: number;
  /** Seconds the sound said it lasts (0 for a loop). */
  said: number;
  /** Rough brightness: how many times a second the wave crosses zero, halved (Hz). */
  crossings: number;
  /** A number that isn't one got into the sound: a bug. */
  broken: boolean;
}

/**
 * Render a sound into a buffer, without playing it, and measure it (a browser only: for checking that every sound is
 * there, not silent, not too loud and as long as it says). Not for the game.
 */
export async function measure(id: string, version: Version, k: Knobs = DEFAULT_KNOBS, x: Extras = {}, w: Where = HERE, seconds = 4): Promise<Measured> {
  const rate = 44100;
  const ac = new OfflineAudioContext(2, Math.floor(rate * seconds), rate);
  const p = path(ac, ceiling(ac, ac.destination), k, w);
  const c = context(ac, p.input, 0.05, k, version, x, noiseBuffer(ac), 1, () => {});
  const recipe = RECIPES[id];
  let said = 0;
  if (recipe && 'once' in recipe) said = recipe.once(c);
  else if (recipe) {
    recipe.loop(c, {
      every: (gap, fn) => {
        for (let t = c.t; t < seconds; t += Math.max(0.01, gap())) fn(t);
      },
    });
  }
  const buf = await ac.startRendering();
  const left = buf.getChannelData(0);
  const right = buf.getChannelData(1);
  let peak = 0;
  let sum = 0;
  let last = 0;
  let crossings = 0;
  let broken = false;
  for (let i = 0; i < left.length; i++) {
    const v = (left[i] + right[i]) / 2;
    if (!Number.isFinite(v)) broken = true;
    const a = Math.max(Math.abs(left[i]), Math.abs(right[i]));
    if (a > peak) peak = a;
    if (a > 0.002) last = i;
    sum += v * v;
    if (i > 0 && v >= 0 !== (left[i - 1] + right[i - 1]) / 2 >= 0) crossings++;
  }
  return { peak, rms: Math.sqrt(sum / left.length), heardFor: Math.max(0, last / rate - 0.05), said, crossings: crossings / 2 / seconds, broken };
}
