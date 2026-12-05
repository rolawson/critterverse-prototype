// HT's shapes (research/ht-gp-gw-night.md, research/ht-shapes.md): the leaf, the stool's bounce, the two lanterns, the
// melon's eats, the apples, the potted rose, the cob's bites, the brassica's picked parts, the datulip by night, the honey
// jar, the warb's feeder, the starfly and the dayflower's spin. Look only: nothing here is the game; a page builder wires
// these to the rules.
//
// Built with plants.ts's kit, as the rest of the mock-up: room units (a critter is about 12 tall) inside a child group
// scaled by RU, each part merged into one mesh per material, each shape built once (`once`) and handed out as clones that
// share geometry and materials. A part that moves (a flame, wings, a glow, a spinning head) is its own named group, so
// the page finds it with getObjectByName and turns or sizes it; the pose functions here do that.
//
// Soft matte clay, no outlines, whole all the way round, lit from the upper left. For red-green colourblindness: every
// state reads by shape, size, lightness, gloss or motion first, colour last. Nothing is striped. An empty jar is clear.

import {
  AdditiveBlending,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Sprite,
  SpriteMaterial,
  MeshStandardMaterial,
  RingGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry, Object3D } from 'three';
import { PLATFORM_HALF_WIDTH, PLATFORM_HEIGHT } from '../core/world.ts';
import { flier } from './animals.ts';
import { POT_SOIL, pot } from './garden-things.ts';
import { FLOWER_HEAD, Parts, appleFruit, ball, bend, dayHead, lathe, leaf, lumpy, mat, mul, petal, plant, produce, smooth, tf, tube, turnX, turnY, turnZ, wrap } from './plants.ts';
import { nightHooks } from './space.ts';

// ---------- The cache ----------

const cache = new Map<string, Group>();
/** Build a shape once (in room units, then wrapped, scaled by RU); every call after hands out a clone sharing its geometry. */
function once(key: string, build: () => Group): Group {
  let g = cache.get(key);
  if (!g) {
    g = wrap(build());
    cache.set(key, g);
  }
  return g.clone();
}
/** A shape's inner group, in room units (the one scaled by RU). */
function inner(g: Group): Object3D {
  return g.children[0]!;
}
function named(p: Parts, name: string, at?: Vector3): Group {
  const g = p.group();
  g.name = name;
  if (at) g.position.copy(at);
  return g;
}
/** A soft round fade, white in the middle (one texture for every glow and shadow here). */
let fadeTex: CanvasTexture | null = null;
function fade(): CanvasTexture | null {
  if (!fadeTex && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d')!;
    x.fillStyle = '#000';
    x.fillRect(0, 0, 64, 64);
    const grad = x.createRadialGradient(32, 32, 1, 32, 32, 32);
    grad.addColorStop(0, '#fff');
    grad.addColorStop(0.35, '#aaa');
    grad.addColorStop(1, '#000');
    x.fillStyle = grad;
    x.fillRect(0, 0, 64, 64);
    fadeTex = new CanvasTexture(c);
  }
  return fadeTex;
}
/** A glow's material: light added softly round a point, never hiding what's behind it, the same from every side. */
function glowMat(colour: string, opacity: number): SpriteMaterial {
  const t = fade();
  return new SpriteMaterial({ color: colour, map: t ?? undefined, transparent: true, opacity, depthWrite: false, blending: AdditiveBlending });
}
/** A soft round glow `r` across its middle, named 'glow'. */
function glowBall(m: SpriteMaterial, r: number): Sprite {
  const g = new Sprite(m);
  g.name = 'glow';
  g.scale.setScalar(r * 2);
  g.renderOrder = 3;
  return g;
}

// ---------- 1. The leaf (the floating platform) ----------

/** The leaf's numbers (room units): its walk surface is the group's origin, as long as the platform in the rules. */
export const LEAF = {
  /** Half its walkable length: the rules' platform's (core/world.ts PLATFORM_HALF_WIDTH). */
  half: PLATFORM_HALF_WIDTH,
  long: 2 * PLATFORM_HALF_WIDTH + 2,
  wide: 15,
  /** How high its curled rim rises over the walk surface. */
  rim: 2.2,
  /** How far below it the shadow lies by default: the platform's height (core/world.ts PLATFORM_HEIGHT). */
  drop: PLATFORM_HEIGHT,
} as const;

const LEAF_PALE = '#cfd27e';
const LEAF_RIB = '#7f8a3c';
const LEAF_VEIN = '#9fa552';

// The soft shadow under the leaf: the round fade, as an alpha map (it reads the green: white is dark shadow).
function softShadow(opacity: number): MeshBasicMaterial {
  return new MeshBasicMaterial({ color: '#1d2a12', alphaMap: fade() ?? undefined, transparent: true, opacity, depthWrite: false });
}
const leafShadowMat = softShadow(0.32);

/** How high the leaf's top is at a point (x along from its stem end, 0 to `long`; z across), before it is centred. */
function leafTop(x: number, z: number): number {
  const u = x / (LEAF.long / 2) - 1;
  const fat = Math.pow(Math.max(0, 1 - u * u), 0.3);
  const halfW = (LEAF.wide / 2) * fat * (1 - 0.15 * u);
  const across = halfW > 0.01 ? Math.min(1, Math.abs(z) / halfW) : 1;
  const thick = 0.45 * (0.35 + 0.65 * fat) * Math.sqrt(Math.max(0, 1 - u * u)) * Math.sqrt(Math.max(0, 1 - across * across));
  return thick + LEAF.rim * (z / (LEAF.wide / 2)) ** 2 + 0.9 * u ** 4;
}

