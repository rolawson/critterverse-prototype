// Movement and placement: where it stands to act on something, walking, holding and putting down, the player taking or
// holding up a thing, the platform and the fall, things rolling about the room, and (R1) the ladder, the high shelf and
// the player moving the room's structure.

import { applyDriveChanges, driftDrive } from './chemistry.ts';
import { walkEffort } from './body.ts';
import { lowMods } from './low.ts';
import { nextRandom } from './rng.ts';
import type { Critter, KindName, SimEvent, SimState, VerbName, WorldObject } from './types.ts';
import { CLASSES, TICK_HZ, VERBS } from './types.ts';
import type { PieceName } from './world.ts';
import { HOOK, canHang, hookIndex } from './world.ts';
import { BENCH, BENCH_SEAT } from './garden.ts';
import { FLOOR, HIGH_SHELF, LADDER, LOW_SHELF, SLIDE_FROM_BOREDOM, SLIDE_SPEED_TIMES, SLIDING, PIECES, PIECE_DEFS, VERB_DEFS, canGoOnHighFloor, canGoOnPlatform, canGoOnWall, wallSpotIndex, ROOMS, BALL_FRICTION_PER_SEC, BOUNCE_KEEP, ROOM_MARGIN, STOP_SPEED, AIR, BODY_HALF, BY_YOU, CRITTER_FOOTPRINT, FLICK_MAX, ROLLS, STAND_GAP } from './world.ts';
import { BOREDOM, FEAR, TIREDNESS } from './base.ts';
import { HOOK_REACH, slideDistance, slideLength, slideSpot } from './hearth.ts';
import { critterById, eachLiving, living, scheduleRedecide, selectedCritter, tag } from './critters.ts';
import { exert, finishAction } from './effects.ts';
import type { Spot } from './place.ts';
import { apart, depthOf, span, spotOf, toward } from './place.ts';
import { atEdge, clampDepth, clampRoom, footprintOf, groundSolids, insideFootprint, ladderFoot, ladderReaches, ladderTop, ladderTopX, onArea, nearerEnd, offSurface, onMat, onSurfaceX, perchOf, putOnFloor, putOnSurface, rolling, roomDepth, roomWidth, setDepth, settleUp, solidsOf, stopRolling, surfaceOf, worldGenome } from './room.ts';
import { blamePlace, cameDownFrom, cautionWalk } from './caution.ts';
import { COMES, dropGesture } from './gesture.ts';
import { catchEye, inSight, showThing } from './sight.ts';
import { frightWakes, wakeUp } from './sleep.ts';
import { affordanceFor } from './things/affordance.ts';
import { landed, placed } from './things/glimmers.ts';
import { plantAtWindow } from './things/plant.ts';
import { rampDistance, rampLength, rampSpot } from './ramp.ts';
import { restOf, softUnder } from './soft.ts';
import { fenceVia, fencesOf, keepFenceSide } from './fences.ts';
import { asCircles, clearOf, exitAlong, inAnySolid, insideSolid } from './solids.ts';
import type { Surface } from './room.ts';

/**
 * The player is taking this thing (to move it, or to hold it up): a critter with it in its mouth lets go, one asleep on
 * it wakes, and one in the middle of doing something to it stops (up on the platform, it rides along).
 */
export function takenFrom(s: SimState, me: Critter, o: WorldObject, ev: SimEvent[]): void {
  if (me.pet.holding === o.id) letGo(s, me, ev, true);
  // Pulling the bed (or the doll) out from under a sleeping pet wakes it.
  if (me.pet.asleep && me.pet.attention === o.cls) wakeUp(s, me, ev, 'you');
  // Whatever it was doing to the thing is cut short: it is no longer where the pet reached for it. (Up on the
  // platform, it rides along.)
  else if (me.pet.attention === o.cls && !me.pet.effectDone && me.pet.perch !== o.id) {
    me.pet.effectDone = true;
    me.pet.handFed = false;
    scheduleRedecide(s, me, me.genome.brain.reactionSec);
  }
}

/** Moving a surface (the platform, or a shelf: R1) takes every critter up on it, and everything on it, along. */
function surfaceMoved(s: SimState, id: number, dx: number, homes: boolean): void {
  const surface = surfaceOf(s, id);
  if (!surface) return;
  // (RR: and to the surface's depth, in a room with depth.)
  for (const me of s.critters) if (me.pet.perch === id) putOnSurface(s, surface, me.pet, me.pet.x + dx);
  for (const t of s.objects) {
    if (t.on !== id) continue;
    putOnSurface(s, surface, t, t.x + dx);
    if (homes && t.kind !== 'food') homeHere(t);
  }
}

/** Where a thing is now is where it belongs (RR: its depth too, where it has one). */
export function homeHere(o: WorldObject): void {
  o.homeX = o.x;
  if (o.z !== undefined) o.homeZ = o.z;
}

/** Showing a thing is a gesture: it reaches the critter you are tuned to (TU), if it can see it there. What moves or drops still catches every eye. */
function showToTuned(s: SimState, o: WorldObject): void {
  const me = selectedCritter(s);
  if (me && !me.pet.dead && inSight(s, me, o)) showThing(me, o.cls);
}

/** The player picks a thing up and puts it down elsewhere. It belongs there now. (Not the player's own hand.) */
export function moveThing(s: SimState, id: number, x: number, ontoId: number | undefined, ev: SimEvent[], z?: number, vx?: number, vz?: number): void {
  const g = worldGenome(s);
  const o = s.objects.find((t) => t.id === id);
  if (!o || !o.present || o.kind === 'hand' || typeof x !== 'number' || !Number.isFinite(x)) return;
  if (z !== undefined && (typeof z !== 'number' || !Number.isFinite(z))) return;
  if (vx !== undefined && (typeof vx !== 'number' || !Number.isFinite(vx))) return;
  if (vz !== undefined && (typeof vz !== 'number' || !Number.isFinite(vz))) return;
  // Put up on the floating platform, or a shelf (R1)? Only a thing that can go up, onto a surface that is there.
  // (A wall spot takes only the torch: H1.)
  // (HH: a floor with an area, the Hearth's deck, takes more than the platform does.)
  // (HT: a lantern hook takes only a candle lantern or a starfly jar, one to a hook.)
  const fits = typeof ontoId === 'number' && ontoId !== FLOOR && (surfaceOf(s, ontoId)?.area ? canGoOnHighFloor(o.kind) : canGoOnPlatform(o.kind)) && (wallSpotIndex(ontoId) < 0 || canGoOnWall(o.kind)) && (hookIndex(ontoId) < 0 || (canHang(o.kind) && hookFree(s, ontoId, o.id)));
  // (H3: the fan bot stays in the air wherever it is put, and nothing else goes up there.)
  const onto = o.kind === 'fan' ? surfaceOf(s, AIR) : fits && ontoId !== AIR ? surfaceOf(s, ontoId) : undefined;
  eachLiving(s, ev, (me) => takenFrom(s, me, o, ev));
  const carried = s.youHold === o.id;
  if (carried) s.youHold = -1;
  caughtRolling(s, o, ev);
  const was = o.x;
  // (RR: anywhere on the floor, in a room with depth; on a surface, at its depth. The air has none: the fan bot hangs
  // over wherever it is put.)
  if (onto && onto.z !== undefined) putOnSurface(s, onto, o, x);
  // (HH: on a floor with an area, where it is put on it.)
  else if (onto?.area) putOnSurface(s, onto, o, x, z ?? depthOf(o));
  else {
    putOnFloor(s, o, x, z);
    if (onto) o.x = onSurfaceX(s, onto, x);
  }
  o.on = onto ? onto.id : FLOOR;
  // Put down in front of it, a thing catches its eye (twelfth pass; before, a thing you moved landed unseen).
  // (TP, Rob: set down by the hand that carried it, it doesn't. Dropped or thrown by a critter, it still does.)
  if (!carried) catchEye(s, o, g.world.dropCatch);
  // (The apple's plate stays on the floor: an apple put up there comes back on its plate once eaten.)
  if (!(onto && o.kind === 'food')) homeHere(o);
  stopRolling(o);
  // A flick (RR): put down on the floor of a room with depth, a thing that rolls leaves the finger at the finger's speed,
  // no faster than `FLICK_MAX`. It catches every eye as a thrown thing does; where it comes to rest is its home, and pays
  // nobody (`BY_YOU`).
  const flicked = flickOf(s, o, vx, vz);
  if (flicked) {
    o.vx = flicked.x;
    o.vz = flicked.z;
    o.movedBy = BY_YOU;
    catchEye(s, o, g.world.throwCatch);
  }
  if (o.kind === 'platform') surfaceMoved(s, o.id, o.x - was, true);
  const shelf = o.on === HIGH_SHELF ? 'high' : o.on === LOW_SHELF ? 'low' : undefined;
  ev.push({ type: 'moved', tick: s.tick, kind: o.kind, x: o.x, ...(o.z !== undefined ? { z: o.z } : {}), on: o.on >= 0, ...(shelf ? { shelf } : {}), ...(wallSpotIndex(o.on) >= 0 ? { wall: true } : {}), ...(hookIndex(o.on) >= 0 ? { hook: hookIndex(o.on) } : {}) });
  // Shown: put down where it can see it, it still counts as shown for a few seconds (fading, like pointing).
  showToTuned(s, o);
  // Put next to a thing it goes with, it glimmers (thirteenth pass); you made the pair, so it pays nothing.
  // (The plant glimmers each time you put it down under a window: a drag holds it there first, so "was it already
  // under one?" can't be told from here. It pays nothing either way.) (RR: a flicked thing, where it comes to rest.)
  if (!flicked) placed(s, null, o, ev);
  if (o.kind === 'plant') plantAtWindow(s, o, ev);
}

