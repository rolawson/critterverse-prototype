// Doing things: one tick of an action (walking over, acting, the effect landing halfway), starting one, and what it can do
// right now.

import { hangsOutOfReach } from './living/kinds.ts';
import { applyDriveChanges } from './chemistry.ts';
import { fleeFrom } from './caution.ts';
import { felt, sourceOf } from './mind.ts';
import type { Critter, ClassName, KindName, SimEvent, SimState, VerbName, WorldObject } from './types.ts';
import { CLASSES, TICK_HZ, VERBS } from './types.ts';
import { BODY_HALF, FLOOR, GRABBABLE, HEARD_QUIET, HIGH_SHELF, KIND_DEFS, LADDER, LOW_SHELF, ROOMS, VERB_DEFS, classIndexFor, hookIndex } from './world.ts';
import { restOf, softOf } from './soft.ts';
import { SLEEP, TIREDNESS, secToTicks } from './base.ts';
import { noteActedOn } from './cries.ts';
import { setOff } from './crowd.ts';
import { startedAction } from './teaching.ts';
import { heldByOther } from './critters.ts';
import { CRITTER } from './others.ts';
import { dislikes, fedUp, upsetOf } from './affinity.ts';
import { maybeSpeak } from './decide.ts';
import { applyDrifts, applyEffect, finishAction } from './effects.ts';
import { downFromShelf, downTop, hookReachable, letGo, needsLadder, needsRampDown, standSpot, startClimb, walkToward } from './movement.ts';
import { apart, depthOf, toward } from './place.ts';
import { atEdge, clampDepth, clampRoom, footprintOf, groundAt, ladderReaches, objectOfClass, onHighFloor, roomWidth, standOnUnder, stepBackX } from './room.ts';
import { fallAsleep, lullCalm, lulled, lullTimes, quietForSleep, sleepLine, tooHungryToSleep, wakeUp } from './sleep.ts';
import { affordanceFor } from './things/affordance.ts';
import { spoiled } from './things/light.ts';
import { usedTo } from './used.ts';
import { thwarted } from './wanting.ts';
import { tasteOf } from './brain.ts';

/** Actions that need the thing it holds back on the floor first. */
const PUT_DOWN_FIRST: readonly VerbName[] = ['come', 'leave', 'push', 'hit', 'rest', 'sleep'];

/** Actions that take it over to the thing (TU). */
const GO_TO: readonly VerbName[] = ['come', 'push', 'hit', 'eat'];

