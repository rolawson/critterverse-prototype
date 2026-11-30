// The Garden mock-up's animals and their homes (research/hearth-garden.md, section 3). Look only: nothing here is the
// game. Built with plants.ts's kit, in room units inside a group scaled by RU, one mesh per material, each kind built once
// and cloned after. Soft clay and vinyl-toy shapes, no outlines, whole all the way round, facing +z.

import { ConeGeometry, Group, Matrix4, ShapeGeometry, Shape, SphereGeometry, TorusGeometry } from 'three';
import type { BufferGeometry } from 'three';
import type { AnimalKind } from './layout.ts';
import { Parts, ball, bend, lathe, lumpy, mat, mul, petal, rand, smooth, tf, tube, turnY, vary, wrap } from './plants.ts';

const RIPE_TOMATO = '#f56f48';

// ---------- Goldfish and bowl ----------

/** A fin or tail drawn flat (x along, y up), then stood in the fish's middle plane, pointing back (-z). */
function fin(pts: [number, number][]): BufferGeometry {
  const s = new Shape();
  s.moveTo(pts[0]![0], pts[0]![1]);
  for (let i = 1; i + 1 < pts.length; i += 2) s.quadraticCurveTo(pts[i]![0], pts[i]![1], pts[i + 1]![0], pts[i + 1]![1]);
  const g = new ShapeGeometry(s, 4);
  g.rotateY(Math.PI / 2);
  return g;
}

/** A little round goldfish, about 2 long, its belly at the origin, nose toward +z. */
function goldfish(p: Parts, at: Matrix4): void {
  const body = mat('#f39a3a', 0.4);
  const fins = mat('#f8c47e', 0.6, { two: true });
  p.add(ball(1, 12, 8), body, mul(at, tf(0, 0.62, 0, 0, 0, 0, [0.55, 0.62, 0.85])));
  // Tail: a soft fan with a notch, out behind.
  p.add(fin([[0, 0], [0.5, 0.7], [1.0, 0.75], [0.7, 0], [1.0, -0.75], [0.5, -0.7], [0, 0]]), fins, mul(at, tf(0, 0.65, -0.7)));
  p.add(fin([[0, 0], [0.1, 0.45], [-0.45, 0.4], [-0.3, 0.1], [-0.6, 0]]), fins, mul(at, tf(0, 1.15, 0.0)));
  for (const s of [-1, 1]) {
    p.add(petal(0.45, 0.3), fins, mul(at, tf(s * 0.45, 0.4, 0.2, Math.PI / 2 + 0.5, 0, s * 0.6)));
    p.add(ball(0.12, 8, 6), mat('#2a2320', 0.3), mul(at, tf(s * 0.33, 0.8, 0.6)));
  }
}

/**
 * GF: the fishbowl's stump on its own, for the game's page (it moves with the bowl): bark round, a pale cut top, its foot
 * at the origin, `stand` high (the Hearth scenery's own stump, hearth.ts, with its colours).
 */
export function bowlStump(stand: number): Group {
  const p = new Parts();
  p.add(lathe(smooth([[0, -0.3], [4.2, -0.3], [3.9, 0.7], [3.5, 2], [3.4, stand - 0.6], [3.2, stand], [0, stand]], 12), 16), mat('#7a5a40', 0.95));
  p.add(lathe([[0, stand + 0.02], [3.1, stand + 0.02]], 20), mat('#d9b17c', 0.9, { two: true }));
  return wrap(p.group());
}

