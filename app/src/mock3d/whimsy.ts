// The Hearth mock-up's whimsy (research/hearth-garden.md, section 12a): a slide, bouncing mushroom stools, jar lanterns,
// a gong, a pulley basket, a root-cellar hatch and a rain barrel. Look only: nothing here is the game. Built with
// plants.ts's kit: room units (a critter is about 12 tall) inside a child group scaled by RU, each shape's parts merged
// into one mesh per material, built once and handed out as clones. Each shape's foot or base is at its group's origin
// and it faces +z, unless its line says otherwise.
//
// Soft matte clay, no outlines, no comic marks. Things read by lightness, not colour alone: bronze and copper against
// dark wood, pale spots on a dark cap, a dark opening under a pale hatch.

import { Color, CylinderGeometry, ExtrudeGeometry, Group, Matrix4, MeshStandardMaterial, Quaternion, Shape, TorusGeometry, Vector3 } from 'three';
import { Parts, ball, lathe, mat, mul, rand, smooth, tf, tube, turnX, vary, wrap } from './plants.ts';
import { nightHooks } from './space.ts';

// ---------- Colours (lightness first) ----------

const WOOD_DARK = '#5e4330'; // rough posts and frames
const WOOD_POLISH = '#b07c4c'; // polished wood (the barrel's staves)
const WOOD_PALE = '#c79e70'; // the hatch's planks, the pulley wheel
const BRONZE = '#c4924a';
const COPPER = '#b9824f';
const IRON = '#34302d';
const ROPE = '#d2b98c';
const CLOTH = '#ece2cf';
const CAP = '#8e5236';
const PALE = '#f2eadb';
const WATER = '#8aa6b3';
const DARK = '#1d1815';
const MIST = '#e9f0f3';

const cache = new Map<string, Group>();
function once(key: string, build: () => Group): Group {
  let g = cache.get(key);
  if (!g) {
    g = wrap(build());
    cache.set(key, g);
  }
  return vary(g, 0, 0, 0);
}

/** A matrix that stands +y along `dir`, at `pos`, sized s. */
function along(pos: Vector3, dir: Vector3, s: number | [number, number, number] = 1): Matrix4 {
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.clone().normalize());
  const sc = typeof s === 'number' ? new Vector3(s, s, s) : new Vector3(...s);
  return new Matrix4().compose(pos, q, sc);
}

/** A bouncing mushroom stool (about 6 high). */
export function mushroomStool(seed = 0): Group {
  return once(`stool/${seed % 8}`, () => buildStool(seed % 8));
}

function buildStool(seed: number): Group {
  const p = new Parts();
  const r = rand(seed + 11);
  const pale = mat(PALE, 0.8, { two: true });
  const cap = mat(CAP, 0.7);
  const wide = 5 + (r() - 0.5) * 0.8;
  const tall = 6 + (r() - 0.5) * 0.6;
  const stemTop = tall * 0.5;
  // A squat stem with a soft waist and a rolled ring, so it looks springy.
  p.add(lathe(smooth([[0, 0], [1.9, 0.05], [2.05, 0.5], [1.5, stemTop * 0.45], [1.45, stemTop * 0.7], [1.75, stemTop], [0, stemTop + 0.2]], 12), 12), pale);
  p.add(new TorusGeometry(1.55, 0.22, 5, 14), pale, tf(0, stemTop * 0.52, 0, Math.PI / 2));
  // The gills underneath, a pale ring facing down.
  p.add(lathe([[wide * 0.92, stemTop + 0.15], [wide * 0.55, stemTop + 0.05], [1.4, stemTop + 0.1]], 16), pale);
  // The wide soft cap.
  const prof = smooth([[0, stemTop + 0.2], [wide * 0.6, stemTop + 0.1], [wide, stemTop + 0.35], [wide * 0.98, stemTop + 1.1], [wide * 0.72, tall - 0.55], [wide * 0.35, tall - 0.05], [0, tall]], 14);
  p.add(lathe(prof, 16), cap, tf(0, 0, 0, (r() - 0.5) * 0.08, 0, (r() - 0.5) * 0.08));
  // Pale dots of different sizes, sat on the cap's top.
  const top = prof.slice(6);
  const count = 7 + Math.floor(r() * 4);
  for (let i = 0; i < count; i++) {
    const k = Math.min(top.length - 2, Math.floor(r() * (top.length - 2)));
    const [pr, py] = top[k]!;
    const [qr, qy] = top[k + 1]!;
    const th = r() * Math.PI * 2;
    const at = new Vector3(pr * Math.cos(th), py, pr * Math.sin(th));
    // (The cap's outward normal there: its profile's slope, turned a quarter.)
    const nrm = new Vector3(-(qy - py) * Math.cos(th), qr - pr, -(qy - py) * Math.sin(th)).normalize();
    if (nrm.y < 0) nrm.negate();
    const s = 0.35 + r() * 0.5;
    p.add(ball(1, 8, 5), pale, along(at, nrm, [s, 0.3, s]));
  }
  if (r() > 0.5) p.add(ball(0.32, 7, 4), pale, tf(0, tall - 0.02, 0, 0, 0, 0, [1, 0.35, 1]));
  // (HT: where a critter sits, the cap's top, for ht-shapes.ts stoolSeat.)
  const g = p.group();
  g.userData.seat = tall;
  return g;
}