/** The speed a flick gives a thing (RR), capped; none for a thing that doesn't roll, one put up on something, or no depth. */
function flickOf(s: SimState, o: WorldObject, vx: number | undefined, vz: number | undefined): { x: number; z: number } | null {
  if (!(roomDepth(s) > 0) || o.on !== FLOOR || !ROLLS.includes(o.kind)) return null;
  const x = vx ?? 0;
  const z = vz ?? 0;
  const speed = Math.hypot(x, z);
  if (speed < STOP_SPEED) return null;
  const k = Math.min(1, FLICK_MAX / speed);
  return { x: x * k, z: z * k };
}

/**
 * The player holds a thing up by hand (drags it) at x: it moves with the hand, so the pet sees it move, and while it
 * is in its sight it counts as shown. The pet can't touch a thing in your hand. `id` -1 lets go of it where it is.
 */
export function holdByHand(s: SimState, id: number, x: number | undefined, ev: SimEvent[], z?: number): void {
  if (!Number.isInteger(id) || id < 0) {
    s.youHold = -1;
    return;
  }
  const o = s.objects.find((t) => t.id === id);
  if (!o || !o.present || o.kind === 'hand' || typeof x !== 'number' || !Number.isFinite(x)) return;
  if (s.youHold !== o.id) {
    // Taken from its mouth, or from under it.
    eachLiving(s, ev, (me) => {
      takenFrom(s, me, o, ev);
      // (TP: picking it up takes back a tap on it, not a Snap. One on its way to your hand doesn't follow it about.)
      // (A Snap on something else is over too: its "come" must not go with this.)
      const snapped = me.brain.drawn === COMES;
      if (!snapped && me.brain.pointed[o.cls] > 0) {
        me.brain.pointed[o.cls] = 0;
        dropGesture(me);
      } else if (snapped && !(me.brain.pointed[o.cls] > 0)) dropGesture(me);
      if (!me.pet.asleep && me.pet.attention >= 0 && CLASSES[me.pet.attention] === 'hand') scheduleRedecide(s, me, me.genome.brain.reactionSec);
    });
    s.youHold = o.id;
    // (Lifted off the platform, it is in your hand now. The platform itself keeps what is on it.)
    if (o.kind !== 'platform') o.on = -1;
  }
  // (A thrown urn caught while it still rolls had already landed: it spilled where it was.)
  caughtRolling(s, o, ev);
  const was = o.x;
  putOnFloor(s, o, x, typeof z === 'number' && Number.isFinite(z) ? z : undefined);
  stopRolling(o);
  if (o.kind === 'platform') surfaceMoved(s, o.id, o.x - was, false);
  // (TP, Rob: moving in your hand it no longer catches the eye, and the last thing that made it do so is over.)
  o.catchPull = 0;
  showToTuned(s, o);
}

/**
 * The critter that set a rolling thing going (C1a: `movedBy`), if it is still alive; else the first one alive. None if
 * every critter has died.
 */
function rollerOf(s: SimState, o: WorldObject): Critter | null {
  // (RR: one you flicked, nobody.)
  if (o.movedBy === BY_YOU) return null;
  const by = typeof o.movedBy === 'number' ? critterById(s, o.movedBy) : undefined;
  return by && !by.pet.dead ? by : (living(s)[0] ?? null);
}

/** A thrown urn picked up while it still rolls had already landed and spilled where it was (only a throw rolls it). */
export function caughtRolling(s: SimState, o: WorldObject, ev: SimEvent[]): void {
  const thrower = o.kind === 'urn' && rolling(o) ? rollerOf(s, o) : null;
  if (thrower) landed(s, thrower, o, ev);
}

export function tickObjects(s: SimState, ev: SimEvent[]): void {
  const friction = Math.pow(BALL_FRICTION_PER_SEC, 1 / TICK_HZ);
  for (const o of s.objects) {
    if (!o.present && o.returnsAt >= 0 && s.tick >= o.returnsAt) {
      o.present = true;
      o.x = o.homeX;
      if (o.homeZ !== undefined) o.z = o.homeZ;
      o.on = FLOOR;
      stopRolling(o);
      o.returnsAt = -1;
    }
    // (In the player's hand, it goes where the hand goes.)
    if (o.id === s.youHold) continue;
    const wasRolling = rolling(o);
    const deck = wasRolling && o.on !== FLOOR ? surfaceOf(s, o.on)?.area : undefined;
    if (wasRolling && o.on === FLOOR && roomDepth(s) > 0) rollOverFloor(s, o, friction);
    else if (deck) rollOverDeck(s, o, deck, friction);
    else if (o.vx !== 0 && o.on !== FLOOR) {
      // Rolling along the platform (or a shelf: R1): off the end, it falls to the floor and rolls on from there.
      o.x += o.vx / TICK_HZ;
      const p = surfaceOf(s, o.on);
      if (!p || offSurface(p, o.x)) {
        o.on = FLOOR;
        // (RR: it lands on the floor under where it was, inside the walls.)
        if (o.z !== undefined) o.z = clampDepth(s, o.z);
        homeHere(o);
      }
      o.x = clampRoom(s, o.x);
      o.vx *= friction;
      if (Math.abs(o.vx) < STOP_SPEED) o.vx = 0;
    } else if (o.vx !== 0) {
      o.x += o.vx / TICK_HZ;
      // Rolling things bounce off the raised edge of the play mat (or the walls, if it has been taken off the mat).
      // (RR: it rolls along the room, at the depth it is at; a thing whose home is on the mat's patch stays on it.)
      const [matLeft, matRight] = ROOMS[s.room].mat;
      const mats = onMat(s, o.homeX, o.homeZ ?? 0);
      const left = mats ? matLeft : ROOM_MARGIN;
      const right = mats ? matRight : roomWidth(s) - ROOM_MARGIN;
      if (o.x < left) {
        o.x = left;
        o.vx = -o.vx * BOUNCE_KEEP;
      } else if (o.x > right) {
        o.x = right;
        o.vx = -o.vx * BOUNCE_KEEP;
      }
      o.vx *= friction;
      if (Math.abs(o.vx) < STOP_SPEED) o.vx = 0;
    }
    // (RR: one you flicked comes to rest where it belongs now, wherever that is, and it was you who put it there.)
    if (wasRolling && !rolling(o) && o.movedBy === BY_YOU) {
      homeHere(o);
      placed(s, null, o, ev);
      continue;
    }
    // Where a thrown or rolled thing comes to rest is where it belongs now (the apple keeps its plate). A thing that
    // lives on the play mat stays one.
    if (wasRolling && !rolling(o) && o.kind !== 'food') {
      const [matLeft, matRight] = ROOMS[s.room].mat;
      const mats = onMat(s, o.homeX, o.homeZ ?? 0);
      if (!mats || (o.x >= matLeft && o.x <= matRight && (o.z === undefined || onMat(s, o.x, o.z)))) homeHere(o);
    }
    // A thrown thing has landed (only the critter throws): the urn spills where it lands, and a thing that lands by one
    // it goes with glimmers (thirteenth pass).
    if (wasRolling && !rolling(o)) {
      const thrower = rollerOf(s, o);
      if (thrower) {
        const from = ev.length;
        landed(s, thrower, o, ev);
        tag(thrower, ev, from);
      }
    }
  }
}

