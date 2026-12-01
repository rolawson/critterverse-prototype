// Animals (GB, research/ga-gb-rules.md sections 2, 3, 6 to 8): one life force with its upkeep (LF1 to LF7), phases (egg,
// young, adult: RP7), eggs that hatch sooner when warm and can be carried (RP4), and a mind made of fixed instincts and
// nothing else (IN1 to IN5): every moment it weighs the instincts whose "when" is true, does the strongest (with a little
// chance), and keeps at it a few seconds unless something urgent comes up. It never learns. The goldfish in its bowl; the
// shuffle bugs and their mound, its food store, eggs laid as a colony, and its flattening (RP3, RP8). Never gone for good
// (RP6). Animals have life force; critters have life, which this never touches.

import type { Critter, SimState, WorldObject } from '../types.ts';
import { TICK_HZ, VERBS } from '../types.ts';
import type { VerbName } from '../types.ts';
import { FLOOR, HIGH_SHELF, LOW_SHELF, ROOMS } from '../world.ts';
import { airAt } from '../heat.ts';
import { bowlSpot, clampDepth, clampRoom, setState, worldGenome } from '../room.ts';
import { apart, apartFrom } from '../place.ts';
import { BEDS, PLACE } from '../garden.ts';
import { fenceVia, fencesOf, keepFenceSide } from '../fences.ts';
import { ANIMAL_KINDS, STARFLY_DEF, BOWL, BUG_KEEP, FORAGE, MOUND_DEF, ROAMS, SHUFFLEBUG, SHUFFLEBUG_ROCK, eatsThing, spoiled, wholeMelon, type Act, type AnimalKind, type Instinct, type Sense } from './kinds.ts';
import { iceboxOn, inIcebox } from '../things/icebox.ts';
import { pickOff } from './plants.ts';
import { nibbleBrassica } from './crops.ts';
import { animalsOf, bringOut, consumeThing, eggsOf, fromPool, gardenRandom, moundOf, noteLiving, retire } from './state.ts';
import { nightNow } from '../things/fruit.ts';
import { bringHome, feederHasNectar, feederOf, feederPorts, flierHome, flowerFor, flowerUp, nectarSeen, pokeHive, sipAt, tickHive, tickNest } from './fliers.ts';
import type { SimEvent } from '../types.ts';
import { driftSpot, starflyMoved, starflyPerch, starflyState, waterSpot } from './starflies.ts';

const DT = 1 / TICK_HZ;
const sec = (n: number): number => Math.round(n * TICK_HZ);
const heldByAnyone = (s: SimState, o: WorldObject): boolean => s.youHold === o.id || s.critters.some((c) => c.pet.holding === o.id);
const living = (s: SimState): Critter[] => s.critters.filter((c) => !c.pet.dead);

/** Where an animal's home is: the bowl's middle, or the mound. */
export function homeOf(s: SimState, k: AnimalKind): { x: number; z: number } {
  if (k.home === 'bowl') return bowlSpot(s);
  // (HT slice 4: the hive, or the warb's nest on top of the apple tree.)
  if (k.home === 'hive' || k.home === 'nest') return flierHome(s, k);
  // (HT slice 5: the starflies' apple tree.)
  if (k.home === 'tree') return starflyPerch(s);
  const m = moundOf(s);
  return m ? { x: m.x, z: m.z ?? 0 } : { x: MOUND_DEF.points[0].x, z: MOUND_DEF.points[0].z ?? 0 };
}

const moundWhole = (s: SimState): boolean => moundOf(s)?.state === 'whole';

/**
 * Where a bug's own ground is (GF step C): its patch, if you carried it away from the mound (`Life.patch`), else home.
 * It forages, wanders, rests and flees round here; only food carried home (and the colony's store) is at the mound.
 */
function baseOf(s: SimState, k: AnimalKind, o: WorldObject): { x: number; z: number } {
  return k.home === 'mound' && o.life?.patch ? o.life.patch : homeOf(s, k);
}

/** Is this bug separated from its mound (GF step C: it has a patch)? Then the store is nothing to it till it carries food home. */
const patched = (k: AnimalKind, o: WorldObject): boolean => k.home === 'mound' && !!o.life?.patch;

/** GF step C: where a shuffle bug is kept, if it is: in the Garden basket, or in the ice box. */
export function keptIn(s: SimState, o: WorldObject): 'basket' | 'icebox' | null {
  if (s.garden?.basket.includes(o.id)) return 'basket';
  if (inIcebox(s, o.id)) return 'icebox';
  return null;
}

/** Food on the ground or up high that this kind eats, that it can see from here (IN3), nearest first. */
function foodSeen(s: SimState, k: AnimalKind, o: WorldObject, where: 'ground' | 'up high'): WorldObject | undefined {
  let best: WorldObject | undefined;
  let bestD = Infinity;
  for (const f of s.objects) {
    // (GF: by its food kinds, never its own kind. A live animal is never picked up as food off the ground: the fish eats
    // a bug only as it falls in its water.)
    // (GF step B: an overripe tomato still on its plant is up high, for a climbing forager: `FORAGE.overripeOnPlant`.)
    const hanging = f.life?.stem !== undefined;
    if (hanging && !(FORAGE.overripeOnPlant && k.home === 'mound' && f.kind === 'tomato' && f.state === 'overripe')) continue;
    if (!f.present || f.id === o.id || !eatsThing(k, f.kind) || heldByAnyone(s, f)) continue;
    if (f.kind === 'shufflebug' || f.kind === 'goldfish') continue;
    // (HT slice 2: a whole melon is no food to a bug, nor is it carried: it eats one cracked open.)
    if (wholeMelon(f)) continue;
    // (GF step C: what is in the open basket is kept, not dropped: Rob's "picked things in the basket don't" still holds.)
    if (s.garden?.basket.includes(f.id)) continue;
    const up = hanging || f.on === LOW_SHELF || f.on === HIGH_SHELF || f.on >= 0;
    if ((where === 'up high') !== up || (f.on !== FLOOR && !up)) continue;
    // (Not what another of its kind is carrying.)
    if (s.objects.some((a) => a !== o && a.life?.carrying === f.id)) continue;
    const d = apart(o, f);
    // (GF step C, Rob 11/29: "I love the idea of bugs preferring overripe/rotten food": in sight, a spoiled one comes
    // first, however far; then the nearest.)
    const rank = (spoiled(f) ? 0 : k.sees + 1) + d;
    if (d <= k.sees && rank < bestD) {
      best = f;
      bestD = rank;
    }
  }
  return best;
}

