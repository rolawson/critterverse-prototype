// The Garden's own pieces for the mock-up (research/hearth-garden.md, sections 3 and 11): the ground and its beds, the
// stepping stones, the hedge and the gate, the watering can, the potting bench and pots, the basket and the trellis.
// Look only. Every spot comes from layout.ts. Each piece is built in room units and scaled by RU, so its numbers read
// as the plan's. Soft matte clay shapes, no outlines; repeated pieces (hedge, stones, tufts, lattice) are instanced.

import {
  BoxGeometry,
  CapsuleGeometry,
  CatmullRomCurve3,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  QuadraticBezierCurve3,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { BufferGeometry, Material } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BASKET,
  BENCH,
  DATULIP_BED,
  FARM,
  FENCE,
  GARDEN,
  GATE,
  HEDGE,
  PATH,
  PLACE,
  gRect,
  gz,
  PLANTS,
  TRELLIS,
  VINE_GARDEN,
  WATERING_CAN,
} from './layout.ts';
import type { Rect } from './layout.ts';
import { RU, place } from './space.ts';

// ---------- Colours: told apart by lightness as well as hue (for red-green colourblindness) ----------

const GRASS = '#93bf6c'; // mid
const HEDGE_LEAF = '#4f8749'; // darker than the grass
const SOIL = '#7d5a40'; // darker still, and brown
const SOIL_DEEP = '#6c4d37';
const STONE = '#cdc6b8'; // the lightest thing on the ground
const WOOD = '#c39f78'; // the game's own (room3d.ts)
const WOOD_DARK = '#8a6644';
const TIN = '#9fb1ba';
const CLAY = '#cf8a63';
const WICKER = '#d9b67c';

function mat(colour: string, roughness = 0.88, metalness = 0): MeshStandardMaterial {
  return new MeshStandardMaterial({ color: colour, roughness, metalness });
}

function mesh(g: BufferGeometry, m: Material, parent: Object3D, cast = true): Mesh {
  const o = new Mesh(g, m);
  o.castShadow = cast;
  o.receiveShadow = true;
  parent.add(o);
  return o;
}

/** A soft box (room units), its centre at (x, y, z). */
function softBox(parent: Object3D, m: Material, x: number, y: number, z: number, w: number, h: number, d: number, r = 0.4): Mesh {
  const o = mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2) * 0.98), m, parent);
  o.position.set(x, y, z);
  return o;
}

/** A small seeded random, so the mock-up looks the same each time. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A group whose children are in room units, standing at a spot. */
function spotGroup(x: number, z: number, y = 0): Group {
  const g = new Group();
  g.scale.setScalar(RU);
  place(g, x, z, y);
  return g;
}

// ---------- Where the soil is, and how high its top stands ----------

const BED_TOP = 0.5;
const RIDGE_TOP = 1.3;
const RIDGE_HALF = 3.4;
const FARM_TOP = 0.15;

/** The dayflower strip along the left hedge. */
export const DAYFLOWER_STRIP: Rect = gRect(5, 16, 143, 221);
/** The soil under the trellis, where the tomatoes grow. */
export const TRELLIS_BED: Rect = { x0: TRELLIS.x0 - 3, x1: TRELLIS.x1 + 3, z0: TRELLIS.z - 6, z1: TRELLIS.z + 7 };
/** The melons' patch in front of the trellis. */
export const MELON_PATCH: Rect = { x0: VINE_GARDEN.x0 + 2, x1: VINE_GARDEN.x1, z0: gz(174), z1: gz(191) };
const ROSE_BEDS = PLANTS.filter((p) => p.kind === 'rosebush').map((p) => ({ x: p.x, z: p.z, r: 6 }));
const BEDS: Rect[] = [DAYFLOWER_STRIP, DATULIP_BED, TRELLIS_BED, MELON_PATCH];

/** The farm's rows: one raised ridge along z at the x of each corn and brassica row in PLANTS. */
export const RIDGES: { x: number; z0: number; z1: number }[] = (() => {
  const rows = new Map<number, { z0: number; z1: number }>();
  for (const p of PLANTS) {
    if (p.kind !== 'corn' && p.kind !== 'brassica') continue;
    const r = rows.get(p.x) ?? { z0: p.z, z1: p.z };
    rows.set(p.x, { z0: Math.min(r.z0, p.z), z1: Math.max(r.z1, p.z) });
  }
  return [...rows].map(([x, r]) => ({ x, z0: Math.max(FARM.z0 + 2, r.z0 - 5), z1: Math.min(FARM.z1 - 1, r.z1 + 5) }));
})();

const inside = (r: Rect, x: number, z: number, pad = 0): boolean => x >= r.x0 - pad && x <= r.x1 + pad && z >= r.z0 - pad && z <= r.z1 + pad;

