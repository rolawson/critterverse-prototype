// A scripted "player" for tests and measurements.
// It plays the way a person would: it watches the pet, waits for the right moment,
// takes a moment to type, and says one word. No peeking at or poking the brain.

import { meaningName, meaningOf } from './language.ts';
import { run, step } from './sim.ts';
import type { ClassName, Command, MeaningKind, SimEvent, SimState, VerbName } from './types.ts';
import { CLASSES, DRIVES, TICK_HZ, VERBS } from './types.ts';

export interface TeachOptions {
  /** Give up after this many tries. */
  maxReps?: number;
  /** How long the "player" takes to type the word after seeing the moment, in seconds. */
  typingSec?: number;
  /** Pause between tries, in seconds. */
  gapSec?: number;
  /** How long to wait for the pet to do the thing by itself before giving up on a try, in seconds. */
  patienceSec?: number;
  /** Pat it after saying the word, to say "yes, that". */
  pat?: boolean;
}

export interface TeachResult {
  learned: boolean;
  /** How many times the word was said. */
  reps: number;
  /** Simulated seconds from the first try to the word being known. */
  seconds: number;
  events: SimEvent[];
}

export function ticks(sec: number): number {
  return Math.round(sec * TICK_HZ);
}

/** Step until the condition holds or time runs out. Returns whether it held. */
export function runUntil(s: SimState, condition: () => boolean, maxTicks: number, events?: SimEvent[]): boolean {
  for (let i = 0; i < maxTicks; i++) {
    if (condition()) return true;
    const ev = step(s);
    if (events) for (const e of ev) events.push(e);
  }
  return condition();
}

/** Does the pet know this word, and does it mean the given thing? */
export function knows(s: SimState, word: string, kind: MeaningKind, name: string): boolean {
  const w = s.lang.words.find((entry) => entry.text === word);
  if (!w || !w.known) return false;
  const m = meaningOf(w);
  return !!m && m.kind === kind && meaningName(m) === name;
}

export function strengthOf(s: SimState, word: string): number {
  const w = s.lang.words.find((entry) => entry.text === word);
  return w ? (meaningOf(w)?.strength ?? 0) : 0;
}

/** How long a person takes to notice something and reach for the keyboard, in seconds. */
export const NOTICE_SEC = 0.4;

/** Type a word the way a person does: notice, first keystroke, the rest of the typing, Enter. */
export function typeAndSay(s: SimState, text: string, typingSec = 1): SimEvent[] {
  const events = run(s, ticks(NOTICE_SEC));
  for (const e of step(s, [{ type: 'listen' }])) events.push(e);
  for (const e of run(s, ticks(typingSec))) events.push(e);
  for (const e of step(s, [{ type: 'say', text }])) events.push(e);
  return events;
}

/** Teach an object's name: point at it, wait for the pet to look, type the word. Repeat. */
export function teachNoun(s: SimState, cls: ClassName, word: string, opts: TeachOptions = {}): TeachResult {
  const { maxReps = 12, typingSec = 1, gapSec = 2, pat = false } = opts;
  const c = CLASSES.indexOf(cls);
  const events: SimEvent[] = [];
  const startTick = s.tick;
  for (let rep = 1; rep <= maxReps; rep++) {
    // A person wouldn't point at an empty plate: wait for the thing to be there.
    runUntil(s, () => s.objects.some((o) => o.cls === c && o.present), ticks(15), events);
    for (const e of step(s, [{ type: 'point', cls: c }])) events.push(e);
    runUntil(s, () => s.pet.attention === c, ticks(2), events);
    for (const e of typeAndSay(s, word, typingSec)) events.push(e);
    if (pat && !knows(s, word, 'noun', cls)) {
      // Reach for the mouse, then pat.
      for (const e of run(s, ticks(1))) events.push(e);
      for (const e of step(s, [{ type: 'pat' }])) events.push(e);
    }
    if (knows(s, word, 'noun', cls)) {
      return { learned: true, reps: rep, seconds: (s.tick - startTick) / TICK_HZ, events };
    }
    for (const e of run(s, ticks(gapSec))) events.push(e);
  }
  return { learned: false, reps: maxReps, seconds: (s.tick - startTick) / TICK_HZ, events };
}

/** Teach an action's name: wait until the pet is doing it by itself, then type the word. Repeat. */
export function teachVerb(s: SimState, verb: VerbName, word: string, opts: TeachOptions = {}): TeachResult {
  const { maxReps = 12, typingSec = 1, gapSec = 1, patienceSec = 90 } = opts;
  const v = VERBS.indexOf(verb);
  const events: SimEvent[] = [];
  const startTick = s.tick;
  let reps = 0;
  while (reps < maxReps) {
    const seen = runUntil(s, () => s.pet.action === v && s.pet.phase === 'act', ticks(patienceSec), events);
    if (!seen) break;
    for (const e of typeAndSay(s, word, typingSec)) events.push(e);
    reps++;
    if (knows(s, word, 'verb', verb)) {
      return { learned: true, reps, seconds: (s.tick - startTick) / TICK_HZ, events };
    }
    for (const e of run(s, ticks(gapSec))) events.push(e);
  }
  return { learned: false, reps, seconds: (s.tick - startTick) / TICK_HZ, events };
}

/**
 * Teach an action's name the dog-training way: say the word, watch the pet try things,
 * and pat it the moment it does the right one. Say the word again if it gives up.
 */
