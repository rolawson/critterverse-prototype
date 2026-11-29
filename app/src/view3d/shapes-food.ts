// Food, water and what comes off the plant as 3D shapes (pass 3D): the apple, the loaf and its bread box, the plant's
// fallen plum, the leaf and the flower picked off it, and the glass urn. Built as the five in things3d.ts are: whole, since
// the camera turns, from the sizes and colours the flat game draws them with (things.ts, sources.ts, fruit.ts and
// garden.ts; 50 stage pixels are one unit), each standing on its foot at y = 0 with its front toward +z.
//
// The same soft-light rules (D3): no outlines, rounded forms, real light for the shading. Each state reads by shape, height
// or lightness, never by colour alone: a bitten loaf is shorter, with a pale bitten face; a stale one is lower, cracked and
// dropping crumbs; the bread box's button stands up when it is ready and lies flat while a loaf is out; an overripe plum
// slumps, wrinkles and splits, with flies round it; the urn is filled as far as the drinks left in it, and tea is darker,
// with pale leaves floating on it.

import {
  BackSide,
  Box3,
  BufferAttribute,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  CurvePath,
  CylinderGeometry,
  ExtrudeGeometry,
  FrontSide,
  Group,
  IcosahedronGeometry,
  LineCurve3,
  QuadraticBezierCurve3,
  Shape,
  SphereGeometry,
  SplineCurve,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { BufferGeometry, Material, Mesh, MeshStandardMaterial, Object3D, Side } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { COLD, HOT, staleLoaf, traitOf } from '../core/index.ts';
import { clunk } from '../view/render/sources.ts';
import { Kit, frost, shade, wisps } from './kit3d.ts';
import type { Thing3D } from './kit3d.ts';

// --- Shared bits ------------------------------------------------------------------------------------------------------

/** A lathe profile smoothed through these (how far out, how high) points. */
function smooth(pts: [number, number][], n = 40): [number, number][] {
  return new SplineCurve(pts.map(([r, y]) => new Vector2(r, y))).getPoints(n).map((p): [number, number] => [Math.max(0, p.x), p.y]);
}

/** The same shape with its seams joined, so it shades smoothly once it has been bent out of true. */
function smoothed(g: BufferGeometry): BufferGeometry {
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  const m = mergeVertices(g, 1e-4);
  g.dispose();
  m.computeVertexNormals();
  return m;
}

/**
 * A flat shape pushed back to `deep` (centred on z = 0), its edges rounded off: `round` across its face, `across` front to
 * back. The rounding is inside the shape, or (`inside` false) outside it, for a shape already drawn that much smaller.
 */
function extrude(shape: Shape, deep: number, round: number, across = round, inside = true): ExtrudeGeometry {
  const core = deep - 2 * across;
  const g = new ExtrudeGeometry(shape, { depth: core, bevelEnabled: true, bevelThickness: across, bevelSize: round, bevelOffset: inside ? -round : 0, bevelSegments: 4, curveSegments: 16 });
  g.translate(0, 0, -core / 2);
  return g;
}

/** Ice, as on the soup's rim (kit3d's frost): pale, and a little lit from within so it shows on anything. */
function iceMat(kit: Kit): MeshStandardMaterial {
  const ice = kit.mat('#f1f8fc', 0.35);
  ice.emissive.set('#cfe3ee');
  ice.emissiveIntensity = 0.55;
  return ice;
}

/** A round stalk or streak through these points; with `ends`, rounded off at both ends. */
function tube(kit: Kit, pts: Vector3[], r: number, mat: Material, parent: Object3D = kit.group, ends = false): Mesh {
  const m = kit.mesh(new TubeGeometry(new CatmullRomCurve3(pts), pts.length * 8, r, 7), mat, parent);
  if (ends) for (const p of [pts[0]!, pts[pts.length - 1]!]) kit.mesh(new SphereGeometry(r, 8, 6), mat, parent).position.copy(p);
  return m;
}

/** A crack: straight runs from point to point, sharp where they turn. */
function jagged(kit: Kit, pts: Vector3[], r: number, mat: Material, parent: Object3D = kit.group): Mesh {
  const path = new CurvePath<Vector3>();
  for (let i = 1; i < pts.length; i++) path.add(new LineCurve3(pts[i - 1]!, pts[i]!));
  return kit.mesh(new TubeGeometry(path, (pts.length - 1) * 6, r, 5), mat, parent, false);
}

interface Curl {
  /** How far its tip lifts, and its edges (units). */
  bend?: number;
  cup?: number;
  thick?: number;
  /** A paler midrib along its top. */
  rib?: Material;
}

/**
 * A leaf: a pointed oval with a little thickness, its stalk end at the origin and its tip out along +x. A lifted tip and
 * edges make a leaf lying flat still read as one from the side, and from above it is the flat game's pointed oval.
 */
function blade(kit: Kit, long: number, wide: number, mat: Material, parent: Object3D, o: Curl = {}): Mesh {
  const { bend = 0, cup = 0, thick = 0.03 } = o;
  const g = new SphereGeometry(1, 22, 12);
  // (Its poles along x, so its ends come to points.)
  g.rotateZ(-Math.PI / 2);
  const fat = (u: number): number => Math.pow(Math.max(0, 1 - u * u), 0.35);
  const lift = (x: number, z: number): number => bend * (x / long) ** 2 + cup * (z / (wide / 2)) ** 2;
  const at = g.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const u = at.getX(i);
    const x = ((u + 1) / 2) * long;
    // A little wider toward its stalk than its tip.
    const z = at.getZ(i) * (wide / 2) * fat(u) * (1 - 0.15 * u);
    const y = at.getY(i) * (thick / 2) * (0.35 + 0.65 * fat(u));
    at.setXYZ(i, x, y + lift(x, z), z);
  }
  const m = kit.mesh(smoothed(g), mat, parent);
  if (o.rib) {
    const rib = [0.06, 0.3, 0.55, 0.8, 0.93].map((k) => new Vector3(k * long, (thick / 2) * (0.35 + 0.65 * fat(2 * k - 1)) + lift(k * long, 0) + 0.002, 0));
    tube(kit, rib, Math.min(0.01, wide * 0.05), o.rib, m);
  }
  return m;
}