/** How high the ground's top stands at a spot (room units): on a ridge, a bed, the farm's soil, or the grass. */
export function groundY(x: number, z: number): number {
  for (const r of RIDGES) if (Math.abs(x - r.x) < RIDGE_HALF * 0.7 && z >= r.z0 && z <= r.z1) return RIDGE_TOP;
  for (const b of BEDS) if (inside(b, x, z)) return BED_TOP;
  for (const b of ROSE_BEDS) if (Math.hypot(x - b.x, z - b.z) < b.r) return BED_TOP;
  if (inside(FARM, x, z)) return FARM_TOP;
  return 0;
}

/** Is a spot kept clear of grass tufts (soil, stones, the gate, the bench...)? */
function bare(x: number, z: number): boolean {
  if (groundY(x, z) > 0 || inside(FARM, x, z, 1)) return true;
  if (inside(PATH, x, z, 2)) return true;
  for (const b of BEDS) if (inside(b, x, z, 1.5)) return true;
  if (x < HEDGE.thick + 2 || x > PLACE.width - HEDGE.thick - 2 || z > GARDEN.z1 - HEDGE.thick - 2) return true;
  if (inside(BENCH, x, z, 2) || Math.hypot(x - BASKET.x, z - BASKET.z) < 5 || Math.hypot(x - WATERING_CAN.x, z - WATERING_CAN.z) < 4) return true;
  return false;
}

// ---------- The ground ----------

/** Grass over the Garden, gently varied in lightness, with soft dips (never bumps, so nothing floats), and tufts. */
export function ground(): Group {
  const g = new Group();
  g.scale.setScalar(RU);
  g.position.x = (-PLACE.width / 2) * RU; // the group's origin is room (0, 0): children use room x and z directly

  const W = PLACE.width;
  const D = GARDEN.z1 - GARDEN.z0;
  const sheet = new PlaneGeometry(W, D, 72, 60);
  sheet.rotateX(-Math.PI / 2);
  sheet.translate(W / 2, 0, GARDEN.z0 + D / 2);
  const pos = sheet.attributes.position;
  const colours = new Float32Array(pos.count * 3);
  const base = new Color(GRASS);
  const c = new Color();
  const rnd = seeded(7);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    // Soft rolling lightness: a few long waves and a little grain.
    const wave = 0.5 * Math.sin(x * 0.07 + z * 0.03) + 0.35 * Math.sin(z * 0.11 - x * 0.04 + 1.3) + 0.25 * Math.sin((x + z) * 0.19);
    const dip = Math.max(0, wave) * 0.28;
    const edge = Math.min(x, W - x, GARDEN.z1 - z) < HEDGE.thick + 3 ? -0.08 : 0; // a little shade under the hedge
    pos.setY(i, -dip);
    c.copy(base).offsetHSL(0.012 * wave, 0.02 * wave, 0.035 * wave + (rnd() - 0.5) * 0.03 + edge);
    colours.set([c.r, c.g, c.b], i * 3);
  }
  sheet.setAttribute('color', new Float32BufferAttribute(colours, 3));
  sheet.computeVertexNormals();
  const lawn = mesh(sheet, new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), g, false);
  lawn.receiveShadow = true;

  // Soil beds: soft slabs whose tops stand at BED_TOP.
  const soil = mat(SOIL, 0.97);
  const deep = mat(SOIL_DEEP, 0.98);
  for (const b of BEDS) softBox(g, soil, (b.x0 + b.x1) / 2, BED_TOP - 0.6, (b.z0 + b.z1) / 2, b.x1 - b.x0, 1.2, b.z1 - b.z0, 0.6).castShadow = false;
  for (const b of ROSE_BEDS) {
    const disc = mesh(new CylinderGeometry(b.r, b.r + 0.5, 1.0, 28), soil, g, false);
    disc.position.set(b.x, BED_TOP - 0.5, b.z);
  }
  // A low wooden edging round the datulip bed, so it reads as a bed by shape too.
  const edging = mat(WOOD, 0.85);
  const d = DATULIP_BED;
  const E = 0.8;
  softBox(g, edging, (d.x0 + d.x1) / 2, 0.55, d.z0 - E / 2, d.x1 - d.x0 + 2 * E, 1.1, E, 0.3);
  softBox(g, edging, (d.x0 + d.x1) / 2, 0.55, d.z1 + E / 2, d.x1 - d.x0 + 2 * E, 1.1, E, 0.3);
  softBox(g, edging, d.x0 - E / 2, 0.55, (d.z0 + d.z1) / 2, E, 1.1, d.z1 - d.z0, 0.3);
  softBox(g, edging, d.x1 + E / 2, 0.55, (d.z0 + d.z1) / 2, E, 1.1, d.z1 - d.z0, 0.3);

  // The farm: a flat soil field with a raised ridge along z for each row (darker furrows between them).
  softBox(g, deep, (FARM.x0 + FARM.x1) / 2, FARM_TOP - 0.5, (FARM.z0 + FARM.z1) / 2, FARM.x1 - FARM.x0, 1.0, FARM.z1 - FARM.z0, 0.5).castShadow = false;
  for (const r of RIDGES) {
    const len = r.z1 - r.z0;
    const ridge = mesh(new CapsuleGeometry(RIDGE_HALF, len - 2 * RIDGE_HALF, 6, 20), soil, g, false);
    ridge.rotation.x = Math.PI / 2;
    ridge.scale.set(1, 1, RIDGE_TOP / RIDGE_HALF); // squashed in height (the capsule's local z is up after the turn)
    ridge.position.set(r.x, 0, (r.z0 + r.z1) / 2);
  }

  // Tufts: three soft blades each, instanced, kept off soil, stones and the hedge's foot.
  const blade = (lean: number, turn: number, h: number): BufferGeometry => {
    const b = new ConeGeometry(0.35, h, 5, 1, true);
    b.translate(0, h / 2, 0);
    b.rotateZ(lean);
    b.rotateY(turn);
    return b;
  };
  const tuftGeo = mergeGeometries([blade(0.25, 0, 2.2), blade(0.3, 2.1, 1.8), blade(0.22, 4.2, 2.0)])!;
  const TUFTS = 850;
  const tufts = new InstancedMesh(tuftGeo, new MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }), TUFTS);
  const m4 = new Matrix4();
  const q = new Quaternion();
  const up = new Vector3(0, 1, 0);
  let n = 0;
  for (let tries = 0; n < TUFTS && tries < TUFTS * 6; tries++) {
    const x = 2 + rnd() * (W - 4);
    const z = GARDEN.z0 + 2 + rnd() * (D - 4);
    if (bare(x, z)) continue;
    const s = 0.7 + rnd() * 0.7;
    q.setFromAxisAngle(up, rnd() * Math.PI * 2);
    m4.compose(new Vector3(x, -0.15, z), q, new Vector3(s, s * (0.8 + rnd() * 0.5), s));
    tufts.setMatrixAt(n, m4);
    tufts.setColorAt(n, c.copy(base).offsetHSL((rnd() - 0.5) * 0.02, 0.04, -0.04 + (rnd() - 0.5) * 0.08));
    n++;
  }
  tufts.count = n;
  tufts.receiveShadow = true;
  g.add(tufts);
  return g;
}