/** A glass bowl about 10 across: water, pebbles, and up to two goldfish. */
function fishbowl(n: number, water = true): Group {
  const p = new Parts();
  const glass = mat('#eaf4f7', 0.05, { two: true, clear: 0.22 });
  p.add(lathe(smooth([[0, 0], [2.6, 0], [3.7, 0.6], [4.8, 2.4], [5.0, 4.5], [4.6, 6.6], [3.8, 7.9], [3.45, 8.5]], 12), 16), glass);
  p.add(new TorusGeometry(3.5, 0.16, 5, 16), mat('#f4fafc', 0.1, { clear: 0.5 }), tf(0, 8.55, 0, Math.PI / 2));
  if (water) p.add(lathe(smooth([[0, 0.2], [2.5, 0.22], [3.5, 0.8], [4.6, 2.5], [4.8, 4.5], [4.5, 6.4]], 10).concat([[0, 6.4]]), 16), mat('#8fc6dc', 0.1, { clear: 0.32 }));
  const r = rand(3);
  const pebbles = ['#d8cbb5', '#9a8f84', '#c6a98a', '#6f6a66', '#e8e0d0'].map((c) => mat(c, 0.6));
  for (let i = 0; i < 13; i++) {
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * 3.0;
    const s = 0.35 + r() * 0.3;
    p.add(ball(1, 7, 4), pebbles[i % pebbles.length]!, tf(Math.cos(a) * d, 0.3 + s * 0.4, Math.sin(a) * d, 0, r() * 3, 0, [s, s * 0.6, s * 0.85]));
  }
  // Two fish: one a little left and turned, one a little right and higher.
  const spots: [number, number, number, number][] = [[-1.2, 2.2, 0.6, 0.9], [1.4, 3.6, -0.6, -2.2]];
  for (let i = 0; i < Math.min(2, Math.max(0, n)); i++) {
    const [x, y, z, a] = spots[i]!;
    goldfish(p, mul(tf(x, y, z), turnY(a)));
  }
  return p.group();
}

// ---------- Shuffle bug ----------

// GF (Rob, 11/29): a clear mid blue body, gold antennae and teal legs. The shell is darker than the antennae and the
// legs lighter than it, so the three read apart in grey and under red-green too (lightness, not hue alone).
const SHELL = '#3d78c6';
const SHELL_DEEP = '#24467e';
const LEGS = '#3fb2a6';
const FEELERS = '#e2b23c';

/** The shell: a dome with a soft raised ridge down its back, and the deep blue rim of its underside (both looks share it). */
function bugShell(p: Parts, y: number, squat = 1): void {
  const shell = mat(SHELL, 0.35);
  const deep = mat(SHELL_DEEP, 0.6);
  p.add(new SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), shell, tf(0, y, -0.1, 0, 0, 0, [1.6, 1.65 * squat, 1.8]));
  const ridge: [number, number, number][] = [];
  for (let i = 0; i <= 8; i++) {
    const t = -Math.PI / 2 + (i / 8) * Math.PI * 0.92;
    ridge.push([0, y + Math.cos(t) * 1.65 * squat, -0.1 - Math.sin(t) * 1.8]);
  }
  p.add(tube(ridge, 0.1, 0.1, 5, 16), shell);
  p.add(ball(1, 12, 6), deep, tf(0, y + 0.02, -0.1, 0, 0, 0, [1.5, 0.45, 1.7]));
}

