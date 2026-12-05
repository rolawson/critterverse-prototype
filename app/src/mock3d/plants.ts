// The Garden mock-up's plants and what comes off them (research/hearth-garden.md, section 3). Look only: nothing here is
// the game. Built as the game's own 3D things are (view3d/shapes-food.ts): code-made, soft matte clay, rounded, whole all
// the way round, lit by the page's soft light from the upper left. No outlines, no comic marks.
//
// Everything is built in room units (a critter is about 12 tall) inside a group scaled by RU, and each shape's parts are
// merged into one mesh per material, so a row of plants is a few draw calls each. Each kind and stage is built once;
// later calls return a clone, which shares its geometry and materials.
//
// Ripeness reads first by size, shape, lightness and gloss, and colour goes on top (for red-green colourblindness):
// unripe fruit is small, faceted and matte, and darker; ripe is full, smooth, glossy, lighter and hangs lower; overripe
// slumps, splits pale, is darkest, and has a few tiny flies.

import {
  BufferGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  ConeGeometry,
  DoubleSide,
  Euler,
  FrontSide,
  Group,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  SplineCurve,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PlantKind, ProduceKind } from './layout.ts';
import { RU, nightHooks } from './space.ts';

// ---------- The kit (animals.ts uses it too) ----------

const mats = new Map<string, MeshStandardMaterial>();
/** A soft material, shared by every shape that asks for the same one. `two`: seen from both sides (petals, wings). */
export function mat(colour: string, rough = 0.85, o: { two?: boolean; flat?: boolean; clear?: number } = {}): MeshStandardMaterial {
  const key = `${colour}|${rough}|${o.two ? 1 : 0}|${o.flat ? 1 : 0}|${o.clear ?? 1}`;
  let m = mats.get(key);
  if (!m) {
    m = new MeshStandardMaterial({ color: colour, roughness: rough, flatShading: !!o.flat, side: o.two ? DoubleSide : FrontSide });
    if (o.clear !== undefined && o.clear < 1) {
      m.transparent = true;
      m.opacity = o.clear;
      m.depthWrite = false;
    }
    mats.set(key, m);
  }
  return m;
}

/** A move, a turn (x, then y, then z) and a size, as one matrix. */
export function tf(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s: number | [number, number, number] = 1): Matrix4 {
  const sc = typeof s === 'number' ? new Vector3(s, s, s) : new Vector3(s[0], s[1], s[2]);
  return new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), sc);
}
/** Matrices one inside the next, outermost first. */
export function mul(...ms: Matrix4[]): Matrix4 {
  const r = new Matrix4();
  for (const m of ms) r.multiply(m);
  return r;
}
export const turnX = (a: number): Matrix4 => tf(0, 0, 0, a);
export const turnY = (a: number): Matrix4 => tf(0, 0, 0, 0, a);
export const turnZ = (a: number): Matrix4 => tf(0, 0, 0, 0, 0, a);

/** Only position, normal and an index, so everything merges. */
function bare(geo: BufferGeometry): BufferGeometry {
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  const g = new BufferGeometry();
  g.setAttribute('position', geo.getAttribute('position').clone());
  g.setAttribute('normal', geo.getAttribute('normal').clone());
  if (geo.index) g.setIndex(geo.index.clone());
  else g.setIndex([...Array(geo.getAttribute('position').count).keys()]);
  return g;
}

/** A shape's parts, gathered by material and merged into one mesh each. */
export class Parts {
  private readonly by = new Map<MeshStandardMaterial, BufferGeometry[]>();
  add(geo: BufferGeometry, m: MeshStandardMaterial, at?: Matrix4): this {
    const g = bare(geo);
    if (at) g.applyMatrix4(at);
    const list = this.by.get(m) ?? [];
    list.push(g);
    this.by.set(m, list);
    return this;
  }
  group(): Group {
    const out = new Group();
    for (const [m, list] of this.by) {
      const merged = mergeGeometries(list, false);
      for (const g of list) g.dispose();
      const mesh = new Mesh(merged, m);
      mesh.castShadow = !m.transparent;
      mesh.receiveShadow = !m.transparent;
      out.add(mesh);
    }
    return out;
  }
}

export const ball = (r: number, w = 12, h = 8): BufferGeometry => new SphereGeometry(r, w, h);

/** A profile of (how far out, how high) points, smoothed. */
export function smooth(pts: [number, number][], n = 16): [number, number][] {
  return new SplineCurve(pts.map(([r, y]) => new Vector2(r, y))).getPoints(n).map((p): [number, number] => [Math.max(0, p.x), p.y]);
}
export function lathe(pts: [number, number][], segs = 12): BufferGeometry {
  return new LatheGeometry(pts.map(([r, y]) => new Vector2(r, y)), segs);
}

/** A round stalk through these points, thinning from r0 to r1. */
export function tube(pts: [number, number, number][], r0: number, r1 = r0, radial = 6, segs = 0): BufferGeometry {
  const curve = new CatmullRomCurve3(pts.map(([x, y, z]) => new Vector3(x, y, z)));
  const n = segs || Math.max(4, pts.length * 3);
  const g = new TubeGeometry(curve, n, 1, radial, false);
  const at = g.getAttribute('position');
  const c = new Vector3();
  const v = new Vector3();
  for (let i = 0; i <= n; i++) {
    curve.getPointAt(i / n, c);
    const r = r0 + (r1 - r0) * (i / n);
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      v.fromBufferAttribute(at, k).sub(c).multiplyScalar(r).add(c);
      at.setXYZ(k, v.x, v.y, v.z);
    }
  }
  return g;
}

/** Seams joined and normals smooth again, after bending a shape. */
export function resmooth(g: BufferGeometry): BufferGeometry {
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  const m = mergeVertices(g, 1e-4);
  m.computeVertexNormals();
  return m;
}

/** Move every point of a shape. */
export function bend(g: BufferGeometry, f: (p: Vector3) => void): BufferGeometry {
  const at = g.getAttribute('position');
  const p = new Vector3();
  for (let i = 0; i < at.count; i++) {
    p.fromBufferAttribute(at, i);
    f(p);
    at.setXYZ(i, p.x, p.y, p.z);
  }
  return resmooth(g);
}

/** Soft lumps pushed out from the middle (clay, earth, foliage). */
export function lumpy(g: BufferGeometry, amp: number, freq: number, s = 0): BufferGeometry {
  return bend(g, (p) => {
    const len = p.length();
    if (len < 1e-6) return;
    const n = Math.sin(p.x * freq + s) * Math.sin(p.y * freq * 1.3 + s * 2.1) * Math.sin(p.z * freq * 0.8 + s * 3.7);
    p.multiplyScalar(1 + (amp * n) / len);
  });
}

/**
 * A leaf: a pointed oval with a little thickness, lying flat (its face up), its stalk end at the origin and its tip out
 * along +x. `lift` raises its tip (negative droops it), `cup` its edges; `round` near 0 makes it rounder.
 */
export function leaf(long: number, wide: number, o: { lift?: number; cup?: number; thick?: number; round?: number; seg?: [number, number] } = {}): BufferGeometry {
  const { lift = 0, cup = 0, thick = 0.12, round = 0.35 } = o;
  // (Round its middle, and along its length; small leaves need few.)
  const [around, along] = o.seg ?? (long < 2.6 ? [5, 4] : [8, 6]);
  const g = new SphereGeometry(1, around, along);
  g.rotateZ(-Math.PI / 2);
  const fat = (u: number): number => Math.pow(Math.max(0, 1 - u * u), round);
  return bend(g, (p) => {
    const u = p.x;
    const x = ((u + 1) / 2) * long;
    const z = p.z * (wide / 2) * fat(u) * (1 - 0.15 * u);
    const y = p.y * (thick / 2) * (0.35 + 0.65 * fat(u));
    p.set(x, y + lift * (x / long) ** 2 + cup * (z / (wide / 2)) ** 2, z);
  });
}

/** A thin petal or wing (seen from both sides): base at the origin, along +y, its face toward +z. */
export function petal(long: number, wide: number, cup = 0, curl = 0): BufferGeometry {
  const w = wide * 0.75;
  const s = new Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(w, long * 0.2, w, long * 0.9, 0, long);
  s.bezierCurveTo(-w, long * 0.9, -w, long * 0.2, 0, 0);
  const g = new ShapeGeometry(s, 3);
  const at = g.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i);
    const y = at.getY(i);
    at.setZ(i, cup * (x / (wide / 2)) ** 2 + curl * (y / long) ** 2);
  }
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  return g;
}

