// A scripted "player" for tests and measurements.
// It plays the way a person would: it watches the pet, waits for the right moment,
// takes a moment to type, and says one word. No peeking at or poking the brain.

import { meaningName, meaningOf, pendingLive } from './language.ts';
import type { Genome } from './genome.ts';
import { defaultGenome } from './genome.ts';
import { LAYOUT_V6, asOneCritterSave, inSight, run, serialize, step, upgradeLayout } from './sim.ts';
import type { ClassName, Command, Critter, DriveName, KindName, MeaningKind, SimEvent, SimState, VerbName, WorldObject, YelpName } from './types.ts';
import { AIR, FLOOR, LOW_SHELF, WALL_SPOT } from './world.ts';
import { CLASSES, DRIVES, FEELINGS, TICK_HZ, VERBS, currentLayout } from './types.ts';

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
  /** While waiting for a feeling to build, fuss over the pet with a pat now and then (a person would). */
  company?: boolean;
  /** Tap the pet first ("this is about you") instead of relying on a quick pat. */
  select?: boolean;
  /** How long after saying the word the pat comes, in seconds. */
  patDelaySec?: number;
  /** Say this instead of the bare word, e.g. "climb platform" to teach "climb" with a known word for the thing. */
  sayText?: string;
  /** C1a: the pat goes to this critter ('pat' with `who`); the selected one if not given. */
  patWho?: number;
  /** C1a: extra time to land the pat, in seconds: hitting Pat over a moving critter rather than in the bar. */
  patAimSec?: number;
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
  // (Words are stored in lowercase, however they were typed.)
  const w = s.critters[0].lang.words.find((entry) => entry.text === word.toLowerCase());
  if (!w || !w.known) return false;
  const m = meaningOf(w);
  return !!m && m.kind === kind && meaningName(m) === name;
}

export function strengthOf(s: SimState, word: string): number {
  const w = s.critters[0].lang.words.find((entry) => entry.text === word.toLowerCase());
  return w ? (meaningOf(w)?.strength ?? 0) : 0;
}

/**
 * A genome with death switched off (twelfth pass), for tests about something else that run a pet a long while. The
 * classic room has nothing that eases upset, so there a pet that bites the wrong things dies of it in time.
 */
export function noDeath(g: Genome = defaultGenome()): Genome {
  g.low.deathAfterSec = 0;
  return g;
}

/**
 * A genome with the feelings of the eleventh pass (twelfth pass), for tests about something else in the classic room.
 * Upset, sore and scared fade by themselves again and never climb, there are no low states, no death and no extra cost
 * for exercise. The classic
 * room has nothing that eases upset, so with today's rules a scolding or a bitten ball stays with the pet for good,
 * and tests about words would be about that instead.
 */
