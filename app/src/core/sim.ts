// The simulation loop. No drawing, no timers, no browser: just state in, state out.
//
//   const pet = createSim(seed);
//   const events = step(pet, commands);   // advances one tick (a tenth of a simulated second)
//
// Same seed + same commands on the same ticks = the same run, every time.

import {
  ATT,
  DEC,
  addMissingInstincts,
  applyInstincts,
  attentionInputs,
  decisionInputs,
  fadeFraction,
  fadeResponsible,
  markResponsible,
  newTract,
  attentionInputLabels,
  decisionInputLabels,
  remapTract,
  reinforce,
  punishOnly,
  aboutTheThing,
  settle,
  tractScore,
} from './brain.ts';
import {
  applyDriveChanges,
  driftDrive,
  fadePerTick,
  injectPunishment,
  injectReward,
  raiseDrive,
  reduceDrive,
  tickChemistry,
} from './chemistry.ts';
import type { Genome } from './genome.ts';
import { RETUNED_V11, RETUNED_V12, completeGenome, defaultGenome, retune } from './genome.ts';
import { effortOf, exertion, walkEffort } from './body.ts';
import { felt, freshness, sourceOf, wears } from './mind.ts';
import { inLow, lowMods, lowName } from './low.ts';
import { CRITTER, closeTo, coolTo, critterOfBody, otherOf, thingOfClass, tickAffinity, warmTo } from './others.ts';
import {
  actionInFocus,
  aimedAtOther,
  confirmPending,
  cryWordsIn,
  denyPending,
  doubtWord,
  echoFor,
  feelStrength,
  forgetWord,
  hear,
  isGuessing,
  missPending,
  pendingLive,
  recallPending,
  meaningOf,
  shownOf,
  shownText,
  startListening,
  thingNamedIn,
  wordFor,
} from './language.ts';
import { nextNoise, nextRandom, seedRng } from './rng.ts';
import type { Critter, ClassName, Command, DriveName, GlimmerPair, HeardWord, KindName, Layout, LayoutKey, RoomName, SimEvent, SimState, Tract, VerbName, WordEntry, WorldObject } from './types.ts';
import { CLASSES, DRIVES, KINDS, RENAMED, RETIRED, RETIRED_KINDS, TICK_HZ, VERBS, WHO, YELPS, currentLayout } from './types.ts';
import type { Affordance } from './world.ts';
import {
  GRABBABLE,
  KIND_DEFS,
  PLANT_STAGES,
  plantStageSec,
  underWindow,
  PLATFORM_HALF_WIDTH,
  canGoOnPlatform,
  ROOMS,
  affordanceFor as affordanceFrom,
  classIndexFor,
  BALL_FRICTION_PER_SEC,
  BALL_KICK_SPEED,
  BALL_ROLL_SPEED,
  BOUNCE_KEEP,
  CLASS_DEFS,
  DOLL_SQUEAK,
  JACK_POP,
  HEARD_QUIET,
  MAT_LEFT,
  MAT_RIGHT,
  NO_RELIEF_BELOW,
  NUDGE_LIMIT,
  NUDGE_STEP,
  ROOM_MARGIN,
  SELF_CARE_RELIEF,
  STOP_SPEED,
  TOUCH_VERBS,
  VERB_DEFS,
  YELP_SOUNDS,
  givesOffPull,
  sensesOf,
} from './world.ts';

/** Score shown for a class the pet can't see right now. */
export const HIDDEN_SCORE = -99;

const LONELINESS = DRIVES.indexOf('loneliness');
const DISTRESS = DRIVES.indexOf('distress');
const TIREDNESS = DRIVES.indexOf('tiredness');
const BOREDOM = DRIVES.indexOf('boredom');
const FEAR = DRIVES.indexOf('fear');
const PAIN = DRIVES.indexOf('pain');
const LEAVE = VERBS.indexOf('leave');
const WAIT = VERBS.indexOf('wait');
const SLEEP = VERBS.indexOf('sleep');
const WAKE_UP = VERBS.indexOf('wake up');
const EAT = VERBS.indexOf('eat');
const FOOD = CLASSES.indexOf('food');
const SELF = WHO.indexOf('self');
const HURT = YELPS.indexOf('hurt');
const DELIGHTED = YELPS.indexOf('delighted');

function zeros(n: number): number[] {
  return new Array<number>(n).fill(0);
}

/** How wide its room is, in room units. */
export function roomWidth(s: SimState): number {
  return ROOMS[s.room].width;
}

function clampRoom(s: SimState, x: number): number {
  return Math.min(roomWidth(s) - ROOM_MARGIN, Math.max(ROOM_MARGIN, x));
}

/** Where on a floating platform something can be: along its top, inside the room's walls. */
function onPlatformX(s: SimState, platform: WorldObject, x: number): number {
  return clampRoom(s, Math.min(platform.x + PLATFORM_HALF_WIDTH, Math.max(platform.x - PLATFORM_HALF_WIDTH, x)));
}

/** The platform the pet is up on, if it is. */
function perchOf(s: SimState, me: Critter): WorldObject | undefined {
  return me.pet.perch >= 0 ? s.objects.find((o) => o.id === me.pet.perch && o.present) : undefined;
}

function secToTicks(sec: number): number {
  return Math.max(1, Math.round(sec * TICK_HZ));
}

/** A thing in the room as it is when the room is new. */
function newObject(id: number, kind: KindName, x: number): WorldObject {
  const state = KIND_DEFS[kind].states[0] ?? '';
  // (The player's hand is away until the pointer comes over the room.)
  return { id, kind, state, cls: classIndexFor(kind, state), x, vx: 0, homeX: x, present: !KIND_DEFS[kind].away, returnsAt: -1, on: -1, catchAt: -1, catchPull: 0 };
}

/** How many one-minute buckets the jambox keeps of how much it has played. */
const JAM_MINUTES = 10;

/** No more than two critters for now (Rob, 11/21). */
export const MAX_CRITTERS = 2;

/**
 * A newborn pet. `room` is what is around it: the classic room is the first three things (the tests and the older
 * measurements use it, so their numbers stay comparable); the page uses the full room. It is the room's first critter;
 * `addCritter` brings in a second (C1a).
 */
export function createSim(seed: number, genome: Genome = defaultGenome(), room: RoomName = 'classic'): SimState {
  const objects: WorldObject[] = ROOMS[room].things.map((r, i) => newObject(i, r.kind, r.x));
  return {
    version: 14,
    layout: currentLayout(),
    room,
    tick: 0,
    rng: seedRng(seed),
    critters: [newborn(0, genome, ROOMS[room].petX)],
    selected: 0,
    objects,
    seen: true,
    youHold: -1,
    jam: { until: -1, log: zeros(JAM_MINUTES), minute: 0 },
    plant: { grownSec: 0, wateredUntil: -1 },
    // (The world's numbers are the first critter's genes: see `worldGenome`.)
    urn: { drinks: genome.world.urnDrinks },
    glimmer: newGlimmer(),
  };
}

/** A newborn critter with these genes, at x: no words, nothing learned but its instincts. */
function newborn(id: number, genome: Genome, x: number): Critter {
  // Copy the genome so the critter owns its own, and so it is plain data like everything else.
  const g = JSON.parse(JSON.stringify(genome)) as Genome;
  const attention = newTract(ATT.size, CLASSES.length);
  const decision = newTract(DEC.size, VERBS.length);
  applyInstincts(g, attention, decision);
  return {
    id,
    genome: g,
    chem: {
      drives: DRIVES.map((d) => g.chem.drives[d].start),
      reward: 0,
      punishment: 0,
      yuck: 0,
      health: 1,
    },
    brain: {
      attention,
      decision,
      attentionFatigue: zeros(CLASSES.length),
      actionFatigue: zeros(VERBS.length),
      heardNoun: zeros(CLASSES.length),
      heardVerb: zeros(VERBS.length),
      pointed: zeros(CLASSES.length),
      shown: zeros(CLASSES.length),
      called: 0,
      selected: 0,
      tried: zeros(VERBS.length),
      attentionScores: zeros(CLASSES.length),
      actionScores: zeros(VERBS.length),
      redecideAt: 0,
    },
    lang: {
      words: [],
      nounTrace: zeros(CLASSES.length),
      verbTrace: zeros(VERBS.length),
      yelpTrace: zeros(YELPS.length),
      listening: {
        tick: -1,
        noun: zeros(CLASSES.length),
        verb: zeros(VERBS.length),
        who: zeros(WHO.length),
        feel: zeros(DRIVES.length),
        yelp: zeros(YELPS.length),
      },
      pending: { texts: [], since: -1, until: -1, guessing: false, holdUntil: -1 },
      lastKnown: { texts: [], tick: -1 },
      actedOn: { texts: [], tick: -1, action: 0, cls: -1 },
      aim: { at: -1, cls: -1, amount: 0 },
    },
    pet: {
      x,
      facing: 1,
      attention: -1,
      action: 0,
      previousAction: 0,
      phase: 'act',
      phaseTicks: 0,
      effectDone: true,
      prompted: false,
      actionStartedAt: 0,
      said: { text: '', tick: -1 },
      lastSpokeAt: -1,
      lastPattedAt: -1,
      lastScoldedAt: -1,
      calledAt: -1,
      ill: false,
      low: zeros(DRIVES.length),
      deathClock: zeros(DRIVES.length),
      dead: false,
      diedOf: -1,
      diedAt: -1,
      lastSobAt: -1,
      used: {},
      lastYelp: { kind: -1, tick: -1 },
      yelpReadyAt: 0,
      lastFeltAt: -1,
      handFed: false,
      startled: false,
      holding: -1,
      asleep: false,
      wakeAt: -1,
      perch: -1,
      squeaksHeard: 0,
      squeakAt: -1,
      patsAsleep: [],
      cureUntil: -1,
      cureDrives: zeros(DRIVES.length),
      expects: {},
      letDown: { kind: '', drive: -1, until: -1 },
      tiltUntil: -1,
    },
    social: { affinity: g.social.affinityStart },
  };
}

/**
 * The genes the room's own numbers come from (how fast the plant grows, how long the music plays, how many drinks the urn
 * holds): the first critter's. Every critter is born with the same ones (C1a), so it only matters which is asked.
 */
export function worldGenome(s: SimState): Genome {
  return s.critters[0].genome;
}

/** No glimmers yet: the doll and the bed ready to pay. */
function newGlimmer(): SimState['glimmer'] {
  return { dollBedArmed: true, dollBedApartSince: -1, shows: [] };
}

/** How many sources it can be used to at once, and how long a source's name can be (so a broken save can't be huge). */
const USED_MAX = 200;
const USED_NAME_MAX = 80;

export function serialize(s: SimState): string {
  return JSON.stringify(s);
}

/** What loading an older save changed, so the page can say so. */
export interface LoadNotes {
  /** It was born without the urge to eat when hungry (a pet from before the 5th pass), and has been given it. */
  gaveEatingUrge: boolean;
  /**
   * The instincts it was born without and has now been given, as "input -> output": the urge to eat (a pet from before
   * the 5th pass), and listening for words about things and actions that are new since it was saved.
   */
  addedInstincts: string[];
  /** Things its room has now that it was saved without (a candle, a jack-in-the-box...). */
  addedThings: KindName[];
  /** Things taken out of the room since it was saved (the platform, in the tenth pass). */
  removedThings: string[];
  /** Words it knew for something taken out (the platform, climb, get down), now forgotten. As the player spelled them. */
  forgotWords: string[];
  /** The room got bigger since it was saved, and each thing is in its new place. */
  respread: boolean;
  /** The lava lamp turns on and off now (thirteenth pass), and it came in switched off. */
  lampOff: boolean;
  /**
   * A feeling was at its worst when it was saved (twelfth pass: a feeling at its worst too long now kills it), and has
   * been brought down to just inside its low state, so there is time to help.
   */
  eased: boolean;
}

/** How the arrays of a save from before the ninth pass (version 6 and earlier) were laid out. */
export const LAYOUT_V6: Layout = {
  classes: ['food', 'ball', 'bed'],
  verbs: ['wait', 'come', 'leave', 'push', 'hit', 'eat', 'rest', 'jump', 'look'],
  drives: ['hunger', 'tiredness', 'boredom', 'loneliness', 'distress'],
  states: [],
};

/**
 * Read a save's names as this build's (see RENAMED in types.ts): in its layout, and in its genome's list of instincts.
 * The arrays are laid out by the layout, so renaming it is all it takes for what it learned to carry over.
 */
function renameOldNames(s: SimState, me: Critter): void {
  const layout = s.layout as Partial<Layout> | undefined;
  if (!layout || typeof layout !== 'object') return;
  for (const kind of ['classes', 'verbs', 'drives', 'states'] as (LayoutKey)[]) {
    const names = layout[kind];
    if (!Array.isArray(names)) continue;
    // (Only when the new name isn't there already: two cells with one name would be refused below.)
    layout[kind] = names.map((n) => (typeof n === 'string' && RENAMED[kind][n] && !names.includes(RENAMED[kind][n]) ? RENAMED[kind][n] : n));
  }
  const all: Record<string, string> = Object.assign({}, ...Object.values(RENAMED));
  const instincts = me.genome?.brain?.instincts;
  if (!Array.isArray(instincts)) return;
  const fix = (label: string): string =>
    label
      .split('+')
      .map((part) => {
        const at = part.indexOf(':');
        const name = part.slice(at + 1);
        return all[name] ? `${part.slice(0, at + 1)}${all[name]}` : part;
      })
      .join('+');
  for (const g of instincts) {
    if (!g || typeof g !== 'object') continue;
    if (typeof g.input === 'string') g.input = fix(g.input);
    if (typeof g.output === 'string' && all[g.output]) g.output = all[g.output];
  }
}

/** Is this name one that was taken out on purpose (see RETIRED in types.ts)? */
function retiredName(kind: LayoutKey, name: string): boolean {
  return RETIRED[kind].includes(name);
}

/**
 * Take out of a save everything that is no longer in the game (the ninth pass's platform, climbing and getting down),
 * before it is laid out for this build. Words whose main meaning was one of them are forgotten: "climb" would mean
 * nothing now, and a known word for nothing would only confuse. Words that merely had a faint link keep their meaning.
 * What it was doing, if that is gone, becomes waiting. Returns the words forgotten (as spelled) and the things removed.
 */
function retireOldThings(s: SimState, from: Layout): { forgot: string[]; removed: string[] } {
  const forgot: string[] = [];
  const removed: string[] = [];
  if (Array.isArray(s.objects)) {
    s.objects = s.objects.filter((o) => {
      const gone = !!o && typeof o === 'object' && RETIRED_KINDS.includes(o.kind);
      if (gone) {
        removed.push(o.kind);
        // (Nothing retired could be held, but if it was, the critter lets go of it.)
        for (const me of s.critters) if (o.id === me.pet.holding) me.pet.holding = -1;
      }
      return !gone;
    });
  }
  for (const me of s.critters) forgot.push(...retireOldThingsOf(s, me, from));
  return { forgot, removed };
}

/** What one critter knew of things taken out: see retireOldThings. Returns the words it forgot. */
function retireOldThingsOf(s: SimState, me: Critter, from: Layout): string[] {
  const forgot: string[] = [];
  if (Array.isArray(me.lang.words)) {
    me.lang.words = me.lang.words.filter((w) => {
      if (!w || typeof w !== 'object') return true;
      let best = 0;
      let bestName: { kind: LayoutKey; name: string } | null = null;
      const look = (links: unknown, names: string[], kind: LayoutKey): void => {
        if (!Array.isArray(links) || links.length !== names.length) return;
        links.forEach((v, i) => {
          if (typeof v === 'number' && v > best) {
            best = v;
            bestName = { kind, name: names[i] };
          }
        });
      };
      look(w.noun, from.classes, 'classes');
      look(w.verb, from.verbs, 'verbs');
      // (Its name, its feelings and its cries are never retired; they only take part in "which is strongest".)
      for (const other of [w.who, w.feel, w.yelp]) {
        if (Array.isArray(other)) for (const v of other) if (typeof v === 'number' && v > best) {
          best = v;
          bestName = null;
        }
      }
      const gone = bestName !== null && retiredName((bestName as { kind: LayoutKey }).kind, (bestName as { name: string }).name);
      if (gone) forgot.push(typeof w.text === 'string' ? (typeof w.spelling === 'string' ? w.spelling : w.text) : '?');
      return !gone;
    });
    if (me.lang.pending && Array.isArray(me.lang.pending.texts)) {
      me.lang.pending.texts = me.lang.pending.texts.filter((t) => me.lang.words.some((w) => w && w.text === t));
    }
  }
  const p = me.pet;
  const wait = from.verbs.indexOf('wait');
  const doing = (i: unknown): string | undefined => (Number.isInteger(i) ? from.verbs[i as number] : undefined);
  if (doing(p.action) !== undefined && retiredName('verbs', doing(p.action)!)) {
    p.action = wait;
    p.phase = 'act';
    p.effectDone = true;
    me.brain.redecideAt = s.tick;
  }
  if (doing(p.previousAction) !== undefined && retiredName('verbs', doing(p.previousAction)!)) p.previousAction = wait;
  if (Number.isInteger(p.attention) && p.attention >= 0 && retiredName('classes', from.classes[p.attention] ?? '')) {
    p.attention = -1;
    me.brain.redecideAt = s.tick;
  }
  // Inborn connections about something that is gone go with it.
  const names = (label: string): string[] => (label === 'bias' ? [] : label.split('+').map((part) => part.slice(part.indexOf(':') + 1)));
  const isRetired = (n: string): boolean => RETIRED.classes.includes(n) || RETIRED.verbs.includes(n) || RETIRED.states.includes(n);
  me.genome.brain.instincts = me.genome.brain.instincts.filter((g) => ![...names(g.input), g.output].some(isRetired));
  return forgot;
}

function sameLayout(a: Layout, b: Layout): boolean {
  const same = (x: string[], y: string[]): boolean => x.length === y.length && x.every((n, i) => n === y[i]);
  return same(a.classes, b.classes) && same(a.verbs, b.verbs) && same(a.drives, b.drives) && same(a.states, b.states) && !!a.holds === !!b.holds;
}

function isLayout(l: unknown): l is Layout {
  const names = (a: unknown): boolean => Array.isArray(a) && a.every((n) => typeof n === 'string');
  const o = l as Layout;
  return !!o && typeof o === 'object' && names(o.classes) && names(o.verbs) && names(o.drives) && names(o.states) && (o.holds === undefined || typeof o.holds === 'boolean');
}

/**
 * Lay a save's arrays out again for this build's classes, actions, drives and states, matching by name.
 * Everything it had keeps its value; anything new starts as it would at birth. An array that is not the shape its
 * own layout says is left alone, so the checks that follow refuse the save instead of this quietly repairing it.
 */
export function upgradeLayout(s: SimState, from: Layout, to: Layout = currentLayout()): void {
  for (const me of s.critters) upgradeLayoutOf(me, from, to);
  const index = (i: unknown, fromNames: readonly string[], toNames: readonly string[], none: number): number =>
    Number.isInteger(i) && (i as number) >= 0 && (i as number) < fromNames.length ? toNames.indexOf(fromNames[i as number]) : (i as number) === -1 ? -1 : none;
  // Each thing keeps its place and what it looks like. (Kinds are only ever added, so every old one is still here.)
  if (Array.isArray(s.objects)) {
    for (const o of s.objects) {
      if (!o || typeof o !== 'object') continue;
      o.cls = index(o.cls, from.classes, to.classes, -2);
    }
  }
  s.layout = to;
}

/** One critter's arrays, laid out again (see upgradeLayout). */
function upgradeLayoutOf(me: Critter, from: Layout, to: Layout): void {
  const remap = (arr: unknown, fromNames: readonly string[], toNames: readonly string[], fill: (name: string) => number): number[] => {
    if (!Array.isArray(arr) || arr.length !== fromNames.length) return arr as number[];
    return toNames.map((n) => {
      const i = fromNames.indexOf(n);
      return i >= 0 ? (arr[i] as number) : fill(n);
    });
  };
  const zero = (): number => 0;
  const byClass = (a: unknown): number[] => remap(a, from.classes, to.classes, zero);
  const byVerb = (a: unknown): number[] => remap(a, from.verbs, to.verbs, zero);
  const byDrive = (a: unknown): number[] => remap(a, from.drives, to.drives, zero);
  const index = (i: unknown, fromNames: readonly string[], toNames: readonly string[], none: number): number =>
    Number.isInteger(i) && (i as number) >= 0 && (i as number) < fromNames.length ? toNames.indexOf(fromNames[i as number]) : (i as number) === -1 ? -1 : none;

  me.chem.drives = remap(me.chem.drives, from.drives, to.drives, (n) => me.genome.chem.drives[n as keyof Genome['chem']['drives']]?.start ?? 0);
  const b = me.brain;
  b.attentionFatigue = byClass(b.attentionFatigue);
  b.heardNoun = byClass(b.heardNoun);
  b.pointed = byClass(b.pointed);
  b.shown = byClass(b.shown);
  b.attentionScores = remap(b.attentionScores, from.classes, to.classes, () => HIDDEN_SCORE);
  b.actionFatigue = byVerb(b.actionFatigue);
  b.heardVerb = byVerb(b.heardVerb);
  b.tried = byVerb(b.tried);
  b.actionScores = byVerb(b.actionScores);
  const tractOk = (t: Tract | undefined, nIn: number, nOut: number): boolean =>
    !!t && t.nIn === nIn && t.nOut === nOut && [t.excFast, t.excSlow, t.inhFast, t.inhSlow, t.responsible].every((a) => Array.isArray(a) && a.length === nIn * nOut);
  const attFrom = attentionInputLabels(from);
  const decFrom = decisionInputLabels(from);
  if (tractOk(b.attention, attFrom.length, from.classes.length)) b.attention = remapTract(b.attention, attFrom, from.classes, attentionInputLabels(to), to.classes);
  if (tractOk(b.decision, decFrom.length, from.verbs.length)) b.decision = remapTract(b.decision, decFrom, from.verbs, decisionInputLabels(to), to.verbs);
  const l = me.lang;
  l.nounTrace = byClass(l.nounTrace);
  l.verbTrace = byVerb(l.verbTrace);
  if (l.listening) {
    l.listening.noun = byClass(l.listening.noun);
    l.listening.verb = byVerb(l.listening.verb);
    l.listening.feel = byDrive(l.listening.feel);
  }
  if (Array.isArray(l.words)) {
    for (const w of l.words) {
      if (!w || typeof w !== 'object') continue;
      w.noun = byClass(w.noun);
      w.verb = byVerb(w.verb);
      w.feel = byDrive(w.feel);
    }
  }
  const p = me.pet;
  p.low = byDrive(p.low);
  p.deathClock = byDrive(p.deathClock);
  if (Array.isArray(p.cureDrives)) p.cureDrives = byDrive(p.cureDrives);
  if (p.expects && typeof p.expects === 'object') for (const k of Object.keys(p.expects)) if (Array.isArray(p.expects[k])) p.expects[k] = byDrive(p.expects[k]);
  p.attention = index(p.attention, from.classes, to.classes, -2);
  p.action = index(p.action, from.verbs, to.verbs, -2);
  p.previousAction = index(p.previousAction, from.verbs, to.verbs, -2);
}