/** Food in its water (the fish's): a morsel, or a shuffle bug that fell in. */
const foodInWater = (s: SimState): boolean => !!s.garden && (s.garden.bowl.meals > 0 || s.garden.bowl.food.length > 0);

/** The nearest critter within `within`, and whether it is coming at it (walking over to it, or to something by it). */
function critterNear(s: SimState, o: WorldObject, within: number): { c: Critter; coming: boolean } | undefined {
  let best: { c: Critter; coming: boolean } | undefined;
  let bestD = Infinity;
  for (const c of living(s)) {
    if (c.pet.perch !== FLOOR) continue;
    const d = apart(c.pet, o);
    if (d > within || d >= bestD) continue;
    const target = c.pet.target >= 0 ? s.objects.find((t) => t.id === c.pet.target) : undefined;
    const coming = c.pet.phase === 'approach' && !!target && (target.id === o.id || apart(target, o) <= within);
    best = { c, coming };
    bestD = d;
  }
  return best;
}

/** Is one of an instinct's senses true now (IN3)? */
function senses(s: SimState, k: AnimalKind, o: WorldObject, w: Sense): boolean {
  const l = o.life!;
  const force = l.force ?? 0;
  switch (w.sense) {
    case 'life force':
      return w.is === 'low' ? force < k.life.low : w.is === 'high' ? force > k.life.high : force >= k.life.low && force <= k.life.high;
    case 'food':
      if (w.none) return !foodSeen(s, k, o, 'ground') && !foodSeen(s, k, o, 'up high') && !(k.eatsFrom === 'store' && !patched(k, o) && moundWhole(s) && (s.garden?.mound.store ?? 0) > 0) && !(k.eatsFrom === 'water' && foodInWater(s));
      if (w.where === 'water') return foodInWater(s);
      return !!foodSeen(s, k, o, w.where === 'up high' ? 'up high' : 'ground');
    case 'critter': {
      const n = critterNear(s, o, w.within);
      return !!n && (!w.coming || n.coming);
    }
    case 'critter at home': {
      const h = homeOf(s, k);
      return living(s).some((c) => apartFrom(c.pet, h.x, h.z) <= w.within);
    }
    case 'home': {
      const h = baseOf(s, k, o);
      const d = apartFrom(o, h.x, h.z);
      return (w.farther === undefined || d > w.farther) && (w.within === undefined || d <= w.within);
    }
    case 'kin': {
      // (GF step C: a bug with a patch keeps only to kin on its own ground, so the colony at home doesn't hold it there.)
      const base = baseOf(s, k, o);
      const own = (a: WorldObject): boolean => !patched(k, o) || apartFrom(a, base.x, base.z) <= k.range;
      const any = animalsOf(s, k).some((a) => a !== o && apart(a, o) <= w.within && own(a));
      return w.none ? !any : any;
    }
    case 'carrying':
      return ((l.carrying ?? -1) >= 0) === w.is;
    case 'phase':
      return l.phase === w.is;
    case 'warmth': {
      const t = warmthFor(s, o, k);
      return (t < k.life.warmth[0] || t > k.life.warmth[1]) === w.outside;
    }
    case 'store':
      // (GF step C: a bug on its own patch doesn't go home to eat: home is only where it carries food.)
      return (!patched(k, o) && moundWhole(s) && (s.garden?.mound.store ?? 0) > 0) === w.has;
    // (HT slice 4: the fliers.)
    case 'night':
      return w.day ? !nightNow(s) : nightNow(s);
    // (HT slice 5: a starfly's whim, by day, to drift over to the water.)
    case 'now and then':
      return gardenRandom(s) < w.chance;
    case 'nectar':
      return w.feeder ? feederHasNectar(s) : nectarSeen(s, k, o);
    case 'laden':
      return ((l.bears ?? 0) > 0) === w.is;
  }
}

/** HT slice 4: the warmth where an animal is, asked again at most once a second (the plants' speed fix: plants.ts `spotHas`). */
const warmthSeen = new WeakMap<WorldObject, { tick: number; t: number }>();

/** The warmth where it is: the fish's water is as warm as its spot. */
function warmthFor(s: SimState, o: WorldObject, k: AnimalKind): number {
  const had = warmthSeen.get(o);
  if (had && s.tick >= had.tick && s.tick - had.tick < TICK_HZ) return had.t;
  const t = warmthNow(s, o, k);
  warmthSeen.set(o, { tick: s.tick, t });
  return t;
}

function warmthNow(s: SimState, o: WorldObject, k: AnimalKind): number {
  if (k.home !== 'bowl') return airAt(s, worldGenome(s), o.x, o.life?.up ?? 0, -1, o.z ?? 0);
  const b = bowlSpot(s);
  return airAt(s, worldGenome(s), b.x, BOWL.up, -1, b.z);
}

/**
 * The mind (IN2): the instincts whose "when" is all true, each its weight plus a little chance; the strongest wins. What
 * it is doing holds until its hold runs out, unless an urgent one (danger) comes up stronger.
 */
function decide(s: SimState, k: AnimalKind, o: WorldObject): void {
  const l = o.life!;
  let best: Instinct | undefined;
  let bestScore = -Infinity;
  for (const ins of k.instincts) {
    if (!ins.when.every((w) => senses(s, k, o, w))) continue;
    const score = ins.weight + k.chance * gardenRandom(s);
    if (score > bestScore) {
      best = ins;
      bestScore = score;
    }
  }
  if (!best) return;
  const holding = l.actUntil !== undefined && s.tick < l.actUntil && l.act !== undefined;
  if (holding && !(best.urgent && best.weight > (l.weight ?? 0)) && best.act !== l.act) return;
  if (holding && best.act === l.act) return;
  start(s, k, o, best.act, best.weight);
}

/** Start an act (IN4): where it heads, and the hold. */
function start(s: SimState, k: AnimalKind, o: WorldObject, act: Act | 'rest at home', weight: number): void {
  const l = o.life!;
  l.act = act;
  l.weight = weight;
  l.actUntil = s.tick + sec(k.holdSec);
  l.target = -1;
  l.goal = goalFor(s, k, o, act);
}

