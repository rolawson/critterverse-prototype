// Plants (GA, research/ga-gb-rules.md sections 4 to 7): growth phases on their needs (PL1, PL2, PL4), wetness (PL3),
// fruit with phases of its own (PL5), picking (PL6), spacing (SP1 to SP3), max pop (MP1, MP2), seeds and spawn points
// (RP2, RP5, RP6). Plants have phases and nothing else: no life force, and nothing wilts or dies of neglect (PL4, Rob
// 11/28: "there's no rain"). A plant knows nothing about the time of day: it asks its spot what it has (PL2).

import type { SimState, WorldObject } from '../types.ts';
import { TICK_HZ } from '../types.ts';
import { FLOOR, ROOMS } from '../world.ts';
import { airAt } from '../heat.ts';
import { footprintOf, insideFootprint, setState, worldGenome } from '../room.ts';
import { apart } from '../place.ts';
import { underOpenSky } from '../zones.ts';
import { growsNow } from '../things/fruit.ts';
import { agesNow, inIcebox } from '../things/icebox.ts';
import { bedAt } from '../garden.ts';
import { LIGHTS, PLANT_KINDS, ROSE, WETNESS, type FruitDef, type PhaseNeeds, type PlantKind, type PlantPhase } from './kinds.ts';
import { bringOut, fromPool, gardenRandom, noteLiving, plantsOf, retire, seedsOf } from './state.ts';
import { tickBrassica, tickDatulip } from './crops.ts';
import { tickNectar } from '../nectar.ts';

/** The light at a spot (PL2), by kind: the sun or the moon under open sky, a lamp or a fire near. */
export function lightAt(s: SimState, x: number, z: number): { sun: number; moon: number; lamp: number } {
  const place = ROOMS[s.room].place;
  const open = !!place && underOpenSky(place, x, z);
  // (Until slice 5's night button the sky is always day: `growsNow`. So a plant that needs moonlight, the datulip, waits.)
  const day = growsNow(s);
  const lit = s.objects.some(
    (o) => o.present && (((o.kind === 'torch' || o.kind === 'candle' || o.kind === 'cauldron') && o.state === 'lit') || (o.kind === 'lamp' && o.state === 'on')) && apart(o, { x, z }) <= LIGHTS.lampWithin,
  );
  return { sun: open && day ? LIGHTS.sunAt : 0, moon: open && !day ? LIGHTS.moonAt : 0, lamp: lit ? LIGHTS.lampAt : 0 };
}

/** What a spot has for a plant: its light, its warmth, its soil. */
export interface SpotHas {
  light: { sun: number; moon: number; lamp: number };
  warmth: number;
  bed: boolean;
  open: boolean;
}

export function spotHas(s: SimState, x: number, z: number): SpotHas {
  let m = spotCache.get(s);
  if (!m) spotCache.set(s, (m = new Map()));
  const key = Math.round(x * 100) * 1e6 + Math.round(z * 100);
  const had = m.get(key);
  if (had && had.night === !!s.night && s.tick >= had.tick && s.tick - had.tick < SPOT_REFRESH_SEC * TICK_HZ) return had.has;
  const place = ROOMS[s.room].place;
  const has = { light: lightAt(s, x, z), warmth: airAt(s, worldGenome(s), x, 0, -1, z), bed: !!bedAt(x, z), open: !!place && underOpenSky(place, x, z) };
  if (m.size > 400) m.clear();
  m.set(key, { tick: s.tick, night: !!s.night, has });
  return has;
}

/**
 * HT slice 4, the speed fix: what a spot has (its warmth, and its light with it) is asked again at most once a second.
 * Nineteen more plants each asking `airAt` and scanning for lamps every tick nearly doubled a Hearth step; a plant grows
 * over minutes, so a second's lag in feeling a fire's warmth (or a lamp, or the night) reach it changes nothing you
 * could see. (Day turning to night asks again at once.) Kept beside the state, never saved, so a loaded game asks afresh.
 */