/** The instincts of today's newborn that involve anything (a thing, an action, a drive or a state) a save's layout lacks. */
function instinctsNewSince(from: Layout): Genome['brain']['instincts'] {
  const known = new Set<string>([...from.classes, ...from.verbs, ...from.drives, ...from.states]);
  const names = (label: string): string[] =>
    label === 'bias'
      ? []
      : label.split('+').map((part) => part.slice(part.indexOf(':') + 1));
  return defaultGenome().brain.instincts.filter((g) => [...names(g.input), g.output].some((n) => !known.has(n)));
}

/**
 * Load a save. A save from an older build gets any missing genome numbers filled in from the
 * defaults, and the urge to eat when hungry if it was born without it. Anything whose shape doesn't
 * match what this build expects is refused, so a broken save can never half-load and poison the maths.
 */
export function deserialize(json: string): SimState {
  return deserializeWithNotes(json).state;
}

/**
 * A save from before C1a (version 13 and older): one pet, whose genes, body and mind were kept on the room itself. Since
 * version 14 they are the room's first critter.
 */
type OneCritterSave = Omit<SimState, 'version' | 'critters' | 'selected'> & Omit<Critter, 'id' | 'social'> & { version: number };

function notASave(): never {
  throw new Error('Not a Critters save this version can read');
}

export function deserializeWithNotes(json: string): { state: SimState; notes: LoadNotes } {
  const bad = notASave;
  const raw = JSON.parse(json) as { version?: unknown; critters?: unknown; selected?: unknown } | null;
  if (!raw || typeof raw !== 'object') bad();
  /** The version it was saved as, before the upgrades below. */
  const savedVersion = raw!.version as number;
  let respread = false;
  let capped = false;
  let s: SimState;
  if (savedVersion === 14) {
    s = raw as SimState;
    const ids = Array.isArray(s.critters) ? s.critters.map((c) => (c && typeof c === 'object' ? c.id : NaN)) : [];
    if (
      !Array.isArray(s.critters) ||
      s.critters.length < 1 ||
      s.critters.length > MAX_CRITTERS ||
      !ids.every((id) => Number.isInteger(id) && id >= 0 && id < MAX_CRITTERS) ||
      new Set(ids).size !== ids.length ||
      !Number.isInteger(s.selected) ||
      !ids.includes(s.selected)
    )
      bad();
    for (const me of s.critters) if (!me.genome || !me.brain || !me.pet || !me.chem || !me.lang) bad();
    for (const me of s.critters) me.genome = completeGenome(me.genome);
  } else {
    const flat = raw as OneCritterSave;
    if (!flat.genome || !flat.brain || !flat.pet || !flat.chem || !flat.lang) bad();
    ({ respread, capped } = upgradeOneCritterSave(flat));
    s = oneCritterRoom(flat);
  }
  for (const me of s.critters) fillCritter(s, me);
  if (s.glimmer && typeof s.glimmer === 'object') delete (s.glimmer as { habit?: unknown }).habit;
  return loadRoom(s, savedVersion, respread, capped);
}

/**
 * The room as a one-critter save (version 13 and older) had it: the first critter's genes, body and mind on the room
 * itself. For tests and measurements that make a save the way an older build wrote it; the game never writes one.
 */
// (Typed as JSON.parse is, since a test then edits it by hand.)
export function asOneCritterSave(s: SimState): ReturnType<typeof JSON.parse> {
  const copy = JSON.parse(JSON.stringify(s)) as Record<string, unknown> & SimState;
  const first = copy.critters[0] as unknown as Record<string, unknown>;
  delete first.id;
  delete first.social;
  delete (copy as Partial<SimState>).critters;
  delete (copy as Partial<SimState>).selected;
  return { ...copy, ...first, version: 13 };
}

/** A version 13 save, up to date, as a room whose first (and only) critter is its pet. */
function oneCritterRoom(flat: OneCritterSave): SimState {
  const { genome, chem, brain, lang, pet, ...room } = flat;
  return { ...room, version: 14, critters: [{ id: 0, genome, chem, brain, lang, pet, social: { affinity: genome.social.affinityStart } }], selected: 0 };
}

/**
 * Bring a save from an older build (versions 2 to 13, one pet) up to version 13, the last one-critter version. Returns
 * whether its room got bigger since (each thing to its new place) and whether a feeling at its worst was eased.
 */
function upgradeOneCritterSave(flat: OneCritterSave): { respread: boolean; capped: boolean } {
  const bad = notASave;
  // (The room and its pet are one object in these saves.)
  const s = flat;
  const me = flat;
  me.genome = completeGenome(me.genome);
  // A pet saved before health existed: it starts out well. (Its instincts stay as they were.)
  if (me.pet.prompted === undefined) me.pet.prompted = false;
  if (me.pet.startled === undefined) me.pet.startled = false;
  if ((s.version as number) === 2) {
    (s as { version: number }).version = 3;
    if (me.chem.health === undefined) me.chem.health = 1;
    if (me.pet.ill === undefined) me.pet.ill = false;
  }
  // Version 3 had no feeling words or cries: every word gets empty links for them, and the pet has never cried out.
  if ((s.version as number) === 3) {
    (s as { version: number }).version = 4;
    const words = (me.lang as { words?: unknown }).words;
    if (Array.isArray(words)) {
      for (const w of words as Partial<Critter['lang']['words'][number]>[]) {
        if (!w || typeof w !== 'object') continue;
        if (w.feel === undefined) w.feel = zeros(DRIVES.length);
        if (w.yelp === undefined) w.yelp = zeros(YELPS.length);
      }
    }
    if (me.lang.yelpTrace === undefined) me.lang.yelpTrace = zeros(YELPS.length);
    if (me.lang.listening && me.lang.listening.feel === undefined) me.lang.listening.feel = zeros(DRIVES.length);
    if (me.lang.listening && me.lang.listening.yelp === undefined) me.lang.listening.yelp = zeros(YELPS.length);
    if (me.pet.lastYelp === undefined) me.pet.lastYelp = { kind: -1, tick: -1 };
    if (me.pet.yelpReadyAt === undefined) me.pet.yelpReadyAt = 0;
    if (me.pet.lastFeltAt === undefined) me.pet.lastFeltAt = -1;
    if (me.lang.pending && me.lang.pending.holdUntil === undefined) me.lang.pending.holdUntil = -1;
  }
  // Version 4 had no tapping the pet.
  if ((s.version as number) === 4) {
    (s as { version: number }).version = 5;
    if (me.brain.selected === undefined) me.brain.selected = 0;
  }
  // Version 5 had no hand-feeding.
  if ((s.version as number) === 5) {
    (s as { version: number }).version = 6;
    if (me.pet.handFed === undefined) me.pet.handFed = false;
  }
  // Version 6 had three things (food, ball, bed), nine actions and five drives, and no record of its own layout.
  // Every save from then came from the page, so it lives in the full room.
  if ((s.version as number) === 6) {
    (s as { version: number }).version = 7;
    s.layout = LAYOUT_V6;
    s.room = 'full';
    if (Array.isArray(s.objects)) {
      for (const o of s.objects as Partial<WorldObject>[]) {
        if (!o || typeof o !== 'object') continue;
        if (o.kind === undefined && Number.isInteger(o.cls)) o.kind = LAYOUT_V6.classes[o.cls as number] as KindName;
        if (o.state === undefined) o.state = '';
        // The play mat is narrower since the ninth pass (the jack-in-the-box stands beside it): a thing that lives on
        // the mat is put back inside its edges, rather than jumping there the next time it rolls.
        if (typeof o.homeX === 'number' && typeof o.x === 'number' && o.homeX >= MAT_LEFT && o.homeX <= MAT_RIGHT) {
          o.x = Math.min(MAT_RIGHT, Math.max(MAT_LEFT, o.x));
        }
      }
    }
  }
  // Saves from before grab and carry (earlier version 7 builds included) were holding nothing.
  if ((s.version as number) === 7 && me.pet.holding === undefined) me.pet.holding = -1;
  // Version 7 (the ninth pass) had a platform to climb (and the pet could be up on it), a room half as wide, no sleep.
  let respread = false;
  if ((s.version as number) === 7) {
    (s as { version: number }).version = 8;
    delete (me.pet as Partial<Critter['pet']> & { perch?: unknown }).perch;
    // (No build before this one could sleep: whatever an older save says, it wakes up awake.)
    me.pet.asleep = false;
    me.pet.wakeAt = -1;
    respread = s.room === 'full';
  }
  // Version 8 (the tenth pass) had no floating platform, soup or squeaking doll, and a narrower room (170).
  if ((s.version as number) === 8) {
    (s as { version: number }).version = 9;
    me.pet.perch = -1;
    me.pet.squeaksHeard = 0;
    me.pet.squeakAt = -1;
    if (s.room === 'full') respread = true;
  }
  // Version 9 had a small platform nothing could be put on.
  if ((s.version as number) === 9) {
    (s as { version: number }).version = 10;
    if (Array.isArray(s.objects)) for (const o of s.objects) if (o && typeof o === 'object') o.on = -1;
  }
  // Version 10 (the eleventh pass) had one "ill" state from hunger and tiredness, nothing died, upset, sore and scared
  // faded, and there was no jambox, throwing, showing or eye-catches. A pet from then: no low state or death clock yet;
  // a feeling at its worst is brought down to just inside its low state, so the pet shows it first and has time
  // (Rob: a save from before must not die the moment it loads); and the numbers whose meaning changed take today's values.
  let capped = false;
  if ((s.version as number) === 10) {
    (s as { version: number }).version = 11;
    const D0 = Array.isArray(me.chem.drives) ? me.chem.drives.length : 0;
    const p = me.pet as Partial<Critter['pet']>;
    p.low = zeros(D0);
    p.deathClock = zeros(D0);
    p.dead = false;
    p.diedOf = -1;
    p.diedAt = -1;
    p.lastSobAt = -1;
    (p as { squeakHabit?: number }).squeakHabit = typeof p.squeaksHeard === 'number' && Number.isFinite(p.squeaksHeard) ? p.squeaksHeard : 0;
    if (Array.isArray(me.chem.drives)) {
      const cap = me.genome.low.above + 0.1;
      me.chem.drives = me.chem.drives.map((v) => {
        if (typeof v === 'number' && v > cap) {
          capped = true;
          return cap;
        }
        return v;
      });
    }
    me.chem.health = 1;
    me.brain.shown = zeros(Array.isArray(me.brain.pointed) ? me.brain.pointed.length : 0);
    if (Array.isArray(s.objects)) for (const o of s.objects) if (o && typeof o === 'object') {
      o.catchAt = -1;
      o.catchPull = 0;
    }
    s.seen = true;
    s.youHold = -1;
    s.jam = { until: -1, log: zeros(JAM_MINUTES), minute: 0 };
    retune(me.genome, defaultGenome(), RETUNED_V11);
  }
  // Version 11 (the twelfth pass): a pat never woke it, sleep rested it less. (Thirteenth pass, 11/20.)
  // It had no plant or water urn, and a narrower room (205), so things move to their new places.
  if ((s.version as number) === 11) {
    (s as { version: number }).version = 12;
    if (me.pet && typeof me.pet === 'object') {
      me.pet.patsAsleep = [];
      me.pet.cureUntil = -1;
      me.pet.cureDrives = zeros(Array.isArray(me.chem.drives) ? me.chem.drives.length : 0);
    }
    s.plant = { grownSec: 0, wateredUntil: -1 };
    s.urn = { drinks: me.genome.world.urnDrinks };
    s.glimmer = newGlimmer();
    if (s.room === 'full') respread = true;
    retune(me.genome, defaultGenome(), RETUNED_V12);
  }
  // Version 12 (the thirteenth pass and the effort build): no fixing a known word, no praise or scold words. (Pass 15.)
  if ((s.version as number) === 12) (s as { version: number }).version = 13;
  if (s.version !== 13) bad();
  return { respread, capped };
}

/**
 * What a critter in a save may be missing from builds since its version came out (filled the same way for every
 * critter): what it acted on, its doubts and aim (pass 15), a yuck's lesson, what it is used to and expects (11/21).
 */
function fillCritter(s: SimState, me: Critter): void {
  // (C1a: it has only ever known itself, so it starts out liking another critter as little as a newborn does.)
  if (!me.social || typeof me.social !== 'object') me.social = { affinity: me.genome?.social?.affinityStart ?? 0.1 };
  // (Pass 15: nothing it acted on yet, no word in doubt, no "no candle" on its way, not tilting its head. Filled for a
  // version 12 save, and for a version 13 one from before the praise and scold words.)
  if (me.lang && typeof me.lang === 'object') {
    if (!me.lang.lastKnown) me.lang.lastKnown = { texts: [], tick: -1 };
    if (!me.lang.actedOn) me.lang.actedOn = { texts: [], tick: -1, action: 0, cls: -1 };
    if (!me.lang.aim) me.lang.aim = { at: -1, cls: -1, amount: 0 };
  }
  if (me.pet && typeof me.pet === 'object' && me.pet.tiltUntil === undefined) me.pet.tiltUntil = -1;
  // (No yuck's lesson under way: thirteenth pass, section 7.)
  if (me.chem && typeof me.chem === 'object' && typeof me.chem.yuck !== 'number') me.chem.yuck = 0;
  // (Getting used to things is one rule since 11/21: a save from before carries its counts for the squeak, the jack's pop
  // and each glimmer over into it. Not used to the jack's pop yet, if it had no count for it.)
  if (me.pet && typeof me.pet === 'object' && !me.pet.used) {
    const p = me.pet as Critter['pet'] & { squeakHabit?: unknown; jackHabit?: unknown };
    const used: Record<string, number> = {};
    const carry = (key: string, v: unknown): void => {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 1e-3) used[key] = v;
    };
    carry(DOLL_SQUEAK, p.squeakHabit);
    carry(JACK_POP, p.jackHabit);
    const old = (s.glimmer as { habit?: unknown } | undefined)?.habit;
    if (Array.isArray(old)) GLIMMER_PAIRS.forEach((pair, i) => carry(glimmerSource(pair), old[i]));
    delete p.squeakHabit;
    delete p.jackHabit;
    p.used = used;
  }
  // (Nothing is expected of anything yet: a newborn doesn't know the bowl ever held soup. Laid out by the saved drives.)
  // (Since 11/21 what it expects is the mind's, for every thing: a save with the let-down's flags for the soup, the water
  // and the flower expects of them what they ease, the feelings it had flagged.)
  if (me.pet && typeof me.pet === 'object') {
    const n = Array.isArray(me.chem?.drives) ? me.chem.drives.length : 0;
    const p = me.pet as Critter['pet'];
    const old = p.expects as unknown as Record<string, unknown> | undefined;
    if (!old || typeof old !== 'object') p.expects = {};
    else if (['soup', 'water', 'flower'].some((k) => k in old) && !Object.keys(old).some((k) => k.includes(' '))) {
      const fresh: Record<string, number[]> = {};
      const amounts = (kind: KindName, cls: ClassName): number[] => {
        const a = affordanceFrom(me.genome, 'eat', { kind, cls: CLASSES.indexOf(cls), state: KIND_DEFS[kind].states[0] ?? '' } as WorldObject);
        return DRIVES.map((d) => (cls === 'plant in flower' ? me.genome.world.flowerBite : Math.max(0, -(a?.drives?.[d] ?? 0))));
      };
      for (const [k, kind, cls] of [['soup', 'soup', 'soup'], ['water', 'urn', 'water'], ['flower', 'plant', 'plant in flower']] as const) {
        const flags = old[k];
        if (!Array.isArray(flags) || !flags.some((v) => v > 0)) continue;
        const per = amounts(kind, cls);
        fresh[`eat ${kind}`] = Array.from({ length: n }, (_, d) => (flags[d] > 0 ? per[d] ?? 0 : 0));
      }
      p.expects = fresh;
    }
    if (!p.letDown || typeof p.letDown !== 'object') p.letDown = { kind: '', drive: -1, until: -1 };
  }
}

/**
 * The rest of loading, for a save of any version once it is a room of critters: names brought up to date, anything
 * taken out dropped, arrays laid out for this build, every number checked, and anything new put in.
 */