/** A fat round blue beetle about 4 long: a domed shell, six stubby teal legs, two short gold feelers. */
function shufflebug(carrying: boolean, droop = false): Group {
  const p = new Parts();
  const deep = mat(SHELL_DEEP, 0.6);
  const legs = mat(LEGS, 0.55);
  const feelers = mat(FEELERS, 0.4);
  bugShell(p, 0.6);
  // Head, with big pale eyes and dark pupils; two short feelers with round tips.
  p.add(ball(0.75, 10, 8), deep, tf(0, 0.95, 1.7));
  for (const s of [-1, 1]) {
    p.add(ball(0.24, 8, 6), mat('#f2efe6', 0.4), tf(s * 0.36, 1.18, 2.25));
    p.add(ball(0.13, 6, 4), mat('#1c1a18', 0.3), tf(s * 0.38, 1.2, 2.43));
    // (GF step C: low on life force, they droop: out over its face and hanging down, tips below its eyes.)
    const tip: [number, number, number] = droop ? [s * 0.85, 0.95, 2.75] : [s * 0.75, 2.5, 2.8];
    p.add(tube(droop ? [[s * 0.25, 1.55, 1.9], [s * 0.6, 1.75, 2.35], tip] : [[s * 0.25, 1.55, 1.9], [s * 0.55, 2.2, 2.3], tip], 0.07, 0.06, 4), feelers);
    p.add(ball(0.15, 6, 4), feelers, tf(...tip));
    // Six stubby legs.
    for (const z of [-1.0, 0.1, 1.1]) {
      p.add(tube([[s * 1.15, 0.65, z], [s * 1.6, 0.45, z * 1.1], [s * 1.8, 0.18, z * 1.15]], 0.2, 0.18, 5), legs);
      p.add(ball(0.24, 6, 4), legs, tf(s * 1.8, 0.18, z * 1.15));
    }
  }
  if (carrying) {
    // A small fallen tomato held up over its back, front legs reaching to it.
    p.add(ball(1, 12, 8), mat(RIPE_TOMATO, 0.3), tf(0, 3.05, 0.2, 0, 0, 0, [0.95, 0.8, 0.95]));
    p.add(lathe([[0.3, 0], [0.15, 0.15], [0, 0.18]], 6), mat('#477236', 0.8), tf(0, 3.8, 0.2));
  }
  return p.group();
}

/** GF step C: the shuffle bug low on life force: the same bug, its feelers drooping (shape, not colour). */
export function droopyBug(): Group {
  return wrap(shufflebug(false, true));
}

/**
 * GF: the shuffle bug playing rock: only its shell, domed a little higher and sat right down on the ground, its rim
 * tucked under. Head, legs and feelers drawn in, so nothing shows but a smooth blue stone.
 */
export function bugRock(): Group {
  const p = new Parts();
  bugShell(p, 0.25, 1.12);
  return wrap(p.group());
}

/** GF: the head peeking out from under the rock's front rim: the deep blue head, its eyes, the gold feelers' tips. */
export function bugPeek(): Group {
  const p = new Parts();
  p.add(ball(0.6, 10, 8), mat(SHELL_DEEP, 0.6), tf(0, 0.45, 0));
  for (const s of [-1, 1]) {
    p.add(ball(0.2, 8, 6), mat('#f2efe6', 0.4), tf(s * 0.3, 0.62, 0.42));
    p.add(ball(0.11, 6, 4), mat('#1c1a18', 0.3), tf(s * 0.32, 0.64, 0.58));
    p.add(ball(0.13, 6, 4), mat(FEELERS, 0.4), tf(s * 0.3, 1.0, 0.25));
  }
  return wrap(p.group());
}

/** An earth mound about 14 across and 6 high, a hole in its front slope. */
function mound(): Group {
  const p = new Parts();
  const earth = mat('#8c6648', 1);
  p.add(lumpy(lathe(smooth([[7.2, 0], [7.0, 0.6], [6.2, 2.4], [4.5, 4.6], [2.0, 5.8], [0, 6.0]], 10), 18), 0.25, 1.1), earth);
  // The hole: a dark hollow facing out and up, with a raised lip.
  const slope = mul(tf(0, 3.4, 5.45), tf(0, 0, 0, 0.92));
  p.add(ball(1, 12, 6), mat('#2a1c13', 1), mul(slope, tf(0, 0.05, 0, 0, 0, 0, [1.2, 0.3, 1.0])));
  p.add(new TorusGeometry(1.15, 0.38, 6, 14), mat('#9c7656', 1), mul(slope, tf(0, 0.12, 0, Math.PI / 2, 0, 0, [1, 0.85, 1])));
  const r = rand(5);
  for (let i = 0; i < 10; i++) {
    const a = r() * Math.PI * 2;
    const d = 7.2 + r() * 1.6;
    const s = 0.3 + r() * 0.35;
    p.add(ball(1, 6, 4), earth, tf(Math.cos(a) * d, s * 0.4, Math.sin(a) * d, 0, 0, 0, [s, s * 0.7, s]));
  }
  return p.group();
}

