// The candle lanterns and the starfly jars (HT, Rob 11/29: "candle lanterns can light each other and candles"; "make sure
// the candle lantern and starfly lantern look substantially different"; research/ht-gp-gw-night.md, the Hearth table).
//
// A candle lantern is a candle behind glass. Lit, it gives the lit candle's light (its class's `senses`, world.ts), and
// the lit candle's glow does to a critter what it does by a candle (light.ts `tickCandle`); but touching it never burns,
// and it can be carried lit. It is lit as a lit torch, a lit candle or another lit candle lantern comes within
// `heat.lightsWithin` (once, as it comes close, as a candle is: put out with the flame still there, it stays out until
// the flame goes and comes back), in a paw or your hand too, never under the turning fan's wind. A lit one lights an
// unlit candle the same way (fire.ts). It goes out when hit (the critter's way to put it out), with its button (yours),
// in the fan's wind (fan.ts) or under a pour (living/can.ts). It hangs on a lantern hook (world.ts `HOOK`), is carried,
// set down, or hung on any free hook (by your hand; by a critter at a hook it reaches, movement.ts `letGo`).
//
// A starfly jar is carried and hung the same way. Empty (all of this slice), it has no light. Slice 5 puts a starfly in
// it at night (`state` 'starfly', the class 'glowing jar'): a soft light (lanterns.ts `JAR_LIGHT`) that eases fear close
// by and widens the view a little, and never keeps a critter awake or burns (`tickJarGlow`).

import { apart } from '../place.ts';
import { driftChanges } from '../chemistry.ts';
import type { Critter, SimEvent, SimState, WorldObject } from '../types.ts';
import { TICK_HZ } from '../types.ts';
import { JAR_LIGHT } from '../lanterns.ts';
import { setState, upHigh, worldGenome } from '../room.ts';
import { catchEye } from '../sight.ts';
import { fanBlowsOn } from './fan.ts';

/** Is this a flame that lights a lantern or a candle: the lit torch, a lit candle, a lit candle lantern? */
function isFlame(o: WorldObject): boolean {
  return o.present && o.state === 'lit' && (o.kind === 'torch' || o.kind === 'candle' || o.kind === 'lantern');
}

/** Is a lit candle lantern (not `o` itself) within `heat.lightsWithin` of this thing? (For a candle: fire.ts.) */
export function lanternNear(s: SimState, o: WorldObject): boolean {
  const within = worldGenome(s).heat.lightsWithin;
  return s.objects.some((t) => t.id !== o.id && t.kind === 'lantern' && t.present && t.state === 'lit' && apart(t, o) <= within);
}

/** Is a flame that lights a candle lantern (the lit torch, a lit candle, another lit lantern) within `heat.lightsWithin`? */
export function flameNear(s: SimState, o: WorldObject): boolean {
  const within = worldGenome(s).heat.lightsWithin;
  return s.objects.some((t) => t.id !== o.id && isFlame(t) && apart(t, o) <= within);
}

/** A candle lantern goes out: knocked (a critter hit it), snuffed (your button), and the page shows a wisp. */
export function putOutLantern(s: SimState, o: WorldObject, why: 'knocked' | 'snuffed', ev: SimEvent[]): void {
  if (o.kind !== 'lantern' || o.state !== 'lit') return;
  setState(o, 'out');
  ev.push({ type: 'fire', tick: s.tick, kind: o.kind, lit: false, why });
}

/**
 * One tick of the candle lanterns: each is lit as a flame comes close (not while it stays), unless the turning fan's
 * wind is on it. Lit in turn, a lantern can light the next one the next tick.
 */
export function tickLanterns(s: SimState, ev: SimEvent[]): void {
  const g = worldGenome(s);
  for (const o of s.objects) {
    if (o.kind !== 'lantern' || !o.present) continue;
    const near = flameNear(s, o);
    if (near && !o.byFire && o.state !== 'lit' && !fanBlowsOn(s, o)) {
      setState(o, 'lit');
      catchEye(s, o, g.world.lampOnCatch);
      ev.push({ type: 'fire', tick: s.tick, kind: o.kind, lit: true });
    }
    if (near) o.byFire = true;
    else delete o.byFire;
  }
}

/**
 * A starfly jar's glow on one critter (slice 5 switches it on: a jar holding a starfly, at night): within its range, fear
 * eases a little a second, quietly. Up high it is above the glow, as by a candle. Nothing else: it never keeps it awake.
 */
export function tickJarGlow(s: SimState, me: Critter): void {
  if (upHigh(me)) return;
  for (const j of s.objects) {
    if (j.kind !== 'jar' || j.state !== 'starfly' || !j.present || me.pet.holding === j.id) continue;
    if (apart(j, me.pet) <= JAR_LIGHT.range) driftChanges(me, { fear: -JAR_LIGHT.fearPerSec }, 1 / TICK_HZ);
  }
}