/** GF step B: a spot over one of the Garden's beds, at random, no further than its range from home. */
function forageSpot(s: SimState, k: AnimalKind, h: { x: number; z: number }): { x: number; z: number } {
  const bed = BEDS[Math.floor(gardenRandom(s) * BEDS.length)] ?? BEDS[0];
  const r = bed.rect;
  let x = r.x0 + gardenRandom(s) * (r.x1 - r.x0);
  let z = r.z0 + gardenRandom(s) * (r.z1 - r.z0);
  const d = Math.hypot(x - h.x, z - h.z);
  if (d > k.range) {
    x = h.x + ((x - h.x) / d) * k.range;
    z = h.z + ((z - h.z) / d) * k.range;
  }
  return { x, z };
}

/** A spot near a middle, at most `r` from it, at random. */
function near(s: SimState, x: number, z: number, r: number): { x: number; z: number } {
  const a = gardenRandom(s) * 2 * Math.PI;
  const d = Math.sqrt(gardenRandom(s)) * r;
  return { x: x + Math.cos(a) * d, z: z + Math.sin(a) * d };
}

function goalFor(s: SimState, k: AnimalKind, o: WorldObject, act: Act | 'rest at home'): { x: number; z: number } {
  // (GF step C: its own ground, its patch or home; the mound itself only for the store and food carried home.)
  const h = baseOf(s, k, o);
  const mound = homeOf(s, k);
  const l = o.life!;
  // (HT slice 4: a flier's goals are its own.)
  if (k.flies) return flierGoal(s, k, o, act, h);
  switch (act) {
    case 'wander':
      // (Bugs: now and then one sets off anywhere in the place, over the fence: Rob's fence note.)
      if (k.home === 'mound' && gardenRandom(s) < ROAMS.chance) return { x: gardenRandom(s) * PLACE.width, z: gardenRandom(s) * PLACE.depth };
      // (GF step B: foraging. The store not full and no food in sight, out over a bed within its range, looking.)
      if (k.home === 'mound' && moundWhole(s) && (s.garden?.mound.store ?? 0) < MOUND_DEF.storeMost && !foodSeen(s, k, o, 'ground') && !foodSeen(s, k, o, 'up high') && gardenRandom(s) < FORAGE.chance) return forageSpot(s, k, h);
      return near(s, h.x, h.z, k.home === 'bowl' ? BOWL.r * 0.9 : k.range);
    case 'stay near kin': {
      const kin = animalsOf(s, k).filter((a) => a !== o && apart(a, o) <= 40 && (!patched(k, o) || apartFrom(a, h.x, h.z) <= k.range));
      if (!kin.length) return near(s, h.x, h.z, k.range);
      const cx = kin.reduce((t, a) => t + a.x, 0) / kin.length;
      const cz = kin.reduce((t, a) => t + (a.z ?? 0), 0) / kin.length;
      return near(s, cx, cz, 8);
    }
    case 'go to': {
      // (The fish: to the glass on the side a critter's face is.)
      const c = living(s).sort((a, b) => apartFrom(a.pet, h.x, h.z) - apartFrom(b.pet, h.x, h.z))[0];
      if (!c) return { x: h.x, z: h.z };
      const d = Math.max(1e-6, apartFrom(c.pet, h.x, h.z));
      return { x: h.x + ((c.pet.x - h.x) / d) * BOWL.r * 0.8, z: h.z + (((c.pet.z ?? 0) - h.z) / d) * BOWL.r * 0.8 };
    }
    case 'freeze':
      return k.home === 'bowl' ? { x: h.x, z: h.z } : { x: o.x, z: o.z ?? 0 };
    case 'eat':
      return k.home === 'bowl' ? near(s, h.x, h.z, BOWL.r * 0.5) : { x: mound.x, z: mound.z };
    case 'pick up':
    case 'climb': {
      const f = foodSeen(s, k, o, act === 'climb' ? 'up high' : 'ground');
      l.target = f?.id ?? -1;
      return f ? { x: f.x, z: f.z ?? 0 } : { x: o.x, z: o.z ?? 0 };
    }
    case 'carry home':
      return { x: mound.x, z: mound.z };
    case 'rest at home':
      return { x: h.x, z: h.z };
    case 'flee': {
      // (Home, scurrying; at home already, or with no mound to go to, straight away from the critter.)
      if (k.home === 'bowl') return { x: h.x, z: h.z };
      if ((patched(k, o) || moundWhole(s)) && apartFrom(o, h.x, h.z) > MOUND_DEF.holeWithin + 4) return { x: h.x, z: h.z };
      const n = critterNear(s, o, 60);
      if (!n) return { x: h.x, z: h.z };
      const d = Math.max(1e-6, apart(n.c.pet, o));
      return { x: o.x + ((o.x - n.c.pet.x) / d) * 30, z: (o.z ?? 0) + (((o.z ?? 0) - (n.c.pet.z ?? 0)) / d) * 30 };
    }
    case 'dig': {
      // (Its own hole by the mound: a spot round it by its id.)
      const a = (o.id * 2.4) % (2 * Math.PI);
      return { x: h.x + Math.cos(a) * MOUND_DEF.holeWithin, z: h.z + Math.sin(a) * MOUND_DEF.holeWithin };
    }
    case 'put down':
      return { x: o.x, z: o.z ?? 0 };
  }
  return { x: o.x, z: o.z ?? 0 };
}

/**
 * HT slice 4: where a flier heads, and (`flyTo`, beside it) how high: a flower's nectar or the feeder's ports
 * to sip, its home's door to rest or to bring nectar, a spot about its home (the bee near the hive, the warb anywhere over
 * the place) to flit about at its cruising height.
 */
function flierGoal(s: SimState, k: AnimalKind, o: WorldObject, act: Act | 'rest at home', h: { x: number; z: number }): { x: number; z: number } {
  const l = o.life!;
  // (HT slice 5: a starfly's home is its own spot in the apple tree; by day it goes to the water, at night it drifts.)
  const home = k.home === 'tree' ? starflyPerch(s, o) : flierHome(s, k);
  if (k.home === 'tree' && (act === 'go to' || act === 'wander')) {
    const p = act === 'go to' ? waterSpot(s) : driftSpot(s);
    flyTo.set(o, p.up);
    return { x: p.x, z: p.z };
  }
  switch (act) {
    case 'sip': {
      // (The warb goes to the feeder first when it has nectar; a bee only ever to flowers.)
      const feeder = k.id === 'warb' && feederHasNectar(s) ? feederOf(s) : undefined;
      if (feeder) {
        const p = feederPorts(s);
        l.target = feeder.id;
        flyTo.set(o, p.up);
        return { x: p.x, z: p.z };
      }
      const f = flowerFor(s, k, o);
      l.target = f?.id ?? -1;
      if (!f) break;
      flyTo.set(o, flowerUp(f));
      return { x: f.x, z: f.z ?? 0 };
    }
    case 'carry home':
    case 'rest at home':
    case 'eat':
      flyTo.set(o, home.up);
      return { x: home.x, z: home.z };
    case 'wander': {
      flyTo.set(o, k.flies!.cruise * (0.7 + 0.5 * gardenRandom(s)));
      const p = k.id === 'warb' ? { x: gardenRandom(s) * PLACE.width, z: gardenRandom(s) * PLACE.depth } : near(s, h.x, h.z, 40);
      return p;
    }
  }
  flyTo.set(o, l.up ?? k.flies!.cruise);
  return { x: o.x, z: o.z ?? 0 };
}