function buildLeaf(drop: number | false): Group {
  const g = new Group();
  const p = new Parts();
  const body = mat(LEAF_PALE, 0.62);
  const rib = mat(LEAF_RIB, 0.7);
  const vein = mat(LEAF_VEIN, 0.7);
  const L = LEAF.long;
  // (Centred along its length, its walk surface at 0.)
  const c = tf(-L / 2, -0.45, 0);
  // The blade: a broad oval, its edges curled up like a shallow boat and both ends lifted a little.
  const blade = bend(leaf(L, LEAF.wide, { cup: LEAF.rim, thick: 0.9, round: 0.3, seg: [18, 16] }), (q) => {
    const u = q.x / (L / 2) - 1;
    q.y += 0.9 * u ** 4;
  });
  p.add(blade, body, c);
  // The midrib, darker and raised, thinning toward the tip; the stem curls up from the base end.
  const rib0: [number, number, number][] = [];
  for (let i = 0; i <= 8; i++) {
    const x = 0.6 + (i / 8) * (L - 1.6);
    rib0.push([x, leafTop(x, 0) + 0.08, 0]);
  }
  p.add(tube(rib0, 0.42, 0.1, 6, 24), rib, c);
  p.add(tube([[0.8, 0.25, 0], [-1.2, 0.2, 0], [-2.9, 0.9, 0], [-3.7, 2.6, 0], [-3.1, 4.1, 0], [-1.9, 4.5, 0], [-1.2, 3.8, 0]], 0.6, 0.28, 6, 18), rib, c);
  // Veins: pairs from the midrib out toward the rim, swept toward the tip, lying on the blade.
  for (let i = 0; i < 7; i++) {
    const x0 = 3.2 + i * 3.6;
    for (const s of [-1, 1]) {
      const pts: [number, number, number][] = [];
      for (let j = 0; j <= 4; j++) {
        const t = j / 4;
        const x = Math.min(L - 1, x0 + t * 3.4);
        const u = x / (L / 2) - 1;
        const halfW = (LEAF.wide / 2) * Math.pow(Math.max(0, 1 - u * u), 0.3) * (1 - 0.15 * u);
        const z = s * t * halfW * 0.82;
        pts.push([x, leafTop(x, z) + 0.06, z]);
      }
      p.add(tube(pts, 0.17, 0.06, 4, 8), vein, c);
    }
  }
  const leafG = named(p, 'leaf');
  g.add(leafG);
  if (drop !== false) {
    const sh = new Mesh(new CircleGeometry(1, 28), leafShadowMat);
    sh.name = 'shadow';
    sh.rotation.x = -Math.PI / 2;
    sh.scale.set(L * 0.55, LEAF.wide * 0.6, 1);
    sh.position.y = -drop + 0.06;
    sh.renderOrder = 1;
    g.add(sh);
  }
  return g;
}

/**
 * The floating platform as a giant leaf, its walk surface (the rules' platform top) at the origin, long along x. Its soft
 * shadow lies `drop` below (the platform's height by default; false for none). Pose it with poseLeaf.
 */
export function leafPlatform(drop: number | false = LEAF.drop): Group {
  return once(`leaf/${drop}`, () => buildLeaf(drop));
}

/**
 * The leaf's gentle bob, and its tip toward a critter on it. `t` in seconds; `on`: where the critter stands, in room units
 * from the leaf's middle (x along, z across), or null when it is empty. Tips at most about 4 degrees; settles when empty.
 */
export function poseLeaf(g: Group, t: number, on: { x: number; z: number } | null = null): void {
  const lf = g.getObjectByName('leaf');
  if (!lf) return;
  const bob = Math.sin(t * 1.1) * 0.3;
  lf.position.y = bob - (on ? 0.25 : 0);
  const lean = on ? Math.max(-1, Math.min(1, on.x / LEAF.half)) : 0;
  const across = on ? Math.max(-1, Math.min(1, on.z / (LEAF.wide / 2))) : 0;
  lf.rotation.z = -lean * 0.07 + Math.sin(t * 0.7) * 0.012;
  lf.rotation.x = across * 0.05 + Math.sin(t * 0.9 + 1) * 0.01;
  const sh = g.getObjectByName('shadow');
  if (sh) sh.scale.set(LEAF.long * 0.55 * (1 - bob * 0.03), LEAF.wide * 0.6 * (1 - bob * 0.03), 1);
}

// ---------- 2. The mushroom stool (whimsy.ts mushroomStool) ----------

/** Where a critter sits on a stool from whimsy.ts mushroomStool: the cap's top, in room units over its foot. */
export function stoolSeat(g: Group): number {
  return (inner(g).userData.seat as number | undefined) ?? 6;
}

/**
 * The stool's squash and spring-back for a bounce: `since` seconds since the critter landed (negative or large: at rest).
 * Squashes about a fifth and wobbles back in about a second, its foot staying put. Returns how high the seat is now.
 */
export function bounceStool(g: Group, since: number): number {
  const s = inner(g);
  const base = (s.userData.base as number | undefined) ?? (s.userData.base = s.scale.x);
  const k = since < 0 || since > 1.6 ? 1 : 1 - 0.2 * Math.exp(-since * 4) * Math.cos(since * 13);
  s.scale.set(base / Math.sqrt(k), base * k, base / Math.sqrt(k));
  return stoolSeat(g) * k;
}

// ---------- 3. The candle lantern ----------

/** The candle lantern's numbers: its foot at the origin; `hang` is the top of its loop (hang it from a hook that far down). */
export const CANDLE_LANTERN = { high: 4.8, hang: 6.9, wide: 2.4, flame: 2.7 } as const;

const flameMat = new MeshStandardMaterial({ color: '#ffd68a', emissive: new Color('#ff9a32'), emissiveIntensity: 1.3, roughness: 0.6 });
const flameCore = new MeshStandardMaterial({ color: '#fff6dc', emissive: new Color('#ffe2a0'), emissiveIntensity: 1.6, roughness: 0.6 });
const flameHaze = glowMat('#ffae55', 0.3);
const litGlass = new MeshStandardMaterial({ color: '#f2ead8', roughness: 0.1, transparent: true, opacity: 0.3, depthWrite: false, emissive: new Color('#ffb860'), emissiveIntensity: 0.08 });
const plainGlass = new MeshStandardMaterial({ color: '#e6ecec', roughness: 0.1, transparent: true, opacity: 0.26, depthWrite: false });
nightHooks.push((night) => {
  flameMat.emissiveIntensity = night ? 2.8 : 1.3;
  flameCore.emissiveIntensity = night ? 3.2 : 1.6;
  flameHaze.opacity = night ? 0.75 : 0.3;
  litGlass.emissiveIntensity = night ? 0.55 : 0.08;
});