// ---------- The path ----------

/** Stepping stones from the porch step to the gate: soft, flattened, a little uneven, instanced. */
export function path(): Group {
  const g = new Group();
  g.scale.setScalar(RU);
  g.position.x = (-PLACE.width / 2) * RU;
  const rnd = seeded(31);
  const cx = (PATH.x0 + PATH.x1) / 2;
  const half = (PATH.x1 - PATH.x0) / 2;
  const STEP = 7.4;
  const count = Math.floor((PATH.z1 - PATH.z0) / STEP) + 1;
  const stones = new InstancedMesh(new SphereGeometry(1, 16, 8), mat(STONE, 0.9), count);
  const m4 = new Matrix4();
  const q = new Quaternion();
  const c = new Color();
  for (let i = 0; i < count; i++) {
    const z = PATH.z0 + 3 + i * ((PATH.z1 - PATH.z0 - 6) / (count - 1));
    const x = cx + (i % 2 ? 1 : -1) * half * 0.22 + (rnd() - 0.5) * 1.2;
    const r = 3.6 + rnd() * 0.9;
    q.setFromAxisAngle(new Vector3(0, 1, 0), rnd() * Math.PI);
    m4.compose(new Vector3(x, 0.05, z), q, new Vector3(r * (1.1 + rnd() * 0.2), 0.55, r * (0.85 + rnd() * 0.15)));
    stones.setMatrixAt(i, m4);
    stones.setColorAt(i, c.set(STONE).offsetHSL(0, 0, (rnd() - 0.5) * 0.08));
  }
  stones.castShadow = false;
  stones.receiveShadow = true;
  g.add(stones);
  return g;
}

// ---------- The hedge and the gate ----------

