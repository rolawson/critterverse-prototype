// Movement and placement: where it stands to act on something, walking, holding and putting down, the player taking or
// holding up a thing, the platform and the fall, and things rolling about the room.

import { applyDriveChanges, driftDrive } from './chemistry.ts';
import { walkEffort } from './body.ts';
import { lowMods } from './low.ts';
import { nextRandom } from './rng.ts';
import type { Critter, SimEvent, SimState, VerbName, WorldObject } from './types.ts';
import { CLASSES, TICK_HZ, VERBS } from './types.ts';
import { PLATFORM_HALF_WIDTH, canGoOnPlatform, ROOMS, BALL_FRICTION_PER_SEC, BOUNCE_KEEP, ROOM_MARGIN, STOP_SPEED } from './world.ts';
import { FEAR, TIREDNESS } from './base.ts';
import { critterById, eachLiving, living, scheduleRedecide, tag } from './critters.ts';
import { exert, finishAction } from './effects.ts';
import { clampRoom, onPlatformX, perchOf, roomWidth, worldGenome } from './room.ts';
import { catchEye, inSight, showThing } from './sight.ts';
import { frightWakes, wakeUp } from './sleep.ts';
import { affordanceFor } from './things/affordance.ts';
import { landed, placed } from './things/glimmers.ts';
import { plantAtWindow } from './things/plant.ts';

/**
 * The player is taking this thing (to move it, or to hold it up): a critter with it in its mouth lets go, one asleep on
 * it wakes, and one in the middle of doing something to it stops (up on the platform, it rides along).
 */
