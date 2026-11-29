// Faces (C3a, 11/28: MC7, MC10, MC11). Which face a critter shows, and how the other learns to read it.
//
// What shows. The face a critter shows is a rule, not a drawing: `faceOf` picks it, and both pages draw what it picks
// (the flat page's `poseFor`, which the 3D page poses its critters by too). It is the choice the page made before C3a,
// moved here unchanged: asleep, then the deepest low state, then a fever, then hot or cold, then the feeling it plainly
// has (`SHOW_FEELING_ABOVE`), else content.
//
// Reading the other. "Critters should not read other critters' minds" (MC7): a critter knows how the other feels only
// from its face and what it says, and it learns what a face means from its own feelings (MC11, Rob 11/28: "faces are
// learned, not known"). It learns by lift (HQ, 11/28), so the feeling it has most often doesn't swamp every face. While it
// is awake and the other is in sight and within hearing (`social.hearRange`):
//
// - A moment: each time it sees the other show face F (at most once per face every `faces.everySec`) it counts n(F) += 1,
//   and for each feeling X strong in itself right then (`faces.strongAbove` or more; content when none is) n(F,X) += 1.
//   It keeps the same counts over all faces, n(*) and n(*,X).
// - A shared cause counts more: if its own X rose by `faces.riseBy` or more within the last `faces.riseSec` (the jack pops
//   and both are frightened), that moment adds 2 to n(F,X) and n(*,X) instead of 1.
// - What the other says while it shows F: a cry (hurt is sore, delighted is content), or a word the watcher knows as a
//   feeling or as the delighted cry, adds `faces.cryWeight` to n(F,X), and as many moments to n(F) (and to n(*,X), n(*)),
//   so the counts stay consistent with the totals.
// - Only a face that shows a feeling (`showsFeeling`) is counted or read: asleep, hot, cold and feverish are seen as what
//   they are (HQ, 11/28).
// - Born reading (Rob, 11/28): the faces in `faces.innate` (scared and sore) and their low states are read as their own
//   feeling from birth. They are never counted, never fade and are never learned over.
// - Every count halves every `faces.fadeHalfLifeSec`.
// - It reads F as X when n(F) ≥ `faces.minSeen`, n(F,X) ≥ `faces.minBoth`, and the lift, (n(F,X)/n(F)) / (n(*,X)/n(*)),
//   is `faces.liftAbove` or more and the highest for F (a tie reads as nothing).
//
// What reading does (C3b) is in helping.ts: `readMoment` is called at each moment. No random numbers are drawn here, and
// with one critter nothing here runs.

import { DRIVES, TICK_HZ, VERBS, YELPS } from './types.ts';
import type { Critter, DriveName, SimEvent, SimState } from './types.ts';
import { apart } from './place.ts';
import { DELIGHTED, HURT, secToTicks } from './base.ts';
import { living } from './critters.ts';
import { feverish } from './fever.ts';
import { COLD, HOT, bodyTrait } from './heat.ts';
import { strongestFeeling } from './inspect.ts';
import { feelStrength, meaningOf, unitsOfCased } from './language.ts';
import { otherOf } from './others.ts';
import { inSight } from './sight.ts';
import { readMoment } from './helping.ts';

/** Every face a critter can show (MC10): the thirteen felt states and the five low states, as the puppet draws them. */
export const FACES = [
  'content',
  'hungry',
  'tired',
  'asleep',
  'bored',
  'lonely',
  'upset',
  'angry',
  'sore',
  'scared',
  'hot',
  'cold',
  'feverish',
  'stupor',
  'languor',
  'depression',
  'handicapped',
  'trauma',
] as const;
export type Face = (typeof FACES)[number];

/** A feeling is shown on its face once it is this strong (0 to 1, as the thinking panel reads it). */
export const SHOW_FEELING_ABOVE = 0.5;