export const SPOT_REFRESH_SEC = 1;
const spotCache = new WeakMap<SimState, Map<number, { tick: number; night: boolean; has: SpotHas }>>();

/** Are a phase's needs met at a spot (PL1)? Water is never one (PL3). */
export function needsMet(n: PhaseNeeds, has: SpotHas): boolean {
  if (n.light && !n.light.from.some((k) => has.light[k] >= n.light!.at)) return false;
  if (n.warmth && (has.warmth < n.warmth[0] || has.warmth > n.warmth[1])) return false;
  if (n.soil === 'bed' && !has.bed) return false;
  if (n.soil === 'pot') return false;
  return true;
}

/** How fast a phase goes at a spot now: 0 while a need isn't met (it stalls), faster watered. */
export function phaseRate(p: PlantPhase, has: SpotHas, wet: number): number {
  if (!needsMet(p.needs, has)) return 0;
  return p.needs.water !== undefined && wet >= p.needs.water ? (p.wetTimes ?? 1) : 1;
}

/** How fast a wet spot dries a second (PL3): faster in sun and in heat. */
function dryPerSec(has: SpotHas): number {
  return WETNESS.dryPerSec * (has.open ? WETNESS.sunDryTimes : 1) + WETNESS.heatDryPerSec * Math.max(0, has.warmth - 0.5);
}

const phaseOf = (k: PlantKind, id: string): PlantPhase | undefined => k.phases.find((p) => p.id === id);
const heldByAnyone = (s: SimState, o: WorldObject): boolean => s.youHold === o.id || s.critters.some((c) => c.pet.holding === o.id);
const hangingOn = (s: SimState, plant: WorldObject): WorldObject[] => s.objects.filter((o) => o.present && o.life?.stem === plant.id);

/** The larger spacing of two kinds (SP1). */
function spacingOf(a: PlantKind, b: PlantKind | undefined): number {
  return Math.max(a.spacing, b?.spacing ?? 0);
}

/**
 * Could a plant of this kind take root here (SP1 to SP3, MP2)? On its soil, no other plant (or sprouting seed) closer than
 * the larger spacing, and its kind under max pop. `self`: the seed asking, not counted.
 */
export function canRoot(s: SimState, k: PlantKind, x: number, z: number, self?: WorldObject): boolean {
  if (k.soil === 'bed' && !bedAt(x, z)) return false;
  if (k.soil === 'pot') return false;
  // (GF step C: never under a solid thing standing on the bed's soil, the fountain or the urn out in the flower garden.)
  if (s.objects.some((o) => { const f = o.present ? footprintOf(s, o) : undefined; return !!f && insideFootprint(o, f, x, z, 0); })) return false;
  const here = { x, z };
  for (const other of PLANT_KINDS) {
    for (const p of plantsOf(s, other)) if (apart(p, here) < spacingOf(k, other)) return false;
    for (const sd of seedsOf(s, other)) if (sd !== self && sd.present && (sd.life?.sec ?? 0) > 0 && apart(sd, here) < spacingOf(k, other)) return false;
  }
  return popOf(s, k, self) < k.maxPop;
}

/** How many of a kind are alive in the place (MP1): growing plants and sprouting seeds (loose seeds and picked fruit don't count). */
export function popOf(s: SimState, k: PlantKind, self?: WorldObject): number {
  return plantsOf(s, k).length + seedsOf(s, k).filter((sd) => sd !== self && sd.present && (sd.life?.sec ?? 0) > 0).length;
}

/** Drop a seed of a kind at a spot (RP2), from its pool. None when the pool is out. */
export function dropSeed(s: SimState, k: PlantKind, x: number, z: number): WorldObject | undefined {
  const sd = fromPool(s, k.seed);
  if (!sd) return undefined;
  bringOut(s, sd, x, z, { of: k.id, phase: k.phases[0].id, sec: 0, wet: 0, more: 0 });
  noteLiving(s, sd, 'dropped');
  return sd;
}