export function oldFeelings(g: Genome = defaultGenome()): Genome {
  const halfLives = { distress: 12, pain: 4, fear: 6 } as const;
  for (const [d, h] of Object.entries(halfLives)) {
    const gene = g.chem.drives[d as keyof typeof halfLives];
    gene.halfLifeSec = h;
    gene.climbShare = 0;
  }
  g.low.above = 1.01;
  g.low.deathAfterSec = 0;
  // (And exercise costs nothing extra, as before the rule of 11/20; nor does getting about tire it more than before the
  // thirteenth pass: walking at its old rate, picking up and carrying for nothing.)
  // (Since 11/21 that is the body's effort rows: no action takes any effort, walking 0.0001 tiredness a unit, carrying
  // nothing on top, and effort costs no hunger, as walking didn't.)
  for (const v of Object.keys(g.body.effort) as (keyof typeof g.body.effort)[]) g.body.effort[v] = 0;
  g.body.walkEffortPerUnit = 0.0001 / g.body.tirePerEffort;
  g.body.carryEffortPerUnit = 0;
  g.body.hungerPerEffort = 0;
  return g;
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
    // A person wouldn't point at an empty plate: wait for the thing to be there. And since the thirteenth pass a tap only
    // points at a thing it can see: told "it can't see that from here", a person waits until it can.
    runUntil(s, () => s.objects.some((o) => o.cls === c && o.present && inSight(s, s.critters[0], o)), ticks(15), events);
    const pointed = step(s, [{ type: 'point', cls: c }]);
    for (const e of pointed) events.push(e);
    // Still out of its sight: a person doesn't say the name of a thing it can't see; they wait and try again.
    if (pointed.some((e) => e.type === 'unseen')) {
      for (const e of run(s, ticks(gapSec))) events.push(e);
      continue;
    }
    runUntil(s, () => s.critters[0].pet.attention === c, ticks(2), events);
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
    const seen = runUntil(s, () => s.critters[0].pet.action === v && s.critters[0].pet.phase === 'act', ticks(patienceSec), events);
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
  const { maxReps = 8, typingSec = 1, sayText = word, patWho, patAimSec = 0 } = opts;
  const v = VERBS.indexOf(verb);
  const events: SimEvent[] = [];
  const startTick = s.tick;
  for (let rep = 1; rep <= maxReps; rep++) {
    for (const e of typeAndSay(s, sayText, typingSec)) events.push(e);
    if (knows(s, word, 'verb', verb)) {
      return { learned: true, reps: rep, seconds: (s.tick - startTick) / TICK_HZ, events };
    }
    // Watch for as long as it keeps guessing.
    const giveUpAt = s.critters[0].lang.pending.until;
    while (s.tick <= giveUpAt) {
      const doingIt = runUntil(s, () => s.critters[0].pet.action === v && s.critters[0].pet.phase === 'act', giveUpAt - s.tick, events);
      if (!doingIt) break;
      for (const e of run(s, ticks(NOTICE_SEC + patAimSec))) events.push(e);
      // A person only pats if it is still at it when they get there.
      if (s.critters[0].pet.action !== v) continue;
      for (const e of step(s, [patWho === undefined ? { type: 'pat' } : { type: 'pat', who: patWho }])) events.push(e);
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
  /**
   * It went into a low state from hunger or tiredness (stupor or languor), the two needs this carer sees to. (Until the
   * twelfth pass: it fell ill, which only those two could cause.)
   */
  everIll: boolean;
  /** Times the carer patted it because it was lonely (twelfth pass: loneliness can kill now). */
  pats: number;
  events: SimEvent[];
}

/**
 * Look after the pet for a while the way an attentive owner would: when it is plainly hungry
 * and not eating, tell it to eat the food; when it is plainly tired and not in bed, tell it to sleep; when it is plainly
 * lonely, pat it. Uses only words the pet has already been taught.
 */
export function careFor(s: SimState, seconds: number, words: CareWords): CareResult {
  const HUNGER = DRIVES.indexOf('hunger');
  const TIRED = DRIVES.indexOf('tiredness');
  const LONELY = DRIVES.indexOf('loneliness');
  const food = CLASSES.indexOf('food');
  const bed = CLASSES.indexOf('bed');
  const needsLow = (): boolean => s.critters[0].pet.low[HUNGER] > 0 || s.critters[0].pet.low[TIRED] > 0;
  const result: CareResult = { eatCommands: 0, restCommands: 0, ownMeals: 0, everIll: needsLow(), pats: 0, events: [] };
  let lastSpoke = -1000;
  const end = s.tick + ticks(seconds);
  while (s.tick < end) {
    const commands: Command[] = [];
    // A person doesn't repeat themselves more than every five seconds or so.
    if (s.tick - lastSpoke > ticks(5)) {
      const eating = VERBS[s.critters[0].pet.action] === 'eat' && s.critters[0].pet.attention === food;
      const inBed = VERBS[s.critters[0].pet.action] === 'rest' && s.critters[0].pet.attention === bed;
      const foodThere = s.objects.some((o) => o.cls === food && o.present);
      if (eating || inBed) {
        // It is already seeing to one need. A person lets it finish.
      } else if (s.critters[0].chem.drives[HUNGER] > 0.6 && foodThere) {
        commands.push({ type: 'say', text: `${words.eat} ${words.food}` });
        result.eatCommands++;
        lastSpoke = s.tick;
      } else if (s.critters[0].chem.drives[TIRED] > 0.7) {
        commands.push({ type: 'say', text: `${words.rest} ${words.bed}` });
        result.restCommands++;
        lastSpoke = s.tick;
      } else if (s.critters[0].chem.drives[LONELY] > 0.7) {
        commands.push({ type: 'pat' });
        result.pats++;
        lastSpoke = s.tick;
      }
    }
    for (const e of step(s, commands)) {
      result.events.push(e);
      if (e.type === 'selfcare' && e.verb === 'eat') result.ownMeals++;
    }
    if (needsLow()) result.everIll = true;
    if (s.critters[0].pet.dead) break;
  }
  return result;
}

/**
 * Teach the four words a carer needs, the quick way. Returns whether all four landed. (Thirteenth pass: a word that
 * didn't take the first time is taught once more, as a person would; with boredom building faster in the small room's
 * bare view, one pet in ten missed one.)
 */
export function teachCareWords(s: SimState, words: CareWords): boolean {
  for (let round = 0; round < 2; round++) {
    if (!knows(s, words.food, 'noun', 'food')) teachNoun(s, 'food', words.food, { pat: true });
    if (!knows(s, words.eat, 'verb', 'eat')) teachVerbByPat(s, 'eat', words.eat);
    if (!knows(s, words.bed, 'noun', 'bed')) teachNoun(s, 'bed', words.bed, { pat: true });
    if (!knows(s, words.rest, 'verb', 'rest')) teachVerbByPat(s, 'rest', words.rest);
  }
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

/**
 * The level a person reading the bars would call "plainly" feeling it: at the top of the ramp from where the pet
 * starts to count it (a little lower down if they tap the pet first, since then the pet counts it sooner).
 */
export function plainLevel(s: SimState, drive: DriveName, tapped = false): number {
  const g = s.critters[0].genome.lang;
  const above = g.feelAbove[drive] - (tapped ? g.selectedFeelDrop : 0);
  const ramp = g.feelRamp * (tapped ? g.selectedRampShare : 1);
  return Math.min(1, above + ramp);
}

/**
 * Teach a feeling's name the way a person would: wait until the pet is plainly feeling it, say the word with
 * nothing clicked, then pat ("yes, that"). Say it again at the next plain moment if it didn't take.
 */
export function teachFeeling(s: SimState, drive: DriveName, word: string, opts: TeachOptions = {}): TeachResult {
  const { maxReps = 6, typingSec = 1, gapSec = 2, patienceSec = 400, pat = true, company = false, select = false, patDelaySec = 1 } = opts;
  const d = DRIVES.indexOf(drive);
  const events: SimEvent[] = [];
  const startTick = s.tick;
  let reps = 0;
  const waitUntilPlain = (): boolean => {
    const end = s.tick + ticks(patienceSec);
    let lastPat = s.tick;
    // A person teaches it on a clean moment: this feeling is plain and nothing else is pressing.
    const clean = (): boolean =>
      s.critters[0].chem.drives[d] >= plainLevel(s, drive, select) &&
      DRIVES.every((other, i) => i === d || s.critters[0].chem.drives[i] <= s.critters[0].genome.lang.feelAbove[other] + 0.5 * s.critters[0].genome.lang.feelRamp);
    while (s.tick < end) {
      if (clean()) return true;
      const fuss = company && s.tick - lastPat >= ticks(20);
      if (fuss) lastPat = s.tick;
      for (const e of step(s, fuss ? [{ type: 'pat' }] : [])) events.push(e);
    }
    return clean();
  };
  while (reps < maxReps) {
    if (!waitUntilPlain()) break;
    if (select) for (const e of step(s, [{ type: 'select' }])) events.push(e);
    for (const e of typeAndSay(s, word, typingSec)) events.push(e);
    reps++;
    if (pat && !knows(s, word, 'feel', FEELINGS[drive])) {
      // Reach for the mouse, then pat.
      for (const e of run(s, ticks(patDelaySec))) events.push(e);
      for (const e of step(s, [{ type: 'pat' }])) events.push(e);
    }
    if (knows(s, word, 'feel', FEELINGS[drive])) {
      return { learned: true, reps, seconds: (s.tick - startTick) / TICK_HZ, events };
    }
    for (const e of run(s, ticks(gapSec))) events.push(e);
  }
  return { learned: false, reps, seconds: (s.tick - startTick) / TICK_HZ, events };
}

/** Make the pet cry out the way a player would: a scolding for "hurt", a proper fuss (three quick pats) for "delighted". */
export function provokeYelp(s: SimState, cry: YelpName, events: SimEvent[] = []): SimEvent[] {
  const commands: Command[] = [{ type: cry === 'hurt' ? 'scold' : 'pat' }];
  for (const e of step(s, commands)) events.push(e);
  if (cry === 'delighted') {
    for (let i = 0; i < 2; i++) {
      for (const e of run(s, 1)) events.push(e);
      for (const e of step(s, [{ type: 'pat' }])) events.push(e);
    }
  }
  for (const e of run(s, 2)) events.push(e);
  return events;
}

/**
 * Teach a word for one of its cries: make it cry out, say the word straight after, then pat. If it didn't
 * cry (it won't more than once every few seconds), wait and try again.
 */
export function teachYelp(s: SimState, cry: YelpName, word: string, opts: TeachOptions = {}): TeachResult {
  const { maxReps = 6, typingSec = 1 } = opts;
  const events: SimEvent[] = [];
  const startTick = s.tick;
  for (let rep = 1; rep <= maxReps; rep++) {
    // Wait until it is ready to cry again, and not still waiting to hear whether the last word was right.
    runUntil(s, () => s.tick >= s.critters[0].pet.yelpReadyAt && !pendingLive(s, s.critters[0]), ticks(40), events);
    const mark = events.length;
    provokeYelp(s, cry, events);
    const cried = events.slice(mark).some((e) => e.type === 'yelped' && e.kind === cry);
    if (!cried) continue;
    for (const e of typeAndSay(s, word, typingSec)) events.push(e);
    if (!knows(s, word, 'yelp', cry)) {
      for (const e of run(s, ticks(0.5))) events.push(e);
      for (const e of step(s, [{ type: 'pat' }])) events.push(e);
    }
    if (knows(s, word, 'yelp', cry)) {
      return { learned: true, reps: rep, seconds: (s.tick - startTick) / TICK_HZ, events };
    }
  }
  return { learned: false, reps: maxReps, seconds: (s.tick - startTick) / TICK_HZ, events };
}

/** How long a person takes to pick the food up and drag it over to the pet, in seconds. */
export const DRAG_SEC = 1;

/** Drag the food to the pet. Returns false if there was no food to drag. */
export function handFeed(s: SimState, events: SimEvent[] = []): boolean {
  const food = CLASSES.indexOf('food');
  if (!s.objects.some((o) => o.cls === food && o.present)) return false;
  for (const e of run(s, ticks(DRAG_SEC))) events.push(e);
  if (!s.objects.some((o) => o.cls === food && o.present)) return false;
  for (const e of step(s, [{ type: 'feed' }])) events.push(e);
  return true;
}

/**
 * Teach a word for eating with the food in hand, for a pet that doesn't know one yet.
 * - 'sayFirst': say the word (nothing clicked), drag the food to it, pat while it chews.
 * - 'feedFirst': drag the food to it, say the word while it chews, then pat.
 * Repeats on the next moment the food is back if it didn't take.
 */
export function teachEatByHand(s: SimState, word: string, order: 'sayFirst' | 'feedFirst', opts: TeachOptions = {}): TeachResult {
  const { maxReps = 4, typingSec = 1 } = opts;
  const food = CLASSES.indexOf('food');
  const eat = VERBS.indexOf('eat');
  const events: SimEvent[] = [];
  const startTick = s.tick;
  const done = (): boolean => knows(s, word, 'verb', 'eat');
  for (let rep = 1; rep <= maxReps; rep++) {
    runUntil(s, () => s.objects.some((o) => o.cls === food && o.present), ticks(15), events);
    if (order === 'sayFirst') {
      for (const e of typeAndSay(s, word, typingSec)) events.push(e);
      if (!handFeed(s, events)) continue;
    } else {
      if (!handFeed(s, events)) continue;
      for (const e of typeAndSay(s, word, typingSec)) events.push(e);
    }
    if (!done()) {
      for (const e of run(s, ticks(NOTICE_SEC))) events.push(e);
      // A person pats while it is still eating from their hand.
      if (s.critters[0].pet.action === eat) for (const e of step(s, [{ type: 'pat' }])) events.push(e);
    }
    if (done()) return { learned: true, reps: rep, seconds: (s.tick - startTick) / TICK_HZ, events };
    for (const e of run(s, ticks(2))) events.push(e);
  }
  return { learned: false, reps: maxReps, seconds: (s.tick - startTick) / TICK_HZ, events };
}

/**
 * (H2a) A person holding food out to it, in a room where food comes from somewhere: the apple or the loaf, if one is out
 * (a 'feed'); if none is and the room has a bread box, they press the box first (the loaf comes out beside it, and is
 * held out next time). In the classic room, the same as before: 'feed' while the apple is there, nothing otherwise.
 */
export function feedOrPress(s: SimState): Command[] {
  const food = CLASSES.indexOf('food');
  if (s.objects.some((o) => o.cls === food && o.present)) return [{ type: 'feed' }];
  const box = s.objects.find((o) => o.kind === 'breadbox' && o.present);
  return box ? [{ type: 'toggle', id: box.id }] : [];
}

/** (H2a) Wait for food to be out (at most `maxTicks`), pressing the bread box first if the room has one and none is. */
export function untilFood(s: SimState, maxTicks: number, events: SimEvent[] = []): void {
  const food = CLASSES.indexOf('food');
  const out = (): boolean => s.objects.some((o) => o.cls === food && o.present);
  const box = s.objects.find((o) => o.kind === 'breadbox' && o.present);
  if (!out() && box) for (const e of step(s, [{ type: 'toggle', id: box.id }])) events.push(e);
  runUntil(s, out, maxTicks, events);
}

/** Teach the pet its name by tapping it: tap, type the name, pat. Repeat. */
export function teachNameByTap(s: SimState, name: string, opts: TeachOptions = {}): TeachResult {
  const { maxReps = 6, typingSec = 1, gapSec = 2, patDelaySec = 1 } = opts;
  const events: SimEvent[] = [];
  const startTick = s.tick;
  for (let rep = 1; rep <= maxReps; rep++) {
    for (const e of step(s, [{ type: 'select' }])) events.push(e);
    for (const e of typeAndSay(s, name, typingSec)) events.push(e);
    if (!knows(s, name, 'who', 'itself')) {
      for (const e of run(s, ticks(patDelaySec))) events.push(e);
      for (const e of step(s, [{ type: 'pat' }])) events.push(e);
    }
    if (knows(s, name, 'who', 'itself')) return { learned: true, reps: rep, seconds: (s.tick - startTick) / TICK_HZ, events };
    for (const e of run(s, ticks(gapSec))) events.push(e);
  }
  return { learned: false, reps: maxReps, seconds: (s.tick - startTick) / TICK_HZ, events };
}

// --- Ninth pass: the candle, the jack-in-the-box, and saves from before them ------------------------------------

/** The candle in the room. */
/**
 * The full room with the apple back where it was before H2a (x 58, by the soup), in place of the loaf: for the older
 * tests about the apple's own rules (its plate, coming back 6 s after it is eaten, "pick up apple"). The bread box is
 * left with no loaf out. Returns the apple.
 */
export function appleInstead(s: SimState): WorldObject {
  const o = s.objects.find((t) => t.kind === 'bread' || t.kind === 'food')!;
  o.kind = 'food';
  o.state = '';
  o.cls = CLASSES.indexOf('food');
  delete o.agedSec;
  o.x = 58;
  o.homeX = 58;
  o.on = -1;
  o.vx = 0;
  o.present = true;
  o.returnsAt = -1;
  const box = s.objects.find((t) => t.kind === 'breadbox');
  if (box) {
    box.state = 'ready';
    box.cls = CLASSES.indexOf('bread box');
  }
  // (H3's spare loaves go too: as before H3, the bread box has no loaf to give while the apple is out.)
  s.objects = s.objects.filter((t) => t.kind !== 'bread' || t.present || s.icebox?.includes(t.id));
  return o;
}

export function candleOf(s: SimState): WorldObject {
  return s.objects.find((o) => o.kind === 'candle')!;
}

/** The jack-in-the-box in the room. */
export function jackOf(s: SimState): WorldObject {
  return s.objects.find((o) => o.kind === 'jack')!;
}

/** Take a thing out of the room for good (for a measurement about something else). */
export function removeThing(o: WorldObject): void {
  o.present = false;
  o.returnsAt = -1;
}

/**
 * A save exactly as the eighth-pass build (version 6) wrote it: three classes, nine actions, five drives, no layout,
 * no room, and things with no kind or state. Made from a pet in the classic room.
 */
export function asVersion6Save(s: SimState): string {
  const copy = JSON.parse(asVersion18Save(s)) as SimState;
  upgradeLayout(copy, copy.layout, LAYOUT_V6);
  // Its genome had no instincts about anything newer.
  const known = new Set<string>([...LAYOUT_V6.classes, ...LAYOUT_V6.verbs, ...LAYOUT_V6.drives, 'bias']);
  const names = (label: string): string[] => (label === 'bias' ? [] : label.split('+').map((p) => p.slice(p.indexOf(':') + 1)));
  copy.critters[0].genome.brain.instincts = copy.critters[0].genome.brain.instincts.filter((g) => [...names(g.input), g.output].every((n) => known.has(n)));
  // An action the eighth pass didn't have (grab, carry, drop) becomes waiting, and nothing is held.
  if (copy.critters[0].pet.action < 0) copy.critters[0].pet.action = 0;
  if (copy.critters[0].pet.previousAction < 0) copy.critters[0].pet.previousAction = 0;
  delete (copy.critters[0].pet as Partial<Critter['pet']>).holding;
  // Nor sleep (the tenth pass): a pet saved asleep is saved awake, waiting.
  delete (copy.critters[0].pet as Partial<Critter['pet']>).asleep;
  delete (copy.critters[0].pet as Partial<Critter['pet']>).wakeAt;
  // Nor the platform's perch, or the doll's squeak (the eleventh pass).
  delete (copy.critters[0].pet as Partial<Critter['pet']>).perch;
  delete (copy.critters[0].pet as Partial<Critter['pet']>).squeaksHeard;
  delete (copy.critters[0].pet as Partial<Critter['pet']>).squeakAt;
  const old = asOneCritterSave(copy);
  old.version = 6;
  delete old.layout;
  delete old.room;
  for (const o of old.objects as Record<string, unknown>[]) {
    delete o.kind;
    delete o.state;
    delete o.on;
  }
  return JSON.stringify(old);
}

/** The tenth-pass build's layout (version 8): no floating platform, soup, climb or descend. */
export const LAYOUT_V8 = {
  classes: ['food', 'ball', 'bed', 'candle', 'lit candle', 'jack', 'open jack', 'doll', 'lamp', 'trampoline', 'hand'],
  verbs: ['wait', 'come', 'leave', 'push', 'hit', 'eat', 'rest', 'jump', 'look', 'grab', 'carry', 'drop', 'sleep', 'wake up'],
  drives: [...DRIVES],
  states: ['holding', 'asleep'],
};

/**
 * A save as the tenth-pass build (version 8) wrote it: its layout, no platform or soup in the room, no perch, no
 * squeaks. Made from a pet on the floor, not holding anything new.
 */
export function asVersion8Save(s: SimState): string {
  const copy = JSON.parse(asVersion18Save(s)) as SimState;
  copy.objects = copy.objects.filter((o) => (LAYOUT_V8.classes as string[]).includes(CLASSES[o.cls]));
  // (Its food was the apple: H2a's loaf, as that build had it. And no ice box or fountain.)
  for (const o of copy.objects) {
    if (o.kind !== 'bread') continue;
    o.kind = 'food';
    o.state = '';
    delete o.agedSec;
  }
  delete copy.icebox;
  delete copy.fountain;
  if (copy.critters[0].pet.attention >= 0 && !(LAYOUT_V8.classes as string[]).includes(CLASSES[copy.critters[0].pet.attention])) copy.critters[0].pet.attention = -1;
  upgradeLayout(copy, copy.layout, LAYOUT_V8);
  const known = new Set<string>([...LAYOUT_V8.classes, ...LAYOUT_V8.verbs, ...LAYOUT_V8.drives, ...LAYOUT_V8.states, 'bias']);
  const names = (label: string): string[] => (label === 'bias' ? [] : label.split('+').map((p) => p.slice(p.indexOf(':') + 1)));
  copy.critters[0].genome.brain.instincts = copy.critters[0].genome.brain.instincts.filter((g) => [...names(g.input), g.output].every((n) => known.has(n)));
  if (copy.critters[0].pet.action < 0) copy.critters[0].pet.action = 0;
  if (copy.critters[0].pet.previousAction < 0) copy.critters[0].pet.previousAction = 0;
  delete (copy.critters[0].pet as Partial<Critter['pet']>).perch;
  delete (copy.critters[0].pet as Partial<Critter['pet']>).squeaksHeard;
  delete (copy.critters[0].pet as Partial<Critter['pet']>).squeakAt;
  const old = asOneCritterSave(copy);
  for (const o of old.objects as Record<string, unknown>[]) delete o.on;
  old.version = 8;
  return JSON.stringify(old);
}

/**
 * A genome whose lights don't widen what it sees (11/22): for a test of something else about a light (the eye it
 * catches, the light on things near it), so only that differs when it comes on.
 */
export function noWidening(g: Genome = defaultGenome()): Genome {
  g.world.candleSight = 0;
  g.world.lampSight = 0;
  g.heat.torchSight = 0;
  return g;
}

// --- H1: hot and cold -----------------------------------------------------------------------------------------------

/**
 * The full room with every fire going (H1): the torch lit on its first wall spot (which lights the candle), then moved to
 * the second (which lights the cauldron), and the bowl's soup hot. The critter stands at `x`, where it sees all of them.
 */
export function lightEverything(s: SimState, x = 205): void {
  const torch = s.objects.find((o) => o.kind === 'torch')!;
  if (torch.state !== 'lit') step(s, [{ type: 'toggle', id: torch.id }]);
  run(s, 2);
  step(s, [{ type: 'move', id: torch.id, x: s.wallSpots![1], onto: -6 }]);
  run(s, 2);
  const bowl = s.objects.find((o) => o.kind === 'soup')!;
  if (bowl.state === 'empty') step(s, [{ type: 'toggle', id: bowl.id }]);
  bowl.temp = s.critters[0].genome.heat.hotSoup;
  // (11/22: the pot has a warmth of its own and takes 30 s to heat; here it has been lit a while, as the bowl's hot soup
  // says, so it is as hot as a lit cauldron always was before.)
  const pot = s.objects.find((o) => o.kind === 'cauldron');
  if (pot && pot.state === 'lit') pot.warmth = 1;
  s.critters[0].pet.x = x;
}

/**
 * Say a word at a thing, the way the player teaches a name: tap the thing (point at it), wait for it to look, say the word, and
 * pat. One go. Returns false if it couldn't see the thing.
 */
export function sayAt(s: SimState, cls: ClassName, word: string, opts: { pat?: boolean; events?: SimEvent[] } = {}): boolean {
  const { pat = true, events = [] } = opts;
  const c = CLASSES.indexOf(cls);
  runUntil(s, () => s.objects.some((o) => o.cls === c && o.present && inSight(s, s.critters[0], o)), ticks(15), events);
  const pointed = step(s, [{ type: 'point', cls: c }]);
  for (const e of pointed) events.push(e);
  if (pointed.some((e) => e.type === 'unseen')) return false;
  runUntil(s, () => s.critters[0].pet.attention === c, ticks(2), events);
  for (const e of typeAndSay(s, word)) events.push(e);
  if (pat) {
    for (const e of run(s, ticks(1))) events.push(e);
    for (const e of step(s, [{ type: 'pat' }])) events.push(e);
  }
  for (const e of run(s, ticks(2))) events.push(e);
  return true;
}

/** What a word means to the first critter now, as `kind:name` (or '' for nothing), and whether it knows it. */
export function meaningNow(s: SimState, word: string): { meaning: string; known: boolean; strength: number } {
  const w = s.critters[0].lang.words.find((x) => x.text === word);
  const m = w ? meaningOf(w) : null;
  return { meaning: m ? `${m.kind}:${meaningName(m)}` : '', known: !!w?.known, strength: m?.strength ?? 0 };
}

/**
 * A save as R1's build wrote it (version 15, the full room): the apple, no bread box, fountain or ice box, and (since H1
 * and H2a met on main, 11/21) none of H1 either: no torch or cauldron, no wall spots, no temperatures, no traits.
 */
export function asR1Save(s: SimState): string {
  const copy = JSON.parse(asVersion18Save(s)) as SimState;
  // (H2b: nor the plant's fruit, which came after.)
  const NEW_KINDS = ['breadbox', 'fountain', 'basket', 'torch', 'cauldron', 'fruit'];
  const NEW_CLASSES = ['bread box', 'fountain', 'basket', 'torch', 'lit torch', 'cauldron', 'lit cauldron', 'fruit', 'overripe fruit'];
  (copy as { version: number }).version = 15;
  delete copy.wallSpots;
  copy.objects = copy.objects.filter((o) => !NEW_KINDS.includes(o.kind));
  // (Nothing it held, nor your hand, is one of the things taken out: an R1 save can't hold a fruit. H2b review, 11/21.)
  for (const c of copy.critters) if (c.pet.holding >= 0 && !copy.objects.some((o) => o.id === c.pet.holding)) c.pet.holding = -1;
  if (copy.youHold >= 0 && !copy.objects.some((o) => o.id === copy.youHold)) copy.youHold = -1;
  for (const o of copy.objects) {
    delete o.temp;
    delete o.byFire;
    delete o.fillsAt;
  }
  for (const c of copy.critters) {
    delete (c.pet as Partial<Critter['pet']>).temp;
    delete (c.pet as Partial<Critter['pet']>).fever;
    delete (c.pet as Partial<Critter['pet']>).feverWarmth;
    // (Nor did it pin an action to a thing: that came with the H2b review.)
    delete (c.pet as Partial<Critter['pet']>).target;
    for (const w of c.lang.words) {
      delete (w as Partial<typeof w>).trait;
      delete (w as Partial<typeof w>).body;
    }
  }
  for (const o of copy.objects) {
    if (o.kind !== 'bread') continue;
    o.kind = 'food';
    o.state = '';
    delete o.agedSec;
  }
  delete (copy as { basket?: unknown }).basket;
  delete copy.fountain;
  for (const c of copy.critters) if (c.pet.attention >= 0 && NEW_CLASSES.includes(V18_CLASSES[c.pet.attention])) c.pet.attention = -1;
  const cur = { ...currentLayout(), classes: [...V18_CLASSES] };
  const old = { ...cur, classes: cur.classes.filter((x) => !NEW_CLASSES.includes(x)) };
  upgradeLayout(copy, cur, old);
  for (const c of copy.critters) c.genome.brain.instincts = c.genome.brain.instincts.filter((g) => !NEW_CLASSES.some((n) => g.input.endsWith(`:${n}`) || g.output === n));
  (copy as { layout: unknown }).layout = old;
  return JSON.stringify(copy);
}

/**
 * A real version 16 save (H1 and H2a, before H2b) of this room: no fruit, no fruit classes, no fever, the urn's water with
 * no warmth, words with links for hot and cold only, and the plant no further than its flower.
 */
/**
 * Where everything was in the full room before H3 laid it out in its areas (R1 to H2b; the fan bot, new in H3, off
 * over the middle, and away). For tests of how things work that were written against that layout: the lamp by the bed, the jambox
 * on the floor, the fountain far from the bed. The play mat stays where H3 put it (it is the room's, not the save's).
 */
const PRE_H3: Partial<Record<KindName, { x: number; on?: number }>> = {
  bread: { x: 271 }, ball: { x: 122 }, bed: { x: 14 }, candle: { x: 167 }, jack: { x: 185 }, doll: { x: 32 }, lamp: { x: 45 },
  trampoline: { x: 203 }, hand: { x: 122 }, platform: { x: 150 }, soup: { x: 232 }, jambox: { x: 221 }, plant: { x: 97 },
  urn: { x: 84 }, torch: { x: 176, on: WALL_SPOT }, cauldron: { x: 244 }, breadbox: { x: 258 }, fountain: { x: 322 },
  icebox: { x: 292, on: LOW_SHELF }, fruit: { x: 97 }, fan: { x: 200, on: AIR },
};
export function preH3Layout(s: SimState): SimState {
  if (s.room !== 'full') return s;
  s.structure = { stoop: 258, lowShelf: 292, ladder: 309, highShelf: 322 };
  s.wallSpots = [176, 244];
  for (const o of s.objects) {
    const p = PRE_H3[o.kind];
    if (!p) continue;
    o.x = p.x;
    o.homeX = p.x;
    o.on = p.on ?? FLOOR;
    // (There was no fan bot before H3: it is away, so it is nothing to look at.)
    if (o.kind === 'fan') o.present = false;
  }
  for (const c of s.critters) c.pet.x = 122;
  return s;
}

/** The classes as version 18 had them (11/22, before H3): the ice box was the basket, and there was no fan bot. */
/** (TE's classes, newer still, are in no old save.) */
const TE_CLASSES: string[] = ['leaf', 'picked flower', 'tea'];
const V18_CLASSES: string[] = (CLASSES as readonly string[]).filter((c) => c !== 'fan bot' && c !== 'turning fan bot' && !TE_CLASSES.includes(c)).map((c) => (c === 'ice box' ? 'basket' : c));

/**
 * A save as the build of 11/22 before H3 wrote it (version 18): the basket (holding up to 4, its kind and class
 * "basket", no state), no fan bot, one loaf and two fruit in the room, and none of H3's genome numbers (the fountain's
 * water tepid). Things stay where they are: loading lays the full room out in H3's areas anyway.
 */
export function asVersion18Save(s: SimState): string {
  const copy = JSON.parse(serialize(s)) as SimState;
  (copy as { version: number }).version = 18;
  const kept = new Set(copy.icebox ?? []);
  const held = new Set(copy.critters.map((c) => c.pet.holding));
  // (One loaf and two fruit: drop the spares that are away, and the fan bot.)
  let loaves = 0;
  let fruit = 0;
  copy.objects = copy.objects.filter((o) => {
    if (o.kind === 'fan' || o.kind === 'leaf' || o.kind === 'flower') return false;
    const away = !o.present && !kept.has(o.id) && !held.has(o.id) && copy.youHold !== o.id;
    if (o.kind === 'bread') return ++loaves <= 1 || !away ? true : (loaves--, false);
    if (o.kind === 'fruit') return o.fellAt !== undefined || !away || ++fruit <= 2 - copy.objects.filter((t) => t.kind === 'fruit' && t.fellAt !== undefined).length;
    return true;
  });
  for (const o of copy.objects) {
    delete o.dir;
    if (o.kind === 'urn' && o.state === 'tea') o.state = 'full';
    if (o.kind !== 'icebox') continue;
    (o as { kind: string }).kind = 'basket';
    o.state = '';
  }
  if (copy.icebox) (copy as { basket?: number[] }).basket = copy.icebox;
  delete copy.icebox;
  for (const c of copy.critters) {
    if (c.pet.attention >= 0 && (CLASSES[c.pet.attention] === 'fan bot' || CLASSES[c.pet.attention] === 'turning fan bot' || TE_CLASSES.includes(CLASSES[c.pet.attention]))) c.pet.attention = -1;
  }
  const cur = currentLayout();
  const old = { ...cur, classes: cur.classes.filter((x) => x !== 'fan bot' && x !== 'turning fan bot' && !TE_CLASSES.includes(x)) };
  upgradeLayout(copy, cur, old);
  (copy as { layout: unknown }).layout = { ...old, classes: old.classes.map((x) => (x === 'ice box' ? 'basket' : x)) };
  for (const o of copy.objects) o.cls = V18_CLASSES.indexOf(CLASSES[o.cls] === 'ice box' ? 'basket' : CLASSES[o.cls]);
  for (const c of copy.critters) {
    c.genome.brain.instincts = c.genome.brain.instincts
      .filter((g) => !['fan bot', 'turning fan bot', ...TE_CLASSES].some((n) => g.input.endsWith(`:${n}`) || g.output === n))
      .map((g) => ({ ...g, input: g.input.replace(':ice box', ':basket'), output: g.output === 'ice box' ? 'basket' : g.output }));
    const w = c.genome.world as Partial<Genome['world']> & { basketHolds?: number };
    w.basketHolds = 4;
    for (const k of ['iceboxHolds', 'fountainLullRange', 'fanSpeed', 'fanBlowRange'] as const) delete w[k];
    const h = c.genome.heat as Partial<Genome['heat']>;
    h.fountainWater = 0.5;
    for (const k of ['iceboxCold', 'iceboxHalfLifeSec', 'fanCold', 'fanRange'] as const) delete h[k];
    const b = c.genome.body as Partial<Genome['body']>;
    delete b.lullSleepShare;
    delete b.lullSleepTimes;
  }
  return JSON.stringify(copy);
}

/**
 * The room as a version 17 save (H2b, before 11/22's warmth, light and teaching report) had it: no warmth of the
 * cauldron's own, no temperature on the loaf, no commands counted, and no count of how its words were learned.
 */
export function asVersion17Save(s: SimState): string {
  const copy = JSON.parse(asVersion18Save(s)) as SimState;
  (copy as { version: number }).version = 17;
  for (const o of copy.objects) {
    delete o.warmth;
    if (o.kind === 'bread') delete o.temp;
  }
  for (const c of copy.critters) {
    delete (c.pet as Partial<Critter['pet']>).told;
    delete (c.pet as Partial<Critter['pet']>).obeyed;
    for (const w of c.lang.words) {
      delete w.heardAt;
      delete w.learnedIn;
    }
    // (Nor the genome numbers this pass added: a save fills them from the defaults.)
    const h = c.genome.heat as Partial<Genome['heat']>;
    for (const k of ['warmPerSec', 'warmFull', 'warmUpTo', 'bedBlanket', 'cauldronHeatSec', 'cauldronCoolHalfSec', 'hotBreadCalm', 'hotBreadFun', 'torchSight'] as const) delete h[k];
    delete (c.genome.world as Partial<Genome['world']>).lampSight;
    delete (c.genome.world as Partial<Genome['world']>).candleSight;
    delete (c.genome.lang as Partial<Genome['lang']>).obeyWithinSec;
    delete (c.genome.lang as Partial<Genome['lang']>).obeyKeep;
  }
  return JSON.stringify(copy);
}

export function asVersion16Save(s: SimState): string {
  // (11/22: from a version 17 save, so it has none of what version 18 added either.)
  const copy = JSON.parse(asVersion17Save(s)) as SimState;
  const NEW_CLASSES = ['fruit', 'overripe fruit'];
  (copy as { version: number }).version = 16;
  copy.objects = copy.objects.filter((o) => o.kind !== 'fruit');
  const kept = (copy as { basket?: number[] }).basket;
  if (kept) (copy as { basket?: number[] }).basket = kept.filter((id) => copy.objects.some((o) => o.id === id));
  for (const o of copy.objects) {
    if (o.kind === 'urn') delete o.temp;
    if (o.kind === 'plant' && !['sprout', 'seedling', 'leafy', 'bud', 'flower'].includes(o.state)) {
      o.state = 'flower';
      o.cls = CLASSES.indexOf('plant in flower');
    }
  }
  for (const c of copy.critters) {
    delete (c.pet as Partial<Critter['pet']>).fever;
    delete (c.pet as Partial<Critter['pet']>).feverWarmth;
    // (Nor did it pin an action to a thing: that came with the H2b review.)
    delete (c.pet as Partial<Critter['pet']>).target;
    for (const w of c.lang.words) w.body = w.body.slice(0, 2);
    c.lang.listening.body = c.lang.listening.body.slice(0, 2);
    if (c.pet.holding >= 0 && !copy.objects.some((o) => o.id === c.pet.holding)) c.pet.holding = -1;
  }
  if (copy.youHold >= 0 && !copy.objects.some((o) => o.id === copy.youHold)) copy.youHold = -1;
  for (const c of copy.critters) if (c.pet.attention >= 0 && NEW_CLASSES.includes(CLASSES[c.pet.attention])) c.pet.attention = -1;
  const cur = copy.layout;
  const old = { ...cur, classes: cur.classes.filter((x) => !NEW_CLASSES.includes(x)) };
  upgradeLayout(copy, cur, old);
  for (const c of copy.critters) c.genome.brain.instincts = c.genome.brain.instincts.filter((g) => !NEW_CLASSES.some((n) => g.input.endsWith(`:${n}`) || g.output === n));
  for (const c of copy.critters) delete (c.genome as Partial<typeof c.genome>).sick;
  (copy as { layout: unknown }).layout = old;
  return JSON.stringify(copy);
}

/**
 * GF step B: the doll's squeak is loud (loud.ts), heard to `LOUDS.squeak.reach` and frightening only within its `close`.
 * For a test about the squeak itself, put the doll right by the critter (on the floor, `by` along x) before squeezing.
 */
export function dollBy(s: SimState, me: Critter = s.critters[0], by = 4): WorldObject {
  const doll = s.objects.find((o) => o.kind === 'doll' && o.present)!;
  doll.x = me.pet.x + by;
  if (me.pet.z !== undefined) doll.z = me.pet.z;
  return doll;
}