/**
 * A thing rolling over the floor of a room with depth (RR): both ways, slowing by its whole speed. It bounces off the
 * walls, or, if its home is on the play mat's patch and nobody flicked it, the mat's four edges; and off every solid
 * thing (`FOOTPRINTS`). Each bounce keeps `BOUNCE_KEEP` of its speed.
 */
function rollOverFloor(s: SimState, o: WorldObject, friction: number): void {
  let vz = o.vz ?? 0;
  o.x += o.vx / TICK_HZ;
  let z = depthOf(o) + vz / TICK_HZ;
  const r = ROOMS[s.room];
  const mats = o.movedBy !== BY_YOU && onMat(s, o.homeX, o.homeZ ?? 0);
  const [left, right] = mats ? r.mat : [ROOM_MARGIN, roomWidth(s) - ROOM_MARGIN];
  const [back, front] = mats && r.matZ ? r.matZ : [ROOM_MARGIN, roomDepth(s) - ROOM_MARGIN];
  if (o.x < left || o.x > right) {
    o.x = o.x < left ? left : right;
    o.vx = -o.vx * BOUNCE_KEEP;
    vz *= BOUNCE_KEEP;
  }
  if (z < back || z > front) {
    z = z < back ? back : front;
    vz = -vz * BOUNCE_KEEP;
    o.vx *= BOUNCE_KEEP;
  }
  // (GA: off a fence, outside its gaps, as off a wall: the ball stays in the courtyard unless it rolls through the gate.)
  if (r.fences) {
    const kept = keepFenceSide(fencesOf(s, r.fences), { x: o.x, z: depthOf(o) }, { x: o.x, z });
    if (kept.z !== z) {
      z = depthOf(kept);
      vz = -vz * BOUNCE_KEEP;
      o.vx *= BOUNCE_KEEP;
    }
  }
  // Off a solid thing: back out to its edge, and away from it, as off a wall that curves.
  for (const t of s.objects) {
    if (t === o) continue;
    const f = footprintOf(s, t);
    if (!f || !insideFootprint(t, f, o.x, z)) continue;
    const u = (o.x - t.x) / f.along;
    const w = (z - depthOf(t)) / f.deep;
    const k = Math.hypot(u, w);
    // (Right at its middle: back the way it came.)
    const [eu, ew] = k > 1e-6 ? [u / k, w / k] : (() => {
      const sp = Math.hypot(o.vx, vz) || 1;
      return [-o.vx / sp, -vz / sp];
    })();
    o.x = t.x + eu * f.along * 1.001;
    z = depthOf(t) + ew * f.deep * 1.001;
    // (The way straight out of an ellipse there.)
    let nx = eu / f.along;
    let nz = ew / f.deep;
    const n = Math.hypot(nx, nz);
    nx /= n;
    nz /= n;
    const into = o.vx * nx + vz * nz;
    if (into < 0) {
      o.vx = (o.vx - 2 * into * nx) * BOUNCE_KEEP;
      vz = (vz - 2 * into * nz) * BOUNCE_KEEP;
    }
  }
  // (HH: off a solid piece of the room too: out to its edge, and the way it was going turned back off it.)
  const solids = groundSolids(s);
  if (solids.length && inAnySolid(solids, o.x, z)) {
    const c = clearOf(solids, o.x, z);
    const nx0 = c.x - o.x;
    const nz0 = depthOf(c) - z;
    const n = Math.hypot(nx0, nz0);
    o.x = c.x;
    z = depthOf(c);
    if (n > 1e-9) {
      const into = (o.vx * nx0 + vz * nz0) / n;
      if (into < 0) {
        o.vx = (o.vx - (2 * into * nx0) / n) * BOUNCE_KEEP;
        vz = (vz - (2 * into * nz0) / n) * BOUNCE_KEEP;
      }
    }
  }
  o.x = clampRoom(s, o.x);
  o.z = clampDepth(s, z);
  o.vx *= friction;
  vz *= friction;
  if (Math.hypot(o.vx, vz) < STOP_SPEED) stopRolling(o);
  else o.vz = vz;
}

/**
 * A thing rolling across a floor with an area (HH: the Hearth's deck), railed on every edge: it rolls both ways, stays up
 * there, and bounces back off the rails and the trunk, as off the floor's walls. (At the ramp's top it stops at the rail
 * too: nothing rolls down the ramp.)
 */
function rollOverDeck(s: SimState, o: WorldObject, area: NonNullable<Surface['area']>, friction: number): void {
  let vz = o.vz ?? 0;
  const x = o.x + o.vx / TICK_HZ;
  const z = depthOf(o) + vz / TICK_HZ;
  const p = onArea(area, solidsOf(s), x, z);
  const nx0 = p.x - x;
  const nz0 = p.z - z;
  const n = Math.hypot(nx0, nz0);
  if (n > 1e-9) {
    const into = (o.vx * nx0 + vz * nz0) / n;
    if (into < 0) {
      o.vx = (o.vx - (2 * into * nx0) / n) * BOUNCE_KEEP;
      vz = (vz - (2 * into * nz0) / n) * BOUNCE_KEEP;
    }
  }
  o.x = p.x;
  o.z = p.z;
  o.vx *= friction;
  vz *= friction;
  if (Math.hypot(o.vx, vz) < STOP_SPEED) stopRolling(o);
  else o.vz = vz;
}

/**
 * Where the pet wants to stand to act on an object: a spot on the floor (RR: along the room and, in a room with depth,
 * into it). It stands off a thing on the straight line from the thing to itself, so in a room with no depth that is the
 * side of the thing it is on, as it always was.
 */
export function standSpot(s: SimState, me: Critter, obj: WorldObject, verb: VerbName): Spot {
  const here = spotOf(me.pet);
  // Up on the platform: to a thing up there it walks along the top; anything else it does from where it is.
  // (The same up on the high shelf: R1.)
  const perch = perchOf(s, me);
  // (HH: up on a floor with an area, as on the floor: anywhere on it, and down the ramp to a thing on the ground.)
  if (perch?.area) return standOnArea(s, me, perch.area, obj, verb);
  if (perch) {
    if (obj.on !== perch.id) return here;
    const d = obj.x - me.pet.x;
    if (verb !== 'come' && Math.abs(d) <= me.genome.body.reach) return here;
    const reachBy = me.genome.body.reach * (verb === 'come' ? me.genome.body.comeStandOff : me.genome.body.standOff);
    return { ...here, x: onSurfaceX(s, perch, obj.x - (d >= 0 ? 1 : -1) * reachBy) };
  }
  // (On the ladder it goes where the ladder takes it.)
  if (me.pet.perch === LADDER) return here;
  // To a thing up on the high shelf: to the foot of the ladder, to climb it (R1).
  if (needsLadder(s, me, obj, verb)) return ladderFoot(s);
  // (A thing up on a shelf or the wall is reached from the floor in front of it, a thing on the floor where it is.)
  const at = floorUnder(s, obj);
  // To climb up, it goes right underneath.
  if (verb === 'climb') return at;
  // Lying or sleeping on the bed, or curled up with the doll: right where it is.
  if ((verb === 'rest' || verb === 'sleep') && (CLASSES[obj.cls] === 'bed' || CLASSES[obj.cls] === 'doll')) return at;
  // (HT: sitting on a seat, on top of it: the stool's cap, the bench's free end.)
  if (verb === 'rest' && restOf(obj.kind)) return seatSpot(obj, at);
  // Bouncing on the bed or the trampoline: on top of it.
  if (affordanceFor(s, me, verb, obj)?.onIt) return at;
  const dist = apart(at, here);
  // (Which way the thing is from it: standing off is back along that line.)
  const way = toward(here, at);
  // (GF: and never inside another solid thing's footprint: the urn stood off on the fountain's far side is reached from
  // its rim.)
  const off = (by: number): Spot => outOfThings(s, floorSpot(s, at.x - way.x * by, depthOf(at) - way.z * by), obj);
  // The other critter: beside it, never on top of it (C1a), whatever it does to it.
  if (obj.kind === 'critter') return off(me.genome.social.meetApart);
  // (RR: off a solid thing, at least at its edge along the way it comes, but never beyond its reach.)
  const reach = me.genome.body.reach;
  const f = footprintOf(s, obj);
  // (HH: a thing inside a solid piece of the room, the cauldron in the fire ring, is stood off at the piece's edge.)
  const solids = groundSolids(s);
  const piece = solids.length ? exitAlong(solids, at, { x: -way.x, z: -way.z }) : 0;
  // (GF: never inside a thing's own footprint, however big it is: the Hearth's fountain is wider than a critter's reach,
  // so it stands at its rim, and acts on it from there. A footprint inside its reach, as before.)
  const clear = (by: number): number => (piece > 0 ? Math.min(reach, Math.max(by, piece)) : f ? Math.max(Math.min(reach, by), 1 / Math.hypot(way.x / f.along, way.z / f.deep) + STAND_GAP) : by);
  // "Come" means right up close, even if it was already within reach.
  if (verb === 'come') return off(clear(reach * me.genome.body.comeStandOff));
  if (dist <= reach) return here;
  return off(clear(reach * me.genome.body.standOff));
}

