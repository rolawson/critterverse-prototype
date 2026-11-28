// TP (Rob, 11/24): "reduce multiple critters doing the exact same thing at the same time, especially when that means
// competing for objects like food". What the other critter is using, or is nearer to on its way there, pulls less.

import { apart } from './place.ts';
import { scheduleRedecide, living } from './critters.ts';
import { otherOf } from './others.ts';
import { objectOfClass } from './room.ts';
import { spokenTo } from './gesture.ts';
import { affordanceFor } from './things/affordance.ts';
import type { Critter, SimState, VerbName, WorldObject } from './types.ts';
import { VERBS } from './types.ts';
import { SHARED, VERB_DEFS } from './world.ts';

/** Is this critter at this thing, or on its way to it: touching it, holding it, on it or walking over? */
function at(s: SimState, c: Critter, o: WorldObject): 'there' | 'coming' | null {
  if (c.pet.holding === o.id || c.pet.perch === o.id) return 'there';
  if (c.pet.attention < 0 || objectOfClass(s, c, c.pet.attention)?.id !== o.id) return null;
  if (c.pet.asleep) return VERBS[c.pet.action] === 'sleep' && affordanceFor(s, c, 'sleep', o)?.onIt ? 'there' : null;
  const verb = VERBS[c.pet.action] as VerbName;
  if (c.pet.phase === 'approach' || verb === 'come') return 'coming';
  return VERB_DEFS[verb].needsContact || affordanceFor(s, c, verb, o)?.onIt ? 'there' : null;
}

/** Has the other critter got this thing: is it using it, or nearer to it on its way there? (Never both of them.) */
export function takenByOther(s: SimState, me: Critter, o: WorldObject): boolean {
  if (SHARED.includes(o.kind)) return false;
  const other = otherOf(s, me);
  if (!other) return false;
  const theirs = at(s, other, o);
  if (!theirs || at(s, me, o) === 'there') return false;
  if (theirs === 'there') return true;
  const mine = apart(o, me.pet);
  const far = apart(o, other.pet);
  return far < mine || (far === mine && other.id < me.id);
}

/**
 * How much it leaves what the other has got alone just now, 0 (not at all) to 1. Not if you told it. In full while it wants
 * for little; less as its strongest feeling rises, and not at all once that is at `takenDesperate`: a hungry one competes.
 */
export function leavesTaken(s: SimState, me: Critter, o: WorldObject): number {
  if (!takenByOther(s, me, o) || spokenTo(s, me, o.cls)) return 0;
  const g = me.genome.social;
  const worst = Math.max(...me.chem.drives);
  return Math.max(0, Math.min(1, (g.takenDesperate - worst) / Math.max(0.01, g.takenDesperate - g.takenCalm)));
}

/** It set off for a thing: another critter walking to the same one from further off thinks again. */
export function setOff(s: SimState, me: Critter): void {
  if (me.pet.attention < 0) return;
  const o = objectOfClass(s, me, me.pet.attention);
  if (!o || o.kind === 'critter') return;
  for (const c of living(s)) {
    if (c === me || c.pet.asleep || c.pet.phase !== 'approach' || c.pet.attention < 0) continue;
    if (objectOfClass(s, c, c.pet.attention)?.id === o.id && leavesTaken(s, c, o) > 0) scheduleRedecide(s, c, c.genome.brain.reactionSec);
  }
}