/** Is the player asking it for the other critter, or for this action: its word, or the action's, still ringing? */
function askedFor(me: Critter, v: number): boolean {
  const b = me.brain;
  return b.heardNoun[CRITTER] >= HEARD_QUIET || b.heardVerb[v] >= HEARD_QUIET;
}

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
  // (TU: it doesn't go over to one it doesn't like by itself, whatever for; named or told, it does.)
  if (obj?.kind === 'critter' && GO_TO.includes(verb) && me.social.affinity < me.genome.social.followFrom && apart(obj, pet) > me.genome.body.reach && !askedFor(me, v)) return false;
  // (LK: nor once its company has tired it; one it doesn't like it pushes only while upset; it swats or nips the other only
  // while very upset. Told to, it does.)
  if (obj?.kind === 'critter' && !askedFor(me, v)) {
    const soc = me.genome.social;
    if (GO_TO.includes(verb) && fedUp(me) >= 1 && apart(obj, pet) > me.genome.body.reach) return false;
    if (verb === 'push' && dislikes(me) && upsetOf(me) < soc.pushUpsetAbove) return false;
    if ((verb === 'hit' || verb === 'eat') && upsetOf(me) < soc.swatUpsetAbove) return false;
  }
  // Asleep, all it can do is sleep on, or wake up. Awake, it can't wake up, and it only sleeps when tired enough.
  if (pet.asleep) return verb === 'sleep' || verb === 'wake up';
  if (verb === 'wake up') return false;
  // A thing in the player's hand can be looked at, not touched.
  if (obj && obj.id === s.youHold && (VERB_DEFS[verb].needsContact || affordanceFor(s, me, verb, obj)?.onIt)) return false;
  // Up onto the floating platform from the floor; down again from up there (or from the high shelf: R1).
  if (verb === 'descend') return pet.perch >= 0 || pet.perch === HIGH_SHELF;
  if (verb === 'climb') return pet.perch === FLOOR && !!obj && obj.kind === 'platform';
  // (HT: the leaf is rested and bounced on only up on it, never from the floor beside it.)
  if ((verb === 'rest' || verb === 'jump') && obj && softOf(obj.kind)?.fromOnTop && pet.perch !== obj.id) return false;
  // (Up high: on the platform, the high shelf or the ladder. R1.) (HH: up on a high floor with an area, the Hearth's deck, it
  // does what it does on the floor: it walks about up there, sleeps there, and goes down the ramp to a thing on the ground.)
  const deck = onHighFloor(s, me);
  if (pet.perch !== FLOOR && !deck) {
    // Up there it can't walk anywhere, or go to sleep (it would fall): only what it can do where it is (to the
    // platform, or to what it holds), or with no thing at all (wait, jump, look, drop, lie down).
    // (Things put up there with it it can go to, pick up and carry about on top.)
    const upHere = !!obj && obj.on === pet.perch;
    // (FL: by an edge, it can step back from it.)
    if (verb === 'leave') return atEdge(s, me);
    if (verb === 'sleep') return false;
    // (Nor pick up or carry what can't be carried, up here as on the floor. The early return below used to skip this, so
    // up high it could pick up the soup or the lamp, and the game then refused its own save: R1 review, 11/21.)
    if (VERB_DEFS[verb].needsGrabbable && (!obj || !GRABBABLE.includes(obj.kind))) return false;
    if ((verb === 'come' || verb === 'grab' || verb === 'carry') && !upHere) return false;
    // (It can throw what it holds, or a thing up there with it.)
    if (verb === 'throw' && !upHere && obj?.id !== pet.holding) return false;
    // (Nor bounce on the bed or the trampoline down below.)
    if (affordanceFor(s, me, verb, obj)?.onIt && !upHere) return false;
    if (VERB_DEFS[verb].needsContact) return !!obj && (obj.id === pet.perch || obj.id === pet.holding || upHere);
  } else if (obj && VERB_DEFS[verb].needsContact && !(deck && obj.on === HIGH_SHELF) && !reachableFromFloor(s, obj, verb)) {
    // A thing up on the platform is out of reach from the floor: it has to climb up first. (R1: so is one on the high
    // shelf, unless the ladder stands there; then it climbs the ladder to it.)
    return false;
  }
  // (By itself it only goes to sleep somewhere dark and quiet; told "sleep", anywhere. Rob, 11/20.)
  // (Nor that hungry, unless told: Rob, 11/21.)
  // (H3: a little less tired where the fountain lulls it.)
  if (verb === 'sleep') {
    // (HH: to sleep up on the deck it walks up the ramp first: the spot is where it will sleep, not the ramp's foot.)
    const spot = obj ? (needsLadder(s, me, obj, 'sleep') && ROOMS[s.room].ramp ? { x: obj.x, z: depthOf(obj) } : standSpot(s, me, obj, 'sleep')) : pet;
    return me.chem.drives[TIREDNESS] >= sleepLine(s, me, spot) && (me.brain.heardVerb[SLEEP] >= HEARD_QUIET || (quietForSleep(s, me, spot) && !tooHungryToSleep(me)));
  }
  if (verb === 'drop') return pet.holding >= 0;
  if (!VERB_DEFS[verb].needsGrabbable) return true;
  if (!obj || !GRABBABLE.includes(obj.kind)) return false;
  // Holding something else, it puts that down first (see beginAction). Grabbing what it already holds is nothing.
  return verb === 'grab' ? pet.holding !== obj.id : true;
}

/**
 * HT: standing on top of a seat that is no bed (the stool's cap, the bench's free end), it steps down off it, to the floor
 * just past its edge on the side it is on (along the room), before it lies down to sleep.
 */
export function getOffSeat(s: SimState, me: Critter): void {
  const pet = me.pet;
  if (pet.perch !== FLOOR || pet.z === undefined) return;
  const seat = standOnUnder(s, { kind: 'critter', on: FLOOR, x: pet.x, z: pet.z } as WorldObject);
  if (!seat || seat.kind === 'bed' || !restOf(seat.kind)) return;
  const f = footprintOf(s, seat);
  const side = pet.x < seat.x ? -1 : 1;
  pet.x = clampRoom(s, seat.x + side * ((f?.along ?? 0) + BODY_HALF + 1));
  pet.up = groundAt(s, pet.x, pet.z);
}

/**
 * Can it touch this from the floor (R1)? A thing on the floor (the stoop is part of it) or on the low shelf, yes. One on
 * the high shelf only by the ladder, and not to sleep on (it never sleeps up there). One on the platform, or the other
 * critter on the ladder, no.
 */
