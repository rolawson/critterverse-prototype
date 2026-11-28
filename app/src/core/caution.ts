// Caution (CN; Rob, 11/24: adrenaline and wariness as "a single 'thing', Caution"). A sudden hurt or fright makes it move
// away from what caused it, a bit faster, for a few seconds (the jolt). For a while after, fading, it looks at that thing
// less, acts on it less, keeps back from it and is slower to climb back to the high place it fell or came down from.
//
// It fires on the rise, never on the level staying high: scared doesn't fade by itself, so a rule on the level would have
// it flee for ever. A pat ends it. The same source again and again wears thin (used.ts). A real need that the thing eases
// wins over the fade, and so does being asked. It teaches nothing (reinforce, spreadPain and spreadPunishment are as they
// were), draws no random numbers, and while there is none it changes nothing.
//
// The numbers are in the genome (`caution`), all HQ's defaults for Rob to check.

import { LEAVE } from './base.ts';
import { spokenTo } from './gesture.ts';
import { freshness } from './mind.ts';
import type { Spot } from './place.ts';
import { apart, depthOf, spotOf } from './place.ts';
import { surfaceOf } from './room.ts';
import { getUsedTo, usedTo } from './used.ts';
import type { Critter, SimState, VerbName, WorldObject } from './types.ts';
import { CLASSES, DRIVES, TICK_HZ, VERBS } from './types.ts';
import { FLOOR, HIGH_SHELF, LADDER, LOW_SHELF, VERB_DEFS } from './world.ts';
import { affordanceFor } from './things/affordance.ts';
import { scheduleRedecide } from './critters.ts';
import { BODY_ID, bodyOf, otherOf } from './others.ts';
import { letGo } from './movement.ts';
import type { SimEvent } from './types.ts';

/** A rise fades from the sum by half this often: about a second's worth counts together. */
const JOLT_HALF_SEC = 0.5;

/** This tick's rise in scared or sore comes from this thing: not from what it was acting on. */
export function blameThing(me: Critter, id: number): void {
  me.pet.blame = { thing: id, place: FLOOR };
}

/** It fell from this high place: a jolt of any size counts, and the place is what it came from. */
export function blamePlace(me: Critter, perch: number): void {
  me.pet.blame = { thing: -1, place: placeOf(perch) };
}

/** It came down off a high place (by choice or not): it is wary of it, with no jolt. */
export function cameDownFrom(me: Critter, perch: number): void {
  const c = me.genome.caution;
  if (!(c.lastsSec > 0) || wary(me)) return;
  // (No jolt: it starts where the jolt would have ended. Shown on the scared bar, heights being the matter.)
  start(me, { thing: -1, place: placeOf(perch), ...spotOf(me.pet) }, 1, true, false, false);
}

/** The ladder is the high shelf's. */
const placeOf = (perch: number): number => (perch === LADDER ? HIGH_SHELF : perch);

const ticksOf = (sec: number): number => Math.max(1, Math.round(sec * TICK_HZ));

interface Source {
  thing: number;
  place: number;
  x: number;
  /** RR: the spot's depth, in a room with depth. */
  z?: number;
}

function start(me: Critter, from: Source, strength: number, fear: boolean, pain: boolean, jolt: boolean, lastsSec = me.genome.caution.lastsSec): void {
  const c = me.genome.caution;
  const total = Math.max(1, Math.round(ticksOf(lastsSec) * strength));
  const flee = jolt ? Math.round(ticksOf(c.fleeSec) * strength) : 0;
  me.pet.caution = { ...from, left: jolt ? total : Math.max(1, total - ticksOf(c.fleeSec)), total, flee, fear, pain };
}

/**
 * A Wag at this thing (WG; Rob, 11/24: "Yes, back away"): it backs off and then keeps away, as after a jolt, with no hurt or
 * fright in it. By the object, so whatever state the thing is in. It never wears thin: it is you telling it, not a surprise.
 * (Neither sore nor scared: that is how a Caution from a Wag is told from the rest. Shown on the scared bar.)
 */