/** The low hedge along both sides and the front, with a gap for the gate: a soft core, lumpy with leafy balls on top. */
export function hedge(): Group {
  const g = new Group();
  g.scale.setScalar(RU);
  g.position.x = (-PLACE.width / 2) * RU;
  const leaf = mat(HEDGE_LEAF, 0.95);
  const T = HEDGE.thick;
  const H = HEDGE.high;
  // It stands just inside the place's edge, so all of it is on the diorama's base.
  const sideL = T / 2;
  const sideR = PLACE.width - T / 2;
  const front = GARDEN.z1 - T / 2;
  const gap0 = GATE.x - GATE.wide / 2;
  const gap1 = GATE.x + GATE.wide / 2;
  const runs: { a: Vector2; b: Vector2 }[] = [
    { a: new Vector2(sideL, GARDEN.z0), b: new Vector2(sideL, front) },
    { a: new Vector2(sideR, GARDEN.z0), b: new Vector2(sideR, front) },
    { a: new Vector2(sideL, front), b: new Vector2(gap0 - 1.5, front) },
    { a: new Vector2(gap1 + 1.5, front), b: new Vector2(sideR, front) },
  ];
  const BALL = 2.45;
  const SPACING = 3.4;
  let total = 0;
  for (const r of runs) total += Math.floor(r.a.distanceTo(r.b) / SPACING) + 1;
  const balls = new InstancedMesh(new SphereGeometry(1, 11, 7), mat('#ffffff', 0.95), total);
  const m4 = new Matrix4();
  const q = new Quaternion();
  const c = new Color();
  const rnd = seeded(53);
  let n = 0;
  for (const r of runs) {
    const len = r.a.distanceTo(r.b);
    const along = r.b.clone().sub(r.a).normalize();
    softBox(g, leaf, (r.a.x + r.b.x) / 2, (H - 1.6) / 2, (r.a.y + r.b.y) / 2, Math.abs(r.b.x - r.a.x) + T, H - 1.6, Math.abs(r.b.y - r.a.y) + T, 1.4);
    const k = Math.floor(len / SPACING);
    for (let i = 0; i <= k; i++) {
      const p = r.a.clone().addScaledVector(along, (len * i) / k);
      const s = BALL * (0.88 + rnd() * 0.24);
      q.setFromAxisAngle(new Vector3(0, 1, 0), rnd() * 6.28);
      m4.compose(new Vector3(p.x + (rnd() - 0.5) * 0.6, H - s + (rnd() - 0.5) * 0.3, p.y + (rnd() - 0.5) * 0.6), q, new Vector3(s, s * 0.92, s));
      balls.setMatrixAt(n, m4);
      balls.setColorAt(n, c.set(HEDGE_LEAF).offsetHSL((rnd() - 0.5) * 0.02, 0, (rnd() - 0.5) * 0.07));
      n++;
    }
  }
  balls.count = n;
  balls.castShadow = true;
  balls.receiveShadow = true;
  g.add(balls);
  g.add(gate());
  g.add(signpost());
  return g;
}

/** The gate: two posts and one shut wooden leaf of rounded pickets on two rails, with a brace and an iron latch. */
function gate(): Group {
  const g = new Group();
  const z = GARDEN.z1 - HEDGE.thick / 2;
  const x0 = GATE.x - GATE.wide / 2;
  const x1 = GATE.x + GATE.wide / 2;
  const post = mat(WOOD_DARK, 0.85);
  const wood = mat(WOOD, 0.82);
  for (const x of [x0 - 0.4, x1 + 0.4]) {
    softBox(g, post, x, 5.5, z, 2.2, 11, 2.2, 0.5);
    mesh(new SphereGeometry(1.25, 16, 10), post, g).position.set(x, 11.1, z);
  }
  const leafW = x1 - x0 - 1.4;
  for (const y of [2.6, 7.2]) softBox(g, post, GATE.x, y, z + 0.6, leafW, 1.0, 0.7, 0.3);
  // The brace, from the low rail at the hinge side up to the high rail at the latch side.
  const dx = leafW - 2;
  const dy = 4.6;
  const brace = softBox(g, post, GATE.x, 4.9, z + 0.6, Math.hypot(dx, dy), 0.8, 0.6, 0.25);
  brace.rotation.z = Math.atan2(dy, dx);
  // Pickets with round tops, in front of the rails.
  const PICKETS = 8;
  const picket = new InstancedMesh(new CapsuleGeometry(0.62, 7.4, 4, 10), wood, PICKETS);
  const m4 = new Matrix4();
  for (let i = 0; i < PICKETS; i++) {
    const x = x0 + 1.6 + (i * (leafW - 1.8)) / (PICKETS - 1);
    m4.makeTranslation(x, 1 + 0.62 + 3.7 + (i % 2 ? 0 : 0.5), z + 1.25);
    picket.setMatrixAt(i, m4);
  }
  picket.castShadow = true;
  picket.receiveShadow = true;
  g.add(picket);
  const latch = mesh(new TorusGeometry(0.6, 0.18, 8, 16), mat('#5f5550', 0.5, 0.4), g);
  latch.position.set(x1 - 1.4, 6, z + 2.1);
  return g;
}

// ---------- The low fence between the Hearth and the Garden ----------

/** Where the gate's leaf hangs on its hinge, the left gate post (room units, the fence's own frame). */
const GATE_HINGE = { x: FENCE.gate.x - FENCE.gate.wide / 2 - 0.2, z: FENCE.z + 1.2 } as const;