/** The face for each feeling. */
export const FEELING_FACE: Record<DriveName, Face> = {
  hunger: 'hungry',
  tiredness: 'tired',
  boredom: 'bored',
  loneliness: 'lonely',
  distress: 'upset',
  pain: 'sore',
  fear: 'scared',
};

/**
 * The face of each low state (twelfth pass). Anger is "angry"; depression is both boredom and loneliness. None is a
 * colour: each has its own face, body and printed mark in the puppet.
 */
export const LOW_FACE: Record<DriveName, Face> = {
  hunger: 'stupor',
  tiredness: 'languor',
  boredom: 'depression',
  loneliness: 'depression',
  distress: 'angry',
  pain: 'handicapped',
  fear: 'trauma',
};

/**
 * The face a critter shows: asleep first, then the low state it is in (the deepest, the first if they are level), then a
 * fever (H2b), then hot or cold once it is past the comfortable band (H1), then the feeling it plainly has, or content.
 */
export function faceOf(s: SimState, me: Critter): Face {
  const pet = me.pet;
  const acting = pet.phase === 'act' && pet.attention >= 0;
  if (pet.asleep || (acting && VERBS[pet.action] === 'sleep')) return 'asleep';
  let deepest = -1;
  for (let d = 0; d < DRIVES.length; d++) if ((pet.low?.[d] ?? 0) > 0 && (deepest < 0 || pet.low[d] > pet.low[deepest])) deepest = d;
  if (deepest >= 0) return LOW_FACE[DRIVES[deepest]];
  if (feverish(me)) return 'feverish';
  const heat = bodyTrait(me);
  if (heat === HOT) return 'hot';
  if (heat === COLD) return 'cold';
  const f = strongestFeeling(s, me);
  return f && f.strength >= SHOW_FEELING_ABOVE ? FEELING_FACE[f.drive] : 'content';
}

/**
 * The feeling a face shows, if it shows one (C3a, HQ 11/28): content, a feeling's own face, or a low state's (as the
 * feeling it is the low state of; depression is boredom's and loneliness's both, so it reads as either). Asleep, hot, cold
 * and feverish show no feeling: the other is seen sleeping, or hot, as what it is, and those faces are never learned or
 * read.
 */
export function showsFeeling(face: Face): boolean {
  return face === 'content' || DRIVES.some((d) => FEELING_FACE[d] === face || LOW_FACE[d] === face);
}

/**
 * The feeling it is born reading this face as (Rob, 11/28), or -1: a face in `faces.innate` reads as its own feeling, and
 * that feeling's low state as the same.
 */
export function innateReading(me: Critter, face: Face): number {
  for (let d = 0; d < DRIVES.length; d++) {
    if (LOW_FACE[DRIVES[d]] === face && me.genome.faces.innate.includes(FEELING_FACE[DRIVES[d]])) return d;
    if (FEELING_FACE[DRIVES[d]] === face && me.genome.faces.innate.includes(face)) return d;
  }
  return -1;
}

// --- Reading the other's face ---------------------------------------------------------------------------------------

/** The feelings a face can be read as: the seven, then content. */
export const CONTENT = DRIVES.length;
export const READINGS = DRIVES.length + 1;

/** Counts for one face, or over all faces: moments seen (n), and moments with each reading felt (x). */
export interface FaceCount {
  n: number;
  x: number[];
}

/**
 * A critter's table (C3a): the counts for each face it has seen, the counts over all faces, the tick each face was last
 * counted, and its own feelings' levels over the last few seconds (for a rise). Missing: empty, as at birth.
 */
export interface FaceTable {
  seen: Partial<Record<Face, FaceCount>>;
  all: FaceCount;
  at: Partial<Record<Face, number>>;
  /** Its feelings' levels, one row a second, the newest last (`riseSec` + 1 rows at most). */
  past: number[][];
}

const emptyCount = (): FaceCount => ({ n: 0, x: new Array<number>(READINGS).fill(0) });