/** A flier's goal's height (not saved: a reload sends it to its goal at its cruising height, then down). */
const flyTo = new WeakMap<WorldObject, number>();

/**
 * HT slice 4, flying (the bee, the warb, slice 5's starfly): toward its goal over everything, the fence and the gate
 * included, at its own slow pace; up at its cruising height while it travels, and down to its goal's height as it comes
 * within `landWithin`. It climbs and drops at the same pace. True once it is there, at that height.
 */
function flyToward(s: SimState, k: AnimalKind, o: WorldObject, speed: number): boolean {
  const l = o.life!;
  if (!l.goal) return true;
  l.goal = { x: clampRoom(s, l.goal.x), z: clampDepth(s, l.goal.z) };
  const f = k.flies!;
  const goalUp = flyTo.get(o) ?? f.cruise;
  const dx = l.goal.x - o.x;
  const dz = l.goal.z - (o.z ?? 0);
  const d = Math.hypot(dx, dz);
  const stepLen = speed * DT;
  const wantUp = d > f.landWithin ? Math.max(f.cruise, goalUp) : goalUp;
  const up = l.up ?? goalUp;
  const dy = wantUp - up;
  l.up = Math.abs(dy) <= stepLen ? wantUp : up + Math.sign(dy) * stepLen;
  o.x = clampRoom(s, d <= stepLen ? l.goal.x : o.x + (dx / d) * stepLen);
  o.z = clampDepth(s, d <= stepLen ? l.goal.z : (o.z ?? 0) + (dz / d) * stepLen);
  return d <= Math.max(stepLen, 0.5) && Math.abs(l.up - goalUp) < 0.5;
}

/**
 * One step toward its goal; true once there. A fish stays in its bowl, everything inside the room. GF: a walking animal
 * (the bugs) crosses a fence only by an open gate, as a critter does: first to the gap, and never through the fence
 * elsewhere (Rob, 11/29: "Gate should block shufflebugs from climbing over").
 */
function stepToward(s: SimState, k: AnimalKind, o: WorldObject, speed: number): boolean {
  const l = o.life!;
  if (!l.goal) return true;
  // (Never a spot outside the walls: there it could never arrive.)
  if (k.home !== 'bowl') l.goal = { x: clampRoom(s, l.goal.x), z: clampDepth(s, l.goal.z) };
  const goal = l.goal;
  const fences = k.home === 'bowl' ? undefined : fencesOf(s, ROOMS[s.room].fences);
  const via = fences ? fenceVia(fences, { x: o.x, z: o.z ?? 0 }, goal) : undefined;
  const to = via ? { x: via.x, z: via.z ?? 0 } : goal;
  const dx = to.x - o.x;
  const dz = to.z - (o.z ?? 0);
  const d = Math.hypot(dx, dz);
  const stepLen = speed * DT;
  let x = d <= stepLen ? to.x : o.x + (dx / d) * stepLen;
  let z = d <= stepLen ? to.z : (o.z ?? 0) + (dz / d) * stepLen;
  if (k.home === 'bowl') {
    const b = bowlSpot(s);
    const r = Math.hypot(x - b.x, z - b.z);
    if (r > BOWL.r) {
      x = b.x + ((x - b.x) / r) * BOWL.r;
      z = b.z + ((z - b.z) / r) * BOWL.r;
    }
  }
  const was = { x: o.x, z: o.z ?? 0 };
  o.x = clampRoom(s, x);
  o.z = clampDepth(s, z);
  if (fences) o.z = keepFenceSide(fences, was, { x: o.x, z: o.z }).z ?? o.z;
  // (What it carries goes with it.)
  const carried = (l.carrying ?? -1) >= 0 ? s.objects.find((c) => c.id === l.carrying) : undefined;
  if (carried) {
    carried.x = o.x;
    carried.z = o.z;
    carried.on = FLOOR;
  }
  return !via && d <= Math.max(stepLen, 0.5);
}

