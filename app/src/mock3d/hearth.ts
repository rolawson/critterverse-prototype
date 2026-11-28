// The Hearth for the look-only mock-up, as a fire-ring courtyard (research/hearth-garden.md, section 12a; Rob, 11/28:
// "Fire-ring courtyard"). An open stone fire ring is the very middle, with the game's lit cauldron hung over it from a
// wooden tripod. Three crescent terraces curve round it, joined by one spiral ramp: the pantry paved on the ground, the
// playroom raised, the bedroom highest at the back, wrapped round a living tree whose crown is the roof. Natural things
// only: stone, woven willow, earth and moss, the tree. Every spot and size comes from layout.ts, in room units.
//
// Phone cost: the structure is built in room units inside one group scaled by RU, and its pieces are merged by material
// into a handful of meshes (each piece's lightness rides in its vertex colours, so one stone material draws every stone).
// Today's things are the game's own shapes (view3d/things3d.ts SHAPES), each shown once in its state from a fresh
// roaming-room game; the critters are the game's own (critter3d.ts); the whimsy is whimsy.ts's. Nothing moves.

import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  SRGBColorSpace,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import type { Material } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { KIND_DEFS, PLATFORM_HALF_WIDTH, createSim, defaultGenome } from '../core/index.ts';
import { lookFromSeed } from '../core/look.ts';
import { setState } from '../core/room.ts';
import { STATES } from '../view/puppet.ts';
import type { PuppetState } from '../view/puppet.ts';
import { PX_PER_UNIT } from '../view/render/stage.ts';
import { buildCritter } from '../view3d/critter3d.ts';
import { SHAPES } from '../view3d/things3d.ts';
import { COURT, CRITTERS, FISHBOWL, HEARTH_THINGS, PLACE, RAILS, RUG, STONES, STONE_R, TREE, WHIMSY, WINGS } from './layout.ts';
import { animal } from './animals.ts';
import { lathe, lumpy, mul, smooth, tf, tube, turnX, turnY, turnZ } from './plants.ts';
import { at, nightHooks, place, roofs, RU, tall } from './space.ts';
import { cellarHatch, gong, jarLantern, mushroomStool, pulley, rainBarrel, slide } from './whimsy.ts';

// ---------- Colours (lightness first: stone lightest, earth darker, bark darker still) ----------

const GRASS = '#93bf6c'; // the Garden's own (garden-things.ts)
const FLAG = '#cdc6b8'; // flagstones, the lightest thing on the ground
const FACE = '#b8ab98'; // the terraces' stone faces, a little darker
const STAND = '#b2a999'; // the standing stones
const SOOT = '#4a403a';
const PACKED = '#7d6650'; // packed earth round the fire
const EARTH = '#94744f';
const MOSS = '#87aa5c';
const WILLOW = '#bf9663';
const STAKE = '#8d6a47';
const BARK = '#7a5a40';
const CUT = '#d9b17c'; // a cut stump's pale top
const LEAF = '#679c54';
const IRON = '#3f3a37';
const ROPE = '#d2b98c';

// ---------- Small sums ----------

const D2R = Math.PI / 180;
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const hash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Soft rolling noise, about -1 to 1. */
const wave = (x: number, z: number): number =>
  0.5 * Math.sin(x * 0.21 + z * 0.13) * Math.sin(z * 0.17 - x * 0.07 + 1.1) + 0.3 * Math.sin((x - z) * 0.11 + 2.0) + 0.2 * Math.sin(x * 0.37 + z * 0.29);

/** A spot at an angle (degrees round the fire, layout.ts's convention) and a radius, as room x and z. */
function polar(a: number, r: number): [number, number] {
  return [COURT.cx + r * Math.cos(a * D2R), COURT.cz + r * Math.sin(a * D2R)];
}
/** The way out from the fire at an angle, on the ground. */
const outward = (a: number): Vector3 => new Vector3(Math.cos(a * D2R), 0, Math.sin(a * D2R));
/** The way round (toward bigger angles) at an angle. */
const around = (a: number): Vector3 => new Vector3(-Math.sin(a * D2R), 0, Math.cos(a * D2R));

// ---------- The spiral: the raised wings' walking height at each angle ----------

const RAISED = [WINGS.ramp1, WINGS.play, WINGS.ramp2, WINGS.bed] as const;
const A0 = WINGS.ramp1.from;
const A1 = WINGS.bed.to;
/** The earth on top stands this little over the level, so things set at the level sit in it, not on air. */
const SURF = 0.12;
/** The walking height of the raised wings at an angle: flat on a terrace, rising evenly up a ramp. */
function levelAt(a: number): number {
  for (const w of RAISED) {
    if (a <= w.to) return w.y0 + (w.y1 - w.y0) * clamp((a - w.from) / (w.to - w.from), 0, 1);
  }
  return WINGS.bed.y1;
}
const surfAt = (a: number): number => levelAt(a) + SURF;

/** Flagstones' tops stand this high (a little over the grass). */
const FLAG_TOP = 0.1;

// ---------- Moved spots (the report says why) ----------

/** The slide's top, on the play terrace's outer edge (the layout's spot is on ramp1, 5 lower than its top). */
const SLIDE_A = 180;
const [SLIDE_TOP_X, SLIDE_TOP_Z] = polar(SLIDE_A, COURT.outer);
/** Its foot, moved left so the chute clears the 160° standing stone. */
const SLIDE_FOOT = { x: 8, z: 102 } as const;
/** How wide a gap the slide needs in the play terrace's outer rail (room units either side of its middle). */
const SLIDE_GAP = 6.5;
/** The pulley post, moved onto the pantry floor just clear of the bedroom's right end (the layout's spot is inside it). */
const PULLEY_SPOT = (() => {
  const [x, z] = polar(WINGS.bed.to + 2.3, 54.5);
  return { x, z };
})();
/** The cellar hatch, moved clear of the bedroom's end face and the pulley, still beside the ice box. */
const CELLAR_SPOT = { x: 133, z: 37 } as const;
const HATCH_R = 5.6;

// ---------- Gathering pieces by material ----------

type Paint = string | ((p: Vector3, n: Vector3, out: Color) => Color);