/** How tall a shape stands and half how wide it is, measured off it (for one that never changes). */
function measure(g: Object3D): { top: number; half: number } {
  const box = new Box3().setFromObject(g);
  return { top: box.max.y, half: Math.max(-box.min.x, box.max.x) };
}

// --- The apple (the classic room's food): a little squat, dimpled top and bottom, with a stalk and a dark leaf. --------
// (The flat game draws it the same in every state; its plate is drawn apart from it, where it belongs, so it isn't here.)

function food(): Thing3D {
  const kit = new Kit();
  const profile = smooth([[0, 0.07], [0.1, 0.035], [0.22, 0], [0.36, 0.04], [0.47, 0.15], [0.52, 0.32], [0.5, 0.5], [0.43, 0.65], [0.3, 0.75], [0.17, 0.77], [0.07, 0.72], [0, 0.68]]);
  const low = Math.min(...profile.map(([, y]) => y));
  kit.lathe(profile.map(([r, y]): [number, number] => [r, y - low]), kit.mat('#c4503f', 0.45), kit.group, 32);
  tube(kit, [new Vector3(0, 0.62, 0), new Vector3(0.012, 0.8, 0), new Vector3(0.04, 0.9, 0), new Vector3(0.1, 0.96, 0)], 0.026, kit.mat('#5e4630', 0.85), kit.group, true);
  // (A dark olive leaf: told from the red by lightness too.) Out to the right and a little toward the front.
  const hold = new Group();
  hold.position.set(0.09, 0.93, 0);
  hold.rotation.set(0, -0.5, 0.18);
  kit.group.add(hold);
  blade(kit, 0.36, 0.16, kit.mat('#4f6e3a', 0.7), hold, { bend: 0.05, cup: 0.02 });
  return { group: kit.group, ...measure(kit.group), update(): void {}, dispose: () => kit.dispose() };
}

// --- The loaf: whole, bitten, or its last bite, eaten from the right; stale, it is sunken, cracked and drops crumbs. ----

const CRUST = '#bb7a3e';
const STALE_CRUST = '#a5886a';
const CRUMB = '#efdcb8';
/** How deep the loaf is, front to back (the flat game only ever shows its side), and how far its top falls toward both. */
const LOAF_DEEP = 0.62;
const DOME = 0.14;

/** How much lower the loaf's top is this far toward its front or back than along its middle. */
function dome(z: number): number {
  return 1 - DOME * (z / (LOAF_DEEP / 2)) ** 2;
}

/** The loaf from its side, its foot at 0 and `h` tall: the flat game's crust. */
function loafSide(h: number): Shape {
  const s = new Shape();
  s.moveTo(-0.46, 0);
  s.quadraticCurveTo(-0.56, 0, -0.54, 0.24);
  s.bezierCurveTo(-0.52, h - 0.04, -0.28, h, 0, h);
  s.bezierCurveTo(0.28, h, 0.52, h - 0.04, 0.54, 0.24);
  s.quadraticCurveTo(0.56, 0, 0.46, 0);
  s.closePath();
  return s;
}

/** How far the bitten face goes in, `d` below the loaf's top: three rounded bites down it, as in the flat game. */
function biteIn(d: number): number {
  if (d < 0 || d >= 0.72) return 0;
  const s = (d / 0.24) % 1;
  return 0.32 * s * (1 - s);
}

/**
 * The loaf's side drawn `b` inside its crust, for its rounded edges to take back out to it. (Rounding outward never folds
 * the shape over at the sharp ridges between bites, as rounding inward would; the crust's tightest curve, at its foot, is
 * wider than `b`, so drawing it in here doesn't either.)
 */
function crustWithin(h: number, b: number): Vector2[] {
  const pts = loafSide(h).getPoints(16);
  if (pts[0]!.equals(pts[pts.length - 1]!)) pts.pop();
  return pts.map((p, i) => {
    const t = new Vector2().subVectors(pts[(i + 1) % pts.length]!, pts[(i + pts.length - 1) % pts.length]!).normalize();
    // (It runs clockwise, so its inside is on its right.)
    return new Vector2(p.x + t.y * b, p.y - t.x * b);
  });
}

/** That side with its right end gone, up to the bitten face `cut(y)`, down to `foot`. */
function bittenSide(pts: Vector2[], cut: (y: number) => number, foot: number): Vector2[] {
  const out: Vector2[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!;
    const fp = p.x - cut(p.y);
    if (fp < 0) {
      out.push(p);
      continue;
    }
    // Where its crust meets the bite; from there, down the bitten face. (Its first point, low on the left end, is always
    // left of the bite.)
    const q = pts[i - 1]!;
    const fq = q.x - cut(q.y);
    const top = q.y + ((p.y - q.y) * fq) / (fq - fp);
    for (let k = 0; k <= 24; k++) {
      const y = top + ((foot - top) * k) / 24;
      out.push(new Vector2(cut(y), y));
    }
    break;
  }
  return out;
}

