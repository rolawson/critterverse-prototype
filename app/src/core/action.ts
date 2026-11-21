// Doing things: one tick of an action (walking over, acting, the effect landing halfway), starting one, and what it can do
// right now.

import { applyDriveChanges } from './chemistry.ts';
import { felt, sourceOf } from './mind.ts';
import type { Critter, ClassName, SimEvent, SimState, VerbName } from './types.ts';
import { CLASSES, TICK_HZ, VERBS } from './types.ts';
import { GRABBABLE, HEARD_QUIET, VERB_DEFS } from './world.ts';
import { SLEEP, TIREDNESS, secToTicks } from './base.ts';
import { noteActedOn } from './cries.ts';
import { heldByOther } from './critters.ts';
import { maybeSpeak } from './decide.ts';
import { applyDrifts, applyEffect, finishAction } from './effects.ts';
import { letGo, standSpot, walkToward } from './movement.ts';
import { clampRoom, objectOfClass, roomWidth } from './room.ts';
import { fallAsleep, quietForSleep, tooHungryToSleep, wakeUp } from './sleep.ts';
import { affordanceFor } from './things/affordance.ts';
import { spoiled } from './things/light.ts';
import { usedTo } from './used.ts';

/** Actions that need the thing it holds back on the floor first. */
const PUT_DOWN_FIRST: readonly VerbName[] = ['come', 'leave', 'push', 'hit', 'rest', 'sleep'];

/**
 * Can it do this right now? Drop needs something held; grab and carry need something it can pick up in front of it.
 * It never chooses what it can't do, so these actions don't add to what it has to guess from when it can't.
 */
export function canDo(s: SimState, me: Critter, v: number): boolean {
  const verb = VERBS[v] as VerbName;
  const pet = me.pet;
  const obj = objectOfClass(s, me, pet.attention);
  // (The other critter can't be picked up, carried or thrown: C1a.)
  if (obj?.kind === 'critter' && VERB_DEFS[verb].needsGrabbable) return false;
  // (A thing the other critter holds is not to be taken, carried, thrown or eaten out of its mouth.)
  if (obj && (verb === 'grab' || verb === 'carry' || verb === 'throw' || verb === 'eat') && heldByOther(s, me, obj)) return false;
  // Asleep, all it can do is sleep on, or wake up. Awake, it can't wake up, and it only sleeps when tired enough.
  if (pet.asleep) return verb === 'sleep' || verb === 'wake up';
  if (verb === 'wake up') return false;
  // A thing in the player's hand can be looked at, not touched.
  if (obj && obj.id === s.youHold && (VERB_DEFS[verb].needsContact || affordanceFor(s, me, verb, obj)?.onIt)) return false;
  // Up onto the floating platform from the floor; down again from up there.
  if (verb === 'descend') return pet.perch >= 0;
  if (verb === 'climb') return pet.perch < 0 && !!obj && obj.kind === 'platform';
  if (pet.perch >= 0) {
    // Up there it can't walk anywhere, or go to sleep (it would fall): only what it can do where it is (to the
    // platform, or to what it holds), or with no thing at all (wait, jump, look, drop, lie down).
    // (Things put up there with it it can go to, pick up and carry about on top.)
    const upHere = !!obj && obj.on === pet.perch;
    if (verb === 'leave' || verb === 'sleep') return false;
    if ((verb === 'come' || verb === 'grab' || verb === 'carry') && !upHere) return false;
    // (It can throw what it holds, or a thing up there with it.)
    if (verb === 'throw' && !upHere && obj?.id !== pet.holding) return false;
    // (Nor bounce on the bed or the trampoline down below.)
    if (affordanceFor(s, me, verb, obj)?.onIt && !upHere) return false;
    if (VERB_DEFS[verb].needsContact) return !!obj && (obj.id === pet.perch || obj.id === pet.holding || upHere);
  } else if (obj && obj.on >= 0 && VERB_DEFS[verb].needsContact) {
    // A thing up on the platform is out of reach from the floor: it has to climb up first.
    return false;
  }
  // (By itself it only goes to sleep somewhere dark and quiet; told "sleep", anywhere. Rob, 11/20.)
  // (Nor that hungry, unless told: Rob, 11/21.)
  if (verb === 'sleep') return me.chem.drives[TIREDNESS] >= me.genome.body.sleepAbove && (me.brain.heardVerb[SLEEP] >= HEARD_QUIET || (quietForSleep(s, me, obj ? standSpot(s, me, obj, 'sleep') : pet.x) && !tooHungryToSleep(me)));
  if (verb === 'drop') return pet.holding >= 0;
  if (!VERB_DEFS[verb].needsGrabbable) return true;
  if (!obj || !GRABBABLE.includes(obj.kind)) return false;
  // Holding something else, it puts that down first (see beginAction). Grabbing what it already holds is nothing.
  return verb === 'grab' ? pet.holding !== obj.id : true;
}