function buildCandleLantern(lit: boolean): Group {
  const p = new Parts();
  const metal = mat('#4c4642', 0.42);
  const wax = mat('#f5f0e4', 0.7);
  const glass = lit ? litGlass : plainGlass;
  // A squat round jar with a thick glass foot.
  p.add(lathe(smooth([[0, 0], [1.6, 0.02], [2.2, 0.45], [2.4, 1.8], [2.25, 3.3], [1.85, 4.05], [1.62, 4.25]], 12), 18), glass);
  p.add(lathe([[0, 0.03], [1.55, 0.05], [1.5, 0.32], [0, 0.32]], 16), glass);
  // The metal cap, a low dome with a rolled edge, and the wire handle arched over it, a loop at the top to hang by.
  p.add(lathe(smooth([[1.55, 4.12], [1.76, 4.18], [1.8, 4.45], [1.55, 4.62], [0.8, 4.74], [0, 4.78]], 10), 18), metal);
  p.add(new TorusGeometry(1.72, 0.09, 5, 20), metal, tf(0, 4.2, 0, Math.PI / 2));
  p.add(new TorusGeometry(1.95, 0.08, 5, 18, Math.PI), metal, tf(0, 4.3, 0));
  p.add(new TorusGeometry(0.32, 0.08, 5, 10), metal, tf(0, 6.57, 0));
  for (const s of [-1, 1]) p.add(ball(0.2, 6, 4), metal, tf(s * 1.95, 4.3, 0));
  // The white candle inside, a dip melted in its top, and its wick.
  p.add(lathe([[0, 0.32], [0.8, 0.32], [0.8, 2.3], [0.68, 2.44], [0.2, 2.35], [0, 2.36]], 14), wax);
  p.add(tube([[0, 2.32, 0], [0.04, 2.55, 0], [0.08, 2.72, 0]], 0.05, 0.04, 4, 3), mat('#2a2320', 0.8));
  const g = p.group();
  if (lit) {
    // The flame, its foot on the wick: a soft teardrop with a pale core, and its haze. It flickers (flickerCandle).
    const f = new Parts();
    f.add(lathe(smooth([[0, 0], [0.26, 0.2], [0.32, 0.5], [0.2, 0.9], [0, 1.3]], 10), 10), flameMat);
    f.add(lathe(smooth([[0, 0.02], [0.13, 0.2], [0.15, 0.42], [0, 0.72]], 6), 8), flameCore);
    const flame = named(f, 'flame', new Vector3(0.08, 2.68, 0));
    const haze = glowBall(flameHaze, 1.6);
    haze.position.y = 0.55;
    flame.add(haze);
    g.add(flame);
  }
  return g;
}

/** A candle lantern: a squat round jar, metal cap, wire handle; a white candle inside, its flame lit or not. Foot at the origin. */
export function candleLantern(lit = true): Group {
  return once(`candleLantern/${lit ? 'lit' : 'out'}`, () => buildCandleLantern(lit));
}

/** The flame's quick flicker (a lit candle lantern; the same works on anything with a 'flame' group). `seed` sets it apart. */
export function flickerCandle(g: Group, t: number, seed = 0): void {
  const f = g.getObjectByName('flame');
  if (!f) return;
  const n = Math.sin(t * 13 + seed) * 0.5 + Math.sin(t * 7.3 + seed * 2.1) * 0.3 + Math.sin(t * 23 + seed * 5.3) * 0.2;
  f.scale.set(1 - 0.07 * n, 1 + 0.14 * n, 1 - 0.07 * n);
  f.rotation.z = 0.07 * Math.sin(t * 5.1 + seed);
  const h = f.getObjectByName('glow');
  if (h) h.scale.setScalar(((h.userData.r as number | undefined) ?? (h.userData.r = h.scale.x)) * (1 + 0.08 * n));
}

// ---------- 14. The starfly (and its light) ----------

const STAR_BODY = '#5e418e';
const STAR_DARK = '#2e2347';
/** The starfly's tail light: by day a dull grey-beige matte bulb with no glow; at night it glows a cool blue-white. */
export const starLight = new MeshStandardMaterial({ color: '#aaa898', roughness: 0.75, emissive: new Color('#cfe1ff'), emissiveIntensity: 0 });
const starHaze = glowMat('#cfe0ff', 0);
starHaze.visible = false;
let starNight = false;
nightHooks.push((night) => {
  starNight = night;
  starLight.emissiveIntensity = night ? 2.0 : 0;
  starLight.color.set(night ? '#eef4ff' : '#aaa898');
  starHaze.opacity = night ? 0.75 : 0;
  starHaze.visible = night;
});

/** The starfly's body (about 8 long, nose toward +z, its belly at the origin) into `p`; its wings and light are separate. */
function starflyBody(p: Parts, at: Matrix4): void {
  const body = mat(STAR_BODY, 0.45);
  const dark = mat(STAR_DARK, 0.3);
  p.add(ball(1, 12, 9), body, mul(at, tf(0, 0.85, 1.7, 0, 0, 0, [0.62, 0.6, 0.95])));
  p.add(ball(0.55, 12, 8), body, mul(at, tf(0, 0.95, 2.9)));
  for (const s of [-1, 1]) p.add(ball(0.42, 10, 8), dark, mul(at, tf(s * 0.38, 1.1, 3.12)));
  // The long slim tail, in soft segments, a little lifted toward its end.
  p.add(tube([[0, 0.8, 0.9], [0, 0.85, -0.8], [0, 0.95, -2.4], [0, 1.1, -3.6]], 0.36, 0.24, 7, 14), body, at);
  for (let i = 0; i < 4; i++) p.add(new TorusGeometry(0.33 - i * 0.025, 0.06, 4, 12), dark, mul(at, tf(0, 0.84 + i * 0.07, 0.2 - i * 1.0)));
  // Six thin legs folded under it.
  for (const s of [-1, 1]) for (const z of [1.3, 1.8, 2.3]) p.add(tube([[s * 0.3, 0.5, z], [s * 0.8, 0.25, z + 0.2], [s * 0.95, 0, z + 0.35]], 0.05, 0.04, 3, 4), dark, at);
}
function starflyWing(p: Parts, s: number, fore: boolean): void {
  const wing = mat('#eef1ff', 0.25, { two: true, clear: 0.42 });
  const vein = mat('#6d5b98', 0.5, { two: true });
  const a = s * -(Math.PI / 2 + (fore ? 0.2 : -0.25));
  const at = mul(tf(s * 0.25, 0, fore ? 0.35 : -0.35), turnY(a), turnX(-Math.PI / 2), tf(0, 0, 0, 0, 0, 0, [1, 1, 1]));
  p.add(petal(fore ? 3.9 : 3.6, fore ? 1.05 : 1.25, 0.05), wing, at);
  p.add(tube([[0, 0, 0.01], [0, fore ? 3.7 : 3.4, 0.01]], 0.04, 0.025, 3, 3), vein, at);
}

