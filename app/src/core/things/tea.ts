// Tea (TE, Rob 11/23: "hot water can be made into very medicinal tea"). You pull a leaf (up to three at a time) or the flower
// off the plant; a leaf, a ripe fruit or a flower put down at the urn while its water is hot is used up, and the water is
// tea: the best remedy for soreness. Cold (the ice box cools it) it soothes soreness a little less, upset and boredom more.
// The leaf and the flower are things of their own, away on the plant until pulled (the fruit's pattern, things/fruit.ts).
// Neither goes bad. The critter can't pull them off (HQ's default); it can pick them up, eat them, throw them, and make
// the tea itself by putting one down at the hot urn.

import { homeHere } from '../movement.ts';
import { apart } from '../place.ts';
import type { Critter, KindName, SimEvent, SimState, WorldObject } from '../types.ts';
import { secToTicks } from '../base.ts';
import { HOT, tempTrait } from '../heat.ts';
import { catchEye } from '../sight.ts';
import { FLOOR, FRUIT_STAGES, PLANT_STAGES, fruitOnPlant, inFlower } from '../world.ts';
import { clampRoom, onSurfaceX, putOnSurface, presentKind, setState, surfaceOf, worldGenome, setDepth } from '../room.ts';
import { dropFruit, putAway } from './fruit.ts';

/** The parts of the plant that make tea. */
export const TEA_PARTS: readonly KindName[] = ['leaf', 'flower', 'fruit'];

/** Is this leaf or flower still on the plant: not in the room, not in the ice box, and grown back? */
function onPlant(s: SimState, o: WorldObject): boolean {
  return !o.present && !s.icebox?.includes(o.id) && !(typeof o.growsAt === 'number' && o.growsAt > s.tick);
}

/** Is the plant big enough to have leaves to pull (leafy, or anything after it)? */
function hasLeaves(state: string): boolean {
  return (PLANT_STAGES as readonly string[]).indexOf(state) >= 2 || (FRUIT_STAGES as readonly string[]).includes(state);
}

/** What you can pull off the plant right now: a leaf (its id) while one is left, and the flower while it is out. */
export function pullable(s: SimState, plant: WorldObject): WorldObject[] {
  if (plant.kind !== 'plant' || !plant.present) return [];
  const first = (kind: KindName): WorldObject | undefined => s.objects.find((o) => o.kind === kind && onPlant(s, o));
  const out: WorldObject[] = [];
  const leaf = hasLeaves(plant.state) ? first('leaf') : undefined;
  const flower = inFlower(plant.state) ? first('flower') : undefined;
  if (leaf) out.push(leaf);
  if (flower) out.push(flower);
  return out;
}

/** How many leaves are off the plant, or growing back (its picture has that many fewer). */
export function leavesOff(s: SimState): number {
  return s.objects.filter((o) => o.kind === 'leaf' && !onPlant(s, o)).length;
}

/**
 * You pull a leaf or the flower off the plant: it lands beside the pot and catches the eye. Its flower gone, the plant is
 * spent, and buds again as it does after fruiting; any fruit still on it falls. Returns whether it came off.
 */
export function pull(s: SimState, id: number, ev: SimEvent[]): boolean {
  const plant = presentKind(s, 'plant');
  const part = plant ? pullable(s, plant).find((o) => o.id === id) : undefined;
  if (!plant || !part) return false;
  const w = worldGenome(s).world;
  const surface = plant.on !== FLOOR ? surfaceOf(s, plant.on) : undefined;
  // (Each a little further out, on alternate sides, so they don't lie on top of each other.)
  const n = s.objects.filter((o) => (o.kind === 'leaf' || o.kind === 'flower') && o.present).length;
  const x = plant.x + (n % 2 === 0 ? 1 : -1) * (w.fruitFallSide + 3 + 3 * Math.floor(n / 2));
  part.present = true;
  delete part.growsAt;
  part.x = surface ? onSurfaceX(s, surface, x) : clampRoom(s, x);
  part.on = surface ? surface.id : FLOOR;
  setDepth(s, part, plant.z);
  // (HH: on a floor with an area, inside it.)
  if (surface?.area) putOnSurface(s, surface, part, part.x);
  homeHere(part);
  part.vx = 0;
  part.returnsAt = -1;
  catchEye(s, part, w.dropCatch);
  ev.push({ type: 'pulled', tick: s.tick, kind: part.kind });
  if (part.kind === 'flower') {
    const fruit = fruitOnPlant(plant.state);
    for (let i = 0; i < fruit; i++) dropFruit(s, plant, i === 0 ? -1 : 1, ev);
    setState(plant, FRUIT_STAGES[FRUIT_STAGES.length - 1]);
    s.plant.grownSec = 0;
    ev.push({ type: 'grew', tick: s.tick, stage: plant.state });
  }
  return true;
}

/** A leaf or flower used up: out of every paw, and back on the plant once it has grown again (the flower, with the plant). */
export function usePart(s: SimState, o: WorldObject): void {
  if (o.kind === 'fruit') return putAway(s, o);
  for (const c of s.critters) if (c.pet.holding === o.id) c.pet.holding = -1;
  if (s.youHold === o.id) s.youHold = -1;
  o.present = false;
  o.vx = 0;
  o.on = FLOOR;
  o.returnsAt = -1;
  if (o.kind === 'leaf') o.growsAt = s.tick + secToTicks(worldGenome(s).world.leafGrowsSec);
}

/** Is this urn's water hot enough to make tea, with nothing in it yet? */
export function brewable(s: SimState, urn: WorldObject): boolean {
  return urn.present && urn.state === 'full' && s.urn.drinks > 0 && urn.vx === 0 && typeof urn.temp === 'number' && tempTrait(worldGenome(s), urn.temp) === HOT;
}

/**
 * A part of the plant put down (by you, or a critter): at the urn of hot water it makes tea. Both are used up: the part is
 * gone, and every drink left in the urn is tea. An overripe fruit makes none.
 */
export function brew(s: SimState, maker: Critter | null, part: WorldObject, ev: SimEvent[]): boolean {
  if (!part.present || !TEA_PARTS.includes(part.kind) || (part.kind === 'fruit' && part.state !== 'ripe')) return false;
  const w = worldGenome(s).world;
  const urn = s.objects.find((o) => o.kind === 'urn' && brewable(s, o) && o.on === part.on && apart(o, part) <= w.teaRange && o.id !== s.youHold && !s.critters.some((c) => c.pet.holding === o.id));
  if (!urn) return false;
  usePart(s, part);
  setState(urn, 'tea');
  catchEye(s, urn, w.fillCatch);
  ev.push({ type: 'tea', tick: s.tick, by: maker ? 'it' : 'you', part: part.kind, ...(maker ? { who: maker.id } : {}) });
  return true;
}