/** A small seeded random, so a seed always gives the same plant. */
export function rand(seed: number): () => number {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A shape built in room units, wrapped so the caller can move, turn and size the outer group freely. */
export function wrap(inner: Group): Group {
  inner.scale.setScalar(RU);
  const g = new Group();
  g.add(inner);
  return g;
}
/** A clone of a cached shape, turned and sized a little by its seed (seed 0 is as built). */
export function vary(base: Group, seed: number, turn: number, size: number): Group {
  const g = base.clone();
  if (!seed) return g;
  const r = rand(seed);
  const inner = g.children[0]!;
  inner.rotation.y = (r() - 0.5) * 2 * turn;
  inner.scale.setScalar(RU * (1 + (r() - 0.5) * 2 * size));
  return g;
}

/** A few tiny flies hovering round a point: dark bodies, pale see-through wings. */
export function flies(p: Parts, cx: number, cy: number, cz: number, spread = 1.8): void {
  const body = mat('#2a2320', 0.6);
  const wing = mat('#e8eef3', 0.3, { two: true, clear: 0.55 });
  const spots: [number, number, number, number][] = [
    [0.9, 0.6, 0.3, 0.4],
    [-0.7, 1.1, 0.6, 2.2],
    [0.2, 1.6, -0.8, 4.0],
  ];
  for (const [x, y, z, a] of spots) {
    const at = mul(tf(cx + x * spread, cy + y * spread * 0.6, cz + z * spread), turnY(a));
    p.add(ball(0.17, 6, 4), body, mul(at, tf(0, 0, 0, 0, 0, 0, [1.4, 0.8, 0.8])));
    for (const side of [-1, 1]) p.add(petal(0.4, 0.22), wing, mul(at, tf(0, 0.1, side * 0.05, side * -1.1, 0, 0.5)));
  }
}

// ---------- Colours ----------

const SOIL = '#6e4c34';
const STEM = '#6c9448';
const LEAF = '#5c8c43';
const LEAF_DEEP = '#477236';
const TIRED_LEAF = '#8a8a4c';
/** Tomato and apple, by state: lightness rises from unripe to ripe and falls again to overripe. */
const UNRIPE = '#4c6a2a';
const RIPE_TOMATO = '#f56f48';
const OVER_TOMATO = '#8c4434';
/** GF step C: rotten, darker again (lightness, not a new hue). */
const ROTTEN_TOMATO = '#4a2b24';
const UNRIPE_APPLE = '#526e2c';
const RIPE_APPLE = '#f27a56';
const OVER_APPLE = '#83503a';
const FLESH = '#f1c08e';

/** A low mound of earth round a plant's foot. */
function soil(p: Parts, r = 2.4): void {
  p.add(lathe(smooth([[r, 0], [r * 0.7, 0.35], [r * 0.3, 0.55], [0, 0.6]], 6), 10), mat(SOIL, 1));
}

// ---------- Fruit ----------

/** A tomato, its foot at the origin. Unripe: small, faceted, matte, dark. Ripe: full, smooth, glossy, lighter. Overripe: slumped and split. */
function tomatoFruit(p: Parts, at: Matrix4, state: 'green' | 'ripe' | 'overripe' | 'rotten'): void {
  const calyx = mat(LEAF_DEEP, 0.8);
  if (state === 'green') {
    const r = 1.0;
    p.add(ball(r, 7, 5), mat(UNRIPE, 0.95, { flat: true }), mul(at, tf(0, r * 0.85, 0, 0, 0, 0, [1, 0.85, 1])));
    for (let i = 0; i < 5; i++) p.add(leaf(0.7, 0.3, { lift: 0.15 }), calyx, mul(at, tf(0, r * 1.65, 0, 0, (i / 5) * Math.PI * 2, 0.2)));
    return;
  }
  const r = 1.6;
  const ribbed = (slump: number): BufferGeometry =>
    bend(ball(1, 12, 9), (q) => {
      const a = Math.atan2(q.z, q.x);
      const k = 1 + 0.05 * Math.cos(5 * a) * (1 - q.y * q.y);
      const sag = q.y < 0 ? 1 + slump * -q.y : 1;
      q.set(q.x * k * sag, q.y * (1 - slump * 0.55), q.z * k * sag);
    });
  if (state === 'ripe') {
    p.add(ribbed(0), mat(RIPE_TOMATO, 0.22), mul(at, tf(0, r * 0.84, 0, 0, 0, 0, [r, r * 0.84, r])));
    for (let i = 0; i < 5; i++) p.add(leaf(0.9, 0.35, { lift: 0.2 }), calyx, mul(at, tf(0, r * 1.66, 0, 0, (i / 5) * Math.PI * 2, 0.15)));
    return;
  }
  if (state === 'rotten') {
    // GF step C (note 12): rotten: shrivelled, deeply puckered all round, sunk nearly flat, its skin matte and darkest; no
    // split flesh (it has dried), its calyx a few shrunken brown wisps lying flat. Told from overripe by shape first.
    const shrivel = bend(ball(1, 14, 9), (q) => {
      const a = Math.atan2(q.z, q.x);
      const k = 1 + (0.13 * Math.cos(9 * a) + 0.06 * Math.cos(4 * a + 1)) * (1 - q.y * q.y);
      const sag = q.y < 0 ? 1 + 0.25 * -q.y : 1;
      q.set(q.x * k * sag, q.y * 0.32 - (q.y > 0.6 ? 0.12 * (q.y - 0.6) : 0), q.z * k * sag);
    });
    const rh = r * 0.84 * 0.32;
    p.add(shrivel, mat(ROTTEN_TOMATO, 0.95), mul(at, tf(0, rh, 0, 0, 0, 0, [r * 1.05, r * 0.84, r * 1.05])));
    for (let i = 0; i < 3; i++) p.add(leaf(0.5, 0.18, { lift: -0.3 }), mat(TIRED_LEAF, 0.95), mul(at, tf(0, rh * 1.9, 0, 0, (i / 3) * Math.PI * 2 + 0.4, -0.05)));
    return;
  }
  // Overripe: low and wide, its skin dull and dark, split open on top to pale flesh.
  const h = r * 0.84 * 0.45;
  p.add(ribbed(0.35), mat(OVER_TOMATO, 0.65), mul(at, tf(0, h, 0, 0, 0, 0, [r * 1.1, r * 0.84, r * 1.1])));
  const top = h + r * 0.84 * 0.81;
  p.add(ball(1, 10, 6), mat(FLESH, 0.7), mul(at, tf(0.15, top - 0.12, 0.25, 0, 0.5, 0, [1.1, 0.3, 0.42])));
  for (let i = 0; i < 4; i++) p.add(leaf(0.8, 0.3, { lift: -0.25 }), mat(TIRED_LEAF, 0.9), mul(at, tf(-0.55, top - 0.1, -0.35, 0, (i / 4) * Math.PI * 2, -0.1)));
}

/** The apple's profile (the game's own, view3d/shapes-food.ts), its foot at 0, about 1 across and 0.77 tall. */
const APPLE = smooth([[0, 0.07], [0.1, 0.035], [0.22, 0], [0.36, 0.04], [0.47, 0.15], [0.52, 0.32], [0.5, 0.5], [0.43, 0.65], [0.3, 0.75], [0.17, 0.77], [0.07, 0.72], [0, 0.68]], 16);
const APPLE_LOW = smooth([[0, 0.07], [0.22, 0], [0.47, 0.15], [0.52, 0.32], [0.5, 0.5], [0.3, 0.75], [0.07, 0.72], [0, 0.68]], 9);
/** An apple, its foot at `at` (HT: exported for ht-shapes.ts; `leafToo` false is the tree's lighter shape). */
export function appleFruit(p: Parts, at: Matrix4, state: 'unripe' | 'ripe' | 'overripe', leafToo = true): void {
  // (On the tree, a lighter shape: there are many, and they are far.)
  const prof = leafToo ? APPLE : APPLE_LOW;
  const segs = leafToo ? 14 : 10;
  const stalk = mat('#5e4630', 0.9);
  if (state === 'unripe') {
    const s = 2.0;
    p.add(lathe(prof, 8), mat(UNRIPE_APPLE, 0.95, { flat: true }), mul(at, tf(0, 0, 0, 0, 0, 0, s)));
    p.add(tube([[0, 0.65 * s, 0], [0.03, 0.95 * s, 0]], 0.09), stalk, at);
    return;
  }
  const s = 3.0;
  if (state === 'ripe') {
    p.add(lathe(prof, segs), mat(RIPE_APPLE, 0.25), mul(at, tf(0, 0, 0, 0, 0, 0, s)));
    p.add(tube([[0, 0.62 * s, 0], [0.04, 0.82 * s, 0], [0.18, 0.95 * s, 0]], 0.09), stalk, at);
    if (leafToo) p.add(leaf(1.1, 0.5, { lift: 0.15, cup: 0.05 }), mat(LEAF_DEEP, 0.7), mul(at, tf(0.18, 0.93 * s, 0, 0, -0.5, 0.2)));
    return;
  }
  // Overripe: slumped, wrinkled and dull, split on its side to pale flesh, its stalk bent over; flies.
  const g = bend(lathe(APPLE, 14), (q) => {
    const a = Math.atan2(q.z, q.x);
    const wob = 1 + 0.06 * Math.sin(a * 7) * (q.y / 0.77);
    q.set(q.x * 1.18 * wob, q.y * 0.6, q.z * 1.18 * wob);
  });
  p.add(g, mat(OVER_APPLE, 0.7), mul(at, tf(0, 0, 0, 0, 0, 0, s)));
  p.add(ball(1, 10, 6), mat(FLESH, 0.75), mul(at, tf(0.3, 0.55, 1.62, 0.9, 0.25, 0, [0.85, 0.32, 0.3])));
  p.add(tube([[0, 0.4 * s, 0], [0.1, 0.55 * s, 0], [0.35, 0.58 * s, 0]], 0.09), stalk, at);
  flies(p, 0, 1.9, 0, 1.3);
}

// ---------- Dayflower ----------

const PETAL_GOLD = '#f2b632';
const SEED_FACE = '#4a3324';
const SEED_FACE_LIGHT = '#6e4d2e';

/** The dayflower's head, its face toward +z and its back (where the stalk joins) at the origin. (HT: exported, for its spin.) */
export function dayHead(p: Parts, at: Matrix4, wilt = false, size = 1): void {
  const a = mul(at, tf(0, 0, 2.4 * size, 0, 0, 0, size));
  const face = mul(a, turnX(Math.PI / 2));
  p.add(lathe(smooth([[3.7, 0], [3.2, 0.4], [1.8, 0.8], [0, 0.95]], 8), 16), mat(wilt ? '#3a2a1e' : SEED_FACE, 0.95), face);
  p.add(lathe(smooth([[0.45, -2.4], [0.8, -1.7], [2.2, -1.2], [3.4, -0.6], [3.7, 0]], 8), 14), mat(wilt ? TIRED_LEAF : STEM, 0.85), face);
  if (!wilt) p.add(lathe([[1.4, 0.75], [0.8, 1.0], [0, 1.08]], 12), mat(SEED_FACE_LIGHT, 0.95), face);
  else p.add(lumpy(ball(1, 12, 8), 0.12, 6), mat('#3a2a1e', 1), mul(face, tf(0, 0.6, 0, 0, 0, 0, [3.2, 0.7, 3.2])));
  const rings = wilt ? [{ n: 10, r: 3.1, z: -0.2, long: 2.0, tilt: 1.0, off: 0 }] : [
    { n: 13, r: 3.0, z: -0.15, long: 3.8, tilt: 0.25, off: 0 },
    { n: 13, r: 2.8, z: -0.4, long: 3.4, tilt: 0.05, off: 0.5 },
  ];
  const pm = mat(wilt ? '#b39056' : PETAL_GOLD, 0.7, { two: true });
  for (const ring of rings) {
    for (let i = 0; i < ring.n; i++) {
      const th = ((i + ring.off) / ring.n) * Math.PI * 2;
      p.add(petal(ring.long, wilt ? 1.1 : 1.5, 0.25, wilt ? 0.4 : 0.3), pm, mul(a, tf(0, 0, ring.z, 0, 0, th), tf(0, ring.r, 0, ring.tilt)));
    }
  }
}

function heartLeaf(p: Parts, at: Matrix4, long: number, m = mat(LEAF, 0.8)): void {
  p.add(tube([[0, 0, 0], [long * 0.15, 0.1, 0]], 0.15), m, at);
  p.add(leaf(long, long * 0.75, { lift: -long * 0.18, cup: long * 0.07, round: 0.25 }), m, mul(at, tf(long * 0.12, 0, 0)));
}

/** A seed bag tied at the neck, with a dayflower on its front. Its foot at the origin, about 4 tall. */
function seedBag(p: Parts, at: Matrix4): void {
  const sack = lumpy(lathe(smooth([[0, 0], [1.6, 0.05], [2.0, 0.6], [2.05, 1.9], [1.6, 2.85], [0.8, 3.3], [0.75, 3.5], [1.15, 3.85], [0.9, 4.1], [0, 4.15]], 20), 12), 0.06, 3);
  p.add(sack, mat('#c7a46e', 1), at);
  p.add(new TorusGeometry(0.8, 0.13, 5, 12), mat('#7a5232', 0.9), mul(at, tf(0, 3.38, 0, Math.PI / 2)));
  // The picture on its front: a little golden flower with a dark middle.
  for (let i = 0; i < 8; i++) p.add(petal(0.55, 0.32), mat(PETAL_GOLD, 0.7, { two: true }), mul(at, tf(0, 1.6, 2.06, 0, 0, (i / 8) * Math.PI * 2), tf(0, 0.2, 0)));
  p.add(ball(0.25, 8, 6), mat(SEED_FACE, 0.95), mul(at, tf(0, 1.6, 2.06, 0, 0, 0, [1, 1, 0.4])));
}

function dayflower(stage: string): Group {
  const p = new Parts();
  const stem = mat(STEM, 0.8);
  if (stage === 'seedbag') {
    seedBag(p, new Matrix4());
    return p.group();
  }
  soil(p);
  if (stage === 'seed') {
    // (GA, the game: a small dark seed pushed into the soil, its top showing.)
    p.add(ball(0.55, 8, 6), mat('#4a3324', 0.8), tf(0, 0.55, 0, 0.3, 0, 0, [0.8, 0.5, 1.4]));
    return p.group();
  }
  if (stage === 'stalk' || stage === 'bud') {
    // (GA, the game: the tall leafy stalk; a bud on top once it has one.)
    p.add(tube([[0, 0, 0], [0.2, 7, 0], [0, 14, 0]], 0.5, 0.3), stem);
    [3.5, 6.5, 9.5, 12].forEach((h, i) => heartLeaf(p, tf(0, h, 0, 0, i * 2.4 + 0.4, 0.35), 4.6 - i * 0.6));
    if (stage === 'bud') {
      p.add(lathe(smooth([[0, 0], [0.9, 0.5], [1.0, 1.1], [0.5, 1.8], [0, 2.1]], 8), 10), mat(STEM, 0.8), tf(0, 13.8, 0));
      for (let i = 0; i < 6; i++) p.add(leaf(1.2, 0.5, { lift: 0.5 }), mat(LEAF_DEEP, 0.8), tf(0, 14.1, 0, 0, i, 0.6));
    } else p.add(ball(0.5, 8, 6), stem, tf(0, 14, 0));
    return p.group();
  }
  if (stage === 'withers') {
    // (GA, the game: what is left once the seeds have dropped: a dry stalk bowed low, a bare head, its leaves curled.)
    const dry = mat('#9a8456', 0.95);
    p.add(tube([[0, 0, 0], [0.3, 8, 0], [0.6, 14, 1.2], [1.2, 17, 4.0], [1.4, 16, 6.0]], 0.6, 0.35), dry);
    [3, 6.5, 10].forEach((h, i) => heartLeaf(p, tf(0, h, 0, 0, i * 2.4 + 0.4, -0.7), 4.6 - i * 0.6, mat('#a8915c', 0.95)));
    p.add(lathe(smooth([[1.8, 0], [1.4, 0.4], [0.6, 0.7], [0, 0.75]], 6), 12), mat('#5a4632', 1), mul(tf(1.4, 16, 6.0), turnX(1.5)));
    return p.group();
  }
  if (stage === 'sprout') {
    p.add(tube([[0, 0, 0], [0.1, 2, 0], [0, 3.6, 0]], 0.25, 0.2), stem);
    for (const s of [0, Math.PI]) p.add(leaf(2.2, 1.3, { lift: 0.5, cup: 0.15, round: 0.25 }), mat(LEAF, 0.8), mul(tf(0, 3.5, 0, 0, s + 0.3, 0.3)));
    return p.group();
  }
  if (stage === 'young') {
    p.add(tube([[0, 0, 0], [0.2, 7, 0], [0, 14, 0]], 0.5, 0.3), stem);
    [3.5, 6.5, 9.5, 12].forEach((h, i) => heartLeaf(p, tf(0, h, 0, 0, i * 2.4 + 0.4, 0.35), 4.6 - i * 0.6));
    p.add(lathe(smooth([[0, 0], [0.9, 0.5], [1.0, 1.1], [0.5, 1.8], [0, 2.1]], 8), 10), mat(STEM, 0.8), tf(0, 13.8, 0));
    for (let i = 0; i < 6; i++) p.add(leaf(1.2, 0.5, { lift: 0.5 }), mat(LEAF_DEEP, 0.8), tf(0, 14.1, 0, 0, i, 0.6));
    return p.group();
  }
  // (GA, the game: '-bare' is the stalk alone, its head drawn apart as the thing of its own that is picked: `livePart`.)
  if (stage === 'flower' || stage === 'flower-bare') {
    p.add(tube([[0, 0, 0], [0.3, 9, 0], [0, 18, 0], [-0.6, 25, 0.3], [-1.0, 26.8, 0.6]], 0.75, 0.45), stem);
    [4, 8, 12, 15.5, 19, 22].forEach((h, i) => heartLeaf(p, tf(0, h, 0, 0, i * 2.4 + 0.4, 0.3), 7 - i * 0.6));
    // The head tilts up and toward the upper left, where the light comes from.
    if (stage === 'flower') dayHead(p, FLOWER_HEAD);
    return p.group();
  }
  // Seed head: the stalk bowed over, the head hanging heavy, the last petals dry and turned back, the leaves tired.
  p.add(tube([[0, 0, 0], [0.2, 10, 0], [0.2, 19, 0.4], [0.5, 23.5, 1.8], [0.6, 24.8, 3.6], [0.6, 24.2, 5.0]], 0.75, 0.45), mat('#7f8f4a', 0.85));
  [4, 8, 12, 16, 19.5].forEach((h, i) => heartLeaf(p, tf(0, h, 0, 0, i * 2.4 + 0.4, -0.25), 6.4 - i * 0.6, mat(TIRED_LEAF, 0.9)));
  if (stage !== 'seedhead-bare') dayHead(p, SEED_HEAD, true, 1.08);
  return p.group();
}

/** Where the dayflower's head is on its stalk, in flower (facing the light) and gone to seed (hanging). */
/** Where the dayflower's open head sits over its foot (HT: exported, for its spin). */
export const FLOWER_HEAD = mul(tf(-1.0, 26.8, 0.6), turnY(-0.45), turnX(-0.5));
const SEED_HEAD = mul(tf(0.6, 24.2, 5.0), turnX(1.4));
/** How high the head is over the plant's foot (room units), in flower and gone to seed: where a tap finds it. */
export const HEAD_UP = { flower: 26.8, seedhead: 24.2 } as const;

// ---------- Tomato ----------

/** The tomato bush, about 14 tall: a stem, side shoots and leaflets. Tired, it droops and yellows. */
function tomatoBush(p: Parts, tired: boolean): void {
  const stem = mat(tired ? '#7d8a4a' : STEM, 0.8);
  const lm = mat(tired ? TIRED_LEAF : LEAF, 0.85);
  const droop = tired ? -1.1 : -0.3;
  p.add(tube([[0, 0, 0], [0.3, 5, 0], [-0.2, 10, 0.2], [0, 13.5, 0]], 0.42, 0.2), stem);
  const shoots: [number, number, number][] = [
    [3, 0.4, 4.0],
    [5, 2.6, 4.2],
    [7, 4.6, 4.0],
    [9, 1.5, 3.6],
    [10.8, 3.6, 3.2],
    [12.5, 5.6, 2.6],
  ];
  for (const [h, a, long] of shoots) {
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const lift = tired ? 0.2 : 1.6;
    p.add(tube([[0, h, 0], [dx * long * 0.5, h + lift * 0.7, dz * long * 0.5], [dx * long, h + lift, dz * long]], 0.2, 0.1, 5), stem);
    for (const [k, side] of [[0.45, 1], [0.7, -1], [1, 0]] as const) {
      const at = tf(dx * long * k, h + lift * k, dz * long * k, 0, -a + side * 0.9, 0.1);
      p.add(leaf(2.4, 1.3, { lift: droop, cup: 0.2, seg: [6, 4] }), lm, at);
    }
  }
}

function tomato(stage: string): Group {
  const p = new Parts();
  soil(p);
  if (stage === 'seed') {
    // (GA, the game: a seed just pushed into the soil, its top showing.)
    p.add(ball(0.55, 8, 6), mat('#d9c08a', 0.7), tf(0, 0.55, 0, 0.3, 0, 0, [1, 0.6, 1.4]));
    return p.group();
  }
  if (stage === 'sprout') {
    p.add(tube([[0, 0, 0], [0, 3, 0]], 0.25, 0.18), mat(STEM, 0.8));
    for (let i = 0; i < 4; i++) p.add(leaf(1.8, 0.9, { lift: 0.3, cup: 0.15 }), mat(LEAF, 0.85), tf(0, 2.2 + (i % 2) * 0.7, 0, 0, i * 1.6, 0.35));
    return p.group();
  }
  tomatoBush(p, stage === 'overripe');
  const stalk = mat(LEAF_DEEP, 0.8);
  // (GA, the game: the bush by its phase, its fruit drawn apart, as things of their own.)
  if (stage === 'bush') return p.group();
  if (stage === 'flowering' || stage === 'fruiting') {
    // Small pale-gold star flowers, their petals swept back, on short stalks; fruiting, a few are left and stalks wait.
    const spots: [number, number, number][] = [[1.6, 9.8, 1.2], [-1.4, 11.2, 0.9], [0.4, 12.4, -1.6], [2.4, 7.6, -0.6], [-2.2, 8.4, -1.2]];
    const petalM = mat('#f4d35e', 0.6, { two: true });
    spots.forEach(([x, y, z], i) => {
      p.add(tube([[x * 0.4, y + 1.2, z * 0.4], [x, y + 0.5, z], [x, y, z]], 0.1), stalk);
      if (stage === 'fruiting' && i % 2) return;
      for (let k = 0; k < 5; k++) p.add(petal(0.9, 0.45, 0.1, -0.3), petalM, mul(tf(x, y, z), turnX(Math.PI), tf(0, 0, 0, 0, 0, (k / 5) * Math.PI * 2), tf(0, 0.15, 0, -0.9)));
      p.add(ball(0.22, 6, 4), mat('#c9a53a', 0.7), tf(x, y - 0.25, z));
    });
    return p.group();
  }
  if (stage === 'green') {
    // Up to 3 small hard fruit, held close and high.
    const at: [number, number, number][] = [[1.6, 8.0, 1.2], [-1.4, 9.6, 0.9], [0.4, 10.8, -1.6]];
    for (const [x, y, z] of at) tomatoFruit(p, tf(x, y - 1.8, z), 'green');
    return p.group();
  }
  if (stage === 'ripe') {
    // Three full, glossy fruit, hanging lower on their stalks.
    const at: [number, number, number][] = [[1.8, 4.2, 1.6], [-1.9, 5.6, 1.1], [0.6, 6.8, -2.0]];
    for (const [x, y, z] of at) {
      p.add(tube([[x * 0.5, y + 4.2, z * 0.5], [x, y + 3.6, z], [x, y + 3.2, z]], 0.12), stalk);
      tomatoFruit(p, tf(x, y, z), 'ripe');
    }
    return p.group();
  }
  // Overripe: one fallen and split on the ground, two slumped low on the bush; a few tiny flies.
  tomatoFruit(p, tf(2.2, 0.25, 2.2), 'overripe');
  tomatoFruit(p, tf(-1.9, 2.6, 1.0, 0, 0, 0.3), 'overripe');
  tomatoFruit(p, tf(0.5, 3.4, -2.0, 0.2), 'overripe');
  flies(p, 1.2, 2.4, 1.4, 1.6);
  return p.group();
}

// ---------- Brassica ----------

const BRASSICA_LEAF = '#5f8c74';

/**
 * The brassica. Stages: 'leaves', 'head', 'flowering'; HT adds 'leaves-1' to 'leaves-6' (that many big leaves picked, a
 * pale cut stub where each was) and 'cut' (the head picked: its leaves round a pale cut stump).
 */
function brassica(stage: string): Group {
  if (stage.includes(':')) return brassicaCount(stage);
  const p = new Parts();
  soil(p, 2.8);
  const lm = mat(BRASSICA_LEAF, 0.7);
  const pale = mat('#9db884', 0.8);
  p.add(tube([[0, 0, 0], [0, 3.5, 0]], 0.9, 0.7, 8), pale);
  const picked = stage.startsWith('leaves-') ? Math.min(6, Math.max(0, Number(stage.slice(7)) || 0)) : 0;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    // (Picked leaves go round the plant, every other one first, so what is left stays even.)
    const gone = picked > 0 && [0, 3, 5, 1, 4, 6, 2].indexOf(i) < picked;
    if (gone) p.add(tube([[0, 0, 0], [0.9, 0.25, 0]], 0.42, 0.34, 6, 2), mat('#d9e3bf', 0.8), tf(0, 1.4 + (i % 3) * 0.6, 0, 0, a, 0.22));
    else p.add(leaf(6.4, 4.4, { lift: 1.4, cup: 0.8, round: 0.22, thick: 0.18 }), lm, tf(0, 1.4 + (i % 3) * 0.6, 0, 0, a, 0.22));
  }
  if (stage === 'cut') {
    // A short stalk cut flat, its pale round face up, the small inner leaves still round it.
    p.add(lathe([[0.8, 3.2], [1.3, 3.9], [1.25, 4.2], [0, 4.2]], 12), mat('#e4ebcf', 0.85));
    for (let i = 0; i < 4; i++) p.add(leaf(3.0, 2.0, { lift: 1.4, cup: 0.5, round: 0.22 }), lm, tf(0, 3.0, 0, 0, i * 1.6 + 0.5, 0.9));
    return p.group();
  }
  if (stage === 'leaves' || picked > 0) {
    for (let i = 0; i < 4; i++) p.add(leaf(3.6, 2.4, { lift: 1.6, cup: 0.5, round: 0.22 }), lm, tf(0, 3.0, 0, 0, i * 1.6 + 0.5, 0.9));
    return p.group();
  }
  // The head: a firm dome of florets on a pale stalk.
  const open = stage === 'flowering';
  p.add(lathe(smooth([[0.8, 3.2], [2.2, 4.0], [2.6, 4.8], [0, 5.4]], 8), 12), mat('#a9c08a', 0.8));
  const floret = mat(open ? '#5a8446' : '#3f6b3c', 1);
  const spots: [number, number, number][] = [[0, 0, 6.0]];
  for (let i = 0; i < 7; i++) spots.push([(i / 7) * Math.PI * 2, open ? 2.4 : 1.8, open ? 5.0 : 5.3]);
  spots.forEach(([a, r, y], i) => p.add(lumpy(ball(1, 8, 6), 0.12, 5, i), floret, tf(Math.cos(a) * r, y, Math.sin(a) * r, 0, 0, 0, open ? 0.9 : 1.25)));
  if (!open) return p.group();
  // Flowering: thin stalks rise out of the loosened head, each with a spray of small pale-yellow flowers.
  const fl = mat('#f2d653', 0.7);
  const st = mat('#86a35a', 0.8);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    const r = 1.2 + (i % 2) * 0.9;
    const top: [number, number, number] = [Math.cos(a) * (r + 0.8), 8.2 + (i % 3) * 0.7, Math.sin(a) * (r + 0.8)];
    p.add(tube([[Math.cos(a) * r * 0.6, 5.6, Math.sin(a) * r * 0.6], top], 0.12, 0.08, 5), st);
    for (let j = 0; j < 3; j++) p.add(ball(0.42, 5, 4), fl, tf(top[0] + Math.cos(j * 2.1) * 0.45, top[1] + (j % 2) * 0.35, top[2] + Math.sin(j * 2.1) * 0.45));
  }
  return p.group();
}