/** A plant's next phase: the next one (its look and its needs), or gone (null). Fruit and parts at a phase's end fall or go. */
function nextPhase(s: SimState, k: PlantKind, o: WorldObject, to: string | null): void {
  const l = o.life!;
  const from = phaseOf(k, l.phase);
  // (What it dropped at the phase's end: its seeds, RP2.)
  const seeds = from?.gives?.seeds;
  if (seeds) {
    const n = seeds.least + Math.floor(gardenRandom(s) * (seeds.most - seeds.least + 1));
    for (let i = 0; i < n; i++) {
      const a = gardenRandom(s) * 2 * Math.PI;
      const r = seeds.near + gardenRandom(s) * (seeds.far - seeds.near);
      dropSeed(s, k, o.x + Math.cos(a) * r, (o.z ?? 0) + Math.sin(a) * r);
    }
  }
  // (A part still on it at its phase's end goes: the flower to its seed head, the seed head to the withering.)
  if (from?.gives?.part) for (const p of hangingOn(s, o)) if (p.kind === from.gives.part) retire(s, p);
  if (to === null || !phaseOf(k, to)) {
    noteLiving(s, o, 'gone');
    retire(s, o);
    return;
  }
  l.phase = to;
  l.sec = 0;
  l.grown = 0;
  // (Its look to a critter follows its phase: KIND_DEFS says which class.)
  setState(o, to);
  noteLiving(s, o, to);
}

/** Hang a fruit or a part on a plant, from its pool. (HT slice 2: on a tree with spots, `slot` is the spot.) */
function hang(s: SimState, k: PlantKind, plant: WorldObject, thing: WorldObject['kind'], i: number, slot?: number): WorldObject | undefined {
  const o = fromPool(s, thing);
  if (!o) return undefined;
  const r = k.fruit && thing === k.fruit.thing ? k.fruit.hangR : 1.5;
  const a = (i * 2 * Math.PI) / 3 + 0.5;
  const fruit = k.fruit && thing === k.fruit.thing;
  const at = slot !== undefined && k.fruit?.slots?.[slot];
  const x = at ? plant.x + at.dx : plant.x + Math.cos(a) * r;
  const z = at ? (plant.z ?? 0) + at.dz : (plant.z ?? 0) + Math.sin(a) * r * 0.5;
  // (HT slice 3: a corn cob grows with its bites in it, `Life.left`.)
  const bites = fruit ? k.fruit!.bites : undefined;
  bringOut(s, o, x, z, { of: k.id, phase: fruit ? k.fruit!.phases[0].id : 'part', sec: 0, stem: plant.id, ...(at ? { slot } : {}), ...(bites ? { left: bites } : {}) }, fruit ? k.fruit!.phases[0].id : '');
  noteLiving(s, o, fruit ? 'set fruit' : thing === 'bloom' || thing === 'rose' ? 'flowered' : thing === 'brassicahead' ? 'grew a head' : 'went to seed');
  return o;
}

