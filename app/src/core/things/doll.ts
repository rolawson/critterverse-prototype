// The doll: is it within reach, its squeak, and a sudden noise making the pet stop and turn to look.

import { apart } from '../place.ts';
import { fadeResponsible } from '../brain.ts';
import { applyDriveChanges } from '../chemistry.ts';
import { nearbyChanges } from '../overrides.ts';
import { felt } from '../mind.ts';
import { pendingLive } from '../language.ts';
import type { Critter, SimEvent, SimState, WorldObject } from '../types.ts';
import { VERBS } from '../types.ts';
import { DOLL_SQUEAK, HIGH_SHELF } from '../world.ts';
import { beginAction } from '../action.ts';
import { FEAR, secToTicks } from '../base.ts';
import { scheduleRedecide } from '../critters.ts';
import { blameThing } from '../caution.ts';
import { frightWakes, wakeUp } from '../sleep.ts';
import { getUsedTo, usedTo } from '../used.ts';
import { onHighFloor } from '../room.ts';

/** Is the doll within its reach (on the floor or the low shelf, or in its paws: not up on the platform or the high shelf)? */
export function dollBeside(s: SimState, me: Critter): boolean {
  // (HH: up on a high floor with an area, the Hearth's deck, a doll up there with it; on the ground, not one up there.)
  if (onHighFloor(s, me)) return s.objects.some((o) => o.kind === 'doll' && o.present && o.on === HIGH_SHELF && apart(o, me.pet) <= me.genome.body.reach);
  return s.objects.some((o) => o.kind === 'doll' && o.present && o.on < 0 && o.on !== HIGH_SHELF && apart(o, me.pet) <= me.genome.body.reach);
}

/**
 * The doll squeaks: the player squeezed it, or the pet pushed or hit it. The noise frightens it, less each time it
 * hears it (it gets used to it); it eases loneliness a little; it catches the eye for a few seconds; and from the
 * first squeak on, the doll is a comfort to cuddle and hold. Asleep, the noise wakes it.
 */
export function squeak(s: SimState, me: Critter, ev: SimEvent[], by: 'you' | 'it'): void {
  const w = me.genome.world;
  const pet = me.pet;
  // (Each squeak frightens it less, but it forgets that in time: since 11/21 by the mind's one rule, mind.ts.)
  const heard = felt(me.genome, nearbyChanges('squeak', { fear: w.squeakFright, loneliness: -w.squeakComfort, tiredness: -w.squeakWakes, distress: -w.squeakCalm }), usedTo(me, DOLL_SQUEAK));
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
  const noisy = s.objects.find((o) => o.kind === 'doll' && o.present);
  if (noisy && fright > 0) blameThing(me, noisy.id);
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