// ---------- Jar lanterns ----------

// The jars' glow: their own materials, shared by every jar, so one night hook lights them all.
const glow = new MeshStandardMaterial({ color: '#fff1c2', emissive: new Color('#ffc865'), emissiveIntensity: 0.25, roughness: 0.5 });
const haze = new MeshStandardMaterial({ color: '#000000', emissive: new Color('#ffbe5c'), emissiveIntensity: 1, roughness: 1, transparent: true, opacity: 0.0, depthWrite: false });
const glass = new MeshStandardMaterial({ color: '#dfe9ea', roughness: 0.12, transparent: true, opacity: 0.32, depthWrite: false, emissive: new Color('#ffcf80'), emissiveIntensity: 0 });
nightHooks.push((night) => {
  glow.emissiveIntensity = night ? 3.2 : 0.25;
  haze.opacity = night ? 0.45 : 0.0;
  haze.visible = night;
  glass.emissiveIntensity = night ? 0.8 : 0;
});

/** A jar lantern: the origin is where it hangs from; the jar hangs about 4 below. Glows at night (it adds its own night hook). */
export function jarLantern(seed = 0): Group {
  return once(`jar/${seed % 4}`, () => buildJar(seed % 4));
}

function buildJar(seed: number): Group {
  const p = new Parts();
  const r = rand(seed + 23);
  const metal = mat(IRON, 0.5);
  // The cord, then the wire handle over the jar's neck.
  p.add(tube([[0, 0, 0], [0.05, -0.7, 0], [0, -1.35, 0]], 0.09, 0.09, 5, 3), metal);
  p.add(tube([[-1.3, -2.75, 0], [-1.0, -1.85, 0], [0, -1.35, 0], [1.0, -1.85, 0], [1.3, -2.75, 0]], 0.08, 0.08, 5, 10), metal);
  // The jar, with a band round its neck and a rolled lid.
  p.add(lathe(smooth([[0, -6.1], [1.25, -6.05], [1.65, -5.6], [1.75, -4.4], [1.6, -3.4], [1.2, -3.0], [1.25, -2.85]], 10), 12), glass);
  p.add(new TorusGeometry(1.3, 0.16, 5, 14), metal, tf(0, -2.85, 0, Math.PI / 2));
  p.add(lathe([[0, -2.8], [1.25, -2.8], [1.35, -2.6], [1.0, -2.45], [0, -2.4]], 12), metal);
  // A soft glow in the middle (seen at night) and a few tiny lights like fireflies.
  p.add(ball(1.3, 10, 7), haze, tf(0, -4.4, 0, 0, 0, 0, [1, 1.15, 1]));
  const flies = 4 + Math.floor(r() * 3);
  for (let i = 0; i < flies; i++) {
    const a = r() * Math.PI * 2;
    const rr = 0.3 + r() * 0.9;
    p.add(ball(0.21, 7, 5), glow, tf(Math.cos(a) * rr, -5.4 + r() * 2.1, Math.sin(a) * rr, 0, a, 0, [1.3, 1, 1]));
  }
  return p.group();
}

// ---------- The gong ----------

/** A gong in a little wooden frame (about 14 high). */
export function gong(): Group {
  return once('gong', buildGong);
}

/** The gong's frame's top beam, and the height of the disc's middle (room units). */
export const GONG_BEAM = 13.2;
export const GONG_DISC_Y = 7.0;

function buildGong(): Group {
  const g = new Group();
  g.add(buildGongFrame(), buildGongDisc());
  return g;
}