/** What happens when it gets where it was going, by its act. */
function arrive(s: SimState, k: AnimalKind, o: WorldObject): void {
  const l = o.life!;
  const g = s.garden!;
  // (HT slice 4: the fliers.)
  if (k.flies) return flierArrive(s, k, o);
  switch (l.act) {
    case 'wander':
    case 'stay near kin':
      l.goal = goalFor(s, k, o, l.act);
      break;
    case 'eat':
      if (k.eatsFrom === 'water') {
        // (A shuffle bug in the water first, then a morsel: IN5, an animal eating an animal is instinct.)
        const bugId = g.bowl.food[0];
        const bug = bugId !== undefined ? s.objects.find((b) => b.id === bugId) : undefined;
        if (bug) {
          noteLiving(s, bug, 'eaten by the fish');
          retire(s, bug);
        } else if (g.bowl.meals > 0) g.bowl.meals -= 1;
        else break;
        l.force = Math.min(1, (l.force ?? 0) + k.life.foodGives);
        noteLiving(s, o, 'ate');
        l.actUntil = s.tick;
      } else if (moundWhole(s) && g.mound.store > 0) {
        // (The colony eats together: one meal from the store feeds every bug at home that isn't full: Rob, "feeding all of them at once".)
        g.mound.store -= 1;
        const h = homeOf(s, k);
        for (const b of animalsOf(s, k)) {
          if (apartFrom(b, h.x, h.z) > MOUND_DEF.holeWithin + 3 || (b.life!.force ?? 0) > k.life.high) continue;
          b.life!.force = Math.min(1, (b.life!.force ?? 0) + k.life.foodGives);
          noteLiving(s, b, 'ate');
          b.life!.actUntil = s.tick;
        }
        l.actUntil = s.tick;
      } else l.actUntil = s.tick;
      break;
    case 'pick up':
    case 'climb': {
      const f = (l.target ?? -1) >= 0 ? s.objects.find((t) => t.id === l.target) : undefined;
      if (!f || !f.present || heldByAnyone(s, f) || apart(f, o) > 2.5) {
        l.actUntil = s.tick;
        break;
      }
      // (Up high it climbs to it, and carries it down: Rob, "Can crawl up things and carry things down". Off its plant, too.)
      if (f.life?.stem !== undefined) pickOff(s, f, o.id, false);
      if (f.on !== FLOOR) f.on = FLOOR;
      l.carrying = f.id;
      l.target = -1;
      noteLiving(s, o, 'picked up food');
      start(s, k, o, 'carry home', 0.9);
      break;
    }
    case 'carry home': {
      const f = (l.carrying ?? -1) >= 0 ? s.objects.find((t) => t.id === l.carrying) : undefined;
      l.carrying = -1;
      if (!f) break;
      // (GF step C, Rob 11/29: "shuffle bug took bread to its mound but that didn't seem to restore their life force":
      // home with it, it eats a bite first, its life force filling by `BUG_KEEP.biteMeals`; the rest goes in the store,
      // as before. A rotten one is `rottenMeals` to the store. Then, if it has a patch, it goes back out to it.)
      const meals = f.state === 'rotten' && spoiled(f) ? BUG_KEEP.rottenMeals : 1;
      l.force = Math.min(1, (l.force ?? 0) + k.life.foodGives * BUG_KEEP.biteMeals);
      noteLiving(s, o, 'ate');
      consumeThing(s, f);
      if (moundWhole(s) && g.mound.store < MOUND_DEF.storeMost) {
        g.mound.store = Math.min(MOUND_DEF.storeMost, g.mound.store + meals);
        noteLiving(s, o, 'stored food');
      }
      l.actUntil = s.tick;
      break;
    }
    case 'dig':
      // (It digs, then sleeps in its hole: LF4, "restores life force".)
      noteLiving(s, o, 'dug a hole');
      start(s, k, o, 'rest at home', 0.7);
      l.goal = { x: o.x, z: o.z ?? 0 };
      l.actUntil = s.tick + sec(MOUND_DEF.digSec);
      break;
    case 'flee':
    case 'freeze':
    case 'go to':
    case 'rest at home':
    case 'put down':
      break;
  }
}

/**
 * HT slice 4: a flier where it was going. At a flower or the feeder it sips (one sip) and hovers there a moment
 * (`SIP_SEC`); a bee home with nectar puts it in the hive's store; flitting about, it picks the next spot; at home to
 * rest, it stays.
 */
const SIP_SEC = 3;
function flierArrive(s: SimState, k: AnimalKind, o: WorldObject): void {
  const l = o.life!;
  switch (l.act) {
    case 'sip': {
      const at = (l.target ?? -1) >= 0 ? s.objects.find((t) => t.id === l.target) : undefined;
      l.target = -1;
      if (!at || !at.present) {
        l.actUntil = s.tick;
        break;
      }
      const got = sipAt(s, k, o, at);
      l.actUntil = s.tick + sec(got ? SIP_SEC : 0);
      break;
    }
    case 'carry home':
      bringHome(s, o);
      l.actUntil = s.tick;
      break;
    case 'wander':
      l.goal = goalFor(s, k, o, 'wander');
      break;
    default:
      break;
  }
}

/** Life force (LF3 to LF5): upkeep, faster outside its warmth; rest at home and the bowl's button give it back. */
function tickForce(s: SimState, k: AnimalKind, o: WorldObject): void {
  const l = o.life!;
  const ph = k.phases.find((p) => p.id === l.phase);
  const warmth = warmthFor(s, o, k);
  const outside = warmth < k.life.warmth[0] || warmth > k.life.warmth[1];
  let f = (l.force ?? 0) - k.life.upkeepPerSec * (ph?.upkeepTimes ?? 1) * (outside ? k.life.outsideTimes : 1) * DT;
  // (The bowl's food button keeps a fish full for a long while: Rob, "satiates the fish for a long time".)
  if (k.home === 'bowl' && (s.garden?.bowl.fedUntil ?? -1) > s.tick) f = Math.max(f, Math.min(1, f + k.life.foodGives * DT));
  // (Resting in its hole at home: after the digging, a slow rise.)
  if (l.act === 'rest at home' && s.tick >= (l.actUntil ?? 0) - sec(k.holdSec)) {
    f += k.life.restPerSec * DT;
    // (It sleeps on till it is high, unless something urgent comes.)
    if (f < k.life.high) l.actUntil = Math.max(l.actUntil ?? 0, s.tick + 1);
  }
  l.force = Math.max(0, Math.min(1, f));
}

/** An animal's tick: its life force, its phase, its mind, its act. */
function tickAnimal(s: SimState, k: AnimalKind, o: WorldObject): void {
  const l = o.life!;
  // (Dead, LF5: it lies still, the fish upside down, then sparkle-fades; its place in the max pop is free.)
  if (l.fadesAt !== undefined) {
    if (s.tick >= l.fadesAt) {
      noteLiving(s, o, 'faded');
      retire(s, o);
    }
    return;
  }
  // (GF step C: kept in the basket or the ice box, it stays a rock, and drains.)
  const kept = k.id === 'shufflebug' ? keptIn(s, o) : null;
  if (kept) return tickKept(s, k, o, kept);
  tickForce(s, k, o);
  if ((l.force ?? 0) <= 0) {
    die(s, o, k);
    return;
  }
  // (Young grows into an adult: RP7.)
  l.sec += DT;
  const ph = k.phases.find((p) => p.id === l.phase);
  if (l.phase === 'young' && ph && l.sec >= ph.sec) {
    l.phase = 'adult';
    l.sec = 0;
    noteLiving(s, o, 'grew up');
  }
  // (HT slice 4: a flier has its own looks, and flies.)
  if (k.flies) return tickFlier(s, k, o);
  // (GF: the shuffle bug playing rock: held, or curled up, it keeps still and its mind waits.)
  const rock = k.id === 'shufflebug' && tickRock(s, k, o);
  // (Its look: young or grown; a grown fish with another in the bowl is 'pair', what two fish do to a critter. GF: a
  // bug curled up, 'rock'.)
  const state = l.rock ? 'rock' : l.phase === 'young' ? 'young' : k.id === 'goldfish' && animalsOf(s, k).length > 1 ? 'pair' : 'adult';
  if (o.state !== state) setState(o, state);
  if (rock) {
    if (!heldByAnyone(s, o)) fallInBowl(s, o);
    return;
  }
  // (What it carried is gone, or someone took it: it lets go.)
  if ((l.carrying ?? -1) >= 0) {
    const c = s.objects.find((t) => t.id === l.carrying);
    if (!c || !c.present || heldByAnyone(s, c)) l.carrying = -1;
  }
  decide(s, k, o);
  if (l.act === 'freeze' || (l.act === 'rest at home' && l.goal && apartFrom(o, l.goal.x, l.goal.z) < 0.5)) return;
  const slow = (l.force ?? 0) < k.life.slowBelow ? 0.6 : 1;
  // (GF step C: separated, it carries food home slowly, the way ants do.)
  const laden = l.act === 'carry home' && patched(k, o) ? BUG_KEEP.carrySlow : 1;
  const speed = k.speed * slow * laden * (l.act === 'flee' ? k.fleeTimes : 1) * (l.phase === 'young' ? 0.8 : 1);
  if (stepToward(s, k, o, speed)) arrive(s, k, o);
  if (k.id === 'shufflebug') fallInBowl(s, o);
}