/** A rooted plant's tick: dry, grow through its phase on its needs, fruit, hang its part, go on. */
function tickPlant(s: SimState, k: PlantKind, o: WorldObject, dt: number): number {
  const l = o.life!;
  const p = phaseOf(k, l.phase);
  if (!p) return 0;
  const has = spotHas(s, o.x, o.z ?? 0);
  l.wet = Math.max(0, (l.wet ?? 0) - dryPerSec(has) * dt);
  const rate = phaseRate(p, has, l.wet);
  const grow = dt * rate;
  // (Its part: hung as the phase starts; picked off, the plant goes straight on to `picked`.)
  if (p.gives?.part) {
    const on = hangingOn(s, o).some((x) => x.kind === p.gives!.part);
    if (!on && (l.grown ?? 0) === 0) {
      if (hang(s, k, o, p.gives.part, 0)) l.grown = 1;
    } else if (!on && (l.grown ?? 0) > 0 && p.picked) {
      // (HT slice 4, for the page: a brassica whose head was taken (picked or eaten) keeps its cut stump, saved, until it
      // grows its next head: `Life.cut`.)
      if (o.kind === 'brassica') l.cut = true;
      nextPhase(s, k, o, p.picked);
      return rate;
    }
  }
  // (Fruiting: a fruit every so often, up to its most; done once they are all off it, then back to flowering.)
  const fruit = p.gives?.fruit;
  // (HT slice 2, the apple tree: it keeps up to `most` on it, one more every `everySec` of growth while it has fewer, each
  // at a free spot of its own.)
  if (fruit?.steady && k.fruit) {
    l.sec += grow;
    const on = hangingOn(s, o).filter((x) => x.kind === k.fruit!.thing);
    const slots = k.fruit.slots ?? [];
    const free = slots.findIndex((_, i) => !on.some((x) => x.life?.slot === i));
    if (on.length < fruit.most && l.sec >= fruit.everySec) {
      l.sec = 0;
      hang(s, k, o, k.fruit.thing, on.length, free >= 0 ? free : undefined);
    }
    return rate;
  }
  if (fruit && k.fruit) {
    l.sec += grow;
    const grown = l.grown ?? 0;
    if (grown < fruit.most && l.sec >= grown * fruit.everySec) {
      hang(s, k, o, k.fruit.thing, grown);
      // (Counted even when the pool is out: the plant's round is still done in time.)
      l.grown = grown + 1;
    }
    if ((l.grown ?? 0) >= fruit.most && !hangingOn(s, o).some((x) => x.kind === k.fruit!.thing)) nextPhase(s, k, o, p.next);
    return rate;
  }
  l.sec += grow;
  if (p.sec > 0 && l.sec >= p.sec) nextPhase(s, k, o, p.next);
  return rate;
}

/** A fruit's tick (PL5): ripening at its plant's pace on it, at its own off it; overripe, it falls; fallen, it rots. */
function tickFruit(s: SimState, k: PlantKind, o: WorldObject, dt: number, rates: Map<number, number>): void {
  const l = o.life!;
  const f = k.fruit!;
  const plant = l.stem !== undefined ? s.objects.find((x) => x.id === l.stem && x.present) : undefined;
  if (l.stem !== undefined && !plant) l.stem = undefined;
  // (Taken off it, by a critter's paw or your hand, or moved: picked, PL6.)
  if (l.stem !== undefined && (heldByAnyone(s, o) || (plant && apart(o, plant) > f.hangR + 3))) pickOff(s, o, s.youHold === o.id ? 'you' : (s.critters.find((c) => c.pet.holding === o.id)?.id ?? 'you'), false);
  // (HT slice 2: a whole sweet melon let go, or falling off something, cracks.)
  if (f.cracked) watchWhole(s, o);
  // (GF step C, Rob 11/29: "putting in ice box and taking out should dramatically extend shelf life": in the ice box,
  // switched on, its clock stands still; taken out, it carries on from where it was.)
  // (HT: and in its grace once out, as long as it was in, up to ten minutes: things/icebox.ts `agesNow`.)
  if (!agesNow(s, o)) return;
  const onPlant = l.stem !== undefined;
  // (HT slice 3, the corn cob: lying loose on the ground `goneSec`, it is gone. Held or in the basket, it waits.)
  if (f.goneSec !== undefined && !onPlant) {
    if (heldByAnyone(s, o) || !o.present || s.garden?.basket.includes(o.id)) return;
    l.more = (l.more ?? 0) + dt;
    if (l.more >= f.goneSec) {
      noteLiving(s, o, 'gone');
      retire(s, o);
    }
    return;
  }
  l.sec += dt * (onPlant ? (rates.get(l.stem!) ?? 0) : 1);
  // (GF step C: rotten, `rotSec`, then it rots away.)
  if (l.phase === 'rotten') {
    if (l.sec < f.rotSec || heldByAnyone(s, o)) return;
    rotAway(s, k, o);
    return;
  }
  // (HT slice 2: a cracked melon goes through its cracked phases.)
  const list = phasesOf(f, l.phase);
  const i = list.findIndex((p) => p.id === l.phase);
  const ph = list[i];
  if (!ph) return;
  if (l.sec < ph.sec) return;
  if (i < list.length - 1) {
    l.phase = list[i + 1].id;
    l.sec = 0;
    setState(o, l.phase);
    noteLiving(s, o, l.phase);
    // (HT slice 2, the apple tree: one hanging out of a critter's reach falls as it ripens; a low one, as it goes past
    // `fallsAfter`, and goes on ripening on the ground.)
    if (onPlant && l.slot !== undefined && ((l.phase === 'ripe' && (f.slots?.[l.slot]?.up ?? 0) > (f.reachUp ?? Infinity)) || ph.id === f.fallsAfter)) fallOff(s, o);
    return;
  }
  // (Overripe to its end: on the plant, it falls beside it; either way it is rotten now, GF step C.)
  if (onPlant) {
    l.stem = undefined;
    o.z = Math.min((o.z ?? 0) + 2, ROOMS[s.room].depth ?? 0);
    noteLiving(s, o, 'fell');
  }
  l.phase = 'rotten';
  l.sec = 0;
  setState(o, 'rotten');
  noteLiving(s, o, 'rotten');
}