function loadRoom(s: SimState, savedVersion: number, respread: boolean, capped: boolean): { state: SimState; notes: LoadNotes } {
  const bad = notASave;
  for (const me of s.critters) renameOldNames(s, me);
  if (!isLayout(s.layout) || (s.room !== 'classic' && s.room !== 'full')) bad();
  /** The layout it was saved with, before it is brought up to date. */
  const savedLayout = s.layout;
  // Only ever upgraded, never cut down: a save naming anything this build doesn't have (made by a newer build, or
  // broken) is refused, rather than loaded with what it learned about that thing thrown away. Names must be unique.
  // The one exception is what was taken out on purpose (RETIRED): that is dropped, and the page says so.
  {
    const now = currentLayout();
    const fits = (from: string[], to: string[], kind: LayoutKey): boolean =>
      new Set(from).size === from.length && from.every((n) => to.includes(n) || retiredName(kind, n));
    if (
      !fits(savedLayout.classes, now.classes, 'classes') ||
      !fits(savedLayout.verbs, now.verbs, 'verbs') ||
      !fits(savedLayout.drives, now.drives, 'drives') ||
      !fits(savedLayout.states, now.states, 'states')
    )
      bad();
  }
  const retired = retireOldThings(s, savedLayout);
  if (!sameLayout(s.layout, currentLayout())) upgradeLayout(s, s.layout);
  // The full room is twice as wide since the tenth pass: each thing goes to its new place (a thing the pet holds stays
  // in its paws), and the pet to the middle. Walking across it takes longer, so it gives up walking over later.
  if (respread && Array.isArray(s.objects)) {
    const room = ROOMS[s.room];
    for (const o of s.objects) {
      const home = room.things.find((r) => r && o && r.kind === o.kind);
      if (!home) continue;
      o.x = home.x;
      o.homeX = home.x;
      o.vx = 0;
    }
    for (const me of s.critters) {
      me.pet.x = room.petX;
      // (A pet saved asleep wakes up where it went to sleep: on its bed, or by the doll.)
      const bed = me.pet.asleep ? s.objects.find((o) => o.cls === me.pet.attention && o.present) : undefined;
      if (bed) me.pet.x = bed.x;
      me.genome.body.approachTimeoutSec = Math.max(me.genome.body.approachTimeoutSec, defaultGenome().body.approachTimeoutSec);
    }
  }

  // The lava lamp turns on and off since the thirteenth pass: a lamp saved before that (always going) comes in off.
  let lampOff = false;
  if (Array.isArray(s.objects)) {
    for (const o of s.objects) {
      if (!o || o.kind !== 'lamp' || o.state === 'off' || o.state === 'on') continue;
      setState(o, 'off');
      lampOff = true;
    }
  }

  const numbers = (a: unknown, length: number): boolean =>
    Array.isArray(a) && a.length === length && a.every((n) => typeof n === 'number' && Number.isFinite(n));
  const tract = (t: Tract | undefined, nIn: number, nOut: number): boolean =>
    !!t &&
    t.nIn === nIn &&
    t.nOut === nOut &&
    [t.excFast, t.excSlow, t.inhFast, t.inhSlow, t.responsible].every((a) => numbers(a, nIn * nOut));
  const C = CLASSES.length;
  const V = VERBS.length;
  const W = WHO.length;
  const Y = YELPS.length;
  const D = DRIVES.length;
  const whole = (n: unknown): boolean => typeof n === 'number' && Number.isFinite(n);
  const spellings = (a: unknown): boolean => a === undefined || (Array.isArray(a) && a.length <= 200 && a.every((x) => typeof x === 'string' && x.length <= 80));
  const unitNumbers = (a: unknown, length: number): boolean => numbers(a, length) && (a as number[]).every((n) => n >= 0 && n <= 1);
  const int = (n: unknown): boolean => Number.isInteger(n);

  /** Everything about one critter checks out, and what it holds or stands on is in the room. */
  const critterOk = (me: Critter): boolean =>
    numbers(me.chem.drives, DRIVES.length) &&
    whole(me.chem.reward) &&
    whole(me.chem.punishment) &&
    whole(me.chem.yuck) &&
    me.chem.yuck >= 0 &&
    whole(me.chem.health) &&
    me.chem.health >= 0 &&
    me.chem.health <= 1 &&
    typeof me.pet.prompted === 'boolean' &&
    typeof me.pet.ill === 'boolean' &&
    unitNumbers(me.pet.low, D) &&
    numbers(me.pet.deathClock, D) &&
    me.pet.deathClock.every((n) => n >= 0) &&
    typeof me.pet.dead === 'boolean' &&
    int(me.pet.diedOf) &&
    me.pet.diedOf >= -1 &&
    me.pet.diedOf < D &&
    (!me.pet.dead || me.pet.diedOf >= 0) &&
    int(me.pet.diedAt) &&
    int(me.pet.lastSobAt) &&
    usedCounts(me.pet.used) &&
    tract(me.brain.attention, ATT.size, C) &&
    tract(me.brain.decision, DEC.size, V) &&
    numbers(me.brain.attentionFatigue, C) &&
    numbers(me.brain.actionFatigue, V) &&
    numbers(me.brain.heardNoun, C) &&
    numbers(me.brain.heardVerb, V) &&
    numbers(me.brain.pointed, C) &&
    numbers(me.brain.shown, C) &&
    whole(me.brain.called) &&
    whole(me.brain.selected) &&
    numbers(me.brain.tried, V) &&
    numbers(me.brain.attentionScores, C) &&
    numbers(me.brain.actionScores, V) &&
    whole(me.brain.redecideAt) &&
    numbers(me.lang.nounTrace, C) &&
    numbers(me.lang.verbTrace, V) &&
    unitNumbers(me.lang.yelpTrace, Y) &&
    !!me.lang.listening &&
    whole(me.lang.listening.tick) &&
    numbers(me.lang.listening.noun, C) &&
    numbers(me.lang.listening.verb, V) &&
    numbers(me.lang.listening.who, W) &&
    unitNumbers(me.lang.listening.feel, D) &&
    unitNumbers(me.lang.listening.yelp, Y) &&
    !!me.lang.pending &&
    Array.isArray(me.lang.pending.texts) &&
    me.lang.pending.texts.every((t) => typeof t === 'string') &&
    whole(me.lang.pending.since) &&
    whole(me.lang.pending.until) &&
    whole(me.lang.pending.holdUntil) &&
    typeof me.lang.pending.guessing === 'boolean' &&
    Array.isArray(me.lang.words) &&
    me.lang.words.every(
      (w) =>
        !!w &&
        typeof w.text === 'string' &&
        numbers(w.noun, C) &&
        numbers(w.verb, V) &&
        numbers(w.who, W) &&
        unitNumbers(w.feel, D) &&
        unitNumbers(w.yelp, Y) &&
        whole(w.timesHeard) &&
        typeof w.known === 'boolean' &&
        // How the player spelled it (tenth pass). Older saves have none.
        (w.spelling === undefined || (typeof w.spelling === 'string' && w.spelling.length <= 80)) &&
        // Near-words (11/21): optional lists of spellings. Older saves have none.
        spellings(w.alsoSpelled) &&
        spellings(w.keptApart) &&
        // Pass 15: optional doubt, and a cry word's pull and the hearing it waits to see backed.
        (w.doubtUntil === undefined || int(w.doubtUntil)) &&
        (w.pull === undefined || (whole(w.pull) && w.pull >= 0 && w.pull <= 1)) &&
        (w.cryHeardAt === undefined || int(w.cryHeardAt)),
    ) &&
    !!me.lang.lastKnown &&
    Array.isArray(me.lang.lastKnown.texts) &&
    me.lang.lastKnown.texts.length <= 20 &&
    me.lang.lastKnown.texts.every((x) => typeof x === 'string') &&
    int(me.lang.lastKnown.tick) &&
    !!me.lang.actedOn &&
    Array.isArray(me.lang.actedOn.texts) &&
    me.lang.actedOn.texts.length <= 20 &&
    me.lang.actedOn.texts.every((x) => typeof x === 'string') &&
    int(me.lang.actedOn.tick) &&
    int(me.lang.actedOn.action) &&
    me.lang.actedOn.action >= 0 &&
    me.lang.actedOn.action < V &&
    int(me.lang.actedOn.cls) &&
    me.lang.actedOn.cls >= -1 &&
    me.lang.actedOn.cls < C &&
    !!me.lang.aim &&
    int(me.lang.aim.at) &&
    int(me.lang.aim.cls) &&
    me.lang.aim.cls >= -1 &&
    me.lang.aim.cls < C &&
    whole(me.lang.aim.amount) &&
    me.lang.aim.amount >= 0 &&
    me.lang.aim.amount <= 1 &&
    int(me.pet.tiltUntil) &&
    (me.lang.pending.near === undefined ||
      (!!me.lang.pending.near && typeof me.lang.pending.near.heard === 'string' && typeof me.lang.pending.near.word === 'string')) &&
    whole(me.pet.x) &&
    whole(me.pet.facing) &&
    int(me.pet.attention) &&
    me.pet.attention >= -1 &&
    me.pet.attention < C &&
    int(me.pet.action) &&
    me.pet.action >= 0 &&
    me.pet.action < V &&
    (me.pet.phase === 'approach' || me.pet.phase === 'act') &&
    int(me.pet.phaseTicks) &&
    typeof me.pet.effectDone === 'boolean' &&
    int(me.pet.actionStartedAt) &&
    whole(me.pet.said.tick) &&
    int(me.pet.lastSpokeAt) &&
    int(me.pet.lastPattedAt) &&
    int(me.pet.lastScoldedAt) &&
    int(me.pet.previousAction) &&
    me.pet.previousAction >= 0 &&
    me.pet.previousAction < V &&
    !!me.pet.said &&
    typeof me.pet.said.text === 'string' &&
    whole(me.pet.calledAt) &&
    !!me.pet.lastYelp &&
    int(me.pet.lastYelp.kind) &&
    me.pet.lastYelp.kind >= -1 &&
    me.pet.lastYelp.kind < Y &&
    whole(me.pet.lastYelp.tick) &&
    int(me.pet.yelpReadyAt) &&
    int(me.pet.lastFeltAt) &&
    typeof me.pet.handFed === 'boolean' &&
    typeof me.pet.startled === 'boolean' &&
    // The thing in the player's hand is one that is there, and not in the pet's mouth.
    (s.youHold === -1 || s.objects.some((o) => o.id === s.youHold && o.present && o.kind !== 'hand' && o.id !== me.pet.holding)) &&
    // A thing up on a platform is on one that is there, and is a thing that can go up.
    s.objects.every((o) => o.on === -1 || (canGoOnPlatform(o.kind) && o.id !== me.pet.holding && s.objects.some((p) => p.id === o.on && p.kind === 'platform' && p.present))) &&
    int(me.pet.holding) &&
    (me.pet.holding === -1 || s.objects.some((o) => o.id === me.pet.holding && o.present && GRABBABLE.includes(o.kind))) &&
    typeof me.pet.asleep === 'boolean' &&
    int(me.pet.wakeAt) &&
    // Asleep, it is doing "sleep" (or still walking over to its bed to do it).
    (!me.pet.asleep || VERBS[me.pet.action] === 'sleep') &&
    int(me.pet.perch) &&
    (me.pet.perch === -1 || s.objects.some((o) => o.id === me.pet.perch && o.kind === 'platform' && o.present)) &&
    // (Never asleep up there: it would fall.)
    (me.pet.perch === -1 || !me.pet.asleep) &&
    int(me.pet.squeaksHeard) &&
    me.pet.squeaksHeard >= 0 &&
    int(me.pet.squeakAt) &&
    Array.isArray(me.pet.patsAsleep) &&
    me.pet.patsAsleep.length <= 20 &&
    me.pet.patsAsleep.every((t) => Number.isInteger(t)) &&
    int(me.pet.cureUntil) &&
    numbers(me.pet.cureDrives, D) &&
    expectations(me.pet.expects, D) &&
    !!me.pet.letDown &&
    (me.pet.letDown.kind === '' || (KINDS as readonly string[]).includes(me.pet.letDown.kind)) &&
    int(me.pet.letDown.drive) &&
    me.pet.letDown.drive >= -1 &&
    me.pet.letDown.drive < D &&
    int(me.pet.letDown.until) &&
    // (How much it likes the other critter: C1a. A save from before has it filled in.)
    !!me.social &&
    whole(me.social.affinity) &&
    me.social.affinity >= 0 &&
    me.social.affinity <= 1;
  const ok =
    whole(s.tick) &&
    whole(s.rng) &&
    typeof s.seen === 'boolean' &&
    int(s.youHold) &&
    !!s.jam &&
    int(s.jam.until) &&
    numbers(s.jam.log, JAM_MINUTES) &&
    int(s.jam.minute) &&
    Array.isArray(s.objects) &&
    s.objects.every(
      (o) =>
        !!o &&
        whole(o.x) &&
        whole(o.vx) &&
        whole(o.homeX) &&
        whole(o.returnsAt) &&
        typeof o.present === 'boolean' &&
        (KINDS as readonly string[]).includes(o.kind) &&
        typeof o.state === 'string' &&
        (KIND_DEFS[o.kind].states.length === 0 ? o.state === '' : KIND_DEFS[o.kind].states.includes(o.state)) &&
        int(o.id) &&
        int(o.cls) &&
        o.cls === classIndexFor(o.kind, o.state) &&
        int(o.on) &&
        int(o.catchAt) &&
        whole(o.catchPull) &&
        // (The other critter is never one of the room's things: C1a.)
        o.kind !== 'critter' &&
        (o.movedBy === undefined || int(o.movedBy)),
    ) &&
    new Set(s.objects.map((o) => o.id)).size === s.objects.length &&
    !!s.plant &&
    whole(s.plant.grownSec) &&
    s.plant.grownSec >= 0 &&
    int(s.plant.wateredUntil) &&
    !!s.urn &&
    int(s.urn.drinks) &&
    s.urn.drinks >= 0 &&
    s.urn.drinks <= 100 &&
    // (The urn looks empty exactly when it has no drinks left.)
    s.objects.every((o) => o.kind !== 'urn' || (o.state === 'empty') === (s.urn.drinks === 0)) &&
    !!s.glimmer &&
    typeof s.glimmer.dollBedArmed === 'boolean' &&
    int(s.glimmer.dollBedApartSince) &&
    Array.isArray(s.glimmer.shows) &&
    s.glimmer.shows.length <= 10 &&
    s.glimmer.shows.every((g) => !!g && Array.isArray(g.ids) && g.ids.every((id) => int(id)) && int(g.window) && int(g.until)) &&
    sameLayout(s.layout, currentLayout()) &&
    s.critters.every(critterOk) &&
    // (Two critters never hold the same thing.)
    new Set(s.critters.map((c) => c.pet.holding).filter((h) => h >= 0)).size === s.critters.filter((c) => c.pet.holding >= 0).length;
  if (!ok) bad();

  // Anything its room has that it was saved without (a pet from before the candle) is put in the room, where a
  // newborn would find it.
  const addedThings: KindName[] = [];
  let nextId = s.objects.reduce((m, o) => Math.max(m, o.id), -1) + 1;
  for (const r of ROOMS[s.room].things) {
    if (s.objects.some((o) => o.kind === r.kind)) continue;
    s.objects.push(newObject(nextId++, r.kind, r.x));
    addedThings.push(r.kind);
  }

  // A pet born before the 5th pass has no urge to eat when hungry, so it would never feed itself however long it
  // was played with: give it that one instinct, and nothing else, so an old pet otherwise behaves as it did.
  // Only for a save made before this build (version 6). The eating fix did not change the save version, and later
  // builds re-saved old pets as version 4 or 5 with their old genome, so the version alone can't tell a pet born
  // before the fix; but a pet saved by this build or later is never changed on load, so a replay stays exact.
  const eatingUrge = defaultGenome().brain.instincts.filter((g) => g.tract === 'decision' && g.input === 'feel:hunger' && g.output === 'eat');
  const added: Genome['brain']['instincts'] = [];
  for (const me of s.critters) {
    if (savedVersion < 6) added.push(...addMissingInstincts(me.genome, me.brain.attention, me.brain.decision, eatingUrge));
    // Listening for words about anything new since it was saved: a newborn is born with these, and without them a word
    // for the candle could never turn its head. Only for what is new, so nothing it already had is touched.
    if (!sameLayout(savedLayout, currentLayout())) {
      for (const g of addMissingInstincts(me.genome, me.brain.attention, me.brain.decision, instinctsNewSince(savedLayout), true)) added.push(g);
    }
  }
  // The player's hand is wherever the pointer is now, not where it was when the pet was saved: it starts away.
  for (const o of s.objects) if (o.kind === 'hand') o.present = false;
  // Nothing is in the player's hand when the page opens.
  s.youHold = -1;
  // The page says when it is in view; until it does, it is.
  s.seen = true;
  const notes: LoadNotes = {
    gaveEatingUrge: added.some((g) => g.tract === 'decision' && g.input === 'feel:hunger' && g.output === 'eat' && g.weight > 0),
    eased: capped,
    addedInstincts: added.map((g) => `${g.input} -> ${g.output}`),
    addedThings,
    removedThings: retired.removed,
    forgotWords: retired.forgot,
    respread,
    lampOff,
  };
  return { state: s, notes };
}

/** The thing of a class this critter can perceive right now, if any: one of the room's things, or the other critter (C1a). */
export function objectOfClass(s: SimState, me: Critter, cls: number): WorldObject | null {
  return thingOfClass(s, me, cls);
}

function affordanceFor(s: SimState, me: Critter, verb: VerbName, obj: WorldObject | null): Affordance | null {
  const a = affordanceFrom(me.genome, verb, obj, me.pet.squeaksHeard > 0);
  // Asleep on the bed with the doll beside it (within its reach), it sleeps best of all (thirteenth pass, Rob). The doll
  // just has to be there: you can drag it over.
  if (a && verb === 'sleep' && obj?.kind === 'bed' && a.drivesPerSec && dollBeside(s, me)) {
    return { ...a, drivesPerSec: { ...a.drivesPerSec, tiredness: -me.genome.world.sleepBedDollPerSec }, note: 'slept on the bed with the doll' };
  }
  // (The jack's pop frightening it less each time was its own rule here until 11/21: getting used to things is the mind's
  // one rule now, in applyEffect.)
  // Eating the flower (thirteenth pass, Rob): while it is low, each feeling it is low in eases a little at once (a
  // reward, so it can learn the flower helps; the rest of the cure follows, quietly). While it is well, it's bitter.
  if (a && verb === 'eat' && a.physical === 'flower') {
    const w = me.genome.world;
    const low = DRIVES.filter((_, d) => me.pet.low[d] > 0);
    if (low.length > 0) return { ...a, drives: Object.fromEntries(low.map((d) => [d, -w.flowerBite])), note: 'ate the flower (it feels better)' };
    return { ...a, drives: { distress: w.flowerBitter }, note: 'ate the flower (bitter)' };
  }
  return a;
}

/** Is the doll within its reach (on the floor, or in its paws)? */
export function dollBeside(s: SimState, me: Critter): boolean {
  return s.objects.some((o) => o.kind === 'doll' && o.present && o.on < 0 && Math.abs(o.x - me.pet.x) <= me.genome.body.reach);
}

/** Put a thing in a new state (light the candle, pop the jack-in-the-box). What it looks like to the pet follows. */
function setState(o: WorldObject, state: string): void {
  o.state = state;
  o.cls = classIndexFor(o.kind, state);
}

function say(s: SimState, me: Critter, text: string, ev: SimEvent[]): void {
  if (!text) return;
  me.pet.said = { text, tick: s.tick };
  me.pet.lastSpokeAt = s.tick;
  ev.push({ type: 'said', tick: s.tick, text });
}

function scheduleRedecide(s: SimState, me: Critter, delaySec: number): void {
  const at = s.tick + Math.round(delaySec * TICK_HZ);
  if (me.brain.redecideAt < 0 || at < me.brain.redecideAt) me.brain.redecideAt = at;
}

// --- The critters in the room (C1a) ------------------------------------------------------------

/** The critters still alive, first to last. */
export function living(s: SimState): Critter[] {
  return s.critters.filter((me) => !me.pet.dead);
}

/** The critter with this id, if it is in the room. */
export function critterById(s: SimState, id: number): Critter | undefined {
  return s.critters.find((me) => me.id === id);
}

/** The selected critter: the one a pat or a scolding goes to (MC9). One always is. */
export function selectedCritter(s: SimState): Critter {
  return critterById(s, s.selected) ?? s.critters[0];
}

/** The critter a command is for: the one it names, or else the selected one. */
function targetOf(s: SimState, who: number | undefined): Critter {
  return (typeof who === 'number' ? critterById(s, who) : undefined) ?? selectedCritter(s);
}

/** Say which critter the events pushed since `from` happened to, where they don't say already. */
function tag(me: Critter, ev: SimEvent[], from: number): void {
  for (let i = from; i < ev.length; i++) if (ev[i].who === undefined) ev[i].who = me.id;
}

/** Do this for each critter still alive, in order, with what happens to each marked as its own. */
function eachLiving(s: SimState, ev: SimEvent[], f: (me: Critter) => void): void {
  for (const me of s.critters) {
    if (me.pet.dead) continue;
    const from = ev.length;
    f(me);
    tag(me, ev, from);
  }
}

/** Do this for one critter (if it is alive), with what happens marked as its own. */
function forCritter(me: Critter, ev: SimEvent[], f: () => void): void {
  if (me.pet.dead) return;
  const from = ev.length;
  f();
  tag(me, ev, from);
}

// --- The player -------------------------------------------------------------------------

/**
 * What the player did, for every critter it reaches (C1a, MC9): words reach every critter, and so does anything done to
 * the room (a thing moved, lit, squeezed, pointed at). A pat, a scolding, a tap, "Name it" and feeding by hand go to one:
 * the one the command names, or the selected one.
 */
function applyCommand(s: SimState, c: Command, ev: SimEvent[]): void {
  switch (c.type) {
    case 'listen':
      eachLiving(s, ev, (me) => startListening(s, me));
      break;
    case 'say':
      if (typeof c.text !== 'string') break;
      eachLiving(s, ev, (me) => heardSaid(s, me, c.text, ev));
      break;
    case 'pat': {
      const me = targetOf(s, c.who);
      forCritter(me, ev, () => patted(s, me, ev));
      if (!me.pet.dead) for (const other of living(s)) if (other !== me) forCritter(other, ev, () => sawPatted(s, other, me, ev));
      break;
    }
    case 'scold': {
      const me = targetOf(s, c.who);
      forCritter(me, ev, () => scolded(s, me, ev));
      break;
    }
    case 'point':
      eachLiving(s, ev, (me) => pointedAt(s, me, c.cls, ev));
      break;
    case 'select': {
      const me = targetOf(s, c.who);
      if (me.pet.dead) break;
      s.selected = me.id;
      forCritter(me, ev, () => tapped(s, me));
      // The other one, if it can see it, takes the tap as a point at this critter: what you say next is its name (MC2).
      for (const other of living(s)) {
        if (other !== me && inSight(s, other, me.pet.x)) forCritter(other, ev, () => pointedAt(s, other, CRITTER, ev));
      }
      break;
    }
    case 'call': {
      const me = targetOf(s, c.who);
      forCritter(me, ev, () => called(s, me));
      break;
    }
    case 'feed': {
      const me = targetOf(s, c.who);
      forCritter(me, ev, () => handFeed(s, me, ev));
      break;
    }
    case 'unpoint':
      eachLiving(s, ev, (me) => unpointed(s, me));
      break;
    case 'seen':
      if (typeof c.on === 'boolean') s.seen = c.on;
      break;
    case 'hold':
      holdByHand(s, c.id, c.x, ev);
      break;
    case 'hand': {
      // The player's hand comes into the room (the pointer is over it), moves about in it, or leaves.
      const hand = s.objects.find((o) => o.kind === 'hand');
      if (!hand) break;
      if (c.x === null) {
        hand.present = false;
      } else if (typeof c.x === 'number' && Number.isFinite(c.x)) {
        hand.present = true;
        hand.x = clampRoom(s, c.x);
        hand.homeX = hand.x;
        hand.vx = 0;
      }
      break;
    }
    case 'move':
      moveThing(s, c.id, c.x, c.onto, ev);
      break;
    case 'toggle':
      toggleThing(s, c.id, ev);
      break;
    case 'forget': {
      const me = targetOf(s, c.who);
      if (typeof c.word === 'string') forgetWord(me, c.word);
      break;
    }
    case 'add':
      addCritter(s, ev);
      break;
  }
}

/**
 * Another critter comes into the room (C1a, UI9): a newborn with no words, with the first one's genes, a little smaller
 * and with a different number of ear petals, so the two are told apart by shape (and a bluer coat besides). It arrives a
 * little way off from the first, facing it. Never more than two: a dead one's place can be taken, an empty room can't.
 */
export function addCritter(s: SimState, ev: SimEvent[] = []): Critter | null {
  const alive = living(s);
  if (alive.length === 0 || alive.length >= MAX_CRITTERS) return null;
  const dead = s.critters.find((c) => c.pet.dead);
  if (!dead && s.critters.length >= MAX_CRITTERS) return null;
  const id = dead ? dead.id : [0, 1, 2].find((n) => !s.critters.some((c) => c.id === n))!;
  const first = alive[0];
  const middle = roomWidth(s) / 2;
  const x = clampRoom(s, first.pet.x + (first.pet.x <= middle ? 1 : -1) * NEWCOMER_APART);
  const me = newborn(id, worldGenome(s), x);
  const look = me.genome.look;
  look.earPetals = first.genome.look.earPetals === 5 ? 3 : 5;
  look.size = first.genome.look.size * 0.85;
  look.body = '#8fb8e8';
  look.spots = '#5f87b8';
  me.pet.facing = first.pet.x >= x ? 1 : -1;
  me.brain.redecideAt = s.tick;
  if (dead) s.critters[s.critters.indexOf(dead)] = me;
  else s.critters.push(me);
  s.critters.sort((a, b) => a.id - b.id);
  ev.push({ type: 'arrived', tick: s.tick, who: me.id });
  return me;
}

/** How far from the first critter a new one arrives: close enough to notice it, a little over its close range. */
const NEWCOMER_APART = 25;

/**
 * It saw the player pat the other critter (C1a, MC2). If it was taking the tap on the other as "this is about it" and
 * a word is on its mind for it, the pat is a "yes" to it as well: that word is the other's name, in one go. Nothing
 * else: the pat itself is the other's.
 */
function sawPatted(s: SimState, me: Critter, other: Critter, ev: SimEvent[]): void {
  if (!pendingLive(s, me) || me.lang.pending.guessing || !(me.brain.pointed[CRITTER] > 0) || !inSight(s, me, other.pet.x)) return;
  const confirmed = confirmPending(s, me, ev);
  say(s, me, echoFor(confirmed), ev);
}

/** It hears what the player said. */
function heardSaid(s: SimState, me: Critter, text: string, ev: SimEvent[]): void {
  const g = me.genome;
  // Words aimed at the other critter by name ("mo eat", and Mo is the other): it only overhears them (MC9). They
  // still teach it, and your voice is still company.
  if (otherOf(s, me) && aimedAtOther(me, text, CRITTER)) {
    hear(s, me, text, ev, true);
    reduceDrive(s, me, LONELINESS, g.chem.voiceLonelinessRelief, 'your voice');
    return;
  }
  // Its word for a cry ("good", "no"): a little of that feeling, and an answer to a word already on its mind, before it
  // hears the rest (pass 15). "jump good" doesn't answer "jump" from the same sentence.
  const answered = cryWordsSaid(s, me, text, ev);
  // "no candle" is not "go to the candle": the thing's name doesn't call it over (measured, the call drew it back to
  // the candle and it touched it more). The lesson is aimed at the thing anyway (tickAim).
  const notThat = me.lang.aim.at > s.tick ? me.lang.aim.cls : -1;
  const calledBefore = notThat >= 0 ? me.brain.heardNoun[notThat] : 0;
  const before = ev.length;
  // It hears the words first, then enjoys the company (so "lonely" is heard while it is still lonely).
  const loudest = hear(s, me, text, ev);
  if (notThat >= 0) me.brain.heardNoun[notThat] = calledBefore;
  reduceDrive(s, me, LONELINESS, g.chem.voiceLonelinessRelief, 'your voice');
  // Asleep, a command it knows (its name included) is a call to get up first: "Spot, eat!" wakes it, and the
  // command is still ringing when it is up.
  if (me.pet.asleep) {
    let call = 0;
    for (let v = 0; v < VERBS.length; v++) if (v !== SLEEP && v !== WAKE_UP) call = Math.max(call, me.brain.heardVerb[v]);
    if (call > me.brain.heardVerb[WAKE_UP]) me.brain.heardVerb[WAKE_UP] = call;
  }
  const heardEvent = ev.slice(before).find((e) => e.type === 'heard');
  if (heardEvent && heardEvent.type === 'heard' && !me.pet.asleep) say(s, me, echoFor([...answered, ...heardEvent.words]), ev);
  // If any of it meant something, stop and think again. Asleep, anything said stirs it.
  if (loudest >= g.lang.reactAbove || me.pet.asleep) scheduleRedecide(s, me, g.brain.reactionSec);
  // Torn about a word (pass 15): it holds still with its head tilted, and acts when that's over.
  if (me.pet.tiltUntil > s.tick) scheduleRedecide(s, me, (me.pet.tiltUntil - s.tick) / TICK_HZ);
}

/** The player pats it. */
function patted(s: SimState, me: Critter, ev: SimEvent[]): void {
  const g = me.genome;
  // A pat that answers a word ("yes, that") is not a surprise: it won't make the pet cry out.
  // The answer is worked out before the pat eases its loneliness, so "lonely" can still be confirmed.
  const answering = pendingLive(s, me);
  const confirmed = answering ? confirmPending(s, me, ev) : [];
  if (answering) quietYelps(s, me);
  // Mostly a drive reducer (company eases loneliness), plus a small reward that is always there so teaching feels
  // fair even when the pet isn't lonely. In some low states it counts for less (anger) or more (trauma).
  // Since the twelfth pass a pat also eases tiredness and fear. That part is quiet: no reward of its own, so a pat
  // teaches as strongly as before and a calm pat still doesn't make it squeal.
  const answers = lowMods(me).answers;
  const fromDrive = reduceDrive(s, me, LONELINESS, g.chem.patLonelinessRelief * answers, 'a pat');
  driftDrive(me, TIREDNESS, -g.chem.patTirednessRelief * answers);
  driftDrive(me, FEAR, -g.chem.patFearRelief * answers);
  // (Thirteenth pass: and upset, quietly too.)
  driftDrive(me, DISTRESS, -g.chem.patUpsetRelief * answers);
  injectReward(me, g.chem.patRewardFloor * answers);
  me.pet.lastPattedAt = s.tick;
  // (A pat backs its praise word, if it was said a moment ago: pass 15.)
  backCryWords(s, me, DELIGHTED);
  ev.push({ type: 'reward', tick: s.tick, amount: fromDrive + g.chem.patRewardFloor * answers, source: 'a pat' });
  if (answering) say(s, me, echoFor(confirmed), ev);
  // (One pat doesn't stir a sleeping pet: Rob, 11/20. It sleeps on, a little less tired. A few in quick succession
  // do wake it: thirteenth pass, Rob.)
  if (me.pet.asleep) patWhileAsleep(s, me, ev);
}