/** HT: where a critter sits on a seat: on its top, the stool's middle; the bench's free end (garden.ts `BENCH_SEAT`). */
export function seatSpot(obj: WorldObject, at: Spot = { x: obj.x, z: obj.z }): Spot {
  if (obj.kind !== 'bench') return at;
  const z = depthOf(at) + BENCH_SEAT.z - (BENCH.z0 + BENCH.z1) / 2;
  return { x: at.x + BENCH_SEAT.x - (BENCH.x0 + BENCH.x1) / 2, ...(at.z !== undefined ? { z } : {}) };
}

/**
 * Where it stands to act on a thing from up on a floor with an area (HH: the Hearth's deck). A thing up there with it: as
 * on the floor, by it (onto the bed to sleep or lie on it, onto what it bounces on). A thing on the ground it reaches from
 * the floor: the top of the ramp, to go down. Anything else: where it is.
 */
function standOnArea(s: SimState, me: Critter, area: NonNullable<Surface['area']>, obj: WorldObject, verb: VerbName): Spot {
  const here = spotOf(me.pet);
  if (needsRampDown(s, me, obj, verb)) return downTop(s, me);
  if (obj.on !== me.pet.perch || obj.id === me.pet.holding) return here;
  const at = { x: obj.x, z: depthOf(obj) };
  const on = (x: number, z: number): Spot => onArea(area, solidsOf(s), x, z);
  if (verb === 'climb') return here;
  if ((verb === 'rest' || verb === 'sleep') && (CLASSES[obj.cls] === 'bed' || CLASSES[obj.cls] === 'doll')) return on(at.x, at.z);
  if (affordanceFor(s, me, verb, obj)?.onIt) return on(at.x, at.z);
  const way = toward(here, at);
  const off = (by: number): Spot => on(at.x - way.x * by, at.z - way.z * by);
  if (obj.kind === 'critter') return off(me.genome.social.meetApart);
  const reach = me.genome.body.reach;
  if (verb === 'come') return off(reach * me.genome.body.comeStandOff);
  if (apart(at, here) <= reach) return here;
  return off(reach * me.genome.body.standOff);
}

/**
 * Does it have to go down the ramp to do this to that (HH)? Up on the high floor, to touch a thing it reaches from the
 * floor (on it or on the low shelf), in a room with a ramp.
 */
export function needsRampDown(s: SimState, me: Critter, obj: WorldObject, verb: VerbName): boolean {
  return !!ROOMS[s.room].ramp && me.pet.perch === HIGH_SHELF && obj.id !== me.pet.holding && (obj.on === FLOOR || obj.on === LOW_SHELF) && (VERB_DEFS[verb].needsContact || !!affordanceFor(s, me, verb, obj)?.onIt);
}

/** A spot on the floor inside the walls: along the room, and into it in a room with depth (RR). */
export function floorSpot(s: SimState, x: number, z: number): Spot {
  return roomDepth(s) > 0 ? { x: clampRoom(s, x), z: clampDepth(s, z) } : { x: clampRoom(s, x) };
}

/**
 * The floor by a thing, for walking to it (RR). A thing on the floor: where it is. A thing up on a shelf, the platform or
 * the wall, in a room with depth: the floor under it, inside the walls (a wall is at depth 0, where nothing stands). In a
 * room with no depth, just where it is along the room.
 */
function floorUnder(s: SimState, obj: WorldObject): Spot {
  if (obj.z === undefined) return { x: obj.x };
  return obj.on === FLOOR || obj.kind === 'critter' ? { x: obj.x, z: obj.z } : { x: obj.x, z: clampDepth(s, obj.z) };
}

/**
 * Take one step toward a spot: `x` along the room and, in a room with depth, `z` into it (RR; left out, it keeps the
 * depth it is at). Returns true once there. Walking is tiring (slowly, and unpunished). In a room with no depth, and up
 * off the floor, straight there, whatever is in the way. On the floor of a room with depth it walks round solid things
 * and other critters (`steer`).
 */
export function walkToward(s: SimState, me: Critter, x: number, z: number = depthOf(me.pet)): boolean {
  const pet = me.pet;
  // Up on the platform it walks along the top, never off it.
  // (On the ladder it doesn't walk at all: the ladder moves it. R1.)
  if (pet.perch === LADDER) return false;
  const perch = perchOf(s, me);
  const area = perch?.area;
  if (area) {
    // (HH: anywhere on a floor with an area, off what rises through it.)
    const to = onArea(area, solidsOf(s), x, z);
    x = to.x;
    z = to.z;
  } else if (perch) {
    x = onSurfaceX(s, perch, x);
    z = perch.z ?? depthOf(pet);
  }
  // (Slower in some low states: hungry, tired or sore.)
  const stepSize = (me.genome.body.walkSpeed * lowMods(me).walk * cautionWalk(me) * (pet.holding >= 0 ? me.genome.body.carrySpeed : 1)) / TICK_HZ;
  const dx = x - pet.x;
  const dz = z - depthOf(pet);
  if (span(dx, dz) <= stepSize) {
    pet.x = x;
    setDepth(s, pet, z);
    return true;
  }
  // (RR: on the floor of a room with depth, every step goes by `steer`, even one straight along the room.)
  if (dz === 0 && (perch || !(roomDepth(s) > 0))) {
    // (Along the room only: every step in a room with no depth.)
    pet.facing = dx > 0 ? 1 : -1;
    pet.x = clampRoom(s, pet.x + pet.facing * stepSize);
  } else {
    // (RR: across the floor. It faces the way it goes along the room; straight toward you or away, the way it faced.)
    const d = Math.hypot(dx, dz);
    // (GA: across a fence only by its gap: first to the gap, when the straight way crosses it elsewhere.)
    const via = perch ? undefined : fenceVia(fencesOf(s, ROOMS[s.room].fences), pet, { x, z });
    const go = perch ? { x: dx / d, z: dz / d } : via ? steer(s, me, via.x, depthOf(via)) : steer(s, me, x, z);
    const was = { x: pet.x, z: depthOf(pet) };
    if (Math.abs(go.x) > 1e-9) pet.facing = go.x > 0 ? 1 : -1;
    if (area) {
      // (HH: a step across the area, kept on it.)
      const p = onArea(area, solidsOf(s), pet.x + go.x * stepSize, depthOf(pet) + go.z * stepSize);
      pet.x = p.x;
      pet.z = p.z;
    } else {
      pet.x = clampRoom(s, pet.x + go.x * stepSize);
      setDepth(s, pet, perch ? z : clampDepth(s, depthOf(pet) + go.z * stepSize));
      if (!perch) keepOffSolids(s, pet, x, z);
      if (!perch) keepOffThings(s, me, x, z);
      if (!perch && ROOMS[s.room].fences) setDepth(s, pet, depthOf(keepFenceSide(fencesOf(s, ROOMS[s.room].fences), was, pet)));
    }
  }
  // (Walking is effort a unit, and carrying something more on top: the body's rows, through its converter.)
  exert(me, stepSize * walkEffort(me.genome, pet.holding >= 0));
  return false;
}

