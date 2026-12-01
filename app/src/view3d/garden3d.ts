// The Garden's living things on the game's 3D page (passes GA and GB; research/ga-gb-rules.md, sections 4 and 8): the
// tomatoes and dayflowers by phase, their fruit, flowers and seeds, the goldfish in its bowl and the shuffle bugs at
// their mound, and the Garden's things (the watering can, the basket, the pots). Each is drawn where the rules put it
// (room3d.ts places it, as any thing), with the mock-up's own drawings (mock3d/), so the game looks like the mock-up.
//
// Phone cost: a plant, a fruit, a flower or a seed is not a mesh of its own. Every look (a kind at a phase) is baked once
// into one geometry with its colours in its vertices, and every thing showing that look is one instance of it, so a row
// of plants is one draw whatever its length. The animals, few, are a mesh each: each fades and pales on its own.
//
// Ripeness and life read by shape, size, lightness and gloss, with colour on top (Rob is red-green colourblind): unripe
// fruit is small, faceted, matte and dark; ripe is full, smooth, glossy and lighter, hanging lower; overripe slumps and
// splits pale. An animal low on life force moves slower and goes paler; a dead fish floats upside down and fades away in
// a few sparkles.

import { AdditiveBlending, BoxGeometry, BufferGeometry, Camera, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, OctahedronGeometry, Quaternion, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three';
import type { Material } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SimState } from '../core/index.ts';
import { APPLE, APPLE_SLOTS, BEE, STARFLY, BOWL, FEEDER_DEF, BRASSICA, CORN, CORN_SLOTS, DATULIP, GARDEN_THINGS, GOLDFISH, LIVING_KINDS, MELON, WARB, ROSE_BUSH, SHUFFLEBUG, SHUFFLEBUG_ROCK, TOMATO } from '../core/living/kinds.ts';
import { nightNow } from '../core/things/fruit.ts';
import type { PlantKind as RulesPlant } from '../core/living/kinds.ts';
import type { LivingHappening } from '../core/types.ts';
import { FISHBOWL } from '../core/hearth.ts';
import { canPours } from '../core/living/can.ts';
import { APPLE_TREE, BENCH, FEEDER_SPOT, inRect } from '../core/garden.ts';
import { PX_PER_UNIT } from '../view/render/stage.ts';
import { BOWL_INSIDE, animal, bowlStump, bugPeek, bugRock, carried, droopyBug, emptyBowl, fishEgg, flatMound } from '../mock3d/animals.ts';
import { HEAD_UP, Parts, flies, livePlant, plant as mockPlant, produce, wrap } from '../mock3d/plants.ts';
import { DAYFLOWER_HEAD_AT, FEEDER, HONEY_JAR, apple as appleShape, blurWarb, brassicaHead, cornCob, dayflowerHead, flapStarfly, flutterBee, flyingBee, honeyJar, hoveringWarb, starfly as starflyShape, sweetMelon, warbFeeder } from '../mock3d/ht-shapes.ts';
import { daturaMat } from '../mock3d/plants.ts';
import { BASKET_FLOOR, GATE_LEAF, POT_SOIL, basket as basketShape, gateLeaf, groundY, pot as potShape, wateringCan } from '../mock3d/garden-things.ts';
import { FENCE } from '../core/hearth.ts';
import type { Thing, Thing3D } from './kit3d.ts';

/** A room unit in units here (room3d.ts's own). */
const RU = PX_PER_UNIT / 50;
const TICK_HZ = 10;

// ---------- Baking a look ----------

/** Every mesh under `root` in one geometry, in `root`'s own space, its material's colour in its vertices. */
function bake(root: Object3D, opaqueOnly = false): BufferGeometry | null {
  root.updateMatrixWorld(true);
  const toRoot = new Matrix4().copy(root.matrixWorld).invert();
  const parts: BufferGeometry[] = [];
  const m = new Matrix4();
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as MeshStandardMaterial;
    if (opaqueOnly && mat.transparent) return;
    const inst = (mesh as unknown as InstancedMesh).isInstancedMesh ? (mesh as unknown as InstancedMesh) : null;
    const pos = mesh.geometry.getAttribute('position');
    if (!pos) return;
    const one = (extra: Matrix4 | null): void => {
      const g = new BufferGeometry();
      g.setAttribute('position', pos.clone());
      const nrm = mesh.geometry.getAttribute('normal');
      if (nrm) g.setAttribute('normal', nrm.clone());
      else g.computeVertexNormals();
      const n = pos.count;
      const cols = new Float32Array(n * 3);
      const c = mat.color ?? new Color('#ffffff');
      for (let i = 0; i < n; i++) {
        cols[i * 3] = c.r;
        cols[i * 3 + 1] = c.g;
        cols[i * 3 + 2] = c.b;
      }
      g.setAttribute('color', new Float32BufferAttribute(cols, 3));
      g.setIndex(mesh.geometry.index ? mesh.geometry.index.clone() : [...Array(n).keys()]);
      m.multiplyMatrices(toRoot, mesh.matrixWorld);
      if (extra) m.multiply(extra);
      g.applyMatrix4(m);
      // (A mirrored piece comes out inside out: its faces turned back.)
      if (m.determinant() < 0 && g.index) {
        const ix = g.index.array as Uint16Array | Uint32Array;
        for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2]!, ix[i + 1]!];
      }
      parts.push(g);
    };
    if (inst) {
      const im = new Matrix4();
      for (let i = 0; i < inst.count; i++) {
        inst.getMatrixAt(i, im);
        one(im.clone());
      }
    } else one(null);
  });
  if (!parts.length) return null;
  const out = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  return out;
}

interface Look {
  geo: BufferGeometry;
  /** How tall it stands over its foot, and half how wide (units, at size 1). */
  top: number;
  half: number;
}
const looks = new Map<string, Look>();
function look(key: string, build: () => Object3D): Look {
  let l = looks.get(key);
  if (!l) {
    // (Baked in a holder's space, so the builder's own place, turn and size are kept: some stand at their spot, scaled.)
    const holder = new Group();
    holder.add(build());
    const geo = bake(holder) ?? new BufferGeometry();
    geo.computeBoundingBox();
    const b = geo.boundingBox;
    l = { geo, top: b ? Math.max(0.1, b.max.y) : 1, half: b ? Math.max(0.1, (b.max.x - b.min.x) / 2, (b.max.z - b.min.z) / 2) : 0.5 };
    looks.set(key, l);
  }
  return l;
}

// ---------- The instances: one draw per look ----------

/** How shiny a look is: fruit by ripeness (gloss is one of the ways ripeness reads), the rest soft. */
function roughnessOf(key: string): number {
  if (key.endsWith('/ripe')) return 0.25;
  if (key.endsWith('/overripe')) return 0.7;
  if (key.endsWith('/unripe')) return 0.95;
  // (GF step C: wet soil is told by lightness only, never a shine.)
  if (key.startsWith('soil/')) return 0.97;
  return 0.82;
}

interface Pool {
  mesh: InstancedMesh;
  n: number;
}
const pools = new Map<string, Pool>();
let stamp = -1;
const POOL_MOST = 40;

/** Before the things are shown each picture (room3d.ts): every look starts the picture with no instances. */
export function beginGarden(time: number): void {
  if (time === stamp) return;
  stamp = time;
  stalksAt.clear();
  for (const p of pools.values()) {
    p.n = 0;
    p.mesh.count = 0;
  }
}

/** Every look's draw taken out of the picture (the room is being thrown away; the looks are kept for the next). */
export function endGarden(): void {
  for (const p of pools.values()) p.mesh.parent?.remove(p.mesh);
}

/** One instance of a look, in `parent`'s space, this picture. */
function put(parent: Object3D | null, key: string, build: () => Object3D, at: Matrix4, tint?: Color): Look {
  // (HT slice 3: a key ending `~a<percent>` is the same look drawn see-through, its own draw: a tall stalk faded out of
  // the way of a critter, or a cob going.)
  const [own, alpha] = key.split('~a');
  const l = look(own!, build);
  if (!parent) return l;
  let p = pools.get(key);
  if (!p) {
    const material = new MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: roughnessOf(own!), metalness: 0, side: DoubleSide, flatShading: own!.endsWith('/unripe') });
    if (alpha !== undefined) {
      material.transparent = true;
      material.opacity = Number(alpha) / 100;
      material.depthWrite = false;
    }
    const mesh = new InstancedMesh(l.geo, material, POOL_MOST);
    mesh.castShadow = alpha === undefined;
    mesh.receiveShadow = true;
    if (alpha !== undefined) mesh.renderOrder = 1;
    // (Its instances are all over the place: the picture never leaves it out as a whole.)
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.name = `garden:${key}`;
    p = { mesh, n: 0 };
    pools.set(key, p);
  }
  addTo(p, parent, at, tint);
  return l;
}

/**
 * HT slice 5: a pool of its own geometry and material (one that glows, which a baked look's can't), filled like a look's
 * each picture: `ownPool` makes it once, `addTo` puts one more in.
 */
