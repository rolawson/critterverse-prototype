// The living things' state in the room (GA, GB): the Garden's shared state (`SimState.garden`), each living thing's own
// (`WorldObject.life`), and the pools they come from. Every living thing, fruit, seed and egg is one of the room's things,
// always the same ones, away until it is needed (the fruit's and the loaf's pattern): a room's things never grow or shrink,
// so a save, the critters' sight and the page all see a fixed list. Only a room with a Garden (the Hearth) has any.

import type { GardenState, KindName, Life, SimState, WorldObject } from '../types.ts';
import { FLOOR, KIND_DEFS, ROOMS } from '../world.ts';
import { clampDepth, clampRoom, setState } from '../room.ts';
import { nextRandom } from '../rng.ts';
import { biteLoaf } from '../things/bread.ts';
import { putAway } from '../things/fruit.ts';
import { usePart } from '../things/tea.ts';
import { ANIMAL_KINDS, BEE, BOWL, FEEDER_DEF, HIVE_DEF, HONEY_JAR_DEF, LIVING_KINDS, MOUND_DEF, NEST_DEF, PLANT_KINDS, WARB, type AnimalKind, type LivingKindId, type PlantKind } from './kinds.ts';
import { HIVE, HIVE_DOOR_UP, NEST } from '../garden.ts';
import { firstStarflies, jarredOk } from './starflies.ts';

/** How many happenings the Garden keeps for the page (`GardenState.log`). */
export const LOG_MOST = 30;

/** The kinds of thing that come and go from pools (away until needed). */
export const POOLED: readonly KindName[] = ['tomatoplant', 'tomato', 'dayflower', 'bloom', 'seedhead', 'seed', 'goldfish', 'shufflebug', 'egg',
  // (HT slice 2.)
  'melonvine', 'melon', 'appletree', 'apple', 'rosebush', 'rose',
  // (HT slice 3.)
  'cornstalk', 'cob', 'brassica', 'brassicahead', 'datulip',
  // (HT slice 4.)
  'bee', 'warb',
  // (HT slice 5.)
  'starfly'];

/** Does this room have a Garden (living things)? */
export function hasGarden(s: SimState): boolean {
  return !!s.garden;
}

/** Does this kind of room have one? (The Hearth since GA: it takes in the Garden.) */
export function roomHasGarden(room: SimState['room']): boolean {
  return ROOMS[room].things.some((t) => t.kind === 'mound');
}

/** The Garden's random numbers (its own, so the critters' run as they would without it). */
export function gardenRandom(s: SimState): number {
  return s.garden ? nextRandom(s.garden) : 0;
}

/** Note something that happened to a living thing, for the page. */
export function noteLiving(s: SimState, o: WorldObject, what: string, by?: 'you' | number): void {
  if (!s.garden) return;
  s.garden.log.push({ tick: s.tick, id: o.id, kind: o.kind, what, ...(by !== undefined ? { by } : {}) });
  if (s.garden.log.length > LOG_MOST) s.garden.log.splice(0, s.garden.log.length - LOG_MOST);
}

/** A spare thing of this kind from its pool: away, not in the basket, the bowl or the ice box. Undefined when all are out (max pop's backstop). */
export function fromPool(s: SimState, kind: KindName): WorldObject | undefined {
  const kept = new Set([...(s.garden?.basket ?? []), ...(s.garden?.bowl.food ?? []), ...(s.icebox ?? [])]);
  return s.objects.find((o) => o.kind === kind && !o.present && !o.life && !kept.has(o.id));
}

/** Bring a thing out of its pool at a spot, with its life. */
export function bringOut(_s: SimState, o: WorldObject, x: number, z: number, life: Life, state = KIND_DEFS[o.kind].states[0] ?? ''): WorldObject {
  o.present = true;
  o.x = clampRoom(_s, x);
  o.homeX = o.x;
  o.z = clampDepth(_s, z);
  o.homeZ = o.z;
  o.vx = 0;
  if (o.vz !== undefined) o.vz = 0;
  o.on = FLOOR;
  o.returnsAt = -1;
  o.life = life;
  setState(o, state);
  return o;
}