/**
 * A step on the ground never ends inside a solid piece of the room (HH): out to its nearest clear edge, as at a wall, so
 * it slides along it. Not a piece the goal itself is inside: it may walk in to that, as to a thing's own footprint.
 */
function keepOffSolids(s: SimState, pet: Spot, gx: number, gz: number): void {
  const solids = groundSolids(s).filter((p) => !insideSolid(p, gx, gz));
  if (!solids.length || !inAnySolid(solids, pet.x, depthOf(pet))) return;
  const c = clearOf(solids, pet.x, depthOf(pet), (x, z) => x === clampRoom(s, x) && z === clampDepth(s, z));
  pet.x = clampRoom(s, c.x);
  setDepth(s, pet, clampDepth(s, depthOf(c)));
}

/**
 * GF: after everything that moved it this tick (a walk, being jostled by the other), a critter on the ground is never
 * inside a solid thing's footprint (not one it steps up onto): out to its edge. The Hearth's fountain is wider than a
 * critter's reach, so nothing else kept it out.
 */
export function keepOutOfThings(s: SimState, me: Critter): void {
  if (!(roomDepth(s) > 0) || me.pet.perch !== FLOOR || me.pet.dead) return;
  const p = outOfThings(s, { x: me.pet.x, z: depthOf(me.pet) }, undefined);
  if (p.x === me.pet.x && depthOf(p) === depthOf(me.pet)) return;
  me.pet.x = p.x;
  setDepth(s, me.pet, depthOf(p));
}

/** GF: a spot inside a solid thing's footprint (not `but`, nor one it steps up onto) moved out to its edge, nearest way. */
function outOfThings(s: SimState, p: Spot, but: WorldObject | undefined): Spot {
  if (!(roomDepth(s) > 0)) return p;
  for (const o of s.objects) {
    const f = o === but ? undefined : footprintOf(s, o);
    if (!f || f.top !== undefined || !insideFootprint(o, f, p.x, depthOf(p))) continue;
    const dx = p.x - o.x;
    const dz = depthOf(p) - depthOf(o);
    const n = Math.hypot(dx / f.along, dz / f.deep);
    const [ux, uz] = n > 1e-9 ? [dx / n, dz / n] : [f.along, 0];
    return floorSpot(s, o.x + ux * (1 + STAND_GAP / Math.max(f.along, f.deep)), depthOf(o) + uz * (1 + STAND_GAP / Math.max(f.along, f.deep)));
  }
  return p;
}

/**
 * GF: nor inside a solid thing's footprint (the Hearth's big fountain, the gong), unless the goal is inside it (it may
 * walk in to that) or the thing is one it steps up onto: out to its edge, along the line from its middle.
 */
function keepOffThings(s: SimState, me: Critter, gx: number, gz: number): void {
  const pet = me.pet;
  for (const o of s.objects) {
    const f = footprintOf(s, o);
    if (!f || f.top !== undefined || o.id === pet.holding) continue;
    if (!insideFootprint(o, f, pet.x, depthOf(pet)) || insideFootprint(o, f, gx, gz)) continue;
    const dx = pet.x - o.x;
    const dz = depthOf(pet) - depthOf(o);
    const n = Math.hypot(dx / f.along, dz / f.deep);
    const [ux, uz] = n > 1e-9 ? [dx / n, dz / n] : [f.along, 0];
    pet.x = clampRoom(s, o.x + ux * 1.001);
    setDepth(s, pet, clampDepth(s, depthOf(o) + uz * 1.001));
  }
}

/** Something in the way of a walk (RR): an ellipse round a middle, half its size each way. */
interface InTheWay {
  x: number;
  z: number;
  along: number;
  deep: number;
}

/** The solid things and the other critters on the floor a walk from here to the goal may have to go round (RR). */
function inTheWay(s: SimState, me: Critter, gx: number, gz: number): InTheWay[] {
  const pet = me.pet;
  const px = pet.x;
  const pz = depthOf(pet);
  const out: InTheWay[] = [];
  const add = (c: Spot, along: number, deep: number): void => {
    // (Not one it is inside, or is walking into: then straight, as before. Too near it, or a goal too near it, to go
    // round with room to spare, it goes round the thing itself: so a goal tucked in among things can still be got to.)
    if (insideFootprint(c, { along, deep }, px, pz) || insideFootprint(c, { along, deep }, gx, gz)) return;
    const grown = !insideFootprint(c, { along, deep }, px, pz, BODY_HALF) && !insideFootprint(c, { along, deep }, gx, gz, 2 * BODY_HALF);
    out.push({ x: c.x, z: depthOf(c), along: along + (grown ? BODY_HALF : 0), deep: deep + (grown ? BODY_HALF : 0) });
  };
  for (const o of s.objects) {
    const f = footprintOf(s, o);
    if (f) add(o, f.along, f.deep);
  }
  for (const other of s.critters) if (other !== me && other.pet.perch === FLOOR) add(other.pet, CRITTER_FOOTPRINT, CRITTER_FOOTPRINT);
  // (HH: and the solid pieces of the room, as circles.)
  for (const c of asCircles(groundSolids(s))) add(c, c.r, c.r);
  return out;
}

/** An angle, wrapped to between -π and π. */
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Which way to step this tick to get to the goal on the floor of a room with depth (RR), as a step one unit long. No
 * memory: each tick it looks again. Straight there, unless something solid (or another critter) is in the way; then
 * just past it, on the side the straight line already passes nearer to (a fixed side when dead on), and past whatever
 * is in the way of that too. A side that would take it through a wall is no way round. With no way round it walks
 * straight, as before RR, so it is never stuck.
 */