/** A shuffle bug's egg, about 2 tall: pale and smooth, with a few teal spots. */
function bugegg(): Group {
  const p = new Parts();
  const egg = bend(ball(1, 12, 9), (q) => q.set(q.x * (1 - 0.12 * q.y), q.y, q.z * (1 - 0.12 * q.y)));
  p.add(egg, mat('#e2efe6', 0.35), tf(0, 1.0, 0, 0, 0, 0, [0.75, 1.0, 0.75]));
  const spots: [number, number][] = [[0.3, 0.5], [2.0, 0.2], [3.4, 0.7], [4.6, -0.1], [5.6, 0.45]];
  for (const [a, h] of spots) {
    const y = 1.0 + h;
    const rr = 0.72 * Math.sqrt(Math.max(0, 1 - h * h)) * (1 - 0.12 * h);
    p.add(ball(0.13, 6, 4), mat('#5aa9a3', 0.5), tf(Math.cos(a) * rr, y, Math.sin(a) * rr, 0, -a, 0, [0.5, 1, 1]));
  }
  return p.group();
}

// ---------- Bee and hive ----------

/**
 * A spotted bee, about 2.5 (bigger than life so it reads): a round fuzzy golden body with dark spots (never stripes), clear
 * wings. HT: `split` puts the wings in their own group, named 'wings', its origin where they join the back (1.85 up), so
 * the page can flutter them (beeWings in ht-shapes.ts); unsplit, it is one shape as before.
 */
function bee(split = false): Group {
  const p = new Parts();
  const w = split ? new Parts() : p;
  const WY = split ? 1.85 : 0;
  const dark = mat('#3a2a1c', 0.8);
  p.add(lumpy(ball(1, 14, 10), 0.035, 18), mat('#f1c344', 1), tf(0, 1.0, 0, 0, 0, 0, [1.0, 0.95, 1.15]));
  const spots: [number, number][] = [[0.6, 0.5], [2.0, 0.65], [-0.9, 0.55], [Math.PI / 2, 0.95], [2.6, 0.25], [-2.3, 0.35]];
  for (const [a, up] of spots) {
    const c = Math.cos(up);
    p.add(ball(0.3, 8, 6), dark, tf(Math.sin(a) * c * 0.92, 1.0 + Math.sin(up) * 0.88, Math.cos(a) * c * 1.06 - 0.15, 0, 0, 0, [1, 0.8, 1]));
  }
  p.add(ball(0.55, 10, 8), dark, tf(0, 1.15, 1.25));
  for (const s of [-1, 1]) {
    p.add(ball(0.14, 6, 4), mat('#f4efe2', 0.3), tf(s * 0.25, 1.3, 1.7));
    p.add(tube([[s * 0.15, 1.55, 1.45], [s * 0.35, 2.05, 1.75], [s * 0.5, 2.2, 2.05]], 0.05, 0.04, 4), dark);
    p.add(ball(0.09, 6, 4), dark, tf(s * 0.5, 2.2, 2.05));
    // Wings: small clear ovals lifted off its back.
    w.add(petal(1.5, 1.0, 0.05), mat('#f3f8fb', 0.2, { two: true, clear: 0.45 }), mul(tf(s * 0.3, 1.85 - WY, -0.1), tf(0, 0, 0, -0.4, 0, -s * 0.9)));
  }
  p.add(new ConeGeometry(0.12, 0.35, 6), dark, tf(0, 0.9, -1.2, -Math.PI / 2));
  const g = p.group();
  if (split) {
    const wings = w.group();
    wings.name = 'wings';
    wings.position.y = WY;
    g.add(wings);
  }
  return g;
}