/** The gate's leaf, shut, in the fence's frame: two rails, a brace and round-topped pickets (dark wood and pale willow). */
function gateLeafParts(): { leafDark: BufferGeometry[]; leafPale: BufferGeometry[] } {
  const H = FENCE.high;
  const z = FENCE.z;
  const gx0 = FENCE.gate.x - FENCE.gate.wide / 2;
  const gx1 = FENCE.gate.x + FENCE.gate.wide / 2;
  const leafDark: BufferGeometry[] = [];
  const leafPale: BufferGeometry[] = [];
  const put = (list: BufferGeometry[], geo: BufferGeometry, x: number, y: number, zz: number, rz = 0): void => {
    geo.rotateZ(rz);
    geo.translate(x, y, zz);
    list.push(geo);
  };
  const leafW = gx1 - gx0 - 1.0;
  const lx = FENCE.gate.x;
  const zl = z + 0.6;
  for (const y of [1.9, H - 1.8]) put(leafDark, new BoxGeometry(leafW, 0.8, 0.6), lx, y, zl);
  const dx = leafW - 1.6;
  const dy = H - 3.7;
  put(leafDark, new BoxGeometry(Math.hypot(dx, dy), 0.6, 0.5), lx, H / 2, zl, Math.atan2(dy, dx));
  const PICKETS = 6;
  for (let i = 0; i < PICKETS; i++) {
    const x = gx0 + 1.2 + (i * (leafW - 1.4)) / (PICKETS - 1);
    const h = H - 2.4 + (i % 2 ? 0 : 0.6);
    put(leafPale, new CapsuleGeometry(0.5, h, 2, 6), x, 0.9 + 0.5 + h / 2, z + 1.0);
  }
  put(leafDark, new TorusGeometry(0.45, 0.14, 5, 10), gx1 - 1.2, H * 0.55, z + 1.5);
  return { leafDark, leafPale };
}

/**
 * GF: the gate's leaf as a thing of its own, for the game's page: built shut, its hinge (the left post) at the origin,
 * in room units (scale by RU), so turning it round y swings it open into the Garden. Its free end is `GATE_LEAF.x` along.
 */
export function gateLeaf(): Group {
  const g = new Group();
  const { leafDark, leafPale } = gateLeafParts();
  for (const [list, colour] of [[leafDark, WOOD_DARK], [leafPale, '#bf9663']] as const) {
    const geo = mergeGeometries(list)!;
    geo.translate(-GATE_HINGE.x, 0, -GATE_HINGE.z);
    mesh(geo, mat(colour, 0.9), g);
    for (const x of list) x.dispose();
  }
  return g;
}

/** GF: the gate's leaf: its hinge from the gap's middle (the gate thing's spot), its free end from the hinge, and the
 *  height of its top rail (room units). */
export const GATE_LEAF = { hingeX: GATE_HINGE.x - FENCE.gate.x, hingeZ: GATE_HINGE.z - FENCE.z, wide: FENCE.gate.wide - 0.6, rail: FENCE.high - 1.8 } as const;


/** A low woven willow fence across the Garden's back at FENCE.z, from hedge to hedge, with a small shut gate on the
 * path. Round posts every 12 units, thin stakes between, withies woven in and out. All merged into two meshes (dark
 * wood, pale willow): two draw calls. Animals cannot walk through the weave, so they cannot reach the beds. */
