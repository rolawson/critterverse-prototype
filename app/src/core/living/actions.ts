// The Garden's actions (GA, GB): what the player does there, sent by the page as commands (types.ts `GardenCommand`).
// Picking, the watering can, the fishbowl's button and its top-up, putting down a seed or an egg, pushing the mound, the
// basket and the pots. GF: the gate's buttons, moving the fishbowl, patting a shuffle bug, and the can poured anywhere.

import type { GardenCommand, SimEvent, SimState, WorldObject } from '../types.ts';
import { BODY_HALF, FLOOR, MOVE_BUTTON, ROOMS, UNMOVABLE } from '../world.ts';
import { bowlSpot, clampDepth, clampRoom, footprintOf, insideFootprint, setState } from '../room.ts';
import { moveThing } from '../movement.ts';
import { apartFrom, depthOf } from '../place.ts';
import { insideSolid, solidsAt, type Solid } from '../solids.ts';
import { BOWL, GARDEN_THINGS } from './kinds.ts';
import { noteLiving, retire } from './state.ts';
import { pickOff } from './plants.ts';
import { curlUp, handledByYou, letOut, pushMound } from './animals.ts';
import { pourCan, usePour } from './can.ts';
import { gateCommand } from './gate.ts';

const thing = (s: SimState, id: number): WorldObject | undefined => (Number.isInteger(id) ? s.objects.find((o) => o.id === id) : undefined);
const heldByCritter = (s: SimState, o: WorldObject): boolean => s.critters.some((c) => c.pet.holding === o.id);
/** The watering can, if the room has one. */
export const canOf = (s: SimState): WorldObject | undefined => s.objects.find((o) => o.kind === 'can');
export const basketOf = (s: SimState): WorldObject | undefined => s.objects.find((o) => o.kind === 'basket');

export function gardenCommand(s: SimState, c: GardenCommand, ev: SimEvent[] = []): void {
  const g = s.garden;
  if (!g) return;
  switch (c.type) {
    case 'pick': {
      const o = thing(s, c.id);
      if (o?.present && o.life?.stem !== undefined && !heldByCritter(s, o)) pickOff(s, o, 'you');
      break;
    }
    case 'water': {
      const can = canOf(s);
      if (!can || can.state !== 'full' || !Number.isFinite(c.x) || !Number.isFinite(c.z) || heldByCritter(s, can)) break;
      // (GF step C: held in your hand over the spot, it stays in your hand as it pours; not held, it goes there first.)
      if (s.youHold !== can.id) moveThing(s, can.id, c.x, undefined, ev, c.z);
      // (GF: on the plants there, a critter, a fire, the fishbowl; or, none of those, out onto the ground. One pour of six, `GARDEN_THINGS.can.pours`.)
      pourCan(s, can, c.x, c.z, 'you', ev);
      break;
    }
    case 'gate':
      if (c.act === 'open' || c.act === 'shut' || c.act === 'lock' || c.act === 'unlock') gateCommand(s, c.act, ev);
      break;
    case 'moveBowl':
      moveBowl(s, c.x, c.z, ev);
      break;
    case 'patBug':
      handledByYou(s, thing(s, c.id));
      break;
    case 'feedFish':
      g.bowl.fedUntil = s.tick + Math.round(BOWL.buttonSec * 10);
      break;
    case 'topUp': {
      const can = canOf(s);
      if (!can || can.state !== 'full' || g.bowl.level >= BOWL.levels || heldByCritter(s, can)) break;
      g.bowl.level += 1;
      // (GF step C: one pour of the can's six.)
      usePour(s, can);
      noteLiving(s, can, 'topped up the bowl', 'you');
      break;
    }
    case 'plant': {
      const o = thing(s, c.id);
      // (GF: never the goldfish, out of its bowl, nor the gate. GF step C: nor the pot, the plant or the mound.)
      if (!o || UNMOVABLE.includes(o.kind) || MOVE_BUTTON[o.kind] !== undefined || !Number.isFinite(c.x) || !Number.isFinite(c.z)) break;
      // (Out of the bowl's water or the basket first, if it was in one.)
      if (g.basket.includes(o.id) || g.bowl.food.includes(o.id)) {
        g.basket = g.basket.filter((id) => id !== o.id);
        g.bowl.food = g.bowl.food.filter((id) => id !== o.id);
        o.present = true;
        o.on = FLOOR;
      }
      if (!o.present || heldByCritter(s, o)) break;
      if (o.life?.stem !== undefined) pickOff(s, o, 'you');
      moveThing(s, o.id, c.x, undefined, ev, c.z);
      if (o.life && o.life.more !== undefined) o.life.more = 0;
      break;
    }
    case 'pushMound':
      pushMound(s, 'you');
      break;
    case 'basket': {
      const o = thing(s, c.id);
      const basket = basketOf(s);
      if (!o || !basket || o.kind === 'basket') break;
      if (c.put) {
        // (GF step C, note 15: a live shuffle bug goes in too, and stays a rock in it.)
        const bug = o.kind === 'shufflebug' && !!o.life && o.life.fadesAt === undefined;
        if (!o.present || heldByCritter(s, o) || g.basket.length >= GARDEN_THINGS.basketHolds || !(bug || BASKET_TAKES.includes(o.kind))) break;
        if (o.life?.stem !== undefined) pickOff(s, o, 'you');
        if (s.youHold === o.id) s.youHold = -1;
        // (GF step C, notes 9 and 11: an open top. What is in it stays in the room, in the basket, where you and the
        // critters can see it and a critter can reach in and take it: `keepInBasket` each tick.)
        g.basket.push(o.id);
        if (bug) curlUp(s, o, 'you');
        keepInBasket(basket, o);
        noteLiving(s, o, 'into the basket', 'you');
      } else if (g.basket.includes(o.id)) {
        g.basket = g.basket.filter((id) => id !== o.id);
        o.present = true;
        // (GF step C, note 9: beside the basket on the basket's own level, not dropped to the ground below the deck; 6 out, clear of its rim.)
        moveThing(s, o.id, basket.x + 6, basket.on, ev, basket.z ?? 0);
        noteLiving(s, o, 'out of the basket', 'you');
        // (A bug taken out runs.)
        letOut(s, o, true);
      }
      break;
    }
    case 'pot': {
      const o = thing(s, c.id);
      const pot = thing(s, c.pot);
      if (o?.life?.stem !== undefined) pickOff(s, o, 'you');
      if (o && pot) potFlower(s, o, pot, 'you');
      break;
    }
  }
}