function buildStarfly(): Group {
  const p = new Parts();
  starflyBody(p, new Matrix4());
  const g = p.group();
  // Its wings, each side its own group at the shoulder so they can beat: spread flat at rest, as a dragonfly rests.
  for (const s of [-1, 1]) {
    const w = new Parts();
    starflyWing(w, s, true);
    starflyWing(w, s, false);
    g.add(named(w, s < 0 ? 'wingL' : 'wingR', new Vector3(0, 1.25, 1.6)));
  }
  // The light in its tail, with its haze (seen at night only). It swells and fades (glowStarfly).
  const l = new Parts();
  l.add(ball(0.62, 12, 9), starLight, tf(0, 0, 0, 0, 0, 0, [0.9, 0.9, 1.35]));
  const light = named(l, 'light', new Vector3(0, 1.15, -4.1));
  light.add(glowBall(starHaze, 1.7));
  g.add(light);
  return g;
}

/** A starfly: a large purple dragonfly with a firefly's light in its tail. Belly at the origin, nose toward +z, about 8 long. */
export function starfly(): Group {
  return once('starfly', buildStarfly);
}

/**
 * The starfly's wings: resting (still, spread flat) or flying (quick beats). `t` in seconds, `seed` sets it apart.
 */
export function flapStarfly(g: Group, t: number, flying: boolean, seed = 0): void {
  const a = flying ? Math.sin(t * 34 + seed) * 0.55 : 0;
  const l = g.getObjectByName('wingL');
  const r = g.getObjectByName('wingR');
  if (l) l.rotation.z = -a;
  if (r) r.rotation.z = a;
}

/**
 * The starfly's light swelling and fading, slowly (about 4 s round), at night; by day nothing glows. Works on a starfly or
 * a starfly jar. `night` defaults to what the night hooks last said.
 */
export function glowStarfly(g: Group, t: number, seed = 0, night = starNight): void {
  const k = 0.5 - 0.5 * Math.cos((t / 4) * Math.PI * 2 + seed * 1.7);
  const light = g.getObjectByName('light');
  if (light) light.scale.setScalar(night ? 0.9 + 0.22 * k : 1);
  g.traverse((o) => {
    if (o.name === 'glow' && o.parent?.name === 'light') o.scale.setScalar(((o.userData.r as number | undefined) ?? (o.userData.r = o.scale.x)) * (night ? 0.45 + 0.9 * k : 0.01));
  });
  const own = g.userData.ownLight as MeshStandardMaterial | undefined;
  if (own) own.emissiveIntensity = night ? 0.5 + 2.6 * k : 0;
}

/**
 * Give one starfly (or jar) a light of its own, so glowStarfly also swells its brightness, not only its size. One more
 * material per call: for a few jars, not for a swarm (a swarm pulses by the glow's size, or per instance, see instanced).
 */
export function ownStarLight(g: Group): Group {
  const own = starLight.clone();
  g.userData.ownLight = own;
  g.traverse((o) => {
    if ((o as Mesh).isMesh && (o as Mesh).material === starLight) (o as Mesh).material = own;
  });
  nightHooks.push((night) => {
    own.color.set(night ? '#eef4ff' : '#aaa898');
  });
  return g;
}

// ---------- 4. The starfly jar ----------

/** The starfly jar's numbers: its foot at the origin; `hang` is the top of its twine loop. */
export const STARFLY_JAR = { high: 8.1, hang: 9.3, wide: 1.35 } as const;

const coolGlass = new MeshStandardMaterial({ color: '#e4eef6', roughness: 0.08, transparent: true, opacity: 0.24, depthWrite: false });

function buildStarflyJar(withFly: boolean): Group {
  const p = new Parts();
  const cork = mat('#b88a5c', 1);
  const twine = mat('#d6c08f', 0.95);
  // A tall slim jar, a narrow neck.
  p.add(lathe(smooth([[0, 0], [1.05, 0.02], [1.3, 0.3], [1.35, 3.0], [1.33, 5.2], [1.15, 5.85], [0.82, 6.3], [0.78, 6.95]], 14), 16), coolGlass);
  p.add(lathe([[0, 0.03], [1.0, 0.05], [0.95, 0.28], [0, 0.28]], 14), coolGlass);
  // The cork stopper, a little rough, standing proud of the neck.
  p.add(lumpy(lathe(smooth([[0, 6.55], [0.78, 6.6], [0.86, 7.3], [0.95, 7.85], [0.82, 8.05], [0, 8.1]], 8), 12), 0.03, 9), cork);
  // Twine wound round the neck, and a loop of it up over the cork to hang by.
  for (let i = 0; i < 3; i++) p.add(new TorusGeometry(0.86 + i * 0.015, 0.075, 4, 14), twine, tf(0, 6.42 + i * 0.16, 0, Math.PI / 2));
  p.add(tube([[-0.88, 6.6, 0], [-1.05, 7.8, 0], [-0.6, 8.9, 0], [0, 9.25, 0], [0.6, 8.9, 0], [1.05, 7.8, 0], [0.88, 6.6, 0]], 0.07, 0.07, 4, 16), twine);
  // A leaf tucked under the twine, standing up and out.
  p.add(leaf(2.6, 1.0, { lift: 0.5, cup: 0.25, seg: [5, 5] }), mat('#6c9548', 0.75), mul(tf(0.55, 6.5, 0.55), turnY(-0.8), turnZ(1.15)));
  p.add(tube([[0.55, 6.5, 0.55], [0.5, 6.1, 0.6]], 0.06, 0.05, 3, 2), mat('#6c9548', 0.75));
  const g = p.group();
  if (withFly) {
    // A starfly inside, small and clinging upright to the glass, its wings folded back; its light low in the jar.
    const f = new Parts();
    const at = mul(tf(0.15, 4.6, 0.25), turnX(-(Math.PI / 2 - 0.2)), tf(0, 0, 0, 0, 0, 0, 0.4));
    starflyBody(f, at);
    const wing = mat('#eef1ff', 0.25, { two: true, clear: 0.42 });
    for (const s of [-1, 1]) f.add(petal(1.5, 0.45, 0.05), wing, mul(tf(0.15 + s * 0.15, 5.0, 0.3), turnZ(Math.PI + s * 0.18), turnX(0.1)));
    g.add(f.group());
    const l = new Parts();
    l.add(ball(0.62, 12, 9), starLight, tf(0, 0, 0, 0, 0, 0, [0.42 * 0.9, 0.42 * 1.35, 0.42 * 0.9]));
    const light = named(l, 'light', new Vector3(0.15, 3.1, -0.5));
    light.add(glowBall(starHaze, 1.9));
    g.add(light);
  }
  return g;
}