/** The gong's A-frame, its cords and the padded striker leaning on it: what stays still when it is rung. */
function buildGongFrame(): Group {
  const p = new Parts();
  const wood = mat(WOOD_DARK, 0.92);
  const cloth = mat(CLOTH, 0.95);
  const beam = GONG_BEAM;
  // The A-frame: two splayed legs each side, a crossbeam on top, a low brace.
  for (const side of [-1, 1]) {
    const x = side * 6.2;
    for (const f of [-1, 1]) p.add(tube([[x + side * 0.4, 0, f * 2.6], [x + side * 0.15, beam * 0.5, f * 1.3], [x, beam + 0.4, 0]], 0.5, 0.38, 6, 4), wood);
    p.add(tube([[x + side * 0.3, 3, -1.9], [x + side * 0.3, 2.9, 1.9]], 0.3, 0.3, 5, 2), wood);
  }
  p.add(tube([[-7.2, beam, 0], [0, beam + 0.15, 0], [7.2, beam, 0]], 0.5, 0.5, 6, 4), wood);
  // The padded striker, leaning on the gong's lower edge.
  const foot = new Vector3(3.2, 0, 4.2);
  const head = new Vector3(2.5, 3.6, 1.6);
  p.add(tube([[foot.x, foot.y, foot.z], [head.x, head.y, head.z]], 0.25, 0.22, 5, 3), wood);
  p.add(ball(0.85, 10, 7), cloth, along(head.clone().add(new Vector3(-0.15, 0.55, -0.35)), head.clone().sub(foot), [1, 1.2, 1]));
  return p.group();
}

/** The disc and its two cords, hanging from the beam: what swings when it is rung. */
function buildGongDisc(): Group {
  const p = new Parts();
  const wood = mat(WOOD_DARK, 0.92);
  const bronze = mat(BRONZE, 0.38);
  const beam = GONG_BEAM;
  const cy = GONG_DISC_Y;
  const R = 4.4;
  for (const side of [-1, 1]) p.add(tube([[side * 1.6, beam - 0.3, 0], [side * 1.9, cy + R * 0.92, 0]], 0.1, 0.1, 4, 2), wood);
  // The gong: a round dish with a turned-back rim and a raised centre boss, facing +z.
  const prof: [number, number][] = [[0, -0.15], [3.9, -0.12], [R, 0.0], [R + 0.1, 0.45], [R - 0.3, 0.52], [R - 0.5, 0.24], [1.8, 0.24], [1.35, 0.45], [0.95, 0.85], [0.4, 1.05], [0, 1.08]];
  p.add(lathe(prof, 22), bronze, mul(tf(0, cy, 0), turnX(Math.PI / 2)));
  return p.group();
}

/** GF step B: the gong for the game's page, in two: the still frame and the disc that swings (both in room units, scaled). */
export function gongPieces(): { frame: Group; disc: Group } {
  return { frame: once('gong/frame', buildGongFrame), disc: once('gong/disc', buildGongDisc) };
}

// ---------- The pulley ----------

/** A pulley: a post `high` tall with a wheel at the top and a rope down to a basket hanging at about half height. */
export function pulley(high: number): Group {
  return once(`pulley/${high}`, () => buildPulley(high));
}