/** The player scolds it. */
function scolded(s: SimState, me: Critter, ev: SimEvent[]): void {
  const g = me.genome;
  if (pendingLive(s, me)) quietYelps(s, me);
  const answers = lowMods(me).answers;
  const fromDrive = raiseDrive(s, me, DISTRESS, g.chem.scoldDistress * answers, 'a scolding');
  injectPunishment(me, g.chem.scoldPunishmentFloor * answers);
  me.pet.lastScoldedAt = s.tick;
  backCryWords(s, me, HURT);
  ev.push({ type: 'punishment', tick: s.tick, amount: fromDrive + g.chem.scoldPunishmentFloor * answers, source: 'a scolding' });
  // If a word is still on its mind, the scolding also means "no, that's not what it means",
  // and it won't try the same thing again for a while.
  if (pendingLive(s, me)) {
    denyPending(s, me);
    me.brain.tried[actionInFocus(s, me)] += g.lang.triedStep;
  }
  // Right after it carried out a word it knows, the scolding is about the word too (pass 15).
  correctWord(s, me, ev);
  // A scolding stops it in its tracks.
  scheduleRedecide(s, me, g.brain.reactionSec);
}

/** The player tapped a thing in the room: for this critter, a point at it, if it can see it. */
function pointedAt(s: SimState, me: Critter, cls: number, ev: SimEvent[]): void {
  const g = me.genome;
  // You can only point at something that is there, and (thirteenth pass, Rob) that it can see from where it is. A tap
  // on a thing out of its sight makes no point and takes back any earlier one; the page says it can't see that.
  const target = Number.isInteger(cls) && cls >= 0 && cls < CLASSES.length ? objectOfClass(s, me, cls) : null;
  if (target && !inSight(s, me, target.x)) {
    if (pendingLive(s, me) && !me.lang.pending.guessing) me.lang.pending.until = -1;
    me.brain.pointed.fill(0);
    ev.push({ type: 'unseen', tick: s.tick, kind: target.kind });
    return;
  }
  if (!target) return;
  // A click means this thing and nothing else. If a word was waiting for a "yes" about
  // something else, the player has moved on.
  if (pendingLive(s, me) && !me.lang.pending.guessing) me.lang.pending.until = -1;
  me.brain.pointed.fill(0);
  me.brain.shown.fill(0);
  me.brain.pointed[cls] = 1;
  me.brain.called = 0;
  me.brain.selected = 0;
  // If the player had already started typing, the point changes what the word is about:
  // take the note again so it includes the pointing.
  const note = me.lang.listening;
  if (note.tick >= 0 && s.tick - note.tick <= g.lang.listenWindowSec * TICK_HZ) startListening(s, me);
  scheduleRedecide(s, me, g.brain.reactionSec);
}

/** The player tapped this critter: "this is about you". It stops and looks at the player; the next word is about its inside. */
function tapped(s: SimState, me: Critter): void {
  const g = me.genome;
  if (pendingLive(s, me) && !me.lang.pending.guessing) me.lang.pending.until = -1;
  me.brain.selected = 1;
  me.brain.called = 0;
  me.brain.pointed.fill(0);
  me.brain.shown.fill(0);
  me.pet.calledAt = s.tick;
  if (me.brain.heardVerb[WAIT] < 1) me.brain.heardVerb[WAIT] = 1;
  const note = me.lang.listening;
  if (note.tick >= 0 && s.tick - note.tick <= g.lang.listenWindowSec * TICK_HZ) startListening(s, me);
  scheduleRedecide(s, me, g.brain.reactionSec);
}

/** "Hey, you." It stops and looks at the player, and the next word is about the pet itself. */
function called(s: SimState, me: Critter): void {
  const g = me.genome;
  if (pendingLive(s, me) && !me.lang.pending.guessing) me.lang.pending.until = -1;
  me.brain.called = 1;
  me.brain.selected = 0;
  me.brain.pointed.fill(0);
  me.brain.shown.fill(0);
  me.pet.calledAt = s.tick;
  if (me.brain.heardVerb[WAIT] < 1) me.brain.heardVerb[WAIT] = 1;
  const note = me.lang.listening;
  if (note.tick >= 0 && s.tick - note.tick <= g.lang.listenWindowSec * TICK_HZ) startListening(s, me);
  scheduleRedecide(s, me, g.brain.reactionSec);
}

/** The tap opened a thing's button; pressing the button means the tap was about the button, not about naming it. */
function unpointed(s: SimState, me: Critter): void {
  if (!me.brain.pointed.some((p) => p > 0)) return;
  me.brain.pointed.fill(0);
  const note = me.lang.listening;
  if (note.tick >= 0 && s.tick - note.tick <= me.genome.lang.listenWindowSec * TICK_HZ) startListening(s, me);
}

/**
 * The player is taking this thing (to move it, or to hold it up): a critter with it in its mouth lets go, one asleep on
 * it wakes, and one in the middle of doing something to it stops (up on the platform, it rides along).
 */
function takenFrom(s: SimState, me: Critter, o: WorldObject, ev: SimEvent[]): void {
  if (me.pet.holding === o.id) letGo(s, me, ev, true);
  // Pulling the bed (or the doll) out from under a sleeping pet wakes it.
  if (me.pet.asleep && me.pet.attention === o.cls) wakeUp(s, me, ev, 'you');
  // Whatever it was doing to the thing is cut short: it is no longer where the pet reached for it. (Up on the
  // platform, it rides along.)
  else if (me.pet.attention === o.cls && !me.pet.effectDone && me.pet.perch !== o.id) {
    me.pet.effectDone = true;
    me.pet.handFed = false;
    scheduleRedecide(s, me, me.genome.brain.reactionSec);
  }
}

/** Moving the platform takes every critter up on it, and everything on it, along. */
function platformMoved(s: SimState, o: WorldObject, dx: number, homes: boolean): void {
  for (const me of s.critters) if (me.pet.perch === o.id) me.pet.x = onPlatformX(s, o, me.pet.x + dx);
  for (const t of s.objects) {
    if (t.on !== o.id) continue;
    t.x = onPlatformX(s, o, t.x + dx);
    if (homes && t.kind !== 'food') t.homeX = t.x;
  }
}

/** The player picks a thing up and puts it down elsewhere. It belongs there now. (Not the player's own hand.) */
function moveThing(s: SimState, id: number, x: number, ontoId: number | undefined, ev: SimEvent[]): void {
  const g = worldGenome(s);
  const o = s.objects.find((t) => t.id === id);
  if (!o || !o.present || o.kind === 'hand' || typeof x !== 'number' || !Number.isFinite(x)) return;
  // Put up on the floating platform? Only a thing that can go up, onto a platform that is there.
  const onto = typeof ontoId === 'number' && canGoOnPlatform(o.kind) ? s.objects.find((p) => p.id === ontoId && p.kind === 'platform' && p.present) : undefined;
  eachLiving(s, ev, (me) => takenFrom(s, me, o, ev));
  if (s.youHold === o.id) s.youHold = -1;
  caughtRolling(s, o, ev);
  const was = o.x;
  o.x = onto ? onPlatformX(s, onto, x) : clampRoom(s, x);
  o.on = onto ? onto.id : -1;
  // Put down in front of it, a thing catches its eye (twelfth pass; before, a thing you moved landed unseen).
  catchEye(s, o, g.world.dropCatch);
  // (The apple's plate stays on the floor: an apple put up there comes back on its plate once eaten.)
  if (!(onto && o.kind === 'food')) o.homeX = o.x;
  o.vx = 0;
  if (o.kind === 'platform') platformMoved(s, o, o.x - was, true);
  ev.push({ type: 'moved', tick: s.tick, kind: o.kind, x: o.x, on: o.on >= 0 });
  // Shown: put down where it can see it, it still counts as shown for a few seconds (fading, like pointing).
  eachLiving(s, ev, (me) => {
    if (inSight(s, me, o.x)) showThing(me, o.cls);
  });
  // Put next to a thing it goes with, it glimmers (thirteenth pass); you made the pair, so it pays nothing.
  // (The plant glimmers each time you put it down under a window: a drag holds it there first, so "was it already
  // under one?" can't be told from here. It pays nothing either way.)
  placed(s, null, o, ev);
  if (o.kind === 'plant') plantAtWindow(s, o, ev);
}

/**
 * The player lights the candle or blows it out, shuts the jack-in-the-box once it has popped, squeezes the doll, presses
 * the jambox, switches the lamp, or fills the soup or the urn. (Opening the jack is the pet's doing, never the player's:
 * the fright has to follow something the pet did.)
 */
function toggleThing(s: SimState, id: number, ev: SimEvent[]): void {
  const g = worldGenome(s);
  const o = s.objects.find((t) => t.id === id);
  if (!o) return;
  // Lighting a candle the pet holds: the player takes it and puts it down first. A burn the pet didn't cause would
  // punish whatever it happened to be doing.
  if (o.kind === 'candle') {
    eachLiving(s, ev, (me) => {
      if (me.pet.holding === o.id) letGo(s, me, ev, true);
    });
  }
  if (o.kind === 'doll' && o.present) {
    // Squeezing the doll: it squeaks, and every critter hears it.
    eachLiving(s, ev, (me) => squeak(s, me, ev, 'you'));
    return;
  }
  if (o.kind === 'jambox' && o.present) {
    // Pressing the jambox: music on, or off while it plays (Rob, 11/20).
    pressJambox(s, o, 'you', ev);
    return;
  }
  if (o.kind === 'lamp' && o.present) {
    // The lava lamp's switch (thirteenth pass).
    switchLamp(s, o, 'you', ev);
    return;
  }
  if (o.kind === 'urn' && o.present) {
    // Refilling the urn (thirteenth pass): back to full, whenever it isn't. Its look catches the eye, like the soup's.
    if (s.urn.drinks >= g.world.urnDrinks) return;
    s.urn.drinks = g.world.urnDrinks;
    setState(o, 'full');
    catchEye(s, o, g.world.fillCatch);
    ev.push({ type: 'toggled', tick: s.tick, kind: o.kind, state: o.state });
    return;
  }
  if (o.kind === 'candle') setState(o, o.state === 'lit' ? 'out' : 'lit');
  else if (o.kind === 'jack' && o.state === 'open') setState(o, 'shut');
  else if (o.kind === 'soup' && o.state === 'empty') {
    setState(o, 'full');
    // A fresh bowl's smell: it catches the eye, strongly at first.
    catchEye(s, o, g.world.fillCatch);
  } else return;
  ev.push({ type: 'toggled', tick: s.tick, kind: o.kind, state: o.state });
}

/**
 * Fixing a wrong word (pass 15, Rob: let it play out, and let the player fix it with pat and scold). A scolding within
 * `wrongWordSec` of starting an action that carried out a word it knows ("eat", and it jumped) weakens that word's link to
 * what it did and puts the word in doubt (`doubtWord` in language.ts). A word it is still unsure of gets the usual "no,
 * not that" instead (`denyPending`), so it isn't punished twice. One scolding, one correction.
 */
function correctWord(s: SimState, me: Critter, ev: SimEvent[]): void {
  const a = me.lang.actedOn;
  if (a.texts.length === 0 || a.tick < 0 || s.tick - a.tick > secToTicks(me.genome.lang.wrongWordSec)) return;
  const unsure = pendingLive(s, me) ? me.lang.pending.texts : [];
  for (const text of a.texts) if (!unsure.includes(text)) doubtWord(s, me, text, a.action, a.cls, ev);
  a.texts = [];
}

/**
 * Note the words it knew that the action it is starting carries out: told "jump", it jumps. Only a word still ringing
 * (the call it made hasn't faded) whose meaning is this action or this thing. The note stays until another word-led
 * action replaces it; `wrongWordSec` decides how long a scolding can still be about it.
 */
function noteActedOn(s: SimState, me: Critter): void {
  const pet = me.pet;
  const heard = me.lang.lastKnown;
  if (heard.texts.length === 0 || heard.tick < 0 || s.tick - heard.tick > secToTicks(me.genome.lang.confirmWindowSec)) return;
  const texts: string[] = [];
  for (const text of heard.texts) {
    const w = me.lang.words.find((x) => x.text === text);
    const m = w ? meaningOf(w) : null;
    if (!m) continue;
    if (m.kind === 'verb' && m.index === pet.action && me.brain.heardVerb[pet.action] >= HEARD_QUIET) texts.push(text);
    else if (m.kind === 'noun' && m.index === pet.attention && pet.attention >= 0 && me.brain.heardNoun[pet.attention] >= HEARD_QUIET) texts.push(text);
  }
  if (texts.length > 0) me.lang.actedOn = { texts, tick: s.tick, action: pet.action, cls: pet.attention };
}

// --- Praise and scold words (pass 15) ---------------------------------------------------------

/**
 * Its words for its two cries (Rob, 11/21: "good" and "no", or any word the player likes). Heard, one brings back a little
 * of that cry's feeling: its praise word a share of a pat's reward, its scold word a share of a scolding's punishment, at
 * its pull (which wears off if you never back it). No feeling changes: company, calm and rest still come from your hand.
 * It answers a word already on its mind like the Pat or Scold button, and its scold word corrects a word it just carried
 * out, as a scolding does. "no" with a thing ("no candle") lands a moment later, once it has looked, and spreads over every
 * touching action on that thing. Returns the words a "yes" settled, for the echo.
 */
function cryWordsSaid(s: SimState, me: Critter, text: string, ev: SimEvent[]): HeardWord[] {
  const g = me.genome;
  const said = cryWordsIn(me, text);
  if (said.length === 0) return [];
  const { word, cry } = said[0];
  const answers = lowMods(me).answers;
  // Only a word already on its mind: one from something said before, not from this sentence.
  const answering = pendingLive(s, me) && me.lang.pending.since < s.tick;
  let settled: HeardWord[] = [];
  // Heard again before the last one was backed: that one went unbacked.
  if (typeof word.cryHeardAt === 'number' && word.cryHeardAt >= 0) wearCryWord(word, g.lang.cryWears);
  const pull = word.pull ?? 1;
  // (Spoken, an answer comes later than a click: it is about what it was doing when you started saying it.)
  const note = me.lang.listening;
  const from = note.tick >= 0 && s.tick - note.tick <= secToTicks(g.lang.listenWindowSec) ? note.tick : -1;
  if (cry === DELIGHTED) {
    if (answering) {
      settled = confirmPending(s, me, ev, from);
      quietYelps(s, me);
    }
    const amount = g.lang.praiseWordReward * pull * answers;
    injectReward(me, amount);
    if (amount > 0) ev.push({ type: 'reward', tick: s.tick, amount, source: `"${shownOf(word)}"` });
  } else {
    if (answering) {
      quietYelps(s, me);
      denyPending(s, me);
      me.brain.tried[actionInFocus(s, me, from)] += g.lang.triedStep;
    }
    correctWord(s, me, ev);
    const amount = Math.min(1, g.lang.scoldWordPunishment * pull * answers);
    const thing = thingNamedIn(me, text);
    if (thing >= 0 && g.lang.scoldAimSec > 0) me.lang.aim = { at: s.tick + Math.max(1, secToTicks(g.lang.scoldAimSec)), cls: thing, amount };
    else {
      injectPunishment(me, amount);
      if (amount > 0) ev.push({ type: 'punishment', tick: s.tick, amount, source: `"${shownOf(word)}"` });
    }
    // It stops in its tracks, as for a scolding.
    scheduleRedecide(s, me, g.brain.reactionSec);
  }
  // Backed already: you patted or scolded it (or it cried out) a moment before you said it.
  const window = secToTicks(g.lang.cryBackedSec);
  const backedAt = cry === DELIGHTED ? me.pet.lastPattedAt : me.pet.lastScoldedAt;
  const cried = me.pet.lastYelp.kind === cry && me.pet.lastYelp.tick >= 0 && s.tick - me.pet.lastYelp.tick <= window;
  if ((backedAt >= 0 && s.tick - backedAt <= window) || cried) backCryWord(me, word);
  else word.cryHeardAt = s.tick;
  ev.push({ type: 'cryword', tick: s.tick, word: word.text, shown: shownOf(word), kind: YELPS[cry], pull: word.pull ?? 1, answered: answering });
  return settled;
}

/** Its word for a cry, backed by a real pat or scolding (or that cry): it gets back part of the pull it had lost. */
function backCryWord(me: Critter, w: WordEntry): void {
  const p = w.pull ?? 1;
  w.pull = p + me.genome.lang.cryRecovers * (1 - p);
  w.cryHeardAt = -1;
}

/** A pat backs a praise word said a moment ago; a scolding, a scold word; a cry, its own. */
function backCryWords(s: SimState, me: Critter, cry: number): void {
  const window = secToTicks(me.genome.lang.cryBackedSec);
  for (const w of me.lang.words) {
    if (typeof w.cryHeardAt !== 'number' || w.cryHeardAt < 0 || s.tick - w.cryHeardAt > window) continue;
    const m = meaningOf(w);
    if (m && m.kind === 'yelp' && m.index === cry) backCryWord(me, w);
  }
}

function wearCryWord(w: WordEntry, by: number): void {
  w.pull = (w.pull ?? 1) * (1 - by);
  w.cryHeardAt = -1;
}

/** A cry word said and never backed within `cryBackedSec` wears a little thinner. */
function tickCryWords(s: SimState, me: Critter): void {
  const window = secToTicks(me.genome.lang.cryBackedSec);
  for (const w of me.lang.words) {
    if (typeof w.cryHeardAt === 'number' && w.cryHeardAt >= 0 && s.tick - w.cryHeardAt > window) wearCryWord(w, me.genome.lang.cryWears);
  }
}

/**
 * "no candle" lands (pass 15): the scold word's punishment, a moment after the sentence, and this share of it spread over
 * every touching action on that thing, as a burn's is (section 6), without raising soreness, as if it were looking at the
 * thing. So "no candle" teaches "leave the candle alone" without a burn. (The plan had the thing's name call it over first,
 * so the punishment would find it looking; measured, that drew it back to the candle, so the name doesn't call it now.)
 */
function tickAim(s: SimState, me: Critter, ev: SimEvent[]): void {
  const aim = me.lang.aim;
  if (aim.at < 0 || s.tick < aim.at) return;
  injectPunishment(me, aim.amount);
  if (aim.amount > 0) ev.push({ type: 'punishment', tick: s.tick, amount: aim.amount, source: `"no" and the ${CLASSES[aim.cls]}` });
  const verb = VERBS[me.pet.action] as VerbName;
  const touching = me.pet.attention === aim.cls && TOUCH_VERBS.includes(verb) ? verb : null;
  spreadPunishment(s, me, aim.cls, touching, aim.amount * me.genome.lang.scoldAimSpreads, true);
  me.lang.aim = { at: -1, cls: -1, amount: 0 };
}

/** A pat while it sleeps: one doesn't wake it, a few in quick succession do (thirteenth pass, Rob). */
function patWhileAsleep(s: SimState, me: Critter, ev: SimEvent[]): void {
  const b = me.genome.body;
  const since = s.tick - secToTicks(b.patWakeWindowSec);
  const pats = [...me.pet.patsAsleep.filter((t) => t > since), s.tick].slice(-10);
  me.pet.patsAsleep = pats;
  if (b.patsToWake > 0 && pats.length >= b.patsToWake) wakeUp(s, me, ev, 'you');
}

/**
 * A touch that hurts teaches every way of touching that thing at once (thirteenth pass). Burned for pushing the lit
 * candle, it learned only "don't push it", and still bit, grabbed and swatted it: six ways to touch it, six lessons.
 * Now the burn's punishment also reaches each other touching action, on the connections about that thing only (seeing
 * it, and each feeling paired with seeing it), so it learns "don't touch the lit candle" without "don't grab anything".
 * The punishment fades over a second or so and teaches all the while, so it is applied here at once for its whole life,
 * the way it reaches the action it was doing. Only the fast weights move; repeats make it last, as with any lesson.
 */
function spreadPain(s: SimState, me: Critter, cls: number, verb: VerbName, rise: number): void {
  const share = me.genome.brain.painSpreads;
  if (!(share > 0) || !(rise > 0) || cls < 0) return;
  spreadPunishment(s, me, cls, verb, Math.min(1, rise * me.genome.chem.punishmentPerDriveRise) * share, false);
}

/**
 * Punishment spread over every touching action on one thing (but `except`, which the punishment itself reaches), on the
 * connections about that thing only. `asIfSeen`: as if it were looking at it (for "no candle", which is about the candle
 * whether or not it has turned to it yet).
 */
function spreadPunishment(s: SimState, me: Critter, cls: number, except: VerbName | null, punish: number, asIfSeen: boolean): void {
  if (!(punish > 0) || cls < 0) return;
  const lasts = 1 / (1 - fadePerTick(me.genome.chem.punishmentHalfLifeSec));
  const t = me.brain.decision;
  const x = decisionInputs(s, me);
  const about = [DEC.see + cls, ...DRIVES.map((_, d) => DEC.pair + d * CLASSES.length + cls)];
  if (asIfSeen) {
    const feel = lowMods(me).feelInputs;
    x[DEC.see + cls] = me.genome.brain.seeActivity;
    DRIVES.forEach((_, d) => (x[DEC.pair + d * CLASSES.length + cls] = me.chem.drives[d] * feel));
  }
  for (const other of TOUCH_VERBS) {
    if (other === except) continue;
    const o = VERBS.indexOf(other);
    for (const i of about) {
      const a = Math.min(1, x[i] ?? 0);
      if (!(a > 0)) continue;
      const k = i * t.nOut + o;
      t.inhFast[k] = 1 - (1 - t.inhFast[k]) * Math.exp(-me.genome.brain.learnRate * punish * lasts * a);
    }
  }
}

/**
 * Would it go to sleep here by itself (Rob, 11/20)? Not within a lit candle's light or the lava lamp's while it is on, not
 * near the jambox while it plays, and not near a window. (Told "sleep", it sleeps anywhere: see `canDo`.)
 */
export function quietForSleep(s: SimState, me: Critter, x: number): boolean {
  return whyNoSleep(s, me, x) === null;
}

/**
 * What keeps it from going to sleep here by itself, if anything: a thing's light or sound reaching here (its `senses`),
 * or a window.
 */