/** Which readings it feels strongly now: each of the seven at `strongAbove` or more, else content alone. */
export function strongNow(s: SimState, me: Critter): number[] {
  const out: number[] = [];
  for (let d = 0; d < DRIVES.length; d++) if (feelStrength(s, me, d) >= me.genome.faces.strongAbove) out.push(d);
  return out.length > 0 ? out : [CONTENT];
}

/** The lift of a face for a reading: how much more often it felt that with this face than with any face. */
export function liftOf(t: FaceTable, face: Face, r: number): number {
  const c = t.seen[face];
  if (!c || !(c.n > 0) || !(t.all.n > 0) || !(t.all.x[r] > 0)) return 0;
  return c.x[r] / c.n / (t.all.x[r] / t.all.n);
}

/** The feeling it reads this face as (index into the seven, or `CONTENT`), or -1 if it can't read it yet. */
export function readFace(me: Critter, face: Face): number {
  const born = innateReading(me, face);
  if (born >= 0) return born;
  const t = me.social.faces;
  const c = t?.seen[face];
  const g = me.genome.faces;
  if (!t || !c || c.n < g.minSeen || !showsFeeling(face)) return -1;
  let best = -1;
  let bestLift = 0;
  let tie = false;
  for (let r = 0; r < READINGS; r++) {
    if (c.x[r] < g.minBoth) continue;
    const lift = liftOf(t, face, r);
    if (lift > bestLift) {
      best = r;
      bestLift = lift;
      tie = false;
    } else if (best >= 0 && lift === bestLift) tie = true;
  }
  return best >= 0 && !tie && bestLift >= g.liftAbove ? best : -1;
}

/** The faces it is born reading or has counted (in `FACES` order), with what it reads each as (-1: not yet). For the card. */
export function facesKnown(me: Critter): { face: Face; reads: number }[] {
  const t = me.social.faces;
  return FACES.filter((f) => innateReading(me, f) >= 0 || t?.seen[f]).map((face) => ({ face, reads: readFace(me, face) }));
}

/** Can it see the other's face now? Awake, the other alive, in sight and within hearing. */
export function seesFace(s: SimState, me: Critter, other: Critter): boolean {
  return !me.pet.asleep && !me.pet.dead && !other.pet.dead && inSight(s, me, other.pet) && apart(me.pet, other.pet) <= me.genome.social.hearRange;
}

function tableOf(me: Critter): FaceTable {
  return (me.social.faces ??= { seen: {}, all: emptyCount(), at: {}, past: [] });
}

/** Add `w` moments of seeing this face with these readings felt, to the face and to the totals. */
function count(t: FaceTable, face: Face, felt: { r: number; w: number }[], moments: number): void {
  const c = (t.seen[face] ??= emptyCount());
  c.n += moments;
  t.all.n += moments;
  for (const { r, w } of felt) {
    c.x[r] += w;
    t.all.x[r] += w;
  }
}

/** Did its own feeling rise by `riseBy` or more within the last `riseSec`? (Content never rises.) */
function rose(t: FaceTable, me: Critter, r: number): boolean {
  if (r === CONTENT) return false;
  const now = me.chem.drives[r];
  return t.past.some((row) => now - row[r] >= me.genome.faces.riseBy);
}

/** What the other said this tick, as feelings the watcher hears in it: its cries, and words it knows as feelings. */
function heardFeelings(me: Critter, other: Critter, ev: readonly SimEvent[], tick: number): number[] {
  const out: number[] = [];
  for (const e of ev) {
    if (e.who !== other.id || e.tick !== tick) continue;
    if (e.type === 'yelped') {
      const kind = YELPS.indexOf(e.kind);
      if (kind === HURT) out.push(DRIVES.indexOf('pain'));
      else if (kind === DELIGHTED) out.push(CONTENT);
    } else if (e.type === 'said') {
      for (const { unit } of unitsOfCased(me, e.text)) {
        const w = me.lang.words.find((x) => x.text === unit);
        const m = w && w.known ? meaningOf(w) : null;
        if (m && m.kind === 'feel') out.push(m.index);
        else if (m && m.kind === 'yelp' && m.index === DELIGHTED) out.push(CONTENT);
      }
    }
  }
  return out;
}

