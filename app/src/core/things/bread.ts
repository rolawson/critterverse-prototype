// The bread box and the loaf (H2a, 11/21; Rob's W2 and TE13: things come from somewhere). In the full room the loaf takes
// the apple's place. Only one loaf is out at a time: pressed while none is out, the box puts one out beside itself,
// whole; pressed while one is out (even half eaten), the box clunks and gives nothing. A loaf is three bites; the last
// bite finishes it, and the box is ready again. (H3, Rob 11/22: a loaf kept in the ice box isn't out, so the box can make
// another. The room has four loaves, always the same things, each out, kept or away: one out and three kept at most.)
//
// The critter sees the box as one thing whether a loaf is out or not (it can't see inside): what tells it a press will
// pay is whether it can see a loaf. Whether a hungry critter learns to press the box and then eat is B4's question,
// measured in `npm run measure -- h2`, not written here.

import { homeHere } from '../movement.ts';
import type { Genome } from '../genome.ts';
import type { SimEvent, SimState, WorldObject } from '../types.ts';
import { TICK_HZ } from '../types.ts';
import { FLOOR, ROOM_MARGIN } from '../world.ts';
import { clampRoom, onSurfaceX, putOnSurface, roomWidth, setState, surfaceOf, worldGenome, setDepth } from '../room.ts';
import { catchEye } from '../sight.ts';
import { agesNow, inIcebox } from './icebox.ts';
import { tempOf } from '../overrides.ts';

/** The room's first loaf, if it has one (the full room, H2a). Out or not. */
export function loafOf(s: SimState): WorldObject | undefined {
  return s.objects.find((o) => o.kind === 'bread');
}

/** The loaf out in the room, if one is: held, on a shelf, half eaten. (Not one kept in the ice box: H3.) */
export function loafOut(s: SimState): WorldObject | undefined {
  return s.objects.find((o) => o.kind === 'bread' && o.present);
}

/** A loaf the box can put out: one neither out nor kept in the ice box. */
function spareLoaf(s: SimState): WorldObject | undefined {
  return s.objects.find((o) => o.kind === 'bread' && !o.present && !inIcebox(s, o.id));
}

/** The room's bread box, if it has one. */
export function breadBoxOf(s: SimState): WorldObject | undefined {
  return s.objects.find((o) => o.kind === 'breadbox');
}

/**
 * Is a loaf out right now: in the room (held, on a shelf, half eaten)? Only one ever is. (H3: one kept in the ice box
 * doesn't count, Rob 11/22: "bread in ice box means breadbox can make more bread".)
 */
export function loafExists(s: SimState): boolean {
  return !!loafOut(s);
}

/** Where a loaf comes out: beside the box, on whatever it stands on, toward the room's wider side if a wall is in the way. */
function besideBox(s: SimState, box: WorldObject): number {
  const side = worldGenome(s).world.breadOutSide;
  const right = box.x + side;
  return right <= roomWidth(s) - ROOM_MARGIN ? right : box.x - side;
}

/**
 * The bread box is pressed, by you or a critter (`by`). With no loaf out, the loaf comes out beside it, whole, and
 * catches the eye; with one out, nothing (a clunk). The event says which. Returns whether a loaf came out.
 */
export function pressBreadBox(s: SimState, box: WorldObject, by: 'you' | 'it', ev: SimEvent[]): boolean {
  const loaf = spareLoaf(s);
  if (!loaf || loafExists(s)) {
    syncBreadBox(s);
    ev.push({ type: 'pressed', tick: s.tick, by, gave: false });
    return false;
  }
  const surface = box.on !== FLOOR ? surfaceOf(s, box.on) : undefined;
  const x = besideBox(s, box);
  loaf.x = surface ? onSurfaceX(s, surface, x) : clampRoom(s, x);
  loaf.on = surface ? surface.id : FLOOR;
  setDepth(s, loaf, box.z);
  // (HH: on a floor with an area, inside it.)
  if (surface?.area) putOnSurface(s, surface, loaf, loaf.x);
  homeHere(loaf);
  loaf.vx = 0;
  loaf.present = true;
  loaf.returnsAt = -1;
  setState(loaf, 'whole');
  // (11/22: a fresh loaf is as warm as the room.)
  loaf.temp = tempOf('roomAir', worldGenome(s).heat.roomAir);
  // (FD: and as fresh as bread gets.)
  loaf.agedSec = 0;
  catchEye(s, loaf, worldGenome(s).world.fillCatch);
  syncBreadBox(s);
  ev.push({ type: 'pressed', tick: s.tick, by, gave: true });
  return true;
}

/** A bite of the loaf: whole, bitten, its last bite, then gone (and the box is ready again). */
export function biteLoaf(s: SimState, loaf: WorldObject): void {
  if (loaf.state === 'whole') setState(loaf, 'bitten');
  else if (loaf.state === 'bitten') setState(loaf, 'last bite');
  else {
    // (Gone from every paw, not only the eater's: the other critter may be holding it. H1/H2a review, 11/21.)
    for (const c of s.critters) if (c.pet.holding === loaf.id) c.pet.holding = -1;
    if (s.youHold === loaf.id) s.youHold = -1;
    loaf.present = false;
    loaf.vx = 0;
    loaf.on = FLOOR;
    loaf.returnsAt = -1;
    delete loaf.agedSec;
    setState(loaf, 'whole');
  }
  syncBreadBox(s);
}

/** Has this loaf gone stale (FD)? */
export function staleLoaf(g: Genome, o: WorldObject): boolean {
  return o.kind === 'bread' && (o.agedSec ?? 0) >= g.world.breadStaleSec;
}

/**
 * One tick of every loaf that is out or kept (FD, Rob 11/23: "cold bread stays fresher longer before going bad"): it ages,
 * a cold one more slowly, and one in the switched-on ice box not at all, as a kept fruit. Stale, it stays until it is eaten.
 */
export function tickBread(s: SimState, ev: SimEvent[]): void {
  const g = worldGenome(s);
  for (const o of s.objects) {
    if (o.kind !== 'bread') continue;
    const kept = inIcebox(s, o.id);
    if (!o.present && !kept) continue;
    const was = staleLoaf(g, o);
    // (HT: nor in its grace once out of the ice box: `agesNow`.)
    if (was || !agesNow(s, o)) continue;
    const cold = typeof o.temp === 'number' && o.temp < g.heat.bandLow;
    o.agedSec = (o.agedSec ?? 0) + (cold ? g.world.breadColdAges : 1) / TICK_HZ;
    if (staleLoaf(g, o)) ev.push({ type: 'stale', tick: s.tick });
  }
}

/** The box's state follows the loaf: 'given' while one exists, 'ready' when none does. */
export function syncBreadBox(s: SimState): void {
  const box = breadBoxOf(s);
  if (!box) return;
  const want = loafExists(s) ? 'given' : 'ready';
  if (box.state !== want) setState(box, want);
}