export function fence(opts: { open?: boolean; leaf?: boolean } = {}): Group {
  const g = new Group();
  g.scale.setScalar(RU);
  g.position.x = (-PLACE.width / 2) * RU;
  const dark: BufferGeometry[] = [];
  const pale: BufferGeometry[] = [];
  const put = (list: BufferGeometry[], geo: BufferGeometry, x: number, y: number, z: number, rz = 0): void => {
    geo.rotateZ(rz);
    geo.translate(x, y, z);
    list.push(geo);
  };
  const H = FENCE.high;
  const z = FENCE.z;
  const gx0 = FENCE.gate.x - FENCE.gate.wide / 2;
  const gx1 = FENCE.gate.x + FENCE.gate.wide / 2;
  const rnd = seeded(77);

  const run = (a: number, b: number): void => {
    const len = b - a;
    const nPosts = Math.max(1, Math.round(len / 12));
    for (let k = 0; k <= nPosts; k++) {
      const x = a + (len * k) / nPosts;
      put(dark, new CapsuleGeometry(0.85, H + 0.6, 2, 6), x, (H + 0.6) / 2 + 0.85 - 0.4, z);
      put(dark, new SphereGeometry(0.95, 6, 4), x, H + 1.1, z);
    }
    // Thin stakes between the posts, about every 3 units.
    const nStakes = Math.max(2, Math.round(len / 3));
    for (let k = 1; k < nStakes; k++) {
      const x = a + (len * k) / nStakes;
      const h = H + 0.4 + rnd() * 0.5;
      put(dark, new CapsuleGeometry(0.38, h, 2, 5), x, h / 2 + 0.38 - 0.3, z);
    }
    // Withies woven in and out of the stakes; the top one is a thicker bound rod.
    const steps = Math.max(8, Math.ceil(len / 2));
    const rod = (h: number, phase: number, wobble: number, r: number, radial: number): void => {
      const pts: Vector3[] = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        pts.push(new Vector3(a + len * t, h + 0.12 * Math.sin(t * 9 + phase), z + wobble * Math.cos(Math.PI * t * nStakes + phase)));
      }
      pale.push(new TubeGeometry(new CatmullRomCurve3(pts), steps, r, radial, false));
    };
    rod(H * 0.28, 0, 0.5, 0.32, 5);
    rod(H * 0.55, Math.PI, 0.5, 0.32, 5);
    rod(H * 0.82, 0, 0.5, 0.32, 5);
    rod(H, Math.PI / 2, 0.1, 0.5, 5);
  };
  run(FENCE.x0, gx0 - 1.5);
  run(gx1 + 1.5, FENCE.x1);

  // The gate: two taller posts with round caps, a shut leaf of two rails, a brace and round-topped pickets.
  const GP = H + 2.2;
  for (const x of [gx0 - 0.6, gx1 + 0.6]) {
    put(dark, new CylinderGeometry(1.0, 1.1, GP, 7), x, GP / 2, z);
    put(dark, new SphereGeometry(1.15, 7, 5), x, GP + 0.1, z);
  }
  // (GA, the game: the gate stands open, swung back into the Garden on its hinge, the left post: the Hearth takes in the
  // Garden. GF: on the game's page the leaf is a thing of its own, `gateLeaf`, swung by the rules' state: `leaf: false`.)
  if (opts.leaf !== false) {
    const { leafDark, leafPale } = gateLeafParts();
    const hinge = new Matrix4().makeTranslation(GATE_HINGE.x, 0, GATE_HINGE.z).multiply(new Matrix4().makeRotationY(-Math.PI * 0.47)).multiply(new Matrix4().makeTranslation(-GATE_HINGE.x, 0, -GATE_HINGE.z));
    for (const geo of [...leafDark, ...leafPale]) if (opts.open) geo.applyMatrix4(hinge);
    dark.push(...leafDark);
    pale.push(...leafPale);
  }

  for (const [list, colour] of [[dark, WOOD_DARK], [pale, '#bf9663']] as const) {
    const m = mesh(mergeGeometries(list)!, mat(colour, 0.9), g);
    m.name = 'fence';
    for (const geo of list) geo.dispose();
  }
  return g;
}

/** A little signpost beside the gate, inside the garden on its left (clear of the farm): a post and an arrow board
 * pointing to the gate. No words. */
function signpost(): Group {
  const g = new Group();
  const x = GATE.x - GATE.wide / 2 - 9;
  const z = GARDEN.z1 - HEDGE.thick - 4;
  softBox(g, mat(WOOD_DARK, 0.85), x, 7, z, 1.3, 14, 1.3, 0.4);
  const arrow = new Shape();
  // Drawn pointing to -x, then turned round to point to +x, toward the gate.
  arrow.moveTo(-5.5, 0);
  arrow.lineTo(-2.5, 2.4);
  arrow.lineTo(-2.5, 1.1);
  arrow.lineTo(4.5, 1.1);
  arrow.lineTo(4.5, -1.1);
  arrow.lineTo(-2.5, -1.1);
  arrow.lineTo(-2.5, -2.4);
  arrow.closePath();
  const board = new ExtrudeGeometry(arrow, { depth: 0.6, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.25, bevelSegments: 2, curveSegments: 4 });
  board.translate(0, 0, -0.3);
  const b = mesh(board, mat('#e2c79f', 0.8), g);
  b.position.set(x + 0.5, 11.5, z);
  b.rotation.y = Math.PI + 0.25; // pointing to the gate, turned a little toward the camera's usual side
  return g;
}

// ---------- The watering can ----------