function ownPool(key: string, make: () => { geo: BufferGeometry; material: Material }, shadows = true): Pool {
  let p = pools.get(key);
  if (!p) {
    const { geo, material } = make();
    const mesh = new InstancedMesh(geo, material, POOL_MOST);
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.name = `garden:${key}`;
    p = { mesh, n: 0 };
    pools.set(key, p);
  }
  return p;
}
function addTo(p: Pool, parent: Object3D, at: Matrix4, tint?: Color): void {
  if (p.mesh.parent !== parent) parent.add(p.mesh);
  if (p.n >= POOL_MOST) return;
  p.mesh.setMatrixAt(p.n, at);
  if (tint) p.mesh.setColorAt(p.n, tint);
  else if (p.mesh.instanceColor) p.mesh.setColorAt(p.n, WHITE);
  p.n += 1;
  p.mesh.count = p.n;
  p.mesh.instanceMatrix.needsUpdate = true;
  if (p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true;
}
const WHITE = new Color(1, 1, 1);

const m4 = new Matrix4();
const q = new Quaternion();
const v = new Vector3();
const sc = new Vector3();
const UP = new Vector3(0, 1, 0);
/** A place, a turn round the upright and a size, as a matrix. */
function at(x: number, y: number, z: number, turn: number, size: number): Matrix4 {
  q.setFromAxisAngle(UP, turn);
  return m4.compose(v.set(x, y, z), q, sc.set(size, size, size));
}
/**
 * GF step C (Rob 11/29: "I also need to visually see that a plant is receiving water"): a plant the rules just watered
 * perks up: its leaves lift a little, for `PERK_SEC`. room3d.ts calls `notePerk` for each plant a pour wet.
 */
const perkedAt = new Map<number, number>();
const PERK_SEC = 1.8;
export function notePerk(id: number, time: number): void {
  perkedAt.set(id, time);
}
/** How perked a plant is now, 0 to 1: up quickly, then easing back down (things3d.ts's houseplant perks by it too). */
export function perkOf(id: number, time: number): number {
  const at = perkedAt.get(id);
  if (at === undefined) return 0;
  const since = time - at;
  if (since < 0 || since >= PERK_SEC) {
    if (since >= PERK_SEC) perkedAt.delete(id);
    return 0;
  }
  return Math.min(1, since / 0.3) * Math.min(1, (PERK_SEC - since) / (PERK_SEC - 0.7));
}
const perkScale = new Vector3();
/** A plant's place drawn perked: stretched up a little and drawn in at the sides, so its leaves stand higher. */
function perked(m: Matrix4, p: number): Matrix4 {
  return p > 0 ? m.scale(perkScale.set(1 - 0.05 * p, 1 + 0.12 * p, 1 - 0.05 * p)) : m;
}
/** A small steady turn for a thing, by its id, so a row isn't all alike. */
const turnOf = (id: number): number => ((id * 2.399963) % (Math.PI * 2)) - Math.PI;

// ---------- What each looks like now ----------

/** A plant's look by its phase, and how big it is drawn: the kind's look for the phase (kinds.ts), growing toward the next. */
function plantLook(s: SimState, o: Thing): { kind: 'tomato' | 'dayflower'; look: string; size: number } {
  const l = o.life;
  const of = (l?.of ?? (o.kind === 'tomatoplant' ? 'tomato' : 'dayflower')) as 'tomato' | 'dayflower';
  const kind = LIVING_KINDS[of];
  const phase = l?.phase ?? o.state;
  const phases = kind.type === 'plant' ? kind.phases : [];
  const i = phases.findIndex((p) => p.id === phase);
  const ph = phases[i];
  const through = ph && ph.sec > 0 && l ? Math.min(1, l.sec / ph.sec) : 0;
  // (The size the drawing stands for: a bush is drawn full-grown, a sprout as a sprout.)
  const drawn: Record<string, number> = { tomato: 1, dayflower: 1 };
  let lookName = phase;
  if (of === 'tomato') {
    if (phase === 'flowering' || phase === 'fruiting') lookName = phase;
    else if (phase === 'sprout' || phase === 'seed') lookName = phase;
    else lookName = 'bush';
  } else {
    // (The flower and the seed head are things of their own on the stalk, picked off it: drawn apart while they hang.)
    const hanging = s.objects.some((p) => p.present && p.life?.stem === o.id && (p.kind === 'bloom' || p.kind === 'seedhead'));
    if (phase === 'flower') lookName = hanging ? 'flower-bare' : 'stalk';
    else if (phase === 'seed head') lookName = hanging ? 'seedhead-bare' : 'seedhead';
    else if (phase === 'withers' || phase === 'spent') lookName = 'withers';
    else if (phase === 'stalk' || phase === 'bud' || phase === 'sprout' || phase === 'seed') lookName = phase;
    else lookName = 'stalk';
  }
  const own = ph?.look.size ?? 1;
  const next = phases[i + 1]?.look.size ?? own;
  // A sprout is drawn as a sprout (it grows a little through its phase); a bush or a stalk by its share of full grown.
  const small = lookName === 'sprout' || lookName === 'seed';
  const size = small ? 0.85 + 0.3 * through : (own + (Math.max(own, next) - own) * through) / (drawn[of] ?? 1);
  // (The dayflower's stalk is drawn at its tallest; a stalk phase grows into it.)
  const stalkish = of === 'dayflower' && (lookName === 'stalk' || lookName === 'bud');
  return { kind: of, look: lookName, size: stalkish ? 0.8 + 0.35 * through : Math.max(0.4, size) };
}

/** A tomato's ripeness as a look: 'unripe', 'ripe', 'overripe'. */
function ripeness(o: Thing): 'unripe' | 'ripe' | 'overripe' | 'rotten' {
  const p = o.life?.phase ?? o.state;
  return p === 'ripe' ? 'ripe' : p === 'overripe' ? 'overripe' : p === 'rotten' ? 'rotten' : 'unripe';
}
/** GF step C: a rotten tomato is drawn this much smaller (the rules' own living view gives it 0.75 of a ripe one). */
const ROTTEN_SIZE = 0.75;

/** How high a thing on the Garden's ground stands: on its bed's soil, its ridge, or the lawn (units). */
const ground = (o: Thing): number => groundY(o.x, o.z ?? 0) * RU;

/** A Thing3D that draws itself as instances: an empty group, put where room3d.ts puts it. */
function instanced(draw: (self: Thing3D & { lift: number }, s: SimState, o: Thing, time: number) => void): () => Thing3D {
  return () => {
    const group = new Group();
    const self: Thing3D & { lift: number } = {
      group,
      top: 1,
      half: 0.4,
      lift: 0,
      update(s, o, time) {
        draw(self, s, o, time);
      },
      dispose() {},
    };
    return self;
  };
}

/** Where the plant a fruit or a part hangs on stands, and how big it is drawn. */
function stemOf(s: SimState, o: Thing): { plant: Thing; size: number } | null {
  const id = o.life?.stem;
  if (id === undefined) return null;
  const plant = s.objects.find((p) => p.id === id);
  if (!plant) return null;
  return { plant, size: plantLook(s, plant).size };
}

const tomatoPlant = instanced((self, s, o, time) => {
  const { kind, look: name, size } = plantLook(s, o);
  const g = self.group;
  const y = ground(o);
  const l = put(g.parent, `${kind}/${name}`, () => livePlant(kind, name), perked(at(g.position.x, g.position.y + y, g.position.z, turnOf(o.id), size), perkOf(o.id, time)));
  self.top = l.top * size + y;
  self.half = Math.min(1.6, l.half * size * 0.8);
  wetSoil(g.parent, g.position, o, y);
});

const dayflowerPlant = instanced((self, s, o, time) => {
  const { kind, look: name, size } = plantLook(s, o);
  const g = self.group;
  const y = ground(o);
  // (In flower and after, it faces the light, the upper left, as every one of them does: no turn of its own.)
  const faces = name === 'flower-bare' || name.startsWith('seedhead') || name === 'stalk' || name === 'bud';
  const l = put(g.parent, `${kind}/${name}`, () => livePlant(kind, name), perked(at(g.position.x, g.position.y + y, g.position.z, faces ? 0 : turnOf(o.id) * 0.2, size), perkOf(o.id, time)));
  self.top = l.top * size + y;
  self.half = Math.min(1.2, l.half * size * 0.6);
  wetSoil(g.parent, g.position, o, y);
});

/**
 * The soil round a planted spot, a little darker the wetter it is (lightness, not colour: watering shows). GF step C (Rob
 * 11/29: "it looks like i'm spilling water into a puddle"): dry it is the bed's own soil, wet only somewhat darker, matte.
 */
function wetSoil(parent: Object3D | null, p: Vector3, o: Thing, y: number): void {
  const wet = o.life?.wet;
  if (wet === undefined) return;
  const k = 1.03 - 0.25 * Math.min(1, Math.max(0, wet));
  tint.setRGB(k, k, k);
  put(parent, 'soil/wet', soilDisc, at(p.x, p.y + y + 0.012, p.z, 0, 1), tint);
}
const tint = new Color();
function soilDisc(): Object3D {
  const g = new LatheGeometry([new Vector2(0, 0.04), new Vector2(1.7, 0.025), new Vector2(2.3, 0)].map((p) => p.multiplyScalar(RU)), 18);
  return new Mesh(g, new MeshStandardMaterial({ color: '#7a5638' }));
}

const tomatoFruit = instanced((self, s, o) => {
  const g = self.group;
  const ripe = ripeness(o);
  const stem = stemOf(s, o);
  const through = o.life && o.life.phase === 'unripe' ? Math.min(1, o.life.sec / (TOMATO.fruit?.phases[0]?.sec ?? 1)) : 1;
  // Unripe swells as it goes; ripe is full; overripe slumps (its own shape).
  const size = ripe === 'unripe' ? 0.75 + 0.35 * through : ripe === 'rotten' ? ROTTEN_SIZE : 1;
  // On its plant: up among the leaves (the rules' own height), ripe ones a little lower on their stalks.
  const hang = stem ? ((TOMATO.fruit?.hangUp ?? 6) + (o.id % 3) * 1.6 - (ripe === 'unripe' ? 0 : 1.2)) * RU * stem.size + ground(stem.plant) : ground(o);
  self.lift = hang;
  const l = put(g.parent, `tomato/${ripe}`, () => produce('tomato', ripe === 'unripe' ? 'green' : ripe), at(g.position.x, g.position.y + hang, g.position.z, turnOf(o.id), size));
  self.top = l.top * size;
  self.half = Math.max(0.3, l.half * size);
});

/** The dayflower's head spinning (radians a second: mock3d/ht-shapes.ts `spinDayflower`'s 0.6) and each one's turn now. */
const SPIN_PER_SEC = 0.6;
const spun = new Map<number, { angle: number; at: number }>();
/** Where the head sits over its plant's foot, in units here (the shape's room-unit matrix, its move scaled). */
const HEAD_AT_HERE = new Matrix4().makeScale(RU, RU, RU).multiply(DAYFLOWER_HEAD_AT).multiply(new Matrix4().makeScale(1 / RU, 1 / RU, 1 / RU));
const headM = new Matrix4();
const spinM = new Matrix4();

/** The dayflower's flower: on its stalk, the head where the stalk holds it, facing the light; picked, a flower on a short stem. */
const bloom = instanced((self, s, o, time) => {
  const g = self.group;
  const stem = stemOf(s, o);
  if (stem) {
    // (Drawn over the plant's own foot, so the head sits on its stalk: the rules have it a step aside.)
    const dx = (stem.plant.x - o.x) * RU;
    const dz = ((stem.plant.z ?? 0) - (o.z ?? 0)) * RU;
    const y = ground(stem.plant);
    // HT slice 5: by day the head turns slowly round its face like a propeller (about a turn in 10 s, the shape's own
    // `spinDayflower` pace); at night it stops where it is.
    const sp = spun.get(o.id) ?? { angle: o.id * 1.3, at: time };
    if (!nightNow(s)) sp.angle -= Math.max(0, Math.min(0.2, time - sp.at)) * SPIN_PER_SEC;
    sp.at = time;
    spun.set(o.id, sp);
    headM.copy(at(g.position.x + dx, g.position.y + y, g.position.z + dz, 0, stem.size)).multiply(HEAD_AT_HERE).multiply(spinM.makeRotationZ(sp.angle));
    put(g.parent, 'dayflower/head', () => dayflowerHead(), headM);
    self.aside = { x: dx, z: dz };
    self.lift = y + (HEAD_UP.flower - 3) * RU * stem.size;
    self.top = 6 * RU * stem.size;
    self.half = 0.75;
    return;
  }
  self.lift = 0;
  self.aside = undefined;
  const l = put(g.parent, 'picked/bloom', () => produce('dayflower', 'picked'), at(g.position.x, g.position.y + ground(o), g.position.z, turnOf(o.id) * 0.2, 1));
  self.top = l.top;
  self.half = Math.max(0.35, l.half);
});

/** The seed head: hanging heavy on its stalk; picked, a bag of seeds (Rob). */
const seedhead = instanced((self, s, o) => {
  const g = self.group;
  const stem = stemOf(s, o);
  if (stem) {
    const dx = (stem.plant.x - o.x) * RU;
    const dz = ((stem.plant.z ?? 0) - (o.z ?? 0)) * RU;
    const y = ground(stem.plant);
    put(g.parent, 'part/seedhead', () => livePlant('part', 'seedhead'), at(g.position.x + dx, g.position.y + y, g.position.z + dz, 0, stem.size));
    self.aside = { x: dx, z: dz };
    self.lift = y + (HEAD_UP.seedhead - 4) * RU * stem.size;
    self.top = 6 * RU * stem.size;
    self.half = 0.7;
    return;
  }
  self.lift = 0;
  self.aside = undefined;
  const l = put(g.parent, 'picked/seedbag', () => produce('seedbag', 'full'), at(g.position.x, g.position.y + ground(o), g.position.z, turnOf(o.id), 0.8));
  self.top = l.top * 0.8;
  self.half = Math.max(0.3, l.half * 0.8);
});

/** A seed: planted, its top showing in a little mound of its bed's soil; loose, a small seed lying on the ground. */
const seed = instanced((self, _s, o) => {
  const g = self.group;
  const planted = o.life?.wet !== undefined;
  const of = (o.life?.of ?? 'dayflower') as 'tomato' | 'dayflower';
  const y = ground(o);
  const key = planted ? `${of}/seed` : `seed/${of}`;
  const l = put(g.parent, key, () => (planted ? livePlant(of, 'seed') : carried('seed')), at(g.position.x, g.position.y + y + (planted ? 0 : 0.3 * RU), g.position.z, turnOf(o.id), planted ? 1 : 1.2));
  self.top = Math.max(0.35, l.top + y);
  self.half = 0.35;
  if (planted) wetSoil(g.parent, g.position, o, y);
});

/** An egg: a goldfish's in the bowl, on its pebbles; a shuffle bug's on the ground. */
const egg = instanced((self, _s, o) => {
  const g = self.group;
  const fish = o.life?.of === 'goldfish';
  const y = fish ? (FISHBOWL.stand + 0.6) * RU : ground(o);
  self.lift = fish ? y : 0;
  const l = put(g.parent, fish ? 'egg/goldfish' : 'egg/shufflebug', () => (fish ? fishEgg() : animal('bugegg')), at(g.position.x, g.position.y + y, g.position.z, turnOf(o.id), fish ? 1 : 1));
  self.top = l.top;
  self.half = Math.max(0.3, l.half);
});

// ---------- The animals: a mesh each ----------

/** A baked mesh of its own (one draw), with its own material so it can pale and fade by itself. */
function ownMesh(key: string, build: () => Object3D, roughness = 0.6): { mesh: Mesh; material: MeshStandardMaterial; look: Look } {
  const l = look(key, build);
  const material = new MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness, metalness: 0, side: DoubleSide });
  const mesh = new Mesh(l.geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return { mesh, material, look: l };
}

/** A few small bright sparkles, rising and shrinking as a dead animal fades (shape and lightness, not colour). */
function sparkles(parent: Group): { show(k: number, time: number, size: number): void; dispose(): void } {
  const geo = new OctahedronGeometry(0.06, 0);
  const material = new MeshBasicMaterial({ color: '#fffbe8', transparent: true, depthWrite: false, toneMapped: false });
  const bits: Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const b = new Mesh(geo, material);
    b.visible = false;
    parent.add(b);
    bits.push(b);
  }
  return {
    show(k, time, size) {
      bits.forEach((b, i) => {
        b.visible = k > 0;
        if (k <= 0) return;
        const a = (i / bits.length) * Math.PI * 2 + time * 0.8;
        const r = (0.15 + 0.25 * (1 - k)) * size;
        b.position.set(Math.cos(a) * r, (0.1 + 0.6 * (1 - k) + 0.08 * Math.sin(time * 5 + i)) * size, Math.sin(a) * r);
        b.scale.setScalar(0.6 + 0.8 * Math.abs(Math.sin(time * 6 + i * 1.7)) * k);
        b.rotation.y = time * 3 + i;
      });
      material.opacity = Math.min(1, k * 1.5);
    },
    dispose() {
      geo.dispose();
      material.dispose();
    },
  };
}

/**
 * An animal's life as the picture shows it: how fast it moves (1 full), how pale (0 not), how far it is faded (1 whole),
 * and whether it is low (GF step C: under the rules' own `slowBelow`, where the rules slow it too): then it moves at half
 * pace, and each animal shows it by its shape and how it moves (the bug's feelers droop and its shell goes dull; the fish
 * hangs lower, tilted), never by a colour.
 */
function vitals(s: SimState, o: Thing): { pace: number; pale: number; whole: number; dead: boolean; low: boolean } {
  const l = o.life;
  const kind = l ? LIVING_KINDS[l.of] : null;
  const life = kind && kind.type === 'animal' ? kind.life : null;
  const force = l?.force ?? 1;
  const slowBelow = life?.slowBelow ?? 0.3;
  const dead = l?.fadesAt !== undefined;
  // (Low, it pales by how low; the rules' own line for slower and paler.)
  const lowBy = force < slowBelow ? 1 - force / slowBelow : 0;
  const deadSec = life?.deadSec ?? 6;
  const whole = dead ? Math.min(1, Math.max(0, (l!.fadesAt! - s.tick) / TICK_HZ / deadSec)) : 1;
  const low = !dead && force < slowBelow;
  return { pace: dead ? 0 : low ? LOW_PACE : 1, pale: dead ? 0.35 : 0.45 * lowBy, whole, dead, low };
}

/** GF step C: how fast a low animal moves, of its full pace (the picture's; the rules slow its walk by their own number). */
const LOW_PACE = 0.5;
/** GF step C: a low bug's short pauses: every `every` seconds it stops for `stop` seconds, then shuffles on. */
const LOW_PAUSE = { every: 1.7, stop: 0.45 };
/** GF step C: how dull a low bug's shell goes (its material's roughness, from its own 0.4): its shine fades, by lightness. */
const LOW_ROUGH = 0.85;

