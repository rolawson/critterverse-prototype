// LK: affinity, liking that is earned, and what it does (Rob, 11/25: "they follow each other endlessly whatever their
// liking"; one that dislikes the other "shouldn't follow it, but leave, push or hit it in a foul mood"; should it be
// jealous, and should others tire them after a while?). How much it likes the other is one number (others.ts); this is
// what moves it beyond being close, and what it does: company wearing thin, walking away from one it doesn't like,
// jealousy, the other catching its eye less as it gets to know it, and bodies easing apart.
//
// The numbers are in the genome (`social`), HQ's defaults for Rob to check.

import { applyDriveChanges, fadePerTick } from './chemistry.ts';
import { walkAway, wary } from './caution.ts';
import { freshness } from './mind.ts';
import { BODY_ID, bodyOf, closeTo, coolTo, otherOf, warmTo } from './others.ts';
import { apart, depthOf, toward } from './place.ts';
import { clampDepth, clampRoom, objectOfClass, roomDepth } from './room.ts';
import { inSight } from './sight.ts';
import { affordanceFor } from './things/affordance.ts';
import { getUsedTo, usedTo } from './used.ts';
import type { Critter, SimEvent, SimState, VerbName } from './types.ts';
import { CLASSES, DRIVES, TICK_HZ, VERBS } from './types.ts';
import { FLOOR, VERB_DEFS } from './world.ts';

const UPSET = DRIVES.indexOf('distress');

/** What it is used to: the other critter setting off, each time it sees it. */
export const OTHER_MOVING = 'the other critter moving';

/** What it is used to: the other taking what it was going for. */
const JEALOUS = 'the other critter took it';

/** How upset it is, 0 to 1. */
export function upsetOf(me: Critter): number {
  return me.chem.drives[UPSET];
}

/** Does it dislike the other: liking under `social.avoidBelow`? */
export function dislikes(me: Critter): boolean {
  return me.social.affinity < me.genome.social.avoidBelow;
}

// --- Company wearing thin -------------------------------------------------------------------------------------------

/** How worn its company is: the time close added up, over how long company lasts for it (longer the more it likes it). */
export function companyWear(me: Critter): number {
  const g = me.genome.social;
  const lasts = g.companyLastsSec * (1 + g.likedLasts * me.social.affinity);
  return lasts > 0 ? (me.social.company ?? 0) / lasts : 0;
}

/** How much company still keeps its loneliness from building up: all of it until it wears, then less, to none. */
export function companyEases(me: Critter): number {
  return Math.max(0, Math.min(1, 2 - companyWear(me)));
}

/** How tired of the other's company it is: 0 until company has worn, then more, to 1. */
export function fedUp(me: Critter): number {
  return Math.max(0, Math.min(1, companyWear(me) - 1));
}

/** A tick of company: close by and awake, it adds up; apart, it halves every `companyRestSec`. */
function tickCompany(me: Critter, close: boolean): void {
  const g = me.genome.social;
  const was = me.social.company ?? 0;
  const now = close && !me.pet.asleep ? was + 1 / TICK_HZ : was * fadePerTick(g.companyRestSec);
  me.social.company = now < 1e-3 ? 0 : now;
}

// --- Good moments: playing or resting side by side ------------------------------------------------------------------

const PLAY: readonly VerbName[] = ['push', 'hit', 'jump', 'grab', 'carry', 'throw', 'look'];

/** Resting or asleep. */
function resting(c: Critter): boolean {
  return c.pet.asleep || (c.pet.phase === 'act' && VERBS[c.pet.action] === 'rest');
}

/** Busy at a thing (not the other critter, and not eating): playing. */
function playing(c: Critter): boolean {
  return !c.pet.asleep && c.pet.phase === 'act' && PLAY.includes(VERBS[c.pet.action] as VerbName) && CLASSES[c.pet.attention] !== 'critter' && c.pet.attention >= 0;
}

// --- The other moving catches its eye less as it gets to know it ----------------------------------------------------

/** How much the other's moving still catches its eye: less each time it has seen it set off lately. */
export function movingCatch(me: Critter): number {
  return freshness(me.genome, usedTo(me, OTHER_MOVING));
}

/** Is the other walking (as its body shows it)? */
function walking(other: Critter): boolean {
  return bodyOf(other).vx !== 0;
}

// --- Walking away from one it doesn't like ---------------------------------------------------------------------------

/**
 * Is the other too close for one it doesn't like: within `avoidNear` of it on the same level, or coming over to it, or to
 * a thing within `avoidNear` of it, from further off than that?
 */
function comingAt(s: SimState, me: Critter, other: Critter): boolean {
  if (other.pet.perch !== me.pet.perch) return false;
  const near = me.genome.social.avoidNear;
  if (apart(other.pet, me.pet) <= near) return true;
  if (other.pet.phase !== 'approach' || !walking(other) || other.pet.attention < 0) return false;
  if (CLASSES[other.pet.attention] === 'critter') return true;
  const goal = objectOfClass(s, other, other.pet.attention);
  return !!goal && apart(goal, me.pet) <= near && apart(other.pet, me.pet) > near;
}

// --- Bodies apart ----------------------------------------------------------------------------------------------------

/**
 * Standing nearer than `spaceApart` to the other on the floor, it eases away a little (LK, was SP): never while walking
 * over to something (the walk, and in the roaming room `steer`, handle that), asleep, on something it is lying or
 * bouncing on, or out of reach of what it is doing.
 */