/** One material's pieces, each with its own lightness in vertex colours, merged into one mesh. */
class Bin {
  readonly parts: BufferGeometry[] = [];
  readonly material: Material;
  readonly cast: boolean;
  readonly receive: boolean;
  constructor(material: Material, cast = true, receive = true) {
    this.material = material;
    this.cast = cast;
    this.receive = receive;
  }
  /** Add a piece (room units). `paint` colours it; without one, the piece's own vertex colours are kept. */
  add(geo: BufferGeometry, paint?: Paint, m?: Matrix4): void {
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    const g = new BufferGeometry();
    const count = geo.getAttribute('position').count;
    g.setAttribute('position', geo.getAttribute('position').clone());
    g.setAttribute('normal', geo.getAttribute('normal').clone());
    if (geo.index) g.setIndex(geo.index.clone());
    else g.setIndex([...Array(count).keys()]);
    if (m) g.applyMatrix4(m);
    const own = geo.getAttribute('color');
    if (!paint && own) g.setAttribute('color', own.clone());
    else {
      const pos = g.getAttribute('position');
      const nor = g.getAttribute('normal');
      const cols = new Float32Array(count * 3);
      const p = new Vector3();
      const n = new Vector3();
      const out = new Color();
      const fixed = typeof paint === 'string' ? new Color(paint) : null;
      for (let i = 0; i < count; i++) {
        p.fromBufferAttribute(pos, i);
        n.fromBufferAttribute(nor, i);
        const c = fixed ?? (typeof paint === 'function' ? paint(p, n, out) : out.set('#ffffff'));
        cols[i * 3] = c.r;
        cols[i * 3 + 1] = c.g;
        cols[i * 3 + 2] = c.b;
      }
      g.setAttribute('color', new Float32BufferAttribute(cols, 3));
    }
    this.parts.push(g);
  }
  /** The merged mesh; its origin at `origin` (room units), so a fading tall thing knows where it stands. */
  mesh(origin?: Vector3): Mesh | null {
    if (this.parts.length === 0) return null;
    const merged = mergeGeometries(this.parts, false);
    for (const g of this.parts) g.dispose();
    const m = new Mesh(merged, this.material);
    if (origin) {
      merged.translate(-origin.x, -origin.y, -origin.z);
      m.position.copy(origin);
    }
    m.castShadow = this.cast;
    m.receiveShadow = this.receive;
    return m;
  }
}

const clay = (rough: number): MeshStandardMaterial => new MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: rough, metalness: 0 });

/** A colour a little lighter or darker. */
function lit(base: Color, dl: number, out: Color): Color {
  return out.copy(base).offsetHSL(0, 0, dl);
}

/**
 * A sheet of (cols + 1) x (rows + 1) points, joined into triangles, smooth. `colour` gives each point's colour.
 * It is turned so the point `ref` faces `facing` (so a face is seen from the side it should be).
 */
function grid(
  cols: number,
  rows: number,
  point: (i: number, j: number, out: Vector3) => void,
  colour: (i: number, j: number, p: Vector3, out: Color) => Color,
  facing: Vector3,
  ref: [number, number],
): BufferGeometry {
  const pos = new Float32Array((cols + 1) * (rows + 1) * 3);
  const col = new Float32Array(pos.length);
  const p = new Vector3();
  const c = new Color();
  const k = (i: number, j: number): number => i * (rows + 1) + j;
  for (let i = 0; i <= cols; i++) {
    for (let j = 0; j <= rows; j++) {
      point(i, j, p);
      pos.set([p.x, p.y, p.z], k(i, j) * 3);
      colour(i, j, p, c);
      col.set([c.r, c.g, c.b], k(i, j) * 3);
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) idx.push(k(i, j), k(i + 1, j), k(i, j + 1), k(i + 1, j), k(i + 1, j + 1), k(i, j + 1));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const n = new Vector3().fromBufferAttribute(g.getAttribute('normal'), k(ref[0], ref[1]));
  if (n.dot(facing) < 0) {
    for (let t = 0; t < idx.length; t += 3) [idx[t + 1], idx[t + 2]] = [idx[t + 2]!, idx[t + 1]!];
    g.setIndex(idx);
    g.computeVertexNormals();
  }
  return g;
}

// ---------- Rough stone faces: coursed stones, each its own lightness, the mortar between them sunk ----------

const COURSE = 4.2;
const FACE_ROWS_DY = COURSE / 3;
const FACE_FOOT = -0.6;
const BULGE = 0.85;

/** How far a face's stone stands out at (along, up), and which stone it is. */
function stoneAt(s: number, y: number, stoneLong: number, salt: number): { b: number; id: number } {
  const yy = y - FACE_FOOT;
  const k = Math.floor(yy / COURSE + 1e-6);
  const v = yy / COURSE - k;
  const q = s / stoneLong + (k % 2) * 0.5 + salt;
  const u = q - Math.floor(q + 1e-6);
  const id = Math.floor(q + 1e-6) + k * 7919 + salt * 131;
  const b = BULGE * Math.sqrt(Math.max(0, Math.sin(Math.PI * u))) * Math.sqrt(Math.max(0, Math.sin(Math.PI * v))) * (0.8 + 0.4 * hash(id));
  return { b, id };
}

/**
 * A stone face standing from below the ground to a top that may change along it.
 * `base(s)` gives the foot line's spot and the way the face looks out, for s from 0 to `long`.
 */
function stoneFace(
  bin: Bin,
  long: number,
  base: (s: number) => { x: number; z: number; top: number; out: Vector3 },
  salt: number,
): void {
  const cols = Math.max(4, Math.ceil(long / 1.5));
  const ds = long / cols;
  const stoneLong = ds * 4;
  let maxTop = 0;
  for (let i = 0; i <= cols; i++) maxTop = Math.max(maxTop, base(i * ds).top);
  const rows = Math.ceil((maxTop - FACE_FOOT) / FACE_ROWS_DY) + 1;
  const stone = new Color(FACE);
  const moss = new Color(MOSS);
  const bulgeOf = (i: number, j: number): { b: number; id: number; y: number; top: number } => {
    const s = i * ds;
    const f = base(s);
    const top = f.top - 0.2;
    const y = Math.min(FACE_FOOT + j * FACE_ROWS_DY, top);
    if (i === 0 || i === cols || j === 0 || y >= top - 1e-3) return { b: 0, id: -1, y, top };
    return { ...stoneAt(s, y, stoneLong, salt), y, top };
  };
  const g = grid(
    cols,
    rows,
    (i, j, out) => {
      const f = base(i * ds);
      const { b, y } = bulgeOf(i, j);
      const rough = b > 0 ? 0.12 * Math.sin(i * 1.7 + j * 2.3 + salt) : 0;
      out.set(f.x + f.out.x * (b + rough), y, f.z + f.out.z * (b + rough));
    },
    (i, j, p, out) => {
      const { b, id, top } = bulgeOf(i, j);
      if (id < 0) lit(stone, -0.1, out);
      else lit(stone, (hash(id) - 0.5) * 0.14 - (b < 0.3 ? 0.08 : 0), out);
      // Moss creeping over the top course, in patches.
      const creep = smoothstep(top - 1.8, top, p.y) * smoothstep(-0.2, 0.5, wave(p.x * 1.3, p.z * 1.3));
      return out.lerp(moss, creep * 0.8);
    },
    base(long / 2).out,
    [cols >> 1, 1],
  );
  bin.add(g);
}

// ---------- Woven willow: stakes, withies woven in and out between them, a bound top ----------

/** A woven willow rail along a line on a surface: `foot(t)` is the surface under it, `side(t)` the way across it. */
function willow(bin: Bin, long: number, foot: (t: number) => Vector3, side: (t: number) => Vector3, seed: number): void {
  const high = RAILS.willow;
  const n = Math.max(1, Math.round(long / 4.5));
  const stake = new Color(STAKE);
  const withy = new Color(WILLOW);
  const tmp = new Color();
  for (let k = 0; k <= n; k++) {
    const t = k / n;
    const f = foot(t);
    const lean = (hash(seed + k) - 0.5) * 0.08;
    const len = high + 0.7;
    const g = new CapsuleGeometry(0.42, len, 2, 6);
    bin.add(g, lit(stake, (hash(seed * 3 + k) - 0.5) * 0.1, tmp).getStyle(), mul(tf(f.x, f.y - 0.4 + len / 2, f.z), turnZ(lean), turnX(-lean)));
  }
  const steps = Math.max(4, Math.ceil(long / 1.5));
  const rod = (h: number, phase: number, wobble: number, r: number, radial: number, dl: number): void => {
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const f = foot(t);
      const s = side(t);
      const off = wobble * Math.cos(Math.PI * t * n + phase);
      pts.push([f.x + s.x * off, f.y + h + 0.15 * Math.sin(t * 9 + phase), f.z + s.z * off]);
    }
    const shade = lit(withy, dl, new Color());
    const paint: Paint = (p, _n, out) => lit(shade, 0.04 * wave(p.x * 2, p.z * 2 + p.y), out);
    bin.add(tube(pts, r, r, radial, steps), paint);
    for (const end of [pts[0]!, pts[pts.length - 1]!]) bin.add(new SphereGeometry(r * 1.05, 5, 4), paint, tf(end[0], end[1], end[2]));
  };
  rod(high * 0.28, 0, 0.45, 0.3, 5, -0.02);
  rod(high * 0.55, Math.PI, 0.45, 0.3, 5, 0.03);
  rod(high * 0.82, 0, 0.45, 0.3, 5, -0.01);
  rod(high, Math.PI / 2, 0.08, 0.5, 6, 0.06);
}