/** Paler: more of its own light, so its shading flattens and it lightens (never a colour of its own). */
function paleTo(material: MeshStandardMaterial, pale: number, whole: number): void {
  material.emissive.setScalar(pale * 0.55);
  const see = whole < 0.999;
  if (material.transparent !== see) {
    material.transparent = see;
    material.needsUpdate = true;
  }
  material.opacity = see ? whole : 1;
}

/** How high the bowl's water stands over its foot (room units), at its level (1, or 2 topped up). */
const waterTop = (level: number): number => (level >= 2 ? 6.4 : 4.4);

const goldfish = (): Thing3D => {
  const group = new Group();
  const body = new Group();
  group.add(body);
  const { mesh, material, look: l } = ownMesh('goldfish', () => animal('goldfish'), 0.4);
  body.add(mesh);
  const glow = new Group();
  group.add(glow);
  const glint = sparkles(glow);
  let heading = 0;
  let lastX = NaN;
  let lastZ = NaN;
  let swim = 0;
  let sink = 0;
  let lastTime = NaN;
  body.rotation.order = 'YXZ';
  const self: Thing3D & { lift: number } = {
    group,
    top: l.top,
    half: Math.max(0.3, l.half),
    lift: 0,
    update(s, o, time) {
      const vt = vitals(s, o);
      const size = (GOLDFISH.phases.find((p) => p.id === (o.life?.phase ?? 'adult'))?.size ?? 1) * 1.1;
      const level = s.garden?.bowl.level ?? 1;
      const top = waterTop(level);
      // Moving: it faces the way it goes; still, it turns slowly about, as fish do.
      const x = group.position.x;
      const z = group.position.z;
      if (Number.isFinite(lastX)) {
        const dx = x - lastX;
        const dz = z - lastZ;
        if (Math.hypot(dx, dz) > 0.002) {
          const d = ((Math.atan2(dx, dz) - heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          heading += d * 0.15;
        } else heading += 0.004 * vt.pace;
      }
      lastX = x;
      lastZ = z;
      swim += 0.016 * 4 * vt.pace;
      // (GF step C: low, it eases down and over: lower in the water, listing a little, its nose dipped.)
      const dt = Number.isFinite(lastTime) ? Math.min(0.1, Math.max(0, time - lastTime)) : 0;
      lastTime = time;
      sink += ((vt.low ? 1 : 0) - sink) * Math.min(1, dt * 1.2);
      let y: number;
      if (vt.dead) {
        // Dead: upside down at the top of the water, then gone in a few sparkles.
        y = (FISHBOWL.stand + top - 0.4) * RU;
        body.rotation.set(0, heading, Math.PI);
      } else {
        // Low, it hangs still near the bottom (the rules' own act); else it swims about the water's middle.
        const still = o.life?.act === 'freeze';
        const swimMid = 1.2 + (top - 2.6) * (0.5 + 0.35 * Math.sin(swim * 0.4 + o.id));
        const lowMid = 1.05 + (top - 2.6) * (0.12 + 0.06 * Math.sin(swim * 0.4 + o.id));
        const mid = still ? 1.3 : swimMid + (lowMid - swimMid) * sink;
        y = (FISHBOWL.stand + mid) * RU;
        body.rotation.set(0.14 * sink, heading, Math.sin(swim * 2.2) * 0.12 * vt.pace + 0.3 * sink);
      }
      self.lift = y;
      body.position.y = y;
      glow.position.y = y;
      body.scale.setScalar(size);
      paleTo(material, vt.pale, vt.whole);
      glint.show(vt.dead ? 1 - vt.whole * 0.6 : 0, time, size * 2.5);
      self.top = l.top * size;
    },
    dispose() {
      material.dispose();
      glint.dispose();
    },
  };
  return self;
};

/** How long the bug's hop and puff take as it curls up into a rock (seconds), and how high it hops (units, at size 1). */
const ROCK_HOP_SEC = 0.4;
const ROCK_HOP = 0.32;
/** How long before each look round a curled-up bug's head shows (ticks): the rules look at `rock.peek`, then a second on. */
const PEEK_TICKS = 6;

/** A little puff of dust kicked up round the bug as it drops into its rock: pale balls spreading and fading. */
function puffOf(parent: Group): { show(k: number, size: number): void; dispose(): void } {
  const geo = new SphereGeometry(0.11, 8, 6);
  const material = new MeshStandardMaterial({ color: '#d9c8a8', roughness: 1, transparent: true, depthWrite: false });
  const bits: Mesh[] = [];
  for (let i = 0; i < 7; i++) {
    const b = new Mesh(geo, material);
    b.visible = false;
    parent.add(b);
    bits.push(b);
  }
  return {
    show(k, size) {
      // k: 0 at the drop, 1 when gone.
      bits.forEach((b, i) => {
        b.visible = k > 0 && k < 1;
        if (!b.visible) return;
        const a = (i / bits.length) * Math.PI * 2 + 0.4;
        const r = (0.35 + 0.55 * k) * size;
        b.position.set(Math.cos(a) * r, (0.08 + 0.22 * k) * size, Math.sin(a) * r);
        b.scale.setScalar((0.8 + 1.4 * k) * size);
      });
      material.opacity = 0.75 * (1 - k);
    },
    dispose() {
      geo.dispose();
      material.dispose();
    },
  };
}

/**
 * The shuffle bug: walking with a waddle, carrying a find over its back, digging nose down, asleep in its hole. GF:
 * playing rock (`life.rock`): a quick hop and a puff of dust, then only its shell, domed and still, head, legs and
 * feelers tucked in; its head peeks out from under the front rim when it looks round (`rock.peek`). Still blue.
 */
const shufflebug = (): Thing3D => {
  const group = new Group();
  const body = new Group();
  group.add(body);
  const { mesh, material, look: l } = ownMesh('shufflebug', () => animal('shufflebug'), 0.4);
  body.add(mesh);
  // (GF step C: low on life force, the same bug with its feelers drooping, swapped in for the upright one.)
  const droop = ownMesh('shufflebug/low', () => droopyBug(), 0.4);
  droop.mesh.visible = false;
  body.add(droop.mesh);
  const rock = ownMesh('shufflebug/rock', () => bugRock(), 0.3);
  rock.mesh.visible = false;
  body.add(rock.mesh);
  const peek = ownMesh('shufflebug/peek', () => bugPeek(), 0.4);
  peek.mesh.visible = false;
  body.add(peek.mesh);
  const puff = puffOf(group);
  const loads: Partial<Record<'tomato' | 'seed', Mesh>> = {};
  const holeMat = new MeshStandardMaterial({ color: '#2f2118', roughness: 1 });
  const hole = new Mesh(new LatheGeometry([new Vector2(0, 0.01), new Vector2(0.32, 0.01), new Vector2(0.42, 0.05), new Vector2(0.5, 0)], 14), holeMat);
  hole.receiveShadow = true;
  hole.visible = false;
  group.add(hole);
  const glint = sparkles(group);
  let heading = 0;
  let lastX = NaN;
  let lastZ = NaN;
  let step = 0;
  /** When (page seconds) it curled up, for the hop and the puff; NaN while it isn't a rock. */
  let curledAt = NaN;
  let peekOut = 0;
  let lastTime = NaN;
  /** GF step C: where the bug is drawn, which trails where the rules have it while a low bug pauses (room-picture units). */
  let shownX = NaN;
  let shownZ = NaN;
  let dull = 0;
  const self: Thing3D & { lift: number } = {
    group,
    top: l.top,
    half: Math.max(0.3, l.half),
    lift: 0,
    update(s, o, time) {
      const vt = vitals(s, o);
      const size = SHUFFLEBUG.phases.find((p) => p.id === (o.life?.phase ?? 'adult'))?.size ?? 1;
      const dt = Number.isFinite(lastTime) ? Math.min(0.1, Math.max(0, time - lastTime)) : 0;
      lastTime = time;
      const act0 = o.life?.act ?? '';
      const walking = !vt.dead && !o.life?.rock && act0 !== 'rest at home' && act0 !== 'sleep' && act0 !== 'dig';
      // GF step C: low, it shuffles and stops: the picture holds still a moment every so often, then catches up to where
      // the rules have it. It never trails far (a body length at most), and it isn't held while it is anything but walking.
      const pausing = vt.low && walking && ((time + o.id * 0.61) % LOW_PAUSE.every) < LOW_PAUSE.stop;
      if (!Number.isFinite(shownX) || !walking) {
        shownX = group.position.x;
        shownZ = group.position.z;
      } else if (!pausing) {
        const k = Math.min(1, dt * 5);
        shownX += (group.position.x - shownX) * k;
        shownZ += (group.position.z - shownZ) * k;
      }
      const lagX = shownX - group.position.x;
      const lagZ = shownZ - group.position.z;
      const lag = Math.hypot(lagX, lagZ);
      const most = 3.5 * RU * size;
      if (lag > most) {
        shownX = group.position.x + (lagX * most) / lag;
        shownZ = group.position.z + (lagZ * most) / lag;
      }
      body.position.x = shownX - group.position.x;
      body.position.z = shownZ - group.position.z;
      const x = shownX;
      const z = shownZ;
      let moving = false;
      if (Number.isFinite(lastX)) {
        const dx = x - lastX;
        const dz = z - lastZ;
        if (Math.hypot(dx, dz) > 0.001) {
          moving = true;
          const want = Math.atan2(dx, dz);
          let d = want - heading;
          d = ((d + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          // (Carried as a rock, it doesn't turn to face the way it goes: it is a stone in a hand.)
          if (!o.life?.rock) heading += d * 0.25;
        }
      }
      lastX = x;
      lastZ = z;
      const act = o.life?.act ?? '';
      const r = !vt.dead ? o.life?.rock : undefined;
      // (Curled up just now, it hops and puffs; found already curled up, as on a page just opened, it is simply a rock.)
      if (r && Number.isNaN(curledAt)) curledAt = (s.tick - r.at) / TICK_HZ < 0.5 ? time : -1e9;
      if (!r) curledAt = NaN;
      const asleep = !r && (act === 'rest at home' || act === 'sleep');
      const digging = !r && act === 'dig';
      if (moving && !r) step += 0.016 * 14 * vt.pace;
      const y0 = ground(o);
      hole.visible = (asleep || digging) && !vt.dead;
      hole.position.y = y0 + 0.01;
      hole.scale.setScalar(digging ? 0.7 + 0.3 * Math.abs(Math.sin(time * 0.5)) : 1);
      // (Low and up and about, its feelers droop; asleep, digging or dead it is the bug as it always is.)
      const drooping = vt.low && !r && !vt.dead;
      mesh.visible = !r && !drooping;
      droop.mesh.visible = drooping;
      rock.mesh.visible = !!r;
      const since = r ? time - curledAt : Infinity;
      puff.show(r && since < ROCK_HOP_SEC * 1.6 ? Math.max(0.001, (since - ROCK_HOP_SEC * 0.5) / (ROCK_HOP_SEC * 1.1)) : 0, size);
      // Its head shows round the rim while it looks about: just before each look the rules take.
      const peeking = !!r && s.tick >= r.peek - PEEK_TICKS && s.tick - r.at >= SHUFFLEBUG_ROCK.peekSec * TICK_HZ - PEEK_TICKS;
      peekOut += ((peeking ? 1 : 0) - peekOut) * Math.min(1, dt * 8);
      peek.mesh.visible = !!r && peekOut > 0.04;
      if (vt.dead) {
        body.rotation.set(0, heading, Math.PI);
        body.position.y = y0 + 0.25 * size;
      } else if (r) {
        // A rock: still. A quick hop as it curls up, then sat right down.
        const hop = since < ROCK_HOP_SEC ? Math.sin((Math.PI * since) / ROCK_HOP_SEC) * ROCK_HOP * size : 0;
        body.rotation.set(0, heading, 0);
        body.position.y = y0 + hop;
        peek.mesh.position.set(0, 0, (1.05 + 0.75 * peekOut) * RU);
        peek.mesh.scale.setScalar(0.6 + 0.4 * peekOut);
      } else if (asleep) {
        // Asleep in its hole: sunk to its shell, still but for its breathing.
        body.rotation.set(0, heading, 0);
        body.position.y = y0 - 0.22 * size;
        body.scale.setScalar(size * (1 + 0.025 * Math.sin(time * 1.6)));
      } else if (digging) {
        // Digging: nose down, its back end up, scrabbling.
        body.rotation.set(0.55, heading, Math.sin(time * 18 * vt.pace) * 0.08);
        body.position.y = y0 + 0.05 + Math.abs(Math.sin(time * 18 * vt.pace)) * 0.03;
      } else {
        // Walking: a waddle side to side and a small bob; standing, a slow sway.
        body.rotation.set(0, heading, moving ? Math.sin(step) * 0.12 : Math.sin(time * 1.2) * 0.03);
        body.position.y = y0 + (moving ? Math.abs(Math.sin(step)) * 0.04 : 0);
      }
      if (!asleep) body.scale.setScalar(size);
      // What it carries, held up over its back (the thing itself is the rules' to keep).
      const holdId = o.life?.carrying;
      const holding = holdId !== undefined && holdId >= 0 ? s.objects.find((t) => t.id === holdId) : undefined;
      const want: 'tomato' | 'seed' | null = holding && !r ? (holding.kind === 'tomato' || holding.kind === 'fruit' ? 'tomato' : 'seed') : null;
      for (const k of ['tomato', 'seed'] as const) {
        if (k === want && !loads[k]) {
          const c = ownMesh(`carried/${k}`, () => carried(k), 0.35);
          c.mesh.position.set(0, 3.05 * RU, 0.2 * RU);
          body.add(c.mesh);
          loads[k] = c.mesh;
        }
        const m = loads[k];
        if (m) m.visible = k === want && !vt.dead;
      }
      self.lift = 0;
      paleTo(material, vt.pale, vt.whole);
      paleTo(droop.material, vt.pale, vt.whole);
      paleTo(rock.material, vt.pale, vt.whole);
      // GF step C: low, its shell loses its shine (rougher, so the highlight spreads and fades: lightness, not hue).
      dull += ((vt.low ? 1 : 0) - dull) * Math.min(1, dt * 2);
      material.roughness = droop.material.roughness = 0.4 + (LOW_ROUGH - 0.4) * dull;
      rock.material.roughness = 0.3 + (LOW_ROUGH - 0.3) * dull;
      glint.show(vt.dead ? 1 - vt.whole * 0.6 : 0, time, size * 2);
      self.top = (r ? rock.look.top : l.top) * size + y0;
    },
    dispose() {
      material.dispose();
      droop.material.dispose();
      rock.material.dispose();
      peek.material.dispose();
      puff.dispose();
      holeMat.dispose();
      hole.geometry.dispose();
      for (const m of Object.values(loads)) (m!.material as Material).dispose();
      glint.dispose();
    },
  };
  return self;
};

// ---------- The Garden's things ----------

/** A thing drawn from a mock-up builder that stands at a spot of its own: brought to its own origin first. */
const atOrigin = (g: Group): Group => {
  g.position.set(0, 0, 0);
  return g;
};

/** The mound: whole, a dome with its hole; pushed flat, a low spread of loose earth. */
const mound = (): Thing3D => {
  const group = new Group();
  const whole = ownMesh('mound/whole', () => animal('mound'), 1);
  const flat = ownMesh('mound/flat', () => flatMound(), 1);
  group.add(whole.mesh, flat.mesh);
  const self: Thing3D = {
    group,
    top: whole.look.top,
    half: whole.look.half * 0.7,
    update(_s, o) {
      const isFlat = o.state === 'flat';
      whole.mesh.visible = !isFlat;
      flat.mesh.visible = isFlat;
      const y = ground(o);
      whole.mesh.position.y = flat.mesh.position.y = y;
      self.top = (isFlat ? flat.look.top : whole.look.top) + y;
    },
    dispose() {
      whole.material.dispose();
      flat.material.dispose();
    },
  };
  return self;
};

/** GF: when the can was last poured (page seconds, `notePour`), and how long a pour shows: tipped, drops falling. */
let pouredAt = -1e9;
const POUR_SEC = 1.5;
/** The can was just poured (room3d.ts hears the rules' `poured`): it tips and the drops fall, for `POUR_SEC`. */
export function notePour(time: number): void {
  pouredAt = time;
}
/** GF step C (Rob 11/29: "the empty watering can isn't working because it's empty"): held still over something empty, it tips, gives two dry shakes and rights itself, in `DRY_SEC`; nothing comes out. */
let driedAt = -1e9;
const DRY_SEC = 1.0;
export function noteDry(time: number): void {
  driedAt = time;
}
/** Where the can's water comes out (room units, the can's own frame before it turns): the rose's face. */
const ROSE = new Vector3(7.1, 6.9, 0);
/** The can's foot at its spout's side, which it tips over (room units). */
const TIP_FOOT = 2.4;
/** How far it tips while pouring. */
const TIP = 0.55;

/**
 * The watering can: full, water shows at its mouth (a pale round of it, lightness); filling, it rises inside. GF: a level
 * line round its side, high when full, low when empty (the rules know only those two), climbing as it fills; poured, it
 * tips over its spout's foot and drops fall from its rose for 1.5 s, then it rights itself.
 */
const can = (): Thing3D => {
  const group = new Group();
  // (Tipped over its front foot: a pivot there, with the can drawn back from it.)
  const pivot = new Group();
  group.add(pivot);
  const tilt = new Group();
  pivot.add(tilt);
  tilt.position.x = -TIP_FOOT * RU;
  pivot.position.x = TIP_FOOT * RU;
  const body = ownMesh('can', () => {
    const g = atOrigin(wateringCan());
    g.rotation.y = 0;
    return g;
  }, 0.45);
  tilt.add(body.mesh);
  const waterMat = new MeshStandardMaterial({ color: '#cfe6ef', roughness: 0.1, emissive: new Color('#9fc4d4'), emissiveIntensity: 0.25 });
  const water = new Mesh(new LatheGeometry([new Vector2(0, 0), new Vector2(0.66, 0)].map((p) => p.multiplyScalar(RU)), 16), waterMat);
  tilt.add(water);
  // The level line: a pale band right round the body (whole all the way round), told by its height.
  const lineMat = new MeshStandardMaterial({ color: '#eef6fa', roughness: 0.3, emissive: new Color('#bcd8e4'), emissiveIntensity: 0.35 });
  const line = new Mesh(new TorusGeometry(2.47 * RU, 0.13 * RU, 6, 32), lineMat);
  line.rotation.x = Math.PI / 2;
  tilt.add(line);
  // GF step C (note 4): its pours left, as small marks on each side (the same on both, so it reads from either), a mark
  // for every pour the rules give a full can: up to three in a column, more in two columns of rows, bottom row first,
  // back then front. A pour left is a dark filled dot in its pale ring, a pour used is the ring alone, empty. Read by how
  // many are filled, not by colour.
  const markRing = new TorusGeometry(0.34 * RU, 0.07 * RU, 6, 18);
  const markDot = new SphereGeometry(0.28 * RU, 10, 6);
  markDot.scale(1, 1, 0.45);
  const markRingMat = new MeshStandardMaterial({ color: '#eef6fa', roughness: 0.35, emissive: new Color('#bcd8e4'), emissiveIntensity: 0.3 });
  const markDotMat = new MeshStandardMaterial({ color: '#2f4f63', roughness: 0.5 });
  const dots: Mesh[] = [];
  const marks = GARDEN_THINGS.can.pours;
  const cols = marks > 3 ? 2 : 1;
  const rows = Math.ceil(marks / cols);
  // (The rows fit between the can's foot and its shoulder, 1.35 to 3.25 up, however many there are.)
  const rowStep = rows > 1 ? Math.min(0.95, 1.9 / (rows - 1)) : 0;
  const BODY_R = 2.45;
  for (const side of [-1, 1]) {
    for (let i = 0; i < marks; i++) {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const x = cols > 1 ? (col - (cols - 1) / 2) * 0.95 : 0;
      const y = (1.35 + row * rowStep) * RU;
      // (On the round of the body, turned to lie flat on it.)
      const z = side * Math.sqrt(BODY_R * BODY_R - x * x) * RU;
      const face = Math.atan2(x, side * Math.sqrt(BODY_R * BODY_R - x * x));
      for (const m of [new Mesh(markRing, markRingMat), new Mesh(markDot, markDotMat)]) {
        m.position.set(x * RU, y, z);
        m.rotation.y = face;
        tilt.add(m);
        if (m.material === markDotMat) dots.push(m);
      }
    }
  }
  // The drops, while it pours.
  const dropGeo = new SphereGeometry(0.2 * RU, 8, 6);
  dropGeo.scale(0.8, 1.3, 0.8);
  const dropMat = new MeshStandardMaterial({ color: '#7fb3cc', roughness: 0.15 });
  const drops = [0, 1, 2, 3, 4, 5].map(() => {
    const d = new Mesh(dropGeo, dropMat);
    d.visible = false;
    group.add(d);
    return d;
  });
  const rose = new Vector3();
  const self: Thing3D = {
    group,
    top: body.look.top,
    half: body.look.half * 0.7,
    update(s, o, time) {
      const y = ground(o);
      pivot.position.y = y;
      const full = o.state === 'full';
      const filling = s.garden?.canFill ?? 0;
      water.visible = full || filling > 0;
      // (The filler mouth is 5 up; filling, the water climbs to it over the rules' fill time.)
      const k = full ? 1 : Math.min(1, filling / GARDEN_THINGS.can.fillSec);
      water.position.set(0, (2 + 3.1 * k) * RU, 0);
      water.scale.setScalar(full ? 1 : 0.6 + 0.4 * k);
      // (GF step C: full, the level line stands at the pours left, a third of the way up for each.)
      const most = GARDEN_THINGS.can.pours;
      const left = full ? canPours(s, o) : 0;
      line.position.y = (0.75 + 2.75 * (full ? left / most : k)) * RU;
      dots.forEach((d, i) => {
        d.visible = i % marks < left;
      });
      // Pouring: tipped forward, then righted, the drops falling from the rose to the ground under it.
      const since = time - pouredAt;
      const pouring = since >= 0 && since < POUR_SEC;
      // Empty and held over something (GF step C): tipped a little less, two quick shakes along its spout, no water.
      const dry = time - driedAt;
      const drying = !pouring && dry >= 0 && dry < DRY_SEC;
      const shake = drying && dry > 0.2 && dry < 0.8 ? 0.16 * Math.sin(((dry - 0.2) / 0.6) * Math.PI * 4) : 0;
      const lean = pouring ? TIP * Math.min(1, since / 0.25, (POUR_SEC - since) / 0.3) : drying ? TIP * 0.8 * Math.min(1, dry / 0.2, (DRY_SEC - dry) / 0.2) + shake : 0;
      pivot.rotation.z = -lean;
      pivot.updateMatrixWorld(true);
      rose.copy(ROSE).multiplyScalar(RU).applyMatrix4(tilt.matrix).applyMatrix4(pivot.matrix);
      drops.forEach((d, i) => {
        const t = ((since * 1.6 + i / drops.length) % 1 + 1) % 1;
        d.visible = pouring && since > 0.2 && since < POUR_SEC - 0.15;
        if (!d.visible) return;
        d.position.set(rose.x + 0.25 * RU * Math.sin(i * 2.3), rose.y + (y - rose.y) * t * t, rose.z + 0.25 * RU * Math.cos(i * 2.3));
      });
      self.top = body.look.top + y;
    },
    dispose() {
      body.material.dispose();
      waterMat.dispose();
      lineMat.dispose();
      line.geometry.dispose();
      markRing.dispose();
      markDot.dispose();
      markRingMat.dispose();
      markDotMat.dispose();
      water.geometry.dispose();
      dropGeo.dispose();
      dropMat.dispose();
    },
  };
  return self;
};

/** GF: how far the gate's leaf swings open (into the Garden, as the scenery's gate stood). */
const GATE_SWING = -Math.PI * 0.47;

/**
 * GF: the gate in the fence's gap: its leaf on its hinge post, open (swung back into the Garden), shut, or locked (shut,
 * with a brass padlock on a latch up high, above the leaf's top rail, out of a critter's reach). It swings to its state.
 */
const gate = (): Thing3D => {
  const group = new Group();
  const hinge = new Group();
  hinge.position.set(GATE_LEAF.hingeX * RU, 0, GATE_LEAF.hingeZ * RU);
  group.add(hinge);
  const leaf = gateLeaf();
  leaf.scale.setScalar(RU);
  hinge.add(leaf);
  // The latch: an iron staple rising from the leaf's free end above its top, and the padlock hung on it.
  const iron = new MeshStandardMaterial({ color: '#4a433d', roughness: 0.55, metalness: 0.3 });
  const brass = new MeshStandardMaterial({ color: '#d6b35a', roughness: 0.35, metalness: 0.4 });
  const latchX = (GATE_LEAF.wide - 0.9) * RU;
  const latchTop = (FENCE.high + 1.8) * RU;
  const latch = new Mesh(new BoxGeometry(0.4 * RU, latchTop - GATE_LEAF.rail * RU, 0.4 * RU), iron);
  latch.position.set(latchX, (GATE_LEAF.rail * RU + latchTop) / 2, 1.0 * RU);
  latch.castShadow = true;
  hinge.add(latch);
  const lock = new Group();
  lock.position.set(latchX, latchTop - 1.2 * RU, 1.6 * RU);
  const lockBody = new Mesh(new BoxGeometry(2.0 * RU, 1.7 * RU, 0.8 * RU), brass);
  lockBody.position.y = -0.7 * RU;
  const shackle = new Mesh(new TorusGeometry(0.62 * RU, 0.17 * RU, 6, 14, Math.PI), iron);
  shackle.position.y = 0.1 * RU;
  const keyhole = new Mesh(new SphereGeometry(0.2 * RU, 6, 4), iron);
  keyhole.position.set(0, -0.8 * RU, 0.41 * RU);
  for (const m of [lockBody, shackle, keyhole]) {
    m.castShadow = true;
    lock.add(m);
  }
  hinge.add(lock);
  let swing = NaN;
  let last = NaN;
  const self: Thing3D = {
    group,
    top: (FENCE.high + 2.2) * RU,
    half: (FENCE.gate.wide / 2) * RU,
    update(_s, o, time) {
      const want = o.state === 'open' ? GATE_SWING : 0;
      const dt = Number.isFinite(last) ? Math.min(0.1, Math.max(0, time - last)) : 0;
      last = time;
      swing = Number.isNaN(swing) ? want : swing + (want - swing) * Math.min(1, dt * 5);
      hinge.rotation.y = swing;
      lock.visible = o.state === 'locked';
    },
    dispose() {
      iron.dispose();
      brass.dispose();
      latch.geometry.dispose();
      lockBody.geometry.dispose();
      shackle.geometry.dispose();
      keyhole.geometry.dispose();
    },
  };
  return self;
};

/** Where in the basket the things in it lie (room units round its middle), and how they lie. */
const IN_BASKET: readonly [number, number][] = [[-1.1, -0.6], [1.0, -0.4], [-0.2, 1.1], [0.6, 0.3]];

/** GF step C: the kinds the basket draws in itself (as instances); anything else in it room3d.ts draws small, nestled in. */
export const BASKET_DRAWS: ReadonlySet<string> = new Set(['tomato', 'bloom', 'seedhead', 'seed', 'egg']);
/**
 * GF step C (notes 9, 11): where the `i`th thing in the open basket lies, from the basket's drawn foot (units): a little
 * aside on its raised floor, so it shows over the rim.
 */
export function basketNest(basketThing: Thing, i: number): { dx: number; dz: number; y: number } {
  const spot = IN_BASKET[Math.max(0, i) % IN_BASKET.length]!;
  return { dx: spot[0] * RU, dz: spot[1] * RU, y: ground(basketThing) + (BASKET_FLOOR + 0.1) * RU };
}
/** The ground's height under a thing (units), as the Garden's shapes stand on it. */
export const groundUnder = (o: Thing): number => ground(o);

/** The basket, with what is in it lying on its floor (instances of their own looks). */
const basket = (): Thing3D => {
  const group = new Group();
  const body = ownMesh('basket', () => {
    const g = atOrigin(basketShape());
    g.rotation.y = 0;
    return g;
  }, 0.92);
  group.add(body.mesh);
  const self: Thing3D = {
    group,
    top: body.look.top,
    half: body.look.half * 0.8,
    update(s, o) {
      const y = ground(o);
      body.mesh.position.y = y;
      const things = s.garden?.basket ?? [];
      things.forEach((id, i) => {
        const t = s.objects.find((x) => x.id === id);
        const spot = IN_BASKET[i % IN_BASKET.length]!;
        if (!t) return;
        const p = group.position;
        const fx = p.x + spot[0] * RU;
        const fz = p.z + spot[1] * RU;
        const fy = p.y + y + (BASKET_FLOOR + 0.1) * RU;
        if (t.kind === 'tomato') {
          const r = ripeness(t);
          put(group.parent, `tomato/${r}`, () => produce('tomato', r === 'unripe' ? 'green' : r), at(fx, fy, fz, turnOf(id), r === 'rotten' ? 0.9 * ROTTEN_SIZE : 0.9));
        } else if (t.kind === 'bloom') put(group.parent, 'picked/bloom', () => produce('dayflower', 'picked'), at(fx, fy, fz, turnOf(id) * 0.2, 0.8));
        else if (t.kind === 'seedhead') put(group.parent, 'picked/seedbag', () => produce('seedbag', 'full'), at(fx, fy, fz, turnOf(id), 0.6));
        else if (t.kind === 'seed') put(group.parent, `seed/${t.life?.of ?? 'dayflower'}`, () => carried('seed'), at(fx, fy + 0.2 * RU, fz, turnOf(id), 1.2));
        else if (t.kind === 'egg') put(group.parent, 'egg/shufflebug', () => animal('bugegg'), at(fx, fy, fz, turnOf(id), 0.9));
      });
      self.top = body.look.top + y;
    },
    dispose() {
      body.material.dispose();
    },
  };
  return self;
};

/** A pot: empty soil, or a picked dayflower or (HT slice 2) a picked rose standing in it. */
const pot = (): Thing3D => {
  const group = new Group();
  const body = ownMesh('pot', () => potShape(), 0.9);
  group.add(body.mesh);
  const self: Thing3D & { lift: number } = {
    group,
    top: body.look.top,
    half: body.look.half,
    lift: 0,
    update(_s, o) {
      // (On the potting bench's top while it stands at the bench, as the mock-up has them.)
      const onBench = inRect(BENCH, o.x, o.z ?? 0);
      const y = onBench ? BENCH.y * RU : ground(o);
      self.lift = onBench ? y : 0;
      body.mesh.position.y = onBench ? 0 : y;
      group.position.y += onBench ? y : 0;
      const flower = o.state === 'flower';
      // (HT slice 2: a picked rose put in it, standing in its soil; it keeps there.)
      const rose = o.state === 'rose';
      const p = group.position;
      const soilY = p.y + (onBench ? 0 : y) + POT_SOIL * RU;
      if (flower) put(group.parent, 'picked/bloom', () => produce('dayflower', 'picked'), at(p.x, soilY, p.z, 0, 1));
      if (rose) put(group.parent, 'picked/rose', () => produce('rose', 'picked', 0), at(p.x, soilY - 0.2 * RU, p.z, 0, 1));
      self.top = body.look.top + (onBench ? 0 : y) + (flower || rose ? 6 * RU : 0);
    },
    dispose() {
      body.material.dispose();
    },
  };
  return self;
};

// ---------- HT slice 2: the sweet melon, the apples, the rose bush and the rose ----------

/** How far through its phase a plant is, 0 to 1 (a phase that lasts for ever: 0). */
function throughOf(o: Thing, kind: RulesPlant): number {
  const l = o.life;
  const ph = kind.phases.find((p) => p.id === (l?.phase ?? o.state));
  return ph && ph.sec > 0 && l ? Math.min(1, l.sec / ph.sec) : 0;
}
/** How far through its first (unripe) phase a fruit is, 0 to 1. */
function unripeThrough(o: Thing, kind: RulesPlant): number {
  const sec = kind.fruit?.phases[0]?.sec ?? 1;
  return o.life ? Math.min(1, o.life.sec / Math.max(1, sec)) : 1;
}
const shade = new Color();
/** A look drawn darker (lightness, never a new colour): `k` of its own. */
const darker = (k: number): Color => shade.setRGB(k, k, k);

/** A planted seed of a kind with no seed look of its own: the tomato's (a seed in a little mound of its bed's soil). */
const plantedSeed = (): Object3D => livePlant('tomato', 'seed');

/** The melon's vine: a seed, then a sprout growing into the vine, which it stays (its melon is a thing of its own). */
const melonVine = instanced((self, _s, o, time) => {
  const g = self.group;
  const y = ground(o);
  const phase = o.life?.phase ?? o.state;
  const through = throughOf(o, MELON);
  const seedNow = phase === 'seed';
  const size = seedNow ? 1 : phase === 'sprout' ? 0.35 + 0.35 * through : phase === 'vine' ? 0.85 + 0.15 * through : 1;
  const l = put(g.parent, seedNow ? 'tomato/seed' : 'melon/vine', seedNow ? plantedSeed : () => mockPlant('melon', 'vine'), perked(at(g.position.x, g.position.y + y, g.position.z, turnOf(o.id) * 0.3, size), perkOf(o.id, time)));
  self.top = l.top * size + y;
  self.half = Math.min(2, l.half * size * 0.7);
  wetSoil(g.parent, g.position, o, y);
});

/** The melon's look now: small and hard, big and whole, cracked into wedges (as many whole as eats left), past it. */
function melonLook(o: Thing): { key: string; build: () => Object3D; size: number; tint?: Color } {
  const phase = o.life?.phase ?? o.state;
  const left = Math.max(0, Math.min(3, Math.round(o.life?.left ?? 3))) as 0 | 1 | 2 | 3;
  // Unripe: the whole melon small (it swells as it goes), faceted, matte and darker.
  if (phase === 'unripe') return { key: 'melon/small/unripe', build: () => sweetMelon('whole'), size: 0.42 + 0.18 * unripeThrough(o, MELON), tint: darker(0.82) };
  if (phase === 'ripe') return { key: 'melon/whole/ripe', build: () => sweetMelon('whole'), size: 1 };
  if (phase === 'cracked') return { key: `melon/${left}/ripe`, build: () => sweetMelon(left), size: 1 };
  // Overripe as the tomato: slumped, dull, darker, flies over it. Rotten: smaller still and darker.
  const past = (): Object3D => {
    const g = new Group();
    const m = sweetMelon(left);
    m.scale.y = 0.78;
    g.add(m);
    const p = new Parts();
    flies(p, 0, 2.6, 0, 2.2);
    g.add(wrap(p.group()));
    return g;
  };
  if (phase === 'overripe') return { key: `melon/${left}/overripe`, build: past, size: 1, tint: darker(0.68) };
  return { key: `melon/${left}/rotten`, build: past, size: ROTTEN_SIZE, tint: darker(0.5) };
}

/** A sweet melon: on the ground by its vine, picked, carried or cracked open where it landed. */
const melonFruit = instanced((self, _s, o) => {
  const g = self.group;
  const m = melonLook(o);
  const y = ground(o);
  const l = put(g.parent, m.key, m.build, at(g.position.x, g.position.y + y, g.position.z, turnOf(o.id), m.size), m.tint);
  self.lift = 0;
  self.top = l.top * m.size + y;
  self.half = Math.max(0.4, l.half * m.size * 0.8);
});

/**
 * The apple tree's spots, as drawn (room units round its foot): the rules' own (`APPLE_SLOTS`). A high one that falls
 * inside the crown is drawn out on the crown's surface in the same direction (the crown is about `APPLE_TREE.canopy`
 * round `canopyY`), so it shows; the low ones, under the crown, hang where the rules have them, on a stalk up into it.
 */
const CROWN_UP = 0.9;
const APPLE_DRAWN = APPLE_SLOTS.map((slot) => {
  const cy = APPLE_TREE.canopyY;
  const rx = APPLE_TREE.canopy;
  const ry = APPLE_TREE.canopy * CROWN_UP;
  const n = Math.hypot(slot.dx / rx, (slot.up - cy) / ry, slot.dz / rx);
  const low = slot.up <= (APPLE.fruit?.reachUp ?? 0);
  if (low || n >= 1 || n === 0) return { dx: slot.dx, dz: slot.dz, up: slot.up, low };
  const k = 1.03 / n;
  return { dx: slot.dx * k, dz: slot.dz * k, up: cy + (slot.up - cy) * k, low };
});
/** How high the crown's underside is this far out from the trunk (room units). */
function crownUnder(d: number): number {
  const rx = APPLE_TREE.canopy;
  return APPLE_TREE.canopyY - APPLE_TREE.canopy * CROWN_UP * Math.sqrt(Math.max(0, 1 - (d / rx) ** 2));
}
/** An apple's middle is this far over its foot (room units): the rules' `up` is its middle. */
const APPLE_MID = 1.4;
/** How long a falling apple takes to reach the ground (seconds): a short drop. */
const FALL_SEC = 0.45;
/** Each apple on the tree, where it was last drawn (units, its foot, and aside from its rules spot): a fall starts there. */
const onTree = new Map<number, { y: number; ax: number; az: number }>();
/** Apples falling now: from where, and when they let go (page seconds). */
const falling = new Map<number, { y: number; ax: number; az: number; at: number }>();
/** The rules said this apple fell from its tree (garden.log): it drops from where it hung. */
function noteFall(id: number, time: number): void {
  const from = onTree.get(id);
  if (from) falling.set(id, { ...from, at: time });
  onTree.delete(id);
}
function stalkShape(): Object3D {
  const geo = new BoxGeometry(0.18 * RU, 1, 0.18 * RU);
  geo.translate(0, 0.5, 0);
  return new Mesh(geo, new MeshStandardMaterial({ color: '#5e4630' }));
}
const stalkAt = new Matrix4();

/** An apple's ripeness as its look. */
function appleState(o: Thing): 'unripe' | 'ripe' | 'overripe' | 'rotten' {
  return ripeness(o);
}

/**
 * An apple: on its tree at its spot (its stalk up into the crown when it hangs low), or fallen and lying where it landed,
 * or carried. Ripeness by size, gloss and lightness as well as colour (mock3d/ht-shapes.ts `apple`): unripe small,
 * faceted, matte and dark, swelling as it goes; ripe full, smooth, glossy and light; overripe slumped, split, dull, dark,
 * with flies; rotten the overripe one smaller and darker still.
 */
const appleFruit = instanced((self, s, o, time) => {
  const g = self.group;
  const st = appleState(o);
  const slot = o.life?.slot;
  const spot = slot !== undefined ? APPLE_DRAWN[slot] : undefined;
  const tree = spot ? s.objects.find((t) => t.id === o.life?.stem) : undefined;
  const size = st === 'unripe' ? 0.8 + 0.25 * unripeThrough(o, APPLE) : st === 'rotten' ? ROTTEN_SIZE : 1;
  const tint = st === 'rotten' ? darker(0.62) : undefined;
  const look = st === 'rotten' ? 'overripe' : st;
  const p = g.position;
  if (spot && tree) {
    // (Drawn from the tree's own foot, so the apple sits where the tree has it, whatever the ease of its own spot.)
    const ax = (tree.x + spot.dx - o.x) * RU;
    const az = ((tree.z ?? 0) + spot.dz - (o.z ?? 0)) * RU;
    const foot = ground(tree) + (spot.up - APPLE_MID * size) * RU;
    const l = put(g.parent, `apple/tree/${look}`, () => appleShape(look, 'tree'), at(p.x + ax, p.y + foot, p.z + az, turnOf(o.id), size), tint);
    if (spot.low) {
      // Its stalk, from its top up into the crown's underside.
      const from = foot + l.top * size;
      const to = ground(tree) + (crownUnder(Math.hypot(spot.dx, spot.dz)) + 1) * RU;
      if (to > from) {
        stalkAt.makeScale(1, to - from, 1).setPosition(p.x + ax, p.y + from, p.z + az);
        put(g.parent, 'apple/stalk', stalkShape, stalkAt);
      }
    }
    onTree.set(o.id, { y: foot, ax, az });
    falling.delete(o.id);
    self.aside = { x: ax, z: az };
    self.lift = foot;
    self.top = l.top * size;
    self.half = Math.max(0.35, l.half * size * 1.2);
    return;
  }
  onTree.delete(o.id);
  // Fallen: a short drop from where it hung, quicker as it goes, onto the ground where the rules have it now.
  const y = ground(o);
  const f = falling.get(o.id);
  const held = s.youHold === o.id || s.critters.some((c) => c.pet.holding === o.id);
  let fy = y;
  let ax = 0;
  let az = 0;
  if (f && !held) {
    const t = (time - f.at) / FALL_SEC;
    if (t >= 0 && t < 1) {
      fy = f.y + (y - f.y) * t * t;
      ax = f.ax * (1 - t);
      az = f.az * (1 - t);
    } else falling.delete(o.id);
  } else if (f) falling.delete(o.id);
  const l = put(g.parent, `apple/ground/${look}`, () => appleShape(look, 'ground'), at(p.x + ax, p.y + fy, p.z + az, turnOf(o.id), size), tint);
  self.aside = undefined;
  self.lift = 0;
  self.top = l.top * size + y;
  self.half = Math.max(0.35, l.half * size);
});

/**
 * The apple tree is the Garden scenery's own (mock3d/garden.ts, bare on the game's page: its apples are the rules', drawn
 * above). As a thing it draws nothing more and is tapped at its trunk.
 */
const appleTree = (): Thing3D => ({ group: new Group(), top: 20 * RU, half: 3 * RU, update() {}, dispose() {} });

/** The rose bush: a seed, in bud, or in bloom with its one rose (the rose is a thing of its own, drawn in the bush's look). */
const roseBush = instanced((self, s, o, time) => {
  const g = self.group;
  const y = ground(o);
  const phase = o.life?.phase ?? o.state;
  const hanging = s.objects.some((r) => r.present && r.kind === 'rose' && r.life?.stem === o.id);
  const look = phase === 'seed' ? 'seed' : phase === 'bloom' && hanging ? 'one' : 'buds';
  const size = look === 'seed' ? 1 : 0.85 + 0.15 * (phase === 'buds' ? throughOf(o, ROSE_BUSH) : 1);
  const l = put(g.parent, `rosebush/${look}`, look === 'seed' ? plantedSeed : () => mockPlant('rosebush', look), perked(at(g.position.x, g.position.y + y, g.position.z, 0, size), perkOf(o.id, time)));
  self.top = l.top * size + y;
  self.half = Math.min(2, l.half * size * 0.7);
  wetSoil(g.parent, g.position, o, y);
});
/** Where the bush's one rose opens (room units over its foot): its first cane's tip (mock3d/plants.ts `roseBush`). */
const ROSE_TIP = { x: 2.45, y: 13, z: 0.5 } as const;

/** A fresh picked rose standing on its stem; wilted, it leans over and goes darker and dull. */
function roseLook(o: Thing): { key: string; build: () => Object3D; tint?: Color } {
  if (o.state !== 'wilted') return { key: 'picked/rose', build: () => produce('rose', 'picked', 0) };
  return {
    key: 'rose/wilted',
    build: () => {
      const r = produce('rose', 'picked', 0);
      const inner = r.children[0];
      if (inner) {
        inner.rotation.z = 0.95;
        inner.scale.multiplyScalar(0.9);
      }
      return r;
    },
    tint: darker(0.6),
  };
}

/** The rose: on its bush (drawn by the bush's look, tapped at its bloom), picked, carried, wilting. */
const roseThing = instanced((self, s, o) => {
  const g = self.group;
  const bush = o.life?.stem !== undefined ? s.objects.find((b) => b.id === o.life?.stem) : undefined;
  if (bush) {
    self.aside = { x: (bush.x + ROSE_TIP.x - o.x) * RU, z: ((bush.z ?? 0) + ROSE_TIP.z - (o.z ?? 0)) * RU };
    self.lift = ground(bush) + (ROSE_TIP.y - 1) * RU;
    self.top = 2 * RU;
    self.half = 0.6;
    return;
  }
  const r = roseLook(o);
  const y = ground(o);
  const l = put(g.parent, r.key, r.build, at(g.position.x, g.position.y + y, g.position.z, turnOf(o.id) * 0.2, 1), r.tint);
  self.aside = undefined;
  self.lift = 0;
  self.top = l.top + y;
  self.half = Math.max(0.35, l.half);
});

// ---------- HT slice 3: corn, the brassica, the datulip ----------

/** Each tall or young corn stalk as last drawn (units, in the room's space): its foot, how tall, how wide its leaves reach. */
const stalksAt = new Map<number, { x: number; y: number; z: number; top: number; r: number }>();
/** Stalks faded out of the way, until when (page ms): held a moment, as the tree's crown is, so they don't flicker. */
const fadedUntil = new Map<number, number>();
/** How see-through a faded stalk is drawn (percent): enough to see a critter through it, still plainly corn. */
const STALK_SEE = 35;
const FADE_HOLD_MS = 2000;
const camAt = new Vector3();
/**
 * The tall corn fades when it stands between the camera and a critter (or the selected thing, or the one in the hand), as
 * the tree's crown does (room3d.ts `look`). `keep` is in the room's space, as the stalks are drawn.
 */
export function fadeGarden(camera: Camera, keep: readonly Vector3[], room: Object3D): void {
  if (stalksAt.size === 0) return;
  camera.getWorldPosition(camAt);
  room.worldToLocal(camAt);
  const now = performance.now();
  for (const [id, st] of stalksAt) {
    for (const p of keep) {
      const dx = camAt.x - p.x;
      const dz = camAt.z - p.z;
      const dd = dx * dx + dz * dz;
      if (dd < 1e-6) continue;
      // (The point on the line from the critter to the camera nearest the stalk's upright, over the ground.)
      const t = Math.max(0, Math.min(1, ((st.x - p.x) * dx + (st.z - p.z) * dz) / dd));
      if (t < 0.02) continue;
      const y = p.y + (camAt.y - p.y) * t;
      if (y < st.y || y > st.y + st.top) continue;
      if (Math.hypot(p.x + dx * t - st.x, p.z + dz * t - st.z) > st.r) continue;
      fadedUntil.set(id, now + FADE_HOLD_MS);
      break;
    }
  }
}
const fadedNow = (id: number): boolean => (fadedUntil.get(id) ?? 0) > performance.now();
const faded = (key: string, id: number | undefined): string => (id !== undefined && fadedNow(id) ? `${key}~a${STALK_SEE}` : key);

/** A corn stalk: a seed, a sprout, a young stalk growing toward the tall one, then tall (its cobs are things of their own). */
const cornStalk = instanced((self, _s, o, time) => {
  const g = self.group;
  const y = ground(o);
  const phase = o.life?.phase ?? o.state;
  const through = throughOf(o, CORN);
  const name = phase === 'seed' ? 'seed' : phase === 'sprout' ? 'sprout' : phase === 'stalk' ? 'young' : 'tall';
  const size = name === 'seed' ? 1 : name === 'sprout' ? 0.8 + 0.4 * through : name === 'young' ? 0.85 + 0.35 * through : 1;
  const key = name === 'seed' ? 'tomato/seed' : `corn/${name}`;
  const l = put(g.parent, faded(key, o.id), name === 'seed' ? plantedSeed : () => mockPlant('corn', name), perked(at(g.position.x, g.position.y + y, g.position.z, turnOf(o.id), size), perkOf(o.id, time)));
  // (Only what stands tall enough to hide a critter fades.)
  if (name === 'tall' || name === 'young') stalksAt.set(o.id, { x: g.position.x, y: g.position.y + y, z: g.position.z, top: l.top * size, r: 3 * RU * size });
  else stalksAt.delete(o.id);
  self.top = l.top * size + y;
  self.half = Math.min(1.6, l.half * size * 0.5);
  wetSoil(g.parent, g.position, o, y);
});

/** Bites left on a cob, 4 (whole) to 1. */
const cobLeft = (o: Thing): 0 | 1 | 2 | 3 | 4 => Math.max(0, Math.min(4, Math.round(o.life?.left ?? 4))) as 0 | 1 | 2 | 3 | 4;
/** How far a cob on its stalk leans out from upright (radians). */
const COB_LEAN = 0.4;
/** A cob as it hangs on its stalk: upright, its tip up, leaning out along +x, its middle at the origin. */
function hungCob(left: 0 | 1 | 2 | 3 | 4): Object3D {
  const g = new Group();
  const c = cornCob(left);
  const th = Math.PI / 2 - COB_LEAN;
  c.rotation.z = th;
  // (cornCob lies along x, its middle 1 up: turned, that middle is put back on the origin.)
  c.position.set(Math.sin(th) * RU, -Math.cos(th) * RU, 0);
  g.add(c);
  return g;
}
/** How long before a loose cob is gone it starts to fade (seconds), and how see-through it gets, step by step. */
const COB_FADE_SEC = 60;
function cobGoing(o: Thing): string {
  const gone = CORN.fruit?.goneSec ?? 0;
  const rest = gone - (o.life?.more ?? 0);
  if (!gone || rest >= COB_FADE_SEC) return '';
  return rest < COB_FADE_SEC / 3 ? '~a30' : rest < (COB_FADE_SEC * 2) / 3 ? '~a55' : '~a80';
}

/** A corn cob: on its stalk at its spot, picked and carried, or loose on the ground (fading out before it is gone). */
const cobThing = instanced((self, s, o) => {
  const g = self.group;
  const left = cobLeft(o);
  const p = g.position;
  const slot = o.life?.slot;
  const spot = slot !== undefined ? CORN_SLOTS[slot] : undefined;
  const stalk = spot ? s.objects.find((t) => t.id === o.life?.stem) : undefined;
  if (spot && stalk) {
    const ax = (stalk.x + spot.dx - o.x) * RU;
    const az = ((stalk.z ?? 0) + spot.dz - (o.z ?? 0)) * RU;
    const mid = ground(stalk) + spot.up * RU;
    // (Turned so it leans out away from the stalk, on the side the rules hang it.)
    const turn = Math.atan2(-spot.dz, spot.dx);
    put(g.parent, faded(`cob/hung/${left}`, stalk.id), () => hungCob(left), at(p.x + ax, p.y + mid, p.z + az, turn, 1));
    self.aside = { x: ax, z: az };
    self.lift = mid - 3 * RU;
    self.top = 6 * RU;
    self.half = 1.2 * RU;
    return;
  }
  const y = ground(o);
  const held = s.youHold === o.id || s.critters.some((c) => c.pet.holding === o.id);
  const going = held || s.garden?.basket.includes(o.id) ? '' : cobGoing(o);
  const l = put(g.parent, `cob/${left}${going}`, () => cornCob(left), at(p.x, p.y + y, p.z, turnOf(o.id), 1));
  self.aside = undefined;
  self.lift = 0;
  self.top = l.top + y;
  self.half = Math.max(0.4, l.half * 0.7);
});

/** Brassicas whose head was seen hanging on them: back in leaf without it, it was taken (drawn cut) until it flowers. */
/** Where a brassica's head sits on it (room units over its foot): on its stalk, among its small inner leaves. */
const HEAD_ON = 2.9;

/** A brassica: a seed, a sprout, in leaf (its leaves as many as the rules have), cut, or in flower with its flowers left. */
const brassicaPlant = instanced((self, s, o, time) => {
  const g = self.group;
  const y = ground(o);
  const phase = o.life?.phase ?? o.state;
  const through = throughOf(o, BRASSICA);
  const leaves = Math.max(0, Math.min(6, Math.round(o.life?.leaves ?? 0)));
  const head = s.objects.some((h) => h.present && h.kind === 'brassicahead' && h.life?.stem === o.id);
  let stage: string;
  let size = 1;
  if (phase === 'seed') stage = 'seed';
  else if (phase === 'sprout') {
    // (A sprout has no leaves to eat: drawn a small rosette, growing.)
    stage = 'leaves:6:0';
    size = 0.3 + 0.3 * through;
  } else if (phase === 'flowering') stage = `flowering:${leaves}:${Math.max(0, Math.min(4, Math.round(o.life?.flowers ?? 0)))}`;
  else {
    // (HT slice 4: the cut stump is the rules' own, `Life.cut`, kept until its next head, so it stays after a reload.)
    stage = `${!head && o.life?.cut ? 'cut' : 'leaves'}:${leaves}:0`;
    if (phase === 'leaves') size = 0.8 + 0.2 * through;
  }
  const key = stage === 'seed' ? 'tomato/seed' : `brassica/${stage}`;
  const l = put(g.parent, key, stage === 'seed' ? plantedSeed : () => mockPlant('brassica', stage), perked(at(g.position.x, g.position.y + y, g.position.z, turnOf(o.id), size), perkOf(o.id, time)));
  self.top = l.top * size + y;
  self.half = Math.min(2, l.half * size * 0.7);
  wetSoil(g.parent, g.position, o, y);
});

/** A brassica's head: on its plant (its own look, on the plant's stalk), or picked, carried, set down. */
const brassicaHeadThing = instanced((self, s, o) => {
  const g = self.group;
  const p = g.position;
  const plant = o.life?.stem !== undefined ? s.objects.find((b) => b.id === o.life?.stem) : undefined;
  if (plant) {
    const ax = (plant.x - o.x) * RU;
    const az = ((plant.z ?? 0) - (o.z ?? 0)) * RU;
    const foot = ground(plant) + HEAD_ON * RU;
    const l = put(g.parent, 'brassica/head', () => brassicaHead(), at(p.x + ax, p.y + foot, p.z + az, turnOf(o.id), 1));
    self.aside = { x: ax, z: az };
    self.lift = foot;
    self.top = l.top;
    self.half = Math.max(0.4, l.half);
    return;
  }
  const y = ground(o);
  const l = put(g.parent, 'brassica/head', () => brassicaHead(), at(p.x, p.y + y, p.z, turnOf(o.id), 1));
  self.aside = undefined;
  self.lift = 0;
  self.top = l.top + y;
  self.half = Math.max(0.4, l.half);
});

/** The open datura without its trumpet (`glow` false), or only its trumpet (true): the trumpet is the datura's own material. */
function daturaPart(glow: boolean): Object3D {
  const g = mockPlant('datulip', 'datura');
  const out: Object3D[] = [];
  g.traverse((o) => {
    const m = o as Mesh;
    if (m.isMesh && (m.material === daturaMat) !== glow) out.push(m);
  });
  for (const m of out) m.parent?.remove(m);
  return g;
}

/**
 * The datura's trumpets, all in one draw, glowing faintly at night by lightness (the shape's `daturaMat` at night: a cool
 * pale emissive), so the open flower reads in the dark. The rules say when it's night.
 */
function trumpetGlow(parent: Object3D | null, m: Matrix4, night: boolean): void {
  if (!parent) return;
  const p = ownPool('datulip/trumpet', () => ({
    geo: look('datulip/trumpet', () => daturaPart(true)).geo,
    material: new MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.55, side: DoubleSide, emissive: daturaMat.emissive.clone(), emissiveIntensity: 0 }),
  }));
  (p.mesh.material as MeshStandardMaterial).emissiveIntensity = night ? DATURA_NIGHT_GLOW : 0;
  addTo(p, parent, m);
}
/** The datura's glow at night (mock3d/plants.ts's night hook for `daturaMat`). */
const DATURA_NIGHT_GLOW = 0.45;

/** The datulip's flower as it changes over at dusk and dawn (seconds): the old one shrinks, the new one grows in. */
const DATULIP_TURN_SEC = 1.2;
const datulipOpen = new Map<number, { open: boolean; at: number }>();

/**
 * The datulip: a seed, a sprout, a stalk with its bud, then grown: by day the closed tulip, at night (the rules'
 * `nightNow`) the pale open trumpet of the datura, changing over at the half (mock3d/ht-shapes.ts `poseDatulip`).
 */
const datulipPlant = instanced((self, s, o, time) => {
  const g = self.group;
  const y = ground(o);
  const phase = o.life?.phase ?? o.state;
  const through = throughOf(o, DATULIP);
  let key: string;
  let build: () => Object3D;
  let size = 1;
  if (phase === 'seed') {
    key = 'tomato/seed';
    build = plantedSeed;
  } else if (phase === 'sprout' || phase === 'bud') {
    key = 'datulip/bud';
    build = () => mockPlant('datulip', 'bud');
    size = phase === 'sprout' ? 0.4 + 0.3 * through : 0.8 + 0.2 * through;
  } else {
    const open = nightNow(s);
    let st = datulipOpen.get(o.id);
    if (!st) datulipOpen.set(o.id, (st = { open, at: -1e9 }));
    else if (st.open !== open) datulipOpen.set(o.id, (st = { open, at: time }));
    const k0 = Math.min(1, Math.max(0, (time - st.at) / DATULIP_TURN_SEC));
    const k = open ? k0 : 1 - k0;
    const datura = k >= 0.5;
    key = datura ? 'datulip/datura-rest' : 'datulip/tulip';
    build = datura ? () => daturaPart(false) : () => mockPlant('datulip', 'tulip');
    size = datura ? 0.8 + 0.2 * (k * 2 - 1) : 1 - 0.2 * Math.min(1, k * 2);
    // HT slice 5: the open trumpet is its own look, drawn with the datura's faint night glow (a baked look keeps none).
    if (datura) trumpetGlow(g.parent, perked(at(g.position.x, g.position.y + y, g.position.z, turnOf(o.id) * 0.3, size), perkOf(o.id, time)), nightNow(s));
  }
  const l = put(g.parent, key, build, perked(at(g.position.x, g.position.y + y, g.position.z, turnOf(o.id) * 0.3, size), perkOf(o.id, time)));
  self.top = l.top * size + y;
  self.half = Math.min(1.6, l.half * size * 0.7);
  wetSoil(g.parent, g.position, o, y);
});

// ---------- HT slice 4: the bees, the warb, the hive, the honey jar, the nest and the feeder ----------

/**
 * A flier's wings as a look of their own, and where they join its body (the shape's `wings` node, in the shape's space):
 * the body is one instanced look without them, the wings another drawn see-through over it, moved by the shape's own
 * pose (`flutterBee`, `blurWarb`) each picture. All the bees are two draws, the warbs two.
 */
const joints = new Map<string, { joint: Matrix4; pose: Object3D; poseWings: Object3D }>();
function flierParts(kind: 'bee' | 'warb'): { joint: Matrix4; pose: Object3D; poseWings: Object3D } {
  let j = joints.get(kind);
  if (!j) {
    const g = kind === 'bee' ? flyingBee() : hoveringWarb();
    g.updateMatrixWorld(true);
    const w = g.getObjectByName('wings')!;
    const joint = new Matrix4().copy(g.matrixWorld).invert().multiply(w.matrixWorld);
    // (A posed copy: the shape's own pose function moves its wings and body, and the page reads them back.)
    j = { joint, pose: g, poseWings: w };
    joints.set(kind, j);
  }
  return j;
}
function flierBody(kind: 'bee' | 'warb'): Object3D {
  const g = kind === 'bee' ? flyingBee() : hoveringWarb();
  const w = g.getObjectByName('wings');
  w?.parent?.remove(w);
  return g;
}
function flierWings(kind: 'bee' | 'warb'): Object3D {
  const w = (kind === 'bee' ? flyingBee() : hoveringWarb()).getObjectByName('wings')!.clone();
  w.position.set(0, 0, 0);
  w.rotation.set(0, 0, 0);
  w.scale.set(1, 1, 1);
  return w;
}
/** The wings drawn see-through, as the shape's clear wings are (a baked look keeps no glass): percent. */
const WING_SEE = { bee: 55, warb: 50 } as const;

/** Each flier as drawn: its height (room units), eased toward the rules', its heading, and when it was last drawn. */
const flown = new Map<number, { up: number; heading: number; x: number; z: number; at: number }>();
const wingM = new Matrix4();
const bodyM = new Matrix4();
const tipM = new Matrix4();

/** How big a flier is drawn: its kind's size for its phase (young is smaller), the rules' own. */
function flierSize(o: Thing, kind: 'bee' | 'warb'): number {
  const k = kind === 'bee' ? BEE : WARB;
  return k.phases.find((p) => p.id === (o.life?.phase ?? 'adult'))?.size ?? 1;
}

/**
 * A spotted bee or the humming warb, flying where the rules have it and at their height (`Life.up`), turned the way it
 * goes: flying, its wings beat (a bee's flutter, the warb's blur); sipping at a flower or the feeder, a bee has landed
 * (wings still), the warb hovers. At home a bee is in the hive (not drawn); the warb sits on its nest, wings folded.
 * Dead, it lies on the ground, darker.
 */
function flier(kind: 'bee' | 'warb'): () => Thing3D {
  return instanced((self, _s, o, time) => {
    const g = self.group;
    const p = g.position;
    const st = o.state;
    const dead = st === 'dead' || o.life?.fadesAt !== undefined;
    let f = flown.get(o.id);
    const goal = dead ? 0 : (o.life?.up ?? 0);
    if (!f || time - f.at > 1) flown.set(o.id, (f = { up: goal, heading: turnOf(o.id), x: p.x, z: p.z, at: time }));
    const dt = Math.max(0, Math.min(0.1, time - f.at));
    f.up += (goal - f.up) * Math.min(1, dt * 6);
    const dx = p.x - f.x;
    const dz = p.z - f.z;
    if (dx * dx + dz * dz > 1e-6) {
      const want = Math.atan2(dx, dz);
      let d = want - f.heading;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      f.heading += d * Math.min(1, dt * 8);
    }
    f.x = p.x;
    f.z = p.z;
    f.at = time;
    // (A bee at home is inside the hive: nothing drawn, and next to nothing to tap.)
    if (kind === 'bee' && (st === 'home' || st === 'asleep') && !dead) {
      self.top = 0.01;
      self.half = 0.01;
      self.lift = 0;
      return;
    }
    const size = flierSize(o, kind);
    const y = dead ? ground(o) : f.up * RU;
    const flying = !dead && (st === 'flying' || (kind === 'warb' && st === 'sipping'));
    const parts = flierParts(kind);
    // (The shape's own pose, read back: the wings' turn and squash, and the warb's small bob.)
    if (kind === 'bee') flutterBee(parts.pose as Group, time, flying, o.id);
    else blurWarb(parts.pose as Group, time, flying, o.id);
    const bob = parts.pose.children[0]?.position.y ?? 0;
    bodyM.copy(at(p.x, p.y + y + bob * size, p.z, f.heading, size));
    if (dead) bodyM.multiply(tipM.makeRotationZ(1.35));
    const l = put(g.parent, `${kind}/body`, () => flierBody(kind), bodyM, dead ? darker(0.55) : undefined);
    if (!dead) {
      parts.poseWings.updateMatrix();
      wingM.copy(bodyM).multiply(parts.joint).multiply(parts.poseWings.matrix.clone().setPosition(0, 0, 0));
      put(g.parent, `${kind}/wings~a${WING_SEE[kind]}`, () => flierWings(kind), wingM);
    }
    self.lift = y;
    self.top = l.top * size;
    self.half = Math.max(0.35, l.half * size);
  });
}

// ---------- HT slice 5: the starflies ----------

/**
 * The starfly's parts as looks: its body without its wings or its tail light (one baked look), one wing (both are drawn
 * from it, the right one mirrored), and where they join (the shape's `wingL` and `light` nodes, units here).
 */
let starParts: { wingAt: Matrix4; lightAt: Matrix4; pose: Group } | null = null;
function starflyParts(): { wingAt: Matrix4; lightAt: Matrix4; pose: Group } {
  if (!starParts) {
    const g = starflyShape();
    g.updateMatrixWorld(true);
    const inv = new Matrix4().copy(g.matrixWorld).invert();
    const wingAt = inv.clone().multiply(g.getObjectByName('wingL')!.matrixWorld);
    const lightAt = inv.clone().multiply(g.getObjectByName('light')!.matrixWorld);
    starParts = { wingAt, lightAt, pose: g };
  }
  return starParts;
}
function starflyBody(): Object3D {
  const g = starflyShape();
  for (const n of ['wingL', 'wingR', 'light']) {
    const o = g.getObjectByName(n);
    o?.parent?.remove(o);
  }
  return g;
}
function starflyWing(): Object3D {
  const w = starflyShape().getObjectByName('wingL')!.clone();
  w.position.set(0, 0, 0);
  w.rotation.set(0, 0, 0);
  // (Left in room units: its joint, `wingAt`, carries the shape's own scale.)
  return w;
}
/** The tail light's ball (the shape's: 0.62 round, longer along the tail), in room units (its joint carries the scale). */
const BULB = { r: 0.62, x: 0.9, y: 0.9, z: 1.35 } as const;
/** How the light swells and fades (the shape's `glowStarfly`: about 4 s round): its size, and the halo's, from 0 to 1. */
const BULB_SWELL = 0.22;
/** The soft halo round a lit tail, a size of its own (the shape's haze is 1.7 across) and how strong at its fullest. */
const HALO = { r: 2.2, opacity: 0.9 } as const;
const STAR_DULL = '#aaa898';
const STAR_LIT = '#eef4ff';
const STAR_GLOW = '#cfe1ff';
const starM = new Matrix4();
const starW = new Matrix4();
const starL = new Matrix4();
const MIRROR_X = new Matrix4().makeScale(-1, 1, 1);
const swellM = new Matrix4();

/**
 * The halo's material: light added round the tail, strongest where the ball faces you and fading to nothing at its rim, so
 * it reads as a soft glow from every side (a sprite's, which can't be instanced).
 */
function softBall(): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ color: STAR_GLOW, transparent: true, opacity: HALO.opacity, depthWrite: false, blending: AdditiveBlending });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'varying float vFace;\nvoid main() {')
      .replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef USE_INSTANCING\nvec3 nV = normalize(normalMatrix * mat3(instanceMatrix) * normal);\n#else\nvec3 nV = normalize(normalMatrix * normal);\n#endif\nvFace = abs(dot(nV, normalize(-mvPosition.xyz)));');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'varying float vFace;\nvoid main() {')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a *= vFace * vFace * vFace;');
  };
  return m;
}

