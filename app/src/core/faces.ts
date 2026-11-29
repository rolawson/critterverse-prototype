// Faces (C3a, 11/28: MC7, MC10, MC11). Which face a critter shows, and how the other learns to read it.
//
// What shows. The face a critter shows is a rule, not a drawing: `faceOf` picks it, and both pages draw what it picks
// (the flat page's `poseFor`, which the 3D page poses its critters by too). It is the choice the page made before C3a,
// moved here unchanged: asleep, then the deepest low state, then a fever, then hot or cold, then the feeling it plainly
// has (`SHOW_FEELING_ABOVE`), else content.
//
// Reading the other. "Critters should not read other critters' minds" (MC7): a critter knows how the other feels only
// from its face and what it says, and it learns what a face means from its own feelings (MC11, Rob 11/28: "faces are
// learned, not known"). Each critter keeps a table from each face it has seen to the seven feelings and content, empty at
// birth. While it is awake and the other is in sight and within hearing (`social.hearRange`):
//
// - A shared moment: one of its own seven feelings is at `faces.strongAbove` or more while the other shows a face. That
//   face's link to that feeling moves `faces.step` of the way to 1. Its own calm teaches nothing (HQ, 11/28): content is
//   learned only from what the other says.
// - What the other says while it shows a face: a cry (hurt is sore, delighted is content), or a word the watcher itself
//   knows as a feeling ("hungry") or as the delighted cry (content), as the watcher hears them. The same step.
// - At most once a moment: each face-and-feeling link moves at most once every `faces.everySec`.
// - Every link fades toward 0, halving every `faces.fadeHalfLifeSec`, so one that isn't repeated goes.
// - It reads a face as a feeling once that link is past `faces.readAbove` and the strongest for that face.
//
// Reading changes nothing yet (C3a): no feeling, choice or random draw reads the table. Catching and comforting are
// C3b. No random numbers are drawn here, and with one critter nothing here runs.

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

// --- Reading the other's face ---------------------------------------------------------------------------------------

/** The feelings a face can be read as: the seven, then content. */
export const CONTENT = DRIVES.length;
export const READINGS = DRIVES.length + 1;

/** One face in a critter's table: its link to each reading (0 to 1), and the tick each last moved (-1 never). */
export interface FaceLinks {
  links: number[];
  at: number[];
}

/** A critter's table from face to feeling. Missing: empty, as at birth (and in a save from before C3a). */
export type FaceTable = Partial<Record<Face, FaceLinks>>;

/** How strongly it feels each reading now: its seven feelings, and content (none of them past the middle of the way). */
export function readingsNow(s: SimState, me: Critter): number[] {
  const out = DRIVES.map((_, d) => feelStrength(s, me, d));
  out.push(1 - Math.max(0, ...out));
  return out;
}

/** The feeling it reads this face as (index into the seven, or `CONTENT`), or -1 if it can't read it yet. */
export function readFace(me: Critter, face: Face): number {
  const row = me.social.faces?.[face];
  if (!row) return -1;
  let best = -1;
  let tie = false;
  for (let r = 0; r < READINGS; r++) {
    const v = row.links[r] ?? 0;
    if (best < 0 || v > row.links[best]) {
      best = r;
      tie = false;
    } else if (v === row.links[best]) tie = true;
  }
  return best >= 0 && !tie && row.links[best] > me.genome.faces.readAbove ? best : -1;
}

/** The faces it has a link for (in `FACES` order), with what it reads each as (-1: not yet). For the card. */
export function facesKnown(me: Critter): { face: Face; reads: number }[] {
  const t = me.social.faces;
  if (!t) return [];
  return FACES.filter((f) => t[f]).map((face) => ({ face, reads: readFace(me, face) }));
}

/** Can it see the other's face now? Awake, the other alive, in sight and within hearing. */
export function seesFace(s: SimState, me: Critter, other: Critter): boolean {
  return !me.pet.asleep && !me.pet.dead && !other.pet.dead && inSight(s, me, other.pet) && apart(me.pet, other.pet) <= me.genome.social.hearRange;
}

/** The face's link to a reading moves a step of the way to 1, at most once every `everySec`. */
function lean(s: SimState, me: Critter, face: Face, reading: number): void {
  const g = me.genome.faces;
  if (!(g.step > 0)) return;
  const table = (me.social.faces ??= {});
  const row = (table[face] ??= { links: new Array<number>(READINGS).fill(0), at: new Array<number>(READINGS).fill(-1) });
  if (row.at[reading] >= 0 && s.tick - row.at[reading] < secToTicks(g.everySec)) return;
  row.links[reading] += g.step * (1 - row.links[reading]);
  row.at[reading] = s.tick;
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

/** Links fade toward 0, once a second: halving every `fadeHalfLifeSec`. */
function fade(me: Critter): void {
  const t = me.social.faces;
  const half = me.genome.faces.fadeHalfLifeSec;
  if (!t || !(half > 0)) return;
  const keep = Math.pow(0.5, 1 / half);
  for (const f of FACES) {
    const row = t[f];
    if (row) for (let r = 0; r < READINGS; r++) row.links[r] *= keep;
  }
}

/**
 * The end of a tick, with two critters (C3a): each that sees the other's face learns from the moment, and from what the
 * other cried or said this tick. After the talk, so this tick's words are in `ev`.
 */
export function tickFaces(s: SimState, ev: readonly SimEvent[]): void {
  const alive = living(s);
  if (alive.length < 2) return;
  const second = s.tick % TICK_HZ === 0;
  for (const me of alive) {
    if (second) fade(me);
    const other = otherOf(s, me);
    if (!other || !seesFace(s, me, other)) continue;
    const g = me.genome.faces;
    const face = faceOf(s, other);
    const feel = readingsNow(s, me);
    // (Its own calm teaches nothing: content is learned only from what the other says. HQ, 11/28.)
    for (let r = 0; r < CONTENT; r++) if (feel[r] >= g.strongAbove) lean(s, me, face, r);
    for (const r of heardFeelings(me, other, ev, s.tick)) lean(s, me, face, r);
  }
}

/** A saved table is sound: known faces, each with a link (0 to 1) and a tick for every reading. */
export function validFaceTable(t: unknown): boolean {
  if (t === undefined) return true;
  if (!t || typeof t !== 'object' || Array.isArray(t)) return false;
  return Object.entries(t as Record<string, unknown>).every(([face, row]) => {
    if (!(FACES as readonly string[]).includes(face) || !row || typeof row !== 'object') return false;
    const { links, at } = row as FaceLinks;
    return (
      Array.isArray(links) &&
      Array.isArray(at) &&
      links.length === READINGS &&
      at.length === READINGS &&
      links.every((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1) &&
      at.every((v) => Number.isInteger(v) && v >= -1)
    );
  });
}
