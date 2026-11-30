// The fliers' things (HT slice 4; research/ht-gp-gw-night.md, "The fliers"): the hive and its store, the honey jar that
// fills at it, the warb's nest and its eggs, the warb feeder, the bees' stings and the warb's song. The fliers' minds and
// their flight are the animals' one frame (animals.ts: `flies`, the 'sip' act, the 'night', 'nectar' and 'laden' senses);
// this file is what they go to and what they leave. Nothing here draws.

import type { Critter, SimEvent, SimState, WorldObject } from '../types.ts';
import { TICK_HZ } from '../types.ts';
import { FLOOR } from '../world.ts';
import { apart, apartFrom } from '../place.ts';
import { setState } from '../room.ts';
import { FEEDER_SPOT, HIVE, HIVE_DOOR_UP, NEST } from '../garden.ts';
import { nectarOf } from '../nectar.ts';
import { nightNow } from '../things/fruit.ts';
import { applyDriveChanges } from '../chemistry.ts';
import { blameThing } from '../caution.ts';
import { frightWakes } from '../sleep.ts';
import { scheduleRedecide } from '../critters.ts';
import { FEAR } from '../base.ts';
import { isSweetKind } from '../sweet.ts';
import { BEE, FEEDER_DEF, HIVE_DEF, HONEY_JAR_DEF, NEST_DEF, SONG, STING, WARB, type AnimalKind } from './kinds.ts';
import { animalsOf, bringOut, consumeThing, fromPool, gardenRandom, noteLiving } from './state.ts';

const DT = 1 / TICK_HZ;
const sec = (n: number): number => Math.round(n * TICK_HZ);
const heldBy = (s: SimState, o: WorldObject): 'you' | number | undefined => (s.youHold === o.id ? 'you' : s.critters.find((c) => c.pet.holding === o.id)?.id);

export const hiveOf = (s: SimState): WorldObject | undefined => s.objects.find((o) => o.kind === 'hive' && o.present);
export const jarOf = (s: SimState): WorldObject | undefined => s.objects.find((o) => o.kind === 'honeyjar' && o.present);
export const feederOf = (s: SimState): WorldObject | undefined => s.objects.find((o) => o.kind === 'feeder' && o.present);

/** The hive's store (honeys), the jar's, the nest's and the feeder's, with their empty defaults (a save from before slice 4). */
export function hiveStore(s: SimState): { honey: number } {
  const g = s.garden!;
  return (g.hive ??= { honey: 0 });
}
export function jarStore(s: SimState): { honeys: number; fill: number } {
  const g = s.garden!;
  return (g.jar ??= { honeys: 0, fill: 0 });
}
export function nestStore(s: SimState): { eggs: number[]; lastEgg: number } {
  const g = s.garden!;
  return (g.nest ??= { eggs: [], lastEgg: s.tick });
}
export function feederStore(s: SimState): { state: 'empty' | 'food' | 'nectar'; sec: number; sips: number } {
  const g = s.garden!;
  return (g.feeder ??= { state: 'empty', sec: 0, sips: 0 });
}

/** A flier's home: the hive (its spot, and its door's height) or the nest, on top of the apple tree. */
export function flierHome(s: SimState, k: AnimalKind): { x: number; z: number; up: number } {
  if (k.home === 'nest') return { x: NEST.x, z: NEST.z, up: NEST.y };
  const h = hiveOf(s);
  return { x: h?.x ?? HIVE.x, z: h?.z ?? HIVE.z, up: HIVE_DOOR_UP };
}

/** Where the feeder's ports are, for a warb hovering to sip (below its hook by its drop). */
export function feederPorts(s: SimState): { x: number; z: number; up: number } {
  const f = feederOf(s);
  return { x: f?.x ?? FEEDER_SPOT.x, z: f?.z ?? FEEDER_SPOT.z, up: FEEDER_SPOT.hook - FEEDER_SPOT.drop + 1 };
}

/** Does the feeder have a sip of nectar in it? */
export const feederHasNectar = (s: SimState): boolean => !!s.garden && feederStore(s).state === 'nectar' && feederStore(s).sips >= 1;

/** A flower with a whole sip of nectar in it now, not hanging off anything, not held. */
const hasSip = (s: SimState, o: WorldObject): boolean => o.present && (o.life?.nectar ?? 0) >= 1 && !!nectarOf(o) && heldBy(s, o) === undefined;

/**
 * A flower with nectar for this flier to go to, within its sight, that no other flier is going to: the nearest, with a
 * little chance in it so the bees spread over the beds. Undefined: none.
 */