/** How big a starfly is drawn: its kind's size for its phase (young is smaller), the rules' own. */
function starflySize(o: Thing): number {
  return STARFLY.phases.find((p) => p.id === (o.life?.phase ?? 'adult'))?.size ?? 1;
}

/**
 * A starfly where the rules have it, at their height (`Life.up`), turned the way it goes: resting in the tree, still, its
 * wings spread flat and its tail a dull matte bulb (hard to see by day); flying, its wings beat (`flapStarfly`). Lit (the
 * rules' ` lit`, every live one at night), its tail glows blue-white and swells and fades slowly by size, each to its own
 * beat, with a soft halo: the brightest thing in the night. Dead, on the ground on its side, darker. All of them are a
 * body, a wing and a light: three draws by day, four at night.
 */
const starflyThing = instanced((self, _s, o, time) => {
  const g = self.group;
  const p = g.position;
  const dead = o.state === 'dead' || o.life?.fadesAt !== undefined;
  const lit = !dead && o.state.endsWith(' lit');
  const flying = !dead && o.state.startsWith('flying');
  let f = flown.get(o.id);
  const goal = dead ? 0 : (o.life?.up ?? 0);
  if (!f || time - f.at > 1) flown.set(o.id, (f = { up: goal, heading: turnOf(o.id), x: p.x, z: p.z, at: time }));
  const dt = Math.max(0, Math.min(0.1, time - f.at));
  // (Slower than a bee: it drifts.)
  f.up += (goal - f.up) * Math.min(1, dt * 3);
  const dx = p.x - f.x;
  const dz = p.z - f.z;
  if (dx * dx + dz * dz > 1e-6) {
    let d = Math.atan2(dx, dz) - f.heading;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    f.heading += d * Math.min(1, dt * 5);
  }
  f.x = p.x;
  f.z = p.z;
  f.at = time;
  const size = starflySize(o);
  // (Inside the apple tree's crown it would be hidden: there, as the tree's high apples are, it is drawn out on the crown's
  // surface the same way from its middle, resting on the leaves; tapped there.)
  let ax = 0;
  let az = 0;
  let up = f.up;
  if (!dead) {
    const cy = APPLE_TREE.canopyY;
    const rx = APPLE_TREE.canopy;
    const tx = o.x - APPLE_TREE.x;
    const tz = (o.z ?? 0) - APPLE_TREE.z;
    const n = Math.hypot(tx / rx, (up - cy) / (rx * CROWN_UP), tz / rx);
    if (n > 0 && n < 1) {
      const k = 1.03 / n;
      ax = tx * (k - 1) * RU;
      az = tz * (k - 1) * RU;
      up = cy + (up - cy) * k;
    }
  }
  const y = dead ? ground(o) : up * RU;
  self.aside = ax || az ? { x: ax, z: az } : undefined;
  starM.copy(at(p.x + ax, p.y + y, p.z + az, f.heading, size));
  if (dead) starM.multiply(tipM.makeRotationZ(1.35));
  const parts = starflyParts();
  const l = put(g.parent, 'starfly/body', starflyBody, starM, dead ? darker(0.55) : undefined);
  if (!dead) {
    flapStarfly(parts.pose, time, flying, o.id);
    const a = parts.pose.getObjectByName('wingL')!.rotation.z;
    starW.copy(starM).multiply(parts.wingAt).multiply(swellM.makeRotationZ(a));
    put(g.parent, 'starfly/wing~a60', starflyWing, starW);
    // (The right wing is the left one mirrored, beating the other way.)
    starW.copy(starM).multiply(parts.wingAt).multiply(MIRROR_X).multiply(swellM.makeRotationZ(a));
    put(g.parent, 'starfly/wing~a60', starflyWing, starW);
  }
  // The tail light: dull by day; lit, swelling and fading over about 4 s (as `glowStarfly`), its halo with it.
  const k = 0.5 - 0.5 * Math.cos((time / 4) * Math.PI * 2 + o.id * 1.7);
  const swell = lit ? 0.9 + BULB_SWELL * k : 1;
  starL.copy(starM).multiply(parts.lightAt).multiply(swellM.makeScale(BULB.x * swell, BULB.y * swell, BULB.z * swell));
  if (g.parent) {
    const bulb = ownPool(lit ? 'starfly/lit' : 'starfly/dull', () => ({
      geo: new SphereGeometry(BULB.r, 12, 9),
      material: lit ? new MeshStandardMaterial({ color: STAR_LIT, roughness: 0.6, emissive: new Color(STAR_GLOW), emissiveIntensity: 2.0 }) : new MeshStandardMaterial({ color: STAR_DULL, roughness: 0.75 }),
    }));
    addTo(bulb, g.parent, starL, dead ? darker(0.55) : undefined);
    if (lit) {
      const halo = ownPool('starfly/halo', () => ({ geo: new SphereGeometry(HALO.r, 16, 12), material: softBall() }), false);
      halo.mesh.renderOrder = 3;
      starL.copy(starM).multiply(parts.lightAt).multiply(swellM.makeScale(0.45 + 0.9 * k, 0.45 + 0.9 * k, 0.45 + 0.9 * k));
      addTo(halo, g.parent, starL);
    }
  }
  self.lift = y;
  self.top = l.top * size;
  self.half = Math.max(0.35, l.half * size);
});