export function whyNoSleep(s: SimState, me: Critter, x: number): KindName | 'window' | null {
  const b = me.genome.body;
  if (!(b.sleepNeedsQuiet > 0)) return null;
  for (const o of s.objects) {
    if (!o.present || me.pet.holding === o.id) continue;
    const d = Math.abs(o.x - x);
    const senses = sensesOf(o.cls);
    const light = senses.light?.(me.genome);
    if (light && d <= light.range) return o.kind;
    const sound = senses.sound?.(me.genome);
    if (sound && d <= sound.keepsAwake) return o.kind;
  }
  return ROOMS[s.room].windows.some(([lo, hi]) => x >= lo - b.sleepWindowNear && x <= hi + b.sleepWindowNear) ? 'window' : null;
}

/** A fright wakes it up (thirteenth pass, Rob): tiredness falls by as much as fear rose, quietly (no reward). */
function frightWakes(me: Critter, rise: number): void {
  if (rise > 0) driftDrive(me, TIREDNESS, -rise * me.genome.world.frightWakes);
}

/**
 * Light spoils rest and sleep (thirteenth pass, Rob): within any thing's light (a lit candle, the lava lamp while it is
 * on: its `senses`), tiredness eases at only that light's share of the rate. (Where two lights overlap, the stronger one
 * counts.) 1 when nothing spoils it.
 */
export function restShare(s: SimState, me: Critter): number {
  let share = 1;
  for (const c of s.objects) {
    if (!c.present || me.pet.holding === c.id) continue;
    const light = sensesOf(c.cls).light?.(me.genome);
    if (light && Math.abs(c.x - me.pet.x) <= light.range) share = Math.min(share, light.restShare);
  }
  return share;
}

/**
 * How much the light falling on a thing catches the eye: any other thing's light that reaches it (a lit candle's, the
 * lava lamp's while on: their `senses`), the nearer the more. Where two lights overlap, the stronger counts.
 */
function lightPull(s: SimState, me: Critter, obj: WorldObject): number {
  let pull = 0;
  for (const c of s.objects) {
    if (c === obj || !c.present) continue;
    const light = sensesOf(c.cls).light?.(me.genome);
    if (light && light.range > 0) pull = Math.max(pull, light.lights * Math.max(0, 1 - Math.abs(c.x - obj.x) / light.range));
  }
  return pull;
}

/** A rest's or a sleep's drive changes a second, with the tiredness it eases spoiled by any light it lies in. */
function spoiled(s: SimState, me: Critter, perSec: NonNullable<Affordance['drivesPerSec']>): NonNullable<Affordance['drivesPerSec']> {
  const share = restShare(s, me);
  return share < 1 && (perSec.tiredness ?? 0) < 0 ? { ...perSec, tiredness: (perSec.tiredness ?? 0) * share } : perSec;
}

/**
 * The player holds the food up to its mouth, and it takes it: luring, as you would with a puppy. It needs no words,
 * so it is the way to get a bite out of a pet that doesn't know "eat" yet, and the bite is an "eat" the player can
 * say the word over and pat. It is a real meal: a hungry pet feels the relief, and that teaches it food is good.
 * The pet chews from the hand for longer than a meal it takes itself, so there is time to say the word.
 */
function handFeed(s: SimState, me: Critter, ev: SimEvent[]): void {
  const food = objectOfClass(s, me, FOOD);
  if (!food) return;
  // Picking the food up was about getting it, not naming it: nothing is singled out any more.
  if (pendingLive(s, me) && !me.lang.pending.guessing) me.lang.pending.until = -1;
  // If it was guessing what a word means, the guessing is set aside while it eats from your hand: the clock stops for
  // the bite, and the bite is not one of its guesses (an unpatted one does not count as "not eat", see decide()).
  if (pendingLive(s, me) && me.lang.pending.guessing) me.lang.pending.until += secToTicks(me.genome.body.handFedSec);
  // A word said just before is about this bite, not about how it was feeling: stop waiting for a pat about that.
  me.lang.pending.holdUntil = -1;
  me.brain.pointed.fill(0);
  me.brain.shown.fill(0);
  me.brain.called = 0;
  me.brain.selected = 0;
  if (s.youHold === food.id) s.youHold = -1;
  // The food ends up right in front of it. If it is not finished, it stays there on the floor.
  const pet = me.pet;
  // (Held out to it while it has the food in its mouth: it lets go, and eats from your hand.)
  if (pet.holding === food.id) letGo(s, me, ev, true);
  food.vx = 0;
  food.x = clampRoom(s, pet.x + pet.facing * me.genome.body.reach * 0.5);
  if (Math.abs(food.x - pet.x) < 1) food.x = clampRoom(s, pet.x - pet.facing * me.genome.body.reach * 0.5);
  // (Up on the platform, what it doesn't finish is left up there.)
  const perch = perchOf(s, me);
  food.on = perch ? perch.id : -1;
  if (perch) food.x = onPlatformX(s, perch, food.x);
  pet.previousAction = pet.action;
  pet.attention = FOOD;
  pet.action = EAT;
  me.brain.redecideAt = -1;
  beginAction(s, me, ev);
  pet.handFed = true;
  pet.prompted = true;
  // It is on its mind at once, so a word said in the same moment is pinned on the bite.
  me.lang.nounTrace[FOOD] = 1;
  me.lang.verbTrace[EAT] = me.genome.lang.verbSalienceActing;
  ev.push({ type: 'handfed', tick: s.tick });
}

// --- Crying out, and saying how it feels ---------------------------------------------------

/** A pat or a scolding that answers a word is an answer, not a reaction: no cry for a moment. */
function quietYelps(s: SimState, me: Critter): void {
  const until = s.tick + secToTicks(me.genome.lang.yelpAnswerQuietSec);
  if (until > me.pet.yelpReadyAt) me.pet.yelpReadyAt = until;
}

/**
 * Hurt (a strong punishment) or delighted (a strong reward): it cries out. The cry is innate and not a word.
 * If the player has taught it a word for that cry, it says the word instead.
 * Either way the cry stays on its mind for a few seconds, so a word said straight after is about the cry.
 */
function tickYelp(s: SimState, me: Critter, ev: SimEvent[]): void {
  const g = me.genome.lang;
  if (s.tick < me.pet.yelpReadyAt) return;
  let kind = -1;
  // (A level of 0 or less switches that cry off, rather than making it cry forever.)
  if (g.yelpHurtAbove > 0 && me.chem.punishment >= g.yelpHurtAbove) kind = HURT;
  else if (g.yelpDelightAbove > 0 && me.chem.reward >= g.yelpDelightAbove) kind = DELIGHTED;
  if (kind < 0) return;

  me.pet.yelpReadyAt = s.tick + secToTicks(g.yelpCooldownSec);
  me.pet.lastYelp = { kind, tick: s.tick };
  me.lang.yelpTrace[kind] = 1;
  // (The cry itself backs its word, if it was said a moment ago: pass 15.)
  backCryWords(s, me, kind);
  const word = wordFor(me, 'yelp', kind);
  if (word) {
    say(s, me, `${shownOf(word)}!`, ev);
    word.yelp[kind] += g.rehearsal * (1 - word.yelp[kind]);
  } else {
    // A sound, not a word: it opens its mouth but this is not speech.
    me.pet.said = { text: YELP_SOUNDS[YELPS[kind]], tick: s.tick };
    me.pet.lastSpokeAt = s.tick;
  }
  ev.push({ type: 'yelped', tick: s.tick, kind: YELPS[kind], word: word ? shownOf(word) : null });
}

/**
 * Once it has a word for a feeling, it says it by itself while it plainly feels that way:
 * "spot hungry", with its name first if it has one. Rarely, so it doesn't nag, and never while it is
 * busy working out what a new word means.
 */
function maybeSayFeeling(s: SimState, me: Critter, ev: SimEvent[]): void {
  const g = me.genome.lang;
  const pet = me.pet;
  if (pendingLive(s, me) || pet.asleep) return;
  if (pet.lastSpokeAt >= 0 && s.tick - pet.lastSpokeAt < g.speakCooldownSec * TICK_HZ) return;
  if (pet.lastFeltAt >= 0 && s.tick - pet.lastFeltAt < g.feelSpeakCooldownSec * TICK_HZ) return;
  let drive = -1;
  let strongest = 0;
  for (let d = 0; d < DRIVES.length; d++) {
    const strength = feelStrength(s, me, d);
    if (strength > strongest && wordFor(me, 'feel', d)) {
      drive = d;
      strongest = strength;
    }
  }
  if (drive < 0) return;
  if (nextRandom(s) >= (g.feelTalkPerSec * strongest) / TICK_HZ) return;
  const feelWord = wordFor(me, 'feel', drive);
  if (!feelWord) return;
  const nameWord = wordFor(me, 'who', SELF);
  say(s, me, nameWord ? `${shownOf(nameWord)} ${shownOf(feelWord)}` : shownOf(feelWord), ev);
  pet.lastFeltAt = s.tick;
  // Practice, as with every word it uses.
  feelWord.feel[drive] += g.rehearsal * (1 - feelWord.feel[drive]);
  if (nameWord) nameWord.who[SELF] += g.rehearsal * (1 - nameWord.who[SELF]);
}

// --- Low states and death (twelfth pass) -------------------------------------------------

/**
 * Each feeling has its own low state (stupor, languor, depression, anger, handicapped, trauma: see low.ts). It goes into
 * it while the feeling is high, and comes back out slowly once the feeling has eased; soup speeds that up. While it is
 * in one, some drives build up by themselves (a hungry pet gets tired, sore and upset). A feeling at its worst for long
 * enough kills it: the clock counts only while the game is in view, and runs back down while the feeling isn't at its
 * worst. The low state always comes first, so there is a warning.
 */
function tickLow(s: SimState, me: Critter, ev: SimEvent[]): void {
  const g = me.genome.low;
  const pet = me.pet;
  const wasIll = pet.ill;
  const dt = 1 / TICK_HZ;
  for (let d = 0; d < DRIVES.length; d++) {
    const level = me.chem.drives[d];
    const was = pet.low[d] > 0;
    if (level > g.above) pet.low[d] = 1;
    else if (level < g.leaveBelow && pet.low[d] > 0) {
      const next = pet.low[d] - (g.recoverSec > 0 ? dt / g.recoverSec : 1);
      pet.low[d] = next > 1e-6 ? next : 0;
    }
    const now = pet.low[d] > 0;
    if (now !== was) ev.push({ type: 'low', tick: s.tick, drive: DRIVES[d], state: lowName(me, d), on: now });
    // The death clock.
    const clock = pet.deathClock[d];
    if (level >= g.deathAt) {
      if (s.seen) {
        if (clock === 0) ev.push({ type: 'dying', tick: s.tick, drive: DRIVES[d] });
        pet.deathClock[d] = clock + dt;
      }
    } else if (clock > 0) pet.deathClock[d] = Math.max(0, clock - dt * g.deathClockBack);
  }
  // What being low does to its other feelings (unpunished, like a drift).
  const mods = lowMods(me);
  for (let d = 0; d < DRIVES.length; d++) if (mods.drives[d] !== 0) driftDrive(me, d, mods.drives[d] * dt);
  pet.ill = pet.low.some((v) => v > 0);
  if (pet.ill !== wasIll) ev.push({ type: 'health', tick: s.tick, ill: pet.ill });
  // How much life is left: all of it, until a feeling sits at its worst.
  const worst = Math.max(...pet.deathClock);
  me.chem.health = g.deathAfterSec > 0 ? Math.max(0, 1 - worst / g.deathAfterSec) : 1;
  if (g.deathAfterSec > 0 && worst >= g.deathAfterSec) {
    pet.dead = true;
    pet.diedOf = pet.deathClock.indexOf(worst);
    pet.diedAt = s.tick;
    pet.asleep = false;
    pet.wakeAt = -1;
    if (pet.holding >= 0) letGo(s, me, ev);
    ev.push({ type: 'died', tick: s.tick, drive: DRIVES[pet.diedOf] });
    return;
  }
  // Lonely and low, it sobs now and then (a sound, not a word).
  const lonely = DRIVES.indexOf('loneliness');
  if (inLow(me, lonely) && !pet.asleep && g.sobEverySec > 0 && s.tick - Math.max(pet.lastSobAt, pet.lastSpokeAt) >= g.sobEverySec * TICK_HZ) {
    pet.lastSobAt = s.tick;
    pet.said = { text: 'sniff…', tick: s.tick };
    pet.lastSpokeAt = s.tick;
    ev.push({ type: 'sob', tick: s.tick });
  }
}

/**
 * Bring each low state it is in this much nearer its end (the soup is medicine). Only once the feeling has eased. A state
 * it ends says so, as one that runs out does (thirteenth pass: until then the log never said it was over).
 */
function mend(s: SimState, me: Critter, amount: number, ev: SimEvent[]): void {
  for (let d = 0; d < DRIVES.length; d++) {
    if (!(me.pet.low[d] > 0) || me.chem.drives[d] > me.genome.low.above) continue;
    const next = me.pet.low[d] - amount;
    me.pet.low[d] = next > 1e-6 ? next : 0;
    if (me.pet.low[d] === 0) ev.push({ type: 'low', tick: s.tick, drive: DRIVES[d], state: lowName(me, d), on: false });
  }
}

// --- Eye-catches, sight and showing (twelfth pass) ---------------------------------------------

/** Something just happened to a thing that makes it catch the eye. Fades (see `eyeCatchHalfLifeSec`). */
function catchEye(s: SimState, o: WorldObject, pull: number): void {
  if (!(pull > 0)) return;
  const left = catchLeft(s, worldGenome(s), o);
  o.catchAt = s.tick;
  o.catchPull = Math.max(pull, left);
}

/** How much of a thing's last eye-catch is left right now, to eyes with these genes. */
function catchLeft(s: SimState, g: Genome, o: WorldObject): number {
  if (o.catchAt < 0 || !(o.catchPull > 0)) return 0;
  const half = Math.max(0.1, g.brain.eyeCatchHalfLifeSec);
  return o.catchPull * Math.pow(0.5, (s.tick - o.catchAt) / TICK_HZ / half);
}

/**
 * Can it see this spot? From the floor, within a share of the room's width on each side; from the floating platform, the
 * whole room. (One rule for showing a thing and hearing the jambox. Attention itself still just dims far things.)
 */
export function inSight(s: SimState, me: Critter, x: number): boolean {
  if (me.pet.perch >= 0) return true;
  return Math.abs(x - me.pet.x) <= me.genome.brain.sightShare * roomWidth(s);
}

/** The player is showing it this thing: it counts like pointing at it (see `shown` in types.ts). */
function showThing(me: Critter, cls: number): void {
  me.brain.shown.fill(0);
  me.brain.shown[cls] = 1;
  me.brain.pointed.fill(0);
  me.brain.called = 0;
  me.brain.selected = 0;
}

/**
 * The player holds a thing up by hand (drags it) at x: it moves with the hand, so the pet sees it move, and while it
 * is in its sight it counts as shown. The pet can't touch a thing in your hand. `id` -1 lets go of it where it is.
 */
function holdByHand(s: SimState, id: number, x: number | undefined, ev: SimEvent[]): void {
  if (!Number.isInteger(id) || id < 0) {
    s.youHold = -1;
    return;
  }
  const o = s.objects.find((t) => t.id === id);
  if (!o || !o.present || o.kind === 'hand' || typeof x !== 'number' || !Number.isFinite(x)) return;
  if (s.youHold !== o.id) {
    // Taken from its mouth, or from under it.
    eachLiving(s, ev, (me) => takenFrom(s, me, o, ev));
    s.youHold = o.id;
    // (Lifted off the platform, it is in your hand now. The platform itself keeps what is on it.)
    if (o.kind !== 'platform') o.on = -1;
  }
  // (A thrown urn caught while it still rolls had already landed: it spilled where it was.)
  caughtRolling(s, o, ev);
  const was = o.x;
  o.x = clampRoom(s, x);
  o.vx = 0;
  if (o.kind === 'platform') platformMoved(s, o, o.x - was, false);
  // Moving in your hand, it catches the eye the way a moving thing does.
  if (Math.abs(o.x - was) > 0.3) catchEye(s, o, worldGenome(s).brain.movementPull);
  eachLiving(s, ev, (me) => {
    if (inSight(s, me, o.x)) showThing(me, o.cls);
  });
}

// --- Music (twelfth pass) ------------------------------------------------------------------

/** Seconds the jambox has played in the last ten minutes. */
export function musicPlayedSec(s: SimState): number {
  return s.jam.log.reduce((a, b) => a + b, 0);
}

/** Has it had too much music lately? Then more of it bores and upsets it instead (Rob, 11/20). */
export function tooMuchMusic(s: SimState): boolean {
  return musicPlayedSec(s) > worldGenome(s).world.jamTooMuchSec;
}

/**
 * The jambox is pressed (by the player, or the pet pushes or hits it): it plays for a minute, or, while it plays, turns
 * off (Rob, 11/20: on/off, not "start again"). Turning it off catches no eye. The overuse log has only what it played.
 */
function pressJambox(s: SimState, o: WorldObject, by: 'you' | 'it', ev: SimEvent[]): void {
  const w = worldGenome(s).world;
  if (o.state === 'playing') {
    setState(o, 'off');
    s.jam.until = -1;
    ev.push({ type: 'music', tick: s.tick, on: false, by });
    return;
  }
  setState(o, 'playing');
  s.jam.until = s.tick + secToTicks(w.jamSec);
  catchEye(s, o, w.musicCatch);
  ev.push({ type: 'music', tick: s.tick, on: true, by });
  // Music coming on within earshot wakes it (thirteenth pass, Rob; earshot is its sight, the music's own range).
  eachLiving(s, ev, (me) => {
    if (me.pet.asleep && inSight(s, me, o.x)) wakeUp(s, me, ev, 'you');
  });
}

/**
 * The lava lamp is switched on or off (thirteenth pass, Rob), by you or by the critter pushing or hitting it. On, its
 * blobs start, which catches the eye (fading); no fun of its own: the fun is in watching it. Off, nothing.
 */
function switchLamp(s: SimState, o: WorldObject, by: 'you' | 'it', ev: SimEvent[]): void {
  setState(o, o.state === 'on' ? 'off' : 'on');
  if (o.state === 'on') catchEye(s, o, worldGenome(s).world.lampOnCatch);
  ev.push({ type: 'toggled', tick: s.tick, kind: o.kind, state: o.state, by });
}

/** The jambox's clock: the minute log moves on, and the music stops when its time is up. Returns the jambox if it plays. */
function tickJambox(s: SimState, ev: SimEvent[]): WorldObject | null {
  const minute = Math.floor(s.tick / (60 * TICK_HZ));
  if (minute !== s.jam.minute) {
    const shift = Math.min(JAM_MINUTES, Math.max(0, minute - s.jam.minute));
    for (let i = 0; i < shift; i++) {
      s.jam.log.pop();
      s.jam.log.unshift(0);
    }
    s.jam.minute = minute;
  }
  const box = s.objects.find((o) => o.kind === 'jambox');
  if (!box || box.state !== 'playing') return null;
  if (!box.present || s.tick >= s.jam.until) {
    setState(box, 'off');
    s.jam.until = -1;
    ev.push({ type: 'music', tick: s.tick, on: false, by: 'itself' });
    return null;
  }
  s.jam.log[0] += 1 / TICK_HZ;
  return box;
}

/** The music plays on (or stops), and every critter hears it. */
function tickMusic(s: SimState, ev: SimEvent[]): void {
  const box = tickJambox(s, ev);
  if (box) eachLiving(s, ev, (me) => hearMusic(s, me, box, ev));
}

/**
 * While the jambox plays: how good it is depends on how far away the pet is. Right up close it is too loud (fear, and
 * none of the good); a little way off it is at its best; farther, less; out of sight, nothing. Played too much lately,
 * it bores and upsets it instead.
 */
function hearMusic(s: SimState, me: Critter, box: WorldObject, ev: SimEvent[]): void {
  if (me.pet.dead || !inSight(s, me, box.x)) return;
  const w = me.genome.world;
  const reach = me.genome.body.reach;
  const d = Math.abs(box.x - me.pet.x);
  if (d <= reach && me.pet.perch < 0) {
    const fear = me.chem.drives[FEAR];
    applyDriveChanges(s, me, { fear: w.jamLoudFearPerSec }, 1 / TICK_HZ, 'the music, too loud', ev);
    frightWakes(me, me.chem.drives[FEAR] - fear);
    return;
  }
  const edge = me.pet.perch >= 0 ? roomWidth(s) : me.genome.brain.sightShare * roomWidth(s);
  const share = d <= w.jamNearRange ? 1 : edge > w.jamNearRange ? Math.max(0, 1 - (d - w.jamNearRange) / (edge - w.jamNearRange)) : 0;
  if (share <= 0) return;
  if (tooMuchMusic(s)) {
    applyDriveChanges(s, me, { boredom: w.jamBoredPerSec * share, distress: w.jamUpsetPerSec * share }, 1 / TICK_HZ, 'the music, again', ev);
  } else {
    applyDriveChanges(s, me, { tiredness: -w.jamTiredPerSec * share, boredom: -w.jamBoredPerSec * share, distress: -w.jamUpsetPerSec * share }, 1 / TICK_HZ, 'the music', ev);
  }
}

/**
 * A lit candle's glow makes it drowsy (tiredness up, unpunished, like walking); right by the flame it perks up
 * (tiredness down, unrewarded, so it isn't drawn to the flame by it). Rob, 11/20: "drowsy in the glow".
 */
function tickCandle(s: SimState, me: Critter): void {
  const w = me.genome.world;
  const reach = me.genome.body.reach;
  for (const c of s.objects) {
    if (!c.present || c.kind !== 'candle' || c.state !== 'lit' || me.pet.holding === c.id) continue;
    // (Up on the platform it is above the glow.)
    if (me.pet.perch >= 0) continue;
    const d = Math.abs(c.x - me.pet.x);
    if (d <= reach) driftDrive(me, TIREDNESS, -w.candlePerkPerSec / TICK_HZ);
    else if (d <= w.candleLightRange) {
      driftDrive(me, TIREDNESS, w.candleDrowsyPerSec / TICK_HZ);
      // Its glow calms it a little (thirteenth pass), quietly, so it isn't drawn to the flame by it.
      driftDrive(me, DISTRESS, -w.candleGlowCalmPerSec / TICK_HZ);
    }
  }
}

// --- The plant, the water and glimmers (thirteenth pass) -----------------------------------------

/** The pairs whose glimmer pays, in the order the old saves' `glimmer.habit` had them. (The plant and a window only ever hint.) */
export const GLIMMER_PAIRS: readonly GlimmerPair[] = ['doll and bed', 'water and plant'];

function presentKind(s: SimState, kind: KindName): WorldObject | undefined {
  return s.objects.find((o) => o.kind === kind && o.present);
}

/** Within a critter's reach of each other, and on the same level (both on the floor, or on the same platform). */
function together(s: SimState, a: WorldObject, b: WorldObject): boolean {
  return a.on === b.on && Math.abs(a.x - b.x) <= worldGenome(s).body.reach;
}

/** How fast the plant grows right now: faster under a window, faster watered (Rob), both at once their product. */
export function plantGrowRate(s: SimState, plant: WorldObject): number {
  const w = worldGenome(s).world;
  return (underWindow(s.room, plant.x) >= 0 ? w.plantWindowTimes : 1) * (s.plant.wateredUntil > s.tick ? w.plantWaterTimes : 1);
}