/** A willow rail along the raised wings' edge at radius r, from angle a0 to a1, following the ramp. */
function arcWillow(bin: Bin, r: number, a0: number, a1: number, seed: number): void {
  const long = (a1 - a0) * D2R * r;
  willow(
    bin,
    long,
    (t) => {
      const a = a0 + (a1 - a0) * t;
      const [x, z] = polar(a, r);
      return new Vector3(x, surfAt(a), z);
    },
    (t) => outward(a0 + (a1 - a0) * t),
    seed,
  );
}

// ---------- The build ----------

export function buildHearth(): Group {
  const hearth = new Group();
  hearth.name = 'hearth';
  // The structure on its own, in room units (x along, y up, z from the back), so its cost can be counted apart.
  const frame = new Group();
  frame.name = 'hearth-frame';
  frame.scale.setScalar(RU);
  frame.position.x = (-PLACE.width / 2) * RU;
  hearth.add(frame);

  const bins = {
    grass: new Bin(clay(0.95), false, true),
    stone: new Bin(clay(0.92)),
    top: new Bin(clay(0.95)),
    willow: new Bin(clay(0.85)),
    bark: new Bin(clay(0.9)),
    trunk: new Bin(clay(0.9)),
    crown: new Bin(clay(0.88)),
    iron: new Bin(clay(0.6)),
    glow: new Bin(new MeshBasicMaterial({ color: '#ffffff', vertexColors: true }), false, false),
  };
  const stoneC = new Color(FLAG);

  // ---------- 1. Ground: grass outside the courtyard, flagstones inside ----------

  {
    const base = new Color(GRASS);
    const g = grid(
      36,
      24,
      (i, j, out) => out.set((PLACE.width * i) / 36, 0, (PLACE.hearthDepth * j) / 24),
      (_i, _j, p, out) => out.copy(base).offsetHSL(0.01 * wave(p.x, p.z), 0, 0.035 * wave(p.x * 0.6, p.z * 0.6)),
      new Vector3(0, 1, 0),
      [18, 12],
    );
    bins.grass.add(g);
  }

  /** One flagstone: a soft cushion between two radii and two angles, a little gap all round. */
  const flagstone = (r0: number, r1: number, a0: number, a1: number, seed: number): void => {
    const gap = 0.28;
    const rm = (r0 + r1) / 2;
    const da = (gap / rm) / D2R;
    const ring: [number, number][] = [];
    for (let k = 0; k < 3; k++) ring.push(polar(a0 + da + ((a1 - a0 - 2 * da) * k) / 2, r1 - gap - hash(seed + k) * 0.3));
    for (let k = 0; k < 3; k++) ring.push(polar(a1 - da - ((a1 - a0 - 2 * da) * k) / 2, r0 + gap + hash(seed + 7 + k) * 0.3));
    // (Not under the cellar hatch: it sits in a hole in the paving.)
    if (ring.some(([x, z]) => Math.hypot(x - CELLAR_SPOT.x, z - CELLAR_SPOT.z) < HATCH_R + 0.4)) return;
    const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length;
    const cz = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    const top = FLAG_TOP + hash(seed + 3) * 0.04;
    const shade = (hash(seed + 5) - 0.5) * 0.13;
    const g = grid(
      6,
      2,
      (i, j, out) => {
        const [x, z] = ring[i % 6]!;
        if (j === 0) out.set(cx, top + 0.1, cz);
        else if (j === 1) out.set(x, top, z);
        else out.set(x + (x - cx) * 0.03, -0.25, z + (z - cz) * 0.03);
      },
      (_i, j, _p, out) => lit(stoneC, shade - (j === 2 ? 0.05 : 0), out),
      new Vector3(0, 1, 0),
      [0, 0],
    );
    bins.stone.add(g);
  };
  /** Rings of flagstones between radii, from angle a0 to a1, about `long` along each. */
  const pave = (radii: number[], a0: number, a1: number, long: number, seed: number): void => {
    for (let b = 0; b + 1 < radii.length; b++) {
      const r0 = radii[b]!;
      const r1 = radii[b + 1]!;
      const full = a1 - a0 >= 360;
      const span = ((a1 - a0) * D2R * (r0 + r1)) / 2;
      const n = Math.max(1, Math.round(span / long));
      const step = (a1 - a0) / n;
      const shift = full ? hash(seed + b) * step : 0;
      const edge = (k: number): number => {
        if (!full && (k === 0 || k === n)) return a0 + k * step;
        return a0 + shift + k * step + (hash(seed * 17 + b * 31 + (k % n)) - 0.5) * step * 0.3;
      };
      for (let k = 0; k < n; k++) flagstone(r0, r1, edge(k), full && k === n - 1 ? edge(0) + 360 : edge(k + 1), seed * 1000 + b * 100 + k);
    }
  };
  // The courtyard floor, out to COURT.floor, and the pantry's paving out to its kerb.
  pave([11.4, 16, 21.6, COURT.floor], 0, 360, 6, 1);
  pave([COURT.inner, 33.5, 39.5, 45.5, 51, COURT.outer - 2.4], WINGS.pantry.from, WINGS.pantry.to, 6.5, 2);

  // Stepping stones from the courtyard's front edge out to the Garden's path.
  for (let k = 0; k < 4; k++) {
    const z = COURT.cz + COURT.floor + 4.5 + k * 7.5;
    const x = COURT.cx + (k % 2 ? 1.6 : -1.6);
    const g = lumpy(new CylinderGeometry(3, 3.2, 0.5, 11), 0.08, 1.4, k);
    bins.stone.add(g, (p, _n, out) => lit(stoneC, (hash(k + 40) - 0.5) * 0.1 + 0.02 * wave(p.x * 3, p.z * 3), out), mul(tf(x, 0.0, z, 0, hash(k) * 3), tf(0, 0, 0, 0, 0, 0, [1, 1, 0.82])));
  }

  // ---------- 2. The fire ring, with embers and the fire ----------

  {
    // Packed earth round the fire, and grey ash in the ring.
    const packed = new CircleGeometry(11.6, 32);
    packed.rotateX(-Math.PI / 2);
    bins.stone.add(packed, (p, _n, out) => lit(new Color(PACKED), 0.03 * wave(p.x * 2, p.z * 2), out), tf(COURT.cx, 0.05, COURT.cz));
    const ash = new CircleGeometry(7.2, 28);
    ash.rotateX(-Math.PI / 2);
    bins.stone.add(ash, SOOT, tf(COURT.cx, 0.14, COURT.cz));
    // The ring of rounded stones, sooty on the side toward the fire.
    const N = 11;
    const soot = new Color(SOOT);
    for (let k = 0; k < N; k++) {
      const a = (k / N) * 360 + hash(k + 70) * 8;
      const [x, z] = polar(a, COURT.fire + (hash(k + 80) - 0.5) * 0.5);
      const g = lumpy(new SphereGeometry(1, 11, 8), 0.1, 2.2, k);
      const own = (hash(k + 90) - 0.5) * 0.12;
      bins.stone.add(
        g,
        (p, n, out) => {
          const d = Math.hypot(p.x - COURT.cx, p.z - COURT.cz);
          lit(stoneC, own - 0.04 + n.y * 0.05, out);
          return out.lerp(soot, smoothstep(COURT.fire + 0.3, COURT.fire - 2.2, d) * 0.75);
        },
        mul(tf(x, 0.85, z), turnY(-(a * D2R + Math.PI / 2)), turnZ((hash(k) - 0.5) * 0.25), tf(0, 0, 0, 0, 0, 0, [2.6 + hash(k + 3) * 0.5, 1.7 + hash(k + 4) * 0.4, 2.0])),
      );
    }
    // Embers: dark coals with glowing hearts, and four soft flames round the pot's belly.
    const coal = '#2e2624';
    for (let k = 0; k < 14; k++) {
      const a = k * 137.5;
      const r = 1.2 + (k % 5) * 1.15;
      const [x, z] = polar(a, r);
      bins.stone.add(new SphereGeometry(0.75, 7, 5), coal, tf(x, 0.3, z, 0, a, 0, [1.1, 0.55, 0.9]));
      bins.glow.add(new SphereGeometry(0.42, 6, 4), k % 2 ? '#ff9a4a' : '#ffc46a', tf(x, 0.55, z, 0, 0, 0, [1, 0.6, 1]));
    }
    const tongue = lathe(smooth([[0, 0], [1.1, 0.5], [1.4, 1.6], [1.0, 3.2], [0.45, 4.6], [0, 5.8]], 10), 10);
    const hot = new Color('#ffd77a');
    const warm = new Color('#ff9040');
    for (let k = 0; k < 4; k++) {
      const a = 45 + k * 90 + hash(k + 20) * 20;
      const [x, z] = polar(a, 5.4);
      const s = 0.85 + hash(k + 30) * 0.3;
      const o = outward(a);
      bins.glow.add(
        tongue.clone(),
        (p, _n, out) => out.copy(hot).lerp(warm, smoothstep(1.5, 6.5, p.y)),
        mul(tf(x, 0.3, z), tf(0, 0, 0, o.z * 0.18, 0, -o.x * 0.18), tf(0, 0, 0, 0, 0, 0, [s, s * (1 + hash(k + 50) * 0.3), s])),
      );
    }
  }

  // The tripod: three crooked wooden legs over the ring, lashed with willow where they cross, an iron chain to the pot.
  const APEX = new Vector3(COURT.cx, 21, COURT.cz);
  {
    for (const [k, a] of [30, 150, 270].entries()) {
      const [fx, fz] = polar(a, 13);
      const foot = new Vector3(fx, -0.3, fz);
      const dir = APEX.clone().sub(foot);
      const end = APEX.clone().addScaledVector(dir.clone().normalize(), 2.6);
      const mid = foot.clone().lerp(APEX, 0.5).add(new Vector3((hash(k) - 0.5) * 0.9, 0, (hash(k + 1) - 0.5) * 0.9));
      bins.bark.add(tube([[foot.x, foot.y, foot.z], [mid.x, mid.y, mid.z], [end.x, end.y, end.z]], 0.8, 0.55, 7, 12), (p, _n, out) => lit(new Color(BARK), 0.05 + 0.04 * wave(p.y * 3, p.x + p.z), out));
      bins.bark.add(new SphereGeometry(0.56, 6, 4), BARK, tf(end.x, end.y, end.z));
    }
    bins.willow.add(new TorusGeometry(1.15, 0.38, 5, 12), ROPE, tf(APEX.x, APEX.y - 0.2, APEX.z, Math.PI / 2));
    bins.willow.add(new TorusGeometry(1.05, 0.32, 5, 12), WILLOW, tf(APEX.x, APEX.y + 0.6, APEX.z, Math.PI / 2 + 0.3, 0.4));
    // The pot's bail over its rim (the cauldron's rim stands 1.16 of its units up, about 0.68 across), and the chain.
    const rimY = 1.16 / RU;
    const rimR = 0.68 / RU;
    bins.iron.add(new TorusGeometry(rimR, 0.2, 6, 22, Math.PI), IRON, tf(COURT.cx, rimY, COURT.cz, 0, 0.5));
    const bailTop = rimY + rimR;
    const links = Math.max(3, Math.round((APEX.y - 0.6 - bailTop) / 1.15));
    for (let k = 0; k < links; k++) {
      const y = bailTop + 0.45 + ((APEX.y - 0.6 - bailTop - 0.45) * (k + 0.5)) / links;
      bins.iron.add(new TorusGeometry(0.62, 0.16, 5, 10), IRON, tf(COURT.cx, y, COURT.cz, 0, k % 2 ? Math.PI / 2 : 0, 0, [1, 1.25, 1]));
    }
  }

  // ---------- 3. Terraces and ramps: solid crescents, rough stone faces, earth and moss on top ----------

  {
    // The top: earth with moss in patches, worn bare along the middle where the critters walk; a rolled lip over
    // each edge, so the earth spills over the stone.
    const NA = 127;
    const radial: { r: number; lip: boolean }[] = [{ r: COURT.inner - 1.1, lip: true }];
    for (let j = 0; j <= 12; j++) radial.push({ r: COURT.inner + ((COURT.outer - COURT.inner) * j) / 12, lip: false });
    radial.push({ r: COURT.outer + 1.1, lip: true });
    const rows = radial.length - 1;
    const mid = (COURT.inner + COURT.outer) / 2;
    const half = (COURT.outer - COURT.inner) / 2;
    const earth = new Color(EARTH);
    const moss = new Color(MOSS);
    const angleOf = (i: number, r: number): number => (i <= NA ? A0 + ((A1 - A0) * i) / NA : A1 + 1.1 / r / D2R);
    const mossAt = (x: number, z: number, r: number): number => {
      if (Math.hypot(x - RUG.x, z - RUG.z) < RUG.r + 1.2) return 0;
      const worn = 0.3 + 0.7 * smoothstep(0.15, 0.75, Math.abs(r - mid) / half);
      return smoothstep(-0.05, 0.45, wave(x * 0.8, z * 0.8)) * worn;
    };
    const g = grid(
      NA + 1,
      rows,
      (i, j, out) => {
        const { r, lip } = radial[j]!;
        const a = angleOf(i, r);
        const [x, z] = polar(a, r);
        let y = surfAt(a);
        if (lip || i > NA) y = Math.max(0.05, y - 0.85);
        else y += 0.32 * mossAt(x, z, r) * smoothstep(0, 2, Math.min(j - 1, rows - 1 - j));
        out.set(x, y, z);
      },
      (i, j, p, out) => {
        const { r, lip } = radial[j]!;
        const m = lip || i > NA ? 0.55 : mossAt(p.x, p.z, r);
        return out.copy(earth).lerp(moss, m).offsetHSL(0, 0, 0.03 * wave(p.x * 2.3, p.z * 2.3) + (lip ? -0.04 : 0));
      },
      new Vector3(0, 1, 0),
      [NA >> 1, rows >> 1],
    );
    bins.top.add(g);

    // The faces: the outer and the inner, and the bedroom's right end where it drops to the pantry.
    for (const [salt, r, sign] of [[0, COURT.outer, 1], [3, COURT.inner, -1]] as const) {
      const long = (A1 - A0) * D2R * r;
      stoneFace(
        bins.stone,
        long,
        (s) => {
          const a = A0 + s / r / D2R;
          const [x, z] = polar(a, r);
          return { x, z, top: surfAt(a), out: outward(a).multiplyScalar(sign) };
        },
        salt,
      );
    }
    stoneFace(
      bins.stone,
      COURT.outer - COURT.inner,
      (s) => {
        const [x, z] = polar(A1, COURT.inner + s);
        return { x, z, top: surfAt(A1), out: around(A1) };
      },
      7,
    );

    // The pantry: paving (above), with a low stone kerb along its outer edge, in blocks.
    const kr = COURT.outer - 1.2;
    const pa0 = WINGS.pantry.from;
    const pa1 = WINGS.pantry.to;
    const klong = (pa1 - pa0) * D2R * kr;
    const kcols = Math.ceil(klong);
    const prof: [number, number][] = [[-1.25, -0.3], [-1.3, RAILS.kerb * 0.6], [-0.95, RAILS.kerb * 0.92], [0, RAILS.kerb], [0.95, RAILS.kerb * 0.92], [1.3, RAILS.kerb * 0.6], [1.25, -0.3]];
    const BLOCK = 4;
    const kerb = grid(
      kcols,
      prof.length - 1,
      (i, j, out) => {
        const s = (klong * i) / kcols;
        const u = (s / BLOCK) % 1;
        const pinch = u < 0.1 || u > 0.9 ? 0.86 : 1;
        const a = pa0 + s / kr / D2R;
        const [dr, dy] = prof[j]!;
        const [x, z] = polar(a, kr + dr * pinch);
        out.set(x, dy > 0 ? dy * (pinch === 1 ? 1 : 0.9) : dy, z);
      },
      (i, _j, _p, out) => {
        const s = (klong * i) / kcols;
        const u = (s / BLOCK) % 1;
        return lit(new Color(FACE), (hash(Math.floor(s / BLOCK) + 500) - 0.5) * 0.14 - (u < 0.1 || u > 0.9 ? 0.06 : 0), out);
      },
      new Vector3(0, 1, 0),
      [kcols >> 1, 3],
    );
    bins.stone.add(kerb);
    for (const a of [pa0, pa1]) {
      const [x, z] = polar(a, kr);
      bins.stone.add(new SphereGeometry(1.3, 8, 6), FACE, tf(x, 0.6, z, 0, 0, 0, [1, RAILS.kerb / 1.3 - 0.45, 1]));
    }

    // A flat-topped boulder in the pantry, for the bread box to sit on.
    const bb = HEARTH_THINGS.find((t) => t.kind === 'breadbox');
    if (bb && bb.y > 0) {
      const g2 = lumpy(lathe(smooth([[0, -0.5], [5.0, -0.5], [5.3, bb.y * 0.4], [4.8, bb.y * 0.85], [3.6, bb.y], [0, bb.y]], 10), 14), 0.06, 1.1, 3);
      bins.stone.add(g2, (p, n, out) => lit(new Color(STAND), 0.04 + n.y * 0.04 + 0.03 * wave(p.x * 2, p.z * 2), out), tf(bb.x, 0, bb.z));
    }
  }

  // ---------- 4. Woven willow rails, open only where the spiral runs on ----------

  {
    const rin = COURT.inner + 0.9;
    const rout = COURT.outer - 0.9;
    const start = A0 + 3; // (the ramp's foot, at the ground, is its way in)
    // The tree's trunk stands in the bedroom's outer edge: it is the rail there.
    const trunkA = Math.atan2(TREE.z - COURT.cz, TREE.x - COURT.cx) / D2R + 360;
    const trunkHalf = Math.asin(Math.min(1, (TREE.trunk + 0.8) / rout)) / D2R;
    const slideHalf = SLIDE_GAP / rout / D2R;
    arcWillow(bins.willow, rin, start, A1, 11);
    for (const [a0, a1, seed] of [
      [start, SLIDE_A - slideHalf, 21],
      [SLIDE_A + slideHalf, trunkA - trunkHalf, 31],
      [trunkA + trunkHalf, A1, 41],
    ] as const) {
      if (a1 > a0) arcWillow(bins.willow, rout, a0, a1, seed);
    }
    // Across the bedroom's right end, where it drops to the pantry.
    const [x0, z0] = polar(A1, rin);
    const [x1, z1] = polar(A1, rout);
    const y = surfAt(A1);
    const back = around(A1).multiplyScalar(-0.9);
    willow(bins.willow, rout - rin, (t) => new Vector3(x0 + (x1 - x0) * t + back.x, y, z0 + (z1 - z0) * t + back.z), () => around(A1), 51);
  }

  // ---------- 5. Standing stones: tall, rounded, leaning a little, each its own lightness ----------

  const standGeo = (high: number, seed: number): BufferGeometry => {
    const B = 4;
    return lumpy(lathe(smooth([[0, -1.5], [B * 0.95, -1.5], [B, high * 0.1], [B * 0.97, high * 0.35], [B * 0.85, high * 0.6], [B * 0.62, high * 0.82], [B * 0.3, high * 0.96], [0, high]], 14), 14), 0.3, 0.35, seed);
  };
  STONES.forEach((s, k) => {
    const [x, z] = polar(s.at, STONE_R);
    const lean = 0.05 + hash(k + 200) * 0.05;
    const m = mul(tf(x, 0, z), turnY(Math.PI / 2 - s.at * D2R), turnX(lean), turnZ((hash(k + 210) - 0.5) * 0.12), tf(0, 0, 0, 0, 0, 0, [1, 1, 0.72]));
    const own = [0.06, -0.05, 0.1, -0.08, 0.02, -0.11][k % 6]!;
    const base = new Color(STAND);
    const moss = new Color(MOSS);
    bins.stone.add(standGeo(s.high, k * 5), (p, n, out) => lit(base, own + n.y * 0.04 + 0.035 * wave(p.y * 0.9, p.x + p.z), out).lerp(moss, smoothstep(2.6, 0.2, p.y) * 0.55), m);
  });

  // The torch's bracket on the 40° stone: an iron plate on the stone, an arm out, a ring the torch hangs in.
  const torch = HEARTH_THINGS.find((t) => t.kind === 'torch');
  if (torch) {
    const k = STONES.findIndex((s) => s.at === 40);
    const s = STONES[k >= 0 ? k : 0]!;
    const [sx, sz] = polar(s.at, STONE_R);
    const ringY = torch.y + 0.2 / RU;
    const toStone = new Vector3(sx - torch.x, 0, sz - torch.z);
    const dist = toStone.length();
    toStone.normalize();
    const reach = Math.max(1, dist - 2.6);
    const yaw = Math.atan2(toStone.x, toStone.z);
    bins.iron.add(new TorusGeometry(1.5, 0.22, 6, 18), IRON, tf(torch.x, ringY, torch.z, Math.PI / 2));
    bins.iron.add(new CylinderGeometry(0.28, 0.28, reach, 6), IRON, mul(tf(torch.x + toStone.x * (1.5 + reach / 2), ringY, torch.z + toStone.z * (1.5 + reach / 2), 0, yaw), turnX(Math.PI / 2)));
    bins.iron.add(new CylinderGeometry(1.1, 1.1, 0.5, 10), IRON, mul(tf(torch.x + toStone.x * (1.5 + reach), ringY, torch.z + toStone.z * (1.5 + reach), 0, yaw), turnX(Math.PI / 2), tf(0, 0, 0, 0, 0, 0, [1, 1, 1.6])));
  }

  // ---------- 6. The tree: a thick living trunk through the bedroom terrace, roots over the back corners, a lobed crown ----------

  {
    const bark = new Color(BARK);
    const barkPaint: Paint = (p, _n, out) => lit(bark, 0.05 * wave(p.x * 1.6 + p.y * 0.4, p.z * 1.6 - p.y * 0.3), out);
    const T = TREE;
    // The trunk, leaning a little toward the courtyard as it rises, and a flared foot of buttress roots on the terrace.
    bins.trunk.add(tube([[T.x, -0.5, T.z], [T.x, 14, T.z + 0.4], [T.x, 28, T.z + 1.4], [T.x + 0.5, 40, T.z + 4], [T.x, 50, T.z + 9], [T.x, 57, T.z + 13]], T.trunk, T.trunk * 0.58, 14, 24), barkPaint);
    bins.trunk.add(new SphereGeometry(T.trunk * 0.58, 12, 8), barkPaint, tf(T.x, 57, T.z + 13));
    const bedY = surfAt(270);
    for (const [dx, dz] of [[-9, -2], [9, -1.5], [8.5, 7], [-4, 9]] as const) {
      bins.trunk.add(tube([[T.x + dx * 0.35, bedY + 3.2, T.z + 1.2 + dz * 0.3], [T.x + dx * 0.75, bedY + 0.7, T.z + 1.2 + dz * 0.75], [T.x + dx * 1.1, bedY + 0.15, T.z + 1.2 + dz * 1.05]], 2.2, 0.5, 7, 8), barkPaint);
      bins.trunk.add(new SphereGeometry(0.52, 6, 4), barkPaint, tf(T.x + dx * 1.1, bedY + 0.15, T.z + 1.2 + dz * 1.05));
    }
    // Branches out under the crown: three carry the jar lanterns, one reaches out to the rain chain.
    const branches: [number, number, number][][] = [
      [[T.x - 1, 46, T.z + 7], [T.x - 12, 52, T.z + 19], [70, 51.6, 38], [62, 51, 47]],
      [[T.x + 1, 46, T.z + 7], [T.x + 12, 52, T.z + 19], [110, 51.6, 38], [118, 51, 47]],
      [[T.x - 2, 44, T.z + 5], [74, 50, 30], [60, 48.7, 52], [54, 47.6, 59]],
      [[T.x, 52, T.z + 11], [T.x, 55.5, 36], [T.x + 1, 55, 52]],
      [[T.x - 2, 48, T.z + 6], [72, 51, 12], [60, 50, 6]],
      [[T.x + 2, 48, T.z + 6], [108, 51, 12], [120, 50, 6]],
      [[T.x + 3, 45, T.z + 6], [118, 48.5, 18], [140, 47, 24], [WHIMSY.rainBarrel.x, WHIMSY.rainBarrel.chain + 1.4, WHIMSY.rainBarrel.z]],
    ];
    for (const b of branches) bins.trunk.add(tube(b, 2.3, 0.75, 8, 16), barkPaint);
    for (const b of branches) {
      const e = b[b.length - 1]!;
      bins.trunk.add(new SphereGeometry(0.78, 6, 4), barkPaint, tf(e[0], e[1], e[2]));
    }

    // Roots over the back corners, half sunk in the grass, round the standing stones.
    const roots: [number, number, number][][] = [
      [[T.x - 5, 1.2, T.z - 5], [72, 0.6, 1.0], [56, 0.45, 1.4], [36, 0.35, 5], [14, 0.25, 9]],
      [[T.x + 5, 1.2, T.z - 5], [110, 0.6, 1.0], [126, 0.45, 2.4], [148, 0.35, 7], [170, 0.25, 12]],
      [[T.x - 3, 1.0, T.z - 5.5], [81, 0.5, 0.8], [74, 0.3, 0.7]],
      [[T.x + 3, 1.0, T.z - 5.5], [100, 0.5, 0.9], [110, 0.3, 1.2]],
    ];
    roots.forEach((r, k) => {
      bins.bark.add(tube(r, k < 2 ? 2.4 : 1.6, 0.35, 7, k < 2 ? 22 : 10), barkPaint);
      const e = r[r.length - 1]!;
      bins.bark.add(new SphereGeometry(0.37, 6, 4), barkPaint, tf(e[0], e[1], e[2]));
    });

    // The crown: one wide soft dome and a ring of lobes round it, higher in the middle, the underside clear of the
    // lanterns; a small lobe out at the rain chain's branch.
    const leaf = new Color(LEAF);
    const lobes: { x: number; y: number; z: number; r: number; v: number }[] = [{ x: T.crownX, y: T.crownY - 1, z: T.crownZ, r: 30, v: 11 }];
    for (let k = 0; k < 8; k++) {
      const a = (k * 45 + 22.5) * D2R;
      lobes.push({ x: T.crownX + 33 * Math.cos(a), y: T.crownY - 7 + hash(k + 300) * 2, z: T.crownZ + 33 * Math.sin(a), r: 17 + hash(k + 310) * 2, v: 9.5 });
    }
    for (let k = 0; k < 5; k++) {
      const a = (k * 72 + 10) * D2R;
      lobes.push({ x: T.crownX + 17 * Math.cos(a), y: T.crownY + 4, z: T.crownZ + 17 * Math.sin(a), r: 13, v: 7.5 });
    }
    lobes.push({ x: 138, y: 54, z: 26, r: 11, v: 7 });
    lobes.forEach((l, k) => {
      const own = (hash(k + 400) - 0.5) * 0.08;
      bins.crown.add(lumpy(new SphereGeometry(1, 16, 10), 0.07, 3.2, k), (p, n, out) => lit(leaf, own + n.y * 0.07 + 0.03 * wave(p.x, p.z), out), tf(l.x, l.y, l.z, 0, hash(k) * 6, 0, [l.r, l.v, l.r]));
    });

    // The fishbowl's stump by the open front: bark round, a pale cut top.
    const s = FISHBOWL;
    const cut = new Color(CUT);
    bins.bark.add(
      lathe(smooth([[0, -0.3], [4.6, -0.3], [3.9, 0.7], [3.5, 2], [3.4, s.stand - 0.6], [3.2, s.stand], [0, s.stand]], 12), 16),
      (p, n, out) => (n.y > 0.8 && p.y > s.stand - 0.4 ? lit(cut, -0.12 * smoothstep(2.2, 0.4, Math.hypot(p.x - s.x, p.z - s.z)), out) : barkPaint(p, n, out)),
      tf(s.x, 0, s.z),
    );
  }

  // The jar lanterns' cords, up from where each hangs into the crown (with the willow: one draw).
  for (const l of WHIMSY.lanterns) bins.willow.add(new CylinderGeometry(0.13, 0.13, 4, 5), ROPE, tf(l.x, l.y + 2, l.z));

  // ---------- The merged structure ----------

  for (const [name, bin] of Object.entries(bins)) {
    if (name === 'trunk' || name === 'crown') continue;
    const m = bin.mesh();
    if (m) {
      m.name = `hearth-${name}`;
      frame.add(m);
    }
  }
  const trunk = bins.trunk.mesh(new Vector3(TREE.x, 0, TREE.z));
  if (trunk) {
    trunk.name = 'hearth-trunk';
    trunk.userData.fadeRadius = 3;
    frame.add(trunk);
    tall.push(trunk);
  }
  const crown = bins.crown.mesh();
  if (crown) {
    crown.name = 'hearth-crown';
    frame.add(crown);
    roofs.push(crown);
  }

  // ---------- 7. The rug, today's things, the fishbowl, the critters ----------

  {
    const SIZE = 256;
    const cv = document.createElement('canvas');
    cv.width = cv.height = SIZE;
    const c = cv.getContext('2d');
    if (c) {
      const ring = (r: number, fill: string): void => {
        c.beginPath();
        c.arc(SIZE / 2, SIZE / 2, r, 0, Math.PI * 2);
        c.fillStyle = fill;
        c.fill();
      };
      ring(SIZE / 2, '#aebfe3');
      ring(SIZE / 2 - 10, '#f9e9cf');
      ring(SIZE / 2 - 34, '#f6e1c1');
      c.beginPath();
      c.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 22, 0, Math.PI * 2);
      c.strokeStyle = '#8796c4';
      c.lineWidth = 3;
      c.setLineDash([8, 8]);
      c.stroke();
    }
    const tex = new CanvasTexture(cv);
    tex.colorSpace = SRGBColorSpace;
    const g = new CircleGeometry(RUG.r * RU, 40);
    g.rotateX(-Math.PI / 2);
    const rug = new Mesh(g, new MeshStandardMaterial({ map: tex, roughness: 1, metalness: 0 }));
    rug.name = 'hearth-rug';
    rug.position.copy(at(RUG.x, RUG.z, RUG.y + SURF + 0.08));
    rug.receiveShadow = true;
    hearth.add(rug);
  }

  const bowl = animal('fishbowl', { fish: FISHBOWL.fish });
  place(bowl, FISHBOWL.x, FISHBOWL.z, FISHBOWL.stand);
  hearth.add(bowl);

  const sim = createSim(1, defaultGenome(), 'roam');
  const used = new Set<number>();
  /** The state a thing is in when it is on: lit, playing, on. */
  const ON_STATES = ['lit', 'playing', 'on'];
  const things = new Group();
  things.name = 'hearth-things';
  hearth.add(things);
  for (const spot of HEARTH_THINGS) {
    if (spot.kind === 'platform') {
      // (The floating platform is the room's own slab, not a thing's shape: as room3d.ts draws it.)
      things.add(platformSlab(spot.x, spot.z, spot.y));
      continue;
    }
    const make = SHAPES[spot.kind];
    const o = sim.objects.find((t) => t.kind === spot.kind && t.present && !used.has(t.id)) ?? sim.objects.find((t) => t.kind === spot.kind && !used.has(t.id));
    if (!make || !o) continue;
    used.add(o.id);
    if (spot.on) {
      const def = KIND_DEFS[o.kind as keyof typeof KIND_DEFS];
      const on = def?.states.find((st) => ON_STATES.includes(st));
      if (on) setState(o, on);
      // (A lit cauldron's own warmth climbs to its hottest: show it there, with its full steam.)
      if (o.kind === 'cauldron') o.warmth = 1;
    }
    const shape = make();
    shape.update(sim, o, 0, 0);
    place(shape.group, spot.x, spot.z, spot.y);
    shape.group.traverse((c) => {
      if ((c as Mesh).isMesh) (c as Mesh).receiveShadow = true;
    });
    things.add(shape.group);
  }

  for (const c of CRITTERS) {
    const body = buildCritter(lookFromSeed(c.seed));
    body.update({ state: puppetState(c.state), time: 0 });
    place(body.group, c.x, c.z, c.y);
    body.group.rotation.y = c.turn;
    hearth.add(body.group);
  }

  // ---------- 8. Whimsy ----------

  {
    const w = WHIMSY;
    // The slide: its foot on the grass, turned to face its top on the play terrace's edge.
    const dx = SLIDE_TOP_X - SLIDE_FOOT.x;
    const dz = SLIDE_TOP_Z - SLIDE_FOOT.z;
    const sl = slide(Math.hypot(dx, dz), w.slide.topY);
    place(sl, SLIDE_FOOT.x, SLIDE_FOOT.z, 0);
    sl.rotation.y = Math.atan2(-dx, -dz);
    hearth.add(sl);

    w.stools.forEach((s, k) => {
      const g = mushroomStool(k);
      place(g, s.x, s.z, FLAG_TOP);
      g.rotation.y = hash(k + 600) * Math.PI * 2;
      hearth.add(g);
    });

    // Jar lanterns, each on its short cord up into the crown (the cords are with the willow, above).
    w.lanterns.forEach((l, k) => {
      const g = jarLantern(k);
      place(g, l.x, l.z, l.y);
      hearth.add(g);
    });
    // The gong, facing the fire.
    const gg = gong();
    place(gg, w.gong.x, w.gong.z, FLAG_TOP);
    gg.rotation.y = Math.atan2(COURT.cx - w.gong.x, COURT.cz - w.gong.z);
    hearth.add(gg);

    // The pulley on the pantry floor at the bedroom's right end, its arm out over the pantry toward the fire.
    const pu = pulley(w.pulley.high);
    place(pu, PULLEY_SPOT.x, PULLEY_SPOT.z, FLAG_TOP);
    pu.rotation.y = Math.atan2(COURT.cx - PULLEY_SPOT.x, COURT.cz - PULLEY_SPOT.z);
    hearth.add(pu);

    // The cellar hatch, flush with the paving.
    hearth.add(place(cellarHatch(), CELLAR_SPOT.x, CELLAR_SPOT.z, FLAG_TOP));

    // The rain barrel on the grass, under the branch that reaches out to it.
    hearth.add(place(rainBarrel(w.rainBarrel.chain), w.rainBarrel.x, w.rainBarrel.z, 0));
  }

  // ---------- 9. Night: warm light at the fire, the torch, the candle and the lava lamp ----------

  const glows: { light: PointLight; night: number }[] = [];
  const warm = (x: number, z: number, y: number, colour: string, night: number, reach: number): void => {
    const light = new PointLight(colour, 0, reach * RU, 1.2);
    light.position.copy(at(x, z, y));
    light.visible = false;
    hearth.add(light);
    glows.push({ light, night });
  };
  const spotOf = (kind: string) => HEARTH_THINGS.find((t) => t.kind === kind);
  {
    // The fire's reaches the terraces' inner faces all round, and the tops of the near wings.
    warm(COURT.cx, COURT.cz, 9, '#ffb26b', 9, 80);
    if (torch) warm(torch.x - 2, torch.z - 2, torch.y + 7, '#ffc07a', 3.5, 40);
    const candle = spotOf('candle');
    if (candle) warm(candle.x, candle.z + 2, candle.y + 8, '#ffd08a', 2.5, 32);
    const lamp = spotOf('lamp');
    if (lamp) warm(lamp.x + 2, lamp.z, lamp.y + 9, '#ffb98c', 2.2, 30);
  }
  nightHooks.push((night: boolean) => {
    for (const g of glows) {
      g.light.visible = night;
      g.light.intensity = night ? g.night : 0;
    }
  });

  return hearth;

  function platformSlab(x: number, z: number, y: number): Group {
    const slab = new Group();
    const wide = (2 * PLATFORM_HALF_WIDTH * PX_PER_UNIT) / 50;
    const top = new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial({ color: '#f6f4f0', roughness: 0.7 }));
    top.scale.set(wide, 0.3, 2.3);
    top.position.y = -0.15;
    top.castShadow = top.receiveShadow = true;
    slab.add(top);
    const puff = new CylinderGeometry(0.5, 0.2, 0.3, 16);
    const puffMat = new MeshStandardMaterial({ color: '#e4e0d8', roughness: 0.7 });
    for (const side of [-1, 1]) {
      const m = new Mesh(puff, puffMat);
      m.position.set(side * wide * 0.3, -0.45, 0);
      m.castShadow = true;
      slab.add(m);
    }
    place(slab, x, z, y);
    return slab;
  }
}

/** The layout's word for how a critter feels, as a state the puppet has ('happy' is not one: the nearest is 'content'). */
function puppetState(word: string): PuppetState {
  if ((STATES as readonly string[]).includes(word)) return word as PuppetState;
  return 'content';
}