/** What the Garden basket takes (GA; GF step C: and a live shuffle bug, by `basket` above). */
export const BASKET_TAKES: readonly string[] = ['tomato', 'bloom', 'seedhead', 'seed', 'egg', 'fruit', 'bread', 'food', 'leaf', 'flower',
  // (HT slice 2.)
  'melon', 'apple', 'rose',
  // (HT slice 3.)
  'cob', 'brassicahead'];

/**
 * GF step C (notes 9 and 11, the open top): a thing in the basket sits in it, at the basket's spot and on its level, still
 * in the room (present), so it shows over the rim and is in a critter's sight like any thing. Called as it goes in and
 * every tick after (living/things.ts), so it goes where the basket goes when you or a critter carry it about.
 */
export function keepInBasket(basket: WorldObject, o: WorldObject): void {
  o.present = true;
  o.x = basket.x;
  o.z = basket.z ?? 0;
  o.on = basket.on;
  o.vx = 0;
  if (o.vz !== undefined) o.vz = 0;
  o.homeX = o.x;
  o.homeZ = o.z;
}

/**
 * GF step C (note 11): the open basket each tick. Something taken out of it by a paw (or your hand, by dragging it out) is
 * out of it: a critter grabbing or carrying one is carrying it, as with any grab, and learns it as it learns any; eating
 * one, it is gone. Anything else in it sits in it (`keepInBasket`).
 */
export function tickBasket(s: SimState): void {
  const g = s.garden;
  const basket = basketOf(s);
  if (!g || !g.basket.length) return;
  for (const id of [...g.basket]) {
    const o = thing(s, id);
    const holder = o ? (s.youHold === o.id ? 'you' : s.critters.find((c) => c.pet.holding === o.id)?.id) : undefined;
    if (!o || !o.present || !basket || holder !== undefined) {
      g.basket = g.basket.filter((x) => x !== id);
      if (o && o.present && holder !== undefined) noteLiving(s, o, 'out of the basket', holder);
      continue;
    }
    keepInBasket(basket, o);
  }
}

