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
  settle,
  tractScore,
} from './brain.ts';
import {
  applyDriveChanges,
  fadePerTick,
  injectPunishment,
  injectReward,
  raiseDrive,
  reduceDrive,
  tickChemistry,
} from './chemistry.ts';
import type { Genome } from './genome.ts';
import { completeGenome, defaultGenome } from './genome.ts';
import {
  actionInFocus,
  confirmPending,
  denyPending,
  echoFor,
  feelStrength,
  forgetWord,
  hear,
  isGuessing,
  missPending,
  pendingLive,
  recallPending,
  shownOf,
  shownText,
  startListening,
  wordFor,
} from './language.ts';
import { nextNoise, nextRandom, seedRng } from './rng.ts';
import type { ClassName, Command, KindName, Layout, RoomName, SimEvent, SimState, Tract, VerbName, WorldObject } from './types.ts';
import { CLASSES, DRIVES, KINDS, ROOM_WIDTH, TICK_HZ, VERBS, WHO, YELPS, currentLayout } from './types.ts';
import type { Affordance } from './world.ts';
import {
  GRABBABLE,
  KIND_DEFS,
  ROOMS,
  affordanceFor as affordanceFrom,
  classIndexFor,
  BALL_FRICTION_PER_SEC,
  BALL_KICK_SPEED,
  BALL_ROLL_SPEED,
  BOUNCE_KEEP,
  CLASS_DEFS,
  HEARD_QUIET,
  MAT_LEFT,
  MAT_RIGHT,
  NO_RELIEF_BELOW,
  NUDGE_LIMIT,
  NUDGE_STEP,
  ROOM_MARGIN,
  SELF_CARE_RELIEF,
  STOP_SPEED,
  VERB_DEFS,
  YELP_SOUNDS,
} from './world.ts';

/** Score shown for a class the pet can't see right now. */
export const HIDDEN_SCORE = -99;

const LONELINESS = DRIVES.indexOf('loneliness');
const DISTRESS = DRIVES.indexOf('distress');
const TIREDNESS = DRIVES.indexOf('tiredness');
const WAIT = VERBS.indexOf('wait');
const EAT = VERBS.indexOf('eat');
const FOOD = CLASSES.indexOf('food');
const SELF = WHO.indexOf('self');
const HURT = YELPS.indexOf('hurt');
const DELIGHTED = YELPS.indexOf('delighted');

function zeros(n: number): number[] {
  return new Array<number>(n).fill(0);
}

function clampRoom(x: number): number {
  return Math.min(ROOM_WIDTH - ROOM_MARGIN, Math.max(ROOM_MARGIN, x));
}

function secToTicks(sec: number): number {
  return Math.max(1, Math.round(sec * TICK_HZ));
}

/** A thing in the room as it is when the room is new. */
function newObject(id: number, kind: KindName, x: number): WorldObject {
  const state = KIND_DEFS[kind].states[0] ?? '';
  return { id, kind, state, cls: classIndexFor(kind, state), x, vx: 0, homeX: x, present: true, returnsAt: -1 };
}

/**
 * A newborn pet. `room` is what is around it: the classic room is the first three things (the tests and the older
 * measurements use it, so their numbers stay comparable); the page uses the full room.
 */
export function createSim(seed: number, genome: Genome = defaultGenome(), room: RoomName = 'classic'): SimState {
  // Copy the genome so the pet owns its own, and so it is plain data like everything else.
  const g = JSON.parse(JSON.stringify(genome)) as Genome;
  const attention = newTract(ATT.size, CLASSES.length);
  const decision = newTract(DEC.size, VERBS.length);
  applyInstincts(g, attention, decision);

  const objects: WorldObject[] = ROOMS[room].map((r, i) => newObject(i, r.kind, r.x));

  return {
    version: 7,
    layout: currentLayout(),
    room,
    tick: 0,
    rng: seedRng(seed),
    genome: g,
    chem: {
      drives: DRIVES.map((d) => g.chem.drives[d].start),
      reward: 0,
      punishment: 0,
      health: g.chem.health.start,
    },
    brain: {
      attention,
      decision,
      attentionFatigue: zeros(CLASSES.length),
      actionFatigue: zeros(VERBS.length),
      heardNoun: zeros(CLASSES.length),
      heardVerb: zeros(VERBS.length),
      pointed: zeros(CLASSES.length),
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
    },
    pet: {
      x: 36,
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
      lastYelp: { kind: -1, tick: -1 },
      yelpReadyAt: 0,
      lastFeltAt: -1,
      handFed: false,
      holding: -1,
      perch: -1,
    },
    objects,
  };
}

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
}

/** How the arrays of a save from before the ninth pass (version 6 and earlier) were laid out. */
export const LAYOUT_V6: Layout = {
  classes: ['food', 'ball', 'bed'],
  verbs: ['wait', 'come', 'leave', 'push', 'hit', 'eat', 'rest', 'jump', 'look'],
  drives: ['hunger', 'tiredness', 'boredom', 'loneliness', 'distress'],
  states: [],
};

function sameLayout(a: Layout, b: Layout): boolean {
  const same = (x: string[], y: string[]): boolean => x.length === y.length && x.every((n, i) => n === y[i]);
  return same(a.classes, b.classes) && same(a.verbs, b.verbs) && same(a.drives, b.drives) && same(a.states, b.states);
}

function isLayout(l: unknown): l is Layout {
  const names = (a: unknown): boolean => Array.isArray(a) && a.every((n) => typeof n === 'string');
  const o = l as Layout;
  return !!o && typeof o === 'object' && names(o.classes) && names(o.verbs) && names(o.drives) && names(o.states);
}

/**
 * Lay a save's arrays out again for this build's classes, actions, drives and states, matching by name.
 * Everything it had keeps its value; anything new starts as it would at birth. An array that is not the shape its
 * own layout says is left alone, so the checks that follow refuse the save instead of this quietly repairing it.
 */