export function tickAction(s: SimState, me: Critter, ev: SimEvent[]): void {
  const pet = me.pet;
  if (pet.attention < 0) return;
  const g = me.genome.body;
  const verb = VERBS[pet.action] as VerbName;
  const obj = objectOfClass(s, me, pet.attention);
  pet.phaseTicks++;

  if (pet.phase === 'approach') {
    if (!obj) return finishAction(s, me);
    if (walkToward(s, me, standSpot(s, me, obj, verb))) {
      pet.phase = 'act';
      pet.phaseTicks = 0;
      if (obj.x !== pet.x) pet.facing = obj.x > pet.x ? 1 : -1;
    } else if (pet.phaseTicks > secToTicks(g.approachTimeoutSec)) {
      finishAction(s, me);
    }
    return;
  }

  if (verb === 'sleep') {
    if (!pet.asleep) fallAsleep(s, me, obj, ev);
    const sleeping = affordanceFor(s, me, verb, obj);
    // (A light it lies in spoils the sleep: it eases tiredness more slowly, but the sleep lasts no longer for it.)
    if (sleeping?.drivesPerSec) applyDriveChanges(s, me, spoiled(s, me, sleeping.drivesPerSec), 1 / TICK_HZ, sleeping.note, ev);
    if (sleeping?.drifts) applyDrifts(me, sleeping.drifts);
    // (A hungry pet wakes up: Rob, 11/21.)
    if (s.tick >= pet.wakeAt || tooHungryToSleep(me)) wakeUp(s, me, ev, 'itself');
    return;
  }

  const actTicks = secToTicks(pet.handFed ? g.handFedSec : g.actSeconds[verb]);

  if (verb === 'come') {
    if (!obj) return finishAction(s, me);
    const arrived = walkToward(s, me, standSpot(s, me, obj, verb));
    if (arrived && obj.x !== pet.x) pet.facing = obj.x > pet.x ? 1 : -1;
    if (arrived && pet.phaseTicks >= secToTicks(g.comeMinSec)) {
      // Coming to a thing does something only for your hand, and it lands on arrival (from close by it used to be
      // lost: it got there before the halfway point where other effects land).
      const came = pet.effectDone ? null : affordanceFor(s, me, verb, obj);
      if (came) {
        pet.effectDone = true;
        applyEffect(s, me, verb, obj, came, ev);
      }
      return finishAction(s, me);
    }
  } else if (verb === 'leave' && obj) {
    const dir = pet.x >= obj.x ? 1 : -1;
    walkToward(s, me, clampRoom(s, pet.x + dir * 100));
  } else if (verb === 'carry') {
    // It picks the thing up straight away (or finds out it can't: a lit candle burns), then walks off with it.
    if (!pet.effectDone) {
      pet.effectDone = true;
      const aff = affordanceFor(s, me, verb, obj);
      if (aff) applyEffect(s, me, verb, obj, aff, ev);
      if (pet.holding < 0) return finishAction(s, me);
      // Away from the wall it is facing, if it is close to one.
      const turn = me.genome.body.carryTurnFromWall;
      if ((pet.facing > 0 && pet.x > roomWidth(s) - turn) || (pet.facing < 0 && pet.x < turn)) pet.facing = -pet.facing;
    }
    walkToward(s, me, clampRoom(s, pet.x + pet.facing * 100));
  }

  const aff = affordanceFor(s, me, verb, obj);
  if (aff) {
    // Slow, steady effects (resting) trickle in every tick for as long as the action lasts. (A rest in a light is spoiled.)
    // (They wear thin too, by how used it was to this when the go began: once its effect has landed, the count includes
    // this go, so one less. Rob, 11/21.)
    const perSec = felt(me.genome, aff.drivesPerSec, usedTo(me, sourceOf(verb, obj ? CLASSES[obj.cls] : null, aff)) - (pet.effectDone ? 1 : 0));
    if (perSec) applyDriveChanges(s, me, verb === 'rest' ? spoiled(s, me, perSec) : perSec, 1 / TICK_HZ, aff.note, ev, aff.floors);
    if (aff.drifts) applyDrifts(me, aff.drifts);
    // One-off effects land halfway through.
    // (Coming to a thing lands when it gets there, above, not halfway.)
    if (!pet.effectDone && verb !== 'come' && pet.phaseTicks >= Math.ceil(actTicks / 2)) {
      pet.effectDone = true;
      applyEffect(s, me, verb, obj, aff, ev);
    }
  }

  if (pet.phaseTicks >= actTicks) finishAction(s, me);
}