function steer(s: SimState, me: Critter, gx: number, gz: number): { x: number; z: number } {
  const px = me.pet.x;
  const pz = depthOf(me.pet);
  const dx = gx - px;
  const dz = gz - pz;
  const dist = Math.hypot(dx, dz);
  const straight = { x: dx / dist, z: dz / dist };
  // (Within about a body of the goal, straight there: it may brush what is beside it, but it never circles a goal tucked
  // in among things.)
  if (dist < 2 * BODY_HALF) return straight;
  const ahead = Math.atan2(dz, dx);
  // Each thing in the way as the arc of ways from here that run into it (from its two tangents), relative to straight.
  const arcs: { mid: number; lo: number; hi: number; near: number; end: number; far: number }[] = [];
  for (const b of inTheWay(s, me, gx, gz)) {
    const cx = b.x - px;
    const cz = b.z - pz;
    const centre = Math.hypot(cx, cz);
    // (Only what is nearer than the goal.)
    const size = Math.max(b.along, b.deep);
    if (centre - size >= dist) continue;
    // (Squashed so it is round: there the tangents are easy, and a straight line stays straight.)
    const ux = -cx / b.along;
    const uz = -cz / b.deep;
    const d = Math.hypot(ux, uz);
    const half = Math.asin(Math.min(1, 1 / d));
    const aim = Math.atan2(-uz, -ux);
    const mid = wrap(Math.atan2(cz, cx) - ahead);
    const sides = [aim - half, aim + half].map((a) => wrap(Math.atan2(Math.sin(a) * b.deep, Math.cos(a) * b.along) - ahead - mid));
    // (`near` and `end`: about where along the way it begins and ends; `far`: about how far it is to get past it.)
    arcs.push({ mid, lo: mid + Math.min(...sides), hi: mid + Math.max(...sides), near: centre - size, end: centre + size, far: Math.sqrt(Math.max(0, centre * centre - b.along * b.deep)) });
  }
  const blocks = (a: (typeof arcs)[number], angle: number): boolean => {
    const off = wrap(angle - a.mid);
    return off > a.lo - a.mid && off < a.hi - a.mid;
  };
  // The nearest thing in the way of a step this way, of those that begin before `before`.
  const firstIn = (angle: number, before: number): (typeof arcs)[number] | undefined => {
    let best: (typeof arcs)[number] | undefined;
    for (const a of arcs) if (a.near < before && blocks(a, angle) && (!best || a.near < best.near)) best = a;
    return best;
  };
  // (HH: a room's solid pieces come as chains of circles, so round them takes more hops than round a thing or two.)
  const hops = solidsOf(s) ? 48 : 6;
  const first = firstIn(0, Infinity);
  if (!first) {
    if (me.pet.round !== undefined) delete me.pet.round;
    return straight;
  }
  // Round one side: past what is in the way, then past what is in the way of that, and so on (a few at most). What is
  // beyond the thing it goes round is for later: it looks again each step.
  const round = (side: 1 | -1): number | null => {
    let angle = 0;
    let last = first;
    let before = Infinity;
    for (let i = 0; i < hops; i++) {
      const hit = firstIn(angle, before);
      if (!hit) break;
      last = hit;
      before = Math.max(i === 0 ? -Infinity : before, hit.end);
      angle = (side > 0 ? hit.hi : hit.lo) + side * 0.02;
      if (Math.abs(angle) > Math.PI * 0.95) return null;
    }
    if (firstIn(angle, before)) return null;
    // (A way round that runs into a wall before it is past the thing is no way round.)
    const run = Math.min(dist, last.far);
    const qx = px + Math.cos(ahead + angle) * run;
    const qz = pz + Math.sin(ahead + angle) * run;
    const inside = qx >= ROOM_MARGIN - 0.5 && qx <= roomWidth(s) - ROOM_MARGIN + 0.5 && qz >= ROOM_MARGIN - 0.5 && qz <= roomDepth(s) - ROOM_MARGIN + 0.5;
    return inside ? angle : null;
  };
  const left = round(1);
  const right = round(-1);
  if (left === null && right === null) return straight;
  // (The side it is already going round by, while that is still a way round; else the nearer way.)
  const kept = me.pet.round === 1 ? left : me.pet.round === -1 ? right : null;
  const side = kept !== null ? (me.pet.round as 1 | -1) : right === null || (left !== null && Math.abs(left) <= Math.abs(right) + 1e-9) ? 1 : -1;
  me.pet.round = side;
  const angle = side > 0 ? left! : right!;
  return { x: Math.cos(ahead + angle), z: Math.sin(ahead + angle) };
}

/**
 * Put down whatever it is holding, where it is. A thing put down somewhere belongs there now (food keeps its plate).
 * Dropped, it catches the eye (twelfth pass), unless it is the player taking it.
 */
export function letGo(s: SimState, me: Critter, ev: SimEvent[], byYou = false): void {
  const o = s.objects.find((x) => x.id === me.pet.holding);
  me.pet.holding = -1;
  if (!o) return;
  stopRolling(o);
  if (!byYou) catchEye(s, o, me.genome.world.dropCatch);
  // Up on the platform (or the high shelf), it puts it down up there.
  const perch = perchOf(s, me);
  o.on = perch && (perch.area ? canGoOnHighFloor(o.kind) : canGoOnPlatform(o.kind)) ? perch.id : FLOOR;
  if (perch && o.on !== FLOOR) putOnSurface(s, perch, o, o.x);
  // (HH: never inside a solid piece of the room.)
  else if (o.z !== undefined && groundSolids(s).length) putOnFloor(s, o, o.x, o.z);
  else if (o.z !== undefined) o.z = clampDepth(s, o.z);
  // (HT: put down by a free lantern hook it reaches from the ground, a candle lantern or a starfly jar is hung there.)
  const hook = !byYou && me.pet.perch === FLOOR && canHang(o.kind) ? hookInReach(s, me, o.id) : -1;
  if (hook >= 0) {
    const h = surfaceOf(s, HOOK - hook)!;
    putOnSurface(s, h, o, h.mid);
    o.on = h.id;
  }
  if (o.kind !== 'food') homeHere(o);
  ev.push({ type: 'holding', tick: s.tick, kind: o.kind, held: false });
  if (hook >= 0) ev.push({ type: 'moved', tick: s.tick, kind: o.kind, x: o.x, ...(o.z !== undefined ? { z: o.z } : {}), on: false, hook, by: me.id });
  // Put down by a thing it goes with, it glimmers, and pays (thirteenth pass).
  if (!byYou) placed(s, me, o, ev);
}

/** HT: is this lantern hook free (nothing hangs on it but, perhaps, `but`)? */
export function hookFree(s: SimState, on: number, but = -1): boolean {
  return !s.objects.some((t) => t.id !== but && t.present && t.on === on);
}

/** HT: can a critter on the ground reach what hangs on this hook (its hang point no higher than `HOOK_REACH`)? */
export function hookReachable(s: SimState, on: number): boolean {
  const h = ROOMS[s.room].hooks?.[hookIndex(on)];
  return !!h && h.y <= HOOK_REACH;
}

/** HT: the free hook a critter on the ground is within reach of, that it reaches (its index), or -1. */
function hookInReach(s: SimState, me: Critter, but: number): number {
  const hooks = ROOMS[s.room].hooks ?? [];
  return hooks.findIndex((h, i) => h.y <= HOOK_REACH && hookFree(s, HOOK - i, but) && apart(me.pet, h) <= me.genome.body.reach);
}

/**
 * What it holds goes where it goes. Holding the doll is a comfort. Holding something that hurts (a candle that has
 * just been lit) hurts the way touching it does, and it lets go.
 */
export function tickHolding(s: SimState, me: Critter, ev: SimEvent[]): void {
  const pet = me.pet;
  if (pet.holding < 0) return;
  const o = s.objects.find((x) => x.id === pet.holding);
  if (!o || !o.present) {
    pet.holding = -1;
    return;
  }
  o.x = clampRoom(s, pet.x + pet.facing * me.genome.body.holdAhead);
  // (RR: at the depth it is at.)
  setDepth(s, o, pet.z);
  stopRolling(o);
  // (Only a thing that can be held is ever held: lighting a held candle puts it down first. This is a safety net.)
  const grip = affordanceFor(s, me, 'grab', o);
  if (grip && grip.physical !== 'grab') {
    letGo(s, me, ev);
    return;
  }
  // Holding or carrying the doll passes the time, and tires it (twelfth pass: it no longer eases loneliness, Rob 11/20;
  // that comes from its squeak). Holding the ball passes the time too.
  const w = me.genome.world;
  if (o.kind === 'doll') {
    applyDriveChanges(s, me, { boredom: -w.dollHoldFunPerSec }, 1 / TICK_HZ, 'holding the doll', ev);
    driftDrive(me, TIREDNESS, w.dollHoldTirePerSec / TICK_HZ);
  } else if (o.kind === 'ball') applyDriveChanges(s, me, { boredom: -w.ballHoldFunPerSec }, 1 / TICK_HZ, 'holding the ball', ev);
}

/**
 * Up high (R1: the platform, the high shelf or the ladder) for a tick, then how high it stands now, from its place.
 *
 * Up on the floating platform or the high shelf it may fall, only by an edge (FL): a small chance each tick, more while it
 * bounces about, pushes or hits. A fall from the platform makes it sore, scared and upset; from the high shelf (or the ladder) it is a
 * small knock. Either way the rises punish whatever it was doing on that shelf or platform, and only there (FL).
 */
export function tickPerch(s: SimState, me: Critter, ev: SimEvent[]): void {
  if (me.pet.perch === LADDER) tickLadder(s, me, ev);
  else if (me.pet.perch !== FLOOR) tickUpHigh(s, me, ev);
  tickEdge(s, me);
  settleUp(s, me);
}

/**
 * By an edge up high (FL), a short, capped scare: fear rises a little a second, quietly, to no more than `edgeFearMax` in
 * all. What the edge gave it goes again once it has stepped back, got down or fallen, so nothing piles up, however often
 * it goes back.
 */