/**
 * HT slice 3, the game's page: the brassica by the rules' own counts. Stage `base:leaves:flowers`, base 'leaves' (its
 * small inner leaves at the top, where a head grows: a head hung on it is drawn on its own), 'cut' (the head taken: a
 * pale cut stump) or 'flowering' (the loosened head, with `flowers` of its four sprays left). Six big leaves round it,
 * `leaves` of them still on and a pale stub where each was eaten (every other one first, so what is left stays even).
 */
function brassicaCount(stage: string): Group {
  const [base, nl, nf] = stage.split(':');
  const leaves = Math.max(0, Math.min(6, Number(nl) || 0));
  const flowers = Math.max(0, Math.min(4, Number(nf) || 0));
  const p = new Parts();
  soil(p, 2.8);
  const lm = mat(BRASSICA_LEAF, 0.7);
  p.add(tube([[0, 0, 0], [0, 3.5, 0]], 0.9, 0.7, 8), mat('#9db884', 0.8));
  const order = [0, 3, 1, 4, 2, 5];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const on = order.indexOf(i) < leaves;
    const t = tf(0, 1.4 + (i % 3) * 0.6, 0, 0, a, 0.22);
    if (on) p.add(leaf(6.4, 4.4, { lift: 1.4, cup: 0.8, round: 0.22, thick: 0.18 }), lm, t);
    else p.add(tube([[0, 0, 0], [0.9, 0.25, 0]], 0.42, 0.34, 6, 2), mat('#d9e3bf', 0.8), t);
  }
  if (base === 'cut') {
    p.add(lathe([[0.8, 3.2], [1.3, 3.9], [1.25, 4.2], [0, 4.2]], 12), mat('#e4ebcf', 0.85));
    for (let i = 0; i < 4; i++) p.add(leaf(3.0, 2.0, { lift: 1.4, cup: 0.5, round: 0.22 }), lm, tf(0, 3.0, 0, 0, i * 1.6 + 0.5, 0.9));
    return p.group();
  }
  if (base !== 'flowering') {
    for (let i = 0; i < 4; i++) p.add(leaf(3.6, 2.4, { lift: 1.6, cup: 0.5, round: 0.22 }), lm, tf(0, 3.0, 0, 0, i * 1.6 + 0.5, 0.9));
    return p.group();
  }
  // In flower: the loosened head, and a tall spray of small pale flowers for each flower left (four round it).
  p.add(lathe(smooth([[0.8, 3.2], [2.2, 4.0], [2.6, 4.8], [0, 5.4]], 8), 12), mat('#a9c08a', 0.8));
  const floret = mat('#5a8446', 1);
  const spots: [number, number, number][] = [[0, 0, 6.0]];
  for (let i = 0; i < 7; i++) spots.push([(i / 7) * Math.PI * 2, 2.4, 5.0]);
  spots.forEach(([a, r, y], i) => p.add(lumpy(ball(1, 8, 6), 0.12, 5, i), floret, tf(Math.cos(a) * r, y, Math.sin(a) * r, 0, 0, 0, 0.9)));
  const fl = mat('#f2d653', 0.7);
  const st = mat('#86a35a', 0.8);
  for (let i = 0; i < flowers; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.3;
    const r = 1.6;
    const top: [number, number, number] = [Math.cos(a) * (r + 0.9), 8.4 + (i % 2) * 0.8, Math.sin(a) * (r + 0.9)];
    p.add(tube([[Math.cos(a) * r * 0.6, 5.6, Math.sin(a) * r * 0.6], top], 0.13, 0.09, 5), st);
    for (let j = 0; j < 4; j++) p.add(ball(0.46, 5, 4), fl, tf(top[0] + Math.cos(j * 1.6) * 0.5, top[1] + (j % 2) * 0.4, top[2] + Math.sin(j * 1.6) * 0.5));
  }
  return p.group();
}

