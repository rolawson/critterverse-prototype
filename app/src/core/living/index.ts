// The living things (GA, GB): their tick, and what the page reads. The page calls `livingThings` for every living thing
// (and what one gives) with its kind, phase, spot and ripeness, and `gardenView` for the bowl, the mound, the can and the
// basket; it acts through commands (types.ts `GardenCommand`, applied by core/living/actions.ts).

import type { KindName, SimEvent, SimState, WorldObject } from '../types.ts';
import { tickAnimals } from './animals.ts';
import { tickPlants } from './plants.ts';
import { tickGardenThings } from './things.ts';
import { BOWL, CLOSED, LIVING_KINDS, type LivingKindId } from './kinds.ts';
import { bowlSpot } from '../room.ts';
import { gateOf, type GateState } from './gate.ts';
import { canPours } from './can.ts';
import { keptIn } from './animals.ts';

/** The living things' part of a tick: plants, then animals, then the Garden's things (the can, the pots, the bowl). */
export function tickLiving(s: SimState, ev: SimEvent[] = []): void {
  if (!s.garden) return;
  tickPlants(s);
  tickAnimals(s);
  tickGardenThings(s, ev);
}

/** One living thing (or what one gives: a fruit, a part, a seed, an egg) as the page sees it. */
export interface LivingView {
  id: number;
  /** The thing it is in the room (types.ts KINDS), and the living kind it is or belongs to. */
  thing: KindName;
  of: LivingKindId;
  /** 'plant' (rooted), 'animal', 'fruit', 'part' (a flower or seed head), 'seed' or 'egg'. */
  is: 'plant' | 'animal' | 'fruit' | 'part' | 'seed' | 'egg';
  /**
   * Its phase: a plant's or a seed's, a fruit's ripeness ('unripe', 'ripe', 'overripe', and GF step C 'rotten':
   * shrivelled, flatter and darker, for `TOMATO.fruit.rotSec`, then gone), an animal's ('egg', 'young', 'adult').
   */
  phase: string;
  /** How far through the phase, 0 to 1 (a phase that lasts until something happens: 0). */
  through: number;
  x: number;
  z: number;
  /** How big, as a share of the grown thing (the kind's look for its phase). */
  size: number;
  /** A plant's look for its phase, in words (its shape). */
  shape?: string;
  /** Hanging on a plant (its id), not yet picked. */
  stem?: number;
  /**
   * In the basket, or in the fishbowl's water. Neither: out in the room (or held). GF step C: a thing in the basket is in
   * the room now (the open top), at the basket's spot and level, seen and taken by critters; draw it in the basket.
   */
  inBasket: boolean;
  inBowl: boolean;
  /** A plant or a seed: how wet its soil is, 0 to 1. */
  wet?: number;
  /** An animal: its life force, 0 to 1; what it is doing; what it carries (an id); dead and fading. */
  force?: number;
  act?: string;
  carrying?: number;
  dead?: boolean;
  /**
   * GF: a shuffle bug playing rock (shell domed and still, head, legs and antennae in): the tick it curled up (for the
   * hop and puff), the tick it next peeks out, and the tick it gives up and runs. Missing: not a rock.
   */
  rock?: { at: number; peek: number; until: number };
  /** HT slice 2: a cracked sweet melon's eats left (3, 2, 1). HT slice 3: a corn cob's bites left (4 to 1). Missing: whole, or neither. */
  left?: number;
  /** HT slice 3: a brassica's leaves on it (0 to 6), and in flower its flowers left (4 to 0). */
  leaves?: number;
  flowers?: number;
  /** HT slice 3: a flowering plant's nectar now, in sips (core/nectar.ts). Missing: not in flower. */
  nectar?: number;
  /** HT slice 2: an apple on its tree, its spot (kinds.ts `APPLE_SLOTS` index) and how high it hangs there. */
  slot?: number;
  up?: number;
}