function buildPulley(high: number): Group {
  const p = new Parts();
  const wood = mat(WOOD_DARK, 0.92);
  const wheelWood = mat(WOOD_PALE, 0.7);
  const rope = mat(ROPE, 0.95);
  // A rough post, a little crooked, with a crosspiece out toward +z and a brace under it.
  p.add(tube([[0, 0, 0], [0.3, high * 0.35, 0.1], [-0.2, high * 0.7, -0.1], [0, high, 0]], 0.9, 0.7, 7, 8), wood);
  p.add(ball(1.1, 7, 4), wood, tf(0, 0.2, 0, 0, 0, 0, [1, 0.45, 1]));
  const armY = high - 1.2;
  const arm = 6;
  p.add(tube([[0, armY, -0.6], [0, armY + 0.2, arm * 0.5], [0, armY, arm + 0.6]], 0.5, 0.45, 6, 4), wood);
  p.add(tube([[0, armY - 4, 0.4], [0, armY - 0.3, arm * 0.6]], 0.35, 0.35, 5, 2), wood);
  // The wheel, hanging under the arm's end, turning in the y-z plane.
  const wz = arm;
  const wy = armY - 1.9;
  const wr = 1.5;
  for (const side of [-1, 1]) p.add(tube([[side * 0.55, armY, wz], [side * 0.55, wy, wz]], 0.16, 0.16, 4, 2), wood);
  p.add(new TorusGeometry(wr, 0.35, 6, 16), wheelWood, mul(tf(0, wy, wz), tf(0, 0, 0, 0, Math.PI / 2)));
  p.add(new CylinderGeometry(0.45, 0.45, 1.3, 8), wheelWood, tf(0, wy, wz, 0, 0, Math.PI / 2));
  for (let i = 0; i < 3; i++) p.add(new CylinderGeometry(0.14, 0.14, wr * 2, 5), wheelWood, mul(tf(0, wy, wz), tf(0, 0, 0, (i * Math.PI) / 3)));
  // The rope over the wheel: the front fall to the basket, the back fall tied off on the post.
  const by = high * 0.5;
  const bz = wz + wr;
  const over: [number, number, number][] = [];
  for (let i = 0; i <= 6; i++) {
    const a = Math.PI - (i / 6) * Math.PI;
    over.push([0, wy + Math.sin(a) * (wr + 0.3), wz + Math.cos(a) * (wr + 0.3)]);
  }
  p.add(tube(over, 0.14, 0.14, 4, 8), rope);
  p.add(tube([[0, wy, wz + wr + 0.3], [0, by + 3.4, bz + 0.3]], 0.14, 0.14, 4, 2), rope);
  p.add(tube([[0, wy, wz - wr - 0.3], [0, high * 0.32, 1.1]], 0.14, 0.14, 4, 2), rope);
  p.add(new TorusGeometry(0.95, 0.22, 4, 10), rope, tf(0, high * 0.32, 0, Math.PI / 2));
  // The woven basket: a round body with raised bands for the weave, a rolled rim and a handle.
  const cz = bz + 0.3;
  const base = by - 2.2;
  p.add(lathe(smooth([[0, base], [1.9, base + 0.05], [2.5, base + 1.2], [2.75, base + 2.8], [2.5, base + 2.9], [2.2, base + 1.4], [0, base + 0.45]], 10), 12), rope, tf(0, 0, cz));
  for (const k of [0.75, 1.55, 2.25]) p.add(new TorusGeometry(2.15 + k * 0.22, 0.13, 4, 14), rope, tf(0, base + k, cz, Math.PI / 2));
  p.add(new TorusGeometry(2.7, 0.22, 5, 16), rope, tf(0, base + 2.85, cz, Math.PI / 2));
  p.add(new TorusGeometry(2.55, 0.17, 4, 12, Math.PI), rope, tf(0, base + 2.85, cz));
  return p.group();
}

// ---------- The cellar hatch ----------

/** A round root-cellar hatch flush with the floor, a ring handle, propped a little open. */
export function cellarHatch(): Group {
  return once('cellar', buildHatch);
}