/** Once a second: every count fades (halving every `fadeHalfLifeSec`), and its feelings' levels are kept for a rise. */
function eachSecond(me: Critter): void {
  const t = me.social.faces;
  if (!t) return;
  const g = me.genome.faces;
  if (g.fadeHalfLifeSec > 0) {
    const keep = Math.pow(0.5, 1 / g.fadeHalfLifeSec);
    const fade = (c: FaceCount): void => {
      c.n *= keep;
      for (let r = 0; r < READINGS; r++) c.x[r] *= keep;
    };
    fade(t.all);
    for (const f of FACES) if (t.seen[f]) fade(t.seen[f]!);
  }
  t.past.push([...me.chem.drives]);
  while (t.past.length > Math.max(1, Math.round(g.riseSec)) + 1) t.past.shift();
}

/**
 * The end of a tick, with two critters (C3a): each that sees the other's face counts the moment, and what the other
 * cried or said this tick. After the talk, so this tick's words are in `ev`. (`faces.learn` 0: nothing is counted.)
 */
export function tickFaces(s: SimState, ev: SimEvent[]): void {
  const alive = living(s);
  if (alive.length < 2) return;
  const second = s.tick % TICK_HZ === 0;
  for (const me of alive) {
    const g = me.genome.faces;
    if (!(g.learn > 0)) continue;
    const other = otherOf(s, me);
    const sees = !!other && seesFace(s, me, other);
    // (Its levels are kept from the first moment it could see the other: a table starts then.)
    if (second && (sees || me.social.faces)) { tableOf(me); eachSecond(me); }
    if (!other || !sees) continue;
    const face = faceOf(s, other);
    // (Only a face that shows a feeling is learned: asleep, hot, cold and feverish are seen as what they are.)
    if (!showsFeeling(face)) continue;
    const t = tableOf(me);
    const last = t.at[face] ?? -1;
    const moment = last < 0 || s.tick - last >= secToTicks(g.everySec);
    // (The innate faces are never counted: C3b's moments still come at them.)
    const innate = innateReading(me, face) >= 0;
    if (moment) t.at[face] = s.tick;
    if (!innate) {
      if (moment) count(t, face, strongNow(s, me).map((r) => ({ r, w: rose(t, me, r) ? 2 : 1 })), 1);
      for (const r of heardFeelings(me, other, ev, s.tick)) count(t, face, [{ r, w: g.cryWeight }], g.cryWeight);
    }
    // (C3b: at the moment it reads it, it catches a little of it, and a face that needs it catches its eye: helping.ts.
    // After the counting, so the moment counts what it felt before it caught anything.)
    if (moment) readMoment(s, me, other, face, ev);
  }
}

/** A saved table is sound: known faces, counts that are finite and not below 0, and rows of levels. */
export function validFaceTable(t: unknown): boolean {
  if (t === undefined) return true;
  if (!t || typeof t !== 'object' || Array.isArray(t)) return false;
  const { seen, all, at, past } = t as FaceTable;
  const num = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  const countOk = (c: unknown): boolean => !!c && typeof c === 'object' && num((c as FaceCount).n) && Array.isArray((c as FaceCount).x) && (c as FaceCount).x.length === READINGS && (c as FaceCount).x.every(num);
  const faceKeys = (o: unknown): boolean => !!o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).every((k) => (FACES as readonly string[]).includes(k));
  return (
    faceKeys(seen) &&
    Object.values(seen).every(countOk) &&
    countOk(all) &&
    faceKeys(at) &&
    Object.values(at).every((v) => Number.isInteger(v) && (v as number) >= -1) &&
    Array.isArray(past) &&
    past.every((row) => Array.isArray(row) && row.length === DRIVES.length && row.every(num))
  );
}
