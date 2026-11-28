// The fan bot (H3, 11/22; Rob's TE11). An orb with two propellers that hangs in the air (its own level, `AIR`), out of
// every critter's reach. Its button cycles it off, on (turning where it hangs) and flying (turning, and going slowly to
// the end of the room and back). Turning, it cools the air below it (its senses' heat, with a negative strength: a body
// under it drifts cooler, a feverish one faster) and blows out a lit candle or the lit torch it comes over. Not the
// cauldron: its fire is under a pot (HQ's default). Rob can drag it anywhere along the room; it stays in the air.

import { apart } from '../place.ts';
import { rangeOf } from '../overrides.ts';
import type { SimEvent, SimState, WorldObject } from '../types.ts';
import { TICK_HZ } from '../types.ts';
import { ROOM_MARGIN } from '../world.ts';
import { roomWidth, setState, worldGenome } from '../room.ts';
import { catchEye } from '../sight.ts';

/** The room's fan bot, if it has one. */
export function fanOf(s: SimState): WorldObject | undefined {
  return s.objects.find((o) => o.kind === 'fan');
}

/** Is it turning (on, or flying)? */
export function fanTurning(o: WorldObject): boolean {
  return o.kind === 'fan' && (o.state === 'on' || o.state === 'flying');
}

/** You press the fan bot's button: off to on, on to flying, flying to off. Turning, it catches the eye as it starts. */
export function switchFan(s: SimState, o: WorldObject, ev: SimEvent[]): void {
  const next = o.state === 'off' ? 'on' : o.state === 'on' ? 'flying' : 'off';
  setState(o, next);
  if (next === 'flying') o.dir = o.x < roomWidth(s) / 2 ? 1 : -1;
  else delete o.dir;
  if (next === 'on') catchEye(s, o, worldGenome(s).world.lampOnCatch);
  ev.push({ type: 'toggled', tick: s.tick, kind: o.kind, state: o.state });
}

/**
 * One tick of the fan bot: flying, it goes along the room and turns back at each wall; turning, it blows out a lit candle
 * or the lit torch within `fanBlowRange` steps along the room.
 */
export function tickFan(s: SimState, ev: SimEvent[]): void {
  const fan = fanOf(s);
  if (!fan || !fan.present || !fanTurning(fan)) return;
  const w = worldGenome(s).world;
  if (fan.state === 'flying') {
    const dir = fan.dir === -1 ? -1 : 1;
    let x = fan.x + (dir * w.fanSpeed) / TICK_HZ;
    const lo = ROOM_MARGIN;
    const hi = roomWidth(s) - ROOM_MARGIN;
    if (x >= hi) {
      x = hi;
      fan.dir = -1;
    } else if (x <= lo) {
      x = lo;
      fan.dir = 1;
    } else fan.dir = dir;
    fan.x = x;
    fan.homeX = x;
  }
  for (const o of s.objects) {
    if (!o.present || o.state !== 'lit' || (o.kind !== 'candle' && o.kind !== 'torch')) continue;
    if (apart(o, fan) > rangeOf('fan', 'wind', w.fanBlowRange)) continue;
    setState(o, 'out');
    ev.push({ type: 'blownOut', tick: s.tick, kind: o.kind });
  }
}