function buildHatch(): Group {
  const p = new Parts();
  const wood = mat(WOOD_PALE, 0.88);
  const dark = mat(DARK, 0.6, { two: true });
  const mist = mat(MIST, 0.95, { clear: 0.3 });
  const R = 5;
  // The dark opening: a shallow well going down, and its floor, then a low wooden frame round it at the floor.
  p.add(new CylinderGeometry(R - 0.1, R - 0.4, 3, 20, 1, true), dark, tf(0, -1.45, 0));
  p.add(new CylinderGeometry(R - 0.4, R - 0.4, 0.1, 20), dark, tf(0, -2.9, 0));
  // (And a dark disc just above the floor, so it reads as a hole even where the floor isn't cut away.)
  p.add(new CylinderGeometry(R - 0.05, R - 0.05, 0.04, 20), dark, tf(0, 0.03, 0));
  p.add(new TorusGeometry(R + 0.1, 0.42, 5, 24), wood, tf(0, 0.05, 0, Math.PI / 2, 0, 0, [1, 1, 0.45]));
  // The hatch: five planks cut to the round, hinged on its -x side and lifted on the +x side.
  const lift = 0.27;
  const hinge = mul(tf(-R, 0.25, 0), tf(0, 0, 0, 0, 0, lift), tf(R, 0, 0));
  const planks = 5;
  const gap = 0.14;
  for (let i = 0; i < planks; i++) {
    const x0 = -R + (i * 2 * R) / planks + gap / 2;
    const x1 = -R + ((i + 1) * 2 * R) / planks - gap / 2;
    const s = new Shape();
    const zAt = (x: number): number => Math.sqrt(Math.max(0.05, R * R - x * x));
    const k = 4;
    s.moveTo(x0, -zAt(x0));
    for (let j = 1; j <= k; j++) {
      const x = x0 + ((x1 - x0) * j) / k;
      s.lineTo(x, -zAt(x));
    }
    for (let j = k; j >= 0; j--) {
      const x = x0 + ((x1 - x0) * j) / k;
      s.lineTo(x, zAt(x));
    }
    const g = new ExtrudeGeometry(s, { depth: 0.45, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 1, curveSegments: 1 });
    // Shape in x-y with depth along z: lay it flat (its y becomes z, its depth becomes up).
    p.add(g, wood, mul(hinge, tf(0, 0, 0, -Math.PI / 2)));
  }
  // Two battens holding the planks together, and the iron ring handle on its staple, near the lifted edge.
  for (const z of [-2.4, 2.4]) p.add(tube([[-3.8, 0.62, z], [3.8, 0.62, z]], 0.32, 0.32, 5, 2), wood, hinge);
  p.add(ball(0.3, 6, 4), dark, mul(hinge, tf(2.8, 0.62, 0, 0, 0, 0, [1, 0.6, 1])));
  p.add(new TorusGeometry(0.75, 0.13, 5, 12), dark, mul(hinge, tf(2.8 + 0.72, 0.6, 0, Math.PI / 2)));
  // The prop stick, standing on the frame under the lifted edge.
  const lifted = new Vector3(R - 0.9, 0, 0.6).applyMatrix4(hinge);
  p.add(tube([[R + 0.05, 0.25, 0.9], [lifted.x, lifted.y - 0.05, lifted.z]], 0.2, 0.18, 5, 2), wood);
  // A wisp of cool mist spilling from the gap.
  for (const [x, y, z, s] of [[R - 0.2, 0.7, -0.8, 1.2], [R + 0.9, 0.45, 0.5, 1.0], [R + 1.8, 0.3, -0.2, 0.8]] as const)
    p.add(ball(1, 8, 5), mist, tf(x, y, z, 0, 0, 0, [s * 1.6, s * 0.45, s]));
  return p.group();
}

// ---------- The rain barrel ----------

/** A rain barrel with a rain chain of little cups hanging above it, `chain` high. */
export function rainBarrel(chain: number): Group {
  return once(`barrel/${chain}`, () => buildBarrel(chain));
}

function buildBarrel(chain: number): Group {
  const p = new Parts();
  const staves = mat(WOOD_POLISH, 0.85, { flat: true });
  const iron = mat(IRON, 0.55);
  const copper = mat(COPPER, 0.4);
  const water = mat(WATER, 0.15);
  const H = 10;
  // A squat barrel (its staves show as soft facets), open at the top, with a lip and an inner wall.
  p.add(lathe([[0, 0], [3.7, 0], [4.15, 1.5], [4.5, H * 0.5], [4.15, H - 1.5], [3.8, H], [3.4, H], [3.75, H * 0.5], [3.4, 1.2], [0, 1.2]], 14), staves);
  for (const [y, r] of [[1.6, 4.17], [H * 0.5 - 1.3, 4.48], [H * 0.5 + 1.3, 4.48], [H - 1.6, 4.17]] as const)
    p.add(new TorusGeometry(r, 0.18, 3, 14), iron, tf(0, y, 0, Math.PI / 2, 0, 0, [1, 1, 1.5]));
  // Water near the brim, so the chain has something to fall into.
  p.add(new CylinderGeometry(3.6, 3.6, 0.1, 14), water, tf(0, H - 1.1, 0));
  // The rain chain: little cups, each hung below the last by a link, from `chain` high down into the barrel.
  const cupStep = 2.4;
  const bottom = H - 0.4;
  const cup = lathe([[0, 0], [0.55, 0.05], [0.75, 0.6], [0.62, 0.62], [0, 0.18]], 7);
  for (let y = chain - 1.9; y > bottom; y -= cupStep) {
    p.add(cup, copper, tf(0, y - 0.8, 0));
    // A long link from this cup's foot up to the one above, so the chain reads as one hanging line.
    p.add(new TorusGeometry(0.3, 0.07, 3, 6), copper, tf(0, y + 0.45, 0, 0, (y * 0.9) % Math.PI, 0, [1, 3.8, 1]));
  }
  return p.group();
}
