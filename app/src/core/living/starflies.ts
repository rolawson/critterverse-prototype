// The starflies (HT slice 5; research/ht-gp-gw-night.md, "Night"): where each rests in the apple tree, where they drift by
// day (now and then to the fountain: they like water) and at night (about, often round the fountain), their look (resting
// or flying, lit at night), being carried and put down, and the starfly jars that hold one at night. Their minds and their
// flight are the animals' one frame (animals.ts: `flies`, the instincts in kinds.ts `STARFLY`); this file is what they go
// to and where they are kept. Nothing here draws.

import type { SimState, WorldObject } from '../types.ts';
import { TICK_HZ } from '../types.ts';
import { FLOOR, ROOMS, hookIndex } from '../world.ts';
import { apartFrom } from '../place.ts';
import { setState } from '../room.ts';
import { APPLE_TREE, GARDEN, PLACE } from '../garden.ts';
import { FOUNTAIN_SPOT, HOOK_DROP } from '../hearth.ts';
import { nightNow } from '../things/fruit.ts';
import { STARFLY, STARFLY_DEF as D } from './kinds.ts';
import { bringOut, fromPool, gardenRandom, noteLiving } from './state.ts';

const sec = (n: number): number => Math.round(n * TICK_HZ);
const between = (s: SimState, [lo, hi]: readonly [number, number]): number => lo + (hi - lo) * gardenRandom(s);
const heldBy = (s: SimState, o: WorldObject): 'you' | number | undefined => (s.youHold === o.id ? 'you' : s.critters.find((c) => c.pet.holding === o.id)?.id);

/** Every starfly thing in the room's list (out, away in its pool, or in a jar), in the list's order. */
const allStarflies = (s: SimState): WorldObject[] => s.objects.filter((o) => o.kind === 'starfly');

/** The starfly jars holding a starfly (jar id to starfly id), with its empty default (a save from before slice 5). */
export function jarred(s: SimState): Record<string, number> {
  const g = s.garden!;
  return (g.jarred ??= {});
}

/** The starfly in this jar, if one is. */
export function starflyIn(s: SimState, jar: WorldObject): WorldObject | undefined {
  const id = s.garden?.jarred?.[String(jar.id)];
  return id === undefined ? undefined : s.objects.find((o) => o.id === id);
}

/** Is this starfly in a jar? */
const inAJar = (s: SimState, o: WorldObject): boolean => Object.values(s.garden?.jarred ?? {}).includes(o.id);

/** Where the apple tree stands (its thing, or its spot). */
function treeAt(s: SimState): { x: number; z: number } {
  const t = s.objects.find((o) => o.kind === 'appletree' && o.present);
  return t ? { x: t.x, z: t.z ?? 0 } : { x: APPLE_TREE.x, z: APPLE_TREE.z };
}

/**
 * A starfly's own resting spot in the apple tree's crown (each by its place in the room's list, so it never changes and
 * needs no saving): round the trunk at `perchR`, `perchBelow` under the canopy's height. Out of every critter's reach.
 */
export function starflyPerch(s: SimState, o?: WorldObject): { x: number; z: number; up: number } {
  const i = o ? Math.max(0, allStarflies(s).indexOf(o)) : 0;
  const t = treeAt(s);
  const a = (i * 2 * Math.PI) / D.count + 0.4;
  return { x: t.x + Math.cos(a) * D.perchR, z: t.z + Math.sin(a) * D.perchR * 0.6, up: APPLE_TREE.canopyY - D.perchBelow };
}

/** The fountain's middle (its thing, or its spot). */
function fountainAt(s: SimState): { x: number; z: number } {
  const f = s.objects.find((o) => o.kind === 'fountain' && o.present);
  return f ? { x: f.x, z: f.z ?? 0 } : { x: FOUNTAIN_SPOT.x, z: FOUNTAIN_SPOT.z };
}

/** A spot round a middle, within `r`. */
function round(s: SimState, at: { x: number; z: number }, r: number): { x: number; z: number } {
  const a = gardenRandom(s) * 2 * Math.PI;
  const d = Math.sqrt(gardenRandom(s)) * r;
  return { x: at.x + Math.cos(a) * d, z: at.z + Math.sin(a) * d };
}

/** By day, now and then: a spot low over the fountain's water, and how high. */
export function waterSpot(s: SimState): { x: number; z: number; up: number } {
  return { ...round(s, fountainAt(s), FOUNTAIN_SPOT.half * 0.6), up: D.waterUp };
}

/** At night, a drift: round the fountain (`fountainShare` of them), low; else anywhere over the Garden, higher. */
export function driftSpot(s: SimState): { x: number; z: number; up: number } {
  if (gardenRandom(s) < D.fountainShare) return { ...round(s, fountainAt(s), D.fountainWithin), up: between(s, D.lowUp) };
  return { x: gardenRandom(s) * PLACE.width, z: GARDEN.z0 + gardenRandom(s) * (GARDEN.z1 - GARDEN.z0), up: between(s, D.highUp) };
}

/** A starfly's look: 'resting' (still in the tree) or 'flying' (held, it's 'flying' too), ' lit' after it at night; or 'dead'. */
export function starflyState(s: SimState, resting: boolean): string {
  return `${resting ? 'resting' : 'flying'}${nightNow(s) ? ' lit' : ''}`;
}

/** Where a jar holds its starfly: at its hook's height less the drop, or on the ground `jarUp`. */
function jarUp(s: SimState, jar: WorldObject): number {
  const h = ROOMS[s.room].hooks?.[hookIndex(jar.on)];
  return h ? Math.max(0, h.y - HOOK_DROP) : D.jarUp;
}