/** A rounded straw hive, about 10 tall, on a three-legged stool 7 high (the stool is part of the shape). */
function hive(): Group {
  const p = new Parts();
  const straw = mat('#d8b46c', 0.95);
  const wood = mat('#8b6a4b', 0.8);
  const prof: [number, number][] = [];
  for (let i = 0; i <= 32; i++) {
    const y = (i / 32) * 10;
    const dome = 4.8 * Math.sqrt(Math.max(0, 1 - (y / 10) ** 2.2));
    // Soft coils of straw.
    const coil = 0.18 * Math.abs(Math.sin((Math.PI * y) / 1.7)) * (dome > 0.5 ? 1 : 0);
    prof.push([dome + coil, y]);
  }
  p.add(lathe(prof, 18), straw, tf(0, 7, 0));
  p.add(ball(1, 10, 6), mat('#2b1e14', 1), tf(0, 7.7, 4.65, 0, 0, 0, [0.9, 0.65, 0.4]));
  // The stool: a round seat and three splayed legs.
  p.add(lathe([[0, 6.1], [5.5, 6.1], [5.7, 6.5], [5.5, 7.0], [0, 7.0]], 18), wood);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    p.add(tube([[Math.cos(a) * 3.2, 6.2, Math.sin(a) * 3.2], [Math.cos(a) * 4.6, 0.2, Math.sin(a) * 4.6]], 0.5, 0.42, 7), wood);
    p.add(ball(0.42, 7, 4), wood, tf(Math.cos(a) * 4.6, 0.2, Math.sin(a) * 4.6));
  }
  return p.group();
}

// ---------- Humming warb and nest ----------

/**
 * A small golden bird, about 4, hovering: a long thin beak and quick, blurred wings. HT: `split` puts the blurred wings in
 * their own group, 'wings', its origin at the shoulders (1.9 up), so the page can make the blur shimmer (warbWings in
 * ht-shapes.ts).
 */
function warb(split = false): Group {
  const p = new Parts();
  const w = split ? new Parts() : p;
  const WY = split ? 1.9 : 0;
  const gold = mat('#e9b83c', 0.55);
  p.add(ball(1, 12, 9), gold, tf(0, 1.5, 0, -0.25, 0, 0, [0.85, 0.85, 1.25]));
  p.add(ball(1, 10, 7), mat('#f6dc8e', 0.6), tf(0, 1.25, 0.25, -0.25, 0, 0, [0.62, 0.62, 0.95]));
  p.add(ball(0.7, 12, 8), gold, tf(0, 2.35, 1.0));
  p.add(new ConeGeometry(0.1, 1.9, 6), mat('#4a3a2a', 0.6), tf(0, 2.3, 2.55, Math.PI / 2));
  const blur = mat('#f3d27a', 0.5, { two: true, clear: 0.6 });
  for (const s of [-1, 1]) {
    p.add(ball(0.12, 6, 4), mat('#2a2320', 0.3), tf(s * 0.48, 2.5, 1.35));
    // Wings beating too fast to see: two soft see-through fans lifted high.
    w.add(petal(1.8, 1.0, 0.1), blur, mul(tf(s * 0.55, 1.95 - WY, 0.1), tf(0, 0, 0, -0.35, 0, -s * 0.55)));
    w.add(petal(1.5, 0.85, 0.1), blur, mul(tf(s * 0.55, 1.85 - WY, 0.0), tf(0, 0, 0, -0.35, 0, -s * 1.15)));
  }
  p.add(petal(1.4, 0.9, 0.1), mat('#c99a32', 0.6, { two: true }), mul(tf(0, 1.1, -1.0), tf(0, 0, 0, -2.3)));
  const g = p.group();
  if (split) {
    const wings = w.group();
    wings.name = 'wings';
    wings.position.y = WY;
    g.add(wings);
  }
  return g;
}