/** The loaf at this many bites, fresh or stale, `h` tall. Returns its frost, hidden, to show when it is cold. */
function loaf(kit: Kit, h: number, bites: number, stale: boolean): Group {
  const LEFT = -0.52;
  // A third of it goes at each bite.
  const right = 0.52 - bites * 0.32;
  const cut = (y: number): number => right - biteIn(h - y);
  const side = loafSide(h);
  // Its side, pushed back to make it deep, its edges rounded off, and its top domed across as well as along. (The bitten
  // face is drawn in by as much as the crust, so both come back out to where they are.)
  const ROUND = 0.04;
  const within = crustWithin(h, ROUND);
  const outline = new Shape(bites > 0 ? bittenSide(within, (y) => cut(y) - ROUND, ROUND) : within);
  const geo = extrude(outline, LOAF_DEEP, ROUND, 0.15, false);
  const at = geo.getAttribute('position');
  for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) * dome(at.getZ(i)));
  const body = toCreasedNormals(geo);
  // Its colour face by face: crust, and pale crumb where it has been bitten.
  const pos = body.getAttribute('position');
  const colours = new Float32Array(pos.count * 3);
  const crust = new Color(stale ? STALE_CRUST : CRUST);
  const crumb = new Color(CRUMB);
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  for (let f = 0; f < pos.count; f += 3) {
    a.fromBufferAttribute(pos, f);
    b.fromBufferAttribute(pos, f + 1);
    c.fromBufferAttribute(pos, f + 2);
    const mid = (a.x + b.x + c.x) / 3;
    const n = c.sub(b).cross(a.sub(b)).normalize();
    const col = bites > 0 && n.x > 0.4 && mid > right - 0.2 ? crumb : crust;
    for (let k = 0; k < 3; k++) colours.set([col.r, col.g, col.b], (f + k) * 3);
  }
  body.setAttribute('color', new BufferAttribute(colours, 3));
  // (Stale, it has lost its sheen.)
  const skin = kit.mat('#ffffff', stale ? 0.95 : 0.7);
  skin.vertexColors = true;
  kit.mesh(body, skin);

  // Where its top is, to lay things along it.
  const arc = side.getPoints(24).filter((p) => p.y >= 0.24).sort((p, q) => p.x - q.x);
  const topAt = (x: number): number => {
    for (let i = 1; i < arc.length; i++) {
      const p = arc[i - 1]!;
      const q = arc[i]!;
      if (q.x >= x) return p.y + ((q.y - p.y) * (x - p.x)) / Math.max(1e-6, q.x - p.x);
    }
    return 0.24;
  };
  const on = (x: number, z: number, up: number): Vector3 => new Vector3(x, topAt(x) * dome(z) + up, z);

  const left = 3 - bites;
  if (!stale) {
    // The scores across its crust, one for each bite left: a pale, opened edge beside a dark cut.
    const pale = kit.mat('#f3d9a8', 0.8);
    const dark = kit.mat(shade(CRUST, -0.5), 0.9);
    for (let k = 0; k < left; k++) {
      const x = -0.25 + k * 0.32;
      const line = (dx: number, up: number): Vector3[] => [-0.15, -0.05, 0.05, 0.15].map((z) => on(x + dx + (z / 0.15) * 0.06, z, up));
      tube(kit, line(0, -0.006), 0.026, pale);
      tube(kit, line(0.04, -0.01), 0.016, dark);
    }
  } else {
    // Stale: a jagged crack across its crust for each bite left, and crumbs fallen on the floor round it.
    const dark = kit.mat(shade(STALE_CRUST, -0.62), 0.95);
    for (let k = 0; k < left; k++) {
      const x = -0.32 + k * 0.3;
      const crack = ([z, dx]: readonly [number, number]): Vector3 => on(x + dx, z, -0.004);
      jagged(kit, ([[-0.16, 0], [-0.066, 0.1], [0.028, 0.02], [0.16, 0.12]] as const).map(crack), 0.02, dark);
      jagged(kit, ([[-0.066, 0.1], [-0.104, 0.2]] as const).map(crack), 0.018, dark);
    }
    const bits = kit.mat(shade(STALE_CRUST, -0.3), 0.95);
    const fallen: [number, number, number][] = [[LEFT - 0.14, 0.18, 0.04], [LEFT - 0.24, -0.1, 0.028], [right + 0.1, 0.22, 0.036], [right + 0.22, -0.05, 0.026], [right + 0.32, 0.14, 0.032]];
    for (const [x, z, r] of fallen) {
      const bit = kit.mesh(new IcosahedronGeometry(r, 0), bits);
      bit.scale.y = 0.7;
      bit.position.set(x, r * 0.6, z);
      bit.rotation.y = x * 7 + z * 11;
    }
  }
  if (bites > 0) {
    // A few holes in the crumb, each lying flat on the bitten face where it is.
    const hole = kit.mat(shade(CRUMB, -0.3), 0.9);
    const facing = new Vector3(0, 0, 1);
    const holes: [number, number, number][] = [[0.14, -0.1, 0.03], [0.3, 0.09, 0.024], [0.44, -0.03, 0.032], [0.58, 0.12, 0.022]];
    for (const [d, z, r] of holes) {
      const y = h - d;
      if (y < 0.06) continue;
      const n = new Vector3(1, -(biteIn(d + 0.002) - biteIn(d - 0.002)) / 0.004, 0).normalize();
      const spot = kit.mesh(new CircleGeometry(r, 10), hole, kit.group, false);
      // (The face is where its rounding took it: out from the drawn-in line along its slope.)
      spot.position.set(cut(y) - ROUND, y, z).addScaledVector(n, ROUND + 0.004);
      spot.position.y *= dome(z);
      spot.quaternion.setFromUnitVectors(facing, n);
    }
  }

  // Cold: frost along its top, a streak for each bite left (it keeps longer).
  const ice = new Group();
  ice.visible = false;
  kit.group.add(ice);
  const rime = iceMat(kit);
  for (let k = 0; k < left; k++) {
    const x0 = -0.48 + k * 0.32;
    tube(kit, [0, 0.25, 0.5, 0.75, 1].map((t) => on(x0 + t * 0.28, 0.06, 0.014)), 0.03, rime, ice);
  }
  return ice;
}