export function flowerFor(s: SimState, k: AnimalKind, o: WorldObject): WorldObject | undefined {
  let best: WorldObject | undefined;
  let bestRank = Infinity;
  for (const f of s.objects) {
    if (!hasSip(s, f) || apart(f, o) > k.sees) continue;
    if (s.objects.some((a) => a !== o && a.life?.act === 'sip' && a.life.target === f.id)) continue;
    const rank = apart(f, o) + gardenRandom(s) * 30;
    if (rank < bestRank) {
      best = f;
      bestRank = rank;
    }
  }
  return best;
}

/** Is there a flower with nectar in this flier's sight (any, even one another is going to)? */
export function nectarSeen(s: SimState, k: AnimalKind, o: WorldObject): boolean {
  return s.objects.some((f) => hasSip(s, f) && apart(f, o) <= k.sees);
}

/** The height of a flower's nectar (where a flier hovers to sip it). */
export function flowerUp(f: WorldObject): number {
  return nectarOf(f)?.up ?? 6;
}

/**
 * A flier sips at what it came to (its `target`: a flower, or the feeder): one sip, if there is one. A bee carries it
 * home (`Life.bears`); a warb drinks it. Either way it feeds it. Returns what it got.
 */
export function sipAt(s: SimState, k: AnimalKind, o: WorldObject, at: WorldObject): number {
  const l = o.life!;
  let got = 0;
  if (at.kind === 'feeder') {
    const fd = feederStore(s);
    if (fd.state === 'nectar' && fd.sips >= 1) {
      fd.sips -= 1;
      got = 1;
      if (fd.sips < 1) {
        fd.state = 'empty';
        fd.sips = 0;
        fd.sec = 0;
        setState(at, 'empty');
        noteLiving(s, at, 'drunk dry', o.id);
      }
    }
  } else {
    const n = at.life?.nectar ?? 0;
    if (n >= 1 && nectarOf(at)) {
      at.life!.nectar = n - 1;
      got = 1;
    }
  }
  if (!got) return 0;
  l.force = Math.min(1, (l.force ?? 0) + k.life.foodGives);
  if (k.id === 'bee') l.bears = (l.bears ?? 0) + got;
  noteLiving(s, o, at.kind === 'feeder' ? 'sipped at the feeder' : 'sipped nectar');
  return got;
}

/** A bee home with nectar: it goes into the hive's store, `HIVE_DEF.sipsPerHoney` sips a honey, up to its most. */
export function bringHome(s: SimState, o: WorldObject): void {
  const l = o.life!;
  const sips = l.bears ?? 0;
  delete l.bears;
  if (!(sips > 0)) return;
  const h = hiveStore(s);
  const was = Math.floor(h.honey);
  h.honey = Math.min(HIVE_DEF.most, h.honey + sips / HIVE_DEF.sipsPerHoney);
  noteLiving(s, o, 'brought nectar home');
  const hive = hiveOf(s);
  if (hive && Math.floor(h.honey) > was) noteLiving(s, hive, 'made a honey');
}

// ---------- The nest and its eggs ----------

/** How many warbs there are: live ones (and kept nowhere: they fly) and the nest's eggs. */
export const warbPop = (s: SimState): number => animalsOf(s, WARB).length + nestStore(s).eggs.length;

/**
 * The nest's part of a tick: its eggs hatch after `NEST_DEF.hatchSec` (a young warb in the nest); an adult warb sitting on
 * it, its life force high, lays one `eggWaitSec` after the last, while warbs and eggs are fewer than its most; and with
 * no warb and no egg left, an egg appears in the nest after the kind's wait (RP6, never gone for good).
 */
export function tickNest(s: SimState): void {
  const g = s.garden!;
  const n = nestStore(s);
  for (let i = 0; i < n.eggs.length; i++) n.eggs[i] += DT;
  while (n.eggs.length && n.eggs[0] >= NEST_DEF.hatchSec) {
    const w = fromPool(s, WARB.thing);
    if (!w) break;
    n.eggs.shift();
    bringOut(s, w, NEST.x, NEST.z, { of: 'warb', phase: 'young', sec: 0, force: WARB.life.start, act: 'wander', actUntil: -1, target: -1, carrying: -1, up: NEST.y }, 'home');
    noteLiving(s, w, 'hatched');
  }
  const pop = warbPop(s);
  const sitting = animalsOf(s, WARB).find(
    (a) => a.life!.phase === 'adult' && (a.life!.force ?? 0) > WARB.life.high && a.life!.act === 'rest at home' && apartFrom(a, NEST.x, NEST.z) <= NEST_DEF.atWithin,
  );
  if (sitting && pop < WARB.maxPop && n.eggs.length < NEST_DEF.most && s.tick - n.lastEgg >= sec(NEST_DEF.eggWaitSec)) {
    n.eggs.push(0);
    n.lastEgg = s.tick;
    noteLiving(s, sitting, 'laid an egg');
  }
  if (pop > 0) {
    delete g.respawn.warb;
    return;
  }
  if (g.respawn.warb === undefined) g.respawn.warb = s.tick + sec(WARB.spawnWaitSec);
  else if (s.tick >= g.respawn.warb) {
    n.eggs.push(0);
    n.lastEgg = s.tick;
    delete g.respawn.warb;
  }
}

