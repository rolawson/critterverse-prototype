// Sounds (SN, Rob 11/27): what the sound board and, later, the game ask the sound engine for.
// Every sound is made on the spot from numbers (no sound files), like the doll's squeak and the jambox's tune.
// Nothing here touches the page or the simulation: the board (src/soundboard) and the game call `createSound()`.

/** Rob's five families of sound. */
export const FAMILIES = ['critter', 'action', 'ambient', 'impact', 'alert'] as const;
export type Family = (typeof FAMILIES)[number];

/** The versions of a sound to compare. Every sound has all three. */
export const VERSIONS = ['A', 'B', 'C'] as const;
export type Version = (typeof VERSIONS)[number];

/**
 * The four sliders every sound has, each 0 to 1, with 0.5 the sound as designed.
 * - pitch: an octave down (0) to an octave up (1).
 * - length: half as long (0) to twice as long (1). For a loop it is its pace.
 * - bright: duller (0) to brighter (1).
 * - loud: silent (0) to about three times as loud (1).
 */
export interface Knobs {
  pitch: number;
  length: number;
  bright: number;
  loud: number;
}
export const KNOB_NAMES = ['pitch', 'length', 'bright', 'loud'] as const;
export type KnobName = (typeof KNOB_NAMES)[number];
export const DEFAULT_KNOBS: Knobs = { pitch: 0.5, length: 0.5, bright: 0.5, loud: 0.5 };

/** Where a sound is, for the listener: left (-1) to right (1), and beside you (0) to across the room (1). */
export interface Where {
  pan: number;
  dist: number;
}
export const HERE: Where = { pan: 0, dist: 0 };

/** The three critters whose voices the board has: small, middling and big. In the game a voice will come from the genome. */
export const VOICES = ['small', 'mid', 'big'] as const;
export type VoiceName = (typeof VOICES)[number];

/** How it feels colours its voice: sore is lower and slower, scared higher and shaky. */
export const MOODS = ['content', 'sore', 'scared'] as const;
export type Mood = (typeof MOODS)[number];

/** What a sound may also be told. Each sound reads only what it needs (`SoundDef.uses`). */
export interface Extras {
  /** Whose voice (critter sounds). */
  voice?: VoiceName;
  /** How it feels (critter sounds). */
  mood?: Mood;
  /** The word it says (`say`, `ask`): the same word always gets the same melody. */
  word?: string;
  /** How hard it landed, 0 (set down) to 1 (thrown) (`drop-*`). */
  force?: number;
}

/** One sound on the board. */
export interface SoundDef {
  id: string;
  family: Family;
  /** A picture id from the dashboard's pictures (status/pictures/pictures.json), e.g. `critter-content`, `fountain`. */
  pic: string;
  /** A short name, for the caption under the picture. */
  label: string;
  /** It plays until stopped (`start`), not once (`play`). */
  loop: boolean;
  /** Two or three words on each version, in order A, B, C. */
  versions: [string, string, string];
  /** Which of `Extras` it listens to. */
  uses: (keyof Extras)[];
  /** The game makes this sound today, and version A is exactly that. */
  inGame?: boolean;
}

/** A loop that is playing. */
export interface LoopHandle {
  /** Change it while it plays: the sliders that can change live (loud, bright) and where it is. */
  set(knobs: Knobs, where?: Where): void;
  stop(): void;
}

/** The sound engine. One per page. */
export interface Sound {
  /**
   * Browsers allow sound only after a touch, from inside that touch. Call this from a `pointerdown` (or `click`)
   * handler; calling it again is harmless.
   */
  unlock(): void;
  /** Sound can play now (unlocked, and the browser has it). */
  ready(): boolean;
  /** Play a sound once. Returns how many seconds it lasts, 0 if nothing could play. */
  play(id: string, version: Version, knobs?: Knobs, extras?: Extras, where?: Where): number;
  /** Start a loop. Returns null if nothing could play. */
  start(id: string, version: Version, knobs?: Knobs, extras?: Extras, where?: Where): LoopHandle | null;
  /** Silence everything, loops too. */
  stopAll(): void;
  /** Everything the page plays at this share of its loudness (1 is as made), eased there, loops and all. Before the first
   *  touch it is kept for when sound starts. */
  duck(to: number): void;
  /** How loud the output is right now, 0 to 1: for a mark on the page that shows sound even on a muted phone. */
  level(): number;
}

/**
 * Rob's picks, as the board saves them and the game will read them: for each sound the version he kept, his sliders,
 * and a note. A sound he hasn't picked isn't here.
 */
export interface Pick {
  version: Version;
  knobs: Knobs;
  note?: string;
}
export interface Picks {
  picks: Record<string, Pick>;
  /** When, as an ISO time. */
  updated: string;
}

/** A slider value from anything: a number kept within 0 to 1, else 0.5. */
export function knob(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5;
}