export function toldOff(s: SimState, me: Critter, id: number, ev: SimEvent[]): void {
  const c = me.genome.caution;
  if (!(c.lastsSec > 0) || !(c.toldSec > 0) || me.pet.asleep) return;
  start(me, { thing: id, place: FLOOR, ...spotOf(me.pet) }, 1, false, false, true, c.toldSec);
  if (me.pet.holding === id) letGo(s, me, ev);
}

/**
 * It walks away from the other critter, one it doesn't like, coming close (LK): it moves away for `sec`, as in a jolt, with
 * no hurt or fright in it, and then it's over (no wary fade). Shown on the scared bar, as a Wag's is.
 */
export function walkAway(s: SimState, me: Critter, id: number, sec: number, _ev: SimEvent[]): void {
  if (!(me.genome.caution.lastsSec > 0) || me.pet.asleep) return;
  const t = ticksOf(sec);
  me.pet.caution = { thing: id, place: FLOOR, ...spotOf(me.pet), left: t, total: t, flee: t, fear: false, pain: false };
  scheduleRedecide(s, me, 1 / TICK_HZ);
}

/** None: nothing left of it. (Never null: a save is plain numbers.) */
export function noCaution(): Critter['pet']['caution'] {
  return { thing: -1, place: FLOOR, x: 0, left: 0, total: 1, flee: 0, fear: false, pain: false };
}

/** Is it wary of anything now? */
export function wary(me: Critter): boolean {
  return me.pet.caution.left > 0;
}

/** A pat, and anything else that should, ends it. */
export function endCaution(me: Critter): void {
  me.pet.caution = noCaution();
  me.pet.jolt = [0, 0];
}

/** Its Caution as the page shows it: seconds left, moving away (the jolt) or only wary, and which bars; null when none. */
export function cautionNow(me: Critter): { secLeft: number; away: boolean; fear: boolean; pain: boolean } | null {
  const c = me.pet.caution;
  return wary(me) && !me.pet.dead ? { secLeft: c.left / TICK_HZ, away: c.flee > 0, fear: c.fear || !c.pain, pain: c.pain } : null;
}

/** Is it in the jolt: the first seconds, moving away? */
export function fleeing(me: Critter): boolean {
  return wary(me) && me.pet.caution.flee > 0 && !waits(me);
}

/** Asleep, or held by a forced look (a squeak you squeezed): its clock waits, and Caution follows. */
function waits(me: Critter): boolean {
  return me.pet.asleep || me.pet.startled;
}

/** Where the source is now (RR: a spot on the floor, with its depth in a room that has one); null if it is gone. */
export function sourceSpot(s: SimState, me: Critter): Spot | null {
  const c = me.pet.caution;
  if (!wary(me)) return null;
  if (c.thing >= 0) {
    const thing = thingById(s, me, c.thing);
    return thing ? spotOf(thing) : null;
  }
  if (c.place !== FLOOR) {
    const place = surfaceOf(s, c.place);
    return place ? spotOf({ x: place.mid, z: place.z }) : null;
  }
  return spotOf(c);
}

function thingById(s: SimState, me: Critter, id: number): WorldObject | null {
  const other = otherOf(s, me);
  const body = other ? bodyOf(other) : null;
  if (body && body.id === id) return body.present ? body : null;
  return s.objects.find((o) => o.id === id && o.present) ?? null;
}

/** What the jolt came from: what the code says, else what it was acting on in the last few seconds, else the spot. */
function sourceFor(s: SimState, me: Critter): Source {
  const b = me.pet.blame;
  const none = { thing: -1, place: FLOOR, ...spotOf(me.pet) };
  if (b.thing >= 0 || b.place !== FLOOR) return { ...none, ...b };
  const acted = me.pet.actedOnThing;
  if (acted.id >= 0 && s.tick - acted.tick <= ticksOf(me.genome.caution.blameSec)) return { ...none, thing: acted.id };
  // (Up high with nothing else to blame: the place.)
  return me.pet.perch !== FLOOR ? { ...none, place: placeOf(me.pet.perch) } : none;
}

const keyOf = (from: Source): string => `caution ${from.thing >= 0 ? `thing ${from.thing}` : from.place !== FLOOR ? `place ${from.place}` : 'spot'}`;