/** The hive's part of a tick: with fewer bees than their most, a young one comes out of it after the kind's wait. */
export function tickHive(s: SimState): void {
  const g = s.garden!;
  const hive = hiveOf(s);
  if (!hive) return;
  if (animalsOf(s, BEE).length >= BEE.maxPop) {
    delete g.respawn.bee;
    return;
  }
  if (g.respawn.bee === undefined) {
    g.respawn.bee = s.tick + sec(BEE.spawnWaitSec);
    return;
  }
  if (s.tick < g.respawn.bee) return;
  const b = fromPool(s, BEE.thing);
  delete g.respawn.bee;
  if (!b) return;
  bringOut(s, b, hive.x, hive.z ?? 0, { of: 'bee', phase: 'young', sec: 0, force: BEE.life.start, act: 'wander', actUntil: -1, target: -1, carrying: -1, up: HIVE_DOOR_UP }, 'home');
  noteLiving(s, b, 'came out of the hive');
}

// ---------- Stings ----------

/** A bee home or about the hive (it stings only there). */
function beeAtHive(s: SimState, hive: WorldObject): WorldObject | undefined {
  return animalsOf(s, BEE).find((b) => b.life!.fadesAt === undefined && apart(b, hive) <= STING.beesWithin);
}

/** The tick each critter was last stung (never saved: a reload only forgets the wait). */
const lastSting = new WeakMap<Critter, number>();

/**
 * A bee stings a critter (Rob: "sore and a fright, and starts a Caution that keeps it away from the hive"): the hot
 * cauldron's pain and a fall's fright, blamed on the hive. Only by the hive, never twice within `STING.againSec`.
 */
export function sting(s: SimState, me: Critter, hive: WorldObject, bee: WorldObject, ev: SimEvent[]): boolean {
  if (me.pet.dead) return false;
  const last = lastSting.get(me);
  if (last !== undefined && s.tick >= last && s.tick - last < sec(STING.againSec)) return false;
  lastSting.set(me, s.tick);
  const fear = me.chem.drives[FEAR];
  blameThing(me, hive.id);
  applyDriveChanges(s, me, { pain: me.genome.heat.cauldronBurn, fear: me.genome.world.fallScare }, 1, 'stung by a bee (ow!)', ev);
  frightWakes(me, me.chem.drives[FEAR] - fear);
  if (!me.pet.asleep) scheduleRedecide(s, me, me.genome.brain.reactionSec);
  // (The page's event, in the Garden's log as every living thing's: the bee, and `by` the critter it stung.)
  noteLiving(s, bee, 'stung a critter', me.id);
  return true;
}

/** Each tick: a critter on the ground by the hive, awake, may be stung, by chance (`STING.perSec`). */
export function tickStings(s: SimState, ev: SimEvent[]): void {
  const hive = hiveOf(s);
  if (!hive) return;
  for (const c of s.critters) {
    if (c.pet.dead || c.pet.asleep || c.pet.perch !== FLOOR || apart(c.pet, hive) > STING.within) continue;
    const bee = beeAtHive(s, hive);
    if (!bee) return;
    if (gardenRandom(s) < STING.perSec * DT) sting(s, c, hive, bee, ev);
  }
}

/** A critter pushed or hit the hive: the bees come out, and it is likely stung (`STING.poked`). */
export function pokeHive(s: SimState, me: Critter, hive: WorldObject, ev: SimEvent[]): void {
  noteLiving(s, hive, 'knocked', me.id);
  const bee = beeAtHive(s, hive);
  if (bee && gardenRandom(s) < STING.poked) sting(s, me, hive, bee, ev);
}

// ---------- The warb's song ----------

/**
 * Each tick, each warb awake (not asleep, not dead) sings now and then (`SONG.everySec` on average): each critter awake
 * within `SONG.reach` has its loneliness and boredom eased a little, fading to nothing at the edge. The page gets `sang` (the Garden's log).
 */
export function tickSong(s: SimState, ev: SimEvent[]): void {
  for (const w of animalsOf(s, WARB)) {
    const l = w.life!;
    if (l.fadesAt !== undefined || w.state === 'asleep') continue;
    if (gardenRandom(s) >= DT / SONG.everySec) continue;
    // (The page's event: `sang` in the Garden's log; where it is, and how high, is in `livingThings`.)
    noteLiving(s, w, 'sang');
    for (const c of s.critters) {
      if (c.pet.dead || c.pet.asleep) continue;
      const d = apart(c.pet, w);
      if (d > SONG.reach) continue;
      applyDriveChanges(s, c, SONG.eases, 1 - d / SONG.reach, 'heard the warb sing', ev);
    }
  }
}