/** Soft metal: a round body, a long spout rising forward with a sprinkler rose, and a handle over the top. */
export function wateringCan(): Group {
  const g = spotGroup(WATERING_CAN.x, WATERING_CAN.z);
  g.rotation.y = 0.5;
  const tin = mat(TIN, 0.45, 0.35);
  const rim = mat('#b9c7ce', 0.4, 0.35);
  const lathe = (pts: [number, number][], m: Material, segs = 28): Mesh =>
    mesh(new LatheGeometry(pts.map(([r, y]) => new Vector2(r, y)), segs), m, g);
  // Body: a little wider at the foot, a soft shoulder, a dome with a filler mouth.
  lathe([[0, 0], [2.3, 0], [2.45, 0.2], [2.4, 3.6], [2.2, 4.3], [1.6, 4.8], [0.9, 5.0], [0.85, 5.3], [0.7, 5.3], [0.6, 5.0], [0, 5.0]], tin);
  lathe([[2.38, 0.5], [2.52, 0.6], [2.52, 0.9], [2.38, 1.0]], rim);
  // The spout, from low on the front up and out.
  const spout = new QuadraticBezierCurve3(new Vector3(1.9, 1.2, 0), new Vector3(4.6, 2.4, 0), new Vector3(6.6, 6.2, 0));
  mesh(new TubeGeometry(spout, 20, 0.36, 10, false), tin, g);
  // The rose: a flared cap on the spout's end, its face a soft dome dotted with holes.
  const end = spout.getPoint(1);
  const dir = spout.getTangent(1).normalize();
  const rose = new Group();
  rose.position.copy(end);
  rose.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), dir);
  g.add(rose);
  mesh(new LatheGeometry([[0.34, -0.1], [0.5, 0.15], [1.05, 0.7], [1.1, 0.78], [0.85, 0.86], [0, 0.92]].map(([r, y]) => new Vector2(r, y)), 22), rim, rose);
  const holes = new InstancedMesh(new SphereGeometry(0.1, 6, 4), mat('#5d6b72', 0.6), 7);
  const m4 = new Matrix4();
  holes.setMatrixAt(0, m4.makeTranslation(0, 0.92, 0));
  for (let i = 0; i < 6; i++) holes.setMatrixAt(i + 1, m4.makeTranslation(0.55 * Math.cos(i * 1.047), 0.86, 0.55 * Math.sin(i * 1.047)));
  rose.add(holes);
  // The handle: an arch over the top from the shoulder to the back.
  const handle = mesh(new TorusGeometry(2.0, 0.3, 8, 22, Math.PI), tin, g);
  handle.position.set(-0.5, 4.4, 0);
  handle.scale.set(1, 0.9, 1);
  // A back grip, low, for pouring.
  const grip = mesh(new TorusGeometry(1.2, 0.26, 8, 16, Math.PI), tin, g);
  grip.position.set(-2.35, 2.4, 0);
  grip.rotation.z = Math.PI / 2;
  return g;
}

// ---------- The potting bench and its pots ----------

/** The potting bench, wooden, with a low shelf. Its top stands at BENCH.y. */
export function bench(): Group {
  const g = spotGroup((BENCH.x0 + BENCH.x1) / 2, (BENCH.z0 + BENCH.z1) / 2);
  const W = BENCH.x1 - BENCH.x0;
  const D = BENCH.z1 - BENCH.z0;
  const top = mat(WOOD, 0.8);
  const leg = mat(WOOD_DARK, 0.85);
  softBox(g, top, 0, BENCH.y - 0.6, 0, W, 1.2, D, 0.4);
  softBox(g, top, 0, 2.6, 0, W - 2.4, 0.8, D - 1.6, 0.3);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) softBox(g, leg, sx * (W / 2 - 1.3), (BENCH.y - 1.2) / 2, sz * (D / 2 - 1), 1.5, BENCH.y - 1.2, 1.5, 0.4);
  // A back board, low, so things on top don't roll off the back.
  softBox(g, top, 0, BENCH.y + 1.2, -D / 2 + 0.4, W, 2.4, 0.8, 0.3);
  return g;
}

/** How high the soil in a pot stands above the pot's foot. */
export const POT_SOIL = 3.0;

/** A terracotta pot with a rolled rim and soil in it, its foot at the group's origin (room units, scaled by RU). */
export function pot(): Group {
  const g = new Group();
  g.scale.setScalar(RU);
  const clay = mat(CLAY, 0.9);
  mesh(
    new LatheGeometry(
      ([[0, 0], [1.3, 0], [1.4, 0.1], [1.8, 2.8], [2.15, 2.9], [2.2, 3.6], [2.05, 3.7], [1.85, 3.6], [1.75, 2.9], [0, 2.9]] as [number, number][]).map(
        ([r, y]) => new Vector2(r, y),
      ),
      26,
    ),
    clay,
    g,
  );
  const soil = mesh(new CylinderGeometry(1.76, 1.7, 0.3, 22), mat(SOIL_DEEP, 0.98), g, false);
  soil.position.y = POT_SOIL - 0.1;
  return g;
}

// ---------- The basket ----------

/** How high the basket's floor stands, inside (what's in it sits there). */
export const BASKET_FLOOR = 3.0;