// ---------- Melon ----------

function vine(p: Parts): void {
  const stem = mat(STEM, 0.8);
  const path: [number, number, number][] = [[-6.5, 0.35, -2.2], [-3.5, 0.4, 0.4], [0, 0.35, -0.6], [3.2, 0.4, 1.2], [6.5, 0.35, -0.6]];
  p.add(tube(path, 0.32, 0.22, 6, 20), stem);
  const lm = mat(LEAF, 0.85);
  const at: [number, number, number, number][] = [[-5.2, 0.45, -1.2, 2.2], [-2.0, 0.5, 0.2, -1.0], [1.4, 0.45, 0.4, 1.6], [4.6, 0.5, 0.6, -1.9], [-0.8, 0.5, -0.9, 0.4]];
  for (const [x, y, z, a] of at) p.add(leaf(3.4, 3.2, { lift: 0.6, cup: 0.35, round: 0.18, thick: 0.14 }), lm, tf(x, y, z, 0, a, 0.15));
  // Tendril curls: little springs off the vine.
  for (const [x, z, s] of [[-3.0, 0.6, 1], [2.4, 1.0, -1], [5.6, -0.2, 1]] as const) {
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= 10; i++) {
      const t = (i / 10) * Math.PI * 3;
      pts.push([x + Math.cos(t) * 0.45 * s, 0.4 + i * 0.09, z + Math.sin(t) * 0.45]);
    }
    p.add(tube(pts, 0.08, 0.05, 4, 24), stem);
  }
  // One small yellow flower.
  for (let i = 0; i < 5; i++) p.add(petal(0.7, 0.55, 0.1), mat('#f2d050', 0.7, { two: true }), tf(-3.4, 0.6, -0.8, -Math.PI / 2, 0, 0, 1).multiply(tf(0, 0, 0, 0, 0, (i / 5) * Math.PI * 2)).multiply(tf(0, 0.1, 0, 0.6)));
}