/** The hive on its stool (its door's height is the rules' `HIVE_DOOR_UP`, where the bees go in). */
const hiveThing = instanced((self, _s, o) => {
  const g = self.group;
  const y = ground(o);
  const l = put(g.parent, 'hive', () => animal('hive'), at(g.position.x, g.position.y + y, g.position.z, 0, 1));
  self.top = l.top + y;
  self.half = l.half * 0.8;
});

/**
 * The honey jar: its honeys (the rules' `garden.jar.honeys`, 0 to `HONEY_JAR.most`) a sixth higher each, clear glass when
 * empty (mock3d/ht-shapes.ts `honeyJar`). Its own meshes, not baked: the glass is see-through. Carried as any thing.
 */
const honeyJarThing = (): Thing3D => {
  const group = new Group();
  const shown = new Map<number, Object3D>();
  return {
    group,
    top: HONEY_JAR.high * RU,
    half: HONEY_JAR.wide * RU,
    update(s) {
      const n = Math.max(0, Math.min(HONEY_JAR.most, Math.round(s.garden?.jar?.honeys ?? 0)));
      if (!shown.has(n)) {
        const j = honeyJar(n);
        group.add(j);
        shown.set(n, j);
      }
      for (const [k, j] of shown) j.visible = k === n;
    },
    dispose() {},
  };
};