/** A fruit's ripeness phases, whole or (HT slice 2, the melon) cracked open: the list its phase is in. */
function phasesOf(f: FruitDef, phase: string): readonly { id: string; sec: number }[] {
  return f.cracked?.phases.some((p) => p.id === phase) ? f.cracked.phases : f.phases;
}

/** HT slice 2: a fruit falls off its plant (or tree) to the ground below where it hung. */
function fallOff(s: SimState, o: WorldObject): void {
  const l = o.life!;
  l.stem = undefined;
  delete l.slot;
  o.on = FLOOR;
  noteLiving(s, o, 'fell');
}

/**
 * HT slice 2 (the sweet melon): a whole one, let go by you or a critter (put down, dropped or thrown, from any height) or
 * falling off something it stood on, cracks open (`crackMelon`). It keeps, each tick, whether it was in somebody's hands
 * or up on something (`Life.was`). Not in the ice box or the basket: put in, it is put, not dropped.
 */
function watchWhole(s: SimState, o: WorldObject): void {
  const l = o.life!;
  const held = heldByAnyone(s, o);
  const kept = !o.present || !!s.garden?.basket.includes(o.id) || inIcebox(s, o.id);
  if (!kept && !held && l.stem === undefined && (l.was === 'held' || (l.was === 'up' && o.on === FLOOR))) crackMelon(s, o, 'dropped');
  const was = kept || l.stem !== undefined ? undefined : held ? 'held' : o.on !== FLOOR ? 'up' : undefined;
  if (was) l.was = was;
  else delete l.was;
}

/** HT slice 2: a whole sweet melon cracks open: `cracked.eats` eats in it, and it spoils from now as a fruit does. */
export function crackMelon(s: SimState, o: WorldObject, why: 'dropped' | 'put down'): boolean {
  const l = o.life;
  const k = l ? PLANT_KINDS.find((p) => p.id === l.of) : undefined;
  const c = k?.fruit?.cracked;
  if (!l || !c || o.kind !== k!.fruit!.thing || l.phase !== 'ripe') return false;
  if (l.stem !== undefined) pickOff(s, o, 'you', false);
  delete l.was;
  l.phase = c.phases[0].id;
  l.sec = 0;
  l.left = c.eats;
  setState(o, l.phase);
  noteLiving(s, o, `cracked (${why})`);
  return true;
}

/** A rotten fruit's end (GF step C): it rots away; rotting on bed soil, it sometimes leaves a seed (RP2). */
function rotAway(s: SimState, k: PlantKind, o: WorldObject): void {
  const f = k.fruit!;
  // (Rotting on bed soil, it sometimes leaves a seed: RP2.)
  const at = { x: o.x, z: o.z ?? 0 };
  const loose = o.present && !heldByAnyone(s, o);
  noteLiving(s, o, 'rotted');
  retire(s, o);
  if (loose && bedAt(at.x, at.z) && gardenRandom(s) < f.seedChance) dropSeed(s, k, at.x, at.z);
}

