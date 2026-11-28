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

import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, OctahedronGeometry, Quaternion, Vector2, Vector3 } from 'three';
import type { Material } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SimState } from '../core/index.ts';
import { BOWL, GOLDFISH, LIVING_KINDS, SHUFFLEBUG, TOMATO } from '../core/living/kinds.ts';
import { FISHBOWL } from '../core/hearth.ts';
import { BENCH, inRect } from '../core/garden.ts';
import { PX_PER_UNIT } from '../view/render/stage.ts';
import { BOWL_INSIDE, animal, carried, emptyBowl, fishEgg, flatMound } from '../mock3d/animals.ts';
import { HEAD_UP, livePlant, produce } from '../mock3d/plants.ts';
import { BASKET_FLOOR, POT_SOIL, basket as basketShape, groundY, pot as potShape, wateringCan } from '../mock3d/garden-things.ts';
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
  const l = look(key, build);
  if (!parent) return l;
  let p = pools.get(key);
  if (!p) {
    const material = new MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: roughnessOf(key), metalness: 0, side: DoubleSide, flatShading: key.endsWith('/unripe') });
    const mesh = new InstancedMesh(l.geo, material, POOL_MOST);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // (Its instances are all over the place: the picture never leaves it out as a whole.)
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.name = `garden:${key}`;
    p = { mesh, n: 0 };
    pools.set(key, p);
  }
  if (p.mesh.parent !== parent) parent.add(p.mesh);
  if (p.n >= POOL_MOST) return l;
  p.mesh.setMatrixAt(p.n, at);
  if (tint) p.mesh.setColorAt(p.n, tint);
  else if (p.mesh.instanceColor) p.mesh.setColorAt(p.n, WHITE);
  p.n += 1;
  p.mesh.count = p.n;
  p.mesh.instanceMatrix.needsUpdate = true;
  if (p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true;
  return l;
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
function ripeness(o: Thing): 'unripe' | 'ripe' | 'overripe' {
  const p = o.life?.phase ?? o.state;
  return p === 'ripe' ? 'ripe' : p === 'overripe' ? 'overripe' : 'unripe';
}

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

const tomatoPlant = instanced((self, s, o) => {
  const { kind, look: name, size } = plantLook(s, o);
  const g = self.group;
  const y = ground(o);
  const l = put(g.parent, `${kind}/${name}`, () => livePlant(kind, name), at(g.position.x, g.position.y + y, g.position.z, turnOf(o.id), size));
  self.top = l.top * size + y;
  self.half = Math.min(1.6, l.half * size * 0.8);
  wetSoil(g.parent, g.position, o, y);
});

const dayflowerPlant = instanced((self, s, o) => {
  const { kind, look: name, size } = plantLook(s, o);
  const g = self.group;
  const y = ground(o);
  // (In flower and after, it faces the light, the upper left, as every one of them does: no turn of its own.)
  const faces = name === 'flower-bare' || name.startsWith('seedhead') || name === 'stalk' || name === 'bud';
  const l = put(g.parent, `${kind}/${name}`, () => livePlant(kind, name), at(g.position.x, g.position.y + y, g.position.z, faces ? 0 : turnOf(o.id) * 0.2, size));
  self.top = l.top * size + y;
  self.half = Math.min(1.2, l.half * size * 0.6);
  wetSoil(g.parent, g.position, o, y);
});

/** The soil round a planted spot, darker the wetter it is (lightness, not colour: watering shows). */
function wetSoil(parent: Object3D | null, p: Vector3, o: Thing, y: number): void {
  const wet = o.life?.wet;
  if (wet === undefined) return;
  const k = 1.35 - 0.75 * Math.min(1, Math.max(0, wet));
  tint.setRGB(k, k, k);
  put(parent, 'soil/wet', soilDisc, at(p.x, p.y + y + 0.012, p.z, 0, 1), tint);
}
const tint = new Color();
function soilDisc(): Object3D {
  const g = new LatheGeometry([new Vector2(0, 0.06), new Vector2(2.4, 0.03), new Vector2(3.0, 0)].map((p) => p.multiplyScalar(RU)), 18);
  return new Mesh(g, new MeshStandardMaterial({ color: '#7a5638' }));
}

const tomatoFruit = instanced((self, s, o) => {
  const g = self.group;
  const ripe = ripeness(o);
  const stem = stemOf(s, o);
  const through = o.life && o.life.phase === 'unripe' ? Math.min(1, o.life.sec / (TOMATO.fruit?.phases[0]?.sec ?? 1)) : 1;
  // Unripe swells as it goes; ripe is full; overripe slumps (its own shape).
  const size = ripe === 'unripe' ? 0.75 + 0.35 * through : 1;
  // On its plant: up among the leaves (the rules' own height), ripe ones a little lower on their stalks.
  const hang = stem ? ((TOMATO.fruit?.hangUp ?? 6) + (o.id % 3) * 1.6 - (ripe === 'unripe' ? 0 : 1.2)) * RU * stem.size + ground(stem.plant) : ground(o);
  self.lift = hang;
  const l = put(g.parent, `tomato/${ripe}`, () => produce('tomato', ripe === 'unripe' ? 'green' : ripe), at(g.position.x, g.position.y + hang, g.position.z, turnOf(o.id), size));
  self.top = l.top * size;
  self.half = Math.max(0.3, l.half * size);
});

/** The dayflower's flower: on its stalk, the head where the stalk holds it, facing the light; picked, a flower on a short stem. */
const bloom = instanced((self, s, o) => {
  const g = self.group;
  const stem = stemOf(s, o);
  if (stem) {
    // (Drawn over the plant's own foot, so the head sits on its stalk: the rules have it a step aside.)
    const dx = (stem.plant.x - o.x) * RU;
    const dz = ((stem.plant.z ?? 0) - (o.z ?? 0)) * RU;
    const y = ground(stem.plant);
    put(g.parent, 'part/bloom', () => livePlant('part', 'bloom'), at(g.position.x + dx, g.position.y + y, g.position.z + dz, 0, stem.size));
    self.lift = y + (HEAD_UP.flower - 3) * RU * stem.size;
    self.top = 6 * RU * stem.size;
    self.half = 0.75;
    return;
  }
  self.lift = 0;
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
    self.lift = y + (HEAD_UP.seedhead - 4) * RU * stem.size;
    self.top = 6 * RU * stem.size;
    self.half = 0.7;
    return;
  }
  self.lift = 0;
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

/** An animal's life as the picture shows it: how fast it moves (1 full), how pale (0 not), and how far it is faded (1 whole). */
function vitals(s: SimState, o: Thing): { pace: number; pale: number; whole: number; dead: boolean } {
  const l = o.life;
  const kind = l ? LIVING_KINDS[l.of] : null;
  const life = kind && kind.type === 'animal' ? kind.life : null;
  const force = l?.force ?? 1;
  const low = life?.low ?? 0.3;
  const dead = l?.fadesAt !== undefined;
  // (Low, it slows and pales by how low; the rules' own line for low.)
  const lowBy = force < low ? 1 - force / low : 0;
  const deadSec = life?.deadSec ?? 6;
  const whole = dead ? Math.min(1, Math.max(0, (l!.fadesAt! - s.tick) / TICK_HZ / deadSec)) : 1;
  return { pace: dead ? 0 : 1 - 0.6 * lowBy, pale: dead ? 0.35 : 0.45 * lowBy, whole, dead };
}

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
      let y: number;
      if (vt.dead) {
        // Dead: upside down at the top of the water, then gone in a few sparkles.
        y = (FISHBOWL.stand + top - 0.4) * RU;
        body.rotation.set(0, heading, Math.PI);
      } else {
        // Low, it hangs still near the bottom (the rules' own act); else it swims about the water's middle.
        const still = o.life?.act === 'freeze' || vt.pace < 0.6;
        const mid = still ? 1.3 : 1.2 + (top - 2.6) * (0.5 + 0.35 * Math.sin(swim * 0.4 + o.id));
        y = (FISHBOWL.stand + mid) * RU;
        body.rotation.set(0, heading, Math.sin(swim * 2.2) * 0.12 * vt.pace);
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

/** The shuffle bug: walking with a waddle, carrying a find over its back, digging nose down, asleep in its hole. */
const shufflebug = (): Thing3D => {
  const group = new Group();
  const body = new Group();
  group.add(body);
  const { mesh, material, look: l } = ownMesh('shufflebug', () => animal('shufflebug'), 0.4);
  body.add(mesh);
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
  const self: Thing3D & { lift: number } = {
    group,
    top: l.top,
    half: Math.max(0.3, l.half),
    lift: 0,
    update(s, o, time) {
      const vt = vitals(s, o);
      const size = SHUFFLEBUG.phases.find((p) => p.id === (o.life?.phase ?? 'adult'))?.size ?? 1;
      const x = group.position.x;
      const z = group.position.z;
      let moving = false;
      if (Number.isFinite(lastX)) {
        const dx = x - lastX;
        const dz = z - lastZ;
        if (Math.hypot(dx, dz) > 0.001) {
          moving = true;
          const want = Math.atan2(dx, dz);
          let d = want - heading;
          d = ((d + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          heading += d * 0.25;
        }
      }
      lastX = x;
      lastZ = z;
      const act = o.life?.act ?? '';
      const asleep = act === 'rest at home' || act === 'sleep';
      const digging = act === 'dig';
      if (moving) step += 0.016 * 14 * vt.pace;
      const y0 = ground(o);
      hole.visible = (asleep || digging) && !vt.dead;
      hole.position.y = y0 + 0.01;
      hole.scale.setScalar(digging ? 0.7 + 0.3 * Math.abs(Math.sin(time * 0.5)) : 1);
      if (vt.dead) {
        body.rotation.set(0, heading, Math.PI);
        body.position.y = y0 + 0.25 * size;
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
      const want: 'tomato' | 'seed' | null = holding ? (holding.kind === 'tomato' || holding.kind === 'fruit' ? 'tomato' : 'seed') : null;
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
      glint.show(vt.dead ? 1 - vt.whole * 0.6 : 0, time, size * 2);
      self.top = l.top * size + y0;
    },
    dispose() {
      material.dispose();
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

/** The watering can: full, water shows at its mouth (a pale round of it, lightness); filling, it rises inside. */
const can = (): Thing3D => {
  const group = new Group();
  const body = ownMesh('can', () => {
    const g = atOrigin(wateringCan());
    g.rotation.y = 0;
    return g;
  }, 0.45);
  group.add(body.mesh);
  const waterMat = new MeshStandardMaterial({ color: '#cfe6ef', roughness: 0.1, emissive: new Color('#9fc4d4'), emissiveIntensity: 0.25 });
  const water = new Mesh(new LatheGeometry([new Vector2(0, 0), new Vector2(0.66, 0)].map((p) => p.multiplyScalar(RU)), 16), waterMat);
  group.add(water);
  const self: Thing3D = {
    group,
    top: body.look.top,
    half: body.look.half * 0.7,
    update(s, o) {
      const y = ground(o);
      body.mesh.position.y = y;
      const full = o.state === 'full';
      const filling = s.garden?.canFill ?? 0;
      water.visible = full || filling > 0;
      // (The filler mouth is 5 up; filling, the water climbs to it over the rules' fill time.)
      const k = full ? 1 : Math.min(1, filling / 10);
      water.position.set(0, y + (2 + 3.1 * k) * RU, 0);
      water.scale.setScalar(full ? 1 : 0.6 + 0.4 * k);
      self.top = body.look.top + y;
    },
    dispose() {
      body.material.dispose();
      waterMat.dispose();
      water.geometry.dispose();
    },
  };
  return self;
};

/** Where in the basket the things in it lie (room units round its middle), and how they lie. */
const IN_BASKET: readonly [number, number][] = [[-1.1, -0.6], [1.0, -0.4], [-0.2, 1.1], [0.6, 0.3]];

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
          put(group.parent, `tomato/${r}`, () => produce('tomato', r === 'unripe' ? 'green' : r), at(fx, fy, fz, turnOf(id), 0.9));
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

/** A pot: empty soil, or a picked dayflower standing in it. */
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
      const p = group.position;
      if (flower) put(group.parent, 'picked/bloom', () => produce('dayflower', 'picked'), at(p.x, p.y + (onBench ? 0 : y) + POT_SOIL * RU, p.z, 0, 1));
      self.top = body.look.top + (onBench ? 0 : y) + (flower ? 6 * RU : 0);
    },
    dispose() {
      body.material.dispose();
    },
  };
  return self;
};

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
};

/** The kinds that are living things or what they give: they stand where the rules put them, never stepped aside. */
export const LIVING_SHAPES = new Set(['tomatoplant', 'tomato', 'dayflower', 'bloom', 'seedhead', 'seed', 'egg', 'goldfish', 'shufflebug']);

// ---------- The fishbowl (not a thing: the Hearth's own, its water the rules') ----------

export interface Bowl3D {
  group: Group;
  /** Where its middle is, how high its rim, and how big a tap it takes (units here, in the room's space). */
  spot: { x: number; y: number; z: number; r: number; top: number; foot: number };
  update(s: SimState, time: number): void;
  dispose(): void;
}

/** The fishbowl on its stump, at `x`, `z` (units here): its glass, its pebbles, its water at the rules' level, food in it. */
export function buildBowl(x: number, z: number): Bowl3D {
  const group = new Group();
  group.position.set(x, FISHBOWL.stand * RU, z);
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
  return {
    group,
    spot,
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
      spot.top = (FISHBOWL.stand + 8.6) * RU;
    },
    dispose() {
      waterMat.dispose();
      flakeMat.dispose();
      flakeGeo.dispose();
      for (const w of waters) w.geometry.dispose();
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