/** A woven nest about 6 across, with pale eggs in it: two unless `eggs` says (HT: 0 to 3). */
function nest(eggs = 2): Group {
  const p = new Parts();
  const twig = mat('#9a7550', 1);
  const twigLight = mat('#b8936a', 1);
  const twigDark = mat('#76583a', 1);
  p.add(lumpy(lathe(smooth([[0.3, 0], [1.8, 0.05], [2.7, 0.6], [3.0, 1.4], [2.9, 2.0], [2.4, 2.2], [2.0, 1.9], [1.3, 1.3], [0, 1.05]], 14), 16), 0.08, 4), twig);
  const r = rand(11);
  for (let i = 0; i < 12; i++) {
    const a0 = r() * Math.PI * 2;
    const span = 1.2 + r() * 1.0;
    const y0 = 0.5 + r() * 1.5;
    const tilt = (r() - 0.5) * 0.8;
    const pts: [number, number, number][] = [];
    for (let j = 0; j <= 5; j++) {
      const a = a0 + (j / 5) * span;
      const y = Math.min(2.15, Math.max(0.3, y0 + tilt * (j - 2.5)));
      const rr = y < 1.4 ? 1.9 + (y / 1.4) * 1.1 : 3.0 - (y - 1.4) * 0.5;
      pts.push([Math.cos(a) * (rr + 0.08), y, Math.sin(a) * (rr + 0.08)]);
    }
    p.add(tube(pts, 0.11, 0.09, 4, 12), i % 2 ? twigLight : twigDark);
  }
  const egg = bend(ball(1, 10, 8), (q) => q.set(q.x * (1 - 0.1 * q.y), q.y, q.z * (1 - 0.1 * q.y)));
  // (Two lie as they always have; a third tucks in at the front; one alone lies in the middle.)
  const spots = eggs === 1 ? [tf(0, 1.5, 0, 0.3, 0, 1.2, [0.55, 0.75, 0.55])] : [
    tf(-0.55, 1.55, 0.1, 0.3, 0, 1.2, [0.55, 0.75, 0.55]),
    tf(0.6, 1.5, -0.2, -0.2, 0.5, -1.3, [0.55, 0.75, 0.55]),
    tf(0.1, 1.5, 0.85, 1.2, 0.2, 0.2, [0.55, 0.75, 0.55]),
  ].slice(0, Math.max(0, Math.min(3, eggs)));
  for (const at of spots) p.add(egg, mat('#e9efe8', 0.3), at);
  return p.group();
}

// ---------- Animals, cached ----------

const pool = new Map<string, Group>();

function build(kind: AnimalKind, fish: number, carrying: boolean, eggs = 2): Group {
  switch (kind) {
    case 'goldfish': {
      const p = new Parts();
      goldfish(p, new Matrix4());
      return p.group();
    }
    case 'fishbowl':
      return fishbowl(fish);
    case 'shufflebug':
      return shufflebug(carrying);
    case 'mound':
      return mound();
    case 'bugegg':
      return bugegg();
    case 'bee':
      return bee();
    case 'hive':
      return hive();
    case 'warb':
      return warb();
    case 'nest':
      return nest(eggs);
  }
}

/** An animal or its home, its foot (or base) at the group's origin, facing +z. Options: how many fish in the bowl, what a bug carries. */
export function animal(kind: AnimalKind, opts: { fish?: number; carrying?: boolean; seed?: number; eggs?: number } = {}): Group {
  const fish = kind === 'fishbowl' ? Math.min(2, Math.max(0, Math.round(opts.fish ?? 0))) : 0;
  const carrying = kind === 'shufflebug' && !!opts.carrying;
  // (HT: a nest's eggs, 0 to 3; two unless asked, as it always was.)
  const eggs = kind === 'nest' ? Math.min(3, Math.max(0, Math.round(opts.eggs ?? 2))) : 2;
  const key = `${kind}/${fish}/${carrying ? 1 : 0}${eggs === 2 ? '' : `/e${eggs}`}`;
  let base = pool.get(key);
  if (!base) {
    base = wrap(build(kind, fish, carrying, eggs));
    pool.set(key, base);
  }
  // (Only living things vary a little in size; the caller turns them.)
  const lives = kind === 'shufflebug' || kind === 'bee' || kind === 'warb' || kind === 'goldfish';
  return vary(base, opts.seed ?? 0, 0, lives ? 0.06 : 0);
}