function bread(): Thing3D {
  const kit = new Kit();
  // (Warm, a wisp of steam over its middle as it is eaten: smaller and fewer than a hot bowl's.)
  const steam = wisps(kit, 0.84);
  // What changes with its bites and its age: built again only when one of those does.
  let made: Kit | null = null;
  let madeAs = '';
  let ice: Group | null = null;
  const self: Thing3D = {
    group: kit.group,
    top: 0.76,
    half: 0.55,
    update(s, o, time, yaw): void {
      const bites = o.state === 'last bite' ? 2 : o.state === 'bitten' ? 1 : 0;
      const stale = staleLoaf(s.critters[0]!.genome, o);
      const key = `${bites}|${stale}`;
      if (key !== madeAs) {
        madeAs = key;
        if (made) {
          kit.group.remove(made.group);
          made.dispose();
        }
        made = new Kit();
        // Stale, it has sunk: 29 pixels tall, not 38.
        const h = stale ? 0.58 : 0.76;
        ice = loaf(made, h, bites, stale);
        kit.group.add(made.group);
        self.top = h;
        steam.mesh.position.set(-bites * 0.16, h + 0.06, 0);
      }
      const t = traitOf(s, o);
      steam.update(time, yaw, 6, t === HOT ? 20 : 0);
      if (ice) ice.visible = t === COLD;
    },
    dispose(): void {
      made?.dispose();
      kit.dispose();
    },
  };
  return self;
}

// --- The bread box: a wooden box with a curved lid, a slot in its front and a round button on top. -------------------
// Ready (no loaf out), the button stands up tall and pale; while a loaf is out it is pushed down flat and dark.

const WOOD_BOX = '#9c6c42';

function breadbox(): Thing3D {
  const kit = new Kit();
  // (All of it jolts on a clunk, so it hangs from a group of its own that the room never moves.)
  const box = new Group();
  kit.group.add(box);
  const wood = kit.mat(WOOD_BOX, 0.75);
  // A darker plinth along its foot, then the box.
  kit.mesh(new RoundedBoxGeometry(1.22, 0.1, 0.86, 2, 0.035), kit.mat(shade(WOOD_BOX, -0.42), 0.8), box).position.y = 0.05;
  kit.mesh(new RoundedBoxGeometry(1.2, 0.97, 0.84, 4, 0.06), wood, box).position.y = 0.565;
  // The lid, lighter: its front edge curves up in the middle, and it stands a little proud, with a dark gap under its edge.
  const lid = new Shape();
  lid.moveTo(-0.615, 0.72);
  lid.quadraticCurveTo(0, 0.92, 0.615, 0.72);
  lid.lineTo(0.615, 0.96);
  lid.quadraticCurveTo(0.615, 1.08, 0.495, 1.08);
  lid.lineTo(-0.495, 1.08);
  lid.quadraticCurveTo(-0.615, 1.08, -0.615, 0.96);
  lid.closePath();
  kit.mesh(toCreasedNormals(extrude(lid, 0.87, 0.02)), kit.mat(shade(WOOD_BOX, 0.2), 0.7), box);
  const gap = kit.mat(shade(WOOD_BOX, -0.55), 0.9);
  for (const z of [-0.432, 0.432]) {
    const edge = new QuadraticBezierCurve3(new Vector3(-0.6, 0.712, z), new Vector3(0, 0.902, z), new Vector3(0.6, 0.712, z));
    kit.mesh(new TubeGeometry(edge, 24, 0.012, 5), gap, box, false);
  }
  // A brass knob to lift the lid by.
  const knob = kit.mesh(new SphereGeometry(1, 14, 10), kit.mat('#c9a25a', 0.4, 0.4), box);
  knob.scale.set(0.085, 0.06, 0.05);
  knob.position.set(0, 0.8, 0.44);
  // The front panel, and the slot the loaf comes out of: dark inside, with a pale lip under it.
  kit.mesh(new RoundedBoxGeometry(0.96, 0.52, 0.04, 2, 0.015), wood, box).position.set(0, 0.38, 0.415);
  kit.mesh(new RoundedBoxGeometry(0.68, 0.18, 0.04, 2, 0.018), kit.mat('#2e1f13', 0.95), box).position.set(0, 0.41, 0.42);
  const lip = kit.mesh(new CylinderGeometry(0.02, 0.02, 0.56, 8), kit.mat(shade(WOOD_BOX, 0.5), 0.7), box);
  lip.rotation.z = Math.PI / 2;
  lip.position.set(0, 0.3, 0.44);
  // The button: a pale stem with a round cap on it, standing up out of the lid.
  const button = new Group();
  button.position.y = 1.08;
  box.add(button);
  const stem = kit.mesh(new CylinderGeometry(0.08, 0.08, 0.26, 16), kit.mat('#d9d0c0', 0.6), button);
  stem.position.y = 0.11;
  const capMat = kit.mat('#f4efe6', 0.5);
  const cap = kit.lathe([[0, 0], [0.2, 0], [0.212, 0.025], [0.19, 0.06], [0.12, 0.085], [0, 0.09]], capMat, button, 24);
  const self: Thing3D = {
    group: kit.group,
    top: 1.38,
    half: 0.62,
    update(_s, o, time): void {
      const ready = o.state === 'ready';
      // Ready, it stands tall; pressed down, only a flat dark disc shows on the lid.
      stem.visible = ready;
      cap.position.y = ready ? 0.21 : 0.003;
      cap.scale.y = ready ? 1 : 0.5;
      capMat.color.set(ready ? '#f4efe6' : '#6e6458');
      self.top = ready ? 1.38 : 1.13;
      // Just after a clunk (pressed with a loaf already out) it jolts. The page sets `clunk.at`, in the seconds of `time`.
      const age = time - clunk.at;
      box.position.x = age >= 0 && age < 0.45 ? Math.sin(age * 40) * 0.05 * (1 - age / 0.45) : 0;
    },
    dispose: () => kit.dispose(),
  };
  return self;
}

