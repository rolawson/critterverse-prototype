// The watering can poured (GF, research/gf-garden-finish.md section 7): let go full, its water lands on whatever is
// there. The plants near it are watered (PL3), as before; a critter it is poured on is cooled, by about as much as a
// cold drink of the fountain's water cools it (heat.ts `foodHeat`); a lit torch, a lit candle or the cauldron's fire is
// put out (the cauldron's by putting out the torch that keeps it lit, fire.ts). None of those, it runs out onto the
// ground: a puddle the page draws. GF step C (Rob 11/29, note 4: "my instinct is to hover over things while holding
// it"): a full can holds three pours (`GARDEN_THINGS.can.pours`), one each `water`, and is empty after the last; poured at
// the fishbowl it tops it up, as the bowl's button does. Let go, it no longer pours (living/things.ts): the page holds it
// still over a thing to pour. Numbers: kinds.ts `GARDEN_THINGS.can`, `WETNESS`, `BOWL`.

import type { SimEvent, SimState, WorldObject } from '../types.ts';
import { apartFrom } from '../place.ts';
import { setState } from '../room.ts';
import { foodHeat, fountainWaterTemp, warmBy } from '../heat.ts';
import { torchNear } from '../things/fire.ts';
import { BOWL, GARDEN_THINGS } from './kinds.ts';
import { bowlSpot } from '../room.ts';
import { noteLiving } from './state.ts';
import { wetAround } from './plants.ts';

/** GF step C: the pours a can has left: all of them (`GARDEN_THINGS.can.pours`) just filled, none empty. */
export function canPours(s: SimState, can: WorldObject): number {
  if (can.state !== 'full') return 0;
  const most = GARDEN_THINGS.can.pours;
  const left = s.garden?.canPours;
  return typeof left === 'number' && left > 0 ? Math.min(most, left) : most;
}

/** GF step C: one pour of the can used; after its last, it is empty, filling again from nothing. */
export function usePour(s: SimState, can: WorldObject): void {
  if (!s.garden) return;
  const left = canPours(s, can) - 1;
  if (left > 0) {
    s.garden.canPours = left;
    return;
  }
  setState(can, 'empty');
  s.garden.canFill = 0;
  delete s.garden.canPours;
}

/** Pour one pour of the full can at a spot, by you or a critter (its id). Nothing happens unless it is full. */
export function pourCan(s: SimState, can: WorldObject, x: number, z: number, by: 'you' | number, ev: SimEvent[] = []): void {
  if (can.state !== 'full' || !s.garden) return;
  const within = GARDEN_THINGS.can.pourWithin;
  const wet = wetAround(s, x, z) > 0;
  const cooled: number[] = [];
  for (const c of s.critters) {
    if (c.pet.dead || apartFrom(c.pet, x, z) > within) continue;
    warmBy(c, foodHeat(c.genome, fountainWaterTemp(c.genome)));
    cooled.push(c.id);
  }
  const doused: number[] = [];
  const douse = (o: WorldObject): void => {
    if (doused.includes(o.id)) return;
    setState(o, 'out');
    doused.push(o.id);
    ev.push({ type: 'fire', tick: s.tick, kind: o.kind, lit: false });
  };
  for (const o of s.objects) {
    if (!o.present || o.state !== 'lit' || apartFrom(o, x, z) > within) continue;
    if (o.kind === 'torch' || o.kind === 'candle') douse(o);
    // (The cauldron's fire is the torch's: put that out, and the cauldron goes out with it, fire.ts.)
    else if (o.kind === 'cauldron') {
      for (const t of s.objects) if (t.kind === 'torch' && t.state === 'lit' && torchNear(s, o) && t.present) douse(t);
      doused.push(o.id);
    }
  }
  // (GF step C: poured at the fishbowl, it tops it up, as the bowl's button does with the can.)
  const g = s.garden;
  const bowl = bowlSpot(s);
  const topped = g.bowl.level < BOWL.levels && apartFrom(bowl, x, z) <= BOWL.catchWithin;
  if (topped) {
    g.bowl.level += 1;
    noteLiving(s, can, 'topped up the bowl', by);
  }
  const puddle = !wet && !topped && cooled.length === 0 && doused.length === 0;
  usePour(s, can);
  noteLiving(s, can, wet ? 'watered' : puddle ? 'emptied' : 'poured', by);
  ev.push({ type: 'poured', tick: s.tick, x, z, by, wet, cooled, doused, puddle, ...(typeof by === 'number' ? { who: by } : {}) });
}