/**
 * A starfly jar: tall, slim, a cork stopper, twine round its neck and a leaf tucked in. Empty, a plain corked jar; with a
 * starfly, one clings inside and its light swells and fades at night (glowStarfly). Its foot at the origin.
 */
export function starflyJar(withFly = false): Group {
  return once(`starflyJar/${withFly ? 1 : 0}`, () => buildStarflyJar(withFly));
}

// ---------- 5. The sweet melon ----------

const RIND = '#dcc98c';
const RIND_IN = '#f1ead0';
const FLESH = '#f0a258';

/** One of the cracked melon's three wedges, lying on its rind with its two cut faces up in a V; eaten, only the curl of rind is left. */
function wedge(p: Parts, at: Matrix4, eaten: boolean): void {
  const rind = mat(RIND, 0.5, { two: true });
  const third = (Math.PI * 2) / 3;
  const phi0 = Math.PI / 2 - third / 2;
  // (Its long axis along x, its middle down; a melon's size: 8.4 long, 3.7 round.)
  const lay = mul(at, tf(0, 2.3, 0), turnX(Math.PI / 2), turnZ(Math.PI / 2));
  const S = tf(0, 0, 0, 0, 0, 0, [3.7, 4.2, 3.7]);
  if (eaten) {
    p.add(new SphereGeometry(1, 10, 7, phi0, third), rind, mul(at, tf(0, 1.25, 0), turnX(Math.PI / 2), turnZ(Math.PI / 2), tf(0, 0, 0, 0, 0, 0, [2.0, 3.6, 2.0])));
    return;
  }
  p.add(new SphereGeometry(1, 12, 9, phi0, third), rind, mul(lay, S));
  for (const phi of [phi0, phi0 + third]) {
    const face = mul(lay, S, turnY(Math.PI + phi));
    // A pale band of inner rind, then the flesh, then a few pale seeds along the middle.
    p.add(new RingGeometry(0.84, 1, 14, 1, -Math.PI / 2, Math.PI), mat(RIND_IN, 0.6, { two: true }), face);
    p.add(new CircleGeometry(0.85, 14, -Math.PI / 2, Math.PI), mat(FLESH, 0.55, { two: true }), face);
    for (let i = 0; i < 4; i++) p.add(ball(1, 6, 4), mat('#f8eed6', 0.45), mul(face, tf(0.12 + (i % 2) * 0.06, -0.45 + i * 0.3, 0.03, 0, 0, 0, [0.05, 0.09, 0.03])));
  }
}

/**
 * The sweet melon. 'vine': whole on its vine (plants.ts plant('melon', 'big')); 'whole': picked, lying; 3, 2, 1 or 0: cracked
 * open into three wedges, as many still whole as eats are left, the eaten ones only a curl of rind. Foot at the origin.
 */
export function sweetMelon(state: 'vine' | 'whole' | 0 | 1 | 2 | 3): Group {
  if (state === 'vine') return plant('melon', 'big');
  if (state === 'whole') return produce('melon', 'whole');
  return once(`melon/${state}`, () => {
    const p = new Parts();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      wedge(p, mul(tf(Math.cos(a) * 2.9, 0, Math.sin(a) * 2.9), turnY(-a + Math.PI / 2 + 0.25)), i >= state);
    }
    return p.group();
  });
}

// ---------- 6. Apples ----------

/**
 * One apple: 'unripe' (small, faceted, matte, dark), 'ripe' (full, smooth, glossy, light), 'overripe' (slumped, split, dull,
 * dark, flies). `where`: 'tree' (its lighter shape, hanging, as the tree's own) or 'ground' (fallen: tipped on its side).
 */
export function apple(state: 'unripe' | 'ripe' | 'overripe', where: 'tree' | 'ground' = 'ground'): Group {
  return once(`apple/${state}/${where}`, () => {
    const p = new Parts();
    if (where === 'tree') appleFruit(p, new Matrix4(), state, false);
    else appleFruit(p, tf(0, state === 'unripe' ? 0.7 : 1.0, 0, 0.2, 0, 1.25), state, state !== 'overripe');
    return p.group();
  });
}

// ---------- 7. The rose: picked, and in a pot ----------

/** A picked rose standing in a pot of soil (`kind` 0 to 2: plants.ts ROSES, pale and full, mid, dark and open). Foot at the origin. */
export function potRose(kind = 0): Group {
  return once(`potRose/${kind % 3}`, () => {
    const g = new Group();
    const pt = pot();
    pt.scale.setScalar(1);
    g.add(pt);
    const r = produce('rose', 'picked', kind % 3).children[0]!.clone();
    r.scale.setScalar(1);
    r.position.y = POT_SOIL - 0.2;
    g.add(r);
    return g;
  });
}

// ---------- 8. Corn ----------

/**
 * A ripe cob lying on its side, `bites` of its four left (4 whole, 0 a bare core). Each bite takes a quarter from its tip
 * end: the kernels give way to a thinner, paler, dull core, so what's left reads by its outline. Foot at the origin.
 */