/** The feeder's post: the fence's posts are lower than its hook, so it stands on one of its own (dark wood, as theirs). */
const POST_WOOD = '#5b4a3c';
/**
 * The warb feeder on its post by the fence, hung from its hook `FEEDER_SPOT.hook` up: empty (clear), food turning in it
 * (matte lumps), or nectar, its level by the sips left (`level`, in quarters, glossy amber: higher is more). Its own meshes:
 * the bottle is glass.
 */
const feederThing = (): Thing3D => {
  const group = new Group();
  const hook = FEEDER_SPOT.hook;
  const post = new Mesh(new CylinderGeometry(0.55, 0.7, hook + 1.6, 7), new MeshStandardMaterial({ color: POST_WOOD, roughness: 0.9 }));
  post.position.set(-(FEEDER.arm + 0.5) * RU, ((hook + 1.6) / 2) * RU, 0);
  post.scale.setScalar(RU);
  post.castShadow = true;
  group.add(post);
  const shown = new Map<string, Object3D>();
  const self: Thing3D & { lift: number } = {
    group,
    top: (FEEDER.drop + 1.2) * RU,
    half: 2.6 * RU,
    lift: (hook - FEEDER.drop - 0.6) * RU,
    update(s) {
      const fd = s.garden?.feeder;
      const state = fd?.state ?? 'empty';
      const level = state === 'nectar' ? Math.max(1, Math.min(4, Math.round(((fd?.sips ?? 0) / FEEDER_DEF.mostSips) * 4))) : 0;
      const key = `${state}/${level}`;
      if (!shown.has(key)) {
        const f = warbFeeder(state, level / 4);
        f.position.y = hook * RU;
        group.add(f);
        shown.set(key, f);
      }
      for (const [k, f] of shown) f.visible = k === key;
    },
    dispose() {
      post.geometry.dispose();
      (post.material as Material).dispose();
    },
  };
  return self;
};