/** A seed's tick (RP4, SP3): it sprouts once its first phase's needs are met where it may take root; else it lies, then rots. */
function tickSeed(s: SimState, k: PlantKind, o: WorldObject, dt: number): void {
  const l = o.life!;
  if (!o.present || heldByAnyone(s, o)) return;
  const p = k.phases[0];
  const has = spotHas(s, o.x, o.z ?? 0);
  l.wet = Math.max(0, (l.wet ?? 0) - dryPerSec(has) * dt);
  const may = canRoot(s, k, o.x, o.z ?? 0, o);
  const rate = may ? phaseRate(p, has, l.wet) : 0;
  if (rate > 0) {
    l.sec += dt * rate;
    l.more = 0;
  } else {
    l.more = (l.more ?? 0) + dt;
    if (l.more >= k.seedKeepsSec) {
      noteLiving(s, o, 'rotted');
      retire(s, o);
      return;
    }
  }
  if (l.sec < p.sec) return;
  // (It sprouts: the seed goes, a plant in its second phase stands where it was.)
  const plant = fromPool(s, k.thing);
  if (!plant) return;
  const at = { x: o.x, z: o.z ?? 0 };
  const wet = l.wet;
  retire(s, o);
  const second = k.phases[1].id;
  bringOut(s, plant, at.x, at.z, { of: k.id, phase: second, sec: 0, wet, grown: 0 }, second);
  noteLiving(s, plant, 'sprouted');
}

/** A picked part's tick: a seed head left lying rots away (a picked flower keeps: PL4). */
function tickPart(s: SimState, k: PlantKind, o: WorldObject, dt: number): void {
  const l = o.life!;
  const plant = l.stem !== undefined ? s.objects.find((x) => x.id === l.stem && x.present) : undefined;
  if (l.stem !== undefined && !plant) l.stem = undefined;
  if (l.stem !== undefined && (heldByAnyone(s, o) || (plant && apart(o, plant) > 4))) pickOff(s, o, s.youHold === o.id ? 'you' : (s.critters.find((c) => c.pet.holding === o.id)?.id ?? 'you'), false);
  // (HT slice 2: a picked rose wilts after `ROSE.wiltSec`, in a paw or not, unless it is put in a pot (then it is the
  // pot's, and gone from here); wilted, it is gone `ROSE.goneSec` later.)
  if (l.stem === undefined && o.kind === 'rose' && o.present) {
    l.more = (l.more ?? 0) + dt;
    if (o.state !== 'wilted' && l.more >= ROSE.wiltSec) {
      setState(o, 'wilted');
      noteLiving(s, o, 'wilted');
    } else if (o.state === 'wilted' && l.more >= ROSE.wiltSec + ROSE.goneSec && !heldByAnyone(s, o)) {
      noteLiving(s, o, 'rotted');
      retire(s, o);
    }
    return;
  }
  if (l.stem !== undefined || o.kind !== 'seedhead' || !o.present || heldByAnyone(s, o)) return;
  l.more = (l.more ?? 0) + dt;
  if (l.more >= k.seedKeepsSec) {
    noteLiving(s, o, 'rotted');
    retire(s, o);
  }
}

/** Never gone for good (RP6): with none of a kind left (no plants, no seeds), a seed turns up in its bed after a wait. */
function tickRespawn(s: SimState, k: PlantKind): void {
  const g = s.garden!;
  const any = plantsOf(s, k).length > 0 || seedsOf(s, k).length > 0;
  if (any) {
    delete g.respawn[k.id];
    return;
  }
  if (g.respawn[k.id] === undefined) {
    g.respawn[k.id] = s.tick + Math.round(k.spawn.waitSec * TICK_HZ);
    return;
  }
  if (s.tick < g.respawn[k.id]) return;
  const free = k.spawn.points.filter((p) => canRoot(s, k, p.x, p.z ?? 0));
  const at = free.length ? free[Math.floor(gardenRandom(s) * free.length)] : k.spawn.points[0];
  if (dropSeed(s, k, at.x, at.z ?? 0)) delete g.respawn[k.id];
}

