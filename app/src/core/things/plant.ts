// The plant and the water (thirteenth pass): how it grows, the flower's cure, using a drink, watering the plant, and the
// plant under a window.

import { depthOf } from '../place.ts';
import { driftDrive } from '../chemistry.ts';
import { mend } from '../health.ts';
import type { Critter, SimEvent, SimState, WorldObject } from '../types.ts';
import { DRIVES, TICK_HZ } from '../types.ts';
import { PLANT_STAGES, fruitOnPlant, plantStageSec, underWindow } from '../world.ts';
import { secToTicks, zeros } from '../base.ts';
import { presentKind, setState, together, worldGenome } from '../room.ts';
import { glimmer } from './glimmers.ts';
import { afterFlower, dropFruit, fruitStepSec, growsNow } from './fruit.ts';

/** How fast the plant grows right now: faster under a window, faster watered (Rob), both at once their product. */
export function plantGrowRate(s: SimState, plant: WorldObject): number {
  const w = worldGenome(s).world;
  return (underWindow(s.room, plant.x, depthOf(plant)) >= 0 ? w.plantWindowTimes : 1) * (s.plant.wateredUntil > s.tick ? w.plantWaterTimes : 1);
}

/** Is the plant watered now (for the next few minutes)? */
export function plantWatered(s: SimState): boolean {
  return s.plant.wateredUntil > s.tick;
}

/**
 * The plant grows while the game is open, a stage at a time, each stage longer than the one before. Since H2b it goes on
 * past the flower (TE14): a fruit, a second, one falls, the other falls and the flower goes, then a bud again
 * (things/fruit.ts). Only by day (`growsNow`: always, until D1).
 */
export function tickPlant(s: SimState, ev: SimEvent[]): void {
  const plant = presentKind(s, 'plant');
  if (!plant || !growsNow(s)) return;
  const g = worldGenome(s);
  const i = (PLANT_STAGES as readonly string[]).indexOf(plant.state);
  const next = i >= 0 && i < PLANT_STAGES.length - 1 ? PLANT_STAGES[i + 1] : afterFlower(plant.state);
  if (!next) return;
  s.plant.grownSec += plantGrowRate(s, plant) / TICK_HZ;
  const need = i >= 0 && i < PLANT_STAGES.length - 1 ? plantStageSec(g, i) : fruitStepSec(g, plant.state);
  if (s.plant.grownSec < need) return;
  s.plant.grownSec = 0;
  // (The first fruit falls to the pot's right, the other to its left.)
  const before = fruitOnPlant(plant.state);
  setState(plant, next);
  ev.push({ type: 'grew', tick: s.tick, stage: plant.state });
  const dropped = before - fruitOnPlant(plant.state);
  if (dropped > 0 && before === 2) dropFruit(s, plant, 1, ev);
  else if (dropped > 0) dropFruit(s, plant, -1, ev);
}

/** The flower's cure, for a minute after it was eaten while low: each feeling it was low in eases a little more, quietly. */
export function tickCure(s: SimState, me: Critter): void {
  const p = me.pet;
  if (p.cureUntil < 0) return;
  if (s.tick >= p.cureUntil) {
    p.cureUntil = -1;
    p.cureDrives = zeros(DRIVES.length);
    return;
  }
  const w = me.genome.world;
  for (let d = 0; d < DRIVES.length; d++) {
    if (!(p.cureDrives[d] > 0)) continue;
    const room = me.chem.drives[d] - w.flowerCureFloor;
    if (room > 0) driftDrive(me, d, -Math.min(room, w.flowerCurePerSec / TICK_HZ));
  }
}

/** It ate a ripe fruit or a flower (FD): the slow cure starts, or starts again. */
export function startPlantCure(s: SimState, me: Critter): void {
  me.pet.plantCureUntil = s.tick + secToTicks(me.genome.world.plantCureSec);
}

/** Is the plant's slow cure under way? */
export function plantCuring(s: SimState, me: Critter): boolean {
  return me.pet.plantCureUntil > s.tick;
}

/**
 * The plant's slow cure (FD, Rob 11/23: superfoods that heal all ailments over time, whatever their temperature): every
 * feeling eases a little, quietly, down to a floor; each low state is brought nearer its end. (A fever's clock runs faster
 * too: fever.ts.)
 */
export function tickPlantCure(s: SimState, me: Critter, ev: SimEvent[]): void {
  if (me.pet.plantCureUntil < 0) return;
  if (!plantCuring(s, me)) {
    me.pet.plantCureUntil = -1;
    return;
  }
  const w = me.genome.world;
  for (let d = 0; d < DRIVES.length; d++) {
    const room = me.chem.drives[d] - w.plantCureFloor;
    if (room > 0) driftDrive(me, d, -Math.min(room, w.plantCurePerSec / TICK_HZ));
  }
  if (me.pet.ill) mend(s, me, w.plantCureMends / TICK_HZ, ev);
}

/** One drink of water used (a drink, or watering the plant). The last one leaves it empty. */
export function useWater(s: SimState, urn: WorldObject): void {
  s.urn.drinks = Math.max(0, s.urn.drinks - 1);
  if (s.urn.drinks === 0) setState(urn, 'empty');
}

/**
 * The urn, put down by the plant with water in it, waters the plant (Rob). The glimmer pays only if it wasn't watered.
 * `maker` is the critter that put it there, null for you.
 */
export function water(s: SimState, maker: Critter | null, urn: WorldObject, ev: SimEvent[]): void {
  const plant = presentKind(s, 'plant');
  if (!plant || urn.kind !== 'urn' || urn.state === 'tea' || s.urn.drinks <= 0 || !together(s, urn, plant)) return;
  const fresh = !plantWatered(s);
  useWater(s, urn);
  s.plant.wateredUntil = s.tick + secToTicks(worldGenome(s).world.plantWaterSec);
  ev.push({ type: 'watered', tick: s.tick, by: maker ? 'it' : 'you', ...(maker ? { who: maker.id } : {}) });
  if (fresh || !maker) glimmer(s, maker, 'water and plant', [urn.id, plant.id], -1, fresh, ev);
}

/** You put the plant under a window: it glimmers there, a hint for you (the critter can't move the pot). Pays nothing. */
export function plantAtWindow(s: SimState, plant: WorldObject, ev: SimEvent[]): void {
  const win = underWindow(s.room, plant.x, depthOf(plant));
  if (win >= 0) glimmer(s, null, 'plant and window', [plant.id], win, false, ev);
}