/** A picked dayflower put in an empty pot (by you, or a critter putting it down by one): it stands there and keeps. */
export function potFlower(s: SimState, o: WorldObject, pot: WorldObject, by: 'you' | number): boolean {
  // (HT slice 2: a picked rose too, while it is fresh: potted, it keeps.)
  const rose = o.kind === 'rose' && o.state !== 'wilted';
  if ((o.kind !== 'bloom' && !rose) || !o.present || pot.kind !== 'pot' || pot.state !== 'empty' || o.life?.stem !== undefined) return false;
  if (by === 'you' && heldByCritter(s, o)) return false;
  retire(s, o);
  setState(pot, rose ? 'rose' : 'flower');
  noteLiving(s, pot, rose ? 'potted a rose' : 'potted a dayflower', by);
  return true;
}

/**
 * Can the fishbowl's stump stand here (GF)? Clear floor: inside the walls, `GARDEN_THINGS.bowlClear` clear of every solid
 * piece of the room, of every solid thing, of a fence and of a critter's body. Its own stump (where it stands now) doesn't
 * count.
 */
export function bowlFits(s: SimState, x: number, z: number): boolean {
  const g = s.garden;
  // (Its own fish, and what is in its water, go with it.)
  const own = (o: WorldObject): boolean => o.life?.of === 'goldfish' || !!g?.bowl.food.includes(o.id);
  return floorFits(s, x, z, GARDEN_THINGS.bowlClear, solidsAt(ROOMS[s.room].solids, 'ground'), own);
}

/**
 * Is this spot clear floor for a heavy thing `r` round, moved there in one go (GF: the bowl's stump, the gong)? Inside
 * the walls, `r` clear of every solid piece (`solids`), of every solid thing, of a fence and of a critter's body; and
 * (GF step B) no small thing on the floor within `r` of it either (the ball, a loaf): it would land on them. `own`: the
 * things that go with it and don't count.
 */
export function floorFits(s: SimState, x: number, z: number, r: number, solids: readonly Solid[], own: (o: WorldObject) => boolean): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(z) || clampRoom(s, x) !== x || clampDepth(s, z) !== z) return false;
  const room = ROOMS[s.room];
  if (solids.some((p) => insideSolid(p, x, z, r))) return false;
  for (const o of s.objects) {
    if (!o.present || own(o) || o.kind === 'hand' || o.kind === 'gate') continue;
    const f = footprintOf(s, o);
    if (f ? insideFootprint(o, f, x, z, r) : o.on === FLOOR && apartFrom(o, x, z) < r) return false;
  }
  if (room.fences?.some((f) => x >= f.x0 - r && x <= f.x1 + r && Math.abs(z - f.z) < r)) return false;
  if (s.critters.some((c) => !c.pet.dead && apartFrom(c.pet, x, z) < r + BODY_HALF)) return false;
  return true;
}

/** Move the fishbowl and its stump (GF: the Move button), with its water, its fish, a fish's egg in it and what is in it. */
export function moveBowl(s: SimState, x: number, z: number, ev: SimEvent[]): boolean {
  if (!s.garden || !bowlFits(s, x, z)) return false;
  placeBowl(s, bowlSpot(s), x, z);
  ev.push({ type: 'bowlMoved', tick: s.tick, x, z });
  return true;
}

/**
 * The fishbowl and its stump set down at a spot from `was`, with its fish and what is in its water, whether or not the
 * floor there is clear (moveBowl checks; load.ts uses it to move an old save's bowl to its GF step C spot).
 */
export function placeBowl(s: SimState, was: { x: number; z: number }, x: number, z: number): void {
  const g = s.garden;
  if (!g) return;
  const dx = x - was.x;
  const dz = z - was.z;
  for (const o of s.objects) {
    const inIt = o.life?.of === 'goldfish' || g.bowl.food.includes(o.id);
    if (!inIt || (o.present && apartFrom(o, was.x, was.z) > BOWL.r + 1)) continue;
    o.x += dx;
    o.homeX = o.x;
    o.z = depthOf(o) + dz;
    o.homeZ = o.z;
    if (o.life?.goal) o.life.goal = { x: o.life.goal.x + dx, z: o.life.goal.z + dz };
  }
  g.bowl.x = x;
  g.bowl.z = z;
}