/**
 * The plants' part of a tick (`ticks` of them at once: 1 while the game is open, more while catching up on the time it was
 * closed, section 9). Rooted plants first, so their fruit ripen at their pace; then fruit, parts and seeds; then respawns.
 */
export function tickPlants(s: SimState, ticks = 1): void {
  if (!s.garden) return;
  const dt = ticks / TICK_HZ;
  const rates = new Map<number, number>();
  for (const k of PLANT_KINDS) {
    for (const o of plantsOf(s, k)) {
      const rate = tickPlant(s, k, o, dt);
      rates.set(o.id, rate);
      // (HT slice 3: the brassica's leaves and flowers, the datulip open at night.)
      if (!o.life) continue;
      if (k.id === 'brassica') tickBrassica(s, o, rate, dt);
      else if (k.id === 'datulip') tickDatulip(s, o);
    }
  }
  for (const o of s.objects) {
    const l = o.life;
    if (!l) continue;
    const k = PLANT_KINDS.find((p) => p.id === l.of);
    if (!k) continue;
    // (GF step C: a tomato in the ice box ticks too, so switched off it ripens on; switched on, its clock stands still.)
    // (HT slice 2: and every plant's fruit, the melon and the apples too.)
    const kept = s.garden.basket.includes(o.id) || (o.kind === k.fruit?.thing && inIcebox(s, o.id));
    if (!o.present && !kept) continue;
    if (k.fruit && o.kind === k.fruit.thing) tickFruit(s, k, o, dt, rates);
    else if (o.kind === k.seed) tickSeed(s, k, o, dt);
    else if (o.kind !== k.thing) tickPart(s, k, o, dt);
  }
  for (const k of PLANT_KINDS) tickRespawn(s, k);
  // (HT slice 3: the flowering plants' nectar, for slice 4's bees and warb: core/nectar.ts.)
  tickNectar(s, dt);
}

/**
 * Pick a fruit or a part off its plant (PL6), by you or a critter (its id). Picked by you, it comes off beside the plant;
 * by a critter, it is in its paws already. A dayflower whose flower or seed head is picked goes on (its `picked` phase).
 */
export function pickOff(s: SimState, o: WorldObject, by: 'you' | number, place = true): void {
  const l = o.life;
  if (!l || l.stem === undefined) return;
  const plant = s.objects.find((x) => x.id === l.stem);
  l.stem = undefined;
  l.more = 0;
  // (Off its tree, an apple's spot there is free again.)
  delete l.slot;
  if (place && plant && by === 'you') {
    o.x = plant.x + 3;
    o.z = plant.z;
    o.homeX = o.x;
    o.homeZ = o.z;
  }
  noteLiving(s, o, 'picked', by);
}

/** Wet every planted spot (plants and seeds) within reach of where water is poured (PL3). How many it wet. */
export function wetAround(s: SimState, x: number, z: number): number[] {
  const ids: number[] = [];
  for (const o of s.objects) {
    if (!o.present || !o.life || o.life.wet === undefined) continue;
    if (apart(o, { x, z }) > WETNESS.wetsWithin) continue;
    o.life.wet = WETNESS.wetTo;
    ids.push(o.id);
  }
  return ids;
}

/** Pour the full watering can on a spot (PL3, Rob: "watering plants helps them grow faster"): it is empty after. */
export function pour(s: SimState, can: WorldObject, x: number, z: number, by: 'you' | number): void {
  if (can.state !== 'full' || !s.garden) return;
  wetAround(s, x, z);
  setState(can, 'empty');
  s.garden.canFill = 0;
  noteLiving(s, can, 'watered', by);
}