/** Put a thing back in its pool: away, its life gone. */
export function retire(s: SimState, o: WorldObject): void {
  o.present = false;
  delete o.life;
  o.vx = 0;
  if (o.vz !== undefined) o.vz = 0;
  o.on = FLOOR;
  setState(o, KIND_DEFS[o.kind].states[0] ?? '');
  if (s.youHold === o.id) s.youHold = -1;
  for (const c of s.critters) if (c.pet.holding === o.id) c.pet.holding = -1;
  // (GF step C: out of the ice box too, gone in it: a bug faded there, a tomato rotted away.)
  if (s.icebox?.includes(o.id)) s.icebox = s.icebox.filter((id) => id !== o.id);
  if (s.garden) {
    s.garden.basket = s.garden.basket.filter((id) => id !== o.id);
    s.garden.bowl.food = s.garden.bowl.food.filter((id) => id !== o.id);
  }
  // (Whatever was carrying it, or after it, lets go.)
  for (const a of s.objects) {
    if (a.life?.carrying === o.id) a.life.carrying = -1;
    if (a.life?.target === o.id) a.life.target = -1;
    if (a.life?.stem === o.id) a.life.stem = undefined;
  }
}

/**
 * A thing used up by an animal (eaten by the fish as it falls in the bowl, or carried into the mound's store): each kind
 * goes the way it goes when a critter eats it up. A living thing's pool takes it back; the loaf goes, so the box can give
 * another; the plant's fruit and its parts are put away, ready to grow again.
 */
export function consumeThing(s: SimState, o: WorldObject): void {
  if (o.life || POOLED.includes(o.kind)) return retire(s, o);
  if (o.kind === 'bread') {
    setState(o, 'last bite');
    return biteLoaf(s, o);
  }
  if (o.kind === 'fruit') return putAway(s, o);
  if (o.kind === 'leaf' || o.kind === 'flower') return usePart(s, o);
  for (const c of s.critters) if (c.pet.holding === o.id) c.pet.holding = -1;
  if (s.youHold === o.id) s.youHold = -1;
  o.present = false;
}

/** The living kind a thing belongs to (its life's), if it has one. */
export function kindOf(o: WorldObject): PlantKind | AnimalKind | undefined {
  return o.life ? LIVING_KINDS[o.life.of] : undefined;
}

/** Every thing in the room with a life (a plant, an animal, a fruit, a part, a seed or an egg), out or kept. */
export function withLife(s: SimState): WorldObject[] {
  return s.objects.filter((o) => !!o.life);
}

/** The live plants of a kind (out in the room, rooted). */
export function plantsOf(s: SimState, k: PlantKind): WorldObject[] {
  return s.objects.filter((o) => o.kind === k.thing && o.present && o.life?.of === k.id);
}

/** The live animals of a kind, dead ones not counted. */
export function animalsOf(s: SimState, k: AnimalKind): WorldObject[] {
  return s.objects.filter((o) => o.kind === k.thing && o.present && o.life?.of === k.id && o.life.fadesAt === undefined);
}

/** The eggs of a kind, out or carried (an egg in the bowl's water included). */
export function eggsOf(s: SimState, k: AnimalKind): WorldObject[] {
  return s.objects.filter((o) => o.kind === k.egg && o.life?.of === k.id);
}

/** The seeds of a kind (loose, and sprouting). */
export function seedsOf(s: SimState, k: PlantKind): WorldObject[] {
  return s.objects.filter((o) => o.kind === k.seed && o.life?.of === k.id);
}

/** The mound, if the room has one. */
export function moundOf(s: SimState): WorldObject | undefined {
  return s.objects.find((o) => o.kind === 'mound');
}