export function upgradeLayout(s: SimState, from: Layout, to: Layout = currentLayout()): void {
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

  s.chem.drives = remap(s.chem.drives, from.drives, to.drives, (n) => s.genome.chem.drives[n as keyof Genome['chem']['drives']]?.start ?? 0);
  const b = s.brain;
  b.attentionFatigue = byClass(b.attentionFatigue);
  b.heardNoun = byClass(b.heardNoun);
  b.pointed = byClass(b.pointed);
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
  const l = s.lang;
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
  const p = s.pet;
  p.attention = index(p.attention, from.classes, to.classes, -2);
  p.action = index(p.action, from.verbs, to.verbs, -2);
  p.previousAction = index(p.previousAction, from.verbs, to.verbs, -2);
  // Each thing keeps its place and what it looks like. (Kinds are only ever added, so every old one is still here.)
  if (Array.isArray(s.objects)) {
    for (const o of s.objects) {
      if (!o || typeof o !== 'object') continue;
      o.cls = index(o.cls, from.classes, to.classes, -2);
    }
  }
  s.layout = to;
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

export function deserializeWithNotes(json: string): { state: SimState; notes: LoadNotes } {
  const bad = (): never => {
    throw new Error('Not a Critters save this version can read');
  };
  const s = JSON.parse(json) as SimState;
  if (!s || typeof s !== 'object' || !s.genome || !s.brain || !s.pet || !s.chem || !s.lang) bad();
  /** The version it was saved as, before the upgrades below. */
  const savedVersion = s.version as number;
  s.genome = completeGenome(s.genome);
  // A pet saved before health existed: it starts out well. (Its instincts stay as they were.)
  if (s.pet.prompted === undefined) s.pet.prompted = false;
  if ((s.version as number) === 2) {
    (s as { version: number }).version = 3;
    if (s.chem.health === undefined) s.chem.health = s.genome.chem.health.start;
    if (s.pet.ill === undefined) s.pet.ill = false;
  }
  // Version 3 had no feeling words or cries: every word gets empty links for them, and the pet has never cried out.
  if ((s.version as number) === 3) {
    (s as { version: number }).version = 4;
    const words = (s.lang as { words?: unknown }).words;
    if (Array.isArray(words)) {
      for (const w of words as Partial<SimState['lang']['words'][number]>[]) {
        if (!w || typeof w !== 'object') continue;
        if (w.feel === undefined) w.feel = zeros(DRIVES.length);
        if (w.yelp === undefined) w.yelp = zeros(YELPS.length);
      }
    }
    if (s.lang.yelpTrace === undefined) s.lang.yelpTrace = zeros(YELPS.length);
    if (s.lang.listening && s.lang.listening.feel === undefined) s.lang.listening.feel = zeros(DRIVES.length);
    if (s.lang.listening && s.lang.listening.yelp === undefined) s.lang.listening.yelp = zeros(YELPS.length);
    if (s.pet.lastYelp === undefined) s.pet.lastYelp = { kind: -1, tick: -1 };
    if (s.pet.yelpReadyAt === undefined) s.pet.yelpReadyAt = 0;
    if (s.pet.lastFeltAt === undefined) s.pet.lastFeltAt = -1;
    if (s.lang.pending && s.lang.pending.holdUntil === undefined) s.lang.pending.holdUntil = -1;
  }
  // Version 4 had no tapping the pet.
  if ((s.version as number) === 4) {
    (s as { version: number }).version = 5;
    if (s.brain.selected === undefined) s.brain.selected = 0;
  }
  // Version 5 had no hand-feeding.
  if ((s.version as number) === 5) {
    (s as { version: number }).version = 6;
    if (s.pet.handFed === undefined) s.pet.handFed = false;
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
  if (s.version !== 7) bad();
  // Saves from before grab and carry (earlier version 7 builds included) were holding nothing.
  if (s.pet.holding === undefined) s.pet.holding = -1;
  // ...and from before the platform, on the floor.
  if (s.pet.perch === undefined) s.pet.perch = -1;
  if (!isLayout(s.layout) || (s.room !== 'classic' && s.room !== 'full')) bad();
  /** The layout it was saved with, before it is brought up to date. */
  const savedLayout = s.layout;
  // Only ever upgraded, never cut down: a save naming anything this build doesn't have (made by a newer build, or
  // broken) is refused, rather than loaded with what it learned about that thing thrown away. Names must be unique.
  {
    const now = currentLayout();
    const fits = (from: string[], to: string[]): boolean => new Set(from).size === from.length && from.every((n) => to.includes(n));
    if (!fits(savedLayout.classes, now.classes) || !fits(savedLayout.verbs, now.verbs) || !fits(savedLayout.drives, now.drives) || !fits(savedLayout.states, now.states)) bad();
  }
  if (!sameLayout(s.layout, currentLayout())) upgradeLayout(s, s.layout);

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
  const unitNumbers = (a: unknown, length: number): boolean => numbers(a, length) && (a as number[]).every((n) => n >= 0 && n <= 1);
  const int = (n: unknown): boolean => Number.isInteger(n);

  const ok =
    whole(s.tick) &&
    whole(s.rng) &&
    numbers(s.chem.drives, DRIVES.length) &&
    whole(s.chem.reward) &&
    whole(s.chem.punishment) &&
    whole(s.chem.health) &&
    s.chem.health >= 0 &&
    s.chem.health <= 1 &&
    typeof s.pet.prompted === 'boolean' &&
    typeof s.pet.ill === 'boolean' &&
    tract(s.brain.attention, ATT.size, C) &&
    tract(s.brain.decision, DEC.size, V) &&
    numbers(s.brain.attentionFatigue, C) &&
    numbers(s.brain.actionFatigue, V) &&
    numbers(s.brain.heardNoun, C) &&
    numbers(s.brain.heardVerb, V) &&
    numbers(s.brain.pointed, C) &&
    whole(s.brain.called) &&
    whole(s.brain.selected) &&
    numbers(s.brain.tried, V) &&
    numbers(s.brain.attentionScores, C) &&
    numbers(s.brain.actionScores, V) &&
    whole(s.brain.redecideAt) &&
    numbers(s.lang.nounTrace, C) &&
    numbers(s.lang.verbTrace, V) &&
    unitNumbers(s.lang.yelpTrace, Y) &&
    !!s.lang.listening &&
    whole(s.lang.listening.tick) &&
    numbers(s.lang.listening.noun, C) &&
    numbers(s.lang.listening.verb, V) &&
    numbers(s.lang.listening.who, W) &&
    unitNumbers(s.lang.listening.feel, D) &&
    unitNumbers(s.lang.listening.yelp, Y) &&
    !!s.lang.pending &&
    Array.isArray(s.lang.pending.texts) &&
    s.lang.pending.texts.every((t) => typeof t === 'string') &&
    whole(s.lang.pending.since) &&
    whole(s.lang.pending.until) &&
    whole(s.lang.pending.holdUntil) &&
    typeof s.lang.pending.guessing === 'boolean' &&
    Array.isArray(s.lang.words) &&
    s.lang.words.every(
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
        (w.spelling === undefined || (typeof w.spelling === 'string' && w.spelling.length <= 80)),
    ) &&
    whole(s.pet.x) &&
    whole(s.pet.facing) &&
    int(s.pet.attention) &&
    s.pet.attention >= -1 &&
    s.pet.attention < C &&
    int(s.pet.action) &&
    s.pet.action >= 0 &&
    s.pet.action < V &&
    (s.pet.phase === 'approach' || s.pet.phase === 'act') &&
    int(s.pet.phaseTicks) &&
    typeof s.pet.effectDone === 'boolean' &&
    int(s.pet.actionStartedAt) &&
    whole(s.pet.said.tick) &&
    int(s.pet.lastSpokeAt) &&
    int(s.pet.lastPattedAt) &&
    int(s.pet.lastScoldedAt) &&
    int(s.pet.previousAction) &&
    s.pet.previousAction >= 0 &&
    s.pet.previousAction < V &&
    !!s.pet.said &&
    typeof s.pet.said.text === 'string' &&
    whole(s.pet.calledAt) &&
    !!s.pet.lastYelp &&
    int(s.pet.lastYelp.kind) &&
    s.pet.lastYelp.kind >= -1 &&
    s.pet.lastYelp.kind < Y &&
    whole(s.pet.lastYelp.tick) &&
    int(s.pet.yelpReadyAt) &&
    int(s.pet.lastFeltAt) &&
    typeof s.pet.handFed === 'boolean' &&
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
        o.cls === classIndexFor(o.kind, o.state),
    ) &&
    new Set(s.objects.map((o) => o.id)).size === s.objects.length &&
    int(s.pet.holding) &&
    (s.pet.holding === -1 ||
      (s.pet.holding !== s.pet.perch && s.objects.some((o) => o.id === s.pet.holding && o.present && GRABBABLE.includes(o.kind)))) &&
    int(s.pet.perch) &&
    (s.pet.perch === -1 || s.objects.some((o) => o.id === s.pet.perch && o.kind === 'platform')) &&
    sameLayout(s.layout, currentLayout());
  if (!ok) bad();

  // Anything its room has that it was saved without (a pet from before the candle) is put in the room, where a
  // newborn would find it.
  const addedThings: KindName[] = [];
  let nextId = s.objects.reduce((m, o) => Math.max(m, o.id), -1) + 1;
  for (const r of ROOMS[s.room]) {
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
  const added = savedVersion < 6 ? addMissingInstincts(s.genome, s.brain.attention, s.brain.decision, eatingUrge) : [];
  // Listening for words about anything new since it was saved: a newborn is born with these, and without them a word
  // for the candle could never turn its head. Only for what is new, so nothing it already had is touched.
  if (!sameLayout(savedLayout, currentLayout())) {
    for (const g of addMissingInstincts(s.genome, s.brain.attention, s.brain.decision, instinctsNewSince(savedLayout), true)) added.push(g);
  }
  const notes: LoadNotes = {
    gaveEatingUrge: added.some((g) => g.tract === 'decision' && g.input === 'feel:hunger' && g.output === 'eat' && g.weight > 0),
    addedInstincts: added.map((g) => `${g.input} -> ${g.output}`),
    addedThings,
  };
  return { state: s, notes };
}

/** The object of a class that the pet can currently perceive, if any. */
export function objectOfClass(s: SimState, cls: number): WorldObject | null {
  for (const o of s.objects) if (o.cls === cls && o.present) return o;
  return null;
}

function affordanceFor(s: SimState, verb: VerbName, obj: WorldObject | null): Affordance | null {
  return affordanceFrom(s.genome, verb, obj);
}

/** Put a thing in a new state (light the candle, pop the jack-in-the-box). What it looks like to the pet follows. */
function setState(o: WorldObject, state: string): void {
  o.state = state;
  o.cls = classIndexFor(o.kind, state);
}

function say(s: SimState, text: string, ev: SimEvent[]): void {
  if (!text) return;
  s.pet.said = { text, tick: s.tick };
  s.pet.lastSpokeAt = s.tick;
  ev.push({ type: 'said', tick: s.tick, text });
}

function scheduleRedecide(s: SimState, delaySec: number): void {
  const at = s.tick + Math.round(delaySec * TICK_HZ);
  if (s.brain.redecideAt < 0 || at < s.brain.redecideAt) s.brain.redecideAt = at;
}

// --- The player -------------------------------------------------------------------------

function applyCommand(s: SimState, c: Command, ev: SimEvent[]): void {
  const g = s.genome;
  switch (c.type) {
    case 'listen':
      startListening(s);
      break;
    case 'say': {
      if (typeof c.text !== 'string') break;
      const before = ev.length;
      // It hears the words first, then enjoys the company (so "lonely" is heard while it is still lonely).
      const loudest = hear(s, c.text, ev);
      reduceDrive(s, LONELINESS, g.chem.voiceLonelinessRelief, 'your voice');
      const heardEvent = ev.slice(before).find((e) => e.type === 'heard');
      if (heardEvent && heardEvent.type === 'heard') say(s, echoFor(heardEvent.words), ev);
      // If any of it meant something, stop and think again.
      if (loudest >= g.lang.reactAbove) scheduleRedecide(s, g.brain.reactionSec);
      break;
    }
    case 'pat': {
      // A pat that answers a word ("yes, that") is not a surprise: it won't make the pet cry out.
      // The answer is worked out before the pat eases its loneliness, so "lonely" can still be confirmed.
      const answering = pendingLive(s);
      const confirmed = answering ? confirmPending(s, ev) : [];
      if (answering) quietYelps(s);
      // Mostly a drive reducer (company eases loneliness), plus a small reward that is always there
      // so teaching feels fair even when the pet isn't lonely.
      const fromDrive = reduceDrive(s, LONELINESS, g.chem.patLonelinessRelief, 'a pat');
      injectReward(s, g.chem.patRewardFloor);
      s.pet.lastPattedAt = s.tick;
      ev.push({ type: 'reward', tick: s.tick, amount: fromDrive + g.chem.patRewardFloor, source: 'a pat' });
      if (answering) say(s, echoFor(confirmed), ev);
      break;
    }
    case 'scold': {
      if (pendingLive(s)) quietYelps(s);
      const fromDrive = raiseDrive(s, DISTRESS, g.chem.scoldDistress, 'a scolding');
      injectPunishment(s, g.chem.scoldPunishmentFloor);
      s.pet.lastScoldedAt = s.tick;
      ev.push({ type: 'punishment', tick: s.tick, amount: fromDrive + g.chem.scoldPunishmentFloor, source: 'a scolding' });
      // If a word is still on its mind, the scolding also means "no, that's not what it means",
      // and it won't try the same thing again for a while.
      if (pendingLive(s)) {
        denyPending(s);
        s.brain.tried[actionInFocus(s)] += g.lang.triedStep;
      }
      // A scolding stops it in its tracks.
      scheduleRedecide(s, g.brain.reactionSec);
      break;
    }
    case 'point': {
      // You can only point at something that is there.
      if (Number.isInteger(c.cls) && c.cls >= 0 && c.cls < CLASSES.length && objectOfClass(s, c.cls)) {
        // A click means this thing and nothing else. If a word was waiting for a "yes" about
        // something else, the player has moved on.
        if (pendingLive(s) && !s.lang.pending.guessing) s.lang.pending.until = -1;
        s.brain.pointed.fill(0);
        s.brain.pointed[c.cls] = 1;
        s.brain.called = 0;
        s.brain.selected = 0;
        // If the player had already started typing, the point changes what the word is about:
        // take the note again so it includes the pointing.
        const note = s.lang.listening;
        if (note.tick >= 0 && s.tick - note.tick <= g.lang.listenWindowSec * TICK_HZ) startListening(s);
        scheduleRedecide(s, g.brain.reactionSec);
      }
      break;
    }
    case 'select': {
      // Tapping the pet: "this is about you". It stops and looks at the player; the next word is about its inside.
      if (pendingLive(s) && !s.lang.pending.guessing) s.lang.pending.until = -1;
      s.brain.selected = 1;
      s.brain.called = 0;
      s.brain.pointed.fill(0);
      s.pet.calledAt = s.tick;
      if (s.brain.heardVerb[WAIT] < 1) s.brain.heardVerb[WAIT] = 1;
      const note = s.lang.listening;
      if (note.tick >= 0 && s.tick - note.tick <= g.lang.listenWindowSec * TICK_HZ) startListening(s);
      scheduleRedecide(s, g.brain.reactionSec);
      break;
    }
    case 'call': {
      // "Hey, you." It stops and looks at the player, and the next word is about the pet itself.
      if (pendingLive(s) && !s.lang.pending.guessing) s.lang.pending.until = -1;
      s.brain.called = 1;
      s.brain.selected = 0;
      s.brain.pointed.fill(0);
      s.pet.calledAt = s.tick;
      if (s.brain.heardVerb[WAIT] < 1) s.brain.heardVerb[WAIT] = 1;
      const note = s.lang.listening;
      if (note.tick >= 0 && s.tick - note.tick <= g.lang.listenWindowSec * TICK_HZ) startListening(s);
      scheduleRedecide(s, g.brain.reactionSec);
      break;
    }
    case 'feed':
      handFeed(s, ev);
      break;
    case 'move': {
      // The player picks a thing up and puts it down elsewhere. It belongs there now.
      const o = s.objects.find((x) => x.id === c.id);
      if (!o || !o.present || typeof c.x !== 'number' || !Number.isFinite(c.x)) break;
      if (s.pet.holding === o.id) letGo(s, ev);
      // Whatever it was doing to the thing is cut short: it is no longer where the pet reached for it.
      if (s.pet.attention === o.cls && !s.pet.effectDone && s.pet.perch !== o.id) {
        s.pet.effectDone = true;
        s.pet.handFed = false;
        scheduleRedecide(s, s.genome.brain.reactionSec);
      }
      o.x = clampRoom(c.x);
      o.homeX = o.x;
      o.vx = 0;
      // A pet up on the platform goes with it.
      if (s.pet.perch === o.id) s.pet.x = o.x;
      ev.push({ type: 'moved', tick: s.tick, kind: o.kind, x: o.x });
      break;
    }
    case 'toggle': {
      // The player lights the candle or blows it out, or shuts the jack-in-the-box once it has popped.
      // (Opening the jack is the pet's doing, never the player's: the fright has to follow something the pet did.)
      const o = s.objects.find((x) => x.id === c.id);
      if (!o) break;
      // Lighting a candle the pet holds: the player takes it and puts it down first. A burn the pet didn't cause would
      // punish whatever it happened to be doing.
      if (o.kind === 'candle' && s.pet.holding === o.id) letGo(s, ev);
      if (o.kind === 'candle') setState(o, o.state === 'lit' ? 'out' : 'lit');
      else if (o.kind === 'jack' && o.state === 'open') setState(o, 'shut');
      else break;
      ev.push({ type: 'toggled', tick: s.tick, kind: o.kind, state: o.state });
      break;
    }
    case 'forget':
      if (typeof c.word === 'string') forgetWord(s, c.word);
      break;
  }
}

/**
 * The player holds the food up to its mouth, and it takes it: luring, as you would with a puppy. It needs no words,
 * so it is the way to get a bite out of a pet that doesn't know "eat" yet, and the bite is an "eat" the player can
 * say the word over and pat. It is a real meal: a hungry pet feels the relief, and that teaches it food is good.
 * The pet chews from the hand for longer than a meal it takes itself, so there is time to say the word.
 */
function handFeed(s: SimState, ev: SimEvent[]): void {
  const food = objectOfClass(s, FOOD);
  if (!food) return;
  // Picking the food up was about getting it, not naming it: nothing is singled out any more.
  if (pendingLive(s) && !s.lang.pending.guessing) s.lang.pending.until = -1;
  // If it was guessing what a word means, the guessing is set aside while it eats from your hand: the clock stops for
  // the bite, and the bite is not one of its guesses (an unpatted one does not count as "not eat", see decide()).
  if (pendingLive(s) && s.lang.pending.guessing) s.lang.pending.until += secToTicks(s.genome.body.handFedSec);
  // A word said just before is about this bite, not about how it was feeling: stop waiting for a pat about that.
  s.lang.pending.holdUntil = -1;
  s.brain.pointed.fill(0);
  s.brain.called = 0;
  s.brain.selected = 0;
  // The food ends up right in front of it. If it is not finished, it stays there on the floor.
  const pet = s.pet;
  food.vx = 0;
  food.x = clampRoom(pet.x + pet.facing * s.genome.body.reach * 0.5);
  if (Math.abs(food.x - pet.x) < 1) food.x = clampRoom(pet.x - pet.facing * s.genome.body.reach * 0.5);
  pet.previousAction = pet.action;
  pet.attention = FOOD;
  pet.action = EAT;
  s.brain.redecideAt = -1;
  beginAction(s, ev);
  pet.handFed = true;
  pet.prompted = true;
  // It is on its mind at once, so a word said in the same moment is pinned on the bite.
  s.lang.nounTrace[FOOD] = 1;
  s.lang.verbTrace[EAT] = s.genome.lang.verbSalienceActing;
  ev.push({ type: 'handfed', tick: s.tick });
}

// --- Crying out, and saying how it feels ---------------------------------------------------

/** A pat or a scolding that answers a word is an answer, not a reaction: no cry for a moment. */
function quietYelps(s: SimState): void {
  const until = s.tick + secToTicks(s.genome.lang.yelpAnswerQuietSec);
  if (until > s.pet.yelpReadyAt) s.pet.yelpReadyAt = until;
}

/**
 * Hurt (a strong punishment) or delighted (a strong reward): it cries out. The cry is innate and not a word.
 * If the player has taught it a word for that cry, it says the word instead.
 * Either way the cry stays on its mind for a few seconds, so a word said straight after is about the cry.
 */
function tickYelp(s: SimState, ev: SimEvent[]): void {
  const g = s.genome.lang;
  if (s.tick < s.pet.yelpReadyAt) return;
  let kind = -1;
  // (A level of 0 or less switches that cry off, rather than making it cry forever.)
  if (g.yelpHurtAbove > 0 && s.chem.punishment >= g.yelpHurtAbove) kind = HURT;
  else if (g.yelpDelightAbove > 0 && s.chem.reward >= g.yelpDelightAbove) kind = DELIGHTED;
  if (kind < 0) return;

  s.pet.yelpReadyAt = s.tick + secToTicks(g.yelpCooldownSec);
  s.pet.lastYelp = { kind, tick: s.tick };
  s.lang.yelpTrace[kind] = 1;
  const word = wordFor(s, 'yelp', kind);
  if (word) {
    say(s, `${shownOf(word)}!`, ev);
    word.yelp[kind] += g.rehearsal * (1 - word.yelp[kind]);
  } else {
    // A sound, not a word: it opens its mouth but this is not speech.
    s.pet.said = { text: YELP_SOUNDS[YELPS[kind]], tick: s.tick };
    s.pet.lastSpokeAt = s.tick;
  }
  ev.push({ type: 'yelped', tick: s.tick, kind: YELPS[kind], word: word ? shownOf(word) : null });
}

/**
 * Once it has a word for a feeling, it says it by itself while it plainly feels that way:
 * "spot hungry", with its name first if it has one. Rarely, so it doesn't nag, and never while it is
 * busy working out what a new word means.
 */
function maybeSayFeeling(s: SimState, ev: SimEvent[]): void {
  const g = s.genome.lang;
  const pet = s.pet;
  if (pendingLive(s)) return;
  if (pet.lastSpokeAt >= 0 && s.tick - pet.lastSpokeAt < g.speakCooldownSec * TICK_HZ) return;
  if (pet.lastFeltAt >= 0 && s.tick - pet.lastFeltAt < g.feelSpeakCooldownSec * TICK_HZ) return;
  let drive = -1;
  let strongest = 0;
  for (let d = 0; d < DRIVES.length; d++) {
    const strength = feelStrength(s, d);
    if (strength > strongest && wordFor(s, 'feel', d)) {
      drive = d;
      strongest = strength;
    }
  }
  if (drive < 0) return;
  if (nextRandom(s) >= (g.feelTalkPerSec * strongest) / TICK_HZ) return;
  const feelWord = wordFor(s, 'feel', drive);
  if (!feelWord) return;
  const nameWord = wordFor(s, 'who', SELF);
  say(s, nameWord ? `${shownOf(nameWord)} ${shownOf(feelWord)}` : shownOf(feelWord), ev);
  pet.lastFeltAt = s.tick;
  // Practice, as with every word it uses.
  feelWord.feel[drive] += g.rehearsal * (1 - feelWord.feel[drive]);
  if (nameWord) nameWord.who[SELF] += g.rehearsal * (1 - nameWord.who[SELF]);
}

// --- Health -------------------------------------------------------------------------------

/**
 * Health falls while a need that matters stays very high, and comes back only once those needs
 * are properly met. Low health makes it ill: slow and miserable, but never worse than that.
 */
/** How hard its unmet needs are wearing on it right now: 0 is not at all, 1 is one need at its worst. */
function strainNow(s: SimState): number {
  const h = s.genome.chem.health;
  if (!(h.strainAbove < 1)) return 0;
  let strain = 0;
  for (let d = 0; d < DRIVES.length; d++) {
    const weight = h.needs[DRIVES[d]];
    const level = s.chem.drives[d];
    if (weight > 0 && level > h.strainAbove) strain += (weight * (level - h.strainAbove)) / (1 - h.strainAbove);
  }
  return strain;
}

function tickHealth(s: SimState, ev: SimEvent[]): void {
  const h = s.genome.chem.health;
  const strain = strainNow(s);
  let settled = true;
  for (let d = 0; d < DRIVES.length; d++) {
    if (h.needs[DRIVES[d]] > 0 && s.chem.drives[d] > h.recoverBelow) settled = false;
  }
  let health = s.chem.health;
  if (strain > 0) health -= (h.lossPerSec * strain) / TICK_HZ;
  else if (settled) health += h.gainPerSec / TICK_HZ;
  s.chem.health = !(health > 0) ? 0 : health > 1 ? 1 : health;

  if (!s.pet.ill && s.chem.health < h.illBelow) {
    s.pet.ill = true;
    ev.push({ type: 'health', tick: s.tick, ill: true });
  } else if (s.pet.ill && s.chem.health > Math.max(h.wellAbove, h.illBelow)) {
    // (The larger of the two, so a genome with them the wrong way round can't flip every tick.)
    s.pet.ill = false;
    ev.push({ type: 'health', tick: s.tick, ill: false });
  }
}

// --- Things that fade ---------------------------------------------------------------------

function scale(values: number[], factor: number): void {
  for (let i = 0; i < values.length; i++) {
    const v = values[i] * factor;
    values[i] = v < 1e-4 ? 0 : v;
  }
}

function tickFading(s: SimState): void {
  const g = s.genome.brain;
  scale(s.brain.actionFatigue, fadePerTick(g.actionFatigueHalfLifeSec));
  scale(s.brain.attentionFatigue, fadePerTick(g.attentionFatigueHalfLifeSec));
  // While it is working out a new word, it keeps the thing you named in mind.
  if (!isGuessing(s)) scale(s.brain.heardNoun, fadePerTick(g.heardHalfLifeSec));
  scale(s.brain.heardVerb, fadePerTick(g.heardHalfLifeSec));
  scale(s.brain.tried, fadePerTick(s.genome.lang.triedHalfLifeSec));
  // While it waits to hear whether it got a name right, it keeps hold of what you singled out.
  if (pendingLive(s) && !s.lang.pending.guessing) return;
  scale(s.brain.pointed, fadePerTick(g.pointHalfLifeSec));
  const called = s.brain.called * fadePerTick(g.pointHalfLifeSec);
  s.brain.called = called < 1e-4 ? 0 : called;
  const selected = s.brain.selected * fadePerTick(g.pointHalfLifeSec);
  s.brain.selected = selected < 1e-4 ? 0 : selected;
}

// --- The room -----------------------------------------------------------------------------

function tickObjects(s: SimState): void {
  const friction = Math.pow(BALL_FRICTION_PER_SEC, 1 / TICK_HZ);
  for (const o of s.objects) {
    if (!o.present && o.returnsAt >= 0 && s.tick >= o.returnsAt) {
      o.present = true;
      o.x = o.homeX;
      o.vx = 0;
      o.returnsAt = -1;
    }
    if (o.vx !== 0) {
      o.x += o.vx / TICK_HZ;
      // Rolling things bounce off the raised edge of the play mat (or the walls, if it has been taken off the mat).
      const onMat = o.homeX >= MAT_LEFT && o.homeX <= MAT_RIGHT;
      const left = onMat ? MAT_LEFT : ROOM_MARGIN;
      const right = onMat ? MAT_RIGHT : ROOM_WIDTH - ROOM_MARGIN;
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
  }
}

// --- Doing things -------------------------------------------------------------------------

/** Where the pet wants to stand to act on an object. */
function standSpot(s: SimState, obj: WorldObject, verb: VerbName): number {
  // Up on the platform, it acts from where it is.
  if (s.pet.perch >= 0) return s.pet.x;
  // Lying on the bed, or curled up with the doll: right where it is.
  if (verb === 'rest' && (CLASSES[obj.cls] === 'bed' || CLASSES[obj.cls] === 'doll')) return obj.x;
  const dx = obj.x - s.pet.x;
  const side = dx >= 0 ? 1 : -1;
  // "Come" means right up close, even if it was already within reach.
  if (verb === 'come') return clampRoom(obj.x - side * s.genome.body.reach * s.genome.body.comeStandOff);
  if (Math.abs(dx) <= s.genome.body.reach) return s.pet.x;
  return clampRoom(obj.x - side * s.genome.body.reach * s.genome.body.standOff);
}

/** Take one step toward x. Returns true once there. Walking is tiring (slowly, and unpunished). */
function walkToward(s: SimState, x: number): boolean {
  const pet = s.pet;
  // Up on the platform it stays put.
  if (pet.perch >= 0) return true;
  const stepSize = (s.genome.body.walkSpeed * (pet.ill ? s.genome.body.illWalkSpeed : 1) * (pet.holding >= 0 ? s.genome.body.carrySpeed : 1)) / TICK_HZ;
  const dx = x - pet.x;
  if (Math.abs(dx) <= stepSize) {
    pet.x = x;
    return true;
  }
  pet.facing = dx > 0 ? 1 : -1;
  pet.x = clampRoom(pet.x + pet.facing * stepSize);
  s.chem.drives[TIREDNESS] = Math.min(1, s.chem.drives[TIREDNESS] + stepSize * s.genome.body.walkTirePerUnit);
  return false;
}

/** Actions that need the thing it holds back on the floor first. */
const PUT_DOWN_FIRST: readonly VerbName[] = ['come', 'leave', 'push', 'hit', 'rest'];

/** Put down whatever it is holding, where it is. A thing put down somewhere belongs there now (food keeps its plate). */
function letGo(s: SimState, ev: SimEvent[]): void {
  const o = s.objects.find((x) => x.id === s.pet.holding);
  s.pet.holding = -1;
  if (!o) return;
  o.vx = 0;
  if (o.kind !== 'food') o.homeX = o.x;
  ev.push({ type: 'holding', tick: s.tick, kind: o.kind, held: false });
}

/**
 * What it holds goes where it goes. Holding the doll is a comfort. Holding something that hurts (a candle that has
 * just been lit) hurts the way touching it does, and it lets go.
 */
function tickHolding(s: SimState, ev: SimEvent[]): void {
  const pet = s.pet;
  if (pet.holding < 0) return;
  const o = s.objects.find((x) => x.id === pet.holding);
  if (!o || !o.present) {
    pet.holding = -1;
    return;
  }
  o.x = clampRoom(pet.x + pet.facing * s.genome.body.holdAhead);
  o.vx = 0;
  // (Only a thing that can be held is ever held: lighting a held candle puts it down first. This is a safety net.)
  const grip = affordanceFor(s, 'grab', o);
  if (grip && grip.physical !== 'grab') {
    letGo(s, ev);
    return;
  }
  if (o.kind === 'doll') applyDriveChanges(s, { loneliness: -s.genome.world.dollHoldPerSec }, 1 / TICK_HZ, 'holding the doll', ev);
}

/**
 * Can it do this right now? Drop needs something held; grab and carry need something it can pick up in front of it.
 * It never chooses what it can't do, so these actions don't add to what it has to guess from when it can't.
 */
export function canDo(s: SimState, v: number): boolean {
  const verb = VERBS[v] as VerbName;
  const pet = s.pet;
  const obj = objectOfClass(s, pet.attention);
  if (verb === 'get down') return pet.perch >= 0;
  if (verb === 'climb') return pet.perch < 0 && !!obj && obj.kind === 'platform';
  if (pet.perch >= 0) {
    // Up on the platform it can't walk anywhere: only what it can do where it is (to the platform itself, or to what
    // it holds), or with no thing at all (wait, jump, look, drop).
    if (verb === 'come' || verb === 'leave' || verb === 'grab' || verb === 'carry') return false;
    if (VERB_DEFS[verb].needsContact) return !!obj && (obj.id === pet.perch || obj.id === pet.holding);
  }
  if (verb === 'drop') return pet.holding >= 0;
  if (!VERB_DEFS[verb].needsGrabbable) return true;
  if (!obj || !GRABBABLE.includes(obj.kind)) return false;
  return verb === 'grab' ? pet.holding < 0 : pet.holding < 0 || pet.holding === obj.id;
}

function finishAction(s: SimState): void {
  s.brain.redecideAt = s.tick;
}

function applyEffect(s: SimState, verb: VerbName, obj: WorldObject | null, given: Affordance, ev: SimEvent[]): void {
  const aff = given.note.includes('{thing}') ? { ...given, note: given.note.replace('{thing}', obj ? CLASSES[obj.cls] : 'thing') } : given;
  const relief = applyDriveChanges(s, aff.drives, 1, aff.note, ev);
  if (aff.ifNoRelief && relief < (aff.worthwhileAbove ?? NO_RELIEF_BELOW)) applyDriveChanges(s, aff.ifNoRelief, 1, `${aff.note}, for nothing`, ev);
  const target = CLASSES[s.pet.attention] as ClassName;
  ev.push({ type: 'effect', tick: s.tick, verb, target, note: aff.note });
  // It met a real need and nobody had just told it to: it is looking after itself.
  if (relief >= SELF_CARE_RELIEF && !s.pet.prompted) {
    ev.push({ type: 'selfcare', tick: s.tick, verb, target });
  }
  if (!obj || !aff.physical || aff.physical === 'none') return;
  const away = obj.x >= s.pet.x ? 1 : -1;
  switch (aff.physical) {
    case 'consume':
      if (s.pet.holding === obj.id) s.pet.holding = -1;
      obj.present = false;
      obj.vx = 0;
      obj.returnsAt = s.tick + secToTicks(CLASS_DEFS[CLASSES[obj.cls] as ClassName].returnsAfterSec);
      break;
    case 'roll':
      obj.vx = away * BALL_ROLL_SPEED;
      break;
    case 'kick':
      obj.vx = away * BALL_KICK_SPEED;
      break;
    case 'nudge': {
      // It shifts a little but never strays far from where it belongs. (Food that was carried off its plate just shifts.)
      const nudged = clampRoom(obj.x + away * NUDGE_STEP);
      obj.x = Math.abs(obj.x - obj.homeX) > NUDGE_LIMIT ? nudged : Math.min(obj.homeX + NUDGE_LIMIT, Math.max(obj.homeX - NUDGE_LIMIT, nudged));
      break;
    }
    case 'grab':
      if (s.pet.holding < 0) {
        s.pet.holding = obj.id;
        obj.vx = 0;
        ev.push({ type: 'holding', tick: s.tick, kind: obj.kind, held: true });
      }
      break;
    case 'drop':
      letGo(s, ev);
      break;
    case 'climb':
      if (obj.kind === 'platform' && s.pet.perch < 0) {
        s.pet.perch = obj.id;
        s.pet.x = obj.x;
      }
      break;
    case 'getDown': {
      const from = s.objects.find((o) => o.id === s.pet.perch);
      s.pet.perch = -1;
      if (from) s.pet.x = clampRoom(from.x + s.pet.facing * s.genome.body.reach * s.genome.body.standOff);
      break;
    }
    case 'pop':
      setState(obj, 'open');
      break;
  }
}

function tickAction(s: SimState, ev: SimEvent[]): void {
  const pet = s.pet;
  if (pet.attention < 0) return;
  const g = s.genome.body;
  const verb = VERBS[pet.action] as VerbName;
  const obj = objectOfClass(s, pet.attention);
  pet.phaseTicks++;

  if (pet.phase === 'approach') {
    if (!obj) return finishAction(s);
    if (walkToward(s, standSpot(s, obj, verb))) {
      pet.phase = 'act';
      pet.phaseTicks = 0;
      if (obj.x !== pet.x) pet.facing = obj.x > pet.x ? 1 : -1;
    } else if (pet.phaseTicks > secToTicks(g.approachTimeoutSec)) {
      finishAction(s);
    }
    return;
  }

  const actTicks = secToTicks(pet.handFed ? g.handFedSec : g.actSeconds[verb]);

  if (verb === 'come') {
    if (!obj) return finishAction(s);
    const arrived = walkToward(s, standSpot(s, obj, verb));
    if (arrived && obj.x !== pet.x) pet.facing = obj.x > pet.x ? 1 : -1;
    if (arrived && pet.phaseTicks >= secToTicks(g.comeMinSec)) return finishAction(s);
  } else if (verb === 'leave' && obj) {
    const dir = pet.x >= obj.x ? 1 : -1;
    walkToward(s, clampRoom(pet.x + dir * 100));
  } else if (verb === 'carry') {
    // It picks the thing up straight away (or finds out it can't: a lit candle burns), then walks off with it.
    if (!pet.effectDone) {
      pet.effectDone = true;
      const aff = affordanceFor(s, verb, obj);
      if (aff) applyEffect(s, verb, obj, aff, ev);
      if (pet.holding < 0) return finishAction(s);
      // Away from the wall it is facing, if it is close to one.
      const turn = s.genome.body.carryTurnFromWall;
      if ((pet.facing > 0 && pet.x > ROOM_WIDTH - turn) || (pet.facing < 0 && pet.x < turn)) pet.facing = -pet.facing;
    }
    walkToward(s, clampRoom(pet.x + pet.facing * 100));
  }

  const aff = affordanceFor(s, verb, obj);
  if (aff) {
    // Slow, steady effects (resting) trickle in every tick for as long as the action lasts.
    if (aff.drivesPerSec) applyDriveChanges(s, aff.drivesPerSec, 1 / TICK_HZ, aff.note, ev);
    // One-off effects land halfway through.
    if (!pet.effectDone && pet.phaseTicks >= Math.ceil(actTicks / 2)) {
      pet.effectDone = true;
      applyEffect(s, verb, obj, aff, ev);
    }
  }

  if (pet.phaseTicks >= actTicks) finishAction(s);
}

// --- Deciding -----------------------------------------------------------------------------

function maybeSpeak(s: SimState, ev: SimEvent[]): void {
  const g = s.genome.lang;
  const pet = s.pet;
  if (pet.lastSpokeAt >= 0 && s.tick - pet.lastSpokeAt < g.speakCooldownSec * TICK_HZ) return;
  // Still working out a new word: it asks again as it tries something else.
  if (isGuessing(s)) {
    say(s, `${shownText(s, s.lang.pending.texts[0])}?`, ev);
    return;
  }
  const verbWord = wordFor(s, 'verb', pet.action);
  const nounWord = wordFor(s, 'noun', pet.attention);
  if (!verbWord && !nounWord) return;
  if (nextRandom(s) > g.talkativeness) return;
  // Once it has a name, it often talks about itself by name: "spot eat ball".
  const nameWord = wordFor(s, 'who', SELF);
  const parts: string[] = [];
  const byName = !!nameWord && nextRandom(s) < g.selfTalk;
  if (nameWord && byName) parts.push(shownOf(nameWord));
  if (verbWord) parts.push(shownOf(verbWord));
  if (nounWord && nounWord !== verbWord) parts.push(shownOf(nounWord));
  say(s, parts.join(' '), ev);
  // Practice: using a word for the thing in front of it makes the link a little firmer.
  if (verbWord) verbWord.verb[pet.action] += g.rehearsal * (1 - verbWord.verb[pet.action]);
  if (nounWord) nounWord.noun[pet.attention] += g.rehearsal * (1 - nounWord.noun[pet.attention]);
  if (nameWord && byName) nameWord.who[SELF] += g.rehearsal * (1 - nameWord.who[SELF]);
}

function beginAction(s: SimState, ev: SimEvent[]): void {
  const pet = s.pet;
  const verb = VERBS[pet.action] as VerbName;
  const obj = objectOfClass(s, pet.attention);
  pet.phaseTicks = 0;
  pet.effectDone = false;
  pet.actionStartedAt = s.tick;
  pet.handFed = false;
  // To push, hit, lie on, go to or walk away from the thing in its mouth, it puts it down first.
  if (obj && obj.id === pet.holding && PUT_DOWN_FIRST.includes(verb)) letGo(s, ev);
  // Did the player have a hand in this? A word for the action or the thing still ringing, or a click on the thing.
  pet.prompted =
    s.brain.heardVerb[pet.action] >= HEARD_QUIET ||
    (pet.attention >= 0 && (s.brain.heardNoun[pet.attention] >= HEARD_QUIET || s.brain.pointed[pet.attention] >= HEARD_QUIET));
  pet.phase = 'act';
  if (obj) {
    if (VERB_DEFS[verb].needsContact && Math.abs(standSpot(s, obj, verb) - pet.x) > 0.5) pet.phase = 'approach';
    else if (verb !== 'leave' && obj.x !== pet.x) pet.facing = obj.x > pet.x ? 1 : -1;
  }
  ev.push({ type: 'decided', tick: s.tick, verb, target: CLASSES[pet.attention] as ClassName });
  maybeSpeak(s, ev);
}

/** The two questions the brain answers: what am I attending to, and what do I do to it? */
function decide(s: SimState, ev: SimEvent[]): void {
  const g = s.genome.brain;
  const pet = s.pet;

  // Still working out a new word? Then keep its best guesses in mind, be more adventurous,
  // and don't just stand there.
  const guessing = isGuessing(s);
  if (guessing) {
    // The guess it just finished went unpatted: probably not that, then.
    // (A pat in its first moments was a late pat for the thing before, so it doesn't count.
    // A bite from the player's hand was the player's doing, not a guess.)
    const wasAGuess = pet.attention >= 0 && pet.actionStartedAt > s.lang.pending.since && !pet.handFed;
    const patCountsFrom = pet.actionStartedAt + Math.round(s.genome.lang.patLagSec * TICK_HZ);
    if (wasAGuess && pet.lastPattedAt < patCountsFrom) missPending(s, pet.action);
    recallPending(s);
    const waitPenalty = s.genome.lang.guessWaitPenalty;
    if (s.brain.tried[WAIT] < waitPenalty) s.brain.tried[WAIT] = waitPenalty;
  }
  const noiseGain = guessing ? s.genome.lang.guessNoiseGain : 1;

  // 1. Attention: one cell per class. Learned pulls plus what catches the eye. Strongest wins.
  const xa = attentionInputs(s);
  let seen = -1;
  let seenScore = -Infinity;
  for (let c = 0; c < CLASSES.length; c++) {
    const obj = objectOfClass(s, c);
    if (!obj) {
      s.brain.attentionScores[c] = HIDDEN_SCORE;
      continue;
    }
    const nearness = 1 - Math.abs(obj.x - pet.x) / ROOM_WIDTH;
    const score =
      tractScore(s.brain.attention, xa, c) +
      g.proximityPull * nearness +
      (obj.vx !== 0 ? g.movementPull : 0) +
      (CLASS_DEFS[CLASSES[c] as ClassName].drawsEye?.(s.genome) ?? 0) +
      g.pointPull * s.brain.pointed[c] +
      (c === pet.attention ? g.attentionStickiness : 0) -
      s.brain.attentionFatigue[c] +
      g.attentionNoise * nextNoise(s);
    s.brain.attentionScores[c] = score;
    if (score > seenScore) {
      seenScore = score;
      seen = c;
    }
  }
  if (seen < 0) return; // nothing in the room to look at
  pet.attention = seen;
  s.brain.attentionFatigue[seen] += g.attentionFatigueStep;

  // 2. Decision: one cell per action. Experience for this situation, minus boredom with
  //    repeating itself, plus a little randomness. Strongest wins.
  const xd = decisionInputs(s);
  let chosen = 0;
  let chosenScore = -Infinity;
  for (let v = 0; v < VERBS.length; v++) {
    const score =
      tractScore(s.brain.decision, xd, v) -
      s.brain.actionFatigue[v] -
      (guessing ? s.brain.tried[v] : 0) +
      g.decisionNoise * noiseGain * nextNoise(s);
    // (The noise is drawn either way, so what it can do doesn't change the random sequence.)
    if (!canDo(s, v)) {
      s.brain.actionScores[v] = HIDDEN_SCORE;
      continue;
    }
    s.brain.actionScores[v] = score;
    if (score > chosenScore) {
      chosenScore = score;
      chosen = v;
    }
  }
  pet.previousAction = pet.action;
  pet.action = chosen;
  s.brain.actionFatigue[chosen] += g.actionFatigueStep;
  if (guessing) s.brain.tried[chosen] += s.genome.lang.triedStep;

  beginAction(s, ev);
}

// --- Remembering and learning ---------------------------------------------------------------

/** Keep track of what is in the pet's mind right now, so a word heard a moment later can still be pinned on it. */
function tickTraces(s: SimState): void {
  const g = s.genome.lang;
  const fade = fadePerTick(g.traceHalfLifeSec);
  scale(s.lang.nounTrace, fade);
  scale(s.lang.verbTrace, fade);
  // A cry stays on its mind while a word said after it waits to be confirmed ("ouch", then a pat).
  const sinceCry = s.lang.pending.since - s.pet.lastYelp.tick;
  const holdingCry = pendingLive(s) && sinceCry >= 0 && sinceCry <= g.yelpWordWindowSec * TICK_HZ;
  if (!holdingCry) scale(s.lang.yelpTrace, fadePerTick(g.yelpTraceHalfLifeSec));
  const pet = s.pet;
  if (pet.attention < 0) return;

  const verb = VERBS[pet.action] as VerbName;
  // How much the action stands out depends on how busy it looks.
  let verbSalience: number;
  if (verb === 'wait') verbSalience = g.verbSalienceWaiting;
  else if (pet.phase === 'approach') verbSalience = g.verbSalienceApproaching;
  else if (verb === 'come' || verb === 'leave') verbSalience = g.verbSalienceMoving;
  else verbSalience = g.verbSalienceActing;
  s.lang.nounTrace[pet.attention] = 1;
  if (verbSalience > s.lang.verbTrace[pet.action]) s.lang.verbTrace[pet.action] = verbSalience;
}

function tickLearning(s: SimState): void {
  const g = s.genome.brain;
  const { attention, decision } = s.brain;
  if (s.pet.attention >= 0) {
    markResponsible(attention, attentionInputs(s), s.pet.attention);
    markResponsible(decision, decisionInputs(s), s.pet.action);
  }
  reinforce(attention, s.chem.reward, s.chem.punishment, g.learnRate);
  reinforce(decision, s.chem.reward, s.chem.punishment, g.learnRate);

  const fade = fadeFraction(g.fastWeightFadeHalfLifeSec);
  settle(attention, fade, g.slowWeightKeep);
  settle(decision, fade, g.slowWeightKeep);

  const markFade = fadePerTick(g.responsibleHalfLifeSec);
  fadeResponsible(attention, markFade);
  fadeResponsible(decision, markFade);
}

// --- One tick -----------------------------------------------------------------------------

/** Advance the simulation by one tick. Returns what happened, for the view. */
export function step(s: SimState, commands: readonly Command[] = []): SimEvent[] {
  const ev: SimEvent[] = [];
  for (const c of commands) applyCommand(s, c, ev);
  // (Before the body's own clockwork, so a reward or a punishment is seen at its full strength.)
  tickYelp(s, ev);
  tickChemistry(s);
  tickHealth(s, ev);
  tickFading(s);
  tickObjects(s);
  tickAction(s, ev);
  tickHolding(s, ev);
  if (s.brain.redecideAt >= 0 && s.tick >= s.brain.redecideAt) {
    s.brain.redecideAt = -1;
    decide(s, ev);
  }
  maybeSayFeeling(s, ev);
  tickTraces(s);
  tickLearning(s);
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