export function beginAction(s: SimState, me: Critter, ev: SimEvent[]): void {
  const pet = me.pet;
  const verb = VERBS[pet.action] as VerbName;
  const obj = objectOfClass(s, me, pet.attention);
  pet.phaseTicks = 0;
  pet.effectDone = false;
  pet.actionStartedAt = s.tick;
  pet.handFed = false;
  pet.startled = false;
  // Anything but sleeping on wakes it: the player stirred it and it chose to get up, or fed it by hand.
  if (pet.asleep && verb !== 'sleep') {
    pet.asleep = false;
    pet.wakeAt = -1;
    pet.patsAsleep = [];
    ev.push({ type: 'sleep', tick: s.tick, asleep: false, by: 'you' });
  }
  // To push, hit, lie on, go to or walk away from the thing in its mouth, it puts it down first.
  if (obj && obj.id === pet.holding && PUT_DOWN_FIRST.includes(verb)) letGo(s, me, ev);
  // To pick up or carry something else, it puts down what it has. (Since the tenth pass: told "play doll" with the
  // apple in its mouth, it used to be unable to obey.)
  if (obj && pet.holding >= 0 && obj.id !== pet.holding && VERB_DEFS[verb].needsGrabbable) letGo(s, me, ev);
  // Did the player have a hand in this? A word for the action or the thing still ringing, or a click on the thing.
  pet.prompted =
    me.brain.heardVerb[pet.action] >= HEARD_QUIET ||
    (pet.attention >= 0 &&
      (me.brain.heardNoun[pet.attention] >= HEARD_QUIET || me.brain.pointed[pet.attention] >= HEARD_QUIET || me.brain.shown[pet.attention] >= HEARD_QUIET));
  pet.phase = 'act';
  // (Sleeping on after being stirred: it stays where it is, curled up.)
  if (obj && !pet.asleep) {
    const goesOnto = affordanceFor(s, me, verb, obj)?.onIt === true;
    if ((VERB_DEFS[verb].needsContact || goesOnto) && Math.abs(standSpot(s, me, obj, verb) - pet.x) > 0.5) pet.phase = 'approach';
    else if (verb !== 'leave' && obj.x !== pet.x) pet.facing = obj.x > pet.x ? 1 : -1;
  }
  ev.push({ type: 'decided', tick: s.tick, verb, target: CLASSES[pet.attention] as ClassName });
  noteActedOn(s, me);
  maybeSpeak(s, me, ev);
}