function easeApart(s: SimState, me: Critter, other: Critter): void {
  const g = me.genome.social;
  const pet = me.pet;
  if (!(g.spacePerSec > 0) || pet.asleep || pet.phase === 'approach' || pet.perch !== FLOOR || other.pet.perch !== FLOOR) return;
  const d = apart(pet, other.pet);
  if (d >= g.spaceApart) return;
  const away = d > 0 ? toward(other.pet, pet) : { x: me.id < other.id ? -1 : 1, z: 0 };
  const by = g.spacePerSec / TICK_HZ;
  const x = clampRoom(s, pet.x + away.x * by);
  const z = pet.z === undefined || !(roomDepth(s) > 0) ? undefined : clampDepth(s, depthOf(pet) + away.z * by);
  // (Not off what it is doing: out of reach of a thing it touches, or off a thing it is on.)
  if (pet.phase === 'act' && pet.attention >= 0) {
    const obj = objectOfClass(s, me, pet.attention);
    const verb = VERBS[pet.action] as VerbName;
    if (obj && affordanceFor(s, me, verb, obj)?.onIt) return;
    if (obj && VERB_DEFS[verb].needsContact && apart(z === undefined ? { x } : { x, z }, obj) > Math.max(me.genome.body.reach, apart(pet, obj))) return;
  }
  pet.x = x;
  if (z !== undefined) pet.z = z;
}

/**
 * A tick of what LK adds to company (from `tickSocial`, after its affinity has risen or faded): company adding up and
 * wearing thin, liking from playing or resting side by side, the other's moving getting familiar, walking away from one
 * it doesn't like as it comes close, and bodies easing apart.
 */
export function tickAffinityRules(s: SimState, me: Critter, other: Critter, ev: SimEvent[]): void {
  const g = me.genome.social;
  const close = closeTo(me, other);
  tickCompany(me, close);
  // (Each time it sees the other set off, it is a little more used to it.)
  const moving = walking(other);
  if (moving && !me.social.sawMoving && !me.pet.asleep && inSight(s, me, other.pet)) getUsedTo(me, OTHER_MOVING, g.moveWears);
  me.social.sawMoving = moving;
  if (!close) return;
  if ((resting(me) && resting(other)) || (playing(me) && playing(other))) warmTo(me, g.sideBySidePerSec / TICK_HZ);
  // (Not while a need is pressing, at TP's `takenDesperate`: a hungry one stays and competes. Nor while it is on its way to
  // a thing, or busy at one, touching it: it keeps on. It walks away from where it is idling, looking or lying about.)
  const onTo = me.pet.attention >= 0 && CLASSES[me.pet.attention] !== 'critter';
  const busy = onTo && (me.pet.phase === 'approach' || (me.pet.phase === 'act' && VERB_DEFS[VERBS[me.pet.action] as VerbName].needsContact));
  const pressing = busy || Math.max(...me.chem.drives) >= g.takenDesperate;
  if (dislikes(me) && !pressing && !me.pet.asleep && me.pet.perch === FLOOR && !wary(me) && g.avoidSec > 0 && comingAt(s, me, other)) walkAway(s, me, BODY_ID + other.id, g.avoidSec, ev);
  easeApart(s, me, other);
}

/**
 * Jealous (LK): the other took (picked up or ate) what it was going for, or had just been holding or touching. Upset rises
 * `jealousUpset` times how little it likes the other, and it likes it `takenDrop` less. After every critter has acted this
 * tick, so the other's doing is in `ev` whichever of the two went first.
 */
export function tickJealous(s: SimState, me: Critter, ev: SimEvent[]): void {
  const other = otherOf(s, me);
  if (!other || me.pet.asleep) return;
  const g = me.genome.social;
  for (const e of ev) {
    if (e.type !== 'effect' || e.who !== other.id || !(e.verb === 'grab' || e.verb === 'eat' || e.verb === 'carry') || e.target === 'critter') continue;
    const cls = CLASSES.indexOf(e.target);
    // (Going for it: walking over to it, or at it doing something that touches it. Only looking at it isn't.)
    const verb = VERBS[me.pet.action] as VerbName;
    const goingFor = me.pet.attention === cls && (me.pet.phase === 'approach' || (me.pet.phase === 'act' && VERB_DEFS[verb].needsContact));
    const acted = me.pet.actedOnThing;
    const hadIt = acted.id >= 0 && acted.id < BODY_ID && s.tick - acted.tick <= Math.round(me.genome.caution.blameSec * TICK_HZ) && s.objects.find((o) => o.id === acted.id)?.cls === cls;
    if (!goingFor && !hadIt) continue;
    // (Again and again, it minds less: the mind's one rule, so a loaf eaten bite by bite isn't a new grudge each bite.)
    const fresh = freshness(me.genome, usedTo(me, JEALOUS));
    getUsedTo(me, JEALOUS);
    coolTo(me, g.takenDrop * fresh);
    const upset = g.jealousUpset * (1 - me.social.affinity) * fresh;
    if (upset > 0) applyDriveChanges(s, me, { distress: upset }, 1, 'the other critter took it', ev);
    return;
  }
}

/** It came to the other: a good moment, a little. (A nuzzle is `meetRise`, in pair.ts.) */
export function cameTo(me: Critter): void {
  warmTo(me, me.genome.social.comeRise);
}
