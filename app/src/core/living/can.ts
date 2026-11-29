// The watering can poured (GF, research/gf-garden-finish.md section 7): let go full, its water lands on whatever is
// there. The plants near it are watered (PL3), as before; a critter it is poured on is cooled, by about as much as a
// cold drink of the fountain's water cools it (heat.ts `foodHeat`); a lit torch, a lit candle or the cauldron's fire is
// put out (the cauldron's by putting out the torch that keeps it lit, fire.ts). None of those, it runs out onto the
// ground: a puddle the page draws. It is empty after, every time. Numbers: kinds.ts `GARDEN_THINGS.can`, `WETNESS`.

import type { SimEvent, SimState, WorldObject } from '../types.ts';
import { apartFrom } from '../place.ts';
import { setState } from '../room.ts';
import { foodHeat, fountainWaterTemp, warmBy } from '../heat.ts';
import { torchNear } from '../things/fire.ts';
import { GARDEN_THINGS } from './kinds.ts';
import { noteLiving } from './state.ts';
import { wetAround } from './plants.ts';

/** Pour the full can at a spot, by you or a critter (its id). Nothing happens unless it is full. */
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
  const puddle = !wet && cooled.length === 0 && doused.length === 0;
  setState(can, 'empty');
  s.garden.canFill = 0;
  noteLiving(s, can, wet ? 'watered' : puddle ? 'emptied' : 'poured', by);
  ev.push({ type: 'poured', tick: s.tick, x, z, by, wet, cooled, doused, puddle, ...(typeof by === 'number' ? { who: by } : {}) });
}