/** Let a jar's starfly out: it comes out where the jar is, at its height, and goes back to its tree (by day). */
function flyOut(s: SimState, jar: WorldObject, what: string): void {
  const j = jarred(s);
  const fly = starflyIn(s, jar);
  delete j[String(jar.id)];
  if (jar.state !== 'empty') setState(jar, 'empty');
  if (!fly?.life) return;
  fly.present = true;
  fly.x = jar.x;
  fly.z = jar.z ?? 0;
  fly.on = FLOOR;
  fly.life.up = jarUp(s, jar);
  fly.life.actUntil = s.tick;
  setState(fly, starflyState(s, false));
  noteLiving(s, fly, what);
  noteLiving(s, jar, 'the starfly flew out');
}

/** Where each starfly stood after its own tick (not saved): a starfly found elsewhere, not held, was moved by your hand. */
const leftAt = new WeakMap<WorldObject, { x: number; z: number; held: 'you' | number | undefined }>();

/** Note where a starfly is now, after its tick (animals.ts calls this). */
export function starflyMoved(s: SimState, o: WorldObject): void {
  leftAt.set(o, { x: o.x, z: o.z ?? 0, held: heldBy(s, o) });
}

/** Was it put down since its last tick, and by whom: it was held and isn't now, or your hand moved it in one go. */
function putDown(s: SimState, o: WorldObject): { by: 'you' | number } | undefined {
  const was = leftAt.get(o);
  if (!was || heldBy(s, o) !== undefined) return undefined;
  if (was.held !== undefined) return { by: was.held };
  return Math.hypot(was.x - o.x, was.z - (o.z ?? 0)) > 0.5 ? { by: 'you' } : undefined;
}

/**
 * The jars each tick, before the starflies fly: by day, every one in a jar flies out. A starfly put down within
 * `jarWithin` of an empty starfly jar goes in at night (the jar glows); by day it flies straight out. And the starflies'
 * births: fewer than `count` (in the room and in jars), one comes out at its spot in the tree a while later.
 */
export function tickStarflies(s: SimState): void {
  const g = s.garden;
  if (!g) return;
  const night = nightNow(s);
  const j = jarred(s);
  for (const jar of s.objects) {
    if (jar.kind !== 'jar') continue;
    const holds = j[String(jar.id)] !== undefined;
    if (holds && (!night || !jar.present)) flyOut(s, jar, 'flew out of the jar');
    else if (!holds && jar.state === 'starfly') setState(jar, 'empty');
  }
  for (const o of allStarflies(s)) {
    if (!o.present || !o.life || o.life.fadesAt !== undefined) continue;
    const down = putDown(s, o);
    if (!down) continue;
    const jar = s.objects.find((t) => t.kind === 'jar' && t.present && t.state === 'empty' && j[String(t.id)] === undefined && apartFrom(o, t.x, t.z ?? 0) <= D.jarWithin);
    if (!jar) continue;
    if (!night) {
      // (By day it won't stay: straight out, and off to its tree.)
      noteLiving(s, o, 'flew straight out of the jar (day)', down.by);
      o.life.actUntil = s.tick;
      continue;
    }
    j[String(jar.id)] = o.id;
    o.present = false;
    leftAt.delete(o);
    setState(jar, 'starfly');
    noteLiving(s, o, 'put in a jar', down.by);
    noteLiving(s, jar, 'a starfly put in', down.by);
  }
  // (Never gone for good: one comes out in the tree a while after there are fewer than `count`.)
  const pop = allStarflies(s).filter((o) => (o.present && o.life && o.life.fadesAt === undefined) || inAJar(s, o)).length;
  if (pop >= STARFLY.maxPop) {
    delete g.respawn.starfly;
    return;
  }
  if (g.respawn.starfly === undefined) {
    g.respawn.starfly = s.tick + sec(STARFLY.spawnWaitSec);
    return;
  }
  if (s.tick < g.respawn.starfly) return;
  if (bringStarfly(s, 'young')) delete g.respawn.starfly;
}

/** Bring a starfly out of its pool, resting at its spot in the tree. */
export function bringStarfly(s: SimState, phase: 'young' | 'adult'): WorldObject | undefined {
  const o = fromPool(s, 'starfly');
  if (!o) return undefined;
  const p = starflyPerch(s, o);
  bringOut(s, o, p.x, p.z, { of: 'starfly', phase, sec: 0, force: STARFLY.life.start, act: 'rest at home', actUntil: -1, target: -1, carrying: -1, up: p.up }, starflyState(s, true));
  // (Its spot was asked before it was out; it is the same thing, so the same spot.)
  if (phase === 'young') noteLiving(s, o, 'came out in the tree');
  return o;
}

/** The first starflies of a new Garden: all of them grown, resting in the apple tree. */
export function firstStarflies(s: SimState): void {
  for (let i = 0; i < D.count; i++) bringStarfly(s, 'adult');
}

/** Are these jarred ids sound (load.ts, by gardenOk)? Each a jar's id to a starfly's, the starfly away. */
export function jarredOk(s: SimState, v: unknown): boolean {
  if (v === undefined) return true;
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  return Object.entries(v as Record<string, unknown>).every(([jar, fly]) => {
    const jo = s.objects.find((o) => String(o.id) === jar);
    const fo = s.objects.find((o) => o.id === fly);
    return jo?.kind === 'jar' && fo?.kind === 'starfly' && !fo.present && fo.life?.of === 'starfly';
  });
}
