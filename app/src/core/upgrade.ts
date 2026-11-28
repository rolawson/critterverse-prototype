// Bringing an older save up to date: a version at a time (2 to 13, one pet), names that were renamed, things and words that
// were taken out, arrays laid out again for this build's classes, actions, drives and states, and what a save may be missing.

import { attentionInputLabels, decisionInputLabels, remapTract } from './brain.ts';
import type { Genome } from './genome.ts';
import { RETUNED_BT, RETUNED_LK, RETUNED_NP, RETUNED_SL, RETUNED_V11, RETUNED_V12, RETUNED_V19, completeGenome, defaultGenome, retune, retuneFrom } from './genome.ts';
import type { Critter, ClassName, KindName, Layout, LayoutKey, SimState, Tract, WorldObject } from './types.ts';
import { BODY_FEELS, CLASSES, DRIVES, RENAMED, RETIRED, RETIRED_KINDS, TRAITS, YELPS, currentLayout } from './types.ts';
import { FLOOR, KIND_DEFS, ROOMS, ROOM_MARGIN, affordanceFor as affordanceFrom, DOLL_SQUEAK, JACK_POP, MAT_LEFT, MAT_RIGHT, PLATFORM_HEIGHT, classIndexFor } from './world.ts';
import { HIDDEN_SCORE, JAM_MINUTES, zeros } from './base.ts';
import { noCaution } from './caution.ts';
import { newGlimmer, newStructure, newWallSpots } from './room.ts';
import type { OneCritterSave } from './save.ts';
import { notASave } from './save.ts';
import { GLIMMER_PAIRS, glimmerSource } from './things/glimmers.ts';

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
export function renameOldNames(s: SimState, me: Critter): void {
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
export function retiredName(kind: LayoutKey, name: string): boolean {
  return RETIRED[kind].includes(name);
}

/**
 * Take out of a save everything that is no longer in the game (the ninth pass's platform, climbing and getting down),
 * before it is laid out for this build. Words whose main meaning was one of them are forgotten: "climb" would mean
 * nothing now, and a known word for nothing would only confuse. Words that merely had a faint link keep their meaning.
 * What it was doing, if that is gone, becomes waiting. Returns the words forgotten (as spelled) and the things removed.
 */
export function retireOldThings(s: SimState, from: Layout): { forgot: string[]; removed: string[] } {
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
export function instinctsNewSince(from: Layout): Genome['brain']['instincts'] {
  const known = new Set<string>([...from.classes, ...from.verbs, ...from.drives, ...from.states]);
  const names = (label: string): string[] =>
    label === 'bias'
      ? []
      : label.split('+').map((part) => part.slice(part.indexOf(':') + 1));
  // (FL: hungry, it comes down, which came in with the edge; it names nothing new, so it is asked for by name.)
  const comesDown = (g: Genome['brain']['instincts'][number]): boolean => g.input === 'feel:hunger' && g.output === 'descend' && !known.has('at edge');
  return defaultGenome().brain.instincts.filter((g) => [...names(g.input), g.output].some((n) => !known.has(n)) || comesDown(g));
}

/**
 * Bring a save from an older build (versions 2 to 13, one pet) up to version 13, the last one-critter version. Returns
 * whether its room got bigger since (each thing to its new place) and whether a feeling at its worst was eased.
 */
export function upgradeOneCritterSave(flat: OneCritterSave): { respread: boolean; capped: boolean } {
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
export function fillCritter(s: SimState, me: Critter): void {
  // (SL: what helps it sleep, as it is today, for a critter still on the old numbers.)
  if (me.genome) retuneFrom(me.genome, defaultGenome(), RETUNED_SL);
  // (NP: a bounce pays twice what it did, for a critter still on the old number.)
  if (me.genome) retuneFrom(me.genome, defaultGenome(), RETUNED_NP);
  // (LK: near alone raises liking only a little, and a let-down is upsetting, for a critter still on the old numbers.)
  if (me.genome) retuneFrom(me.genome, defaultGenome(), RETUNED_LK);
  // (BT: a pat no longer eases tiredness, for a critter still on the old number.)
  if (me.genome) retuneFrom(me.genome, defaultGenome(), RETUNED_BT);
  // (NP: no try that didn't work remembered, and none just judged.)
  if (me.pet && typeof me.pet === 'object') {
    if (!me.pet.unpaid || typeof me.pet.unpaid !== 'object') me.pet.unpaid = {};
    if (!me.pet.judged || typeof me.pet.judged !== 'object') me.pet.judged = { verb: -1, cls: -1, at: -1 };
  }
  // (SC: a save from before birth ticks counts each critter's age from 0, the start of the room.)
  if (typeof me.born !== 'number' || !Number.isFinite(me.born) || me.born < 0) me.born = 0;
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
  // (H2b review, 11/21: no thing pinned yet. On its next tick the action finds its thing by class, as it always did.)
  if (me.pet && typeof me.pet === 'object' && me.pet.target === undefined) me.pet.target = -1;
  // (H1: neither hot nor cold, and no word yet for a trait or for feeling hot. Laid out by TRAITS.)
  if (me.pet && typeof me.pet === 'object' && me.pet.temp === undefined) me.pet.temp = 0.5;
  // (TP: no tap or Snap that it took notice of.)
  if (me.brain && typeof me.brain === 'object' && me.brain.drawn === undefined) me.brain.drawn = 0;
  // (FD: no slow cure under way.)
  if (me.pet && typeof me.pet === 'object' && me.pet.plantCureUntil === undefined) me.pet.plantCureUntil = -1;
  // (H2b: no fever, and no word yet for feeling sick: the body's links are laid out by BODY_FEELS.)
  if (me.pet && typeof me.pet === 'object' && me.pet.fever === undefined) me.pet.fever = 0;
  if (me.pet && typeof me.pet === 'object' && me.pet.feverWarmth === undefined) me.pet.feverWarmth = 0;
  // (11/22, the teaching report: no command heard yet, and none counted.)
  if (me.pet && typeof me.pet === 'object' && me.pet.told === undefined) me.pet.told = { verb: -1, at: -1 };
  if (me.pet && typeof me.pet === 'object' && me.pet.obeyed === undefined) me.pet.obeyed = [];
  if (me.lang && typeof me.lang === 'object') {
    const pad = (a: unknown, n: number = TRAITS.length): number[] => (Array.isArray(a) ? a : []).concat(new Array<number>(n).fill(0)).slice(0, n);
    if (Array.isArray(me.lang.words)) {
      for (const w of me.lang.words) {
        if (!w || typeof w !== 'object') continue;
        if (!Array.isArray(w.trait) || w.trait.length < TRAITS.length) w.trait = pad(w.trait);
        if (!Array.isArray(w.body) || w.body.length < BODY_FEELS.length) w.body = pad(w.body, BODY_FEELS.length);
      }
    }
    const l = me.lang.listening as Critter['lang']['listening'] | undefined;
    if (l && typeof l === 'object') {
      if (!Array.isArray(l.trait) || l.trait.length < TRAITS.length) l.trait = pad(l.trait);
      if (!Array.isArray(l.body) || l.body.length < BODY_FEELS.length) l.body = pad(l.body, BODY_FEELS.length);
    }
  }
  // (No yuck's lesson under way: thirteenth pass, section 7.)
  if (me.chem && typeof me.chem === 'object' && typeof me.chem.yuck !== 'number') me.chem.yuck = 0;
  // (FL: no fall's lesson under way, and no scare from an edge to give back.)
  if (me.chem && typeof me.chem === 'object' && typeof me.chem.fallLesson !== 'number') me.chem.fallLesson = 0;
  if (me.pet && typeof me.pet === 'object' && me.pet.edgeScare === undefined) me.pet.edgeScare = 0;
  // (CN: not wary of anything, and nothing has just hurt or scared it.)
  if (me.pet && typeof me.pet === 'object') {
    if (me.pet.caution === undefined) me.pet.caution = noCaution();
    if (me.pet.jolt === undefined) me.pet.jolt = [0, 0];
    if (me.pet.rose === undefined) me.pet.rose = 0;
    if (me.pet.blame === undefined) me.pet.blame = { thing: -1, place: -1 };
    if (me.pet.actedOnThing === undefined) me.pet.actedOnThing = { id: -1, tick: -1 };
  }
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
 * A version 19 save (SC and before) up to version 20 (HC, Rob 11/23): the cauldron's warmth ran from cold, where it
 * settled, to hottest; now tepid, the middle, is where it settles. One still cooling carries on as hot as it was; one
 * gone cold is tepid. Each critter gets today's numbers for what HC retuned.
 */
export function upgradeToTepid(s: SimState): void {
  (s as { version: number }).version = 20;
  for (const me of Array.isArray(s.critters) ? s.critters : []) if (me?.genome) retune(me.genome, defaultGenome(), RETUNED_V19);
  if (!Array.isArray(s.objects)) return;
  for (const o of s.objects) {
    if (!o || typeof o !== 'object' || o.kind !== 'cauldron') continue;
    if (typeof o.warmth === 'number' && o.warmth >= 0 && o.warmth <= 1) o.warmth = Math.max(0.5, o.warmth);
    else if (o.warmth === undefined) o.warmth = o.state === 'lit' ? 1 : 0.5;
  }
}

/**
 * A version 18 save (11/22) up to version 19 (H3, Rob 11/22). The basket is the ice box now: the same thing (its class
 * renamed, so what the critter learned about it carries over: RENAMED in types.ts), switched off, keeping what was in it;
 * it holds 3, so a fourth thing comes out on the floor beside it. The fountain's water is cold, in a saved genome too,
 * unless someone changed it by hand. And the full room is laid out in Rob's areas: every thing goes to its new place (a
 * thing a critter holds stays in its paws; what is in the ice box stays in it), the stoop, the ladder, the shelves and the
 * wall spots too, and a critter up on something comes down where it is (asleep, it is put by what it sleeps by). The fan
 * bot and the spare loaves and fruit come in with the room's other new things on load.
 */
export function upgradeToIceBox(s: SimState): void {
  (s as { version: number }).version = 19;
  const raw = s as unknown as { basket?: unknown };
  if (raw.basket !== undefined) {
    s.icebox = raw.basket as number[];
    delete raw.basket;
  }
  const objects = Array.isArray(s.objects) ? s.objects : [];
  for (const o of objects) {
    if (!o || typeof o !== 'object' || (o.kind as string) !== 'basket') continue;
    o.kind = 'icebox';
    o.state = 'off';
    o.cls = classIndexFor('icebox', 'off');
  }
  const fountainWater = defaultGenome().heat.fountainWater;
  for (const me of Array.isArray(s.critters) ? s.critters : []) {
    const h = me?.genome?.heat;
    if (h && h.fountainWater === 0.5) h.fountainWater = fountainWater;
  }
  if (s.room !== 'full') return;
  const room = ROOMS.full;
  const held = new Set<number>((Array.isArray(s.critters) ? s.critters : []).map((c) => c?.pet?.holding).filter((h): h is number => Number.isInteger(h) && h >= 0));
  const kept = new Set<number>(Array.isArray(s.icebox) ? s.icebox : []);
  const st = newStructure('full');
  if (st) s.structure = st;
  const spots = newWallSpots('full');
  if (spots) s.wallSpots = spots;
  for (const o of objects) {
    if (!o || typeof o !== 'object' || held.has(o.id)) continue;
    const home = room.things.find((r) => r.kind === o.kind);
    if (!home) continue;
    o.x = home.x;
    o.homeX = home.x;
    o.vx = 0;
    o.on = home.on ?? FLOOR;
  }
  // (What is in the ice box is where the ice box is.)
  const box = objects.find((o) => o && o.kind === 'icebox');
  if (box) for (const o of objects) if (o && kept.has(o.id)) [o.x, o.homeX, o.on] = [box.x, box.x, box.on];
  // (It holds 3 now: what doesn't fit, last in first, comes out on the floor beside it.)
  const holds = defaultGenome().world.iceboxHolds;
  if (box && Array.isArray(s.icebox) && s.icebox.length > holds) {
    for (const id of s.icebox.slice(holds)) {
      const o = objects.find((t) => t && t.id === id);
      if (!o) continue;
      o.present = true;
      o.x = Math.max(ROOM_MARGIN, box.x - 13);
      o.homeX = o.x;
      o.on = FLOOR;
    }
    s.icebox = s.icebox.slice(0, holds);
  }
  for (const me of Array.isArray(s.critters) ? s.critters : []) {
    if (!me?.pet || typeof me.pet !== 'object') continue;
    me.pet.perch = FLOOR;
    me.pet.up = 0;
    me.pet.ladder = 0;
    const bed = me.pet.asleep ? objects.find((o) => o && o.cls === me.pet.attention && o.present) : undefined;
    if (bed) me.pet.x = bed.x;
  }
}

/**
 * A version 17 save (H2b) up to version 18 (11/22, warmth, light and the teaching report): the cauldron is as warm as its
 * fire was (lit, full; out, cold), and the loaf as warm as the room. Each critter has no command counted yet
 * (`fillCritter`); the words it knew have no count of how they were learned (the report says so).
 */
export function upgradeToWarmth(s: SimState): void {
  (s as { version: number }).version = 18;
  // (A saved genome keeps its own numbers: the torch's and the candle's warmth as they were before 11/22 go to today's,
  // so Rob's own critters get the torch that warms a good stretch. A number someone changed by hand stays.)
  const now = defaultGenome().heat;
  for (const me of Array.isArray(s.critters) ? s.critters : []) {
    const h = me?.genome?.heat;
    if (!h) continue;
    if (h.torchHeat === 0.6 && h.torchRange === 40) [h.torchHeat, h.torchRange] = [now.torchHeat, now.torchRange];
    if (h.candleHeat === 0.15 && h.candleRange === 12) [h.candleHeat, h.candleRange] = [now.candleHeat, now.candleRange];
  }
  if (!Array.isArray(s.objects)) return;
  for (const o of s.objects) {
    if (!o || typeof o !== 'object') continue;
    if (o.kind === 'cauldron' && o.warmth === undefined) o.warmth = o.state === 'lit' ? 1 : 0;
    if (o.kind === 'bread' && o.temp === undefined) o.temp = 0.5;
  }
}

/**
 * A version 16 save (H1 and H2a, before H2b) up to version 17: the urn's water is tepid, as the fountain's. Each critter
 * has no fever (`fillCritter`); the plant's two fruit come in, away on the plant, with the room's other new things on
 * load. The plant keeps its stage: one in flower goes on to fruit.
 */
export function upgradeToFruit(s: SimState): void {
  (s as { version: number }).version = 17;
  if (Array.isArray(s.objects)) for (const o of s.objects) if (o && o.kind === 'urn' && o.temp === undefined) o.temp = 0.5;
}

/**
 * A version 15 save (R1, before H1) up to version 16: the room gets its wall spots where a new room has them, as
 * levels of their own (the torch, which comes in on the first one, is added with the room's other new things on load), and
 * the soup in its bowl is tepid. Each critter's temperature is the middle (`fillCritter`).
 */
export function upgradeToHeat(s: SimState): void {
  (s as { version: number }).version = 16;
  if (s.wallSpots === undefined && (s.room === 'classic' || s.room === 'full')) {
    const w = newWallSpots(s.room);
    if (w) s.wallSpots = w;
  }
  // (Every critter's temperature, and the bowl's soup, in the middle: filled by `fillCritter` and here.)
  if (Array.isArray(s.objects)) for (const o of s.objects) if (o && o.kind === 'soup' && o.temp === undefined) o.temp = 0.5;
}

/**
 * A version 14 save (C1a, before R1) up to version 15: the room gets its structure where a new room has it (the stoop,
 * the ladder and the shelves are all in the full room's new stretch, so nothing saved stands on or under them), and each
 * critter its level: where it was, on the floor or up on the platform. Nothing moves.
 */
export function upgradeToLevels(s: SimState): void {
  (s as { version: number }).version = 15;
  if (s.structure === undefined && (s.room === 'classic' || s.room === 'full')) {
    const st = newStructure(s.room);
    if (st) s.structure = st;
  }
  for (const me of s.critters) {
    if (!me?.pet || typeof me.pet !== 'object') continue;
    if (me.pet.up === undefined) me.pet.up = Number.isInteger(me.pet.perch) && me.pet.perch >= 0 ? PLATFORM_HEIGHT : 0;
    if (me.pet.ladder === undefined) me.pet.ladder = 0;
  }
}
