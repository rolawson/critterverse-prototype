// The Hearth for the look-only mock-up, as a fire-ring courtyard (research/hearth-garden.md, section 12a; Rob, 11/28:
// "Fire-ring courtyard"). An open stone fire ring is the very middle, with the game's lit cauldron hung over it from a
// wooden tripod. The back is hollow (Rob, 11/28: "directly behind the hearth could be more scaffolded, and the entire
// area below the bedroom could then be utilized"): plank decks and ramps on lashed branch poles spiral up the left side
// to the bedroom, a deck wrapped round the living tree whose crown is the roof, and the playroom is on the ground under
// it, like a den. The pantry is paved on the ground at the right. Natural things only: stone, lashed poles, planks,
// woven willow, earth and moss, the tree. Every spot and size comes from layout.ts, in room units.
//
// Phone cost: the structure is built in room units inside one group scaled by RU, and its pieces are merged by material
// into a handful of meshes (each piece's lightness rides in its vertex colours, so one stone material draws every stone).
// Today's things are the game's own shapes (view3d/things3d.ts SHAPES), each shown once in its state from a fresh
// roaming-room game; the critters are the game's own (critter3d.ts); the whimsy is whimsy.ts's. Nothing moves.

import {
  Box3,
  BoxGeometry,
  BufferGeometry,
  CapsuleGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import type { Material, Object3D } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { KIND_DEFS, PLATFORM_HALF_WIDTH, createSim, defaultGenome } from '../core/index.ts';
import { lookFromSeed } from '../core/look.ts';
import { setState } from '../core/room.ts';
import { STATES } from '../view/puppet.ts';
import type { PuppetState } from '../view/puppet.ts';
import { PX_PER_UNIT } from '../view/render/stage.ts';
import { buildCritter } from '../view3d/critter3d.ts';
import { SHAPES } from '../view3d/things3d.ts';
import { TORCH_STONE, torchSpot } from '../core/hearth.ts';
import { COURT, CRITTERS, DECKS, FISHBOWL, GROUND, HEARTH_THINGS, LEVELS, PLACE, POLES, RAILS, SLIDE, STONES, STONE_R, TREE, WHIMSY } from './layout.ts';
import { animal } from './animals.ts';
import { lathe, lumpy, mul, smooth, tf, tube, turnX, turnY, turnZ } from './plants.ts';
import { at, nightHooks, place, roofs, RU, tall } from './space.ts';
import { cellarHatch, gong, jarLantern, mushroomStool, pulley, rainBarrel } from './whimsy.ts';

// ---------- Colours (lightness first: stone lightest, earth darker, bark darker still) ----------

const GRASS = '#93bf6c'; // the Garden's own (garden-things.ts)
const FLAG = '#cdc6b8'; // flagstones, the lightest thing on the ground
const FACE = '#b8ab98'; // the pantry's kerb, a little darker
const STAND = '#b2a999'; // the standing stones
const SOOT = '#4a403a';
const PACKED = '#8a7258'; // packed earth round the fire (HH 11/28: a shade lighter, under the crown's shadow)
const EARTH = '#94744f';
const MOSS = '#87aa5c';
const WILLOW = '#bf9663';
const STAKE = '#8d6a47';
const BARK = '#7a5a40';
const CUT = '#d9b17c'; // a cut stump's pale top
const PLANK = '#c09a70'; // weathered planks: lighter than the poles, darker than stone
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
/** A spot from the first (180 by 120) layout, scaled round the middle to the Hearth's size now (HH, Rob's "cramped"). */
const OLD = 1.4;
const ox = (x: number): number => COURT.cx + (x - 90) * OLD;
const oz = (z: number): number => COURT.cz + (z - 60) * OLD;
/** The crown's spread, against the first layout's. */
const CROWN = TREE.crownR / 50;

/** A geometry with a colour in each vertex, by its height (GF: the fire's own pieces, outside the merged bins). */
function tinted(g: BufferGeometry, colour: (y: number) => Color): BufferGeometry {
  const pos = g.getAttribute('position');
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const c = colour(pos.getY(i));
    cols.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new Float32BufferAttribute(cols, 3));
  return g;
}
const outward = (a: number): Vector3 => new Vector3(Math.cos(a * D2R), 0, Math.sin(a * D2R));
/** The way round (toward bigger angles) at an angle. */
const around = (a: number): Vector3 => new Vector3(-Math.sin(a * D2R), 0, Math.cos(a * D2R));

// ---------- The spiral: the decks' walking height at each angle ----------

const SPIRAL = [DECKS.ramp1, DECKS.landing, DECKS.ramp2, DECKS.bed] as const;
/** The planks' tops stand this little over the level, so things set at the level sit on them, not in them. */
const SURF = 0.12;
/** The planks' walking surface over a deck's level (room units), for the game's page to stand things on (view3d/hearth3d.ts). */
export const DECK_SURF = SURF;
/** How thick a plank is, and the bearers (round logs) under them. */
const PLANK_T = 0.9;
const BEAM_R = 0.85;
/** The walking height up the spiral at an angle: flat on a deck, rising up a ramp, easing in and out at its ends. */
function levelAt(a: number): number {
  for (const d of SPIRAL) {
    if (a <= d.to) {
      const t = clamp((a - d.from) / (d.to - d.from), 0, 1);
      return d.y0 + (d.y1 - d.y0) * (0.6 * t + 0.4 * t * t * (3 - 2 * t));
    }
  }
  return DECKS.bed.y1;
}
const surfAt = (a: number): number => levelAt(a) + SURF;
/** Where a bearer's middle runs under the planks at an angle (never below the ground). */
const beamAt = (a: number): number => Math.max(BEAM_R * 0.7, surfAt(a) - PLANK_T - BEAM_R);

/** Flagstones' tops stand this high (a little over the grass). */
const FLAG_TOP = 0.1;

// ---------- The tree's trunk, which the bedroom deck wraps round ----------

/** The trunk's line, foot to fork (leaning a little toward the courtyard as it rises), and how it thins. */
// (HH, 11/28, Rob: "the upper level is a bit low... raise it". The trunk passes the landing's and the bedroom deck's
// levels, and everything over the deck (the fork, the branches, the ropes' branches, the crown) stands as high over the
// deck as it was first drawn over a deck at 28, so the crown stays well above the deck however high the rules put it.)
/** The height the tree's crown is drawn at: the rules' (TREE.crownY), or higher if the deck has risen under it. */
const CROWN_Y = Math.max(TREE.crownY, LEVELS.bed + 36);
/** How much higher than first drawn (for a crown at 64) the fork, the branches and the crown stand. */
const TREE_UP = CROWN_Y - 64;
const TRUNK_PTS: [number, number, number][] = [
  [TREE.x, -0.5, TREE.z],
  [TREE.x, LEVELS.landing, TREE.z + 0.4],
  [TREE.x, LEVELS.bed, TREE.z + 1.4],
  [TREE.x + 0.5, 40 + TREE_UP, TREE.z + 4],
  [TREE.x, 50 + TREE_UP, TREE.z + 9],
  [TREE.x, 57 + TREE_UP, TREE.z + 13],
];
const TRUNK_TOP_R = TREE.trunk * 0.58;
/** The trunk's middle and its radius at a height (along its polyline, as tube() thins it). */
function trunkAt(y: number): { x: number; z: number; r: number } {
  const lens = [0];
  for (let i = 1; i < TRUNK_PTS.length; i++) {
    const [ax, ay, az] = TRUNK_PTS[i - 1]!;
    const [bx, by, bz] = TRUNK_PTS[i]!;
    lens.push(lens[i - 1]! + Math.hypot(bx - ax, by - ay, bz - az));
  }
  const total = lens[lens.length - 1]!;
  for (let i = 1; i < TRUNK_PTS.length; i++) {
    const [ax, ay, az] = TRUNK_PTS[i - 1]!;
    const [bx, by, bz] = TRUNK_PTS[i]!;
    if (y <= by || i === TRUNK_PTS.length - 1) {
      const t = clamp((y - ay) / (by - ay), 0, 1);
      const s = (lens[i - 1]! + (lens[i]! - lens[i - 1]!) * t) / total;
      return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, r: TREE.trunk + (TRUNK_TOP_R - TREE.trunk) * s };
    }
  }
  return { x: TREE.x, z: TREE.z, r: TREE.trunk };
}
/** The hole in the bedroom deck where the trunk passes through: the trunk at the planks, a finger's gap round it. */
const HOLE = (() => {
  const t = trunkAt(LEVELS.bed);
  return { x: t.x, z: t.z, r: t.r + 0.6 };
})();