function takenFrom(s: SimState, me: Critter, o: WorldObject, ev: SimEvent[]): void {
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

/** Moving the platform takes every critter up on it, and everything on it, along. */
function platformMoved(s: SimState, o: WorldObject, dx: number, homes: boolean): void {
  for (const me of s.critters) if (me.pet.perch === o.id) me.pet.x = onPlatformX(s, o, me.pet.x + dx);
  for (const t of s.objects) {
    if (t.on !== o.id) continue;
    t.x = onPlatformX(s, o, t.x + dx);
    if (homes && t.kind !== 'food') t.homeX = t.x;
  }
}

/** The player picks a thing up and puts it down elsewhere. It belongs there now. (Not the player's own hand.) */
export function moveThing(s: SimState, id: number, x: number, ontoId: number | undefined, ev: SimEvent[]): void {
  const g = worldGenome(s);
  const o = s.objects.find((t) => t.id === id);
  if (!o || !o.present || o.kind === 'hand' || typeof x !== 'number' || !Number.isFinite(x)) return;
  // Put up on the floating platform? Only a thing that can go up, onto a platform that is there.
  const onto = typeof ontoId === 'number' && canGoOnPlatform(o.kind) ? s.objects.find((p) => p.id === ontoId && p.kind === 'platform' && p.present) : undefined;
  eachLiving(s, ev, (me) => takenFrom(s, me, o, ev));
  if (s.youHold === o.id) s.youHold = -1;
  caughtRolling(s, o, ev);
  const was = o.x;
  o.x = onto ? onPlatformX(s, onto, x) : clampRoom(s, x);
  o.on = onto ? onto.id : -1;
  // Put down in front of it, a thing catches its eye (twelfth pass; before, a thing you moved landed unseen).
  catchEye(s, o, g.world.dropCatch);
  // (The apple's plate stays on the floor: an apple put up there comes back on its plate once eaten.)
  if (!(onto && o.kind === 'food')) o.homeX = o.x;
  o.vx = 0;
  if (o.kind === 'platform') platformMoved(s, o, o.x - was, true);
  ev.push({ type: 'moved', tick: s.tick, kind: o.kind, x: o.x, on: o.on >= 0 });
  // Shown: put down where it can see it, it still counts as shown for a few seconds (fading, like pointing).
  eachLiving(s, ev, (me) => {
    if (inSight(s, me, o.x)) showThing(me, o.cls);
  });
  // Put next to a thing it goes with, it glimmers (thirteenth pass); you made the pair, so it pays nothing.
  // (The plant glimmers each time you put it down under a window: a drag holds it there first, so "was it already
  // under one?" can't be told from here. It pays nothing either way.)
  placed(s, null, o, ev);
  if (o.kind === 'plant') plantAtWindow(s, o, ev);
}

/**
 * The player holds a thing up by hand (drags it) at x: it moves with the hand, so the pet sees it move, and while it
 * is in its sight it counts as shown. The pet can't touch a thing in your hand. `id` -1 lets go of it where it is.
 */
export function holdByHand(s: SimState, id: number, x: number | undefined, ev: SimEvent[]): void {
  if (!Number.isInteger(id) || id < 0) {
    s.youHold = -1;
    return;
  }
  const o = s.objects.find((t) => t.id === id);
  if (!o || !o.present || o.kind === 'hand' || typeof x !== 'number' || !Number.isFinite(x)) return;
  if (s.youHold !== o.id) {
    // Taken from its mouth, or from under it.
    eachLiving(s, ev, (me) => takenFrom(s, me, o, ev));
    s.youHold = o.id;
    // (Lifted off the platform, it is in your hand now. The platform itself keeps what is on it.)
    if (o.kind !== 'platform') o.on = -1;
  }
  // (A thrown urn caught while it still rolls had already landed: it spilled where it was.)
  caughtRolling(s, o, ev);
  const was = o.x;
  o.x = clampRoom(s, x);
  o.vx = 0;
  if (o.kind === 'platform') platformMoved(s, o, o.x - was, false);
  // Moving in your hand, it catches the eye the way a moving thing does.
  if (Math.abs(o.x - was) > 0.3) catchEye(s, o, worldGenome(s).brain.movementPull);
  eachLiving(s, ev, (me) => {
    if (inSight(s, me, o.x)) showThing(me, o.cls);
  });
}

/**
 * The critter that set a rolling thing going (C1a: `movedBy`), if it is still alive; else the first one alive. None if
 * every critter has died.
 */
function rollerOf(s: SimState, o: WorldObject): Critter | null {
  const by = typeof o.movedBy === 'number' ? critterById(s, o.movedBy) : undefined;
  return by && !by.pet.dead ? by : (living(s)[0] ?? null);
}

/** A thrown urn picked up while it still rolls had already landed and spilled where it was (only a throw rolls it). */
export function caughtRolling(s: SimState, o: WorldObject, ev: SimEvent[]): void {
  const thrower = o.kind === 'urn' && o.vx !== 0 ? rollerOf(s, o) : null;
  if (thrower) landed(s, thrower, o, ev);
}

export function tickObjects(s: SimState, ev: SimEvent[]): void {
  const friction = Math.pow(BALL_FRICTION_PER_SEC, 1 / TICK_HZ);
  for (const o of s.objects) {
    if (!o.present && o.returnsAt >= 0 && s.tick >= o.returnsAt) {
      o.present = true;
      o.x = o.homeX;
      o.on = -1;
      o.vx = 0;
      o.returnsAt = -1;
    }
    // (In the player's hand, it goes where the hand goes.)
    if (o.id === s.youHold) continue;
    const rolling = o.vx !== 0;
    if (o.vx !== 0 && o.on >= 0) {
      // Rolling along the platform: off the end, it falls to the floor and rolls on from there.
      o.x += o.vx / TICK_HZ;
      const p = s.objects.find((x) => x.id === o.on);
      if (!p || Math.abs(o.x - p.x) > PLATFORM_HALF_WIDTH) {
        o.on = -1;
        o.homeX = o.x;
      }
      o.x = clampRoom(s, o.x);
      o.vx *= friction;
      if (Math.abs(o.vx) < STOP_SPEED) o.vx = 0;
    } else if (o.vx !== 0) {
      o.x += o.vx / TICK_HZ;
      // Rolling things bounce off the raised edge of the play mat (or the walls, if it has been taken off the mat).
      const [matLeft, matRight] = ROOMS[s.room].mat;
      const onMat = o.homeX >= matLeft && o.homeX <= matRight;
      const left = onMat ? matLeft : ROOM_MARGIN;
      const right = onMat ? matRight : roomWidth(s) - ROOM_MARGIN;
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
    // Where a thrown or rolled thing comes to rest is where it belongs now (the apple keeps its plate). A thing that
    // lives on the play mat stays one.
    if (rolling && o.vx === 0 && o.kind !== 'food') {
      const [matLeft, matRight] = ROOMS[s.room].mat;
      const onMat = o.homeX >= matLeft && o.homeX <= matRight;
      if (!onMat || (o.x >= matLeft && o.x <= matRight)) o.homeX = o.x;
    }
    // A thrown thing has landed (only the critter throws): the urn spills where it lands, and a thing that lands by one
    // it goes with glimmers (thirteenth pass).
    if (rolling && o.vx === 0) {
      const thrower = rollerOf(s, o);
      if (thrower) {
        const from = ev.length;
        landed(s, thrower, o, ev);
        tag(thrower, ev, from);
      }
    }
  }
}

/** Where the pet wants to stand to act on an object. */
export function standSpot(s: SimState, me: Critter, obj: WorldObject, verb: VerbName): number {
  // Up on the platform: to a thing up there it walks along the top; anything else it does from where it is.
  const perch = perchOf(s, me);
  if (perch) {
    if (obj.on !== perch.id) return me.pet.x;
    const d = obj.x - me.pet.x;
    if (verb !== 'come' && Math.abs(d) <= me.genome.body.reach) return me.pet.x;
    const reachBy = me.genome.body.reach * (verb === 'come' ? me.genome.body.comeStandOff : me.genome.body.standOff);
    return onPlatformX(s, perch, obj.x - (d >= 0 ? 1 : -1) * reachBy);
  }
  // To climb up, it goes right underneath.
  if (verb === 'climb') return obj.x;
  // Lying or sleeping on the bed, or curled up with the doll: right where it is.
  if ((verb === 'rest' || verb === 'sleep') && (CLASSES[obj.cls] === 'bed' || CLASSES[obj.cls] === 'doll')) return obj.x;
  // Bouncing on the bed or the trampoline: on top of it.
  if (affordanceFor(s, me, verb, obj)?.onIt) return obj.x;
  const dx = obj.x - me.pet.x;
  const side = dx >= 0 ? 1 : -1;
  // The other critter: beside it, never on top of it (C1a), whatever it does to it.
  if (obj.kind === 'critter') return clampRoom(s, obj.x - side * me.genome.social.meetApart);
  // "Come" means right up close, even if it was already within reach.
  if (verb === 'come') return clampRoom(s, obj.x - side * me.genome.body.reach * me.genome.body.comeStandOff);
  if (Math.abs(dx) <= me.genome.body.reach) return me.pet.x;
  return clampRoom(s, obj.x - side * me.genome.body.reach * me.genome.body.standOff);
}

/** Take one step toward x. Returns true once there. Walking is tiring (slowly, and unpunished). */
export function walkToward(s: SimState, me: Critter, x: number): boolean {
  const pet = me.pet;
  // Up on the platform it walks along the top, never off it.
  const perch = perchOf(s, me);
  if (perch) x = onPlatformX(s, perch, x);
  // (Slower in some low states: hungry, tired or sore.)
  const stepSize = (me.genome.body.walkSpeed * lowMods(me).walk * (pet.holding >= 0 ? me.genome.body.carrySpeed : 1)) / TICK_HZ;
  const dx = x - pet.x;
  if (Math.abs(dx) <= stepSize) {
    pet.x = x;
    return true;
  }
  pet.facing = dx > 0 ? 1 : -1;
  pet.x = clampRoom(s, pet.x + pet.facing * stepSize);
  // (Walking is effort a unit, and carrying something more on top: the body's rows, through its converter.)
  exert(me, stepSize * walkEffort(me.genome, pet.holding >= 0));
  return false;
}

/**
 * Put down whatever it is holding, where it is. A thing put down somewhere belongs there now (food keeps its plate).
 * Dropped, it catches the eye (twelfth pass), unless it is the player taking it.
 */
export function letGo(s: SimState, me: Critter, ev: SimEvent[], byYou = false): void {
  const o = s.objects.find((x) => x.id === me.pet.holding);
  me.pet.holding = -1;
  if (!o) return;
  o.vx = 0;
  if (!byYou) catchEye(s, o, me.genome.world.dropCatch);
  // Up on the platform, it puts it down up there.
  const perch = perchOf(s, me);
  o.on = perch && canGoOnPlatform(o.kind) ? perch.id : -1;
  if (perch && o.on >= 0) o.x = onPlatformX(s, perch, o.x);
  if (o.kind !== 'food') o.homeX = o.x;
  ev.push({ type: 'holding', tick: s.tick, kind: o.kind, held: false });
  // Put down by a thing it goes with, it glimmers, and pays (thirteenth pass).
  if (!byYou) placed(s, me, o, ev);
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
  o.vx = 0;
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
 * Up on the floating platform it may fall: a small chance each tick, more while it bounces about, pushes or hits.
 * A fall makes it sore, scared and upset, and those rises punish whatever it was doing up there.
 */
export function tickPerch(s: SimState, me: Critter, ev: SimEvent[]): void {
  const pet = me.pet;
  if (pet.perch < 0) return;
  const w = me.genome.world;
  // Being up there is fun in itself, for as long as it stays: so it lingers (Rob, 11/20).
  applyDriveChanges(s, me, { boredom: -w.platformFunPerSec }, 1 / TICK_HZ, 'up on the platform', ev);
  const verb = VERBS[pet.action] as VerbName;
  const busy = pet.phase === 'act' && (verb === 'jump' || verb === 'push' || verb === 'hit');
  const chance = (w.fallChancePerSec * (busy ? w.fallBusyTimes : 1)) / TICK_HZ;
  if (nextRandom(s) >= chance) return;
  pet.perch = -1;
  pet.x = clampRoom(s, pet.x + pet.facing * me.genome.body.reach * me.genome.body.standOff);
  const fear = me.chem.drives[FEAR];
  applyDriveChanges(s, me, { pain: w.fallHurt, fear: w.fallScare, distress: w.fallUpset }, 1, 'fell off the platform (ow!)', ev);
  frightWakes(me, me.chem.drives[FEAR] - fear);
  ev.push({ type: 'fell', tick: s.tick });
  // Whatever it was doing up there is over.
  finishAction(s, me);
}