/**
 * HT slice 4: a flier's mind and flight, and its look: 'home' (in the hive, or sitting on the nest), 'asleep' (there at
 * night), 'sipping' (hovering at a flower or the feeder), else 'flying'. A young one is drawn smaller by its phase.
 */
function tickFlier(s: SimState, k: AnimalKind, o: WorldObject): void {
  const l = o.life!;
  const starfly = k.home === 'tree';
  const home = starfly ? starflyPerch(s, o) : flierHome(s, k);
  if (l.up === undefined) l.up = home.up;
  // (HT slice 5: a starfly in your hand or a critter's paws goes where it is carried; let go, it flies on.)
  if (starfly && heldByAnyone(s, o)) {
    if (s.youHold !== o.id) l.up = STARFLY_DEF.heldUp;
    const held = starflyState(s, false);
    if (o.state !== held) setState(o, held);
    starflyMoved(s, o);
    return;
  }
  decide(s, k, o);
  const slow = (l.force ?? 0) < k.life.slowBelow ? 0.6 : 1;
  const there = flyToward(s, k, o, k.speed * slow * (l.phase === 'young' ? 0.8 : 1));
  if (there) arrive(s, k, o);
  const atHome = apartFrom(o, home.x, home.z) < 1 && Math.abs((l.up ?? 0) - home.up) < 1;
  const state = starfly
    ? starflyState(s, l.act === 'rest at home' && atHome)
    : l.act === 'rest at home' && atHome ? (nightNow(s) ? 'asleep' : 'home') : l.act === 'sip' && there ? 'sipping' : 'flying';
  if (o.state !== state) setState(o, state);
  if (starfly) starflyMoved(s, o);
}

/** A bug that wanders up to the fishbowl (or is put down by it) falls in: the fish's food, IN5. */
function fallInBowl(s: SimState, o: WorldObject): void {
  const l = o.life!;
  const b = bowlSpot(s);
  if (apartFrom(o, b.x, b.z) > BOWL.r) return;
  noteLiving(s, o, 'fell in the bowl');
  if ((l.carrying ?? -1) >= 0) l.carrying = -1;
  delete l.rock;
  o.present = false;
  l.act = 'in the water';
  s.garden!.bowl.food.push(o.id);
}

/** GF: it curls up into a rock (`SHUFFLEBUG_ROCK`): still, what it carried let go, its peek and its giving up ahead. */
export function curlUp(s: SimState, o: WorldObject, by?: 'you' | number): void {
  const l = o.life;
  if (!l || o.kind !== 'shufflebug' || l.fadesAt !== undefined || !o.present) return;
  const R = SHUFFLEBUG_ROCK;
  if (!l.rock) {
    l.rock = { at: s.tick, peek: s.tick + sec(R.peekSec), until: s.tick + sec(R.mostSec) };
    noteLiving(s, o, 'curled up', by);
  } else l.rock.peek = Math.max(l.rock.peek, s.tick + sec(R.peekSec));
  l.act = 'rock';
  l.carrying = -1;
  l.target = -1;
  delete l.goal;
  delete l.again;
  setState(o, 'rock');
}

/** It uncurls and runs (GF): scurrying, as from a critter coming at it, and it can't curl up again for a while. */
function uncurl(s: SimState, k: AnimalKind, o: WorldObject): void {
  const l = o.life!;
  delete l.rock;
  l.again = s.tick + sec(SHUFFLEBUG_ROCK.againSec);
  noteLiving(s, o, 'ran');
  start(s, k, o, 'flee', 1);
}

/**
 * GF: a shuffle bug's rock, each tick. True while it is a rock (it keeps still and decides nothing). Held, it stays one,
 * and put down it waits `downSec` and runs. Too late to run (a critter coming at it within `within`), it curls up. After
 * `peekSec` it peeks: nothing within `closeWithin`, it runs; else it peeks again a second later, up to `mostSec`, then runs.
 */
function tickRock(s: SimState, k: AnimalKind, o: WorldObject): boolean {
  const l = o.life!;
  const R = SHUFFLEBUG_ROCK;
  if (heldByAnyone(s, o)) {
    l.inYourHand = s.youHold === o.id;
    curlUp(s, o);
    // (Put down, it runs once it has waited: "put down, it waits a moment, then runs".)
    const down = s.tick + sec(R.downSec);
    if (l.rock) l.rock = { ...l.rock, peek: down, until: down };
    return true;
  }
  // (GF step C: you carried it and put it down: where it landed may be its patch.)
  if (l.inYourHand) {
    delete l.inYourHand;
    takePatch(s, k, o);
  }
  if (!l.rock) {
    const n = critterNear(s, o, R.within);
    if (n?.coming && (l.again === undefined || s.tick >= l.again)) curlUp(s, o, n.c.id);
    else return false;
  }
  const r = l.rock!;
  if (s.tick >= r.until) {
    uncurl(s, k, o);
    return false;
  }
  if (s.tick >= r.peek) {
    if (!critterNear(s, o, R.closeWithin)) {
      uncurl(s, k, o);
      return false;
    }
    r.peek = s.tick + sec(1);
  }
  return true;
}

/**
 * GF step C: put down by you, a bug far from its mound (`BUG_KEEP.patchFrom` or more) takes where it landed as its patch;
 * nearer, its patch clears and the mound is home again.
 */
export function takePatch(s: SimState, k: AnimalKind, o: WorldObject): void {
  const l = o.life;
  if (!l || k.home !== 'mound') return;
  const m = homeOf(s, k);
  if (apartFrom(o, m.x, m.z) >= BUG_KEEP.patchFrom) l.patch = { x: o.x, z: o.z ?? 0 };
  else delete l.patch;
}

