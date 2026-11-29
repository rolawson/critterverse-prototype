// The other critter, as each critter sees it (C1a, MC2).
//
// There are at most two critters in a room, so "the other critter" is one thing, the class 'critter'. It is never one of
// the room's things (`s.objects`): each critter sees the other's body as a thing made fresh from where it is and what it
// is doing, so everything that works on things (catching the eye, walking over, coming to it, nuzzling it) works on the
// other critter too, and nothing in the room has to be kept in step with it. What a critter does to that thing (a nuzzle,
// a swat) is applied to the other critter itself, in sim.ts.
//
// More than two would need it to tell individuals apart, the same problem as "a named frog": not before Stage 4.

import { apart } from './place.ts';
import type { Critter, SimState, WorldObject } from './types.ts';
import { CLASSES, VERBS } from './types.ts';
import { faceCatch } from './helping.ts';

/** The class the other critter is seen as. */
export const CRITTER = CLASSES.indexOf('critter');

/** A critter's body, as a thing, has this id plus the critter's: apart from every id the room's things have. */
export const BODY_ID = 1000;

const WALKING = ['come', 'leave', 'carry'].map((v) => VERBS.indexOf(v as (typeof VERBS)[number]));

/** The other critter in the room, alive, if there is one. */
export function otherOf(s: SimState, me: Critter): Critter | null {
  for (const c of s.critters) if (c !== me && !c.pet.dead) return c;
  return null;
}

/** The critter whose body this thing is, if it is one. */
export function critterOfBody(s: SimState, o: WorldObject | null): Critter | null {
  if (!o || o.kind !== 'critter') return null;
  return s.critters.find((c) => c.id === o.id - BODY_ID) ?? null;
}

/**
 * The other critter's body as a thing: where it is, up on the platform if it is (so it is out of reach from the floor),
 * moving while it walks, and catching the eye for a moment each time it speaks or cries (`voiceCatch`), or, to `seenBy`,
 * each time it reads a face of the other's that needs it (C3b, `faces.helpCatch`).
 */
export function bodyOf(other: Critter, seenBy?: Critter): WorldObject {
  const p = other.pet;
  // (C3b: to a critter that read a face of the other's that needs it, the face catches its eye as a cry does, whichever
  // came last.)
  const face = faceCatch(seenBy);
  const byFace = !!face && face.at > p.lastSpokeAt;
  const walking = p.phase === 'approach' || (p.phase === 'act' && WALKING.includes(p.action));
  return {
    id: BODY_ID + other.id,
    kind: 'critter',
    state: '',
    cls: CRITTER,
    x: p.x,
    vx: walking ? p.facing * other.genome.body.walkSpeed : 0,
    homeX: p.x,
    // (RR: where it is in the room, in a room with depth.)
    ...(p.z !== undefined ? { z: p.z, homeZ: p.z } : {}),
    present: !p.dead,
    returnsAt: -1,
    // (Its level: on the ladder it is on no surface, out of reach of a touch.)
    on: p.perch,
    catchAt: byFace ? face.at : p.lastSpokeAt,
    catchPull: byFace ? face.pull : p.lastSpokeAt >= 0 ? other.genome.social.voiceCatch : 0,
  };
}

/** The thing of a class this critter can perceive right now, if any: one of the room's, or the other critter's body. */
export function thingOfClass(s: SimState, me: Critter, cls: number): WorldObject | null {
  if (cls === CRITTER) {
    const other = otherOf(s, me);
    return other ? bodyOf(other, me) : null;
  }
  // (Two of a class since H2b, the plant's fruit: the one it holds, else the nearest, else the first. With one of a class,
  // as every other thing is, that one. H2b review, 11/21.)
  let best: WorldObject | null = null;
  for (const o of s.objects) {
    if (o.cls !== cls || !o.present) continue;
    if (o.id === me.pet.holding) return o;
    if (!best || apart(o, me.pet) < apart(best, me.pet)) best = o;
  }
  return best;
}

// --- Affinity (MC3) -------------------------------------------------------------------------------------------------
//
// One number each way, 0 to 1: how much this critter likes the other. It starts low (`social.affinityStart`), rises
// while they are close and with each meeting or nuzzle, drops with a swat or a nip from the other, and while they are
// apart a high one fades slowly back to where it started (never below: it doesn't come to dislike a critter it never
// sees). The C2 hooks are `followedOther` and `scoldedByOther`, below: nothing calls them yet.

/** Are they close (within `social.closeRange` steps of each other)? */
export function closeTo(me: Critter, other: Critter): boolean {
  return apart(me.pet, other.pet) <= me.genome.social.closeRange;
}

/** It likes the other more: by `amount` of what is left to 1. */
export function warmTo(me: Critter, amount: number): void {
  me.social.affinity = Math.min(1, me.social.affinity + (1 - me.social.affinity) * Math.max(0, amount));
}

/** It likes the other less, by `amount`, never below 0. */
export function coolTo(me: Critter, amount: number): void {
  me.social.affinity = Math.max(0, me.social.affinity - Math.max(0, amount));
}

/** One tick of affinity: rising while close, fading back toward where it started while apart (`fade`: a tick's share kept). */
export function tickAffinity(me: Critter, close: boolean, fade: number, tickHz: number): void {
  const g = me.genome.social;
  if (close) warmTo(me, g.closePerSec / tickHz);
  else if (me.social.affinity > g.affinityStart) me.social.affinity = g.affinityStart + (me.social.affinity - g.affinityStart) * fade;
}

/**
 * C2 hook: it did what the other critter told it to. Affinity "rises most when it follows the other's instruction"
 * (MC3, Rob): twice a meeting, as a default to tune then. Nothing calls it yet.
 */
export function followedOther(me: Critter): void {
  warmTo(me, 2 * me.genome.social.meetRise);
}

/** C2 hook: the other critter scolded it. It likes it less, as for a swat (MC3, Rob 11/21). Nothing calls it yet. */
export function scoldedByOther(me: Critter): void {
  coolTo(me, me.genome.social.hitDrop);
}

/** C2: a thing hurt it when it touched it. It remembers the kind of thing and how it was (the lit candle), to warn the other. */
export function rememberHurt(me: Critter, o: WorldObject): void {
  const list = (me.social.hurtBy ??= []);
  if (!list.some((h) => h.cls === o.cls && h.state === o.state)) list.push({ cls: o.cls, state: o.state });
}