/** Is the plant watered now (for the next few minutes)? */
export function plantWatered(s: SimState): boolean {
  return s.plant.wateredUntil > s.tick;
}

/** The plant grows while the game is open, a stage at a time, each stage longer than the one before. */
function tickPlant(s: SimState, ev: SimEvent[]): void {
  const plant = presentKind(s, 'plant');
  if (!plant) return;
  const i = (PLANT_STAGES as readonly string[]).indexOf(plant.state);
  if (i < 0 || i >= PLANT_STAGES.length - 1) return;
  s.plant.grownSec += plantGrowRate(s, plant) / TICK_HZ;
  const need = plantStageSec(worldGenome(s), i);
  if (s.plant.grownSec < need) return;
  s.plant.grownSec = 0;
  setState(plant, PLANT_STAGES[i + 1]);
  ev.push({ type: 'grew', tick: s.tick, stage: plant.state });
}

/** The flower's cure, for a minute after it was eaten while low: each feeling it was low in eases a little more, quietly. */
function tickCure(s: SimState, me: Critter): void {
  const p = me.pet;
  if (p.cureUntil < 0) return;
  if (s.tick >= p.cureUntil) {
    p.cureUntil = -1;
    p.cureDrives = zeros(DRIVES.length);
    return;
  }
  const w = me.genome.world;
  for (let d = 0; d < DRIVES.length; d++) {
    if (!(p.cureDrives[d] > 0)) continue;
    const room = me.chem.drives[d] - w.flowerCureFloor;
    if (room > 0) driftDrive(me, d, -Math.min(room, w.flowerCurePerSec / TICK_HZ));
  }
}

/** One drink of water used (a drink, or watering the plant). The last one leaves it empty. */
function useWater(s: SimState, urn: WorldObject): void {
  s.urn.drinks = Math.max(0, s.urn.drinks - 1);
  if (s.urn.drinks === 0) setState(urn, 'empty');
}

/**
 * Two things that go together glimmer (Rob): a sparkle over both for a moment, which catches its eye. When a critter
 * made the pair (`maker`; null when you did) and it does something, it eases that critter's boredom at once (a reward), a
 * little less each time, forgotten slowly.
 */
function glimmer(s: SimState, maker: Critter | null, pair: GlimmerPair, ids: number[], window: number, pays: boolean, ev: SimEvent[]): void {
  const w = worldGenome(s).world;
  const by = maker ? 'it' : 'you';
  s.glimmer.shows = [...s.glimmer.shows.filter((x) => x.until > s.tick), { ids, window, until: s.tick + secToTicks(w.glimmerSec) }].slice(-6);
  for (const id of ids) {
    const o = s.objects.find((t) => t.id === id);
    if (o) catchEye(s, o, w.glimmerCatch);
  }
  let paid = 0;
  if (maker && pays && GLIMMER_PAIRS.includes(pair) && maker.genome.world.glimmerPay > 0) {
    // (It gets used to each pair's glimmer, the way it gets used to anything: mind.ts.)
    const source = glimmerSource(pair);
    paid = applyDriveChanges(s, maker, felt(maker.genome, { boredom: -maker.genome.world.glimmerPay }, usedTo(maker, source)), 1, 'a glimmer', ev);
    getUsedTo(maker, source);
  }
  ev.push({ type: 'glimmer', tick: s.tick, pair, by, paid, ...(maker ? { who: maker.id } : {}) });
}

/**
 * The urn, put down by the plant with water in it, waters the plant (Rob). The glimmer pays only if it wasn't watered.
 * `maker` is the critter that put it there, null for you.
 */
function water(s: SimState, maker: Critter | null, urn: WorldObject, ev: SimEvent[]): void {
  const plant = presentKind(s, 'plant');
  if (!plant || urn.kind !== 'urn' || s.urn.drinks <= 0 || !together(s, urn, plant)) return;
  const fresh = !plantWatered(s);
  useWater(s, urn);
  s.plant.wateredUntil = s.tick + secToTicks(worldGenome(s).world.plantWaterSec);
  ev.push({ type: 'watered', tick: s.tick, by: maker ? 'it' : 'you', ...(maker ? { who: maker.id } : {}) });
  if (fresh || !maker) glimmer(s, maker, 'water and plant', [urn.id, plant.id], -1, fresh, ev);
}

/** The doll put down by the bed: it pays once, then not again until the two have been apart a while. */
function dollMeetsBed(s: SimState, maker: Critter | null, doll: WorldObject, ev: SimEvent[]): void {
  const bed = presentKind(s, 'bed');
  if (!bed || !together(s, doll, bed)) return;
  if (!maker) {
    glimmer(s, null, 'doll and bed', [doll.id, bed.id], -1, false, ev);
    return;
  }
  if (!s.glimmer.dollBedArmed) return;
  s.glimmer.dollBedArmed = false;
  s.glimmer.dollBedApartSince = -1;
  glimmer(s, maker, 'doll and bed', [doll.id, bed.id], -1, true, ev);
}

/** You put the plant under a window: it glimmers there, a hint for you (the critter can't move the pot). Pays nothing. */
function plantAtWindow(s: SimState, plant: WorldObject, ev: SimEvent[]): void {
  const win = underWindow(s.room, plant.x);
  if (win >= 0) glimmer(s, null, 'plant and window', [plant.id], win, false, ev);
}

/** A thing was put down (by a critter, `maker`, or by you, null): next to a thing it goes with, it glimmers. */
function placed(s: SimState, maker: Critter | null, o: WorldObject, ev: SimEvent[]): void {
  if (maker?.pet.dead || !o.present) return;
  if (o.kind === 'doll') dollMeetsBed(s, maker, o, ev);
  else if (o.kind === 'urn') water(s, maker, o, ev);
}

/**
 * A thrown thing has come to rest: the urn spills (watering the plant, if it landed by it); the doll may meet the bed.
 * `thrower` is the critter that threw it.
 */
function landed(s: SimState, thrower: Critter, o: WorldObject, ev: SimEvent[]): void {
  if (o.kind === 'urn') {
    water(s, thrower, o, ev);
    if (s.urn.drinks > 0) {
      s.urn.drinks = 0;
      setState(o, 'empty');
    }
  } else if (o.kind === 'doll') dollMeetsBed(s, thrower, o, ev);
}

/** How many things it can see right now: things in the room within its sight, not your hand (thirteenth pass). */
export function thingsInView(s: SimState, me: Critter): number {
  const other = otherOf(s, me);
  // (The other critter, in sight, is one more thing to look at: C1a.)
  return s.objects.filter((o) => o.present && o.kind !== 'hand' && inSight(s, me, o.x)).length + (other && inSight(s, me, other.pet.x) ? 1 : 0);
}

/**
 * How many times as fast boredom builds right now (thirteenth pass, Rob: faster in a bare view). Seeing
 * `boredomBusyAt` things or more, 1; seeing none, `boredomBareTimes`; a straight line between. Asleep (or dead), 1.
 */
export function boredomPace(s: SimState, me: Critter): number {
  const c = me.genome.chem;
  if (me.pet.asleep || me.pet.dead || c.boredomBusyAt <= 0) return 1;
  const bare = Math.max(0, 1 - thingsInView(s, me) / c.boredomBusyAt);
  return 1 + (c.boredomBareTimes - 1) * bare;
}

/** The bare view's extra boredom, on top of its own build-up: quiet, like the build-up itself. */
function tickBareView(s: SimState, me: Critter): void {
  const pace = boredomPace(s, me);
  if (pace === 1) return;
  driftDrive(me, BOREDOM, (me.genome.chem.drives.boredom.driftPerSec * (pace - 1)) / TICK_HZ);
}

/**
 * What let it down just now, if anything, while its frown shows (Rob, 11/21: the let-down is a disappointment now). The
 * thing (null for an action on nothing, a jump on the spot) and the feeling it expected most of.
 */
export function letDownBy(s: SimState, me: Critter): { kind: KindName | null; drive: DriveName } | null {
  const pet = me.pet;
  if (pet.dead || pet.asleep || s.tick >= pet.letDown.until || pet.letDown.drive < 0) return null;
  return { kind: pet.letDown.kind || null, drive: DRIVES[pet.letDown.drive] };
}

/**
 * Disappointment (Rob, 11/21; the genome's `mind`). It expects of each thing what doing that to it gave it before, worn
 * thin as it is used to it. A go that pays nothing when it expected something is a dip, sized by what it expected: a
 * lesson that changes no feeling, or a rise in upset (`disappointUpset`). A go that does nothing at all (pushing the bed)
 * is judged against what that action has paid on anything. A thing with its own when-nothing-to-ease effect (a tummy
 * ache) has that instead. Then the expectation moves toward what it got: the habit fades, and comes back when it pays.
 */
function expectAndJudge(
  s: SimState, me: Critter,
  verb: VerbName,
  obj: WorldObject | null,
  aff: Affordance,
  count: number,
  before: readonly number[],
  got: readonly number[],
  relief: number,
  didNothing: boolean,
  ev: SimEvent[],
): void {
  const g = me.genome;
  const m = g.mind;
  const f = freshness(g, count);
  const thinning = DRIVES.map((d) => wears(g, d, -1));
  // What it got, as it would be fresh: what it learns to expect.
  const fresh = got.map((v, d) => (thinning[d] && f > 0 ? v / f : v));
  const ownKey = obj ? `${verb} ${obj.kind}` : verb;
  const anyKey = `${verb} (anything)`;
  const basis = me.pet.expects[ownKey] ?? (didNothing ? me.pet.expects[anyKey] : undefined);
  if (basis && !aff.ifNoRelief && relief < (aff.worthwhileAbove ?? NO_RELIEF_BELOW)) {
    let expected = 0;
    let most = -1;
    for (let d = 0; d < DRIVES.length; d++) {
      // (It doesn't expect comfort it doesn't need, where the thing only pays above a level: your hand, a rest.)
      const floor = aff.floors?.[DRIVES[d]];
      if (floor !== undefined && before[d] <= floor) continue;
      const e = (basis[d] ?? 0) * (thinning[d] ? f : 1);
      expected += e;
      if (most < 0 || e > (basis[most] ?? 0) * (thinning[most] ? f : 1)) most = d;
    }
    if (expected >= m.disappointAbove && m.disappointment > 0) {
      const dip = m.disappointment * expected;
      const what = obj ? CLASSES[obj.cls] : 'nothing';
      if (m.disappointUpset > 0) applyDriveChanges(s, me, { distress: dip }, 1, `let down by ${verb} ${what}`, ev);
      else injectPunishment(me, dip * g.chem.punishmentPerDriveRise);
      me.pet.letDown = { kind: obj?.kind ?? '', drive: most, until: s.tick + secToTicks(m.disappointShowSec) };
      ev.push({ type: 'disappointed', tick: s.tick, verb, target: obj ? (CLASSES[obj.cls] as ClassName) : null, expected, dip });
    }
  }
  const learn = (key: string): void => {
    const e = me.pet.expects[key] ?? (fresh.some((v) => v > 1e-3) ? zeros(DRIVES.length) : undefined);
    if (!e) return;
    for (let d = 0; d < DRIVES.length; d++) e[d] += m.expectLearns * (fresh[d] - e[d]);
    if (e.every((v) => v < 1e-3)) delete me.pet.expects[key];
    else me.pet.expects[key] = e;
  };
  learn(ownKey);
  learn(anyKey);
  // (So a broken run can't grow it for ever: the least expected go first.)
  const keys = Object.keys(me.pet.expects);
  if (keys.length > USED_MAX) {
    const sum = (k: string) => me.pet.expects[k].reduce((a, b) => a + b, 0);
    delete me.pet.expects[keys.reduce((a, b) => (sum(a) <= sum(b) ? a : b))];
  }
}

/** A save's expectations: by name, a number a feeling, finite and not negative, and not too many. */
function expectations(x: unknown, n: number): boolean {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return false;
  const entries = Object.entries(x as Record<string, unknown>);
  return entries.length <= USED_MAX && entries.every(([k, v]) => k.length <= USED_NAME_MAX && Array.isArray(v) && v.length === n && v.every((y) => typeof y === 'number' && Number.isFinite(y) && y >= 0));
}

/**
 * The critter that set a rolling thing going (C1a: `movedBy`), if it is still alive; else the first one alive. None if
 * every critter has died.
 */
function rollerOf(s: SimState, o: WorldObject): Critter | null {
  const by = typeof o.movedBy === 'number' ? critterById(s, o.movedBy) : undefined;
  return by && !by.pet.dead ? by : (living(s)[0] ?? null);
}

/** A thrown urn picked up while it still rolls had already landed and spilled where it was (only a throw rolls it). */
function caughtRolling(s: SimState, o: WorldObject, ev: SimEvent[]): void {
  const thrower = o.kind === 'urn' && o.vx !== 0 ? rollerOf(s, o) : null;
  if (thrower) landed(s, thrower, o, ev);
}

/** Glimmers fade, what it got used to is slowly forgotten, and the doll and the bed are ready again once long apart. */
function tickGlimmer(s: SimState): void {
  const w = worldGenome(s).world;
  const g = s.glimmer;
  if (g.shows.some((x) => x.until <= s.tick)) g.shows = g.shows.filter((x) => x.until > s.tick);
  if (g.dollBedArmed) return;
  const doll = presentKind(s, 'doll');
  const bed = presentKind(s, 'bed');
  if (!doll || !bed) return;
  if (together(s, doll, bed)) g.dollBedApartSince = -1;
  else if (g.dollBedApartSince < 0) g.dollBedApartSince = s.tick;
  else if (s.tick - g.dollBedApartSince >= secToTicks(w.glimmerApartSec)) {
    g.dollBedArmed = true;
    g.dollBedApartSince = -1;
  }
}

// --- Things that fade ---------------------------------------------------------------------

function scale(values: number[], factor: number): void {
  for (let i = 0; i < values.length; i++) {
    const v = values[i] * factor;
    values[i] = v < 1e-4 ? 0 : v;
  }
}

function tickFading(s: SimState, me: Critter): void {
  const g = me.genome.brain;
  scale(me.brain.actionFatigue, fadePerTick(g.actionFatigueHalfLifeSec));
  scale(me.brain.attentionFatigue, fadePerTick(g.attentionFatigueHalfLifeSec));
  // While it is working out a new word, it keeps the thing you named in mind. And while it gets up after you woke it,
  // it keeps what you said in mind: "eat apple" said to a sleeping pet is still "eat apple" once it has stretched.
  const gettingUp = VERBS[me.pet.action] === 'wake up' && me.pet.phase === 'act';
  if (!isGuessing(s, me) && !gettingUp) scale(me.brain.heardNoun, fadePerTick(g.heardHalfLifeSec));
  if (!gettingUp) scale(me.brain.heardVerb, fadePerTick(g.heardHalfLifeSec));
  scale(me.brain.tried, fadePerTick(me.genome.lang.triedHalfLifeSec));
  // What it got used to is forgotten, by half every so often, whatever it does meanwhile (Rob, 11/21: one rule).
  forgetUsed(me);
  // A thing you hold up in its sight stays shown for as long as you hold it there.
  const held = s.youHold >= 0 ? s.objects.find((o) => o.id === s.youHold && o.present) : undefined;
  const heldInSight = !!held && inSight(s, me, held.x);
  if (held && heldInSight) me.brain.shown[held.cls] = 1;
  // While it waits to hear whether it got a name right, it keeps hold of what you singled out.
  if (pendingLive(s, me) && !me.lang.pending.guessing) return;
  scale(me.brain.pointed, fadePerTick(g.pointHalfLifeSec));
  // (Held out of sight, it fades like anything else: a word said then must not name it.)
  if (!heldInSight) scale(me.brain.shown, fadePerTick(g.showHalfLifeSec));
  const called = me.brain.called * fadePerTick(g.pointHalfLifeSec);
  me.brain.called = called < 1e-4 ? 0 : called;
  const selected = me.brain.selected * fadePerTick(g.pointHalfLifeSec);
  me.brain.selected = selected < 1e-4 ? 0 : selected;
}

// --- The room -----------------------------------------------------------------------------

function tickObjects(s: SimState, ev: SimEvent[]): void {
  const friction = Math.pow(BALL_FRICTION_PER_SEC, 1 / TICK_HZ);
  for (const o of s.objects) {
    if (!o.present && o.returnsAt >= 0 && s.tick >= o.returnsAt) {
      o.present = true;
      o.x = o.homeX;
      o.on = -1;
      o.vx = 0;
      o.returnsAt = -1;
    }
    // (In the player's hand, it goes where the hand goes.)
    if (o.id === s.youHold) continue;
    const rolling = o.vx !== 0;
    if (o.vx !== 0 && o.on >= 0) {
      // Rolling along the platform: off the end, it falls to the floor and rolls on from there.
      o.x += o.vx / TICK_HZ;
      const p = s.objects.find((x) => x.id === o.on);
      if (!p || Math.abs(o.x - p.x) > PLATFORM_HALF_WIDTH) {
        o.on = -1;
        o.homeX = o.x;
      }
      o.x = clampRoom(s, o.x);
      o.vx *= friction;
      if (Math.abs(o.vx) < STOP_SPEED) o.vx = 0;
    } else if (o.vx !== 0) {
      o.x += o.vx / TICK_HZ;
      // Rolling things bounce off the raised edge of the play mat (or the walls, if it has been taken off the mat).
      const [matLeft, matRight] = ROOMS[s.room].mat;
      const onMat = o.homeX >= matLeft && o.homeX <= matRight;
      const left = onMat ? matLeft : ROOM_MARGIN;
      const right = onMat ? matRight : roomWidth(s) - ROOM_MARGIN;
      if (o.x < left) {
        o.x = left;
        o.vx = -o.vx * BOUNCE_KEEP;
      } else if (o.x > right) {
        o.x = right;
        o.vx = -o.vx * BOUNCE_KEEP;
      }
      o.vx *= friction;
      if (Math.abs(o.vx) < STOP_SPEED) o.vx = 0;
    }
    // Where a thrown or rolled thing comes to rest is where it belongs now (the apple keeps its plate). A thing that
    // lives on the play mat stays one.
    if (rolling && o.vx === 0 && o.kind !== 'food') {
      const [matLeft, matRight] = ROOMS[s.room].mat;
      const onMat = o.homeX >= matLeft && o.homeX <= matRight;
      if (!onMat || (o.x >= matLeft && o.x <= matRight)) o.homeX = o.x;
    }
    // A thrown thing has landed (only the critter throws): the urn spills where it lands, and a thing that lands by one
    // it goes with glimmers (thirteenth pass).
    if (rolling && o.vx === 0) {
      const thrower = rollerOf(s, o);
      if (thrower) {
        const from = ev.length;
        landed(s, thrower, o, ev);
        tag(thrower, ev, from);
      }
    }
  }
}

// --- Doing things -------------------------------------------------------------------------

/** Where the pet wants to stand to act on an object. */
function standSpot(s: SimState, me: Critter, obj: WorldObject, verb: VerbName): number {
  // Up on the platform: to a thing up there it walks along the top; anything else it does from where it is.
  const perch = perchOf(s, me);
  if (perch) {
    if (obj.on !== perch.id) return me.pet.x;
    const d = obj.x - me.pet.x;
    if (verb !== 'come' && Math.abs(d) <= me.genome.body.reach) return me.pet.x;
    const reachBy = me.genome.body.reach * (verb === 'come' ? me.genome.body.comeStandOff : me.genome.body.standOff);
    return onPlatformX(s, perch, obj.x - (d >= 0 ? 1 : -1) * reachBy);
  }
  // To climb up, it goes right underneath.
  if (verb === 'climb') return obj.x;
  // Lying or sleeping on the bed, or curled up with the doll: right where it is.
  if ((verb === 'rest' || verb === 'sleep') && (CLASSES[obj.cls] === 'bed' || CLASSES[obj.cls] === 'doll')) return obj.x;
  // Bouncing on the bed or the trampoline: on top of it.
  if (affordanceFor(s, me, verb, obj)?.onIt) return obj.x;
  const dx = obj.x - me.pet.x;
  const side = dx >= 0 ? 1 : -1;
  // The other critter: beside it, never on top of it (C1a), whatever it does to it.
  if (obj.kind === 'critter') return clampRoom(s, obj.x - side * me.genome.social.meetApart);
  // "Come" means right up close, even if it was already within reach.
  if (verb === 'come') return clampRoom(s, obj.x - side * me.genome.body.reach * me.genome.body.comeStandOff);
  if (Math.abs(dx) <= me.genome.body.reach) return me.pet.x;
  return clampRoom(s, obj.x - side * me.genome.body.reach * me.genome.body.standOff);
}

/** Take one step toward x. Returns true once there. Walking is tiring (slowly, and unpunished). */
function walkToward(s: SimState, me: Critter, x: number): boolean {
  const pet = me.pet;
  // Up on the platform it walks along the top, never off it.
  const perch = perchOf(s, me);
  if (perch) x = onPlatformX(s, perch, x);
  // (Slower in some low states: hungry, tired or sore.)
  const stepSize = (me.genome.body.walkSpeed * lowMods(me).walk * (pet.holding >= 0 ? me.genome.body.carrySpeed : 1)) / TICK_HZ;
  const dx = x - pet.x;
  if (Math.abs(dx) <= stepSize) {
    pet.x = x;
    return true;
  }
  pet.facing = dx > 0 ? 1 : -1;
  pet.x = clampRoom(s, pet.x + pet.facing * stepSize);
  // (Walking is effort a unit, and carrying something more on top: the body's rows, through its converter.)
  exert(me, stepSize * walkEffort(me.genome, pet.holding >= 0));
  return false;
}

/** Actions that need the thing it holds back on the floor first. */
const PUT_DOWN_FIRST: readonly VerbName[] = ['come', 'leave', 'push', 'hit', 'rest', 'sleep'];

/**
 * Put down whatever it is holding, where it is. A thing put down somewhere belongs there now (food keeps its plate).
 * Dropped, it catches the eye (twelfth pass), unless it is the player taking it.
 */
function letGo(s: SimState, me: Critter, ev: SimEvent[], byYou = false): void {
  const o = s.objects.find((x) => x.id === me.pet.holding);
  me.pet.holding = -1;
  if (!o) return;
  o.vx = 0;
  if (!byYou) catchEye(s, o, me.genome.world.dropCatch);
  // Up on the platform, it puts it down up there.
  const perch = perchOf(s, me);
  o.on = perch && canGoOnPlatform(o.kind) ? perch.id : -1;
  if (perch && o.on >= 0) o.x = onPlatformX(s, perch, o.x);
  if (o.kind !== 'food') o.homeX = o.x;
  ev.push({ type: 'holding', tick: s.tick, kind: o.kind, held: false });
  // Put down by a thing it goes with, it glimmers, and pays (thirteenth pass).
  if (!byYou) placed(s, me, o, ev);
}

/**
 * What it holds goes where it goes. Holding the doll is a comfort. Holding something that hurts (a candle that has
 * just been lit) hurts the way touching it does, and it lets go.
 */