const MELON_RIND = '#dcc98c';

function bigMelon(): BufferGeometry {
  return lumpy(ball(1, 16, 11), 0.015, 9);
}

function melon(stage: string): Group {
  const p = new Parts();
  vine(p);
  if (stage === 'vine') return p.group();
  if (stage === 'small') {
    p.add(ball(1, 12, 9), mat('#7f9c58', 0.85), tf(0.6, 1.6, 2.0, 0, 0.4, 0, [2.1, 1.65, 1.85]));
    return p.group();
  }
  if (stage === 'big') {
    p.add(bigMelon(), mat(MELON_RIND, 0.5), tf(0.4, 3.5, 2.2, 0, 0.4, 0, [4.6, 3.6, 4.2]));
    p.add(tube([[0.4, 7.0, 2.2], [0.6, 7.6, 2.0], [1.2, 7.7, 1.8]], 0.2, 0.15), mat('#8a7a4a', 0.9));
    return p.group();
  }
  // Cracked: fallen open in two halves, cut faces up, showing pale flesh and seeds.
  halves(p, tf(0.4, 0, 2.6));
  return p.group();
}

/** A sweet melon cracked in two halves, their faces tilted up. About 11 across. */
function halves(p: Parts, at: Matrix4): void {
  const rind = mat(MELON_RIND, 0.5);
  const flesh = mat('#f2a85e', 0.6);
  const seed = mat('#f6ead0', 0.5);
  const R: [number, number, number] = [4.2, 3.4, 4.0];
  for (const side of [0, Math.PI]) {
    // The half on z >= 0, its cut face toward -z, then tipped back so that face looks up and out.
    const h = mul(at, turnY(side + 0.5), tf(0, 3.65, 1.4, 0.7), tf(0, 0, 0, 0, 0, 0, R));
    const shell = new SphereGeometry(1, 14, 9, 0, Math.PI);
    p.add(shell, rind, h);
    p.add(new CircleGeometry(0.97, 16), flesh, mul(h, tf(0, 0, -0.005, 0, Math.PI, 0)));
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      p.add(ball(1, 6, 4), seed, mul(h, tf(Math.cos(a) * 0.3, Math.sin(a) * 0.3, -0.03, 0, 0, a, [0.1, 0.05, 0.03])));
    }
  }
}