/** Every living thing in the room, and what each gives, out or kept (in the basket or the bowl). Empty with no Garden. */
export function livingThings(s: SimState): LivingView[] {
  const g = s.garden;
  if (!g) return [];
  const out: LivingView[] = [];
  for (const o of s.objects) {
    const l = o.life;
    if (!l) continue;
    const k = LIVING_KINDS[l.of];
    const inBasket = g.basket.includes(o.id);
    const inBowl = g.bowl.food.includes(o.id);
    if (!o.present && !inBasket && !inBowl) continue;
    const is: LivingView['is'] =
      k.type === 'animal' ? (o.kind === k.egg ? 'egg' : 'animal') : o.kind === k.thing ? 'plant' : o.kind === k.seed ? 'seed' : o.kind === k.fruit?.thing ? 'fruit' : 'part';
    let through = 0;
    let size = 1;
    let shape: string | undefined;
    if (k.type === 'plant') {
      if (is === 'fruit') {
        const ph = [...(k.fruit?.phases ?? []), ...(k.fruit?.cracked?.phases ?? [])].find((p) => p.id === l.phase);
        // (GF step C: rotten lasts `rotSec`, and is smaller, shrivelled.)
        const phSec = l.phase === 'rotten' ? (k.fruit?.rotSec ?? 0) : (ph?.sec ?? 0);
        through = phSec > 0 && Number.isFinite(phSec) ? Math.min(1, l.sec / phSec) : 0;
        size = l.phase === 'unripe' ? 0.6 : l.phase === 'ripe' ? 1 : l.phase === 'rotten' ? 0.75 : 0.9;
      } else if (is !== 'part') {
        const ph = k.phases.find((p) => p.id === l.phase);
        through = ph && ph.sec > 0 ? Math.min(1, l.sec / ph.sec) : 0;
        size = ph?.look.size ?? 1;
        shape = ph?.look.shape;
      }
    } else {
      const ph = k.phases.find((p) => p.id === l.phase);
      through = ph && ph.sec > 0 ? Math.min(1, l.sec / ph.sec) : 0;
      size = ph?.size ?? 1;
    }
    out.push({
      id: o.id,
      thing: o.kind,
      of: l.of,
      is,
      phase: l.phase,
      through,
      x: o.x,
      z: o.z ?? 0,
      size,
      ...(shape ? { shape } : {}),
      ...(l.stem !== undefined ? { stem: l.stem } : {}),
      inBasket,
      inBowl,
      ...(l.wet !== undefined ? { wet: l.wet } : {}),
      ...(l.force !== undefined ? { force: l.force } : {}),
      ...(l.act !== undefined && k.type === 'animal' && is === 'animal' ? { act: l.act } : {}),
      ...(l.carrying !== undefined && l.carrying >= 0 ? { carrying: l.carrying } : {}),
      ...(l.fadesAt !== undefined ? { dead: true } : {}),
      ...(l.rock ? { rock: { ...l.rock } } : {}),
      ...(l.left !== undefined ? { left: l.left } : {}),
      ...(l.leaves !== undefined ? { leaves: l.leaves } : {}),
      ...(l.flowers !== undefined ? { flowers: l.flowers } : {}),
      ...(l.nectar !== undefined ? { nectar: l.nectar } : {}),
      ...(l.slot !== undefined && k.type === 'plant' && k.fruit?.slots?.[l.slot] ? { slot: l.slot, up: k.fruit.slots[l.slot].up } : {}),
    });
  }
  return out;
}

/** The Garden's shared things, as the page sees them. Undefined with no Garden. */
export function gardenView(s: SimState):
  | {
      bowl: { x: number; z: number; up: number; r: number; level: number; levels: number; fed: boolean; food: number[] };
      mound: { id: number; store: number; flat: boolean } | undefined;
      /** GF step C: `pours`, how many pours a full can has left (`GARDEN_THINGS.can.pours` when just filled, 0 empty). */
      can: { id: number; full: boolean; filling: number; pours: number } | undefined;
      basket: { id: number; things: number[] } | undefined;
      /**
       * GF step C: shuffle bugs kept in the basket or the ice box: each a rock, draining (`force`, 0 to 1), `dead` once it
       * has died (it fades soon after). One in the ice box is out of the room and in no other list.
       */
      keptBugs: { id: number; where: 'basket' | 'icebox'; force: number; dead: boolean }[];
      /** The ids of the place's pots, and which have a dayflower in them. */
      pots: { id: number; flower: boolean }[];
      /** GF: the gate in the fence: its id, and open, shut or locked. */
      gate: { id: number; state: GateState; x: number; z: number } | undefined;
    }
  | undefined {
  const g = s.garden;
  if (!g) return undefined;
  const find = (k: KindName): WorldObject | undefined => s.objects.find((o) => o.kind === k);
  const mound = find('mound');
  const can = find('can');
  const basket = find('basket');
  return {
    bowl: { ...bowlSpot(s), up: BOWL.up, r: BOWL.r, level: g.bowl.level, levels: BOWL.levels, fed: g.bowl.fedUntil > s.tick, food: [...g.bowl.food] },
    mound: mound ? { id: mound.id, store: g.mound.store, flat: mound.state === 'flat' } : undefined,
    can: can ? { id: can.id, full: can.state === 'full', filling: g.canFill, pours: can.state === 'full' ? canPours(s, can) : 0 } : undefined,
    basket: basket ? { id: basket.id, things: [...g.basket] } : undefined,
    keptBugs: s.objects.flatMap((o) => {
      const where = o.kind === 'shufflebug' && o.life ? keptIn(s, o) : null;
      return where ? [{ id: o.id, where, force: o.life!.force ?? 0, dead: o.life!.fadesAt !== undefined }] : [];
    }),
    pots: s.objects.filter((o) => o.kind === 'pot').map((o) => ({ id: o.id, flower: o.state === 'flower' })),
    gate: gateView(s),
  };
}

function gateView(s: SimState): { id: number; state: GateState; x: number; z: number } | undefined {
  const g = gateOf(s);
  return g ? { id: g.id, state: (g.state === 'shut' || g.state === 'locked' ? g.state : 'open') as GateState, x: g.x, z: g.z ?? 0 } : undefined;
}

/**
 * While the game was closed (section 9): the plants carry on with what their spot had when it closed, for up to about a
 * day's worth (`CLOSED.capSec`); animals and critters wait. The page calls it on opening a save, with how long it was shut.
 */
export function catchUpWhileClosed(s: SimState, closedSec: number): void {
  if (!s.garden || !(closedSec > 0)) return;
  const sec = Math.min(CLOSED.capSec, closedSec);
  const ticks = Math.round(CLOSED.stepSec * 10);
  for (let t = 0; t < sec; t += CLOSED.stepSec) tickPlants(s, ticks);
}