/** A tick of Caution, after everything this tick that could hurt or frighten it. */
export function tickCaution(s: SimState, me: Critter, ev: SimEvent[]): void {
  const pet = me.pet;
  const g = me.genome.caution;
  // What it is acting on, for who to blame.
  if (pet.phase === 'act' && VERB_DEFS[VERBS[pet.action] as VerbName].needsContact && !pet.asleep && pet.attention >= 0) {
    const id = pet.target >= 0 ? pet.target : otherActedOn(s, me);
    if (id >= 0) pet.actedOnThing = { id, tick: s.tick };
  }
  const fade = Math.pow(0.5, 1 / (TICK_HZ * JOLT_HALF_SEC));
  const set = [g.fearJolt, g.painJolt].map((line, i) => {
    const jolt = pet.jolt[i];
    // (Something raised it this tick, and by enough in the last second or so; or pushed it over its low line; or it fell.)
    const rose = (pet.rose & (1 << i)) !== 0;
    const crossed = (pet.rose & (4 << i)) !== 0;
    pet.jolt[i] = jolt * fade < 1e-4 ? 0 : jolt * fade;
    return rose && (jolt >= line || (crossed && jolt >= g.crossJolt) || (pet.blame.place !== FLOOR));
  });
  if ((set[0] || set[1]) && g.lastsSec > 0) jolted(s, me, set[0], set[1], ev);
  pet.blame = { thing: -1, place: FLOOR };
  pet.rose = 0;
  const c = pet.caution;
  if (!wary(me)) return;
  // (Its source gone, eaten or taken away: over.)
  if (sourceSpot(s, me) === null) {
    pet.caution = noCaution();
    return;
  }
  if (waits(me)) return;
  c.left--;
  if (c.flee > 0) c.flee--;
  if (c.left <= 0) pet.caution = noCaution();
}

/** The id of the other critter, if that is what it is acting on; -1 if not. */
function otherActedOn(s: SimState, me: Critter): number {
  if (CLASSES[me.pet.attention] !== 'critter') return -1;
  const other = otherOf(s, me);
  return other ? bodyOf(other).id : -1;
}

function jolted(s: SimState, me: Critter, fear: boolean, pain: boolean, ev: SimEvent[]): void {
  const pet = me.pet;
  const from = sourceFor(s, me);
  const key = keyOf(from);
  const strength = freshness(me.genome, usedTo(me, key));
  const same = wary(me) && keyOf(pet.caution) === key ? pet.caution : null;
  // (One jolt over a few ticks is one jolt: it keeps the one under way and adds the other bar.)
  pet.jolt = [0, 0];
  if (same && same.flee > 0) {
    same.fear ||= fear;
    same.pain ||= pain;
    return;
  }
  getUsedTo(me, key);
  if (strength < me.genome.caution.least) return;
  start(me, from, strength, fear, pain, true);
  // It puts down what frightened it.
  if (from.thing >= 0 && pet.holding === from.thing) letGo(s, me, ev);
  // It drops what it was doing. (Not the forced look at the doll you squeezed, nor sleep: Caution follows those.)
  if (!waits(me) && pet.perch !== LADDER) scheduleRedecide(s, me, 1 / TICK_HZ);
}

/** How strongly the fade counts now: 1 at first, down to 0 as it ends. 0 with none. */
function fadeNow(me: Critter): number {
  return me.pet.caution.left / me.pet.caution.total;
}

/** Is this the thing, or on the high place, it is wary of? */
function ofSource(me: Critter, obj: WorldObject): boolean {
  const c = me.pet.caution;
  if (!wary(me)) return false;
  if (c.thing >= 0) return obj.id === c.thing;
  return c.place !== FLOOR && me.pet.perch === FLOOR && (obj.on === c.place || obj.id === c.place);
}

/** Does this thing ease a need it has badly (a feeling at its low line), done this way? Then the need wins. */
function needs(s: SimState, me: Critter, obj: WorldObject, verb: VerbName): boolean {
  const a = affordanceFor(s, me, verb, obj);
  if (!a) return false;
  return DRIVES.some((d, i) => me.chem.drives[i] >= me.genome.low.above && ((a.drives?.[d] ?? 0) < 0 || (a.drivesPerSec?.[d] ?? 0) < 0));
}