export function cornCob(bites: 0 | 1 | 2 | 3 | 4 = 4): Group {
  return once(`cob/${bites}`, () => {
    const p = new Parts();
    const lay = mul(tf(-2.8, 1.0, 0), turnZ(-Math.PI / 2));
    const y0 = 0.25;
    const y1 = 5.55;
    const cut = y0 + ((y1 - y0) * bites) / 4;
    const kern = (y: number): number => Math.min(0.95, 0.4 + y * 0.9, 0.95 - Math.max(0, y - 4.2) * 0.32);
    if (bites > 0) {
      const prof: [number, number][] = [[0, 0]];
      const n = 3 + bites * 3;
      for (let i = 0; i <= n; i++) {
        const y = Math.max(0.05, y0 + ((cut - y0) * i) / n);
        prof.push([kern(y), y]);
      }
      prof.push([bites === 4 ? 0 : 0.48, cut + 0.02]);
      if (bites === 4) prof.push([0, y1 + 0.15]);
      const g = bend(lathe(prof, 14), (q) => {
        const a = Math.atan2(q.z, q.x);
        const k = 1 + 0.07 * Math.abs(Math.sin(a * 7)) * Math.abs(Math.sin(q.y * 4.2));
        q.set(q.x * k, q.y, q.z * k);
      });
      p.add(g, mat('#f1d27a', 0.55), lay);
    }
    if (bites < 4) {
      // The bare core where it was eaten: narrow, pale and rough, with a ragged ring at the bite.
      p.add(lumpy(lathe(smooth([[0.46, Math.max(0, cut - 0.05)], [0.44, (cut + y1) / 2], [0.32, y1], [0, y1 + 0.1]], 8), 10), 0.04, 12), mat('#e9ddb3', 0.95), lay);
      if (bites > 0) p.add(new TorusGeometry(0.62, 0.12, 4, 12), mat('#e7c86a', 0.8), mul(lay, tf(0, cut, 0, Math.PI / 2)));
    }
    for (let i = 0; i < 3; i++) p.add(leaf(4.2, 1.6, { lift: 0.4, cup: 0.35 }), mat('#b5c684', 0.8), mul(lay, tf(0, 0.3, 0, 0, (i / 3) * Math.PI * 2, -Math.PI / 2 - 0.25)));
    return p.group();
  });
}

// ---------- 9. Brassica: a picked leaf, a picked head ----------

/** A picked brassica leaf, lying, its pale cut stalk toward -x. About 6 long. (On the plant: plant('brassica', 'leaves-N').) */
export function brassicaLeaf(): Group {
  return once('brassica/leaf', () => {
    const p = new Parts();
    p.add(leaf(5.4, 3.8, { lift: 0.5, cup: 0.7, round: 0.22, thick: 0.18 }), mat('#5f8c74', 0.7), tf(-2.2, 0.25, 0));
    p.add(tube([[-3.0, 0.2, 0], [-2.0, 0.3, 0]], 0.3, 0.24, 6, 2), mat('#d9e3bf', 0.8));
    return p.group();
  });
}

/** A picked brassica head: its firm dome of florets on a short pale cut stalk, standing. About 5 tall. (On the plant: 'cut' after.) */
export function brassicaHead(): Group {
  return once('brassica/head', () => {
    const p = new Parts();
    p.add(lathe(smooth([[0, 0], [0.9, 0.05], [1.0, 0.8], [2.2, 1.6], [2.6, 2.4], [0, 3.0]], 8), 12), mat('#a9c08a', 0.8));
    p.add(new CylinderGeometry(0.88, 0.88, 0.06, 12), mat('#e4ebcf', 0.85), tf(0, 0.02, 0));
    const floret = mat('#3f6b3c', 1);
    const spots: [number, number, number][] = [[0, 0, 3.6]];
    for (let i = 0; i < 7; i++) spots.push([(i / 7) * Math.PI * 2, 1.8, 2.9]);
    spots.forEach(([a, r, y], i) => p.add(lumpy(ball(1, 8, 6), 0.12, 5, i), floret, tf(Math.cos(a) * r, y, Math.sin(a) * r, 0, 0, 0, 1.25)));
    return p.group();
  });
}

// ---------- 10. The datulip by day and by night ----------

/**
 * The datulip: by day a closed tulip (plant('datulip', 'tulip')); at night the pale trumpet of the datura
 * (plant('datulip', 'datura')), whose own material glows faintly at night (plants.ts daturaMat) so it reads in the dark.
 * Both are in the group ('tulip', 'datura'); poseDatulip shows one.
 */
export function datulip(): Group {
  const g = new Group();
  const day = plant('datulip', 'tulip');
  day.name = 'tulip';
  const night = plant('datulip', 'datura');
  night.name = 'datura';
  g.add(day, night);
  poseDatulip(g, 0);
  return g;
}

/**
 * How open the datulip is: 0 the closed tulip (day), 1 the open datura (night). It changes over at the half, the new
 * flower growing in from a little smaller, so the page can ease it open at dusk. (A slower unfurling would need the head
 * apart from the plant: not done.)
 */
export function poseDatulip(g: Group, open: number): void {
  const k = Math.max(0, Math.min(1, open));
  const day = g.getObjectByName('tulip');
  const night = g.getObjectByName('datura');
  if (day) {
    day.visible = k < 0.5;
    day.scale.setScalar(1 - 0.2 * Math.min(1, k * 2));
  }
  if (night) {
    night.visible = k >= 0.5;
    night.scale.setScalar(0.8 + 0.2 * Math.max(0, k * 2 - 1));
  }
}

// ---------- 11. The bee's flutter, the honey jar and a honey ----------

/** A spotted bee (animals.ts, spots never stripes) with its wings apart, for flight (flutterBee). Foot at the origin, facing +z. */
export function flyingBee(seed = 0): Group {
  return flier('bee', seed);
}

/** The bee's wings fluttering (quick: they nearly vanish into a blur at the top of each beat), or still when it lands. */
export function flutterBee(g: Group, t: number, flying = true, seed = 0): void {
  const w = g.getObjectByName('wings');
  if (!w) return;
  w.scale.y = flying ? 0.35 + 0.65 * Math.abs(Math.sin(t * 40 + seed)) : 1;
}

/** The honey jar's numbers: its foot at the origin. `top` is the honey's height when full. */
export const HONEY_JAR = { most: 6, high: 5.6, top: 4.0, wide: 1.95 } as const;

/**
 * The honey jar, `honeys` of six in it (0 is empty: clear glass, nothing in it). The honey stands higher a sixth at a time,
 * glossy and darker than the glass, with a small notch on the glass at each sixth so the level reads by place too. No lid,
 * so it can be filled at the hive and eaten from. Foot at the origin.
 */
