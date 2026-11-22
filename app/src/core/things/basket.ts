// The basket (H2a, 11/21; Rob's TE12, on its default: a box that keeps things). It holds a few small things. What is in it
// is out of the room as far as the critter can tell: not seen, not smelled, not reachable (`present` false), and it
// can't open it yet. Only you put things in and take them out, by dragging. It starts on the low shelf, where the critter
// reaches it from the floor (it can nudge it, or chew it).

import type { KindName, SimEvent, SimState, WorldObject } from '../types.ts';
import { GRABBABLE } from '../world.ts';
import { eachLiving } from '../critters.ts';
import { takenFrom } from '../movement.ts';
import { worldGenome } from '../room.ts';

/** The room's basket, if it has one. */
export function basketOf(s: SimState): WorldObject | undefined {
  return s.objects.find((o) => o.kind === 'basket');
}

/** Is this thing in the basket? */
export function inBasket(s: SimState, id: number): boolean {
  return !!s.basket?.includes(id);
}

/** Can this kind of thing go in the basket? Anything small enough to pick up (and the loaf). */
export function canGoInBasket(kind: KindName): boolean {
  return GRABBABLE.includes(kind);
}

/**
 * You put a thing in the basket: one small enough, while there is room (`basketHolds`). A lit candle doesn't go in
 * (it's wicker). A critter holding it lets go. Returns whether it went in.
 */
export function putInBasket(s: SimState, id: number, ev: SimEvent[]): boolean {
  const basket = basketOf(s);
  const o = s.objects.find((t) => t.id === id);
  if (!basket || !basket.present || !o || !o.present || o === basket || !canGoInBasket(o.kind)) return false;
  if (o.kind === 'candle' && o.state === 'lit') return false;
  const inside = s.basket ?? [];
  if (inside.includes(id) || inside.length >= worldGenome(s).world.basketHolds) return false;
  eachLiving(s, ev, (me) => takenFrom(s, me, o, ev));
  if (s.youHold === o.id) s.youHold = -1;
  o.present = false;
  o.vx = 0;
  o.x = basket.x;
  o.homeX = basket.x;
  o.on = basket.on;
  o.returnsAt = -1;
  s.basket = [...inside, id];
  ev.push({ type: 'basket', tick: s.tick, kind: o.kind, put: true });
  return true;
}

/**
 * You take a thing out of the basket: it is back in the room where the basket is, at its level (the page then holds it
 * in your hand while you drag it). Returns whether it came out.
 */
export function takeFromBasket(s: SimState, id: number, ev: SimEvent[]): boolean {
  const basket = basketOf(s);
  const o = s.objects.find((t) => t.id === id);
  if (!basket || !o || !inBasket(s, id)) return false;
  s.basket = (s.basket ?? []).filter((x) => x !== id);
  o.present = true;
  o.vx = 0;
  o.x = basket.x;
  o.homeX = basket.x;
  o.on = basket.on;
  ev.push({ type: 'basket', tick: s.tick, kind: o.kind, put: false });
  return true;
}
