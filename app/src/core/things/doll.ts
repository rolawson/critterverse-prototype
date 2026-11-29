// The doll: is it within reach, its squeak, and a sudden noise making the pet stop and turn to look.

import { apart } from '../place.ts';
import { fadeResponsible } from '../brain.ts';
import { nearbyChanges } from '../overrides.ts';
import { pendingLive } from '../language.ts';
import type { Critter, SimEvent, SimState, WorldObject } from '../types.ts';
import { VERBS } from '../types.ts';
import { DOLL_SQUEAK, HIGH_SHELF } from '../world.ts';
import { beginAction } from '../action.ts';
import { FEAR, secToTicks } from '../base.ts';
import { LOUDS, hearLoud, loudNearness } from '../loud.ts';
import { onHighFloor } from '../room.ts';

/** Is the doll within its reach (on the floor or the low shelf, or in its paws: not up on the platform or the high shelf)? */
export function dollBeside(s: SimState, me: Critter): boolean {
  // (HH: up on a high floor with an area, the Hearth's deck, a doll up there with it; on the ground, not one up there.)
  if (onHighFloor(s, me)) return s.objects.some((o) => o.kind === 'doll' && o.present && o.on === HIGH_SHELF && apart(o, me.pet) <= me.genome.body.reach);
  return s.objects.some((o) => o.kind === 'doll' && o.present && o.on < 0 && o.on !== HIGH_SHELF && apart(o, me.pet) <= me.genome.body.reach);
}

/**
 * The doll squeaks: the player squeezed it, or the pet pushed or hit it. GF step B: a loud sound (core/loud.ts,
 * `LOUDS.squeak`), heard as far as its reach and fading with distance (Rob: "affect all critters near it, to varying
 * degrees based on distance"). Very close, it frightens it, less each time (it gets used to it), and wakes a sleeper;
 * nearer, it eases loneliness and upset more, perks it up more and catches its eye more. From the first squeak it hears,
 * the doll is a comfort to cuddle and hold. Out of reach, it hears nothing.
 */
export function squeak(s: SimState, me: Critter, ev: SimEvent[], by: 'you' | 'it'): void {
  const w = me.genome.world;
  const pet = me.pet;
  const doll = s.objects.find((o) => o.kind === 'doll' && o.present);
  if (!doll || !loudNearness(s, me, doll, LOUDS.squeak)) return;
  const full = nearbyChanges('squeak', { fear: w.squeakFright, loneliness: -w.squeakComfort, tiredness: -w.squeakWakes, distress: -w.squeakCalm }) ?? {};
  // Squeezed by the player, the noise is about the doll, not about whatever the pet was doing (Rob, 11/20): it startles
  // and turns to look at the doll, and what it was doing stops counting as the cause. Its own push or hit is
  // different: that fright follows what it did, like the jack's.
  if (by === 'you') startle(s, me, ev, doll);
  const fearBefore = me.chem.drives[FEAR];
  hearLoud(s, me, doll, LOUDS.squeak, DOLL_SQUEAK, full, w.squeakDrawsEye, 'the doll squeaked', ev, 'you');
  pet.squeaksHeard++;
  pet.squeakAt = s.tick;
  ev.push({ type: 'squeak', tick: s.tick, by, fright: Math.max(0, me.chem.drives[FEAR] - fearBefore) });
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