export function reachableFromFloor(s: SimState, obj: WorldObject, verb: VerbName): boolean {
  // (HT slice 2: an apple high in its tree is out of reach; the low ones aren't.)
  if (obj.on === FLOOR && hangsOutOfReach(obj)) return false;
  if (obj.on === FLOOR || obj.on === LOW_SHELF) return true;
  // (HT: a lantern or jar on a low hook, the fountain's; the others are out of reach, as the torch on its stone is.)
  if (hookIndex(obj.on) >= 0) return verb !== 'sleep' && hookReachable(s, obj.on);
  // (HH: by a ramp, sleeping up there too: in the bed on the deck.)
  if (obj.on === HIGH_SHELF) return (verb !== 'sleep' || !!ROOMS[s.room].ramp) && ladderReaches(s);
  return false;
}

/**
 * Can it still do it from here, now it has got there (R1)? Things change while it climbs: a thing up on the high shelf
 * may have been taken down, or the ladder moved. Only the high shelf is asked about, so the platform is as it was.
 */
function stillInReach(me: Critter, obj: WorldObject, verb: VerbName): boolean {
  if (!VERB_DEFS[verb].needsContact || obj.id === me.pet.holding) return true;
  if (me.pet.perch === HIGH_SHELF) return obj.on === HIGH_SHELF;
  if (me.pet.perch === FLOOR && obj.on === HIGH_SHELF) return false;
  return true;
}

/**
 * The thing the action is about: the one it began on (`pet.target`), while it is still in the room and still the class
 * it is attending to; until it has one, the thing of that class it finds now, which it then keeps. With one thing of a
 * class this is the class's thing, as before. With the plant's two fruit it keeps the action on one of them: a fruit
 * that ripens past what it meant, or rots away, ends the go rather than handing it the other fruit, from across the room
 * or out of your hand (H2b review, 11/21). The other critter is found by its class, as before.
 */
function actionThing(s: SimState, me: Critter): WorldObject | null {
  const pet = me.pet;
  if (pet.attention === CRITTER) return objectOfClass(s, me, pet.attention);
  const pinned = pet.target >= 0 ? s.objects.find((t) => t.id === pet.target) : undefined;
  // (Pinned to a thing of the kind it is attending to: that thing, or nothing if it is gone or has become something else.
  // A pin to another kind is from an earlier go, its attention moved on without a new one: found again by class.)
  if (pinned && canBeClass(pinned.kind, pet.attention)) return pinned.present && pinned.cls === pet.attention ? pinned : null;
  const o = objectOfClass(s, me, pet.attention);
  pet.target = o ? o.id : -1;
  return o;
}

/** Can a thing of this kind look like this class to it, in any of its states? */
function canBeClass(kind: KindName, cls: number): boolean {
  const states = KIND_DEFS[kind].states.length ? KIND_DEFS[kind].states : [''];
  return states.some((st) => classIndexFor(kind, st) === cls);
}