// --- The plant's plum, fallen: round and upright when ripe; overripe, slumped flat, wrinkled and split, with flies. ----
// (Overripe is darker too, but it reads by shape first: X2.)

const PLUM = '#5b5fa6';
const OVERRIPE = '#3a3042';
const FLESH = '#c99a52';
const PLUM_LEAF = '#6f9a58';
const DEAD_LEAF = '#8a6c46';
const STALK = '#5e4630';
/** How wide and how tall the slumped plum is (half each way: 19 and 10 pixels). */
const SLUMP = { wide: 0.38, high: 0.2 };

/** A point on the slumped plum, out from its middle along `p` (a unit direction). */
function slumped(p: Vector3): Vector3 {
  const round = Math.hypot(p.x, p.z);
  const a = Math.atan2(p.z, p.x);
  // Its edge goes in and out all the way round (fading to nothing at its top and bottom), and its bottom spreads.
  const wob = 1 + (0.07 * Math.sin(a * 9) + 0.04 * Math.sin(a * 4 + 1)) * round + 0.03 * Math.sin(Math.asin(Math.max(-1, Math.min(1, p.y))) * 6);
  const sag = p.y < 0 ? 1 - 0.12 * p.y : 1;
  return new Vector3(p.x * SLUMP.wide * wob * sag, SLUMP.high * (1 + p.y * wob), p.z * SLUMP.wide * wob * sag);
}

/** GF step C (note 12): the rotten plum, shrivelled: smaller and flatter again, deeply puckered (half each way). */
const SHRIVEL = { wide: 0.3, high: 0.11 };
function shrivelled(p: Vector3): Vector3 {
  const round = Math.hypot(p.x, p.z);
  const a = Math.atan2(p.z, p.x);
  // (Creases from its top down its sides, as a prune's: soft folds, not points.)
  const wob = 1 + (0.06 * Math.sin(a * 7) + 0.04 * Math.sin(a * 3 + 2) + 0.05 * Math.sin(a * 5 + p.y * 3)) * round;
  const sag = p.y < 0 ? 1 - 0.2 * p.y : 1;
  // (Its top sunk in a little, as a dried fruit's is.)
  const dip = p.y > 0.7 ? -0.35 * (p.y - 0.7) : 0;
  return new Vector3(p.x * SHRIVEL.wide * wob * sag, SHRIVEL.high * (1 + p.y + dip), p.z * SHRIVEL.wide * wob * sag);
}