export function honeyJar(honeys = 0): Group {
  const n = Math.max(0, Math.min(HONEY_JAR.most, Math.round(honeys)));
  return once(`honeyJar/${n}`, () => {
    const p = new Parts();
    const glass = mat('#eef6f8', 0.08, { clear: 0.3 });
    p.add(lathe(smooth([[0, 0], [1.6, 0.02], [1.9, 0.35], [1.95, 3.9], [1.7, 4.6], [1.45, 4.85], [1.55, 5.25], [1.4, 5.4]], 14), 16), glass);
    p.add(lathe([[0, 0.03], [1.55, 0.05], [1.5, 0.22], [0, 0.22]], 14), glass);
    // The sixths, as little raised ticks up one side of the glass.
    for (let i = 1; i <= HONEY_JAR.most; i++) p.add(ball(1, 6, 4), mat('#c9d6da', 0.2), tf(0, 0.22 + (i * (HONEY_JAR.top - 0.22)) / HONEY_JAR.most, 1.96, 0, 0, 0, [0.32, 0.07, 0.07]));
    if (n > 0) {
      const top = 0.22 + (n * (HONEY_JAR.top - 0.22)) / HONEY_JAR.most;
      p.add(lathe(smooth([[0, 0.22], [1.5, 0.24], [1.82, 0.5], [1.86, top - 0.12], [1.6, top], [0, top + 0.08]], 8), 16), mat('#d9921f', 0.22));
    }
    // A twist of string round the neck.
    p.add(new TorusGeometry(1.5, 0.08, 4, 14), mat('#9a6a40', 0.9), tf(0, 4.95, 0, Math.PI / 2));
    return p.group();
  });
}

/** One honey, to carry or eat: a little chunk of comb, its six-sided cells full and glossy. About 2 across. */
export function honey(): Group {
  return once('honey/one', () => {
    const p = new Parts();
    const wax = mat('#f0c454', 0.45);
    const fill = mat('#c98318', 0.18);
    const r = 0.5;
    const cells: [number, number][] = [[0, 0]];
    for (let i = 0; i < 6; i++) cells.push([Math.cos((i / 6) * Math.PI * 2 + Math.PI / 6) * r * 1.8, Math.sin((i / 6) * Math.PI * 2 + Math.PI / 6) * r * 1.8]);
    const tip = mul(tf(0, 0.7, 0), turnX(0.35));
    for (const [x, z] of cells) {
      p.add(new CylinderGeometry(r, r, 1.1, 6), wax, mul(tip, tf(x, 0, z)));
      p.add(new CircleGeometry(r * 0.78, 6), fill, mul(tip, tf(x, 0.56, z, -Math.PI / 2, Math.PI / 6)));
    }
    p.add(lumpy(ball(0.45, 8, 6), 0.05, 6), fill, mul(tip, tf(0.3, 0.75, 0.2, 0, 0, 0, [1.2, 0.35, 1])));
    return p.group();
  });
}

// ---------- 12. The warb's wing blur and its nest ----------

/** A humming warb (animals.ts) with its blurred wings apart, for hovering (blurWarb). Foot at the origin, facing +z. */
export function hoveringWarb(seed = 0): Group {
  return flier('warb', seed);
}

/** The warb's hover: its wing blur shimmers (quick small swings and size), its body bobs a little. Still when perched. */
export function blurWarb(g: Group, t: number, hovering = true, seed = 0): void {
  const w = g.getObjectByName('wings');
  if (!w) return;
  w.rotation.x = hovering ? Math.sin(t * 52 + seed) * 0.22 : 0.3;
  w.scale.set(1, hovering ? 0.85 + 0.15 * Math.sin(t * 31 + seed) : 0.55, 1);
  inner(g).position.y = hovering ? Math.sin(t * 3 + seed) * 0.05 : 0;
}

// (The nest with 0 to 3 eggs: animals.ts animal('nest', { eggs }).)

// ---------- 13. The warb feeder ----------

/** The feeder's numbers: its hook at the origin, the feeder hanging below; `arm` is how far its bracket reaches out from a post (-x). */
export const FEEDER = { drop: 7.2, arm: 4.6 } as const;

/**
 * A small hanging warb feeder: a clear upturned bottle over a saucer with three little flower ports and a perch ring, on a
 * bracket for a fence post (its plate at x = -FEEDER.arm, facing -x). 'empty': clear, nothing in it. 'food': a few matte
 * lumps of fruit and honey at the bottle's foot. 'nectar': smooth glossy amber liquid, darker than the clear glass,, `level` (0 to 1, in quarters) full.
 * The hook it hangs from is the origin.
 */
export function warbFeeder(fill: 'empty' | 'food' | 'nectar' = 'empty', level = 1): Group {
  const q = fill === 'nectar' ? Math.max(1, Math.min(4, Math.round(level * 4))) : 0;
  return once(`feeder/${fill}/${q}`, () => {
    const p = new Parts();
    const metal = mat('#8a6a48', 0.5);
    const glass = mat('#eef6f8', 0.08, { clear: 0.16 });
    // The bracket: a plate on the post, an arm out, and a hook down.
    p.add(new CylinderGeometry(0.9, 0.9, 0.25, 10), metal, tf(-FEEDER.arm, 0.9, 0, 0, 0, Math.PI / 2));
    p.add(tube([[-FEEDER.arm, 0.9, 0], [-2.0, 1.2, 0], [-0.4, 1.0, 0], [0, 0.4, 0], [0, -0.2, 0]], 0.13, 0.11, 5, 10), metal);
    // The cord and the bottle's cap.
    p.add(tube([[0, -0.2, 0], [0, -1.1, 0]], 0.07, 0.07, 4, 2), metal);
    p.add(lathe(smooth([[0, -1.0], [0.55, -1.05], [0.7, -1.4], [0.6, -1.6]], 6), 12), metal);
    // The upturned bottle, its neck down into the saucer.
    const bt = -1.5;
    p.add(lathe(smooth([[0.45, bt - 5.4], [0.5, bt - 4.6], [1.15, bt - 4.1], [1.25, bt - 1.6], [1.0, bt - 0.4], [0.55, bt]], 12), 14), glass);
    // The saucer, the three flower ports on its rim and the perch ring round it.
    const sy = bt - 5.6;
    p.add(lathe(smooth([[0, sy - 0.5], [1.6, sy - 0.45], [2.2, sy], [2.15, sy + 0.25], [1.7, sy + 0.1], [0, sy]], 8), 16), metal);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      const at = tf(Math.cos(a) * 1.45, sy + 0.2, Math.sin(a) * 1.45, -Math.PI / 2);
      for (let k = 0; k < 5; k++) p.add(petal(0.45, 0.35), mat('#f3ead4', 0.6, { two: true }), mul(at, turnZ((k / 5) * Math.PI * 2)));
      p.add(ball(0.13, 6, 4), mat('#3b2a1c', 0.6), mul(at, tf(0, 0, 0.02)));
    }
    p.add(new TorusGeometry(2.55, 0.08, 4, 20), metal, tf(0, sy - 0.15, 0, Math.PI / 2));
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      p.add(tube([[Math.cos(a) * 2.0, sy - 0.35, Math.sin(a) * 2.0], [Math.cos(a) * 2.55, sy - 0.15, Math.sin(a) * 2.55]], 0.06, 0.06, 3, 2), metal);
    }
    if (fill === 'food') {
      // Lumps of what was put in, matte and uneven: a honey comb bit, a fruit piece or two.
      const lumps: [number, number, number, number, string][] = [[0.25, bt - 3.7, 0.1, 0.42, '#e2a02c'], [-0.3, bt - 3.6, -0.15, 0.4, '#f1c08e'], [0.0, bt - 3.15, 0.2, 0.36, '#c98a52']];
      for (const [x, y, z, r, c] of lumps) p.add(lumpy(ball(r, 8, 6), 0.08, 6, x), mat(c, 0.95), tf(x, y, z));
    } else if (fill === 'nectar') {
      // Nectar: smooth and glossy, amber, standing level in the bottle, as high as its quarter.
      const top = bt - 4.6 + (3.2 * q) / 4;
      p.add(lathe(smooth([[0, bt - 5.35], [0.42, bt - 5.3], [0.45, bt - 4.6], [1.05, bt - 4.05], [1.12, top - 0.05], [0, top]], 8), 14), mat('#e0a23e', 0.1));
    }
    return p.group();
  });
}