// ---------- Corn ----------

const CORN_LEAF = '#6a9a4c';

function cornLeaves(p: Parts, nodes: [number, number][]): void {
  const lm = mat(CORN_LEAF, 0.8);
  nodes.forEach(([h, long], i) => {
    const a = i * 2.6 + 0.3;
    p.add(leaf(long, Math.max(0.8, long * 0.12), { lift: -long * 0.45, cup: 0.25, thick: 0.1, round: 0.5, seg: long < 5 ? [5, 6] : [5, 10] }), lm, tf(0, h, 0, 0, a, 0.85));
  });
}

function corn(stage: string): Group {
  const p = new Parts();
  soil(p, 2.2);
  const stalk = mat('#7da04f', 0.8);
  if (stage === 'sprout') {
    p.add(tube([[0, 0, 0], [0, 2.6, 0]], 0.3, 0.2), stalk);
    cornLeaves(p, [[1.6, 3.2], [2.4, 2.8]]);
    return p.group();
  }
  if (stage === 'young') {
    p.add(tube([[0, 0, 0], [0.1, 6, 0], [0, 11, 0]], 0.55, 0.3), stalk);
    cornLeaves(p, [[2, 6.5], [4, 6.5], [6, 6], [8, 5.5], [10, 4.5]]);
    return p.group();
  }
  p.add(tube([[0, 0, 0], [0.2, 10, 0], [0, 20, 0], [-0.2, 30, 0]], 0.8, 0.35, 7), stalk);
  // Prop roots at the foot.
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    p.add(tube([[Math.cos(a) * 0.5, 1.4, Math.sin(a) * 0.5], [Math.cos(a) * 1.4, 0, Math.sin(a) * 1.4]], 0.2, 0.15, 5), stalk);
  }
  cornLeaves(p, [[3, 11], [6, 12], [9, 12], [12, 11.5], [15, 11], [18, 10], [21, 9], [24, 7.5], [27, 6]]);
  if (stage === 'tall') return p.group();
  // Cobs in their husks, a pale tip of kernels showing and a tuft of silk; a tassel on top.
  const husk = mat('#a9c26e', 0.8);
  const kernel = mat('#f1d27a', 0.6);
  const silk = mat('#c99d5e', 0.9);
  for (const [h, a] of [[13, 0.9], [17.5, 3.7]] as const) {
    const at = mul(tf(0, h, 0, 0, a, 0), tf(0.6, 0, 0, 0, 0, -0.42));
    p.add(lathe(smooth([[0, 0], [0.9, 0.8], [1.15, 2.6], [0.95, 4.6], [0.45, 6.0], [0, 6.4]], 12), 10), husk, at);
    p.add(lumpy(ball(0.62, 9, 6), 0.06, 14), kernel, mul(at, tf(0, 5.9, 0.35)));
    for (let i = 0; i < 4; i++) p.add(tube([[0, 6.2, 0], [Math.cos(i * 1.6) * 0.6, 7.0, Math.sin(i * 1.6) * 0.6], [Math.cos(i * 1.6) * 1.0, 6.8, Math.sin(i * 1.6) * 1.0]], 0.07, 0.05, 3, 5), silk, at);
  }
  const tassel = mat('#cfb06e', 0.9);
  p.add(tube([[-0.2, 29.5, 0], [-0.2, 34, 0]], 0.14, 0.08, 5), tassel);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    p.add(tube([[-0.2, 30.5 + (i % 2) * 0.8, 0], [-0.2 + Math.cos(a) * 1.4, 32.4, Math.sin(a) * 1.4], [-0.2 + Math.cos(a) * 2.4, 31.8, Math.sin(a) * 2.4]], 0.1, 0.06, 4, 6), tassel);
  }
  return p.group();
}

// ---------- Apple tree ----------

/**
 * Where the tree's apples hang (room units over its foot), as the tree draws them: 16 out on the crown, out of reach, and 4
 * low under it on stalks (`low`), below 18, in a critter's reach. HT: exported so the page can hang the rules' apples there.
 */
export const APPLE_SPOTS: readonly { x: number; y: number; z: number; turn: number; low: boolean; state: 'ripe' | 'unripe' }[] = (() => {
  const out: { x: number; y: number; z: number; turn: number; low: boolean; state: 'ripe' | 'unripe' }[] = [];
  const rr = rand(7);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + rr() * 0.3;
    const up = -0.55 + rr() * 1.15;
    const d = new Vector3(Math.cos(a) * Math.cos(up), Math.sin(up) * 0.9, Math.sin(a) * Math.cos(up));
    out.push({ x: d.x * 24.5, y: 39 + d.y * 23, z: d.z * 24.5, turn: rr() * 6, low: false, state: i % 5 === 2 ? 'unripe' : 'ripe' });
  }
  const low: [number, number, number, 'ripe' | 'unripe'][] = [[9, 14.2, 13, 'ripe'], [-12, 13.6, 9, 'ripe'], [14, 15.2, -4, 'unripe'], [-4, 14.8, 15.5, 'ripe']];
  for (const [x, y, z, state] of low) out.push({ x, y, z, turn: 0, low: true, state });
  return out;
})();

/** The apple tree; HT: `withApples` false leaves its apples off, for a page that hangs the rules' own (APPLE_SPOTS). */
export function appleTree(withApples = true): Group {
  const p = new Parts();
  const bark = mat('#7a5a40', 0.95);
  p.add(lumpy(lathe(smooth([[4.6, 0], [3.4, 0.9], [2.8, 3], [2.5, 10], [2.4, 18], [2.0, 25]], 10), 12), 0.12, 1.5), bark);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    p.add(tube([[Math.cos(a) * 1.5, 0.8, Math.sin(a) * 1.5], [Math.cos(a) * 4.2, 0.1, Math.sin(a) * 4.2]], 0.9, 0.5, 6), bark);
    p.add(tube([[0, 19 + i, 0], [Math.cos(a) * 5, 25 + i, Math.sin(a) * 5], [Math.cos(a) * 9, 31, Math.sin(a) * 9]], 1.1, 0.5, 6), bark);
  }
  // The canopy: one round crown of soft lobes, centred at 40 and about 26 across its radius, its underside down near 15.
  const crown = mat('#5b8c45', 0.9);
  const crownLight = mat('#699a50', 0.9);
  p.add(lumpy(ball(1, 18, 12), 0.03, 3), crown, tf(0, 41, 0, 0, 0, 0, [20, 18, 20]));
  const lobes: [number, number, number, number][] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.2;
    lobes.push([Math.cos(a) * 14.5, 30 + (i % 2) * 3, Math.sin(a) * 14.5, 11.5]);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.9;
    lobes.push([Math.cos(a) * 10, 50 + (i % 2) * 2, Math.sin(a) * 10, 11]);
  }
  lobes.push([0, 56, 0, 9]);
  lobes.forEach(([x, y, z, r], i) => p.add(lumpy(ball(1, 14, 10), 0.035, 3, i), y > 45 ? crownLight : crown, tf(x, y, z, 0, 0, 0, [r, r * 0.88, r])));
  if (!withApples) return p.group();
  // Apples in the crown, out on its surface, mostly ripe, a few still small and hard; and the low ones under it, on their
  // stalks, where a critter can reach (below 18).
  const stalk = mat('#5e4630', 0.9);
  for (const a of APPLE_SPOTS) {
    if (a.low) p.add(tube([[a.x, a.y + 2.2, a.z], [a.x, a.y + 4.6, a.z]], 0.1), stalk);
    appleFruit(p, tf(a.x, a.y, a.z, 0, a.turn, 0), a.state, false);
  }
  return p.group();
}