export function teachVerbByPat(s: SimState, verb: VerbName, word: string, opts: TeachOptions = {}): TeachResult {
  const { maxReps = 8, typingSec = 1 } = opts;
  const v = VERBS.indexOf(verb);
  const events: SimEvent[] = [];
  const startTick = s.tick;
  for (let rep = 1; rep <= maxReps; rep++) {
    for (const e of typeAndSay(s, word, typingSec)) events.push(e);
    if (knows(s, word, 'verb', verb)) {
      return { learned: true, reps: rep, seconds: (s.tick - startTick) / TICK_HZ, events };
    }
    // Watch for as long as it keeps guessing.
    const giveUpAt = s.lang.pending.until;
    while (s.tick <= giveUpAt) {
      const doingIt = runUntil(s, () => s.pet.action === v && s.pet.phase === 'act', giveUpAt - s.tick, events);
      if (!doingIt) break;
      for (const e of run(s, ticks(NOTICE_SEC))) events.push(e);
      // A person only pats if it is still at it when they get there.
      if (s.pet.action !== v) continue;
      for (const e of step(s, [{ type: 'pat' }])) events.push(e);
      if (knows(s, word, 'verb', verb)) {
        return { learned: true, reps: rep, seconds: (s.tick - startTick) / TICK_HZ, events };
      }
      for (const e of run(s, ticks(0.5))) events.push(e);
    }
  }
  return { learned: false, reps: maxReps, seconds: (s.tick - startTick) / TICK_HZ, events };
}

export interface CareWords {
  eat: string;
  food: string;
  rest: string;
  bed: string;
}

export interface CareResult {
  /** Times the carer had to say "eat food" / "sleep bed". */
  eatCommands: number;
  restCommands: number;
  /** Meals it took without being told. */
  ownMeals: number;
  everIll: boolean;
  events: SimEvent[];
}

/**
 * Look after the pet for a while the way an attentive owner would: when it is plainly hungry
 * and not eating, tell it to eat the food; when it is plainly tired and not in bed, tell it to sleep.
 * Uses only words the pet has already been taught.
 */
export function careFor(s: SimState, seconds: number, words: CareWords): CareResult {
  const HUNGER = DRIVES.indexOf('hunger');
  const TIRED = DRIVES.indexOf('tiredness');
  const food = CLASSES.indexOf('food');
  const bed = CLASSES.indexOf('bed');
  const result: CareResult = { eatCommands: 0, restCommands: 0, ownMeals: 0, everIll: s.pet.ill, events: [] };
  let lastSpoke = -1000;
  const end = s.tick + ticks(seconds);
  while (s.tick < end) {
    const commands: Command[] = [];
    // A person doesn't repeat themselves more than every five seconds or so.
    if (s.tick - lastSpoke > ticks(5)) {
      const eating = VERBS[s.pet.action] === 'eat' && s.pet.attention === food;
      const inBed = VERBS[s.pet.action] === 'rest' && s.pet.attention === bed;
      const foodThere = s.objects.some((o) => o.cls === food && o.present);
      if (eating || inBed) {
        // It is already seeing to one need. A person lets it finish.
      } else if (s.chem.drives[HUNGER] > 0.6 && foodThere) {
        commands.push({ type: 'say', text: `${words.eat} ${words.food}` });
        result.eatCommands++;
        lastSpoke = s.tick;
      } else if (s.chem.drives[TIRED] > 0.7) {
        commands.push({ type: 'say', text: `${words.rest} ${words.bed}` });
        result.restCommands++;
        lastSpoke = s.tick;
      }
    }
    for (const e of step(s, commands)) {
      result.events.push(e);
      if (e.type === 'selfcare' && e.verb === 'eat') result.ownMeals++;
    }
    if (s.pet.ill) result.everIll = true;
  }
  return result;
}

/** Teach the four words a carer needs, the quick way. Returns whether all four landed. */
export function teachCareWords(s: SimState, words: CareWords): boolean {
  teachNoun(s, 'food', words.food, { pat: true });
  teachVerbByPat(s, 'eat', words.eat);
  teachNoun(s, 'bed', words.bed, { pat: true });
  teachVerbByPat(s, 'rest', words.rest);
  return (
    knows(s, words.food, 'noun', 'food') &&
    knows(s, words.eat, 'verb', 'eat') &&
    knows(s, words.bed, 'noun', 'bed') &&
    knows(s, words.rest, 'verb', 'rest')
  );
}

/** Teach the pet its name: call it, then type the name. Repeat. */
export function teachName(s: SimState, name: string, opts: TeachOptions = {}): TeachResult {
  const { maxReps = 8, typingSec = 1, gapSec = 2, pat = false } = opts;
  const events: SimEvent[] = [];
  const startTick = s.tick;
  for (let rep = 1; rep <= maxReps; rep++) {
    for (const e of step(s, [{ type: 'call' }])) events.push(e);
    for (const e of typeAndSay(s, name, typingSec)) events.push(e);
    if (pat && !knows(s, name, 'who', 'itself')) {
      for (const e of run(s, ticks(1))) events.push(e);
      for (const e of step(s, [{ type: 'pat' }])) events.push(e);
    }
    if (knows(s, name, 'who', 'itself')) {
      return { learned: true, reps: rep, seconds: (s.tick - startTick) / TICK_HZ, events };
    }
    for (const e of run(s, ticks(gapSec))) events.push(e);
  }
  return { learned: false, reps: maxReps, seconds: (s.tick - startTick) / TICK_HZ, events };
}