/** A woven basket: stacked rings flaring a little, a round foot, and two handles at the sides. */
export function basket(): Group {
  const g = spotGroup(BASKET.x, BASKET.z);
  g.rotation.y = 0.3;
  const light = mat(WICKER, 0.92);
  const dark = mat('#bf9a62', 0.92);
  mesh(new CylinderGeometry(3.0, 2.8, 0.7, 26), dark, g).position.y = 0.35;
  const RINGS = 6;
  for (let i = 0; i < RINGS; i++) {
    const r = 3.0 + i * 0.12;
    const ring = mesh(new TorusGeometry(r, 0.46, 8, 30), i % 2 ? dark : light, g);
    ring.rotation.x = Math.PI / 2;
    ring.rotation.z = i * 0.4;
    ring.position.y = 0.9 + i * 0.78;
  }
  // The floor inside, raised, so what lies in it shows over the rim.
  const floor = mesh(new CylinderGeometry(3.1, 3.1, 0.3, 24), dark, g, false);
  floor.position.y = BASKET_FLOOR - 0.15;
  for (const s of [-1, 1]) {
    const h = mesh(new TorusGeometry(1.3, 0.3, 8, 16, Math.PI), light, g);
    h.position.set(s * 3.55, 0.9 + (RINGS - 1) * 0.78 - 0.2, 0);
    h.rotation.y = Math.PI / 2;
  }
  return g;
}

// ---------- The trellis ----------

/** One long trellis along x: posts, an arch between each pair, and a lattice of crossed slats between the rails. */
export function trellis(): Group {
  const g = new Group();
  g.scale.setScalar(RU);
  g.position.x = (-PLACE.width / 2) * RU;
  const z = TRELLIS.z;
  const post = mat(WOOD_DARK, 0.85);
  const slat = mat(WOOD, 0.82);
  const POSTS = 5;
  const span = (TRELLIS.x1 - TRELLIS.x0) / (POSTS - 1);
  const POST_TOP = TRELLIS.high - 6;
  for (let i = 0; i < POSTS; i++) {
    const x = TRELLIS.x0 + i * span;
    softBox(g, post, x, POST_TOP / 2, z, 1.5, POST_TOP, 1.5, 0.4);
    mesh(new SphereGeometry(0.95, 14, 8), post, g).position.set(x, POST_TOP + 0.3, z);
  }
  // Arches: half rings, squashed so each rises from one post top to TRELLIS.high.
  const rise = TRELLIS.high - POST_TOP;
  for (let i = 0; i < POSTS - 1; i++) {
    const a = mesh(new TorusGeometry(span / 2, 0.45, 8, 28, Math.PI), slat, g);
    a.position.set(TRELLIS.x0 + (i + 0.5) * span, POST_TOP, z);
    a.scale.set(1, rise / (span / 2), 1);
  }
  // Rails top and bottom of the lattice.
  const L0 = 2;
  const L1 = POST_TOP - 1;
  for (const y of [L0, L1]) softBox(g, slat, (TRELLIS.x0 + TRELLIS.x1) / 2, y, z, TRELLIS.x1 - TRELLIS.x0, 0.6, 0.6, 0.25);
  // The lattice: slats at plus and minus 45 degrees, each cut to the rectangle between the end posts and the rails.
  const pieces: { cx: number; cy: number; len: number; angle: number }[] = [];
  const GAP = 5;
  const W = TRELLIS.x1 - TRELLIS.x0;
  const Hh = L1 - L0;
  for (const s of [1, -1]) {
    // Lines x' - s*y' = c in the lattice's own frame (x' 0..W, y' 0..Hh).
    const cMin = s > 0 ? -Hh : 0;
    const cMax = s > 0 ? W : W + Hh;
    for (let cc = cMin + GAP / 2; cc < cMax; cc += GAP) {
      const ends: Vector2[] = [];
      for (const y of [0, Hh]) {
        const x = cc + s * y;
        if (x >= 0 && x <= W) ends.push(new Vector2(x, y));
      }
      for (const x of [0, W]) {
        const y = (x - cc) * s;
        if (y > 0 && y < Hh) ends.push(new Vector2(x, y));
      }
      if (ends.length < 2) continue;
      const [p, q2] = ends;
      const len = p.distanceTo(q2);
      if (len < 0.8) continue;
      pieces.push({ cx: TRELLIS.x0 + (p.x + q2.x) / 2, cy: L0 + (p.y + q2.y) / 2, len, angle: Math.atan2(q2.y - p.y, q2.x - p.x) });
    }
  }
  const lattice = new InstancedMesh(new RoundedBoxGeometry(1, 0.42, 0.42, 1, 0.12), slat, pieces.length);
  const m4 = new Matrix4();
  const q = new Quaternion();
  pieces.forEach((p, i) => {
    q.setFromAxisAngle(new Vector3(0, 0, 1), p.angle);
    m4.compose(new Vector3(p.cx, p.cy, z + (p.angle > 0 ? 0.25 : -0.25)), q, new Vector3(p.len, 1, 1));
    lattice.setMatrixAt(i, m4);
  });
  lattice.castShadow = true;
  lattice.receiveShadow = true;
  g.add(lattice);
  return g;
}