function tickHolding(s: SimState, me: Critter, ev: SimEvent[]): void {
  const pet = me.pet;
  if (pet.holding < 0) return;
  const o = s.objects.find((x) => x.id === pet.holding);
  if (!o || !o.present) {
    pet.holding = -1;
    return;
  }
  o.x = clampRoom(s, pet.x + pet.facing * me.genome.body.holdAhead);
  o.vx = 0;
  // (Only a thing that can be held is ever held: lighting a held candle puts it down first. This is a safety net.)
  const grip = affordanceFor(s, me, 'grab', o);
  if (grip && grip.physical !== 'grab') {
    letGo(s, me, ev);
    return;
  }
  // Holding or carrying the doll passes the time, and tires it (twelfth pass: it no longer eases loneliness, Rob 11/20;
  // that comes from its squeak). Holding the ball passes the time too.
  const w = me.genome.world;
  if (o.kind === 'doll') {
    applyDriveChanges(s, me, { boredom: -w.dollHoldFunPerSec }, 1 / TICK_HZ, 'holding the doll', ev);
    driftDrive(me, TIREDNESS, w.dollHoldTirePerSec / TICK_HZ);
  } else if (o.kind === 'ball') applyDriveChanges(s, me, { boredom: -w.ballHoldFunPerSec }, 1 / TICK_HZ, 'holding the ball', ev);
}

/**
 * Can it do this right now? Drop needs something held; grab and carry need something it can pick up in front of it.
 * It never chooses what it can't do, so these actions don't add to what it has to guess from when it can't.
 */
export function canDo(s: SimState, me: Critter, v: number): boolean {
  const verb = VERBS[v] as VerbName;
  const pet = me.pet;
  const obj = objectOfClass(s, me, pet.attention);
  // (The other critter can't be picked up, carried or thrown: C1a.)
  if (obj?.kind === 'critter' && VERB_DEFS[verb].needsGrabbable) return false;
  // Asleep, all it can do is sleep on, or wake up. Awake, it can't wake up, and it only sleeps when tired enough.
  if (pet.asleep) return verb === 'sleep' || verb === 'wake up';
  if (verb === 'wake up') return false;
  // A thing in the player's hand can be looked at, not touched.
  if (obj && obj.id === s.youHold && (VERB_DEFS[verb].needsContact || affordanceFor(s, me, verb, obj)?.onIt)) return false;
  // Up onto the floating platform from the floor; down again from up there.
  if (verb === 'descend') return pet.perch >= 0;
  if (verb === 'climb') return pet.perch < 0 && !!obj && obj.kind === 'platform';
  if (pet.perch >= 0) {
    // Up there it can't walk anywhere, or go to sleep (it would fall): only what it can do where it is (to the
    // platform, or to what it holds), or with no thing at all (wait, jump, look, drop, lie down).
    // (Things put up there with it it can go to, pick up and carry about on top.)
    const upHere = !!obj && obj.on === pet.perch;
    if (verb === 'leave' || verb === 'sleep') return false;
    if ((verb === 'come' || verb === 'grab' || verb === 'carry') && !upHere) return false;
    // (It can throw what it holds, or a thing up there with it.)
    if (verb === 'throw' && !upHere && obj?.id !== pet.holding) return false;
    // (Nor bounce on the bed or the trampoline down below.)
    if (affordanceFor(s, me, verb, obj)?.onIt && !upHere) return false;
    if (VERB_DEFS[verb].needsContact) return !!obj && (obj.id === pet.perch || obj.id === pet.holding || upHere);
  } else if (obj && obj.on >= 0 && VERB_DEFS[verb].needsContact) {
    // A thing up on the platform is out of reach from the floor: it has to climb up first.
    return false;
  }
  // (By itself it only goes to sleep somewhere dark and quiet; told "sleep", anywhere. Rob, 11/20.)
  // (Nor that hungry, unless told: Rob, 11/21.)
  if (verb === 'sleep') return me.chem.drives[TIREDNESS] >= me.genome.body.sleepAbove && (me.brain.heardVerb[SLEEP] >= HEARD_QUIET || (quietForSleep(s, me, obj ? standSpot(s, me, obj, 'sleep') : pet.x) && !tooHungryToSleep(me)));
  if (verb === 'drop') return pet.holding >= 0;
  if (!VERB_DEFS[verb].needsGrabbable) return true;
  if (!obj || !GRABBABLE.includes(obj.kind)) return false;
  // Holding something else, it puts that down first (see beginAction). Grabbing what it already holds is nothing.
  return verb === 'grab' ? pet.holding !== obj.id : true;
}

/**
 * It wakes up: by itself, once it has slept enough, or because the player woke it (stirred it and it chose to get up,
 * or fed it, or pulled the bed from under it). Getting up is the "wake up" action, a stretch the player can name.
 */
function wakeUp(s: SimState, me: Critter, ev: SimEvent[], by: 'itself' | 'you' | 'other'): void {
  const pet = me.pet;
  if (!pet.asleep) return;
  pet.asleep = false;
  pet.wakeAt = -1;
  pet.patsAsleep = [];
  ev.push({ type: 'sleep', tick: s.tick, asleep: false, by });
  pet.previousAction = pet.action;
  pet.action = WAKE_UP;
  me.brain.redecideAt = -1;
  beginAction(s, me, ev);
}

// --- The other critter (C1a: MC2, MC3; affinity itself is in others.ts) ---------------------------------------------

/**
 * A second of company, by tenths: close to the other critter its affinity rises, apart it fades. Close to one it hardly
 * knows (affinity under `strangerBelow`) it gets a little scared, the less it knows it the more, up to `strangerFearMax`;
 * close to one it likes, its loneliness builds up slower (`closeEasesLoneliness` of the build-up, at full affinity).
 * Both quietly, the way a drift is: being near the other is not something it did. Alone in the room, nothing happens.
 */
export function tickSocial(s: SimState, me: Critter, _ev: SimEvent[]): void {
  const other = otherOf(s, me);
  if (!other) return;
  const g = me.genome.social;
  const close = closeTo(me, other);
  tickAffinity(me, close, fadePerTick(g.apartHalfLifeSec), TICK_HZ);
  if (!close) return;
  const a = me.social.affinity;
  if (a < g.strangerBelow && !me.pet.asleep && me.chem.drives[FEAR] < g.strangerFearMax) {
    const rise = (g.strangerFearPerSec * (1 - a / g.strangerBelow)) / TICK_HZ;
    driftDrive(me, FEAR, Math.min(rise, g.strangerFearMax - me.chem.drives[FEAR]));
  }
  const buildUp = me.genome.chem.drives.loneliness.driftPerSec / TICK_HZ;
  if (buildUp > 0 && a > 0) driftDrive(me, LONELINESS, -buildUp * g.closeEasesLoneliness * a);
}

/**
 * It came to the other critter, nuzzled it, or swatted or nipped it (the class's affordances, world.ts: what it feels
 * itself is applied there). A meeting or a nuzzle warms each to the other; a nuzzle is company for the other too. A swat
 * shoves the other away, hurts and frightens it, wakes it, and it likes the one that did it less.
 */
function touchOther(s: SimState, me: Critter, other: Critter, how: 'meet' | 'nuzzle' | 'swat', away: number, ev: SimEvent[]): void {
  const g = other.genome.social;
  if (how !== 'swat') {
    warmTo(me, me.genome.social.meetRise);
    warmTo(other, g.meetRise);
    if (how === 'nuzzle') {
      forCritter(other, ev, () => {
        applyDriveChanges(s, other, { loneliness: -g.nuzzleRelief }, 1, 'nuzzled by the other critter', ev, { loneliness: g.comfortAbove });
      });
    }
    return;
  }
  coolTo(other, g.hitDrop);
  forCritter(other, ev, () => {
    if (other.pet.perch < 0) other.pet.x = clampRoom(s, other.pet.x + away * me.genome.social.swatShove);
    applyDriveChanges(s, other, { pain: g.swatHurt, fear: g.swatScare }, 1, 'swatted by the other critter', ev);
    if (other.pet.asleep) wakeUp(s, other, ev, 'other');
  });
}

// --- Getting used to things (Rob, 11/21: the mind's one rule; see mind.ts) -----------------------------------------

/** How used it is to a source right now (0: fresh). */
function usedTo(me: Critter, source: string): number {
  return me.pet.used[source] ?? 0;
}

/** One more repeat of a source. (The most worn are forgotten first if it ever knows too many.) */
function getUsedTo(me: Critter, source: string): void {
  const used = me.pet.used;
  used[source] = (used[source] ?? 0) + 1;
  const keys = Object.keys(used);
  if (keys.length > USED_MAX) delete used[keys.reduce((a, b) => (used[a] <= used[b] ? a : b))];
}

/** It forgets by half every `mind.forgetHalfLifeSec`, whatever it does meanwhile. */
function forgetUsed(me: Critter): void {
  const f = fadePerTick(me.genome.mind.forgetHalfLifeSec);
  const used = me.pet.used;
  for (const k in used) {
    const v = used[k] * f;
    if (v < 1e-3) delete used[k];
    else used[k] = v;
  }
}

/** A glimmer's source, to get used to. */
function glimmerSource(pair: GlimmerPair): string {
  return `a glimmer: ${pair}`;
}

/** A save's counts: names to how used it is, finite and not negative, and not too many. */
function usedCounts(u: unknown): boolean {
  if (!u || typeof u !== 'object' || Array.isArray(u)) return false;
  const entries = Object.entries(u as Record<string, unknown>);
  return entries.length <= USED_MAX && entries.every(([k, v]) => k.length <= USED_NAME_MAX && typeof v === 'number' && Number.isFinite(v) && v >= 0);
}

/** Too hungry to sleep: asleep, it wakes; awake, it won't go to sleep by itself (Rob, 11/21). */
function tooHungryToSleep(me: Critter): boolean {
  const above = me.genome.body.hungerWakesAbove;
  return above > 0 && me.chem.drives[DRIVES.indexOf('hunger')] > above;
}

/** Effort turned into what it costs (body.ts, `exertion`), applied the way a drift is: unpunished. */
function exert(me: Critter, effort: number): void {
  const cost = exertion(me.genome, effort);
  for (let d = 0; d < DRIVES.length; d++) {
    const v = cost[DRIVES[d]];
    if (v) driftDrive(me, d, v);
  }
}

/** Drives that build up a second while an action lasts, unpunished (see `drifts` in world.ts). */
function applyDrifts(me: Critter, drifts: NonNullable<Affordance['drifts']>): void {
  for (let d = 0; d < DRIVES.length; d++) {
    const v = drifts[DRIVES[d]];
    if (v) driftDrive(me, d, v / TICK_HZ);
  }
}

function finishAction(s: SimState, me: Critter): void {
  me.brain.redecideAt = s.tick;
}

function applyEffect(s: SimState, me: Critter, verb: VerbName, obj: WorldObject | null, given: Affordance, ev: SimEvent[]): void {
  const aff = given.note.includes('{thing}') ? { ...given, note: given.note.replace('{thing}', obj ? CLASSES[obj.cls] : 'thing') } : given;
  // Your hand counts for less while it is angry, and for more while it is traumatised (twelfth pass).
  const scaleBy = obj?.kind === 'hand' ? lowMods(me).answers : 1;
  const fearBefore = me.chem.drives[FEAR];
  const painBefore = me.chem.drives[PAIN];
  const before = me.chem.drives.slice();
  // Fun and frights wear thin with repeats of the same thing done to the same thing (Rob, 11/21: mind.ts).
  const source = sourceOf(verb, obj ? CLASSES[obj.cls] : null, aff);
  const count = usedTo(me, source);
  const relief = applyDriveChanges(s, me, felt(me.genome, aff.drives, count), scaleBy, aff.note, ev, aff.floors);
  // (What each feeling eased by, and whether anything changed at all, for what it comes to expect: see expectAndJudge.)
  const got = DRIVES.map((_, d) => Math.max(0, before[d] - me.chem.drives[d]));
  const moved = DRIVES.some((_, d) => Math.abs(before[d] - me.chem.drives[d]) > 1e-9);
  getUsedTo(me, source);
  // A yuck teaches its own lesson too, only about the thing (thirteenth pass, section 7): "not that", not "don't eat".
  if (aff.yuck) me.chem.yuck = Math.min(1, me.chem.yuck + me.genome.world.yuckLesson * (aff.drives?.distress ?? 0) * me.genome.chem.punishmentPerDriveRise);
  // A touch that hurts teaches every way of touching the thing at once (thirteenth pass).
  if (obj && TOUCH_VERBS.includes(verb)) spreadPain(s, me, obj.cls, verb, me.chem.drives[PAIN] - painBefore);
  // The jack's pop is a fright: it wakes it up (thirteenth pass).
  if (aff.physical === 'pop') frightWakes(me, me.chem.drives[FEAR] - fearBefore);
  // What the action takes out of it: the body's effort row, times what the thing says about it, through the body's one
  // converter (Rob, 11/21). Unpunished, the way walking tires it.
  exert(me, effortOf(me.genome, verb, aff.effortTimes));
  // Sleepy-making (the soup, a cuddle with the doll): what the thing does, not a cost. Unpunished.
  if (aff.sleepy) driftDrive(me, TIREDNESS, aff.sleepy);
  // Medicine: nearer the end of each low state it is in.
  if (aff.mends) mend(s, me, aff.mends, ev);
  if (aff.catches && obj) catchEye(s, obj, aff.catches);
  if (aff.ifNoRelief && relief < (aff.worthwhileAbove ?? NO_RELIEF_BELOW)) applyDriveChanges(s, me, aff.ifNoRelief, 1, `${aff.note}, for nothing`, ev);
  // An action that paid before and pays nothing now is a disappointment (Rob, 11/21: the mind's).
  // ("Nothing at all": no feeling moved, nothing moved, and nothing to come while it lasts: watching the plant pays a second.)
  expectAndJudge(s, me, verb, obj, aff, count, before, got, relief, !moved && (!aff.physical || aff.physical === 'none') && !aff.drivesPerSec, ev);
  const target = CLASSES[me.pet.attention] as ClassName;
  ev.push({ type: 'effect', tick: s.tick, verb, target, note: aff.note });
  // It met a real need and nobody had just told it to: it is looking after itself.
  if (relief >= SELF_CARE_RELIEF && !me.pet.prompted) {
    ev.push({ type: 'selfcare', tick: s.tick, verb, target });
  }
  // Down from the platform needs no thing to do it to.
  if (aff.physical === 'descend') {
    me.pet.perch = -1;
    me.pet.x = clampRoom(s, me.pet.x + me.pet.facing * me.genome.body.reach * me.genome.body.standOff);
    return;
  }
  if (!obj || !aff.physical || aff.physical === 'none') return;
  const away = obj.x >= me.pet.x ? 1 : -1;
  switch (aff.physical) {
    case 'meet':
    case 'nuzzle':
    case 'swat': {
      const other = critterOfBody(s, obj);
      if (other && other !== me) touchOther(s, me, other, aff.physical, away, ev);
      break;
    }
    case 'climb':
      if (obj.kind === 'platform' && me.pet.perch < 0) {
        me.pet.perch = obj.id;
        me.pet.x = obj.x;
      }
      break;
    case 'squeak':
      squeak(s, me, ev, 'it');
      break;
    case 'empty':
      setState(obj, 'empty');
      break;
    case 'consume':
      if (me.pet.holding === obj.id) me.pet.holding = -1;
      obj.present = false;
      obj.vx = 0;
      obj.returnsAt = s.tick + secToTicks(CLASS_DEFS[CLASSES[obj.cls] as ClassName].returnsAfterSec);
      break;
    case 'roll':
      obj.vx = away * BALL_ROLL_SPEED;
      obj.movedBy = me.id;
      break;
    case 'kick':
      obj.vx = away * BALL_KICK_SPEED;
      obj.movedBy = me.id;
      break;
    case 'nudge': {
      // It shifts a little but never strays far from where it belongs. (Food that was carried off its plate just shifts.)
      const nudged = clampRoom(s, obj.x + away * NUDGE_STEP);
      obj.x = Math.abs(obj.x - obj.homeX) > NUDGE_LIMIT ? nudged : Math.min(obj.homeX + NUDGE_LIMIT, Math.max(obj.homeX - NUDGE_LIMIT, nudged));
      // (Up on the platform, a nudge never pushes it off.)
      const up = obj.on >= 0 ? s.objects.find((o) => o.id === obj.on) : undefined;
      if (up) obj.x = onPlatformX(s, up, obj.x);
      break;
    }
    case 'grab':
      if (me.pet.holding < 0) {
        caughtRolling(s, obj, ev);
        // (Picking it up is effort: the body's grab and carry rows, charged with the action above.)
        me.pet.holding = obj.id;
        obj.on = -1;
        obj.vx = 0;
        ev.push({ type: 'holding', tick: s.tick, kind: obj.kind, held: true });
      }
      break;
    case 'drop':
      letGo(s, me, ev);
      break;
    case 'pop':
      setState(obj, 'open');
      catchEye(s, obj, me.genome.world.popCatch);
      // (One more pop it is used to: counted with every action, in applyEffect, since 11/21.)
      break;
    case 'play':
      pressJambox(s, obj, 'it', ev);
      break;
    case 'switch':
      switchLamp(s, obj, 'it', ev);
      break;
    case 'drink':
      useWater(s, obj);
      break;
    case 'spill':
      // Knocked over: it all spills, with no upset (it's only water).
      if (obj.kind === 'urn') {
        s.urn.drinks = 0;
        setState(obj, 'empty');
      }
      break;
    case 'flower': {
      // The flower is eaten. Low, it is cured at a rate for a minute (the bite itself was the first part); either way
      // the plant is cut back to a sprout.
      const low = DRIVES.map((_, d) => (me.pet.low[d] > 0 ? 1 : 0));
      if (low.some((v) => v > 0)) {
        me.pet.cureUntil = s.tick + secToTicks(me.genome.world.flowerCureSec);
        me.pet.cureDrives = low;
      }
      if (obj.kind === 'plant') {
        setState(obj, PLANT_STAGES[0]);
        s.plant.grownSec = 0;
        ev.push({ type: 'grew', tick: s.tick, stage: obj.state });
      }
      break;
    }
    case 'throw': {
      // Picked up if it wasn't already, and thrown the way it is facing: it flies, lands on the floor, and rolls.
      const pet = me.pet;
      if (pet.holding >= 0 && pet.holding !== obj.id) letGo(s, me, ev);
      if (pet.holding === obj.id) {
        pet.holding = -1;
        ev.push({ type: 'holding', tick: s.tick, kind: obj.kind, held: false });
      }
      // Facing a wall it is right up against, it turns round first.
      if ((pet.facing > 0 && pet.x > roomWidth(s) - ROOM_MARGIN - 2) || (pet.facing < 0 && pet.x < ROOM_MARGIN + 2)) pet.facing = -pet.facing;
      obj.on = -1;
      obj.x = clampRoom(s, pet.x + pet.facing * me.genome.body.holdAhead);
      obj.vx = pet.facing * me.genome.body.throwSpeed;
      obj.movedBy = me.id;
      if (obj.kind !== 'food') obj.homeX = obj.x;
      catchEye(s, obj, me.genome.world.throwCatch);
      ev.push({ type: 'thrown', tick: s.tick, kind: obj.kind });
      break;
    }
  }
}

/**
 * It drops off. How long it sleeps depends on how tired it is: long enough to sleep its tiredness off, at the rate this
 * spot allows (the bed is best), but never shorter or longer than the genome's limits.
 */
function fallAsleep(s: SimState, me: Critter, obj: WorldObject | null, ev: SimEvent[]): void {
  const g = me.genome.body;
  const rate = -(affordanceFor(s, me, 'sleep', obj)?.drivesPerSec?.tiredness ?? 0);
  const toSleepOff = me.chem.drives[TIREDNESS] - g.sleepWakeBelow;
  // (Worn out and low, it sleeps longer.)
  const longer = lowMods(me).sleepLonger;
  const lo = Math.min(g.sleepMinSec, g.sleepMaxSec) * longer;
  const hi = Math.max(g.sleepMinSec, g.sleepMaxSec) * longer;
  const sec = rate > 0 ? Math.min(hi, Math.max(lo, toSleepOff / rate)) : hi;
  // Nothing in its mouth while it sleeps (the doll's comfort is for holding it awake).
  if (me.pet.holding >= 0) letGo(s, me, ev);
  me.pet.asleep = true;
  me.pet.wakeAt = s.tick + secToTicks(sec);
  ev.push({ type: 'sleep', tick: s.tick, asleep: true, by: 'itself' });
}

function tickAction(s: SimState, me: Critter, ev: SimEvent[]): void {
  const pet = me.pet;
  if (pet.attention < 0) return;
  const g = me.genome.body;
  const verb = VERBS[pet.action] as VerbName;
  const obj = objectOfClass(s, me, pet.attention);
  pet.phaseTicks++;

  if (pet.phase === 'approach') {
    if (!obj) return finishAction(s, me);
    if (walkToward(s, me, standSpot(s, me, obj, verb))) {
      pet.phase = 'act';
      pet.phaseTicks = 0;
      if (obj.x !== pet.x) pet.facing = obj.x > pet.x ? 1 : -1;
    } else if (pet.phaseTicks > secToTicks(g.approachTimeoutSec)) {
      finishAction(s, me);
    }
    return;
  }

  if (verb === 'sleep') {
    if (!pet.asleep) fallAsleep(s, me, obj, ev);
    const sleeping = affordanceFor(s, me, verb, obj);
    // (A light it lies in spoils the sleep: it eases tiredness more slowly, but the sleep lasts no longer for it.)
    if (sleeping?.drivesPerSec) applyDriveChanges(s, me, spoiled(s, me, sleeping.drivesPerSec), 1 / TICK_HZ, sleeping.note, ev);
    if (sleeping?.drifts) applyDrifts(me, sleeping.drifts);
    // (A hungry pet wakes up: Rob, 11/21.)
    if (s.tick >= pet.wakeAt || tooHungryToSleep(me)) wakeUp(s, me, ev, 'itself');
    return;
  }

  const actTicks = secToTicks(pet.handFed ? g.handFedSec : g.actSeconds[verb]);

  if (verb === 'come') {
    if (!obj) return finishAction(s, me);
    const arrived = walkToward(s, me, standSpot(s, me, obj, verb));
    if (arrived && obj.x !== pet.x) pet.facing = obj.x > pet.x ? 1 : -1;
    if (arrived && pet.phaseTicks >= secToTicks(g.comeMinSec)) {
      // Coming to a thing does something only for your hand, and it lands on arrival (from close by it used to be
      // lost: it got there before the halfway point where other effects land).
      const came = pet.effectDone ? null : affordanceFor(s, me, verb, obj);
      if (came) {
        pet.effectDone = true;
        applyEffect(s, me, verb, obj, came, ev);
      }
      return finishAction(s, me);
    }
  } else if (verb === 'leave' && obj) {
    const dir = pet.x >= obj.x ? 1 : -1;
    walkToward(s, me, clampRoom(s, pet.x + dir * 100));
  } else if (verb === 'carry') {
    // It picks the thing up straight away (or finds out it can't: a lit candle burns), then walks off with it.
    if (!pet.effectDone) {
      pet.effectDone = true;
      const aff = affordanceFor(s, me, verb, obj);
      if (aff) applyEffect(s, me, verb, obj, aff, ev);
      if (pet.holding < 0) return finishAction(s, me);
      // Away from the wall it is facing, if it is close to one.
      const turn = me.genome.body.carryTurnFromWall;
      if ((pet.facing > 0 && pet.x > roomWidth(s) - turn) || (pet.facing < 0 && pet.x < turn)) pet.facing = -pet.facing;
    }
    walkToward(s, me, clampRoom(s, pet.x + pet.facing * 100));
  }

  const aff = affordanceFor(s, me, verb, obj);
  if (aff) {
    // Slow, steady effects (resting) trickle in every tick for as long as the action lasts. (A rest in a light is spoiled.)
    // (They wear thin too, by how used it was to this when the go began: once its effect has landed, the count includes
    // this go, so one less. Rob, 11/21.)
    const perSec = felt(me.genome, aff.drivesPerSec, usedTo(me, sourceOf(verb, obj ? CLASSES[obj.cls] : null, aff)) - (pet.effectDone ? 1 : 0));
    if (perSec) applyDriveChanges(s, me, verb === 'rest' ? spoiled(s, me, perSec) : perSec, 1 / TICK_HZ, aff.note, ev, aff.floors);
    if (aff.drifts) applyDrifts(me, aff.drifts);
    // One-off effects land halfway through.
    // (Coming to a thing lands when it gets there, above, not halfway.)
    if (!pet.effectDone && verb !== 'come' && pet.phaseTicks >= Math.ceil(actTicks / 2)) {
      pet.effectDone = true;
      applyEffect(s, me, verb, obj, aff, ev);
    }
  }

  if (pet.phaseTicks >= actTicks) finishAction(s, me);
}