/**
 * GF step C: a bug kept in the basket or the ice box. It stays a rock (no mind, no moving), with no food and no rest: its
 * life force drains `BUG_KEEP.basketDrainPerSec`, `iceboxTimes` as fast in the ice box switched on, and it dies there (it
 * fades by the usual death, LF5; its place in the five is free once it has).
 */
function tickKept(s: SimState, k: AnimalKind, o: WorldObject, where: 'basket' | 'icebox'): void {
  const l = o.life!;
  const times = where === 'icebox' && iceboxOn(s) ? BUG_KEEP.iceboxTimes : 1;
  l.force = Math.max(0, (l.force ?? 0) - BUG_KEEP.basketDrainPerSec * times * DT);
  if (l.force <= 0) {
    die(s, o, k);
    return;
  }
  const R = SHUFFLEBUG_ROCK;
  l.rock = { at: l.rock?.at ?? s.tick, peek: s.tick + sec(R.downSec), until: s.tick + sec(R.downSec) };
  l.act = 'rock';
  l.carrying = -1;
  l.target = -1;
  delete l.goal;
  if (o.state !== 'rock') setState(o, 'rock');
}

/**
 * GF step C: a bug taken out of the basket or the ice box (by you, or a critter's paw putting it down): it runs. By you,
 * where it lands may be its patch (`takePatch`).
 */
export function letOut(s: SimState, o: WorldObject | undefined, byYou: boolean): void {
  if (o?.kind !== 'shufflebug' || !o.life || o.life.fadesAt !== undefined) return;
  if (byYou) takePatch(s, SHUFFLEBUG, o);
  uncurl(s, SHUFFLEBUG, o);
}

/** It died (LF5): it lies still, then fades. */
function die(s: SimState, o: WorldObject, k: AnimalKind): void {
  const l = o.life!;
  l.force = 0;
  delete l.rock;
  l.fadesAt = s.tick + sec(k.life.deadSec);
  l.act = 'still';
  l.carrying = -1;
  // (HT slice 4: a flier drops to the ground.)
  if (l.up !== undefined) l.up = 0;
  setState(o, 'dead');
  noteLiving(s, o, 'died');
}

/** An egg's tick (RP4): it hatches after a while, sooner where warm; cold or heat only slows it. A fish's hatches only in the bowl. */
function tickEgg(s: SimState, k: AnimalKind, o: WorldObject): void {
  const l = o.life!;
  if (!o.present) return;
  const egg = k.phases[0];
  const t = airAt(s, worldGenome(s), o.x, k.home === 'bowl' ? BOWL.up : 0, -1, o.z ?? 0);
  const e = k.egging;
  const rate = t >= e.warm[0] && t <= e.warm[1] ? e.warmTimes : t < e.tough[0] || t > e.tough[1] ? e.outsideTimes : 1;
  const bw = bowlSpot(s);
  const inBowl = apartFrom(o, bw.x, bw.z) <= BOWL.r + 1;
  if (k.home === 'bowl' && !inBowl) return;
  l.sec += DT * rate;
  if (l.sec < egg.sec || heldByAnyone(s, o)) return;
  const a = fromPool(s, k.thing);
  if (!a) return;
  const at = { x: o.x, z: o.z ?? 0 };
  retire(s, o);
  bringOut(s, a, at.x, at.z, { of: k.id, phase: 'young', sec: 0, force: k.life.start, act: 'wander', actUntil: -1, target: -1, carrying: -1 }, 'young');
  noteLiving(s, a, 'hatched');
}

/** Lay an egg of a kind at a spot, from its pool. */
function layEgg(s: SimState, k: AnimalKind, x: number, z: number, what: string): WorldObject | undefined {
  const e = fromPool(s, k.egg);
  if (!e) return undefined;
  bringOut(s, e, x, z, { of: k.id, phase: 'egg', sec: 0 });
  noteLiving(s, e, what);
  return e;
}

/** How many of a kind are alive in the place (MP1): live ones and eggs. */
const popOf = (s: SimState, k: AnimalKind): number => animalsOf(s, k).length + eggsOf(s, k).length + keptAway(s, k).length;

/** GF step C: a kind's live ones in the ice box (out of the room, but still one of its most, till it fades). */
const keptAway = (s: SimState, k: AnimalKind): WorldObject[] =>
  s.objects.filter((o) => o.kind === k.thing && !o.present && o.life?.of === k.id && o.life.fadesAt === undefined && inIcebox(s, o.id));

/** The fish's most: one, or two once the bowl is topped up (MP3). */
const maxPopOf = (s: SimState, k: AnimalKind): number => (k.id === 'goldfish' ? Math.min(k.maxPop, s.garden?.bowl.level ?? 1) : k.maxPop);

/** Reproduction and spawn points (RP3, RP5, RP6, RP8), kind by kind. */
function tickBirths(s: SimState, k: AnimalKind): void {
  const g = s.garden!;
  // (HT slice 4: the hive's new bees, the nest's eggs: living/fliers.ts.)
  if (k.home === 'hive') return tickHive(s);
  if (k.home === 'nest') return tickNest(s);
  // (HT slice 5: the starflies' own, with their jars: living/starflies.ts.)
  if (k.home === 'tree') return;
  const pop = popOf(s, k);
  if (k.id === 'shufflebug') {
    const m = moundOf(s);
    // (Flattened, RP8: a new-mound egg appears at another of its spawn points a while later, and the mound stands there.)
    if (m && m.state === 'flat' && s.tick >= g.mound.flatAt + sec(MOUND_DEF.newMoundSec)) {
      const others = MOUND_DEF.points.filter((p) => apartFrom(m, p.x, p.z ?? 0) > 10);
      const at = others[Math.floor(gardenRandom(s) * others.length)] ?? MOUND_DEF.points[0];
      m.x = at.x;
      m.z = at.z ?? 0;
      m.homeX = m.x;
      m.homeZ = m.z;
      setState(m, 'whole');
      g.mound.store = 0;
      g.mound.flatAt = -1;
      g.mound.pushes = [];
      if (pop < k.maxPop) layEgg(s, k, at.x + 3, (at.z ?? 0) + 2, 'new-mound egg');
      noteLiving(s, m, 'built');
      return;
    }
    // (The colony lays an egg when its store is full: RP3, Rob: "Needs a good amount of food".)
    const adults = animalsOf(s, k).filter((a) => a.life!.phase === 'adult' && (a.life!.force ?? 0) > k.life.high);
    if (m && m.state === 'whole' && g.mound.store >= MOUND_DEF.layAt && pop < k.maxPop && adults.length > 0 && s.tick - g.mound.lastEgg >= sec(MOUND_DEF.eggWaitSec)) {
      g.mound.store -= MOUND_DEF.layCost;
      g.mound.lastEgg = s.tick;
      layEgg(s, k, m.x + 2, (m.z ?? 0) - 2, 'laid');
    }
  }
  // (Never gone for good, RP6; and the fish's bowl topped up with room for a second, MP3: an egg after a wait.)
  const wants = k.id === 'goldfish' ? pop < maxPopOf(s, k) : pop === 0;
  if (!wants) {
    delete g.respawn[k.id];
    return;
  }
  if (g.respawn[k.id] === undefined) {
    g.respawn[k.id] = s.tick + sec(k.spawnWaitSec);
    return;
  }
  if (s.tick < g.respawn[k.id]) return;
  const at = homeOf(s, k);
  if (layEgg(s, k, at.x + (k.home === 'bowl' ? 0.5 : 3), at.z, 'egg appeared')) delete g.respawn[k.id];
}