/** How much less it looks at this (taken off its pull on the eye). */
export function waryLook(s: SimState, me: Critter, obj: WorldObject): number {
  if (!wary(me) || !ofSource(me, obj) || spokenTo(s, me, obj.cls)) return 0;
  if (VERBS.some((v) => needs(s, me, obj, v as VerbName))) return 0;
  return me.genome.caution.look * fadeNow(me);
}

/**
 * Wagged off it and still backing away, is this beside it or on the far side of it (WG)? It doesn't go back to the thing, or
 * past it, to get there. (After a hurt or a fright it may: that is Caution as it was.)
 */
function roundIt(s: SimState, me: Critter, obj: WorldObject): boolean {
  const c = me.pet.caution;
  const from = sourceSpot(s, me);
  if (c.fear || c.pain || !fleeing(me) || from === null || me.pet.perch !== FLOOR) return false;
  // (RR: on the far side of it is the half of the floor beyond it, seen from where it stands.)
  const dz = depthOf(from);
  const beyond = (obj.x - from.x) * (me.pet.x - from.x) + (depthOf(obj) - dz) * (depthOf(me.pet) - dz);
  return apart(obj, from) <= me.genome.caution.near || beyond < 0;
}

/** What Caution adds to this action's score: away in the jolt; less with the source, and back from it, in the fade. */
export function waryDo(s: SimState, me: Critter, obj: WorldObject | null, v: number): number {
  if (!wary(me) || me.pet.asleep) return 0;
  const g = me.genome.caution;
  const verb = VERBS[v] as VerbName;
  const asked = !!obj && spokenTo(s, me, obj.cls);
  const from = sourceSpot(s, me);
  const near = from !== null && apart(from, me.pet) <= g.near && sameLevel(s, me);
  if (v === LEAVE) return asked ? 0 : fleeing(me) ? (near || me.pet.perch !== FLOOR ? g.flee : 0) : near ? g.back * fadeNow(me) : 0;
  // (In the jolt, up high, it doesn't come down: it steps back from the edge.)
  if (verb === 'descend') return fleeing(me) ? -g.act : 0;
  if (!obj || asked || !(ofSource(me, obj) || roundIt(s, me, obj))) return 0;
  if (v !== COME_VERB && !VERB_DEFS[verb].needsContact) return 0;
  if (needs(s, me, obj, verb)) return 0;
  return -g.act * (fleeing(me) ? 1 : fadeNow(me));
}
const COME_VERB = VERBS.indexOf('come');

/** Is the source on the level it is on? (A thing on the shelf above it is no reason to run across the floor.) */
function sameLevel(s: SimState, me: Critter): boolean {
  const c = me.pet.caution;
  const on = c.thing >= 0 ? (thingById(s, me, c.thing)?.on ?? FLOOR) : FLOOR;
  if (c.thing >= 0) return on === me.pet.perch || (me.pet.perch === FLOOR && on === LOW_SHELF);
  // (A high place: from the floor under it, keep clear; up on it, the edge is the matter: canDo.)
  return true;
}

/** What it is fleeing on the floor, if it is: the spot to go straight away from (RR). Null if not. */
export function fleeFrom(s: SimState, me: Critter): Spot | null {
  if (!fleeing(me) || me.pet.perch !== FLOOR) return null;
  return sourceSpot(s, me);
}

/** Which way along the room is away from the source, if it is fleeing it on the floor; 0 if not. */
export function awayFrom(s: SimState, me: Critter): number {
  const from = fleeFrom(s, me);
  return from === null ? 0 : me.pet.x >= from.x ? 1 : -1;
}

/** How many times as fast it walks: a bit faster while it flees. */
export function cautionWalk(me: Critter): number {
  return fleeing(me) && me.pet.action === LEAVE ? me.genome.caution.walk : 1;
}

/** May a save name this as a source: one of the room's things, or the other critter? (For load.ts.) */
export function sourceInRoom(s: SimState, id: number): boolean {
  return id === -1 || s.objects.some((o) => o.id === id) || s.critters.some((c) => c.id + BODY_ID === id);
}