function fruit(): Thing3D {
  const kit = new Kit();
  const stalk = kit.mat(STALK, 0.9);

  // Ripe: a round plum, upright, with a seam down one side, a short stalk and a fresh leaf out to the right.
  const ripe = new Group();
  kit.group.add(ripe);
  const plum = kit.mesh(new SphereGeometry(1, 28, 20), kit.mat(PLUM, 0.6), ripe);
  plum.scale.set(0.28, 0.3, 0.28);
  plum.position.y = 0.3;
  const seam = new Group();
  seam.position.y = 0.3;
  seam.scale.set(0.283, 0.303, 0.283);
  // (A little right of its front, as the flat game draws it.)
  seam.rotation.y = 0.35;
  ripe.add(seam);
  // (From its stalk, over its front, to short of where it sits.)
  kit.mesh(new TorusGeometry(1, 0.06, 6, 28, Math.PI * 0.86), kit.mat(shade(PLUM, -0.28), 0.6), seam, false).rotation.set(0, Math.PI / 2, Math.PI / 2);
  tube(kit, [new Vector3(0, 0.57, 0), new Vector3(0.012, 0.7, 0), new Vector3(0.05, 0.79, 0)], 0.022, stalk, ripe, true);
  const fresh = new Group();
  fresh.position.set(0.05, 0.79, 0);
  fresh.rotation.set(0, -0.4, 0.12);
  ripe.add(fresh);
  blade(kit, 0.28, 0.13, kit.mat(PLUM_LEAF, 0.7), fresh, { bend: 0.04, cup: 0.015 });

  // Overripe: slumped wide and low, its edge wrinkled, dull, bruised, split open on top, its stalk bent over and its
  // leaf brown, curled and drooping.
  const rotten = new Group();
  rotten.visible = false;
  kit.group.add(rotten);
  const geo = new SphereGeometry(1, 44, 26);
  const at = geo.getAttribute('position');
  const p = new Vector3();
  for (let i = 0; i < at.count; i++) {
    const q = slumped(p.fromBufferAttribute(at, i));
    at.setXYZ(i, q.x, q.y, q.z);
  }
  kit.mesh(smoothed(geo), kit.mat(OVERRIPE, 0.92), rotten);
  const bruise = kit.mat(shade(OVERRIPE, -0.35), 0.95);
  const bruises: [number, number, number, number][] = [[-0.5, 0.1, 0.85, 0.08], [0.45, 0.25, 0.85, 0.06], [0.05, -0.15, 1, 0.05], [0.25, 0.2, -1, 0.07]];
  for (const [x, y, z, r] of bruises) {
    const d = new Vector3(x, y, z).normalize();
    kit.mesh(new SphereGeometry(r, 10, 8), bruise, rotten, false).position.copy(slumped(d)).addScaledVector(d, -0.55 * r);
  }
  const split = kit.mesh(new SphereGeometry(1, 14, 8), kit.mat(FLESH, 0.7), rotten, false);
  split.scale.set(0.13, 0.03, 0.045);
  split.position.set(-0.01, 2 * SLUMP.high - 0.012, 0.02);
  split.rotation.y = 0.25;
  tube(kit, [new Vector3(0, 0.37, 0), new Vector3(0.04, 0.49, 0), new Vector3(0.1, 0.52, 0), new Vector3(0.16, 0.45, 0)], 0.022, stalk, rotten, true);
  const dead = new Group();
  dead.position.set(0.16, 0.45, 0);
  dead.rotation.set(0, -0.5, -0.75);
  rotten.add(dead);
  blade(kit, 0.17, 0.09, kit.mat(DEAD_LEAF, 0.95), dead, { bend: -0.05, cup: 0.03 });
  // GF step C: rotten: shrivelled small and flat, puckered all round, matte and darkest (by lightness), no split (dried),
  // its stalk a short bent stub, no leaf. Told from overripe by its shape: smaller, flatter and more wrinkled.
  const dried = new Group();
  dried.visible = false;
  kit.group.add(dried);
  const dgeo = new SphereGeometry(1, 44, 26);
  const dat = dgeo.getAttribute('position');
  for (let i = 0; i < dat.count; i++) {
    const q = shrivelled(p.fromBufferAttribute(dat, i));
    dat.setXYZ(i, q.x, q.y, q.z);
  }
  kit.mesh(smoothed(dgeo), kit.mat(shade(OVERRIPE, -0.45), 0.97), dried);
  tube(kit, [new Vector3(0, 2 * SHRIVEL.high - 0.01, 0), new Vector3(0.03, 2 * SHRIVEL.high + 0.04, 0), new Vector3(0.08, 2 * SHRIVEL.high + 0.03, 0)], 0.018, stalk, dried, true);
  // A few tiny flies circle it: dark bodies, pale wings that beat. (GF step C: over the overripe one and the rotten one.)
  const swarm = new Group();
  swarm.visible = false;
  kit.group.add(swarm);
  const flyMat = kit.mat('#231d1a', 0.6);
  const wingMat = kit.mat('#e1e8f0', 0.3);
  wingMat.transparent = true;
  wingMat.opacity = 0.55;
  wingMat.depthWrite = false;
  const flies = [0, 1, 2].map(() => {
    const fly = new Group();
    swarm.add(fly);
    kit.mesh(new SphereGeometry(0.045, 10, 8), flyMat, fly, false).scale.set(1.25, 0.8, 0.8);
    const wings = [-1, 1].map((side) => {
      const hinge = new Group();
      hinge.position.set(-0.005, 0.03, side * 0.012);
      fly.add(hinge);
      const w = kit.mesh(new SphereGeometry(1, 8, 6), wingMat, hinge, false);
      w.scale.set(0.028, 0.004, 0.034);
      w.position.z = side * 0.032;
      return { hinge, side };
    });
    return { fly, wings };
  });

  const self: Thing3D = {
    group: kit.group,
    top: 0.84,
    half: 0.34,
    update(_s, o, time): void {
      const over = o.state === 'overripe';
      const rot = o.state === 'rotten';
      ripe.visible = !over && !rot;
      rotten.visible = over;
      dried.visible = rot;
      swarm.visible = over || rot;
      self.top = over ? 0.53 : rot ? 0.32 : 0.84;
      self.half = over ? 0.43 : rot ? 0.34 : 0.34;
      if (!over && !rot) return;
      flies.forEach(({ fly, wings }, i) => {
        const a = time * (2.2 + i * 0.4) + i * 2.1;
        const far = 0.26 + i * 0.06;
        fly.position.set(Math.cos(a) * far, 0.66 + i * 0.12 + Math.sin(a * 1.3) * 0.1, Math.sin(a) * far);
        // (Head first round its circle.)
        fly.rotation.y = -a - Math.PI / 2;
        const flap = 0.3 + 0.7 * Math.abs(Math.sin(time * 30 + i));
        for (const w of wings) w.hinge.rotation.x = -w.side * flap;
      });
    },
    dispose: () => kit.dispose(),
  };
  return self;
}

// --- A leaf pulled off the plant (TE), lying on the floor: a pointed oval with its stalk and a paler midrib. -----------