// ---------- The honey jar ----------

/**
 * The jar each tick (Rob: "fills, the way the urn fills at the fountain, but only with as much as the hive has"): standing
 * by the hive on the ground, or in your hand there, not in a critter's paws, a honey every `fillSec` (in your hand
 * `heldFillSec`) while the hive has a whole one and the jar has room.
 */
export function tickJar(s: SimState): void {
  const jar = jarOf(s);
  const hive = hiveOf(s);
  if (!jar) return;
  const j = jarStore(s);
  const st = j.honeys > 0 ? 'honey' : 'empty';
  if (jar.state !== st) setState(jar, st);
  const holder = heldBy(s, jar);
  const h = hiveStore(s);
  if (!hive || typeof holder === 'number' || (holder === undefined && jar.on !== FLOOR) || apart(jar, hive) > HONEY_JAR_DEF.fillWithin || h.honey < 1 || j.honeys >= HONEY_JAR_DEF.most) {
    j.fill = 0;
    return;
  }
  j.fill += DT;
  if (j.fill + 1e-9 < (holder === 'you' ? HONEY_JAR_DEF.heldFillSec : HONEY_JAR_DEF.fillSec)) return;
  j.fill = 0;
  h.honey = Math.max(0, h.honey - 1);
  j.honeys += 1;
  setState(jar, 'honey');
  noteLiving(s, jar, 'filled a honey', holder);
}

/** A critter eats a honey from the jar (its eat: physical 'honey'): one fewer; the last, and it is empty. */
export function eatHoney(s: SimState, me: Critter, jar: WorldObject): void {
  const j = jarStore(s);
  if (j.honeys <= 0) return;
  j.honeys -= 1;
  if (j.honeys <= 0) setState(jar, 'empty');
  noteLiving(s, jar, 'a honey eaten', me.id);
}

// ---------- The feeder ----------

/** Can this go in the feeder (Rob: honey, any sweet, or a small fruit: a tomato yes, an apple or a melon no)? */
export function feederTakes(o: WorldObject): boolean {
  if (o.kind === 'tomato' || o.kind === 'fruit') return FEEDER_DEF.takes.includes(o.kind) && o.state !== 'rotten';
  return isSweetKind(o.kind);
}

/** Put food in the feeder (by you or a critter): it starts turning (or, nectar already, tops it up). */
export function fillFeeder(s: SimState, feeder: WorldObject, by: 'you' | number, what: string): void {
  const fd = feederStore(s);
  if (fd.state === 'nectar') fd.sips = Math.min(FEEDER_DEF.mostSips, fd.sips + FEEDER_DEF.sips);
  else {
    fd.state = 'food';
    fd.sec = 0;
    setState(feeder, 'food');
  }
  noteLiving(s, feeder, `${what} put in`, by);
}

/**
 * The feeder each tick: food in it turns to nectar after `FEEDER_DEF.turnSec`. Food (a small fruit, a sweet) put down by it
 * goes in; the honey jar put down by it, with honey, pours one honey in.
 */
export function tickFeeder(s: SimState, putDown: (o: WorldObject) => { by: 'you' | number } | undefined): void {
  const feeder = feederOf(s);
  if (!feeder) return;
  const fd = feederStore(s);
  if (feeder.state !== fd.state) setState(feeder, fd.state);
  if (fd.state === 'food') {
    fd.sec += DT;
    if (fd.sec >= FEEDER_DEF.turnSec) {
      fd.state = 'nectar';
      fd.sips = Math.min(FEEDER_DEF.mostSips, Math.max(fd.sips, FEEDER_DEF.sips));
      setState(feeder, 'nectar');
      noteLiving(s, feeder, 'turned to nectar');
    }
  }
  for (const o of s.objects) {
    if (!o.present || o.life?.stem !== undefined || (o.kind !== 'honeyjar' && !feederTakes(o))) continue;
    // (Asked of each such thing every tick, so where it stood before it was put down is known.)
    const down = putDown(o);
    if (!down || apartFrom(o, feeder.x, feeder.z ?? 0) > FEEDER_DEF.within) continue;
    if (o.kind === 'honeyjar') {
      const j = jarStore(s);
      if (j.honeys <= 0) continue;
      j.honeys -= 1;
      if (j.honeys <= 0) setState(o, 'empty');
      fillFeeder(s, feeder, down.by, 'a honey');
      continue;
    }
    consumeThing(s, o);
    fillFeeder(s, feeder, down.by, o.kind);
  }
}

/** The night, for the fliers (slice 5's button; `nightNow`). */
export const flierNight = (s: SimState): boolean => nightNow(s);