export function tickAction(s: SimState, me: Critter, ev: SimEvent[]): void {
  const pet = me.pet;
  if (pet.attention < 0) return;
  // On the ladder, what it is doing waits: the ladder moves it (R1).
  if (pet.perch === LADDER) return;
  const g = me.genome.body;
  const verb = VERBS[pet.action] as VerbName;
  const obj = actionThing(s, me);
  // (Picking up, carrying or throwing a thing that is gone, or ripened or rotted into something else, ends the go: there
  // is nothing in its paws to show for it. It used to land as "threw the thing", fun with nothing thrown. H2b review.)
  if (!obj && VERB_DEFS[verb].needsGrabbable) {
    // (FR: on its way to it, a try that failed.)
    if (pet.phase === 'approach') thwarted(me);
    return finishAction(s, me);
  }
  // Down from the high shelf by the ladder: first it walks along the shelf to the ladder (R1).
  // (HH: across the deck to the top of the ramp.)
  const top = downTop(s, me);
  if (verb === 'descend' && pet.perch === HIGH_SHELF && !pet.effectDone && ladderReaches(s) && !walkToward(s, me, top.x, top.z ?? depthOf(pet))) return;
  pet.phaseTicks++;

  if (pet.phase === 'approach') {
    // (FR: each way a go ends before it gets there is a try that failed, and upsets it a little: wanting.ts.)
    if (!obj) {
      thwarted(me);
      return finishAction(s, me);
    }
    const to = standSpot(s, me, obj, verb);
    if (walkToward(s, me, to.x, to.z)) {
      // To a thing up on the high shelf: at the foot of the ladder, up it goes (R1).
      if (needsLadder(s, me, obj, verb)) {
        if (!startClimb(s, me)) {
          thwarted(me);
          finishAction(s, me);
        }
        return;
      }
      // (HH: from the deck to a thing on the ground: at the top of the ramp, down it goes.)
      if (needsRampDown(s, me, obj, verb)) return downFromShelf(s, me, ev);
      if (!stillInReach(me, obj, verb)) {
        thwarted(me);
        return finishAction(s, me);
      }
      pet.phase = 'act';
      pet.phaseTicks = 0;
      if (obj.x !== pet.x) pet.facing = obj.x > pet.x ? 1 : -1;
    } else if (pet.phaseTicks > secToTicks(g.approachTimeoutSec)) {
      thwarted(me);
      finishAction(s, me);
    }
    return;
  }

  if (verb === 'sleep') {
    // (Never asleep up off the floor: it would fall, and a save of it is refused. A thing it meant to sleep by can end up
    // on the high shelf while it walks over: R1 review, 11/21.)
    if (!pet.asleep && pet.perch !== FLOOR && !onHighFloor(s, me)) {
      finishAction(s, me);
      return;
    }
    // (HT: never asleep sitting on a seat it can't sleep on, the stool or the bench: it gets down beside it first and curls
    // up on the floor, as told to sleep there it does. The leaf is up off the floor, above.)
    if (!pet.asleep) getOffSeat(s, me);
    if (!pet.asleep) fallAsleep(s, me, obj, ev);
    const sleeping = affordanceFor(s, me, verb, obj);
    // (A light it lies in spoils the sleep: it eases tiredness more slowly, but the sleep lasts no longer for it. H3: the
    // fountain's sound lulls it: it eases tiredness faster, and the sleep is that much shorter: see fallAsleep.)
    if (sleeping?.drivesPerSec) applyDriveChanges(s, me, lulled(spoiled(s, me, sleeping.drivesPerSec), lullTimes(s, me)), 1 / TICK_HZ, sleeping.note, ev);
    // (SL: and its upset, by the fountain.)
    applyDriveChanges(s, me, lullCalm(s, me), 1 / TICK_HZ, 'slept by the fountain', ev);
    if (sleeping?.drifts) applyDrifts(me, sleeping.drifts);
    // (A hungry pet wakes up: Rob, 11/21.)
    if (s.tick >= pet.wakeAt || tooHungryToSleep(me)) wakeUp(s, me, ev, 'itself');
    return;
  }

  const actTicks = secToTicks(pet.handFed ? g.handFedSec : g.actSeconds[verb]);

  if (verb === 'come') {
    if (!obj) return finishAction(s, me);
    const to = standSpot(s, me, obj, verb);
    const arrived = walkToward(s, me, to.x, to.z);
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
  } else if (verb === 'leave' && pet.perch !== FLOOR && !onHighFloor(s, me)) {
    // Up high, leaving is stepping back from the edge (FL), whatever it is looking at.
    if (walkToward(s, me, stepBackX(s, me))) return finishAction(s, me);
  } else if (verb === 'leave' && obj) {
    // (CN: in the jolt, away from what caused it, whatever it is looking at.)
    // (RR: straight away from it across the floor; in a room with no depth, toward the end of the room on its side.)
    const from = fleeFrom(s, me);
    const way = from ? toward(from, pet) : toward(obj, pet);
    walkToward(s, me, clampRoom(s, pet.x + way.x * 100), way.z === 0 ? undefined : clampDepth(s, depthOf(pet) + way.z * 100));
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

  // (GF step C: once a bite of a kind has landed, that kind is no longer new to its mouth: `pet.tasted`.)
  if (verb === 'eat' && obj && pet.phaseTicks >= Math.ceil(actTicks / 2)) tasteOf(me, obj.kind);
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
  // (The thing this go is about, from now until it ends: `actionThing`.)
  pet.target = obj && pet.attention !== CRITTER ? obj.id : -1;
  pet.actionStartedAt = s.tick;
  pet.handFed = false;
  pet.startled = false;
  // Anything but sleeping on wakes it: the player stirred it and it chose to get up, or fed it by hand.
  if (pet.asleep && verb !== 'sleep') {
    pet.asleep = false;
    pet.wakeAt = -1;
    pet.patsAsleep = [];
    pet.wordsAsleep = [];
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
    const here = affordanceFor(s, me, verb, obj);
    const goesOnto = here?.onIt === true;
    // (C3b: a gift is taken over to the other critter first.)
    const gives = here?.physical === 'give';
    if ((VERB_DEFS[verb].needsContact || goesOnto || gives) && (apart(standSpot(s, me, obj, verb), pet) > 0.5 || needsLadder(s, me, obj, verb))) pet.phase = 'approach';
    else if (verb !== 'leave' && obj.x !== pet.x) pet.facing = obj.x > pet.x ? 1 : -1;
  }
  // (TP: the other, walking to the same thing from further off, thinks again.)
  setOff(s, me);
  ev.push({ type: 'decided', tick: s.tick, verb, target: CLASSES[pet.attention] as ClassName });
  noteActedOn(s, me);
  // (11/22: and, for the teaching report, whether this carries out what it was told.)
  startedAction(s, me);
  maybeSpeak(s, me, ev);
}