const LEAF = '#62905a';
const PETAL = '#e7b25a';

function leaf(): Thing3D {
  const kit = new Kit();
  // (Its tip and edges curl up a little, so it is a leaf from the side as well as from above.)
  const b = blade(kit, 0.66, 0.25, kit.mat(LEAF, 0.7), kit.group, { bend: 0.12, cup: 0.035, thick: 0.04, rib: kit.mat(shade(LEAF, 0.25), 0.7) });
  b.position.set(-0.28, 0.02, 0);
  tube(kit, [new Vector3(-0.26, 0.025, 0), new Vector3(-0.34, 0.024, 0.008), new Vector3(-0.42, 0.022, 0.03)], 0.022, kit.mat(shade(LEAF, -0.3), 0.8), kit.group, true);
  return { group: kit.group, ...measure(kit.group), update(): void {}, dispose: () => kit.dispose() };
}

// --- The flower picked off the plant (TE), on its side on the floor: its stem along the floor with one small leaf. -----

function flower(): Thing3D {
  const kit = new Kit();
  // Its head, as on the plant: five rounded petals round a dark middle. Lying down, its face is turned up and out, and it
  // rests on its petals.
  const head = new Group();
  head.position.x = 0.18;
  head.rotation.z = -0.8;
  kit.group.add(head);
  const petal = kit.mat(PETAL, 0.6);
  for (let k = 0; k < 5; k++) {
    const turn = new Group();
    turn.rotation.y = (k / 5) * Math.PI * 2 + 0.4;
    const lift = new Group();
    lift.rotation.z = 0.3;
    turn.add(lift);
    const p = kit.mesh(new SphereGeometry(1, 12, 8), petal, lift);
    p.scale.set(0.152, 0.03, 0.12);
    p.position.x = 0.17;
    head.add(turn);
  }
  const middle = kit.mesh(new SphereGeometry(0.1, 14, 10), kit.mat('#6f4a2c', 0.8), head);
  middle.scale.y = 0.6;
  head.position.y = 0.004 - new Box3().setFromObject(head).min.y;
  head.updateMatrixWorld(true);
  // The stem, from the back of the head along the floor.
  const back = new Vector3(0, -0.06, 0).applyMatrix4(head.matrixWorld);
  tube(kit, [new Vector3(-0.46, 0.032, 0.03), new Vector3(-0.2, 0.033, 0.012), new Vector3(0.02, 0.06, 0), back], 0.032, kit.mat(shade(LEAF, -0.12), 0.75), kit.group, true);
  const hold = new Group();
  hold.position.set(-0.24, 0.04, 0.015);
  hold.rotation.set(0, -2.5, 0.35);
  kit.group.add(hold);
  blade(kit, 0.24, 0.1, kit.mat(LEAF, 0.7), hold, { bend: 0.03, cup: 0.01 });
  return { group: kit.group, ...measure(kit.group), update(): void {}, dispose: () => kit.dispose() };
}

// --- The urn: a clear glass jar, filled as far as the drinks left in it. Empty, it is only the glass. -----------------

const WATER = '#7fa9c8';
const TEA = '#7c4f22';
// (Pale against the dark tea, so it shows in grayscale.)
const TEA_LEAF = '#cfdcab';

/**
 * Glass: almost clear face-on and less clear where it turns away, as real glass is, so its outline shows without an ink
 * line. (The camera looks straight down its own z, so how far a face turns away is how far its normal leans off z.)
 */
function glass(kit: Kit, colour: string, opacity: number, side: Side): MeshStandardMaterial {
  const m = kit.mat(colour, 0.12);
  m.transparent = true;
  m.opacity = opacity;
  m.depthWrite = false;
  m.side = side;
  m.onBeforeCompile = (shader): void => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a = mix(diffuseColor.a, 0.7, pow(1.0 - abs(normal.z), 3.0));\n#include <opaque_fragment>');
  };
  return m;
}

/** The water (or tea) in the urn up to its level, inside the glass. Returns its surface, which ripples, and what floats on it. */
function water(kit: Kit, share: number, tea: boolean, out: (y: number) => number): [Group, Group] {
  // From just over its foot when nearly empty to its shoulder when full.
  const level = 0.04 + 0.84 * share;
  const colour = tea ? TEA : WATER;
  const profile: [number, number][] = [[0, 0.03]];
  for (let k = 0; k <= 10; k++) {
    const y = 0.03 + ((level - 0.03) * k) / 10;
    profile.push([out(y) - 0.028, y]);
  }
  profile.push([0, level]);
  kit.lathe(profile, kit.mat(colour, tea ? 0.4 : 0.25), kit.group, 32);
  // Its surface, lighter, with a pale line round its edge.
  const surface = new Group();
  surface.position.y = level + 0.003;
  kit.group.add(surface);
  const r = out(level) - 0.034;
  const top = kit.mesh(new CircleGeometry(r, 36), kit.mat(shade(colour, 0.15), 0.2), surface, false);
  top.rotation.x = -Math.PI / 2;
  top.receiveShadow = true;
  kit.mesh(new TorusGeometry(r, 0.011, 6, 40), kit.mat('#ebf5fc', 0.3), surface, false).rotation.x = Math.PI / 2;
  const drift = new Group();
  surface.add(drift);
  if (tea) {
    // (TE: tea is darker, and pale leaves float on it: by shape and lightness, not colour.)
    const pale = kit.mat(TEA_LEAF, 0.7);
    const leaves: [number, number, number, number][] = [[0.26, 0.1, 0.11, 0]];
    if (share > 0.4) leaves.push([0.22, 0.085, 0.1, 2.6]);
    for (const [long, wide, far, a] of leaves) {
      const spot = new Group();
      spot.position.set(Math.cos(a) * far, 0.008, Math.sin(a) * far);
      spot.rotation.y = a + 0.9;
      drift.add(spot);
      blade(kit, long, wide, pale, spot, { thick: 0.02, cup: 0.012 }).position.x = -long / 2;
    }
  }
  return [surface, drift];
}

