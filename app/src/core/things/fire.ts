// Fire (H1, 11/21): the torch and the cauldron (Rob's TE7, TE8, TE15, on HQ's defaults; numbers in the genome's `heat`).
//
// Rob lights the torch with its button; nothing else lights it. A lit torch lights a candle that comes within
// `lightsWithin` steps of it along the room (once, as it comes close: blown out with the torch still there, the candle
// stays out until the torch goes and comes back), and keeps the cauldron lit while it stays that close. The cauldron
// fills an empty soup bowl standing beside it, and never runs out: hot soup while it is lit, cold while it is not.
// Since 11/22 (Rob: "the cauldron should stay warm for quite a while") it has a warmth of its own: it heats while lit and
// cools slowly once the torch goes, and its soup, its heat and its look follow that warmth, not the fire. HC (Rob, 11/23):
// left alone it settles at tepid, not cold; the turning fan chills it as the torch heats it; and the bowl fills in your
// hand, held by it.

import { apart } from '../place.ts';
import type { SimEvent, SimState, WorldObject } from '../types.ts';
import { TICK_HZ } from '../types.ts';
import { secToTicks } from '../base.ts';
import { MIDDLE, cauldronSoup, cauldronWarmth, potRest } from '../heat.ts';
import { setState, worldGenome } from '../room.ts';
import { catchEye } from '../sight.ts';
import { fanOf, fanTurning } from './fan.ts';

/** A held bowl is swapped for fresh once its soup is this far from the pot's (HC). */
const STALE_BY = 0.15;

/** Is a lit torch within `lightsWithin` steps of this thing, along the room? */
export function torchNear(s: SimState, o: WorldObject): boolean {
  const within = worldGenome(s).heat.lightsWithin;
  return s.objects.some((t) => t.present && t.kind === 'torch' && t.state === 'lit' && t.id !== o.id && apart(t, o) <= within);
}

/** Is the fan turning within `fanChillsWithin` steps of this thing, along the room (HC)? */
export function fanNear(s: SimState, o: WorldObject): boolean {
  const fan = fanOf(s);
  return !!fan && fan.present && fanTurning(fan) && apart(fan, o) <= worldGenome(s).heat.fanChillsWithin;
}

/** Rob lights the torch, or puts it out (its button). */
export function toggleTorch(s: SimState, o: WorldObject, ev: SimEvent[]): void {
  setState(o, o.state === 'lit' ? 'out' : 'lit');
  if (o.state === 'lit') catchEye(s, o, worldGenome(s).world.lampOnCatch);
  ev.push({ type: 'toggled', tick: s.tick, kind: o.kind, state: o.state });
}

/** One tick of fire: candles lit as the torch comes close, the cauldron lit while it stays, the bowl filled. */
export function tickFire(s: SimState, ev: SimEvent[]): void {
  const h = worldGenome(s).heat;
  for (const o of s.objects) {
    if (!o.present) continue;
    if (o.kind === 'candle') {
      // (Not in a critter's paws: it can't hold a lit candle. It lights once it is put down by the torch.)
      const held = s.critters.some((c) => c.pet.holding === o.id) || s.youHold === o.id;
      const near = !held && torchNear(s, o);
      if (near && !o.byFire && o.state !== 'lit') {
        setState(o, 'lit');
        catchEye(s, o, worldGenome(s).world.lampOnCatch);
        ev.push({ type: 'fire', tick: s.tick, kind: o.kind, lit: true });
      }
      if (near) o.byFire = true;
      else delete o.byFire;
    } else if (o.kind === 'cauldron') {
      const lit = torchNear(s, o);
      if (lit !== (o.state === 'lit')) {
        setState(o, lit ? 'lit' : 'out');
        ev.push({ type: 'fire', tick: s.tick, kind: o.kind, lit });
      }
      // (11/22: its own warmth. Lit, it heats from tepid to full in `cauldronHeatSec`; under the turning fan it chills to
      // its coldest as fast (HC); both, it stays. Neither, the gap to tepid halves every `cauldronCoolHalfSec`, and a
      // sliver is tepid.)
      const w = cauldronWarmth(o);
      const rest = potRest(worldGenome(s));
      const fan = fanNear(s, o);
      const per = 1 / (Math.max(0.1, h.cauldronHeatSec) * TICK_HZ);
      if (lit && !fan) o.warmth = Math.min(1, w + (1 - rest) * per);
      else if (fan && !lit) o.warmth = Math.max(0, w - rest * per);
      else if (!lit) {
        const gap = (w - rest) * Math.pow(0.5, 1 / (Math.max(0.1, h.cauldronCoolHalfSec) * TICK_HZ));
        o.warmth = Math.abs(gap) < 1e-3 ? rest : rest + gap;
      }
    }
  }
  // The cauldron fills an empty bowl beside it (on the floor, not in anybody's paws). In your hand (HC), held by it, it
  // fills sooner, and a full bowl is swapped for fresh if the pot's soup is hotter or colder than what is in it.
  const pots = s.objects.filter((o) => o.present && o.kind === 'cauldron');
  for (const bowl of s.objects) {
    if (!bowl.present || bowl.kind !== 'soup') continue;
    const held = s.critters.some((c) => c.pet.holding === bowl.id);
    const yours = s.youHold === bowl.id;
    const pot = pots.find((p) => (yours || p.on === bowl.on) && apart(p, bowl) <= h.fillRange);
    const stale = yours && !!pot && Math.abs((bowl.temp ?? MIDDLE) - cauldronSoup(s, pot)) > STALE_BY;
    if ((bowl.state !== 'empty' && !stale) || held || !pot) {
      delete bowl.fillsAt;
      continue;
    }
    const by = s.tick + secToTicks(yours ? h.heldFillSec : h.fillSec);
    if (typeof bowl.fillsAt !== 'number' || (yours && bowl.fillsAt > by)) bowl.fillsAt = by;
    if (s.tick < bowl.fillsAt) continue;
    delete bowl.fillsAt;
    // (11/22: as warm as the cauldron is: hot from a hot pot, tepid from a cooling one, cold from a cold one.)
    setState(bowl, 'full');
    bowl.temp = cauldronSoup(s, pot);
    const hot = bowl.temp > h.bandHigh;
    // A fresh bowl's smell: it catches the eye, strongly at first (as when you filled it).
    catchEye(s, bowl, worldGenome(s).world.fillCatch);
    ev.push({ type: 'filled', tick: s.tick, kind: bowl.kind, hot, temp: bowl.temp });
  }
}