// ---------- 15. The dayflower's spin ----------

/** The dayflower's open head on its own, its face toward +z and its middle on the z axis (spin it round z). Room units, wrapped. */
export function dayflowerHead(): Group {
  return once('dayflower/head', () => {
    const p = new Parts();
    dayHead(p, new Matrix4());
    return p.group();
  });
}

/** The matrix that puts the dayflower's head on its stalk (plants.ts FLOWER_HEAD, room units over the plant's foot). */
export const DAYFLOWER_HEAD_AT: Matrix4 = FLOWER_HEAD.clone();

/**
 * A flowering dayflower whose head can spin like a propeller (spinDayflower): its stalk (plant('dayflower', 'flower-bare'))
 * with the head on a pivot named 'spin', set where the plant's own head sits. Foot at the origin.
 */
export function spinningDayflower(seed = 0): Group {
  const g = plant('dayflower', 'flower-bare', seed);
  const holder = new Group();
  holder.name = 'headAt';
  DAYFLOWER_HEAD_AT.decompose(holder.position, holder.quaternion, holder.scale);
  const spin = new Group();
  spin.name = 'spin';
  const head = dayflowerHead().children[0]!;
  head.scale.setScalar(1);
  spin.add(head);
  holder.add(spin);
  inner(g).add(holder);
  return g;
}

/** Spin the dayflower's head slowly round its face (about a turn in 10 s by day); it stops at night (pass `night`). */
export function spinDayflower(g: Group, t: number, night = false, seed = 0): void {
  const s = g.getObjectByName('spin');
  if (s && !night) s.rotation.z = -(t * 0.6 + seed);
}

// ---------- Many of one: instancing ----------

/**
 * Many copies of one shape as one draw per material (apples, stalks, bees, starflies): an InstancedMesh for each mesh in
 * it, sharing its geometry and material. `set(i, m)` places copy i (m: where its outer group would be). A moving part
 * (a 'light', 'wingL'...) is its own InstancedMesh, in `parts` by its group's name, so the page can give it its own
 * matrix: `setPart(name, i, m, local)` with the part's own extra turn or size in `local`.
 */
export function instanced(shape: Group, count: number): { group: Group; set(i: number, m: Matrix4): void; setPart(name: string, i: number, m: Matrix4, local: Matrix4): void; parts: Map<string, InstancedMesh[]> } {
  const group = new Group();
  shape.updateMatrixWorld(true);
  const rootInv = shape.matrixWorld.clone().invert();
  const items: { mesh: InstancedMesh; base: Matrix4; pivot: Matrix4; rest: Matrix4; part: string }[] = [];
  const parts = new Map<string, InstancedMesh[]>();
  shape.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const im = new InstancedMesh(m.geometry as BufferGeometry, m.material, count);
    im.castShadow = m.castShadow;
    im.receiveShadow = m.receiveShadow;
    im.renderOrder = m.renderOrder;
    im.frustumCulled = false;
    // Its own place in the shape; and, for a moving part, where that part's group stands and the mesh within it.
    const base = rootInv.clone().multiply(m.matrixWorld);
    let part = '';
    let node: Object3D | null = m.parent;
    while (node && node !== shape) {
      if (node.name && node.name !== 'glow') {
        part = node.name;
        break;
      }
      node = node.parent;
    }
    const pivot = part && node ? rootInv.clone().multiply(node.matrixWorld) : new Matrix4();
    const rest = part && node ? node.matrixWorld.clone().invert().multiply(m.matrixWorld) : new Matrix4();
    items.push({ mesh: im, base, pivot, rest, part });
    if (part) parts.set(part, [...(parts.get(part) ?? []), im]);
    group.add(im);
  });
  const tmp = new Matrix4();
  return {
    group,
    parts,
    set(i, m) {
      for (const it of items) {
        it.mesh.setMatrixAt(i, tmp.multiplyMatrices(m, it.base));
        it.mesh.instanceMatrix.needsUpdate = true;
      }
    },
    setPart(name, i, m, local) {
      for (const it of items) {
        if (it.part !== name) continue;
        tmp.multiplyMatrices(m, it.pivot).multiply(local).multiply(it.rest);
        it.mesh.setMatrixAt(i, tmp);
        it.mesh.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

// (Re-exported for the gallery, so it can name the shared materials when it counts draws.)
export const HT_MATERIALS = { flameMat, flameHaze, litGlass, plainGlass, coolGlass, starLight, starHaze, leafShadowMat } as const;