function urn(): Thing3D {
  const kit = new Kit();
  // The jar's outside, from the middle of its foot up to its neck: a rounded foot, sides that widen to the shoulder, and in.
  const jar: [number, number][] = [[0, 0], [0.22, 0]];
  const bend = (a: [number, number], c: [number, number], b: [number, number], n: number): void => {
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const u = 1 - t;
      jar.push([u * u * a[0] + 2 * t * u * c[0] + t * t * b[0], u * u * a[1] + 2 * t * u * c[1] + t * t * b[1]]);
    }
  };
  bend([0.22, 0], [0.3, 0], [0.3, 0.06], 4);
  jar.push([0.36, 0.68]);
  bend([0.36, 0.68], [0.38, 0.92], [0.16, 1.0], 12);
  jar.push([0.16, 1.15]);
  /** How far out the jar's outside is at this height. */
  const out = (y: number): number => {
    for (let i = 2; i < jar.length; i++) {
      const [r1, y1] = jar[i]!;
      if (y1 >= y) {
        const [r0, y0] = jar[i - 1]!;
        return r0 + ((r1 - r0) * (y - y0)) / Math.max(1e-6, y1 - y0);
      }
    }
    return 0.16;
  };
  // The glass: its far side first, then its near side, so each shows through the other. It casts no shadow; its water does.
  const far = kit.lathe(jar, glass(kit, '#e3eff6', 0.12, BackSide), kit.group, 36);
  const near = kit.lathe(jar, glass(kit, '#e3eff6', 0.2, FrontSide), kit.group, 36);
  // The lip round its neck, a little less clear.
  const lip = kit.lathe([[0.15, 1.13], [0.205, 1.13], [0.215, 1.15], [0.215, 1.22], [0.205, 1.24], [0.15, 1.24], [0.15, 1.13]], glass(kit, '#c3d5e0', 0.5, FrontSide), kit.group, 36);
  far.renderOrder = 1;
  near.renderOrder = lip.renderOrder = 2;
  for (const m of [far, near, lip]) m.castShadow = m.receiveShadow = false;

  // Cold: ice on its rim (short icicles, clear of its shoulders), and frost down its shoulders all the way round.
  const ice = frost(kit, 0.215, 1.17);
  ice.scale.y = 0.55;
  const rime = new Group();
  rime.visible = false;
  kit.group.add(rime);
  const rimeMat = iceMat(kit);
  // (Along the shoulder's curve, just outside the glass.)
  const streak = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const u = 1 - t;
    const r = u * u * 0.36 + 2 * t * u * 0.38 + t * t * 0.16;
    const y = u * u * 0.68 + 2 * t * u * 0.92 + t * t * 1.0;
    const dr = 2 * u * (0.38 - 0.36) + 2 * t * (0.16 - 0.38);
    const dy = 2 * u * (0.92 - 0.68) + 2 * t * (1.0 - 0.92);
    const k = 0.022 / Math.hypot(dr, dy);
    return new Vector3(r + dy * k, y - dr * k, 0);
  });
  for (let i = 0; i < 6; i++) {
    const turn = new Group();
    turn.rotation.y = (i / 6) * Math.PI * 2 + 0.3;
    rime.add(turn);
    tube(kit, streak, 0.024, rimeMat, turn);
  }
  const steam = wisps(kit, 1.26);

  // The water: built again only when how much is left changes, or it turns to tea.
  let filled: Kit | null = null;
  let filledAs = '';
  let surface: Group | null = null;
  let drift: Group | null = null;
  return {
    group: kit.group,
    top: 1.24,
    half: 0.37,
    update(s, o, time, yaw): void {
      const share = Math.min(1, Math.max(0, s.urn.drinks / Math.max(1, s.critters[0]!.genome.world.urnDrinks)));
      const tea = o.state === 'tea';
      const key = share > 0 ? `${share.toFixed(3)}|${tea}` : 'empty';
      if (key !== filledAs) {
        filledAs = key;
        if (filled) {
          kit.group.remove(filled.group);
          filled.dispose();
        }
        filled = surface = drift = null;
        if (share > 0) {
          filled = new Kit();
          [surface, drift] = water(filled, share, tea, out);
          kit.group.add(filled.group);
        }
      }
      // A gentle ripple, and the tea leaves turning slowly on it.
      if (surface && drift) {
        surface.rotation.set(0.035 * Math.sin(time * 2), 0, 0.035 * Math.sin(time * 2 + 1));
        drift.rotation.y = time * 0.12;
      }
      const t = traitOf(s, o);
      steam.update(time, yaw, 8, t === HOT ? 30 : 0);
      ice.visible = rime.visible = t === COLD;
    },
    dispose(): void {
      filled?.dispose();
      kit.dispose();
    },
  };
}

/** The things in this file that are shapes, by kind. */
export const FOOD: Partial<Record<string, () => Thing3D>> = { food, bread, breadbox, fruit, leaf, flower, urn };