/**
 * HT slice 4: the warb's nest on top of the apple tree, with the eggs the rules have in it (`garden.nest.eggs`, 0 to 3). Not
 * a thing: room3d.ts calls this each picture with where the rules have it (units here).
 */
export function showNest(parent: Object3D, x: number, y: number, z: number, eggs: number): void {
  const n = Math.max(0, Math.min(3, eggs));
  put(parent, `nest/e${n}`, () => animal('nest', { eggs: n }), at(x, y, z, 0, 1));
}

/**
 * HT slice 2: what happened to living things since the last picture (the rules' `garden.log`, newest last). An apple that
 * fell starts its drop here; room3d.ts takes the rest (a melon cracking). The first look at a room takes nothing as new.
 */
let lastLog: Set<string> | null = null;
export function heardGarden(s: SimState, time: number): LivingHappening[] {
  const log = s.garden?.log ?? [];
  const key = (e: LivingHappening): string => `${e.tick}:${e.id}:${e.what}`;
  const seen = lastLog;
  lastLog = new Set(log.map(key));
  // (The first picture: nothing in the log is new. Keyed, not by tick: a thing done between ticks is logged at the tick
  // already shown.)
  if (seen === null) return [];
  const out = log.filter((e) => !seen.has(key(e)));
  for (const e of out) if (e.kind === 'apple' && e.what === 'fell') noteFall(e.id, time);
  return out;
}