/** The bedroom deck's inner edge is hung from the tree by ropes (so the den under it has no poles toward the fire): the
 *  angles of the ropes, and how far out they hang, just in front of the deck's edge. Each holds a tie under the deck. */
const HANGERS = [220, 254, 290, 322] as const;
const HANGER_R = DECKS.bed.r0 - 0.9;
/** How high the branches that hold them run. */
const HANG_Y = 51 + TREE_UP;

// ---------- Moved spots (the report says why) ----------

/** The slide (core/hearth.ts SLIDE, the rules' own): which way it runs from its top on the deck to its foot. */
const SLIDE_DIR = new Vector3(SLIDE.foot.x - SLIDE.top.x, 0, SLIDE.foot.z - SLIDE.top.z).normalize();
/** Is a spot inside the slide's top end (its lip on the deck and the first stretch of its chute)? Rails stop there. */
function inSlide(x: number, z: number): boolean {
  const dx = x - SLIDE.top.x;
  const dz = z - SLIDE.top.z;
  const along = dx * SLIDE_DIR.x + dz * SLIDE_DIR.z;
  const across = dx * -SLIDE_DIR.z + dz * SLIDE_DIR.x;
  return along > -4.8 && along < 9 && Math.abs(across) < SLIDE.wide / 2 + 0.6;
}
/** The pulley post just past the bedroom deck's right end, outside the pantry's kerb (core/hearth.ts WHIMSY), its arm
 *  turned so the basket hangs between the deck's end and the cellar hatch. */
const PULLEY_SPOT = { x: WHIMSY.pulley.x, z: WHIMSY.pulley.z } as const;
const PULLEY_AIM = (() => {
  const [x, z] = polar(DECKS.bed.to + 1, 44);
  return { x, z };
})();
/** The rain barrel, clear of the 330 degree standing stone (core/hearth.ts WHIMSY). */
const BARREL_SPOT = { x: WHIMSY.rainBarrel.x, z: WHIMSY.rainBarrel.z } as const;
const CELLAR_SPOT = WHIMSY.cellar;
const HATCH_R = 5.6;
/** Standing stones at the back would hang off the diorama's back edge at the layout's radius: pull those in a little. */
const stoneSpot = (at: number, r: number = STONE_R): [number, number] => {
  const [x, z] = polar(at, r);
  if (z >= 0) return [x, z];
  return polar(at, (COURT.cz + 1.3) / -Math.sin(at * D2R) || r);
};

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
    const g = new CapsuleGeometry(0.42, len, 1, 5);
    bin.add(g, lit(stake, (hash(seed * 3 + k) - 0.5) * 0.1, tmp).getStyle(), mul(tf(f.x, f.y - 0.4 + len / 2, f.z), turnZ(lean), turnX(-lean)));
  }
  const steps = Math.max(3, Math.ceil(long / 2.2));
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
    for (const end of [pts[0]!, pts[pts.length - 1]!]) bin.add(new SphereGeometry(r * 1.05, 4, 3), paint, tf(end[0], end[1], end[2]));
  };
  rod(high * 0.28, 0, 0.45, 0.3, 4, -0.02);
  rod(high * 0.55, Math.PI, 0.45, 0.3, 4, 0.03);
  rod(high * 0.82, 0, 0.45, 0.3, 4, -0.01);
  rod(high, Math.PI / 2, 0.08, 0.5, 5, 0.06);
}

/**
 * Willow rails along a deck's edge at radius r, from angle a0 to a1, following the spiral's height; left open wherever
 * `open(x, z)` says (the slide's top, the trunk), in as many runs as that leaves.
 */
function arcWillow(bin: Bin, r: number, a0: number, a1: number, seed: number, open: (x: number, z: number) => boolean = () => false): void {
  const step = 0.4;
  let run0: number | null = null;
  let k = 0;
  const finish = (s: number, e: number): void => {
    if ((e - s) * D2R * r < 2.4) return;
    willow(
      bin,
      (e - s) * D2R * r,
      (t) => {
        const a = s + (e - s) * t;
        const [x, z] = polar(a, r);
        return new Vector3(x, surfAt(a), z);
      },
      (t) => outward(s + (e - s) * t),
      seed + k++ * 7,
    );
  };
  for (let a = a0; a <= a1 + 1e-6; a += step) {
    const [x, z] = polar(a, r);
    const shut = open(x, z);
    if (!shut && run0 === null) run0 = a;
    if (shut && run0 !== null) {
      finish(run0, a - step);
      run0 = null;
    }
  }
  if (run0 !== null) finish(run0, a1);
}

/** A straight willow rail across a deck, at angle a from radius r0 to r1, set `inset` round from the edge. */
function radialWillow(bin: Bin, a: number, r0: number, r1: number, inset: number, seed: number): void {
  const side = around(a);
  const y = surfAt(a);
  willow(
    bin,
    r1 - r0,
    (t) => {
      const r = r0 + (r1 - r0) * t;
      const [x, z] = polar(a, r);
      return new Vector3(x + side.x * inset, y, z + side.z * inset);
    },
    () => side,
    seed,
  );
}

// ---------- The slide: a way down from the bedroom deck (core/hearth.ts SLIDE, the rules' own) ----------

/** The slide's polished chute: lighter than the planks, so it reads as its own thing by lightness. */
const CHUTE = '#dcb98a';
/** A smooth step from 0 to 1 as t goes from 0 to 1, flat before and after, its corners rounded over about `k`. */
function softClamp(t: number, k: number): number {
  const sp = (x: number): number => k * Math.log1p(Math.exp(x / k));
  return clamp(sp(t) - sp(t - 1), 0, 1);
}
/** How high the slide's floor is (room units) this far along it from its top (`along`, room units; negative is back on
 *  the deck, its lip). Straight down between, as the rules slide a critter, with its top and its foot rounded. */
export function chuteY(along: number): number {
  const run = Math.hypot(SLIDE.foot.x - SLIDE.top.x, SLIDE.foot.z - SLIDE.top.z);
  const top = SLIDE.top.up + SURF;
  const low = FLAG_TOP + 0.35;
  return top - (top - low) * softClamp(along / run, 2.2 / run);
}

/**
 * The slide, from the rules' SLIDE: a lip on the deck at the mouth in its rail, a straight U chute down to its foot on
 * the courtyard floor with a short run-out, a willow rail along each side on posts, and a pair of legs under its low
 * half (inside the rules' solid foot, where nobody walks under it).
 */