// ---------- Rose bush ----------

/** Three kinds of rose, told apart by lightness and by how many petals: pale and full, mid and half-open, dark and flat-open. */
const ROSES = [
  { colour: '#f4e8d6', rings: [{ n: 5, tilt: 0.15, long: 1.3 }, { n: 7, tilt: 0.5, long: 1.6 }, { n: 9, tilt: 0.85, long: 1.9 }], heart: true },
  { colour: '#e68c7c', rings: [{ n: 5, tilt: 0.35, long: 1.5 }, { n: 7, tilt: 0.85, long: 1.8 }], heart: true },
  { colour: '#8a2b36', rings: [{ n: 5, tilt: 1.35, long: 1.9 }], heart: false },
] as const;

/** A rose facing +y, its foot at the origin. (HT: exported, for the potted rose.) */
export function rose(p: Parts, at: Matrix4, kind: number): void {
  const k = ROSES[kind % 3]!;
  const pm = mat(k.colour, 0.6, { two: true });
  p.add(lathe(smooth([[0, 0], [0.5, 0.2], [0.45, 0.5], [0, 0.6]], 4), 6), mat(LEAF_DEEP, 0.8), at);
  if (k.heart) p.add(lathe(smooth([[0, 0.3], [0.45, 0.6], [0.4, 1.1], [0, 1.35]], 5), 7), mat(k.colour, 0.6), at);
  else for (let i = 0; i < 6; i++) p.add(ball(0.16, 6, 4), mat('#e8c25a', 0.7), mul(at, tf(Math.cos(i) * 0.25, 0.65, Math.sin(i) * 0.25)));
  k.rings.forEach((ring, ri) => {
    for (let i = 0; i < ring.n; i++) {
      const th = ((i + ri * 0.5) / ring.n) * Math.PI * 2;
      p.add(petal(ring.long, ring.long * 0.95, 0.12, -0.15), pm, mul(at, tf(0, 0.35, 0, 0, th, 0), tf(0, 0, 0.2 + ri * 0.12, ring.tilt)));
    }
  });
}

function roseBush(stage: string): Group {
  const p = new Parts();
  soil(p, 3);
  const cane = mat('#5b6b3a', 0.8);
  const thorn = mat('#b0946a', 0.8);
  const lm = mat('#3f6a3a', 0.55);
  // (HT slice 2: 'one', the game's bush in bloom: its one rose open on its first cane, the rest in bud.)
  const one = stage === 'one';
  const canes: [number, number, number][] = [
    [0.2, 13, 2.5],
    [1.4, 11.5, 4.5],
    [2.5, 12.5, 3.5],
    [3.6, 10.5, 5],
    [4.7, 12, 4],
    [5.7, 9.5, 5.5],
  ];
  canes.forEach(([a, h, out], ci) => {
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const pts: [number, number, number][] = [[dx * 0.3, 0.3, dz * 0.3], [dx * out * 0.35, h * 0.5, dz * out * 0.35], [dx * out * 0.8, h * 0.88, dz * out * 0.8], [dx * out, h, dz * out]];
    p.add(tube(pts, 0.32, 0.18, 5, 9), cane);
    const curve = new CatmullRomCurve3(pts.map(([x, y, z]) => new Vector3(x, y, z)));
    // Thorns, pale and sharp, all along it.
    for (let t = 0.15; t < 0.9; t += 0.19) {
      const c = curve.getPointAt(t);
      const side = t * 37 + ci;
      const out2 = new Vector3(Math.cos(side), 0.3, Math.sin(side)).normalize();
      const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), out2);
      p.add(new ConeGeometry(0.14, 0.55, 5), thorn, new Matrix4().compose(c.clone().addScaledVector(out2, 0.35), q, new Vector3(1, 1, 1)));
    }
    // Leaves in threes.
    for (const t of [0.42, 0.75]) {
      const c = curve.getPointAt(t);
      for (let j = -1; j <= 1; j++) p.add(leaf(1.7, 0.95, { lift: -0.2, cup: 0.15 }), lm, tf(c.x, c.y, c.z, 0, -a + j * 0.9 + ci, 0.2));
    }
    const tip = new Matrix4().compose(new Vector3(dx * out, h, dz * out), new Quaternion().setFromEuler(new Euler(dz * 0.3, 0, -dx * 0.3)), new Vector3(1, 1, 1));
    if (stage === 'buds' || (one && ci > 0)) {
      // A closed bud, a hint of its rose's colour at its tip, held in green.
      const k = ROSES[ci % 3]!;
      p.add(lathe(smooth([[0, 0], [0.55, 0.5], [0.5, 1.1], [0.15, 1.6], [0, 1.7]], 6), 7), mat(k.colour, 0.6), tip);
      for (let i = 0; i < 3; i++) p.add(leaf(1.0, 0.35, { lift: 0.5, seg: [4, 3] }), mat(LEAF_DEEP, 0.8), mul(tip, tf(0, 0.2, 0, 0, (i / 3) * Math.PI * 2, 1.1)));
    } else rose(p, tip, ci);
  });
  // A fuller middle of leaves.
  for (let i = 0; i < 7; i++) p.add(leaf(1.8, 1.0, { lift: -0.2, cup: 0.15 }), lm, tf(Math.cos(i * 2.3) * 1.4, 3 + (i % 4) * 1.5, Math.sin(i * 2.3) * 1.4, 0, i * 2.3, 0.3));
  return p.group();
}

// ---------- Datulip ----------

const DATULIP = '#d4b8e0';
const DATURA = '#f2ebdc';
/**
 * The datura's own pale material (HT): by day just pale, as it always was; at night a faint cool glow of its own, so the
 * opened trumpet reads by lightness in the dark (the night hook below).
 */
export const daturaMat = new MeshStandardMaterial({ color: DATURA, roughness: 0.55, side: DoubleSide, emissive: '#e6e2ff', emissiveIntensity: 0 });
nightHooks.push((night) => {
  daturaMat.emissiveIntensity = night ? 0.45 : 0;
});

/** The datura's trumpet: long and narrow, flaring to a five-pointed rim. Its foot at the origin, along +y. */
export function trumpet(): BufferGeometry {
  const g = lathe(smooth([[0.35, 0], [0.42, 1.5], [0.6, 3.0], [1.0, 4.3], [1.9, 5.1], [3.0, 5.45]], 14), 20);
  return bend(g, (q) => {
    const a = Math.atan2(q.z, q.x);
    const k = Math.max(0, Math.min(1, (q.y - 4.2) / 1.25));
    const pt = Math.pow(Math.max(0, Math.cos(5 * a)), 2);
    q.set(q.x * (1 + 0.2 * k * pt), q.y + 0.5 * k * pt, q.z * (1 + 0.2 * k * pt));
  });
}

function datulip(stage: string): Group {
  const p = new Parts();
  soil(p, 2);
  const stem = mat(STEM, 0.8);
  const lm = mat(LEAF, 0.75);
  const leaves = stage === 'datura' ? 4 : 2;
  for (let i = 0; i < leaves; i++) p.add(leaf(stage === 'datura' ? 5.5 : 4.8, stage === 'datura' ? 2.6 : 1.6, { lift: 2.2, cup: 0.4, round: 0.4 }), lm, tf(0, 0.4, 0, 0, i * (Math.PI * 2 / leaves) + 0.5, 0.6));
  if (stage === 'bud') {
    p.add(tube([[0, 0, 0], [0.1, 4, 0], [0, 7, 0]], 0.25, 0.2), stem);
    p.add(lathe(smooth([[0, 0], [0.8, 0.6], [0.85, 1.6], [0.35, 2.4], [0, 2.6]], 8), 10), mat('#b9c89a', 0.7), tf(0, 6.8, 0));
    return p.group();
  }
  if (stage === 'tulip') {
    p.add(tube([[0, 0, 0], [0.15, 4, 0], [0, 7.5, 0]], 0.25, 0.2), stem);
    const pm = mat(DATULIP, 0.6, { two: true });
    for (let i = 0; i < 6; i++) p.add(petal(2.9, 1.9, 0.45, -0.2), pm, mul(tf(0, 7.4, 0, 0, (i / 6) * Math.PI * 2 + (i % 2) * 0.5, 0), tf(0, 0, 0.3 + (i % 2) * 0.12, 0.18)));
    return p.group();
  }
  // Datura: the cup has grown into a long open trumpet, held out sideways (toward the front right) from a taller stem.
  p.add(tube([[0, 0, 0], [0.1, 5, 0], [0.5, 8.6, 0.1], [1.3, 9.4, 0.3]], 0.3, 0.22), stem);
  const at = mul(tf(1.3, 9.4, 0.3), turnY(-0.55), turnZ(-1.6));
  p.add(lathe(smooth([[0.3, -0.2], [0.55, 0.6], [0.5, 1.6], [0.42, 2.0]], 6), 8), mat(LEAF_DEEP, 0.8), at);
  p.add(trumpet(), daturaMat, at);
  p.add(lathe([[0, 0.6], [0.3, 0.8], [0.3, 3.6], [0, 3.8]], 6), mat('#c9a8d8', 0.7), at);
  return p.group();
}