/** A new Garden's shared state, and its first living things (each kind's `start`). */
export function newGarden(s: SimState): void {
  const g: GardenState = {
    rng: (s.rng ^ 0x5eed6a2d) | 0,
    bowl: { level: 1, fedUntil: -1, meals: 0, food: [], x: BOWL.x, z: BOWL.z },
    mound: { store: 2, pushes: [], flatAt: -1, lastEgg: s.tick },
    respawn: {},
    basket: [],
    canFill: 0,
    last: {},
    log: [],
    // (HT slice 4: the hive starts with a little honey, the jar and the feeder empty, the nest bare.)
    hive: { honey: HIVE_DEF.startHoney },
    jar: { honeys: 0, fill: 0 },
    nest: { eggs: [], lastEgg: s.tick },
    feeder: { state: 'empty', sec: 0, sips: 0 },
  };
  s.garden = g;
  for (const k of PLANT_KINDS) {
    for (const st of k.start) {
      const o = fromPool(s, k.thing);
      const at = k.spawn.points[st.point];
      if (!o || !at) continue;
      bringOut(s, o, at.x, at.z ?? 0, { of: k.id, phase: st.phase, sec: 0, wet: 0, grown: 0 }, st.phase);
    }
  }
  // (The first animals: one grown fish in the bowl, three grown bugs round the mound.)
  const start: Record<string, number> = { goldfish: 1, shufflebug: 3 };
  for (const k of ANIMAL_KINDS) {
    if (k.flies) continue;
    const home = k.home === 'bowl' ? { x: g.bowl.x ?? BOWL.x, z: g.bowl.z ?? BOWL.z } : MOUND_DEF.points[0];
    for (let i = 0; i < (start[k.id] ?? 0); i++) {
      const o = fromPool(s, k.thing);
      if (!o) continue;
      const a = (i * 2 * Math.PI) / 3;
      const r = k.home === 'bowl' ? 1 : MOUND_DEF.homeWithin + 2;
      bringOut(s, o, home.x + Math.cos(a) * r, (home.z ?? 0) + Math.sin(a) * r, { of: k.id, phase: 'adult', sec: 0, force: k.life.start + 0.1, act: 'wander', actUntil: -1, target: -1, carrying: -1 }, 'adult');
    }
  }
  // (HT slice 4: four bees at the hive, one warb on its nest, all grown and resting at home to start.)
  const fliers: [AnimalKind, number, { x: number; z: number; up: number }][] = [
    [BEE, BEE.maxPop, { x: HIVE.x, z: HIVE.z, up: HIVE_DOOR_UP }],
    [WARB, 1, { x: NEST.x, z: NEST.z, up: NEST.y }],
  ];
  for (const [k, n, at] of fliers) {
    for (let i = 0; i < n; i++) {
      const o = fromPool(s, k.thing);
      if (!o) continue;
      bringOut(s, o, at.x, at.z, { of: k.id, phase: 'adult', sec: 0, force: k.life.start + 0.1, act: 'wander', actUntil: -1, target: -1, carrying: -1, up: at.up }, 'home');
    }
  }
  // (HT slice 5: five starflies resting in the apple tree.)
  firstStarflies(s);
}

const fin = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const int = (v: unknown): v is number => Number.isInteger(v);
const share = (v: unknown): boolean => fin(v) && v >= 0 && v <= 1;

/** Is a saved living thing's state sound? (load.ts asks, for every thing with one.) */
export function lifeOk(o: WorldObject, ids: Set<number>): boolean {
  const l = o.life;
  if (!l || typeof l !== 'object') return false;
  const k = LIVING_KINDS[l.of as LivingKindId];
  if (!k) return false;
  // (HT slice 2: any plant's fruit, a cracked melon's phases too.)
  const phases: readonly string[] =
    k.type === 'plant' && k.fruit && o.kind === k.fruit.thing
      ? [...k.fruit.phases.map((p) => p.id), ...(k.fruit.cracked?.phases.map((p) => p.id) ?? []), 'rotten']
      : k.type === 'plant'
        ? [...k.phases.map((p) => p.id), 'part']
        : k.phases.map((p) => p.id);
  return (
    typeof l.phase === 'string' &&
    phases.includes(l.phase) &&
    fin(l.sec) &&
    l.sec >= 0 &&
    (l.wet === undefined || share(l.wet)) &&
    (l.force === undefined || share(l.force)) &&
    (l.stem === undefined || (int(l.stem) && ids.has(l.stem))) &&
    (l.more === undefined || (fin(l.more) && l.more >= 0)) &&
    (l.grown === undefined || (int(l.grown) && l.grown >= 0 && l.grown <= 20)) &&
    (l.act === undefined || typeof l.act === 'string') &&
    (l.actUntil === undefined || int(l.actUntil)) &&
    (l.goal === undefined || (!!l.goal && fin(l.goal.x) && fin(l.goal.z))) &&
    (l.target === undefined || (int(l.target) && (l.target === -1 || ids.has(l.target)))) &&
    (l.carrying === undefined || (int(l.carrying) && (l.carrying === -1 || ids.has(l.carrying)))) &&
    (l.fadesAt === undefined || int(l.fadesAt)) &&
    (l.weight === undefined || fin(l.weight)) &&
    // (GF: playing rock, a shuffle bug only; and when it can curl up again.)
    (l.rock === undefined || (o.kind === 'shufflebug' && !!l.rock && int(l.rock.at) && int(l.rock.peek) && int(l.rock.until))) &&
    (l.again === undefined || int(l.again)) &&
    // (GF step C: a separated bug's patch, and whether you hold it now.)
    (l.patch === undefined || (o.kind === 'shufflebug' && !!l.patch && fin(l.patch.x) && fin(l.patch.z))) &&
    (l.inYourHand === undefined || typeof l.inYourHand === 'boolean') &&
    // (HT slice 2: a cracked melon's eats left, an apple's spot on its tree, a whole melon's last tick.)
    (l.left === undefined || (int(l.left) && l.left >= 0 && l.left <= 10)) &&
    (l.slot === undefined || (int(l.slot) && l.slot >= 0 && l.slot < 20)) &&
    (l.was === undefined || l.was === 'held' || l.was === 'up') &&
    // (HT slice 3: a brassica's leaves and flowers, a flowering plant's nectar.)
    (l.leaves === undefined || (int(l.leaves) && l.leaves >= 0 && l.leaves <= 20)) &&
    (l.flowers === undefined || (int(l.flowers) && l.flowers >= 0 && l.flowers <= 20)) &&
    (l.nectar === undefined || (fin(l.nectar) && l.nectar >= 0 && l.nectar <= 20)) &&
    // (HT slice 4: a flier's height.)
    (l.up === undefined || (fin(l.up) && l.up >= 0 && l.up <= 200)) &&
    (l.bears === undefined || (fin(l.bears) && l.bears >= 0 && l.bears <= 20)) &&
    (l.cut === undefined || (o.kind === 'brassica' && l.cut === true))
  );
}