/**
 * The doll squeaks: the player squeezed it, or the pet pushed or hit it. The noise frightens it, less each time it
 * hears it (it gets used to it); it eases loneliness a little; it catches the eye for a few seconds; and from the
 * first squeak on, the doll is a comfort to cuddle and hold. Asleep, the noise wakes it.
 */
function squeak(s: SimState, me: Critter, ev: SimEvent[], by: 'you' | 'it'): void {
  const w = me.genome.world;
  const pet = me.pet;
  // (Each squeak frightens it less, but it forgets that in time: since 11/21 by the mind's one rule, mind.ts.)
  const heard = felt(me.genome, { fear: w.squeakFright, loneliness: -w.squeakComfort, tiredness: -w.squeakWakes, distress: -w.squeakCalm }, usedTo(me, DOLL_SQUEAK));
  const fright = heard?.fear ?? 0;
  pet.squeaksHeard++;
  getUsedTo(me, DOLL_SQUEAK);
  pet.squeakAt = s.tick;
  // Squeezed by the player, the noise is about the doll, not about whatever the pet was doing (Rob, 11/20): it startles
  // and turns to look at the doll, and what it was doing stops counting as the cause. So the fright (and the comfort)
  // land on looking at the doll. Its own push or hit is different: that fright follows what it did, like the jack's.
  const doll = by === 'you' ? s.objects.find((o) => o.kind === 'doll' && o.present) : undefined;
  if (doll) startle(s, me, ev, doll);
  else if (pet.asleep) wakeUp(s, me, ev, 'you');
  const fear = me.chem.drives[FEAR];
  applyDriveChanges(s, me, heard, 1, 'the doll squeaked', ev);
  frightWakes(me, me.chem.drives[FEAR] - fear);
  ev.push({ type: 'squeak', tick: s.tick, by, fright });
  if (!doll) scheduleRedecide(s, me, me.genome.brain.reactionSec);
}

/**
 * A sudden noise from a thing: the pet stops what it was doing and turns to look at it. The marks that say "this is
 * what I was doing" are wiped, so the next reward or punishment is about looking at that thing. (Waking it, too.)
 */
function startle(s: SimState, me: Critter, ev: SimEvent[], o: WorldObject): void {
  const pet = me.pet;
  fadeResponsible(me.brain.attention, 0);
  fadeResponsible(me.brain.decision, 0);
  pet.previousAction = pet.action;
  pet.attention = o.cls;
  pet.action = VERBS.indexOf('look');
  me.brain.redecideAt = -1;
  // If it was guessing what a word means, the guessing is set aside while it looks: the clock stops, and the look is
  // not one of its guesses (an unpatted one does not count as "not look", see decide()).
  if (pendingLive(s, me) && me.lang.pending.guessing) me.lang.pending.until += secToTicks(me.genome.body.actSeconds.look);
  // (beginAction wakes it if it was asleep, starts the look afresh and says what it decided.)
  beginAction(s, me, ev);
  pet.startled = true;
  if (o.x !== pet.x) pet.facing = o.x > pet.x ? 1 : -1;
}

/**
 * Up on the floating platform it may fall: a small chance each tick, more while it bounces about, pushes or hits.
 * A fall makes it sore, scared and upset, and those rises punish whatever it was doing up there.
 */
function tickPerch(s: SimState, me: Critter, ev: SimEvent[]): void {
  const pet = me.pet;
  if (pet.perch < 0) return;
  const w = me.genome.world;
  // Being up there is fun in itself, for as long as it stays: so it lingers (Rob, 11/20).
  applyDriveChanges(s, me, { boredom: -w.platformFunPerSec }, 1 / TICK_HZ, 'up on the platform', ev);
  const verb = VERBS[pet.action] as VerbName;
  const busy = pet.phase === 'act' && (verb === 'jump' || verb === 'push' || verb === 'hit');
  const chance = (w.fallChancePerSec * (busy ? w.fallBusyTimes : 1)) / TICK_HZ;
  if (nextRandom(s) >= chance) return;
  pet.perch = -1;
  pet.x = clampRoom(s, pet.x + pet.facing * me.genome.body.reach * me.genome.body.standOff);
  const fear = me.chem.drives[FEAR];
  applyDriveChanges(s, me, { pain: w.fallHurt, fear: w.fallScare, distress: w.fallUpset }, 1, 'fell off the platform (ow!)', ev);
  frightWakes(me, me.chem.drives[FEAR] - fear);
  ev.push({ type: 'fell', tick: s.tick });
  // Whatever it was doing up there is over.
  finishAction(s, me);
}

/**
 * How much a thing catches its eye right now, before anything it has learned: nearness (up on the platform it sees
 * the whole room); moving, whether it is being moved or moves by itself; what it gives off (its own light, sound, smell
 * and colour: its `senses`); the light of other things falling on it; and what just happened to it (a fresh squeak, a
 * drop, a pop), fading. The page shows it on the strip under the room.
 */
export function visibility(s: SimState, me: Critter, obj: WorldObject): number {
  const b = me.genome.brain;
  const w = me.genome.world;
  let near = Math.max(0, 1 - Math.abs(obj.x - me.pet.x) / b.proximityRange);
  if (me.pet.perch >= 0) near = Math.max(near, w.platformSight);
  const senses = sensesOf(obj.cls);
  let v = b.proximityPull * near + (obj.vx !== 0 || senses.moves ? b.movementPull : 0) + givesOffPull(me.genome, senses);
  v += lightPull(s, me, obj);
  if (obj.kind === 'doll' && me.pet.squeakAt >= 0) {
    v += w.squeakDrawsEye * Math.pow(0.5, (s.tick - me.pet.squeakAt) / TICK_HZ / Math.max(0.1, w.squeakHalfLifeSec));
  }
  // Something that just happened to it: dropped, thrown, popped, filled, bounced on, music started (twelfth pass).
  v += catchLeft(s, me.genome, obj);
  return v;
}

/**
 * Seeing the player's hand is a little company: while it looks at the hand (whatever it is doing), loneliness eases a
 * little, and only while it is lonely. The relief is a reward like any other, so a lonely pet learns to look for the
 * hand; one that isn't lonely gets nothing from it, and attention fatigue moves its eyes on, as with any thing.
 */
function tickHand(s: SimState, me: Critter, ev: SimEvent[]): void {
  const pet = me.pet;
  if (pet.attention < 0 || CLASSES[pet.attention] !== 'hand' || pet.asleep) return;
  if (!objectOfClass(s, me, pet.attention)) return;
  const w = me.genome.world;
  // (And its fears, at any level, since the twelfth pass. Less while it is angry, more while it is traumatised.)
  applyDriveChanges(s, me, { loneliness: -w.handSeePerSec, fear: -w.handSeePerSec }, lowMods(me).answers / TICK_HZ, 'seeing your hand', ev, { loneliness: w.handComfortAbove });
}

/**
 * Having in its eyes a thing whose comfort is in looking at it (the plant, the lava lamp: its look eases a feeling a
 * second) helps a little even when it isn't stopping to look (Rob, 11/21): while its eyes are on it, awake, doing
 * something else, it gets `brain.seenShare` of what a look gives a second, worn thin the same way. A proper look still
 * gives all of it. (The hand has its own rule, above.) Like any relief it is a reward, so it learns where to look.
 */
function tickSeen(s: SimState, me: Critter, ev: SimEvent[]): void {
  const pet = me.pet;
  const share = me.genome.brain.seenShare;
  if (!(share > 0) || pet.asleep || pet.attention < 0) return;
  if (VERBS[pet.action] === 'look' && pet.phase === 'act') return;
  const obj = objectOfClass(s, me, pet.attention);
  if (!obj) return;
  const aff = affordanceFor(s, me, 'look', obj);
  if (!aff?.drivesPerSec) return;
  const perSec = felt(me.genome, aff.drivesPerSec, usedTo(me, sourceOf('look', CLASSES[obj.cls], aff)));
  if (perSec) applyDriveChanges(s, me, perSec, share / TICK_HZ, `had the ${CLASSES[obj.cls]} in sight`, ev, aff.floors);
}

// --- Deciding -----------------------------------------------------------------------------

function maybeSpeak(s: SimState, me: Critter, ev: SimEvent[]): void {
  const g = me.genome.lang;
  const pet = me.pet;
  // (No talking in its sleep.)
  if (pet.asleep) return;
  if (pet.lastSpokeAt >= 0 && s.tick - pet.lastSpokeAt < g.speakCooldownSec * TICK_HZ) return;
  // Still working out a new word: it asks again as it tries something else.
  if (isGuessing(s, me)) {
    say(s, me, `${shownText(me, me.lang.pending.texts[0])}?`, ev);
    return;
  }
  const verbWord = wordFor(me, 'verb', pet.action);
  const nounWord = wordFor(me, 'noun', pet.attention);
  if (!verbWord && !nounWord) return;
  if (nextRandom(s) > g.talkativeness) return;
  // Once it has a name, it often talks about itself by name: "spot eat ball".
  const nameWord = wordFor(me, 'who', SELF);
  const parts: string[] = [];
  const byName = !!nameWord && nextRandom(s) < g.selfTalk;
  if (nameWord && byName) parts.push(shownOf(nameWord));
  if (verbWord) parts.push(shownOf(verbWord));
  if (nounWord && nounWord !== verbWord) parts.push(shownOf(nounWord));
  say(s, me, parts.join(' '), ev);
  // Practice: using a word for the thing in front of it makes the link a little firmer.
  if (verbWord) verbWord.verb[pet.action] += g.rehearsal * (1 - verbWord.verb[pet.action]);
  if (nounWord) nounWord.noun[pet.attention] += g.rehearsal * (1 - nounWord.noun[pet.attention]);
  if (nameWord && byName) nameWord.who[SELF] += g.rehearsal * (1 - nameWord.who[SELF]);
}

function beginAction(s: SimState, me: Critter, ev: SimEvent[]): void {
  const pet = me.pet;
  const verb = VERBS[pet.action] as VerbName;
  const obj = objectOfClass(s, me, pet.attention);
  pet.phaseTicks = 0;
  pet.effectDone = false;
  pet.actionStartedAt = s.tick;
  pet.handFed = false;
  pet.startled = false;
  // Anything but sleeping on wakes it: the player stirred it and it chose to get up, or fed it by hand.
  if (pet.asleep && verb !== 'sleep') {
    pet.asleep = false;
    pet.wakeAt = -1;
    pet.patsAsleep = [];
    ev.push({ type: 'sleep', tick: s.tick, asleep: false, by: 'you' });
  }
  // To push, hit, lie on, go to or walk away from the thing in its mouth, it puts it down first.
  if (obj && obj.id === pet.holding && PUT_DOWN_FIRST.includes(verb)) letGo(s, me, ev);
  // To pick up or carry something else, it puts down what it has. (Since the tenth pass: told "play doll" with the
  // apple in its mouth, it used to be unable to obey.)
  if (obj && pet.holding >= 0 && obj.id !== pet.holding && VERB_DEFS[verb].needsGrabbable) letGo(s, me, ev);
  // Did the player have a hand in this? A word for the action or the thing still ringing, or a click on the thing.
  pet.prompted =
    me.brain.heardVerb[pet.action] >= HEARD_QUIET ||
    (pet.attention >= 0 &&
      (me.brain.heardNoun[pet.attention] >= HEARD_QUIET || me.brain.pointed[pet.attention] >= HEARD_QUIET || me.brain.shown[pet.attention] >= HEARD_QUIET));
  pet.phase = 'act';
  // (Sleeping on after being stirred: it stays where it is, curled up.)
  if (obj && !pet.asleep) {
    const goesOnto = affordanceFor(s, me, verb, obj)?.onIt === true;
    if ((VERB_DEFS[verb].needsContact || goesOnto) && Math.abs(standSpot(s, me, obj, verb) - pet.x) > 0.5) pet.phase = 'approach';
    else if (verb !== 'leave' && obj.x !== pet.x) pet.facing = obj.x > pet.x ? 1 : -1;
  }
  ev.push({ type: 'decided', tick: s.tick, verb, target: CLASSES[pet.attention] as ClassName });
  noteActedOn(s, me);
  maybeSpeak(s, me, ev);
}

/** The two questions the brain answers: what am I attending to, and what do I do to it? */
function decide(s: SimState, me: Critter, ev: SimEvent[]): void {
  const g = me.genome.brain;
  const pet = me.pet;

  // Still working out a new word? Then keep its best guesses in mind, be more adventurous,
  // and don't just stand there.
  const guessing = isGuessing(s, me);
  if (guessing) {
    // The guess it just finished went unpatted: probably not that, then.
    // (A pat in its first moments was a late pat for the thing before, so it doesn't count.
    // A bite from the player's hand was the player's doing, not a guess.)
    const wasAGuess = pet.attention >= 0 && pet.actionStartedAt > me.lang.pending.since && !pet.handFed && !pet.startled;
    const patCountsFrom = pet.actionStartedAt + Math.round(me.genome.lang.patLagSec * TICK_HZ);
    if (wasAGuess && pet.lastPattedAt < patCountsFrom) missPending(me, pet.action);
    recallPending(s, me);
    const waitPenalty = me.genome.lang.guessWaitPenalty;
    if (me.brain.tried[WAIT] < waitPenalty) me.brain.tried[WAIT] = waitPenalty;
  }
  const noiseGain = guessing ? me.genome.lang.guessNoiseGain : 1;
  // Being low changes how it looks about and chooses (see low.ts).
  const mods = lowMods(me);

  // 1. Attention: one cell per class. Learned pulls plus what catches the eye. Strongest wins.
  //    (Asleep, its eyes are shut: stirred, it only decides whether to sleep on or get up.)
  const xa = attentionInputs(s, me);
  let seen = -1;
  let seenScore = -Infinity;
  for (let c = 0; c < CLASSES.length && !pet.asleep; c++) {
    const obj = objectOfClass(s, me, c);
    if (!obj) {
      me.brain.attentionScores[c] = HIDDEN_SCORE;
      continue;
    }
    const score =
      tractScore(me.brain.attention, xa, c) +
      visibility(s, me, obj) +
      (g.pointPull * me.brain.pointed[c] + g.showPull * me.brain.shown[c]) * mods.answers +
      (c === pet.attention ? g.attentionStickiness : 0) -
      me.brain.attentionFatigue[c] +
      g.attentionNoise * mods.attentionNoise * nextNoise(s);
    me.brain.attentionScores[c] = score;
    if (score > seenScore) {
      seenScore = score;
      seen = c;
    }
  }
  if (pet.asleep) seen = pet.attention;
  if (seen < 0) return; // nothing in the room to look at
  if (!pet.asleep) {
    pet.attention = seen;
    me.brain.attentionFatigue[seen] += g.attentionFatigueStep;
  }

  // 2. Decision: one cell per action. Experience for this situation, minus boredom with
  //    repeating itself, plus a little randomness. Strongest wins.
  const xd = decisionInputs(s, me);
  let chosen = 0;
  let chosenScore = -Infinity;
  for (let v = 0; v < VERBS.length; v++) {
    const score =
      tractScore(me.brain.decision, xd, v) -
      me.brain.actionFatigue[v] -
      (guessing ? me.brain.tried[v] : 0) +
      (v === WAIT ? mods.doesLess : v === LEAVE ? mods.avoids : 0) +
      g.decisionNoise * noiseGain * mods.decisionNoise * nextNoise(s);
    // (The noise is drawn either way, so what it can do doesn't change the random sequence.)
    if (!canDo(s, me, v)) {
      me.brain.actionScores[v] = HIDDEN_SCORE;
      continue;
    }
    me.brain.actionScores[v] = score;
    if (score > chosenScore) {
      chosenScore = score;
      chosen = v;
    }
  }
  pet.previousAction = pet.action;
  pet.action = chosen;
  me.brain.actionFatigue[chosen] += g.actionFatigueStep;
  if (guessing) me.brain.tried[chosen] += me.genome.lang.triedStep;

  beginAction(s, me, ev);
}

// --- Remembering and learning ---------------------------------------------------------------

/** Keep track of what is in the pet's mind right now, so a word heard a moment later can still be pinned on it. */
function tickTraces(s: SimState, me: Critter): void {
  const g = me.genome.lang;
  const fade = fadePerTick(g.traceHalfLifeSec);
  scale(me.lang.nounTrace, fade);
  scale(me.lang.verbTrace, fade);
  // A cry stays on its mind while a word said after it waits to be confirmed ("ouch", then a pat).
  const sinceCry = me.lang.pending.since - me.pet.lastYelp.tick;
  const holdingCry = pendingLive(s, me) && sinceCry >= 0 && sinceCry <= g.yelpWordWindowSec * TICK_HZ;
  if (!holdingCry) scale(me.lang.yelpTrace, fadePerTick(g.yelpTraceHalfLifeSec));
  const pet = me.pet;
  if (pet.attention < 0) return;

  const verb = VERBS[pet.action] as VerbName;
  // How much the action stands out depends on how busy it looks.
  let verbSalience: number;
  // Asleep, it isn't visibly doing anything: a word said over it barely sticks to "sleep". (Otherwise "wake up", said
  // to a sleeping pet, was learned as sleep.) Dropping off, before it is asleep, counts as doing it.
  if (verb === 'wait' || pet.asleep) verbSalience = g.verbSalienceWaiting;
  else if (pet.phase === 'approach') verbSalience = g.verbSalienceApproaching;
  else if (verb === 'come' || verb === 'leave') verbSalience = g.verbSalienceMoving;
  else verbSalience = g.verbSalienceActing;
  me.lang.nounTrace[pet.attention] = 1;
  if (verbSalience > me.lang.verbTrace[pet.action]) me.lang.verbTrace[pet.action] = verbSalience;
}

function tickLearning(s: SimState, me: Critter): void {
  const g = me.genome.brain;
  const { attention, decision } = me.brain;
  if (me.pet.attention >= 0) {
    markResponsible(attention, attentionInputs(s, me), me.pet.attention);
    markResponsible(decision, decisionInputs(s, me), me.pet.action);
  }
  reinforce(attention, me.chem.reward, me.chem.punishment, g.learnRate);
  reinforce(decision, me.chem.reward, me.chem.punishment, g.learnRate);
  // A yuck's lesson reaches only what is about the thing: looking at it, and seeing it (alone and with each feeling).
  // It wears off like punishment. (Faded here, after it teaches, rather than in tickChemistry: the same thing a tick.)
  if (me.chem.yuck > 0) {
    punishOnly(attention, me.chem.yuck, g.learnRate, () => true);
    punishOnly(decision, me.chem.yuck, g.learnRate, aboutTheThing);
    me.chem.yuck *= fadePerTick(me.genome.chem.punishmentHalfLifeSec);
    if (me.chem.yuck < 1e-6) me.chem.yuck = 0;
  }

  const fade = fadeFraction(g.fastWeightFadeHalfLifeSec);
  settle(attention, fade, g.slowWeightKeep);
  settle(decision, fade, g.slowWeightKeep);

  const markFade = fadePerTick(g.responsibleHalfLifeSec);
  fadeResponsible(attention, markFade);
  fadeResponsible(decision, markFade);
}

// --- One tick -----------------------------------------------------------------------------

/**
 * Advance the simulation by one tick. Returns what happened, for the view.
 *
 * Each part of the tick runs for every critter still alive, first to last, before the next part (C1a), so with one critter
 * the order is exactly what it was before there could be two: what the player did, then each body and its feelings, then
 * the room's things, then what each critter does and decides, then what it learns.
 */
export function step(s: SimState, commands: readonly Command[] = []): SimEvent[] {
  const ev: SimEvent[] = [];
  // Once every critter has died nothing more happens (the page offers a new pet). Only time goes on.
  if (living(s).length === 0) {
    for (const c of commands) if (c.type === 'seen') applyCommand(s, c, ev);
    tickObjects(s, ev);
    tickMusic(s, ev);
    s.tick++;
    return ev;
  }
  for (const c of commands) applyCommand(s, c, ev);
  eachLiving(s, ev, (me) => {
    // ("no candle", landing a moment after it was said; and cry words never backed wearing thin: pass 15.)
    tickAim(s, me, ev);
    tickCryWords(s, me);
    // (Before the body's own clockwork, so a reward or a punishment is seen at its full strength.)
    tickYelp(s, me, ev);
    tickChemistry(me);
    tickBareView(s, me);
    tickLow(s, me, ev);
  });
  // (A critter that died just now does nothing more. With none left, the tick ends here.)
  if (living(s).length === 0) {
    s.tick++;
    return ev;
  }
  // (One is always selected: if it was the one that died, the other is.)
  if (selectedCritter(s).pet.dead) s.selected = living(s)[0].id;
  eachLiving(s, ev, (me) => tickFading(s, me));
  tickObjects(s, ev);
  tickPlant(s, ev);
  eachLiving(s, ev, (me) => tickCure(s, me));
  tickGlimmer(s);
  // (Tilting its head over a word it is torn about, it holds still: pass 15.)
  const tilting = new Map<number, boolean>();
  eachLiving(s, ev, (me) => {
    const tilts = s.tick < me.pet.tiltUntil && !me.pet.asleep;
    tilting.set(me.id, tilts);
    if (!tilts) tickAction(s, me, ev);
    tickHolding(s, me, ev);
    tickPerch(s, me, ev);
    tickHand(s, me, ev);
    tickSeen(s, me, ev);
    tickCandle(s, me);
    tickSocial(s, me, ev);
  });
  tickMusic(s, ev);
  eachLiving(s, ev, (me) => {
    if (me.brain.redecideAt >= 0 && s.tick >= me.brain.redecideAt && !tilting.get(me.id)) {
      me.brain.redecideAt = -1;
      decide(s, me, ev);
    }
    maybeSayFeeling(s, me, ev);
    tickTraces(s, me);
    tickLearning(s, me);
  });
  s.tick++;
  return ev;
}

/** Run several ticks with no player input. Handy for tests and for fast-forwarding. */
export function run(s: SimState, ticks: number): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    const ev = step(s);
    for (const e of ev) all.push(e);
  }
  return all;
}