// ---------- The game's own (GA, GB: the 3D page) ----------

/** The bowl's inside, as the water fills it: how wide it is at a height (room units over its foot), for the page's water. */
export const BOWL_INSIDE: readonly [number, number][] = smooth([[0, 0.2], [2.5, 0.22], [3.5, 0.8], [4.6, 2.5], [4.8, 4.5], [4.5, 6.4], [3.6, 7.8]], 12);

/** The fishbowl with no water and no fish (GB, the game: the page draws its water at its level and the fish where the rules have them). */
export function emptyBowl(): Group {
  return wrap(fishbowl(0, false));
}

/** The shuffle bugs' mound pushed flat (GB): a low spread of loose earth, its hole gone. */
export function flatMound(): Group {
  const p = new Parts();
  const earth = mat('#8c6648', 1);
  p.add(lumpy(lathe(smooth([[8.4, 0], [8.0, 0.4], [6.0, 1.0], [3.0, 1.3], [0, 1.35]], 8), 18), 0.3, 1.3, 2), earth);
  const r = rand(9);
  for (let i = 0; i < 14; i++) {
    const a = r() * Math.PI * 2;
    const d = 6 + r() * 4;
    const s = 0.35 + r() * 0.4;
    p.add(ball(1, 6, 4), earth, tf(Math.cos(a) * d, s * 0.35, Math.sin(a) * d, 0, 0, 0, [s, s * 0.6, s]));
  }
  return wrap(p.group());
}

/** A goldfish's eggs (GB): a few small clear amber beads, stuck together, each with a dark dot. About 1.4 across. */
export function fishEgg(): Group {
  const p = new Parts();
  const bead = mat('#f6d7a4', 0.25);
  const dot = mat('#3a2a1c', 0.5);
  const at: [number, number, number][] = [[0, 0.4, 0], [0.62, 0.4, 0.2], [-0.3, 0.4, 0.55], [0.2, 0.85, 0.25]];
  for (const [x, y, z] of at) {
    p.add(ball(0.4, 10, 8), bead, tf(x, y, z));
    p.add(ball(0.1, 6, 4), dot, tf(x + 0.12, y + 0.08, z + 0.3));
  }
  return wrap(p.group());
}

/** A fallen thing a shuffle bug carries over its back (GB): a tomato, or a seed. Its middle at the origin. */
export function carried(kind: 'tomato' | 'seed'): Group {
  const p = new Parts();
  if (kind === 'tomato') {
    p.add(ball(1, 12, 8), mat(RIPE_TOMATO, 0.3), tf(0, 0, 0, 0, 0, 0, [0.95, 0.8, 0.95]));
    p.add(lathe([[0.3, 0], [0.15, 0.15], [0, 0.18]], 6), mat('#477236', 0.8), tf(0, 0.75, 0));
  } else p.add(ball(0.6, 8, 6), mat('#4a3324', 0.8), tf(0, 0, 0, 0, 0, 0, [0.8, 0.5, 1.3]));
  return wrap(p.group());
}

/** HT: the bee and the warb with their wings in a group of their own, 'wings', for flight (ht-shapes.ts beeWings, warbWings). */
export function flier(kind: 'bee' | 'warb', seed = 0): Group {
  const key = `${kind}/split`;
  let base = pool.get(key);
  if (!base) {
    base = wrap(kind === 'bee' ? bee(true) : warb(true));
    pool.set(key, base);
  }
  return vary(base, seed, 0, 0.06);
}