/** Is a saved Garden sound? */
export function gardenOk(s: SimState): boolean {
  const g = s.garden;
  if (g === undefined) return true;
  const ids = new Set(s.objects.map((o) => o.id));
  const idList = (a: unknown, most: number): boolean => Array.isArray(a) && a.length <= most && a.every((id) => int(id) && ids.has(id));
  return (
    !!g &&
    typeof g === 'object' &&
    int(g.rng) &&
    !!g.bowl &&
    int(g.bowl.level) &&
    g.bowl.level >= 1 &&
    g.bowl.level <= BOWL.levels &&
    int(g.bowl.fedUntil) &&
    int(g.bowl.meals) &&
    g.bowl.meals >= 0 &&
    g.bowl.meals <= 50 &&
    idList(g.bowl.food, 50) &&
    // (GF: where the bowl stands; missing in a save from before GF: its first spot.)
    (g.bowl.x === undefined || fin(g.bowl.x)) &&
    (g.bowl.z === undefined || fin(g.bowl.z)) &&
    !!g.mound &&
    fin(g.mound.store) &&
    g.mound.store >= 0 &&
    g.mound.store <= MOUND_DEF.storeMost &&
    Array.isArray(g.mound.pushes) &&
    g.mound.pushes.length <= 20 &&
    g.mound.pushes.every(int) &&
    int(g.mound.flatAt) &&
    int(g.mound.lastEgg) &&
    !!g.respawn &&
    typeof g.respawn === 'object' &&
    Object.entries(g.respawn).every(([k, t]) => k in LIVING_KINDS && int(t)) &&
    idList(g.basket, 20) &&
    fin(g.canFill) &&
    g.canFill >= 0 &&
    (g.canPours === undefined || (int(g.canPours) && g.canPours >= 0 && g.canPours <= 10)) &&
    !!g.last &&
    typeof g.last === 'object' &&
    Object.values(g.last).every((p) => !!p && fin(p.x) && fin(p.z) && typeof p.held === 'boolean' && (p.by === undefined || int(p.by))) &&
    // (HT slice 4: the hive's store, the jar's, the nest's eggs, the feeder; each missing in a save from before.)
    (g.hive === undefined || (!!g.hive && fin(g.hive.honey) && g.hive.honey >= 0 && g.hive.honey <= HIVE_DEF.most)) &&
    (g.jar === undefined || (!!g.jar && int(g.jar.honeys) && g.jar.honeys >= 0 && g.jar.honeys <= HONEY_JAR_DEF.most && fin(g.jar.fill) && g.jar.fill >= 0)) &&
    (g.nest === undefined || (!!g.nest && Array.isArray(g.nest.eggs) && g.nest.eggs.length <= NEST_DEF.most && g.nest.eggs.every((e) => fin(e) && e >= 0) && int(g.nest.lastEgg))) &&
    (g.feeder === undefined || (!!g.feeder && ['empty', 'food', 'nectar'].includes(g.feeder.state) && fin(g.feeder.sec) && g.feeder.sec >= 0 && fin(g.feeder.sips) && g.feeder.sips >= 0 && g.feeder.sips <= FEEDER_DEF.mostSips)) &&
    // (HT slice 5: the jars holding a starfly; missing in a save from before.)
    jarredOk(s, g.jarred) &&
    Array.isArray(g.log) &&
    g.log.length <= LOG_MOST &&
    g.log.every((e) => !!e && int(e.tick) && int(e.id) && typeof e.kind === 'string' && typeof e.what === 'string')
  );
}