function tickEdge(s: SimState, me: Critter): void {
  const w = me.genome.world;
  const before = me.chem.drives[FEAR];
  if (atEdge(s, me)) {
    if (before < w.edgeFearMax) driftDrive(me, FEAR, Math.min(w.edgeScarePerSec / TICK_HZ, w.edgeFearMax - before));
    me.pet.edgeScare += Math.max(0, me.chem.drives[FEAR] - before);
  } else if (me.pet.edgeScare > 0) {
    const eased = Math.min(me.pet.edgeScare, w.edgeEasePerSec / TICK_HZ);
    driftDrive(me, FEAR, -eased);
    me.pet.edgeScare -= eased;
  }
  // (Never more than the fear there is: a pat, or your hand, may have eased it already.)
  me.pet.edgeScare = Math.min(me.pet.edgeScare, me.chem.drives[FEAR]);
}

function tickUpHigh(s: SimState, me: Critter, ev: SimEvent[]): void {
  const pet = me.pet;
  const w = me.genome.world;
  const shelf = pet.perch === HIGH_SHELF;
  // (HH: a floor with an area, the Hearth's deck, is a floor, not a perch: no fun in being up there, railed, no falls.)
  if (perchOf(s, me)?.area) return;
  // Being up there is fun in itself, for as long as it stays: so it lingers (Rob, 11/20). (Up on the high shelf too.)
  applyDriveChanges(s, me, { boredom: -w.platformFunPerSec }, 1 / TICK_HZ, shelf ? 'up on the high shelf' : 'up on the platform', ev);
  // (FL: away from the edges, it never falls.)
  if (!atEdge(s, me)) return;
  const verb = VERBS[pet.action] as VerbName;
  const busy = pet.phase === 'act' && (verb === 'jump' || verb === 'push' || verb === 'hit');
  const chance = (w.fallChancePerSec * (busy ? w.fallBusyTimes : 1)) / TICK_HZ;
  if (nextRandom(s) >= chance) return;
  // (Over the edge it is by: FL.)
  const over = nearerEnd(s, me);
  if (shelf) {
    pet.x = over.x;
    return knock(s, me, ev, 'high shelf');
  }
  blamePlace(me, pet.perch);
  pet.perch = -1;
  pet.x = clampRoom(s, over.x + over.dir * me.genome.body.reach * me.genome.body.standOff);
  if (pet.z !== undefined) pet.z = clampDepth(s, pet.z);
  const onBed = landOn(s, me, { pain: w.fallHurt, fear: w.fallScare, distress: w.fallUpset }, 'fell off the platform (ow!)', ev);
  ev.push({ type: 'fell', tick: s.tick, ...onBed });
  // Whatever it was doing up there is over.
  finishAction(s, me);
}

/**
 * It lands (FL). On the floor the whole fall lands; on a soft thing (HT: the bed, the stool), none of it. What it learns is kept apart, and sticks to
 * the shelf or platform it fell from (`fallLesson`): not to every height, nor to the floor it is on now.
 */
function landOn(s: SimState, me: Critter, hurt: { pain: number; fear: number; distress?: number }, note: string, ev: SimEvent[]): { onBed?: true; onto?: KindName } {
  // (HT: onto a soft thing, the bed or the stool, nothing of it lands: soft.ts. Until HT the bed let a quarter land.)
  const soft = softUnder(s, me.genome, me.pet);
  if (soft) return soft.kind === 'bed' ? { onBed: true, onto: soft.kind } : { onto: soft.kind };
  const fear = me.chem.drives[FEAR];
  const punished = me.chem.punishment;
  me.chem.punishment = 0;
  applyDriveChanges(s, me, hurt, 1, note, ev);
  me.chem.fallLesson = Math.max(me.chem.fallLesson, me.chem.punishment);
  me.chem.punishment = punished;
  frightWakes(me, me.chem.drives[FEAR] - fear);
  return {};
}

/**
 * Does it have to climb the ladder to do this to that (R1)? From the floor, to touch a thing up on the high shelf, with
 * the ladder standing at the shelf.
 */
export function needsLadder(s: SimState, me: Critter, obj: WorldObject, verb: VerbName): boolean {
  // (HH: by a ramp to the high floor, sleeping up there too: in the bed, never from the floor under it.)
  // (And by a ramp, to bounce on the bed up there: onto it, never from the floor under it.)
  const ramp = !!ROOMS[s.room].ramp;
  return (verb !== 'sleep' || ramp) && me.pet.perch === FLOOR && obj.on === HIGH_SHELF && (VERB_DEFS[verb].needsContact || (ramp && !!affordanceFor(s, me, verb, obj)?.onIt)) && ladderReaches(s);
}

/** At the foot of the ladder, it starts up it (R1). False if the ladder doesn't reach the high shelf now. */
export function startClimb(s: SimState, me: Critter): boolean {
  if (!s.structure || !ladderReaches(s)) return false;
  me.pet.perch = LADDER;
  me.pet.ladder = 1;
  onTheLadder(s, me);
  // (HH: at the ramp's foot, on the ground.)
  if (ROOMS[s.room].ramp) me.pet.up = 0;
  return true;
}

/**
 * Where a critter up on the high floor goes to get down (HH): the slide's mouth, in a room with a slide when it is bored
 * enough (`SLIDE_FROM_BOREDOM`); otherwise the top of the ramp (or of the ladder).
 */
export function downTop(s: SimState, me: Critter): Spot {
  const sl = ROOMS[s.room].slide;
  if (sl && me.pet.perch === HIGH_SHELF && me.chem.drives[BOREDOM] >= SLIDE_FROM_BOREDOM) return { x: sl.top.x, z: sl.top.z };
  return ladderTop(s);
}

/** Down from the high shelf (R1): by the ladder if it stands there, or it hops down, and that is a knock. */
export function downFromShelf(s: SimState, me: Critter, ev: SimEvent[]): void {
  if (!s.structure || !ladderReaches(s)) return knock(s, me, ev, 'hop');
  // (HH: by the slide, when it stands at the slide's mouth rather than the ramp's top.)
  const sl = ROOMS[s.room].slide;
  if (sl && me.pet.perch === HIGH_SHELF && apart(me.pet, sl.top) < apart(me.pet, ladderTop(s))) {
    me.pet.perch = LADDER;
    me.pet.ladder = SLIDING;
    me.pet.x = sl.top.x;
    setDepth(s, me.pet, sl.top.z);
    me.pet.up = sl.top.up;
    return;
  }
  me.pet.perch = LADDER;
  me.pet.ladder = -1;
  me.pet.up = PIECE_DEFS.highShelf.height;
  onTheLadder(s, me);
}

/** On the ladder it is where the ladder is (RR: along the room and, in a room with depth, into it). */
function onTheLadder(s: SimState, me: Critter): void {
  // (HH: on a ramp, at its foot going up, at its top coming down, and as high as it is there.)
  const ramp = ROOMS[s.room].ramp;
  if (ramp) {
    const at = rampSpot(ramp, me.pet.ladder > 0 ? 0 : rampLength(ramp));
    me.pet.x = at.x;
    me.pet.z = at.z;
    me.pet.up = at.up;
    return;
  }
  const foot = ladderFoot(s);
  me.pet.x = foot.x;
  if (foot.z !== undefined) me.pet.z = foot.z;
}

/**
 * A tick on the ladder (R1): it climbs on up (or down) at its climbing speed, which tires it as walking does. It may
 * slip, the same chance a second as falling off the platform. Going up, if the ladder no longer reaches the shelf (you
 * moved the shelf), it comes back down. At the top it steps onto the high shelf; at the bottom, onto the floor. Whatever
 * it set out to do carries on from there (its action waits while it climbs).
 */
