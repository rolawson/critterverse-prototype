// The plant and the water (thirteenth pass): how it grows, the flower's cure, using a drink, watering the plant, and the
// plant under a window.

import { driftDrive } from '../chemistry.ts';
import type { Critter, SimEvent, SimState, WorldObject } from '../types.ts';
import { DRIVES, TICK_HZ } from '../types.ts';
import { PLANT_STAGES, plantStageSec, underWindow } from '../world.ts';
import { secToTicks, zeros } from '../base.ts';
import { presentKind, setState, together, worldGenome } from '../room.ts';
import { glimmer } from './glimmers.ts';

/** How fast the plant grows right now: faster under a window, faster watered (Rob), both at once their product. */
export function plantGrowRate(s: SimState, plant: WorldObject): number {
  const w = worldGenome(s).world;
  return (underWindow(s.room, plant.x) >= 0 ? w.plantWindowTimes : 1) * (s.plant.wateredUntil > s.tick ? w.plantWaterTimes : 1);
}

/** Is the plant watered now (for the next few minutes)? */
export function plantWatered(s: SimState): boolean {
  return s.plant.wateredUntil > s.tick;
}

/** The plant grows while the game is open, a stage at a time, each stage longer than the one before. */
export function tickPlant(s: SimState, ev: SimEvent[]): void {
  const plant = presentKind(s, 'plant');
  if (!plant) return;
  const i = (PLANT_STAGES as readonly string[]).indexOf(plant.state);
  if (i < 0 || i >= PLANT_STAGES.length - 1) return;
  s.plant.grownSec += plantGrowRate(s, plant) / TICK_HZ;
  const need = plantStageSec(worldGenome(s), i);
  if (s.plant.grownSec < need) return;
  s.plant.grownSec = 0;
  setState(plant, PLANT_STAGES[i + 1]);
  ev.push({ type: 'grew', tick: s.tick, stage: plant.state });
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
  if (!plant || urn.kind !== 'urn' || s.urn.drinks <= 0 || !together(s, urn, plant)) return;
  const fresh = !plantWatered(s);
  useWater(s, urn);
  s.plant.wateredUntil = s.tick + secToTicks(worldGenome(s).world.plantWaterSec);
  ev.push({ type: 'watered', tick: s.tick, by: maker ? 'it' : 'you', ...(maker ? { who: maker.id } : {}) });
  if (fresh || !maker) glimmer(s, maker, 'water and plant', [urn.id, plant.id], -1, fresh, ev);
}

/** You put the plant under a window: it glimmers there, a hint for you (the critter can't move the pot). Pays nothing. */
export function plantAtWindow(s: SimState, plant: WorldObject, ev: SimEvent[]): void {
  const win = underWindow(s.room, plant.x);
  if (win >= 0) glimmer(s, null, 'plant and window', [plant.id], win, false, ev);
}