// ---------- Plants, cached ----------

const BUILD: Record<PlantKind, (stage: string) => Group> = {
  dayflower,
  tomato,
  brassica,
  melon,
  corn,
  appletree: () => appleTree(),
  rosebush: roseBush,
  datulip,
};
const plants = new Map<string, Group>();
const producePool = new Map<string, Group>();

/** A plant of a kind at one of its stages (layout.ts PLANT_STAGES), its foot at the group's origin. `seed` varies it a little. */
export function plant(kind: PlantKind, stage: string, seed = 0): Group {
  const key = `${kind}/${stage}`;
  let base = plants.get(key);
  if (!base) {
    base = wrap(BUILD[kind](stage));
    plants.set(key, base);
  }
  // (The dayflower keeps its face to the light; the tree stays as it stands.)
  const turn = kind === 'dayflower' ? 0.2 : kind === 'appletree' ? 0 : 0.6;
  return vary(base, seed, turn, kind === 'appletree' ? 0 : 0.06);
}

function buildProduce(kind: ProduceKind, stage: string): Group {
  const p = new Parts();
  const at = new Matrix4();
  switch (kind) {
    case 'apple':
      appleFruit(p, at, stage === 'unripe' || stage === 'overripe' ? stage : 'ripe');
      break;
    case 'tomato':
      tomatoFruit(p, at, stage === 'green' || stage === 'unripe' ? 'green' : stage === 'overripe' ? 'overripe' : stage === 'rotten' ? 'rotten' : 'ripe');
      if (stage === 'overripe' || stage === 'rotten') flies(p, 0, stage === 'rotten' ? 1.1 : 1.6, 0, 1.2);
      break;
    case 'cob': {
      // A cob lying on its side, its husk peeled back from the kernels.
      const lay = mul(tf(-2.8, 1.0, 0), turnZ(-Math.PI / 2));
      const g = bend(lathe(smooth([[0, 0], [0.8, 0.4], [0.95, 2.0], [0.85, 4.2], [0.5, 5.4], [0, 5.7]], 14), 14), (q) => {
        const a = Math.atan2(q.z, q.x);
        const k = 1 + 0.07 * Math.abs(Math.sin(a * 7)) * Math.abs(Math.sin(q.y * 4.2));
        q.set(q.x * k, q.y, q.z * k);
      });
      p.add(g, mat('#f1d27a', 0.55), lay);
      for (let i = 0; i < 3; i++) p.add(leaf(4.2, 1.6, { lift: 0.4, cup: 0.35 }), mat('#b5c684', 0.8), mul(lay, tf(0, 0.3, 0, 0, (i / 3) * Math.PI * 2, -Math.PI / 2 - 0.25)));
      break;
    }
    case 'melon':
      if (stage === 'cracked') halves(p, at);
      else p.add(bigMelon(), mat(MELON_RIND, 0.5), tf(0, 3.6, 0, 0, 0, 0, [4.6, 3.6, 4.2]));
      break;
    case 'seedbag':
      seedBag(p, at);
      break;
    case 'rose': {
      // A single stem, standing, with two leaves and a rose (its kind from the seed).
      p.add(tube([[0, 0, 0], [0.1, 3, 0], [0, 6, 0]], 0.18, 0.14), mat('#5b6b3a', 0.8));
      for (const [h, a] of [[2.4, 0.4], [4.0, 3.4]] as const) p.add(leaf(1.6, 0.9, { lift: -0.1, cup: 0.15 }), mat('#3f6a3a', 0.55), tf(0, h, 0, 0, a, 0.4));
      rose(p, tf(0, 6, 0), Number(stage === 'picked' ? 0 : stage) || 0);
      break;
    }
    case 'dayflower':
      // A single head on a short stem, standing, face up toward the upper left.
      p.add(tube([[0, 0, 0], [0.2, 3.5, 0], [-0.3, 6.2, 0.3]], 0.35, 0.28), mat(STEM, 0.8));
      heartLeaf(p, tf(0, 2.4, 0, 0, 0.6, 0.3), 3.2);
      dayHead(p, mul(tf(-0.3, 6.2, 0.3), turnY(-0.45), turnX(-0.6)), false, 0.55);
      break;
    case 'honey':
      honey(p, stage === 'empty' ? 0 : 1);
      break;
  }
  return p.group();
}

/** A honey jar: clear glass, golden honey inside, a cloth cover tied with string. About 4 tall. */
function honey(p: Parts, full: number): void {
  const glass = mat('#eef6f8', 0.08, { clear: 0.3 });
  p.add(lathe(smooth([[0, 0], [1.35, 0.02], [1.6, 0.35], [1.65, 2.3], [1.35, 2.9], [1.1, 3.05], [1.12, 3.4], [0, 3.42]], 14), 14), glass);
  if (full > 0) p.add(lathe(smooth([[0, 0.12], [1.25, 0.14], [1.5, 0.45], [1.52, 2.2], [1.2, 2.6], [0, 2.62]], 10), 14), mat('#e2a02c', 0.3));
  p.add(lathe(smooth([[1.4, 2.8], [1.35, 3.15], [1.3, 3.5], [0.9, 3.75], [0, 3.8]], 8), 14), mat('#eadcbf', 0.95));
  p.add(new TorusGeometry(1.2, 0.07, 4, 14), mat('#9a6a40', 0.9), tf(0, 3.25, 0, Math.PI / 2));
}

/** A loose thing: picked, fallen, or in the basket (an apple, a tomato, a cob, a seed bag, a rose, a honey jar...). */
export function produce(kind: ProduceKind, stage: string, seed = 0): Group {
  // (A picked rose's kind comes from its seed.)
  const st = kind === 'rose' ? String(Math.abs(Math.round(seed)) % 3) : stage;
  const key = `${kind}/${st}`;
  let base = producePool.get(key);
  if (!base) {
    base = wrap(buildProduce(kind, st));
    producePool.set(key, base);
  }
  return vary(base, seed, kind === 'dayflower' ? 0.2 : Math.PI, 0.05);
}

// ---------- The game's living things (GA, the 3D page) ----------

const live = new Map<string, Group>();
/**
 * The game's plants and their parts by phase (GA): the mock-up's own drawings, built once each and handed out as is (the
 * 3D page bakes and instances them). Tomato: 'seed', 'sprout', 'bush', 'flowering', 'fruiting'. Dayflower: 'seed',
 * 'sprout', 'stalk', 'bud', 'flower' or 'flower-bare', 'seedhead' or 'seedhead-bare', 'withers'. Parts on the stem: the
 * dayflower's 'bloom' and 'seedhead' (just the head, where it sits over the plant's foot). Its foot at the origin.
 */
export function livePlant(kind: 'tomato' | 'dayflower' | 'part', look: string): Group {
  const key = `${kind}/${look}`;
  let g = live.get(key);
  if (!g) {
    if (kind === 'part') {
      const p = new Parts();
      if (look === 'bloom') dayHead(p, FLOWER_HEAD);
      else dayHead(p, SEED_HEAD, true, 1.08);
      g = wrap(p.group());
    } else g = wrap((kind === 'tomato' ? tomato : dayflower)(look));
    live.set(key, g);
  }
  return g;
}

/** The tomato's and the dayflower's own colours, for the game page's small pictures of them (view3d/items3d.ts). */
export const LIVE_COLOURS = { unripe: UNRIPE, ripe: RIPE_TOMATO, overripe: OVER_TOMATO, rotten: ROTTEN_TOMATO, flesh: FLESH, calyx: LEAF_DEEP, petal: PETAL_GOLD, face: SEED_FACE, sack: '#c7a46e' } as const;
