// The ice box (H3, Rob 11/22: the basket of H2a and the ice box are one thing). It keeps up to three things
// (`iceboxHolds`), switched on or off. What is in it is out of the room as far as the critter can tell: not seen, not
// smelled, not reachable (`present` false), and it can't open it (Rob, 11/22: his alone). Only you put things in, by
// dragging, and take them out, by dragging the last one or with each thing's own button. It starts on the low shelf,
// where the critter reaches it from the floor (it can nudge it, or chew it).
//
// Switched on, it cools what is in it: soup and water go cold in about 30 s (`heat.iceboxCold`, `heat.iceboxHalfLifeSec`),
// and a kept fruit neither ripens on nor spoils, carrying on where it left off once it is out (Rob: "so I can collect
// more fruit"). Switched off, it only keeps things: what is in it goes toward the room's air, as food does, and a kept
// fruit ripens as it would on the floor. A loaf kept in it isn't out in the room, so the bread box can make another
// (things/bread.ts). It cools only what is in it, not the air around it: it is a closed box (HQ's default).

import type { KindName, SimEvent, SimState, WorldObject } from '../types.ts';
import { TICK_HZ } from '../types.ts';
import { FLOOR, GRABBABLE, ROOM_MARGIN } from '../world.ts';
import { eachLiving } from '../critters.ts';
import { takenFrom, homeHere } from '../movement.ts';
import { roomWidth, setState, stopRolling, worldGenome, setDepth } from '../room.ts';
import { catchEye } from '../sight.ts';
import { clampTemp } from '../heat.ts';
import { tempOf } from '../overrides.ts';

/** The room's ice box, if it has one. */
export function iceboxOf(s: SimState): WorldObject | undefined {
  return s.objects.find((o) => o.kind === 'icebox');
}

/** Is this thing in the ice box? */
export function inIcebox(s: SimState, id: number): boolean {
  return !!s.icebox?.includes(id);
}

/** Is the ice box switched on (cooling)? */
export function iceboxOn(s: SimState): boolean {
  return iceboxOf(s)?.state === 'on';
}

/** Can this kind of thing go in the ice box? Anything small enough to pick up, and the soup bowl (H3: soup turns cold). */
export function canGoInIcebox(kind: KindName): boolean {
  // (GF step C, note 15: a shuffle bug too, kept as a rock till it fades: "Ice boxing--another way to reduce population".
  // Not the Garden basket: what is in it stays in the room, living/actions.ts.)
  return (GRABBABLE.includes(kind) && kind !== 'basket') || kind === 'soup';
}

/**
 * You put a thing in the ice box: one that can go in, while there is room (`iceboxHolds`). A lit candle doesn't go in.
 * A critter holding it lets go. Returns whether it went in.
 */
export function putInIcebox(s: SimState, id: number, ev: SimEvent[]): boolean {
  const box = iceboxOf(s);
  const o = s.objects.find((t) => t.id === id);
  if (!box || !box.present || !o || !o.present || o === box || !canGoInIcebox(o.kind)) return false;
  if (o.kind === 'candle' && o.state === 'lit') return false;
  const inside = s.icebox ?? [];
  if (inside.includes(id) || inside.length >= worldGenome(s).world.iceboxHolds) return false;
  eachLiving(s, ev, (me) => takenFrom(s, me, o, ev));
  if (s.youHold === o.id) s.youHold = -1;
  o.present = false;
  stopRolling(o);
  o.x = box.x;
  setDepth(s, o, box.z);
  homeHere(o);
  o.on = box.on;
  o.returnsAt = -1;
  // (A bowl waiting at the cauldron isn't waiting any more.)
  delete o.fillsAt;
  delete o.byFire;
  s.icebox = [...inside, id];
  ev.push({ type: 'icebox', tick: s.tick, kind: o.kind, put: true });
  return true;
}

/** Where a thing taken out lands: on the floor beside the ice box, toward the room's wider side if a wall is in the way. */
function besideBox(s: SimState, box: WorldObject): number {
  const side = worldGenome(s).world.breadOutSide;
  const left = box.x - side;
  return left >= ROOM_MARGIN ? left : Math.min(roomWidth(s) - ROOM_MARGIN, box.x + side);
}

/**
 * You take a thing out of the ice box (dragging it out, or with its own button): it is back in the room, on the floor
 * beside the ice box (the page then holds it in your hand while you drag it), and catches the eye as it appears.
 * Returns whether it came out.
 */
export function takeFromIcebox(s: SimState, id: number, ev: SimEvent[]): boolean {
  const box = iceboxOf(s);
  const o = s.objects.find((t) => t.id === id);
  if (!box || !o || !inIcebox(s, id)) return false;
  s.icebox = (s.icebox ?? []).filter((x) => x !== id);
  o.present = true;
  stopRolling(o);
  o.x = besideBox(s, box);
  setDepth(s, o, box.z);
  homeHere(o);
  o.on = FLOOR;
  catchEye(s, o, worldGenome(s).world.dropCatch);
  ev.push({ type: 'icebox', tick: s.tick, kind: o.kind, put: false });
  return true;
}

/** You switch the ice box on or off (its button). */
export function switchIcebox(s: SimState, box: WorldObject, ev: SimEvent[]): void {
  setState(box, box.state === 'on' ? 'off' : 'on');
  ev.push({ type: 'toggled', tick: s.tick, kind: box.kind, state: box.state });
}

/**
 * One tick of what is in the ice box. On: food and drink go toward its cold, and a kept fruit's clock stops (the tick it
 * fell moves on with the clock, so its age stands still). Off: food and drink go toward the room's air, as on the floor
 * (the box is shut, so no fire or fan reaches in), and a kept fruit ripens as it would anywhere.
 */
export function tickIcebox(s: SimState): void {
  const box = iceboxOf(s);
  if (!box || !s.icebox?.length) return;
  const h = worldGenome(s).heat;
  const on = box.state === 'on';
  const target = on ? tempOf('iceboxCold', h.iceboxCold) : tempOf('roomAir', h.roomAir);
  const keep = Math.pow(0.5, 1 / (Math.max(0.1, on ? h.iceboxHalfLifeSec : h.foodHalfLifeSec) * TICK_HZ));
  for (const id of s.icebox) {
    const o = s.objects.find((t) => t.id === id);
    if (!o) continue;
    if (typeof o.temp === 'number') o.temp = clampTemp(target + (Number.isFinite(o.temp) ? o.temp - target : 0) * keep);
    if (on && o.kind === 'fruit' && typeof o.fellAt === 'number' && o.fellAt < s.tick) o.fellAt += 1;
  }
}