function tickLadder(s: SimState, me: Critter, ev: SimEvent[]): void {
  if (ROOMS[s.room].ramp) return tickRamp(s, me, ev);
  const pet = me.pet;
  const g = me.genome;
  if (pet.ladder > 0 && !ladderReaches(s)) pet.ladder = -1;
  if (nextRandom(s) < g.world.fallChancePerSec / TICK_HZ) return knock(s, me, ev, 'ladder');
  const step = (g.body.climbSpeed * lowMods(me).walk) / TICK_HZ;
  exert(me, step * walkEffort(g, pet.holding >= 0));
  const top = PIECE_DEFS.highShelf.height;
  pet.up = Math.min(top, Math.max(0, pet.up + (pet.ladder > 0 ? 1 : -1) * step));
  if (pet.ladder > 0 && pet.up >= top) {
    pet.perch = HIGH_SHELF;
    pet.ladder = 0;
    pet.x = ladderTopX(s);
    // (RR: up on the shelf, at the shelf's depth.)
    const top = surfaceOf(s, HIGH_SHELF);
    if (top && top.z !== undefined) pet.z = top.z;
    ev.push({ type: 'climbed', tick: s.tick, up: true });
  } else if (pet.ladder < 0 && pet.up <= 0) {
    pet.perch = FLOOR;
    pet.ladder = 0;
    cameDownFrom(me, HIGH_SHELF);
    ev.push({ type: 'climbed', tick: s.tick, up: false });
  }
}

/**
 * A tick on the ramp (HH): it walks on up (or down) along the ramp's middle line at its walking speed, with walking's
 * effort, its height rising with the slope and flat across the landing. Railed: it never slips. At the top it steps onto
 * the high floor; at the foot, onto the ground (no wariness: it only walked down). Whatever it set out to do carries on
 * from there, as from the ladder.
 */
function tickRamp(s: SimState, me: Critter, ev: SimEvent[]): void {
  if (me.pet.ladder === SLIDING) return tickSlide(s, me, ev);
  const ramp = ROOMS[s.room].ramp!;
  const pet = me.pet;
  const g = me.genome;
  const step = (g.body.walkSpeed * lowMods(me).walk * cautionWalk(me) * (pet.holding >= 0 ? g.body.carrySpeed : 1)) / TICK_HZ;
  exert(me, step * walkEffort(g, pet.holding >= 0));
  const length = rampLength(ramp);
  const d = Math.min(length, Math.max(0, rampDistance(ramp, pet.x, depthOf(pet)) + (pet.ladder > 0 ? 1 : -1) * step));
  const at = rampSpot(ramp, d);
  if (Math.abs(at.x - pet.x) > 1e-9) pet.facing = at.x > pet.x ? 1 : -1;
  pet.x = at.x;
  pet.z = at.z;
  pet.up = at.up;
  // (Off the ramp, the walk on to what it set out for is a fresh leg: it has as long again to get there, as a walk
  // across the room has. The ramp is a long way round, and the deck's far end a long way from its top.)
  if (pet.ladder > 0 && d >= length) {
    pet.perch = HIGH_SHELF;
    pet.ladder = 0;
    pet.phaseTicks = 0;
    settleUp(s, me);
    ev.push({ type: 'climbed', tick: s.tick, up: true });
  } else if (pet.ladder < 0 && d <= 0) {
    pet.perch = FLOOR;
    pet.ladder = 0;
    pet.phaseTicks = 0;
    settleUp(s, me);
    ev.push({ type: 'climbed', tick: s.tick, up: false });
  }
}

/**
 * A tick on the slide (HH): down its middle line, `SLIDE_SPEED_TIMES` its walking speed, with no effort, its height
 * falling along the chute. Railed and polished: never a fall, no pain, no fear, no lesson. At the foot it is on the
 * ground, and the ride has eased its boredom as much as a bounce on the trampoline does. Whatever it set out to do
 * carries on from there, as off the ramp. Nothing goes up a slide.
 */
function tickSlide(s: SimState, me: Critter, ev: SimEvent[]): void {
  const pet = me.pet;
  const sl = ROOMS[s.room].slide;
  // (No slide in this room: it walks down the ramp from here.)
  if (!sl) {
    pet.ladder = -1;
    return;
  }
  const run = slideLength(sl);
  const d = Math.min(run, slideDistance(sl, pet.x, depthOf(pet)) + (me.genome.body.walkSpeed * SLIDE_SPEED_TIMES) / TICK_HZ);
  const at = slideSpot(sl, d);
  if (Math.abs(at.x - pet.x) > 1e-9) pet.facing = at.x > pet.x ? 1 : -1;
  pet.x = at.x;
  setDepth(s, pet, at.z);
  pet.up = at.up;
  if (d >= run) {
    pet.perch = FLOOR;
    pet.ladder = 0;
    pet.phaseTicks = 0;
    settleUp(s, me);
    applyDriveChanges(s, me, { boredom: -me.genome.world.trampolineFun }, 1, 'slid down the slide (whee!)', ev);
    ev.push({ type: 'climbed', tick: s.tick, up: false });
  }
}

/**
 * A knock (R1): it fell off the ladder or the high shelf, or hopped down from the shelf with no ladder there. It lands on
 * the floor below, a little sore and a little scared (punished, as any rise is), and whatever it was doing is over.
 */
export function knock(s: SimState, me: Critter, ev: SimEvent[], from: 'ladder' | 'high shelf' | 'hop'): void {
  const pet = me.pet;
  const w = me.genome.world;
  blamePlace(me, HIGH_SHELF);
  pet.perch = FLOOR;
  pet.ladder = 0;
  if (pet.z !== undefined) pet.z = clampDepth(s, pet.z);
  settleUp(s, me);
  const note = from === 'hop' ? 'hopped down from the high shelf (ow!)' : `fell off the ${from} (ow!)`;
  const onBed = landOn(s, me, { pain: w.knockHurt, fear: w.knockScare }, note, ev);
  ev.push({ type: 'fell', tick: s.tick, from: from === 'hop' ? 'high shelf' : from, ...onBed });
  finishAction(s, me);
}

/**
 * The player moves a piece of the room's structure (R1, RL4): its middle to x, inside the walls. What is on a shelf goes
 * with it, a critter up on the high shelf included. Taking the ladder away while a critter is on it, it falls (a knock).
 * The stoop takes nothing along: what stands where it is now stands on it.
 */
export function movePiece(s: SimState, piece: PieceName, x: number, ev: SimEvent[], z?: number): void {
  if (!s.structure || !PIECES.includes(piece) || typeof x !== 'number' || !Number.isFinite(x)) return;
  // (HH: a ramp and a high floor with an area are fixed: the Hearth's ramp and deck don't move.)
  if ((piece === 'ladder' && ROOMS[s.room].ramp) || (piece === 'highShelf' && ROOMS[s.room].highFloor)) return;
  const half = PIECE_DEFS[piece].half;
  const to = Math.min(roomWidth(s) - ROOM_MARGIN - half, Math.max(ROOM_MARGIN + half, x));
  const was = s.structure[piece];
  // (RR: and into the room, in a room with depth. The low shelf may hang on the back wall, at no depth at all.)
  const deeper = s.structureZ && typeof z === 'number' && Number.isFinite(z) ? Math.min(roomDepth(s) - ROOM_MARGIN, Math.max(0, z)) : undefined;
  const wasDeep = s.structureZ?.[piece];
  if (to === was && (deeper === undefined || deeper === wasDeep)) return;
  s.structure[piece] = to;
  if (s.structureZ && deeper !== undefined) s.structureZ[piece] = deeper;
  if (piece === 'ladder') eachLiving(s, ev, (me) => {
    if (me.pet.perch === LADDER) knock(s, me, ev, 'ladder');
  });
  // (One that died on the ladder lies at its foot, rather than floating where the ladder was: R1 review, 11/21.)
  if (piece === 'ladder') for (const me of s.critters) {
    if (!me.pet.dead || me.pet.perch !== LADDER) continue;
    me.pet.perch = FLOOR;
    me.pet.ladder = 0;
    me.pet.up = 0;
  }
  if (piece === 'highShelf') surfaceMoved(s, HIGH_SHELF, to - was, true);
  if (piece === 'lowShelf') surfaceMoved(s, LOW_SHELF, to - was, true);
  for (const me of s.critters) if (!me.pet.dead) settleUp(s, me);
  ev.push({ type: 'pieceMoved', tick: s.tick, piece, x: to, ...(s.structureZ ? { z: s.structureZ[piece] } : {}) });
}