function chute(body: Bin, legs: Bin, rails: Bin): void {
  const run = Math.hypot(SLIDE.foot.x - SLIDE.top.x, SLIDE.foot.z - SLIDE.top.z);
  const dir = new Vector3(SLIDE.foot.x - SLIDE.top.x, 0, SLIDE.foot.z - SLIDE.top.z).normalize();
  const side = new Vector3(-dir.z, 0, dir.x);
  const W = SLIDE.wide / 2 - 0.9; // half the inside width
  const D = 2.4; // how deep: low sides
  const TH = 0.8; // the wood's thickness
  const K = 1.1;
  const from = -3.5;
  const to = run + 3;
  const steps = 34;
  const ring: [number, number][] = [];
  const n = 10;
  const arc = (t: number, w: number, base: number): [number, number] => [w * (Math.sin(K * t) / Math.sin(K)), base + (D - base) * ((1 - Math.cos(K * t)) / (1 - Math.cos(K)))];
  for (let i = 0; i <= n; i++) ring.push(arc(-1 + (2 * i) / n, W, 0));
  ring.push([W + TH * 0.5, D + TH * 0.45]);
  for (let i = n; i >= 0; i--) ring.push(arc(-1 + (2 * i) / n, W + TH, -TH));
  ring.push([-(W + TH * 0.5), D + TH * 0.45]);
  const centre = (along: number): Vector3 => new Vector3(SLIDE.top.x + dir.x * along, chuteY(along), SLIDE.top.z + dir.z * along);
  const pos: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const along = from + ((to - from) * i) / steps;
    const o = centre(along);
    const t = centre(along + 0.05).sub(centre(along - 0.05)).normalize();
    const up = new Vector3().crossVectors(t, side).normalize();
    if (up.y < 0) up.negate();
    for (const [sx, h] of ring) pos.push(o.x + side.x * sx + up.x * h, o.y + up.y * h, o.z + side.z * sx + up.z * h);
  }
  const m = ring.length;
  const idx: number[] = [];
  for (let i = 0; i < steps; i++)
    for (let j = 0; j < m; j++) {
      const a = i * m + j;
      const b = i * m + ((j + 1) % m);
      idx.push(a, a + m, b, b, a + m, b + m);
    }
  // (The two ends: the wood's cut edge closed, the trough left open.)
  const outerOf = (k: number): number => n + 2 + (n - k);
  for (const i of [0, steps]) {
    const base = i * m;
    for (let k = 0; k < n; k++) idx.push(base + k, base + k + 1, base + outerOf(k + 1), base + k, base + outerOf(k + 1), base + outerOf(k));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // (The floor's inside should face up: turn every face round if it came out facing down.)
  if (g.getAttribute('normal').getY((steps >> 1) * m + (n >> 1)) < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2]!, idx[i + 1]!];
    g.setIndex(idx);
    g.computeVertexNormals();
  }
  const wood = new Color(CHUTE);
  body.add(g, (p, nn, out) => lit(wood, 0.03 * wave(p.x * 0.8, p.z * 0.8) + (nn.y > 0.6 ? 0.04 : -0.04), out));

  // A willow rail along each side, on short posts from the rim, from the lip to the run-out.
  const RAIL = 4.2;
  const withy = new Color(WILLOW);
  const stake = new Color(STAKE);
  for (const s of [-1, 1]) {
    const rim = (along: number): Vector3 => centre(along).addScaledVector(side, s * (W + TH * 0.5)).add(new Vector3(0, D + TH * 0.4, 0));
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= 16; i++) {
      const a = from + 0.6 + ((run + 1.5 - from - 0.6) * i) / 16;
      const p = rim(a);
      pts.push([p.x, p.y + RAIL, p.z]);
    }
    rails.add(tube(pts, 0.42, 0.42, 5, 32), (p, _n, out) => lit(withy, 0.05 + 0.04 * wave(p.x * 2, p.z * 2), out));
    for (let k = 0; k <= 5; k++) {
      const a = from + 0.6 + ((run + 1.5 - from - 0.6) * k) / 5;
      const p = rim(a);
      rails.add(new CapsuleGeometry(0.38, RAIL, 1, 5), lit(stake, (hash(k + s * 9 + 700) - 0.5) * 0.1, new Color()).getStyle(), tf(p.x, p.y + RAIL / 2, p.z));
    }
  }
  // Two legs under its low half, braced across.
  {
    const along = run * 0.62;
    const o = centre(along);
    const bark = new Color(BARK);
    const top = o.y - TH - 0.2;
    for (const s of [-1, 1]) {
      const x = o.x + side.x * s * (W - 0.6);
      const z = o.z + side.z * s * (W - 0.6);
      legs.add(tube([[x, -0.3, z], [x, top * 0.5, z], [x, top, z]], POLES.thick * 0.8, POLES.thick * 0.7, 7, 4), (p, _n, out) => lit(bark, 0.04 * wave(p.y * 2, p.x), out));
    }
    const a = o.clone().addScaledVector(side, -(W - 0.6));
    const b = o.clone().addScaledVector(side, W - 0.6);
    legs.add(tube([[a.x, top * 0.55, a.z], [(a.x + b.x) / 2, top * 0.55 - 0.2, (a.z + b.z) / 2], [b.x, top * 0.55, b.z]], 0.5, 0.45, 6, 6), (p, _n, out) => lit(bark, 0.02 * wave(p.x, p.z), out));
  }
}

// ---------- Planks, poles, braces ----------

