// Fire (H1, 11/21): the torch and the cauldron (Rob's TE7, TE8, TE15, on HQ's defaults; numbers in the genome's `heat`).
//
// Rob lights the torch with its button; nothing else lights it. A lit torch lights a candle that comes within
// `lightsWithin` steps of it along the room (once, as it comes close: blown out with the torch still there, the candle
// stays out until the torch goes and comes back), and keeps the cauldron lit while it stays that close. The cauldron
// fills an empty soup bowl standing beside it, and never runs out: hot soup while it is lit, cold while it is not.

import type { SimEvent, SimState, WorldObject } from '../types.ts';
import { secToTicks } from '../base.ts';
import { setState, worldGenome } from '../room.ts';
import { catchEye } from '../sight.ts';

/** Is a lit torch within `lightsWithin` steps of this thing, along the room? */
export function torchNear(s: SimState, o: WorldObject): boolean {
  const within = worldGenome(s).heat.lightsWithin;
  return s.objects.some((t) => t.present && t.kind === 'torch' && t.state === 'lit' && t.id !== o.id && Math.abs(t.x - o.x) <= within);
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
    }
  }
  // The cauldron fills a bowl beside it (on the floor, not in anybody's paws or hand).
  const pots = s.objects.filter((o) => o.present && o.kind === 'cauldron');
  for (const bowl of s.objects) {
    if (!bowl.present || bowl.kind !== 'soup') continue;
    const held = s.critters.some((c) => c.pet.holding === bowl.id) || s.youHold === bowl.id;
    const pot = pots.find((p) => p.on === bowl.on && Math.abs(p.x - bowl.x) <= h.fillRange);
    if (bowl.state !== 'empty' || held || !pot) {
      delete bowl.fillsAt;
      continue;
    }
    if (typeof bowl.fillsAt !== 'number') bowl.fillsAt = s.tick + secToTicks(h.fillSec);
    if (s.tick < bowl.fillsAt) continue;
    delete bowl.fillsAt;
    const hot = pot.state === 'lit';
    setState(bowl, 'full');
    bowl.temp = hot ? h.hotSoup : h.coldSoup;
    // A fresh bowl's smell: it catches the eye, strongly at first (as when you filled it).
    catchEye(s, bowl, worldGenome(s).world.fillCatch);
    ev.push({ type: 'filled', tick: s.tick, kind: bowl.kind, hot });
  }
}