/** The 3D shapes of the Garden's kinds (things3d.ts adds them to its own). */
export const GARDEN_SHAPES: Record<string, () => Thing3D> = {
  tomatoplant: tomatoPlant,
  tomato: tomatoFruit,
  dayflower: dayflowerPlant,
  bloom,
  seedhead,
  seed,
  egg,
  goldfish,
  shufflebug,
  mound,
  can,
  basket,
  pot,
  gate,
  melonvine: melonVine,
  melon: melonFruit,
  appletree: appleTree,
  apple: appleFruit,
  rosebush: roseBush,
  rose: roseThing,
  cornstalk: cornStalk,
  cob: cobThing,
  brassica: brassicaPlant,
  brassicahead: brassicaHeadThing,
  datulip: datulipPlant,
  bee: flier('bee'),
  warb: flier('warb'),
  hive: hiveThing,
  honeyjar: honeyJarThing,
  feeder: feederThing,
  starfly: starflyThing,
};

/** The kinds that are living things or what they give: they stand where the rules put them, never stepped aside. */
export const LIVING_SHAPES = new Set(['tomatoplant', 'tomato', 'dayflower', 'bloom', 'seedhead', 'seed', 'egg', 'goldfish', 'shufflebug', 'melonvine', 'melon', 'appletree', 'apple', 'rosebush', 'rose', 'cornstalk', 'cob', 'brassica', 'brassicahead', 'datulip', 'bee', 'warb', 'hive', 'feeder', 'starfly']);

// ---------- The fishbowl (not a thing: the Hearth's own, its water the rules') ----------

export interface Bowl3D {
  group: Group;
  /** GF: stand it (and its stump) here, units in the room's space; `refused`: a spot it can't land on, drawn sunk and pale. */
  moveTo(x: number, z: number, lifted: number, refused: boolean): void;
  /** Where its middle is, how high its rim, and how big a tap it takes (units here, in the room's space). */
  spot: { x: number; y: number; z: number; r: number; top: number; foot: number };
  update(s: SimState, time: number): void;
  dispose(): void;
}

/** The fishbowl on its stump, at `x`, `z` (units here): its glass, its pebbles, its water at the rules' level, food in it. */
export function buildBowl(x: number, z: number): Bowl3D {
  const whole = new Group();
  whole.position.set(x, 0, z);
  const group = new Group();
  group.position.set(0, FISHBOWL.stand * RU, 0);
  whole.add(group);
  // GF: its stump goes with it (the scenery leaves it out on the game's page).
  const stump = bowlStump(FISHBOWL.stand);
  whole.add(stump);
  const built = emptyBowl();
  group.add(built);
  const waterMat = new MeshStandardMaterial({ color: '#8fc6dc', roughness: 0.1, transparent: true, opacity: 0.34, depthWrite: false });
  const waters = [1, 2].map((level) => {
    const top = waterTop(level);
    const prof = BOWL_INSIDE.filter(([, y]) => y < top).concat([[BOWL_INSIDE.find(([, y]) => y >= top)?.[0] ?? 4.5, top], [0, top]]);
    const m = new Mesh(new LatheGeometry(prof.map(([r, y]) => new Vector2(r * RU * 0.98, y * RU)), 20), waterMat);
    m.renderOrder = 1;
    group.add(m);
    return m;
  });
  // The fish food from the button: a few flakes on the water while it lasts (its shape says the fish is fed).
  const flakeMat = new MeshStandardMaterial({ color: '#d9a35c', roughness: 0.9 });
  const flakeGeo = new OctahedronGeometry(0.4 * RU, 0);
  const flakes = new InstancedMesh(flakeGeo, flakeMat, 8);
  flakes.frustumCulled = false;
  group.add(flakes);
  const spot = { x, y: (FISHBOWL.stand + 4) * RU, z, r: 5.2 * RU, top: (FISHBOWL.stand + 8.6) * RU, foot: FISHBOWL.stand * RU };
  const stumpMats: MeshStandardMaterial[] = [];
  stump.traverse((m) => {
    const mm = (m as Mesh).material as MeshStandardMaterial | undefined;
    if (mm && !stumpMats.includes(mm)) stumpMats.push(mm);
  });
  return {
    group: whole,
    spot,
    moveTo(nx, nz, lifted, refused) {
      whole.position.set(nx, lifted, nz);
      spot.x = nx;
      spot.z = nz;
      spot.y = lifted + (FISHBOWL.stand + 4) * RU;
      spot.foot = lifted + FISHBOWL.stand * RU;
      // (Refused, it shows it can't land there, as a piece does: it goes paler and see-through.)
      for (const m of stumpMats) {
        if (m.transparent !== refused) {
          m.transparent = refused;
          m.needsUpdate = true;
        }
        m.opacity = refused ? 0.45 : 1;
      }
    },
    update(s, time) {
      const g = s.garden;
      const level = g?.bowl.level ?? 1;
      waters[0]!.visible = level < 2;
      waters[1]!.visible = level >= 2;
      const top = waterTop(level);
      const fed = !!g && g.bowl.fedUntil > s.tick;
      const bits = Math.min(8, (fed ? 5 : 0) + Math.min(3, g?.bowl.food.length ?? 0));
      flakes.count = bits;
      for (let i = 0; i < bits; i++) {
        const a = i * 2.1 + time * 0.15;
        const r = 1.2 + (i % 3) * 0.8;
        // (Morsels dropped in sink to the pebbles; the button's flakes float.)
        const sinks = i >= (fed ? 5 : 0);
        m4.compose(v.set(Math.cos(a) * r * RU, (sinks ? 0.7 : top - 0.05) * RU, Math.sin(a) * r * RU), q.setFromAxisAngle(UP, a), sc.set(1, 0.4, 1));
        flakes.setMatrixAt(i, m4);
      }
      flakes.instanceMatrix.needsUpdate = true;
      spot.top = whole.position.y + (FISHBOWL.stand + 8.6) * RU;
    },
    dispose() {
      waterMat.dispose();
      flakeMat.dispose();
      flakeGeo.dispose();
      for (const w of waters) w.geometry.dispose();
      for (const m of stumpMats) m.dispose();
      stump.traverse((m) => (m as Mesh).geometry?.dispose());
    },
  };
}

/** The bowl's spot as a tap target: not a thing in the rules, so it has an id of its own (never a thing's). */
export const BOWL_TARGET = -100;

/** For the page's numbers: how many looks are drawn, and how many instances in all, this picture. */
export function gardenDraws(): { looks: number; instances: number } {
  let looksN = 0;
  let inst = 0;
  for (const p of pools.values()) {
    if (p.n > 0 && p.mesh.parent) {
      looksN += 1;
      inst += p.n;
    }
  }
  return { looks: looksN, instances: inst };
}

/** (Kept for room3d.ts: the bowl's rules spot, so its drawing and its tap line up with where the rules have it.) */
export const BOWL_AT = { x: BOWL.x, z: BOWL.z } as const;