/** The mound flattened (RP8): its store gone, the bugs scatter. */
function flatten(s: SimState, by: 'you' | number): void {
  const m = moundOf(s);
  const g = s.garden;
  if (!m || !g || m.state === 'flat') return;
  setState(m, 'flat');
  g.mound.store = 0;
  g.mound.flatAt = s.tick;
  g.mound.pushes = [];
  noteLiving(s, m, 'flattened', by);
  for (const b of animalsOf(s, SHUFFLEBUG)) {
    const l = b.life!;
    l.act = 'flee';
    l.weight = 1;
    l.actUntil = s.tick + sec(SHUFFLEBUG.holdSec * 2);
    l.goal = near(s, b.x, b.z ?? 0, 40);
  }
}

/** Push the mound (you, or a critter's id): a few pushes in a while flatten it (RP8). */
export function pushMound(s: SimState, by: 'you' | number): void {
  const g = s.garden;
  const m = moundOf(s);
  if (!g || !m || m.state === 'flat') return;
  g.mound.pushes = [...g.mound.pushes.filter((t) => s.tick - t <= sec(MOUND_DEF.pushWindowSec)), s.tick].slice(-10);
  noteLiving(s, m, 'pushed', by);
  if (g.mound.pushes.length >= MOUND_DEF.pushes) flatten(s, by);
}

const JUMP = VERBS.indexOf('jump');

/**
 * A critter touched a living thing that answers by itself (physical 'living'): the mound pushed; a bug swatted or poked
 * is hurt, and (GF) curls up into a rock rather than running; a bug curled up and bitten (`eat`) is only hard to bite.
 */
export function touchedLiving(s: SimState, me: Critter, o: WorldObject, verb?: VerbName, ev: SimEvent[] = []): void {
  if (o.kind === 'mound') return pushMound(s, me.id);
  // (HT slice 4: the hive knocked: the bees come out, and it is likely stung.)
  if (o.kind === 'hive') return pokeHive(s, me, o, ev);
  if (o.kind !== 'shufflebug' || !o.life || o.life.fadesAt !== undefined) return;
  const k = SHUFFLEBUG;
  if (verb !== 'eat') {
    o.life.force = Math.max(0, (o.life.force ?? 0) - k.life.hurt);
    noteLiving(s, o, 'hurt', me.id);
    if (o.life.force <= 0) return die(s, o, k);
  }
  curlUp(s, o, me.id);
}

/**
 * GF: you touched a shuffle bug (patted it, picked it up, moved it): it curls up into a rock. `putDown`: you moved it in
 * one go (picked up and put down), so it waits `downSec` and runs, as one put down after holding it does.
 */
export function handledByYou(s: SimState, o: WorldObject | undefined, putDown = false): void {
  if (o?.kind !== 'shufflebug' || !o.life) return;
  curlUp(s, o, 'you');
  // (GF step C: moved in one go, where it landed may be its patch.)
  if (putDown) takePatch(s, SHUFFLEBUG, o);
  if (putDown && o.life.rock) {
    const down = s.tick + sec(SHUFFLEBUG_ROCK.downSec);
    o.life.rock = { ...o.life.rock, peek: down, until: down };
  }
}

/** A critter ate a living thing up (physical 'finish'): it is gone (a bug dies: a critter learns this, never by instinct). */
export function eatenByCritter(s: SimState, me: Critter, o: WorldObject): void {
  // (HT slice 3: off a brassica it eats a leaf, or a flower; the plant stays.)
  if (o.kind === 'brassica') return nibbleBrassica(s, me, o);
  // (HT slice 2: a cracked melon is three eats: one eaten, the rest are left, `Life.left`.)
  if (o.life?.left !== undefined && o.life.left > 1) {
    o.life.left--;
    noteLiving(s, o, 'eaten (some left)', me.id);
    return;
  }
  noteLiving(s, o, 'eaten', me.id);
  retire(s, o);
}

/** The animals' part of a tick. */
export function tickAnimals(s: SimState): void {
  const g = s.garden;
  if (!g) return;
  for (const k of ANIMAL_KINDS) {
    for (const o of s.objects) {
      if (o.life?.of !== k.id) continue;
      if (o.kind === k.egg) tickEgg(s, k, o);
      // (GF step C: and a bug in the ice box, out of the room, still drains and fades.)
      else if (o.kind === k.thing && (o.present || inIcebox(s, o.id))) tickAnimal(s, k, o);
    }
    tickBirths(s, k);
  }
  // (A shuffle bug in the fishbowl's water drowns before long, unless the fish eats it first.)
  for (const id of [...g.bowl.food]) {
    const b = s.objects.find((o) => o.id === id);
    if (!b?.life) {
      g.bowl.food = g.bowl.food.filter((x) => x !== id);
      continue;
    }
    b.life.force = Math.max(0, (b.life.force ?? 0) - DT / 60);
    if (b.life.force <= 0) {
      noteLiving(s, b, 'drowned');
      retire(s, b);
    }
  }
  // (A critter jumping on the mound flattens it: RP8.)
  const m = moundOf(s);
  if (m && m.state === 'whole') {
    for (const c of living(s)) {
      if (c.pet.action === JUMP && c.pet.phase === 'act' && c.pet.perch === FLOOR && apart(c.pet, m) <= MOUND_DEF.jumpWithin) flatten(s, c.id);
    }
  }
}