/** Triangles pushed so each faces away from `centre` (the pieces here are all near enough round or boxy for that). */
function solid(pos: number[], tris: [number, number, number][], centre: Vector3): BufferGeometry {
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const idx: number[] = [];
  for (const [i, j, k] of tris) {
    a.fromArray(pos, i * 3);
    b.fromArray(pos, j * 3);
    c.fromArray(pos, k * 3);
    const n = b.clone().sub(a).cross(c.clone().sub(a));
    const mid = a.clone().add(b).add(c).divideScalar(3).sub(centre);
    if (n.dot(mid) < 0) idx.push(i, k, j);
    else idx.push(i, j, k);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * One plank laid across a deck: a soft-edged board from radius r0 to r1 between angles a0 and a1, its top following
 * the walking height (so a ramp's planks tilt with it and rise smoothly), a little uneven: each sits its own height,
 * twists a little and has ragged ends. Its sides are smooth; its two ends are flat caps, so it is whole.
 */
function plank(bin: Bin, a0: number, a1: number, r0: number, r1: number, seed: number): void {
  const B = 0.3;
  const T = PLANK_T;
  const lift = (hash(seed) - 0.5) * 0.12;
  const twist = (hash(seed + 1) - 0.5) * 0.14;
  const bow = 0.06 + hash(seed + 2) * 0.06;
  // Round the cross-section: [which side (0 at a0, 1 at a1), how far in from that side, how far down from the top].
  const prof: [number, number, number][] = [
    [0, B, 0],
    [1, B, 0],
    [1, 0, B],
    [1, 0, T - B],
    [1, B, T],
    [0, B, T],
    [0, 0, T - B],
    [0, 0, B],
  ];
  const stations = [r0, (r0 + r1) / 2, r1];
  const pos: number[] = [];
  const ringAt = (r: number, s: number): number => {
    const first = pos.length / 3;
    const end = s === 0 || s === stations.length - 1 ? 1 : 0;
    for (const [side, inset, down] of prof) {
      const a = side ? a1 - inset / r / D2R : a0 + inset / r / D2R;
      const [x, z] = polar(a, r);
      const u = (r - r0) / (r1 - r0);
      const top = surfAt(a) + lift + twist * (u - 0.5) * (side ? 1 : -1) - bow * Math.sin(Math.PI * u) * (1 - end);
      pos.push(x, top - down, z);
    }
    return first;
  };
  const rings = stations.map((r, s) => ringAt(r, s));
  const tris: [number, number, number][] = [];
  const P = prof.length;
  for (let s = 0; s + 1 < rings.length; s++) {
    for (let j = 0; j < P; j++) {
      const a = rings[s]! + j;
      const b = rings[s]! + ((j + 1) % P);
      const c = rings[s + 1]! + j;
      const d = rings[s + 1]! + ((j + 1) % P);
      tris.push([a, b, c], [b, d, c]);
    }
  }
  const am = (a0 + a1) / 2;
  const [cx, cz] = polar(am, (r0 + r1) / 2);
  const centre = new Vector3(cx, surfAt(am) + lift - T / 2, cz);
  const sides = solid(pos, tris, centre);
  bin.add(sides, (p, _n, out) => lit(new Color(PLANK), (hash(seed + 5) - 0.5) * 0.12 + 0.02 * wave(p.x * 3, p.z * 3) - (p.y < centre.y ? 0.06 : 0), out));
  // The two flat ends.
  for (const s of [0, stations.length - 1]) {
    const cp: number[] = [];
    const ring = rings[s]!;
    for (let j = 0; j < P; j++) cp.push(pos[(ring + j) * 3]!, pos[(ring + j) * 3 + 1]!, pos[(ring + j) * 3 + 2]!);
    const mx = cp.filter((_, i) => i % 3 === 0).reduce((u, v) => u + v, 0) / P;
    const my = cp.filter((_, i) => i % 3 === 1).reduce((u, v) => u + v, 0) / P;
    const mz = cp.filter((_, i) => i % 3 === 2).reduce((u, v) => u + v, 0) / P;
    cp.push(mx, my, mz);
    const capTris: [number, number, number][] = [];
    for (let j = 0; j < P; j++) capTris.push([P, j, (j + 1) % P]);
    const inward = stations[s === 0 ? stations.length - 1 : 0]!;
    const [ix, iz] = polar(am, inward);
    bin.add(solid(cp, capTris, new Vector3(ix, my, iz)), lit(new Color(PLANK), (hash(seed + 5) - 0.5) * 0.12 - 0.1, new Color()).getStyle());
  }
}

/**
 * A deck's planks between radii r0 and r1, angles a0 to a1, each about `wide` across at its middle, with a small gap
 * between. Planks that would run into the trunk stop short of it, so the deck has a hole the trunk rises through.
 */
function planks(bin: Bin, a0: number, a1: number, r0: number, r1: number, wide: number, seed: number): void {
  const rm = (r0 + r1) / 2;
  const n = Math.max(1, Math.round(((a1 - a0) * D2R * rm) / wide));
  const gap = 0.22 / rm / D2R;
  for (let k = 0; k < n; k++) {
    const pa0 = a0 + ((a1 - a0) * k) / n + (k ? gap / 2 : 0);
    const pa1 = a0 + ((a1 - a0) * (k + 1)) / n - (k < n - 1 ? gap / 2 : 0);
    const s = seed * 100 + k;
    // Ragged ends: each plank a little shorter or longer at the inner and outer edges.
    const e0 = r0 + 0.1 + hash(s + 11) * 0.3;
    const e1 = r1 - 0.1 - hash(s + 12) * 0.3;
    // The trunk's hole: where along this plank's middle line it would meet the trunk.
    const am = ((pa0 + pa1) / 2) * D2R;
    const ux = Math.cos(am);
    const uz = Math.sin(am);
    const cx = HOLE.x - COURT.cx;
    const cz = HOLE.z - COURT.cz;
    const t = cx * ux + cz * uz;
    const off = Math.abs(cx * -uz + cz * ux);
    const half = ((pa1 - pa0) / 2) * D2R * t;
    const reach = HOLE.r * HOLE.r - Math.max(0, off - half) ** 2;
    if (reach > 0 && t > e0 && t < e1 + HOLE.r) {
      const h = Math.sqrt(reach);
      if (t - h - e0 > 1) plank(bin, pa0, pa1, e0, t - h, s);
      if (e1 - (t + h) > 1) plank(bin, pa0, pa1, t + h, e1, s + 50);
    } else plank(bin, pa0, pa1, e0, e1, s);
  }
}

// ---------- The build ----------

/** How the Hearth is built: for this mock-up (the default), or for the game's own 3D page (view3d/hearth3d.ts). */
export interface HearthOptions {
  /**
   * The game draws its own things and critters where the rules put them. They are still built here and measured, so the
   * poles stand where they do in the mock-up, then left out; and so are the torch's bracket on its stone and the bread
   * box's boulder, which the game's own wall spot (a post) and stoop take the place of.
   */
  gameDraws?: boolean;
}

export function buildHearth(opts: HearthOptions = {}): Group {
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
    plank: new Bin(clay(0.88)),
    trunk: new Bin(clay(0.9)),
    crown: new Bin(clay(0.88)),
    iron: new Bin(clay(0.6)),
    glow: new Bin(new MeshBasicMaterial({ color: '#ffffff', vertexColors: true }), false, false),
    // The platforms (HH, Rob's "platforms don't turn translucent"): the decks' planks, the logs right under them, their
    // rails and the slide, in their own meshes, so the game's page can fade them apart from the rest.
    deck: new Bin(clay(0.88)),
    deckBeam: new Bin(clay(0.9)),
    deckRail: new Bin(clay(0.85)),
    chute: new Bin(Object.assign(clay(0.55), { side: DoubleSide })),
  };
  const stoneC = new Color(FLAG);
  const barkC = new Color(BARK);
  const barkPaint: Paint = (p, _n, out) => lit(barkC, 0.05 * wave(p.x * 1.6 + p.y * 0.4, p.z * 1.6 - p.y * 0.3), out);

  // Today's things, the critters and the whimsy go in first, so the poles can stand clear of them.
  const keepOut = dress(hearth, !!opts.gameDraws);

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
  pave([11.4, 16, 21.6, 27.8, COURT.floor], 0, 360, 6, 1);
  pave([GROUND.pantry.r0, 42, 50, 58, 67, GROUND.pantry.r1 - 2.4], GROUND.pantry.from, GROUND.pantry.to, 6.5, 2);

  // The playroom's floor, under the bedroom deck: soft packed earth, worn smooth where the critters play, moss creeping
  // in from the edges and round the back. (Its inner edge runs under the courtyard's flagstones.)
  {
    const P = GROUND.playroom;
    const NA = 64;
    const NR = 20;
    const lip = 1.8;
    const earth = new Color(EARTH);
    const moss = new Color(MOSS);
    const angleOf = (i: number): number => P.from - 1.5 + ((P.to - P.from + 3) * i) / NA;
    const radiusOf = (j: number): number => P.r0 + ((P.r1 + lip - P.r0) * j) / NR;
    const fadeAt = (a: number, r: number): number => smoothstep(P.r1 + lip, P.r1 - 0.5, r) * smoothstep(P.from - 1.5, P.from + 1, a) * smoothstep(P.to + 1.5, P.to - 1, a);
    const mossAt = (x: number, z: number, a: number, r: number): number => {
      const edge = Math.max(smoothstep(P.r1 - 12, P.r1, r), smoothstep(P.from + 14, P.from, a), smoothstep(P.to - 14, P.to, a));
      const patch = smoothstep(-0.15, 0.5, wave(x * 0.7, z * 0.7));
      return clamp(edge * (0.45 + 0.5 * patch), 0, 0.9);
    };
    const g = grid(
      NA,
      NR,
      (i, j, out) => {
        const a = angleOf(i);
        const r = radiusOf(j);
        const [x, z] = polar(a, r);
        const f = fadeAt(a, r);
        out.set(x, -0.05 + f * (0.12 + 0.05 * wave(x * 1.7, z * 1.7) + 0.12 * mossAt(x, z, a, r)), z);
      },
      (i, j, p, out) => {
        const a = angleOf(i);
        const r = radiusOf(j);
        return out.copy(earth).lerp(moss, mossAt(p.x, p.z, a, r)).offsetHSL(0, 0, 0.025 * wave(p.x * 2.1, p.z * 2.1));
      },
      new Vector3(0, 1, 0),
      [NA >> 1, NR >> 1],
    );
    bins.top.add(g);
  }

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
    // Embers: dark coals with glowing hearts, and four soft flames round the pot's belly. GF: the hearts and the flames
    // are their own pieces in `hearth-fire` (not merged), so the game's page can size them by the fire left and put them
    // out (view3d/hearth3d.ts `fire`): each flame stands on its own foot, its group at the ring's middle.
    const fire = new Group();
    fire.name = 'hearth-fire';
    fire.position.set(COURT.cx, 0, COURT.cz);
    frame.add(fire);
    const hearts: BufferGeometry[] = [];
    const coal = '#2e2624';
    for (let k = 0; k < 14; k++) {
      const a = k * 137.5;
      const r = 1.2 + (k % 5) * 1.15;
      const [x, z] = polar(a, r);
      bins.stone.add(new SphereGeometry(0.75, 7, 5), coal, tf(x, 0.3, z, 0, a, 0, [1.1, 0.55, 0.9]));
      hearts.push(tinted(new SphereGeometry(0.42, 6, 4).applyMatrix4(tf(x - COURT.cx, 0.55, z - COURT.cz, 0, 0, 0, [1, 0.6, 1])), () => new Color(k % 2 ? '#ff9a4a' : '#ffc46a')));
    }
    const glowMat = new MeshBasicMaterial({ color: '#ffffff', vertexColors: true });
    const embers = new Mesh(mergeGeometries(hearts, false), glowMat);
    embers.name = 'hearth-fire-embers';
    fire.add(embers);
    const tongue = lathe(smooth([[0, 0], [1.1, 0.5], [1.4, 1.6], [1.0, 3.2], [0.45, 4.6], [0, 5.8]], 10), 10);
    const hot = new Color('#ffd77a');
    const warm = new Color('#ff9040');
    for (let k = 0; k < 4; k++) {
      const a = 45 + k * 90 + hash(k + 20) * 20;
      const [x, z] = polar(a, 5.4);
      const s = 0.85 + hash(k + 30) * 0.3;
      const o = outward(a);
      const g = tinted(tongue.clone().applyMatrix4(mul(tf(0, 0, 0, o.z * 0.18, 0, -o.x * 0.18), tf(0, 0, 0, 0, 0, 0, [s, s * (1 + hash(k + 50) * 0.3), s]))), (y) => hot.clone().lerp(warm, smoothstep(1.5, 6.5, y)));
      const m = new Mesh(g, glowMat);
      m.name = 'hearth-fire-flame';
      m.position.set(x - COURT.cx, 0.3, z - COURT.cz);
      fire.add(m);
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

  // ---------- 3. Decks and ramps: planks on log bearers, on lashed branch poles, open underneath ----------

  const R = DECKS.ramp1;
  const L = DECKS.landing;
  const R2 = DECKS.ramp2;
  const BED = DECKS.bed;
  /** The bearers' lines: the spiral's two (ramps and landing; the landing's wider planks reach past them), the bed's three. */
  const SP_IN = R.r0 + 1.2;
  const SP_OUT = R.r1 - 1.2;
  const BED_IN = BED.r0 + 1.2;
  const BED_MID = (BED.r0 + BED.r1) / 2;
  const BED_OUT = BED.r1 - 1.2;
  /** The ties: round logs under the bedroom's bearers, from its inner edge out, lashed to the poles (or the trunk). */
  const TIE_R = 0.8;
  const tieY = beamAt(BED.from) - BEAM_R - TIE_R + 0.15;
  const FOOT_R = POLES.thick * 1.75;
  const moss = new Color(MOSS);
  const footC = new Color(STAND);
  const nudged: string[] = [];
  const poleSpots: { x: number; z: number; r: number }[] = [];

  {
    const W = 2.8;
    planks(bins.deck, R.from, R.to, R.r0, R.r1, W, 1);
    planks(bins.deck, L.from, L.to, L.r0, L.r1, W, 2);
    planks(bins.deck, R2.from, R2.to, R2.r0, R2.r1, W, 3);
    planks(bins.deck, BED.from, BED.to, BED.r0, BED_MID, W, 4);
    planks(bins.deck, BED.from, BED.to, BED_MID, BED.r1, W, 5);

    // The ramp's foot rests on a flat stone sill, worn smooth, at the courtyard's edge.
    {
      const [x, z] = polar(R.from + 1.5, (R.r0 + R.r1) / 2);
      const g = lumpy(new CylinderGeometry(1, 1.05, 1, 16), 0.05, 1.5, 9);
      bins.stone.add(g, (p, _n, out) => lit(stoneC, -0.03 + 0.03 * wave(p.x * 2, p.z * 2), out), mul(tf(x, 0.1, z), turnY(-(R.from + 1.5) * D2R), tf(0, 0, 0, 0, 0, 0, [(R.r1 - R.r0) / 2 + 1.2, 0.45, 3.2])));
    }

    // The bearers: crooked round logs along each line, under the planks.
    const bearer = (r: number, a0: number, a1: number, seed: number, y: (a: number) => number = beamAt): void => {
      const n = Math.max(3, Math.ceil(((a1 - a0) * D2R * r) / 3));
      const pts: [number, number, number][] = [];
      for (let i = 0; i <= n; i++) {
        const a = a0 + ((a1 - a0) * i) / n;
        const [x, z] = polar(a, r + (hash(seed + i) - 0.5) * 0.25);
        pts.push([x, y(a), z]);
      }
      bins.deckBeam.add(tube(pts, BEAM_R, BEAM_R * 0.9, 7, Math.ceil(n * 1.3)), barkPaint);
      for (const e of [pts[0]!, pts[pts.length - 1]!]) bins.deckBeam.add(new SphereGeometry(BEAM_R * 0.92, 7, 5), barkPaint, tf(e[0], e[1], e[2]));
    };
    bearer(SP_IN, R.from + 1, HANGERS[0] + 1, 1);
    bearer(SP_OUT, R.from + 1, R2.to - 0.4, 2);
    bearer(BED_IN, BED.from + 0.4, BED.to - 0.5, 3);
    bearer(BED_MID, BED.from + 0.4, BED.to - 0.5, 4);
    bearer(BED_OUT, BED.from + 0.4, BED.to - 0.5, 5);

    // ---- Poles ----
    const clearOf = (x: number, z: number, r: number): boolean =>
      keepOut.every((b) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1)) > r);
    /** A pole's angle on its line, nudged a little along it if its footing would stand in a thing; null if no room. */
    const free = (a: number, r: number, what: string, lo: number = R.from, hi: number = BED.to): number | null => {
      for (const s of [0, 1.5, -1.5, 3, -3, 4.5, -4.5, 6, -6, 7.5, -7.5]) {
        const b = a + s / r / D2R;
        if (b < lo - 0.01 || b > hi + 0.01) continue;
        const [x, z] = polar(b, r);
        if (clearOf(x, z, FOOT_R + 0.3)) {
          if (s) nudged.push(`${what} pole at ${a.toFixed(1)} deg moved ${s} along its line`);
          return b;
        }
      }
      nudged.push(`${what} pole at ${a.toFixed(1)} deg left out (no room)`);
      return null;
    };
    /** One pole: a crooked branch on a low stone footing, up to `top`, two wraps of rope under the log it holds. */
    const pole = (a: number, r: number, top: number, seed: number): Vector3 => {
      const [x, z] = polar(a, r);
      const P = POLES.thick;
      const j = (k: number): number => (hash(seed * 13 + k) - 0.5) * 1.1;
      bins.bark.add(tube([[x, -0.4, z], [x + j(1), top * 0.36, z + j(2)], [x + j(3), top * 0.7, z + j(4)], [x, top, z]], P, P * 0.8, 7, 8), barkPaint);
      bins.bark.add(new SphereGeometry(P * 0.8, 7, 5), barkPaint, tf(x, top, z));
      for (const dy of [0.75, 1.55]) bins.willow.add(new TorusGeometry(P * 0.82 + 0.08, 0.24, 4, 12), ROPE, tf(x, top - dy, z, Math.PI / 2));
      bins.stone.add(
        lumpy(lathe(smooth([[0, -0.4], [FOOT_R, -0.4], [FOOT_R * 0.97, 0.45], [FOOT_R * 0.72, 1.05], [0, 1.15]], 8), 10), 0.08, 1.3, seed),
        (p, n, out) => lit(footC, (hash(seed + 40) - 0.5) * 0.1 + n.y * 0.04, out).lerp(moss, smoothstep(0.45, -0.2, p.y) * 0.45),
        tf(x, 0, z),
      );
      poleSpots.push({ x, z, r: P });
      return new Vector3(x, top, z);
    };
    /** Crossed braces between two poles on a line, on the line's outer face, lashed where they cross and at each end. */
    const brace = (p: Vector3, q: Vector3, seed: number): void => {
      const lo = 2.4;
      const hp = p.y - 2.6;
      const hq = q.y - 2.6;
      if (Math.min(hp, hq) < lo + 3) return;
      // (Not across the trunk: it stands in that bay.)
      const dx = q.x - p.x;
      const dz = q.z - p.z;
      const t0 = clamp(((TREE.x - p.x) * dx + (TREE.z - p.z) * dz) / (dx * dx + dz * dz), 0, 1);
      if (Math.hypot(p.x + dx * t0 - TREE.x, p.z + dz * t0 - TREE.z) < TREE.trunk + 2) return;
      const mid = Math.atan2((p.z + q.z) / 2 - COURT.cz, (p.x + q.x) / 2 - COURT.cx) / D2R;
      const o = outward(mid);
      const P = POLES.thick;
      const diag = (a: Vector3, ay: number, b: Vector3, by: number, off: number, k: number): void => {
        const s = new Vector3(a.x + o.x * off, ay, a.z + o.z * off);
        const e = new Vector3(b.x + o.x * off, by, b.z + o.z * off);
        const m = s.clone().lerp(e, 0.5).add(new Vector3(0, (hash(seed + k) - 0.5) * 0.5, 0));
        bins.bark.add(tube([[s.x, s.y, s.z], [m.x, m.y, m.z], [e.x, e.y, e.z]], 0.5, 0.42, 6, 6), barkPaint);
        for (const end of [s, e]) bins.willow.add(new SphereGeometry(0.62, 6, 4), ROPE, tf(end.x, end.y, end.z, 0, 0, 0, [1.25, 0.9, 1.25]));
      };
      diag(p, lo, q, hq, P * 0.9, 1);
      diag(q, lo, p, hp, P * 1.55, 2);
      // Where they cross: one lashing.
      const t = (hq - lo) / (hp + hq - 2 * lo);
      const cx = q.x + (p.x - q.x) * t + o.x * P * 1.22;
      const cz = q.z + (p.z - q.z) * t + o.z * P * 1.22;
      bins.willow.add(new SphereGeometry(0.78, 7, 5), ROPE, tf(cx, lo + t * (hp - lo), cz, 0, 0, 0, [1.3, 1, 1.3]));
    };

    /** Poles along a line, about POLES.apart apart, where the bearer is high enough to need one. Braced if asked. */
    const line = (r: number, a0: number, a1: number, seed: number, braced: boolean, what: string, skip: (a: number) => boolean = () => false): void => {
      const n = Math.max(1, Math.round(((a1 - a0) * D2R * r) / POLES.apart));
      const tops: Vector3[] = [];
      for (let k = 0; k <= n; k++) {
        const a = a0 + ((a1 - a0) * k) / n;
        if (skip(a) || beamAt(a) < 2.8) continue;
        const b = free(a, r, what, a0, a1);
        if (b === null) continue;
        tops.push(pole(b, r, beamAt(b), seed + k));
      }
      if (braced) for (let k = 0; k + 1 < tops.length; k++) brace(tops[k]!, tops[k + 1]!, seed * 7 + k);
    };
    line(SP_IN, R.from, R2.to, 10, false, 'ramp inner');
    line(SP_OUT, R.from, R2.to, 20, true, 'ramp outer', (a) => a > R2.to - 1);
    // The bedroom's outer side is braced; its middle stays open for the playroom. Its first pole, at the corner where
    // ramp2 comes in, holds both lines' bearers.
    {
      const n = Math.max(1, Math.round(((BED.to - BED.from) * D2R * BED_OUT) / POLES.apart));
      const tops: Vector3[] = [];
      for (let k = 0; k <= n; k++) {
        const a = BED.from + ((BED.to - BED.from) * k) / n;
        const r = k === 0 ? (BED_OUT + SP_OUT) / 2 : BED_OUT;
        const b = free(a, r, k === 0 ? 'bedroom corner' : 'bedroom outer', BED.from, BED.to);
        if (b !== null) tops.push(pole(b, r, beamAt(b), 40 + k));
      }
      for (let k = 0; k + 1 < tops.length; k++) brace(tops[k]!, tops[k + 1]!, 400 + k);
    }
    // The bedroom's inner edge: no poles, so the den under the deck stays open toward the fire. Ties run under its
    // bearers from just past its inner edge, each hung from a branch by a rope; one more is lashed to the trunk.
    const tie = (a: number, r0: number, r1: number): void => {
      const [x0, z0] = polar(a, r0);
      const [x1, z1] = polar(a, r1);
      const [xm, zm] = polar(a, (r0 + r1) / 2);
      bins.deckBeam.add(tube([[x0, tieY, z0], [xm, tieY - 0.15, zm], [x1, tieY, z1]], TIE_R, TIE_R * 0.9, 7, 10), barkPaint);
      bins.deckBeam.add(new SphereGeometry(TIE_R * 0.92, 7, 5), barkPaint, tf(x0, tieY, z0));
      // Lashed where each bearer crosses it.
      for (const r of [BED_IN, BED_MID, BED_OUT]) {
        if (r > r1) continue;
        const [x, z] = polar(a, r);
        bins.willow.add(new SphereGeometry(0.7, 6, 4), ROPE, tf(x, (tieY + beamAt(a)) / 2, z, 0, -a * D2R, 0, [1.1, 1.2, 1.5]));
      }
    };
    for (const a of HANGERS) {
      tie(a, HANGER_R - 0.5, BED_OUT + 0.6);
      const [x, z] = polar(a, HANGER_R);
      const top = HANG_Y - 1.1;
      bins.willow.add(new CylinderGeometry(0.22, 0.22, top - tieY, 5), ROPE, tf(x, (top + tieY) / 2, z));
      bins.willow.add(new TorusGeometry(TIE_R + 0.12, 0.26, 4, 10), ROPE, mul(tf(x, tieY, z), turnY(Math.PI / 2 - a * D2R)));
      bins.willow.add(new SphereGeometry(0.55, 6, 4), ROPE, tf(x, top, z, 0, 0, 0, [1, 1.4, 1]));
    }
    {
      const a = Math.atan2(HOLE.z - COURT.cz, HOLE.x - COURT.cx) / D2R + 360;
      const tr = trunkAt(tieY);
      tie(a, BED.r0 + 0.4, Math.hypot(tr.x - COURT.cx, tr.z - COURT.cz) - tr.r + 0.4);
    }
    // Rope wound round the trunk where the deck's ties and bearers are lashed to it, just under the planks.
    {
      const t = trunkAt(tieY + 0.6);
      bins.willow.add(new TorusGeometry(t.r + 0.1, 0.3, 5, 22), ROPE, tf(t.x, tieY + 0.4, t.z, Math.PI / 2));
      bins.willow.add(new TorusGeometry(t.r + 0.05, 0.28, 5, 22), ROPE, tf(t.x, tieY + 1.1, t.z, Math.PI / 2 + 0.06));
    }

    // The pantry: paving (above), with a low stone kerb along its outer edge, in blocks.
    const kr = GROUND.pantry.r1 - 1.2;
    const pa0 = GROUND.pantry.from;
    const pa1 = GROUND.pantry.to;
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
    if (bb && bb.y > 0 && !opts.gameDraws) {
      const g2 = lumpy(lathe(smooth([[0, -0.5], [5.0, -0.5], [5.3, bb.y * 0.4], [4.8, bb.y * 0.85], [3.6, bb.y], [0, bb.y]], 10), 14), 0.06, 1.1, 3);
      bins.stone.add(g2, (p, n, out) => lit(new Color(STAND), 0.04 + n.y * 0.04 + 0.03 * wave(p.x * 2, p.z * 2), out), tf(bb.x, 0, bb.z));
    }
  }

  // ---------- 4. Woven willow rails on every deck and ramp edge, open where the spiral runs on, at the slide, at the trunk ----------

  {
    const IN = 0.9;
    const atTrunk = (x: number, z: number): boolean => Math.hypot(x - HOLE.x, z - HOLE.z) < HOLE.r + 1.6;
    const foot = R.from + 3; // (the ramp's foot, at the ground, is its way in)
    arcWillow(bins.deckRail, R.r0 + IN, foot, R.to, 11);
    arcWillow(bins.deckRail, R.r1 - IN, foot, R.to, 21, inSlide);
    arcWillow(bins.deckRail, L.r0 + IN, L.from, L.to, 31);
    arcWillow(bins.deckRail, L.r1 - IN, L.from, L.to, 41, inSlide);
    arcWillow(bins.deckRail, R2.r0 + IN, R2.from, R2.to, 51);
    arcWillow(bins.deckRail, R2.r1 - IN, R2.from, R2.to, 61);
    arcWillow(bins.deckRail, BED.r0 + IN, BED.from, BED.to, 71);
    arcWillow(bins.deckRail, BED.r1 - IN, BED.from, BED.to, 81, atTrunk);
    // Short rails across the steps in width: the landing is wider than the ramps, ramp2 wider than the bed's outer edge.
    const jog = (a: number, r0: number, r1: number, seed: number): void => {
      const [x, z] = polar(a, (r0 + r1) / 2);
      if (!inSlide(x, z)) radialWillow(bins.deckRail, a, r0, r1, 0, seed);
    };
    jog(L.from, L.r0 + IN, R.r0 + IN, 91);
    jog(L.from, R.r1 - IN, L.r1 - IN, 93);
    jog(L.to, L.r0 + IN, R2.r0 + IN, 95);
    jog(L.to, R2.r1 - IN, L.r1 - IN, 97);
    jog(BED.from, BED.r1 - IN, R2.r1 - IN, 99);
    // Across the bedroom's open side where it starts (from its inner edge to where ramp2 comes in), and its right end.
    radialWillow(bins.deckRail, BED.from, BED.r0 + IN, R2.r0 + IN, IN, 101);
    // (Its right end has the slide's mouth in it: the rail stops either side of the chute.)
    const mouth = Math.hypot(SLIDE.top.x - COURT.cx, SLIDE.top.z - COURT.cz);
    const gap = SLIDE.wide / 2 + 0.6;
    radialWillow(bins.deckRail, BED.to, BED.r0 + IN, mouth - gap, -IN, 103);
    radialWillow(bins.deckRail, BED.to, mouth + gap, BED.r1 - IN, -IN, 105);
    chute(bins.chute, bins.deckBeam, bins.deckRail);
  }

  // ---------- 5. Standing stones: tall, rounded, leaning a little, each its own lightness ----------

  const standGeo = (high: number, seed: number, flatTop = false): BufferGeometry => {
    const B = 4;
    // (GF: the torch's stone has a broad, level top for its bracket to sit on, a little under its height.)
    const top: [number, number][] = flatTop ? [[B * 0.7, high * 0.86], [B * 0.55, high * 0.97], [B * 0.3, high], [0, high]] : [[B * 0.62, high * 0.82], [B * 0.3, high * 0.96], [0, high]];
    return lumpy(lathe(smooth([[0, -1.5], [B * 0.95, -1.5], [B, high * 0.1], [B * 0.97, high * 0.35], [B * 0.85, high * 0.6], ...top], 14), 14), flatTop ? 0.15 : 0.3, 0.35, seed);
  };
  STONES.forEach((s, k) => {
    const [x, z] = stoneSpot(s.at, s.r);
    // (The torch's stone stands upright, so the torch on it stands straight over its spot.)
    const holds = s === TORCH_STONE;
    const lean = holds ? 0 : 0.05 + hash(k + 200) * 0.05;
    const m = mul(tf(x, 0, z), turnY(Math.PI / 2 - s.at * D2R), turnX(lean), turnZ((hash(k + 210) - 0.5) * 0.12), tf(0, 0, 0, 0, 0, 0, [1, 1, 0.72]));
    const own = [0.06, -0.05, 0.1, -0.08, 0.02, -0.11][k % 6]!;
    const base = new Color(STAND);
    const moss = new Color(MOSS);
    bins.stone.add(standGeo(s.high, k * 5, holds), (p, n, out) => lit(base, own + n.y * 0.04 + 0.035 * wave(p.y * 0.9, p.x + p.z), out).lerp(moss, smoothstep(2.6, 0.2, p.y) * 0.55), m);
  });

  // GF (Rob 11/29): the torch stands in an iron bracket on top of the front-right standing stone (core/hearth.ts
  // TORCH_STONE, torchSpot): a round iron plate on the stone's level top, held by four straps bent down over its edge, and a
  // short open socket up from it, banded at its rim, that the torch's handle stands in. Drawn on the game's page too.
  {
    const at = torchSpot();
    const top = TORCH_STONE.high;
    bins.iron.add(new CylinderGeometry(1.7, 1.8, 0.3, 16), IRON, tf(at.x, top - 0.05, at.z));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const sx = at.x + Math.cos(a) * 1.75;
      const sz = at.z + Math.sin(a) * 1.75;
      bins.iron.add(new BoxGeometry(0.7, 1.6, 0.25), IRON, tf(sx, top - 0.75, sz, 0, Math.PI / 2 - a));
    }
    bins.iron.add(new CylinderGeometry(0.75, 0.6, 1.6, 12, 1, true), IRON, tf(at.x, top + 0.8, at.z));
    bins.iron.add(new TorusGeometry(0.78, 0.16, 6, 16), IRON, tf(at.x, top + 1.6, at.z, Math.PI / 2));
  }

  // ---------- 6. The tree: a thick living trunk through the bedroom deck, roots over the back corners, a lobed crown ----------

  {
    const T = TREE;
    // The trunk, from the playroom's floor up through the bedroom deck, leaning a little toward the courtyard as it
    // rises, with a flared foot of buttress roots on the ground at the back of the den.
    bins.trunk.add(tube(TRUNK_PTS, T.trunk, TRUNK_TOP_R, 14, 24), barkPaint);
    const fork = TRUNK_PTS[TRUNK_PTS.length - 1]!;
    bins.trunk.add(new SphereGeometry(TRUNK_TOP_R, 12, 8), barkPaint, tf(fork[0], fork[1], fork[2]));
    for (const [dx, dz] of [[-9, -2], [9, -1.5], [8.5, 7], [-4, 9]] as const) {
      bins.trunk.add(tube([[T.x + dx * 0.35, 3.2, T.z + 1.2 + dz * 0.3], [T.x + dx * 0.75, 0.7, T.z + 1.2 + dz * 0.75], [T.x + dx * 1.1, 0.15, T.z + 1.2 + dz * 1.05]], 2.2, 0.5, 7, 8), barkPaint);
      bins.trunk.add(new SphereGeometry(0.52, 6, 4), barkPaint, tf(T.x + dx * 1.1, 0.15, T.z + 1.2 + dz * 1.05));
    }
    // Branches out under the crown: one carries the jar lantern over the landing, one reaches out to the rain chain.
    const CL = crownLantern();
    const U = TREE_UP;
    const branches: [number, number, number][][] = [
      [[T.x - 2, 44 + U, T.z + 5], [ox(72), 50 + U, oz(32)], [ox(57), 49.4 + U, oz(54)], [CL.x, CL.y + LANTERN_DROP, CL.z]],
      [[T.x, 52 + U, T.z + 11], [T.x, 55.5 + U, oz(36)], [T.x + 1, 55 + U, oz(52)]],
      [[T.x - 2, 48 + U, T.z + 6], [ox(72), 51 + U, oz(12)], [ox(60), 50 + U, oz(6)]],
      [[T.x + 2, 48 + U, T.z + 6], [ox(108), 51 + U, oz(12)], [ox(120), 50 + U, oz(6)]],
      [[T.x + 3, 45 + U, T.z + 6], [ox(118), 48.5 + U, oz(18)], [ox(140), 47 + U, oz(26)], [BARREL_SPOT.x, WHIMSY.rainBarrel.chain + 1.4, BARREL_SPOT.z]],
    ];
    // Four reach out over the bedroom deck's inner edge, each holding one of its ropes.
    HANGERS.forEach((a, k) => {
      const [hx, hz] = polar(a, HANGER_R);
      const side = hx < T.x ? -1 : 1;
      const sx = T.x + side * 1.5;
      const sy = 44.5 + TREE_UP + k * 0.8;
      const sz = T.z + 6.5;
      const ox = hx + (hx - sx) * 0.3;
      const oz = hz + (hz - sz) * 0.3;
      branches.push([[sx, sy, sz], [(sx + hx) / 2, HANG_Y + 0.6, (sz + hz) / 2], [hx, HANG_Y, hz], [ox, HANG_Y - 0.7, oz]]);
    });
    for (const b of branches) bins.trunk.add(tube(b, 2.3, 0.75, 8, 16), barkPaint);
    for (const b of branches) {
      const e = b[b.length - 1]!;
      bins.trunk.add(new SphereGeometry(0.78, 6, 4), barkPaint, tf(e[0], e[1], e[2]));
    }

    // Roots over the back corners, half sunk in the grass, round the standing stones.
    const roots: [number, number, number][][] = [
      [[T.x - 5, 1.2, T.z - 5], [ox(72), 0.6, oz(1.0)], [ox(56), 0.45, oz(1.4)], [ox(36), 0.35, oz(5)], [ox(14), 0.25, oz(9)]],
      [[T.x + 5, 1.2, T.z - 5], [ox(110), 0.6, oz(1.0)], [ox(126), 0.45, oz(2.4)], [ox(148), 0.35, oz(7)], [ox(170), 0.25, oz(12)]],
      [[T.x - 3, 1.0, T.z - 5.5], [ox(81), 0.5, oz(0.8)], [ox(74), 0.3, oz(0.7)]],
      [[T.x + 3, 1.0, T.z - 5.5], [ox(100), 0.5, oz(0.9)], [ox(110), 0.3, oz(1.2)]],
    ];
    roots.forEach((r, k) => {
      bins.bark.add(tube(r, k < 2 ? 2.4 : 1.6, 0.35, 7, k < 2 ? 22 : 10), barkPaint);
      const e = r[r.length - 1]!;
      bins.bark.add(new SphereGeometry(0.37, 6, 4), barkPaint, tf(e[0], e[1], e[2]));
    });

    // The crown: one wide soft dome and a ring of lobes round it, higher in the middle, the underside clear of the
    // lanterns; a small lobe out at the rain chain's branch.
    const leaf = new Color(LEAF);
    const lobes: { x: number; y: number; z: number; r: number; v: number }[] = [{ x: T.crownX, y: CROWN_Y - 1, z: T.crownZ, r: 30 * CROWN, v: 11 }];
    for (let k = 0; k < 8; k++) {
      const a = (k * 45 + 22.5) * D2R;
      lobes.push({ x: T.crownX + 33 * CROWN * Math.cos(a), y: CROWN_Y - 7 + hash(k + 300) * 2, z: T.crownZ + 33 * CROWN * Math.sin(a), r: (17 + hash(k + 310) * 2) * CROWN, v: 9.5 });
    }
    for (let k = 0; k < 5; k++) {
      const a = (k * 72 + 10) * D2R;
      lobes.push({ x: T.crownX + 17 * CROWN * Math.cos(a), y: CROWN_Y + 4, z: T.crownZ + 17 * CROWN * Math.sin(a), r: 13 * CROWN, v: 7.5 });
    }
    lobes.push({ x: ox(141), y: 54 + TREE_UP, z: oz(28), r: 11, v: 7 });
    // A small leafy tuft where the lantern's branch reaches out past the crown, over the landing.
    lobes.push({ x: CL.x + 3, y: CL.y + LANTERN_DROP + 5, z: CL.z - 3, r: 9, v: 5.5 });
    lobes.forEach((l, k) => {
      const own = (hash(k + 400) - 0.5) * 0.08;
      bins.crown.add(lumpy(new SphereGeometry(1, 16, 10), 0.07, 3.2, k), (p, n, out) => lit(leaf, own + n.y * 0.07 + 0.03 * wave(p.x, p.z), out), tf(l.x, l.y, l.z, 0, hash(k) * 6, 0, [l.r, l.v, l.r]));
    });

    // The fishbowl's stump in the playroom, against a pole: bark round, a pale cut top. (GF: on the game's page the bowl
    // and its stump move together, so the game draws its own: `stump` below.)
    const s = FISHBOWL;
    const cut = new Color(CUT);
    if (!opts.gameDraws) bins.bark.add(
      lathe(smooth([[0, -0.3], [STUMP_R, -0.3], [3.9, 0.7], [3.5, 2], [3.4, s.stand - 0.6], [3.2, s.stand], [0, s.stand]], 12), 16),
      (p, n, out) => (n.y > 0.8 && p.y > s.stand - 0.4 ? lit(cut, -0.12 * smoothstep(2.2, 0.4, Math.hypot(p.x - s.x, p.z - s.z)), out) : barkPaint(p, n, out)),
      tf(s.x, 0, s.z),
    );
  }

  // The jar lanterns' cords (with the willow: one draw): up to the bedroom deck's underside for the two in the den, with
  // a knot under the planks; up to its branch for the one from the crown.
  for (const l of WHIMSY.lanterns) {
    const crownHung = l.y > LEVELS.bed;
    const top = crownHung ? l.y + LANTERN_DROP - 0.5 : LEVELS.bed + SURF - PLANK_T;
    const long = Math.max(0.3, top - l.y);
    bins.willow.add(new CylinderGeometry(0.13, 0.13, long, 5), ROPE, tf(l.x, l.y + long / 2, l.z));
    if (!crownHung) bins.willow.add(new SphereGeometry(0.42, 6, 4), ROPE, tf(l.x, top - 0.15, l.z, 0, 0, 0, [1, 0.7, 1]));
  }

  // ---------- The merged structure ----------

  for (const [name, bin] of Object.entries(bins)) {
    if (name === 'trunk' || name === 'crown') continue;
    const m = bin.mesh();
    if (m) {
      m.name = `hearth-${name}`;
      if (name.startsWith('deck') || name === 'chute') m.userData.platform = true;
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
    // The fire's reaches the poles and the decks' undersides all round, and into the den under the bedroom.
    warm(COURT.cx, COURT.cz, 9, '#ffb26b', 9, 80);
    const torch = spotOf('torch');
    if (torch) warm(torch.x - 2, torch.z - 2, torch.y + 7, '#ffc07a', 3.5, 40);
    const candle = spotOf('candle');
    if (candle) warm(candle.x, candle.z + 2, candle.y + 8, '#ffd08a', 2.5, 32);
    const lamp = spotOf('lamp');
    if (lamp) warm(lamp.x + 2, lamp.z, lamp.y + 9, '#ffb98c', 2.2, 30);
  }
  // (For checking the spots: where the poles stand, which ones had to move, what they kept clear of.)
  hearth.userData.poles = poleSpots;
  hearth.userData.nudged = nudged;
  hearth.userData.keepOut = keepOut;
  nightHooks.push((night: boolean) => {
    for (const g of glows) {
      g.light.visible = night;
      g.light.intensity = night ? g.night : 0;
    }
  });

  return hearth;
}

// ---------- Today's things, the fishbowl, the critters, the whimsy ----------

/** A footprint on the ground, in room units. */
interface Box {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/**
 * Put today's things, the fishbowl, the critters and the whimsy in the Hearth. Gives back the footprints of
 * everything standing on the ground low enough to meet a pole (the slide is left out: its chute is beyond the decks).
 */
function dress(hearth: Group, gameDraws: boolean): Box[] {
  const low: Object3D[] = [];
  const bodies: { group: Object3D; dispose(): void }[] = [];
  const shapes: { dispose(): void }[] = [];

  // (HH, 11/28, Rob: "remove the play rug. no longer needed." The ball has no mat in the Hearth.)
  // (GA: on the game's page the bowl, its water and its fish are the game's own: view3d/garden3d.ts draws them.)
  if (!gameDraws) {
    const bowl = animal('fishbowl', { fish: FISHBOWL.fish });
    place(bowl, FISHBOWL.x, FISHBOWL.z, FISHBOWL.stand);
    hearth.add(bowl);
  }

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
    // (Things on a deck stand on its planks.)
    place(shape.group, spot.x, spot.z, spot.y + (spot.y >= LEVELS.landing ? SURF : 0));
    shape.group.traverse((c) => {
      if ((c as Mesh).isMesh) (c as Mesh).receiveShadow = true;
    });
    things.add(shape.group);
    shapes.push(shape);
  }

  for (const c of CRITTERS) {
    const body = buildCritter(lookFromSeed(c.seed));
    body.update({ state: puppetState(c.state), time: 0 });
    place(body.group, c.x, c.z, c.y);
    body.group.rotation.y = c.turn;
    hearth.add(body.group);
    low.push(body.group);
    bodies.push(body);
  }


  {
    const w = WHIMSY;
    // (HT: on the game's page the stool and the lanterns are things the game draws where the rules have them.)
    if (!gameDraws) w.stools.forEach((s, k) => {
      const g = mushroomStool(k);
      place(g, s.x, s.z, FLAG_TOP);
      g.rotation.y = hash(k + 600) * Math.PI * 2;
      hearth.add(g);
      low.push(g);
    });

    // Jar lanterns: two under the bedroom deck, one from the crown (their cords are with the willow).
    if (!gameDraws) w.lanterns.forEach((l, k) => {
      const g = jarLantern(k);
      place(g, l.x, l.z, l.y);
      hearth.add(g);
      low.push(g);
    });
    // The gong, facing the fire. (GF step B: on the game's page it is a thing the game draws where the rules have it.)
    if (!gameDraws) {
      const gg = gong();
      place(gg, w.gong.x, w.gong.z, FLAG_TOP);
      gg.rotation.y = Math.atan2(COURT.cx - w.gong.x, COURT.cz - w.gong.z);
      hearth.add(gg);
      low.push(gg);
    }

    // The pulley just past the bedroom deck's right end, its arm out over the pantry floor beside the deck's end.
    const pu = pulley(w.pulley.high);
    place(pu, PULLEY_SPOT.x, PULLEY_SPOT.z, FLAG_TOP);
    pu.rotation.y = Math.atan2(PULLEY_AIM.x - PULLEY_SPOT.x, PULLEY_AIM.z - PULLEY_SPOT.z);
    hearth.add(pu);
    low.push(pu);

    // The cellar hatch, flush with the paving.
    const hatch = place(cellarHatch(), CELLAR_SPOT.x, CELLAR_SPOT.z, FLAG_TOP);
    hearth.add(hatch);
    low.push(hatch);

    // The rain barrel on the grass, under the branch that reaches out to it.
    low.push(place(rainBarrel(w.rainBarrel.chain), BARREL_SPOT.x, BARREL_SPOT.z, 0));
    hearth.add(low[low.length - 1]!);
  }

  // The footprints, in room units, of what stands low on the ground; and the stump.
  const boxes: Box[] = [
    { x0: FISHBOWL.x - STUMP_R, x1: FISHBOWL.x + STUMP_R, z0: FISHBOWL.z - STUMP_R, z1: FISHBOWL.z + STUMP_R },
  ];
  const b = new Box3();
  const part = new Box3();
  hearth.updateMatrixWorld(true);
  for (const o of [...things.children, ...low]) {
    // (Solid parts only: a glow's halo or a see-through sprite takes up no room.)
    b.makeEmpty();
    o.traverseVisible((c) => {
      const m = c as Mesh;
      if (!m.isMesh || (m.material as Material).transparent) return;
      m.geometry.computeBoundingBox();
      b.union(part.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld));
    });
    if (b.isEmpty() || b.min.y / RU > LEVELS.bed - 3) continue;
    boxes.push({ x0: b.min.x / RU + PLACE.width / 2, x1: b.max.x / RU + PLACE.width / 2, z0: b.min.z / RU, z1: b.max.z / RU });
  }
  if (gameDraws) {
    // (Measured, now left out: the game draws its own, where the rules put them.)
    hearth.remove(things);
    for (const sh of shapes) sh.dispose();
    for (const body of bodies) {
      hearth.remove(body.group);
      body.dispose();
    }
  }
  return boxes;
}

/** The jar lantern that hangs from the crown (the highest), and how far above it its branch runs. */
const LANTERN_DROP = 3.4;
function crownLantern(): { x: number; z: number; y: number } {
  return WHIMSY.lanterns.reduce((a, l) => (l.y > a.y ? l : a), WHIMSY.lanterns[0]!);
}
/** The fishbowl stump's foot. */
const STUMP_R = 4.2;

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


/** The layout's word for how a critter feels, as a state the puppet has ('happy' is not one: the nearest is 'content'). */
function puppetState(word: string): PuppetState {
  if ((STATES as readonly string[]).includes(word)) return word as PuppetState;
  return 'content';
}

