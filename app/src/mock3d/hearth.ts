// The Hearth for the look-only mock-up (research/hearth-garden.md, sections 2 and 11): today's roaming room remodelled
// into a kitchen on the ground, a playroom on a deck and a bedroom in a loft, with few walls. Every spot and size comes
// from layout.ts, in room units; `at()` and `place()` (space.ts) turn them into units here.
//
// The structure (floors, steps, ladder, rails, walls, chimney, roofs) is built from a few shared geometries and
// materials, in the game room's colours (view3d/room3d.ts). Today's things are the game's own shapes (view3d/things3d.ts
// SHAPES), each shown once in its state from a fresh roaming-room game; the critters are the game's own (critter3d.ts).
// Nothing moves: it is a still picture that the page turns round.

import {
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Path,
  PointLight,
  SRGBColorSpace,
  Shape,
  TorusGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry, Material, Object3D } from 'three';
import { KIND_DEFS, PLATFORM_HALF_WIDTH, createSim, defaultGenome } from '../core/index.ts';
import { lookFromSeed } from '../core/look.ts';
import { setState } from '../core/room.ts';
import { STATES } from '../view/puppet.ts';
import type { PuppetState } from '../view/puppet.ts';
import { PX_PER_UNIT } from '../view/render/stage.ts';
import { buildCritter } from '../view3d/critter3d.ts';
import { shade } from '../view3d/kit3d.ts';
import { SHAPES } from '../view3d/things3d.ts';
import {
  BACK_WALL,
  CHIMNEY,
  CRITTERS,
  DECK,
  FISHBOWL,
  HALF_WALL,
  HEARTH_THINGS,
  KITCHEN_SHELF,
  LADDER,
  LEVELS,
  LOFT,
  LOFT_WINDOW,
  PATH,
  PLACE,
  POSTS,
  ROOF,
  RUG,
  STEPS,
  STOOP,
} from './layout.ts';
import { animal } from './animals.ts';
import { at, nightHooks, place, roofs, RU } from './space.ts';

// The game room's woods (room3d.ts), and the Hearth's stone.
const WOOD = '#c39f78';
const WOOD_DARK = '#7d5b3a';
const WOOD_PALE = '#e3b98f';
const IRON = '#5f5550';
const STONE = '#b7a896';
const SHINGLE = '#8f6c52';

/** How high a rail stands over the floor it guards (as the half walls). */
const RAIL_HIGH = HALF_WALL.high;
/** How far apart a rail's posts stand, at most. */
const RAIL_SPAN = 10;
/** How thick the timber is: posts, beams, boards. */
const POST = 2;
const BOARD_GAP = 0.3;

/** The gable roof's height (its top face) at x: eaves at its sides, the ridge in the middle. */
function playRoofAt(x: number): number {
  const r = ROOF.play;
  const mid = (r.x0 + r.x1) / 2;
  return r.eave + (r.ridge - r.eave) * (1 - Math.abs(x - mid) / ((r.x1 - r.x0) / 2));
}
/** The lean-to's height (its top face) at z: high at the back, low at the front. */
function kitchenRoofAt(z: number): number {
  const r = ROOF.kitchen;
  return r.back + ((r.front - r.back) * (z - r.z0)) / (r.z1 - r.z0);
}
const ROOF_THICK = 1.2;

export function buildHearth(): Group {
  const hearth = new Group();
  hearth.name = 'hearth';
  // The structure on its own, so its triangles can be counted apart from the game's shapes.
  const frame = new Group();
  frame.name = 'hearth-frame';
  hearth.add(frame);

  // ---------- Shared pieces ----------

  const matte = (colour: string, roughness = 0.9, glow = 0): MeshStandardMaterial => {
    const m = new MeshStandardMaterial({ color: colour, roughness, metalness: 0 });
    if (glow > 0) {
      // (A face turned from the light keeps a little of its own colour, as the game room's walls do.)
      m.emissive.set(colour);
      m.emissiveIntensity = glow;
    }
    return m;
  };
  const wood = matte(WOOD);
  const woodLight = matte(shade(WOOD, 0.12));
  const woodPale = matte(WOOD_PALE, 0.9, 0.12);
  const woodDark = matte(WOOD_DARK);
  const iron = matte(IRON, 0.6);
  const stones = [matte(STONE, 0.95), matte(shade(STONE, 0.12), 0.95), matte(shade(STONE, -0.1), 0.95)];
  const soot = matte(shade(STONE, -0.62), 1);
  const shingles = [matte(SHINGLE, 0.85), matte(shade(SHINGLE, 0.14), 0.85)];
  const boards = [wood, woodLight, matte(shade(WOOD, -0.07))];

  const cube = new BoxGeometry(1, 1, 1);
  const rod = new CylinderGeometry(0.5, 0.5, 1, 10);

  /** A box between two corners, in room units. */
  const block = (mat: Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, parent: Object3D = frame): Mesh => {
    const m = new Mesh(cube, mat);
    m.scale.set((x1 - x0) * RU, (y1 - y0) * RU, (z1 - z0) * RU);
    m.position.copy(at((x0 + x1) / 2, (z0 + z1) / 2, (y0 + y1) / 2));
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  /** A beam from one point to another (room units: x, y, z), `wide` across and `thick` up. */
  const beam = (mat: Material, a: [number, number, number], b: [number, number, number], wide: number, thick: number, parent: Object3D = frame): Mesh => {
    const pa = at(a[0], a[2], a[1]);
    const pb = at(b[0], b[2], b[1]);
    const m = new Mesh(cube, mat);
    m.position.copy(pa).add(pb).multiplyScalar(0.5);
    m.lookAt(pb);
    m.scale.set(wide * RU, thick * RU, pa.distanceTo(pb));
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  /** A round rod (a rung) between two points, room units. */
  const rung = (mat: Material, a: [number, number, number], b: [number, number, number], r: number, parent: Object3D = frame): Mesh => {
    const pa = at(a[0], a[2], a[1]);
    const pb = at(b[0], b[2], b[1]);
    const m = new Mesh(rod, mat);
    m.position.copy(pa).add(pb).multiplyScalar(0.5);
    // (A cylinder stands along y: point its y the way the rod goes.)
    m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), pb.clone().sub(pa).normalize());
    m.scale.set(2 * r * RU, pa.distanceTo(pb), 2 * r * RU);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  /** A floor of boards, top at `top`: boards `wide` across, running along x or z, a little apart over a dark bed. */
  const boarded = (x0: number, x1: number, z0: number, z1: number, top: number, thick: number, along: 'x' | 'z', wide: number): void => {
    block(woodDark, x0, x1, top - thick, top - 0.15, z0, z1);
    const [a0, a1] = along === 'x' ? [z0, z1] : [x0, x1];
    const n = Math.max(1, Math.round((a1 - a0) / wide));
    const w = (a1 - a0) / n;
    for (let i = 0; i < n; i++) {
      const s0 = a0 + i * w + BOARD_GAP / 2;
      const s1 = a0 + (i + 1) * w - BOARD_GAP / 2;
      const mat = boards[(i * 2 + (i % 3)) % boards.length]!;
      if (along === 'x') block(mat, x0, x1, top - 0.8, top, s0, s1);
      else block(mat, s0, s1, top - 0.8, top, z0, z1);
    }
  };

  /** A rail along a straight edge, from (xa, za) to (xb, zb) on a floor at `y`: posts, a top rail and a middle one. */
  const rail = (xa: number, za: number, xb: number, zb: number, y: number): void => {
    const long = Math.hypot(xb - xa, zb - za);
    const n = Math.max(1, Math.ceil(long / RAIL_SPAN));
    for (let i = 0; i <= n; i++) {
      const x = xa + ((xb - xa) * i) / n;
      const z = za + ((zb - za) * i) / n;
      block(woodDark, x - 0.6, x + 0.6, y, y + RAIL_HIGH, z - 0.6, z + 0.6);
    }
    for (const [h, t] of [[RAIL_HIGH - 0.5, 1.1], [RAIL_HIGH * 0.45, 0.7]] as const) {
      beam(h > RAIL_HIGH / 2 ? woodLight : wood, [xa, y + h, za], [xb, y + h, zb], t + 0.2, t);
    }
  };

  // ---------- The ground floor, its front edge, and the kitchen's pieces ----------

  boarded(0, PLACE.width, 0, PLACE.hearthDepth, LEVELS.ground, 1.2, 'x', 8);
  // A low edge where the garden begins, open where the path leaves.
  const EDGE_HIGH = 1.4;
  const Z_EDGE = PLACE.hearthDepth;
  block(woodDark, -1, PATH.x0, LEVELS.ground - 1.2, EDGE_HIGH, Z_EDGE - 2, Z_EDGE);
  block(woodDark, PATH.x1, PLACE.width + 1, LEVELS.ground - 1.2, EDGE_HIGH, Z_EDGE - 2, Z_EDGE);

  // The stone hearth in front of the chimney, flush with the floor.
  block(stones[2]!, CHIMNEY.x0 + 2, CHIMNEY.x1 - 2, -0.2, 0.12, CHIMNEY.z1, CHIMNEY.z1 + 8);

  // The kitchen shelf for the ice box: a board on two brackets against the back wall.
  {
    const s = KITCHEN_SHELF;
    block(wood, s.x0, s.x1, s.y - 1, s.y, s.z0, s.z1);
    for (const x of [s.x0 + 3, s.x1 - 3]) block(woodDark, x - 0.7, x + 0.7, s.y - 5, s.y - 1, s.z0, s.z0 + (s.z1 - s.z0) * 0.6);
  }
  // The stoop for the bread box.
  block(woodLight, STOOP.x0, STOOP.x1, 0, STOOP.y, STOOP.z0, STOOP.z1);
  block(woodDark, STOOP.x0, STOOP.x1, STOOP.y - 0.5, STOOP.y - 0.1, STOOP.z1, STOOP.z1 + 0.4);

  // ---------- The chimney: stone courses, with the hearth's opening where the cauldron sits ----------

  const COURSE = 4;
  /** A block of stone laid in courses, each a shade apart and set a little in or out, so it reads as stone in grey too. */
  const stonework = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, seed: number): void => {
    const n = Math.max(1, Math.round((y1 - y0) / COURSE));
    for (let i = 0; i < n; i++) {
      const a = y0 + ((y1 - y0) * i) / n;
      const b = y0 + ((y1 - y0) * (i + 1)) / n;
      const k = (i + seed) % 3;
      const out = k === 1 ? 0.35 : k === 2 ? -0.2 : 0;
      block(stones[k]!, x0 - out, x1 + out, a, b, z0, z1 + out);
    }
  };
  const OPEN = { x0: CHIMNEY.x0 + 5, x1: CHIMNEY.x1 - 13, high: 16, back: 6 };
  stonework(CHIMNEY.x0, OPEN.x0, 0, OPEN.high, CHIMNEY.z0, CHIMNEY.z1, 0);
  stonework(OPEN.x1, CHIMNEY.x1, 0, OPEN.high, CHIMNEY.z0, CHIMNEY.z1, 1);
  // The inside of the opening: dark with soot, so the opening reads by lightness.
  block(soot, OPEN.x0, OPEN.x1, 0, OPEN.high, CHIMNEY.z0, OPEN.back);
  block(soot, OPEN.x0, OPEN.x1, OPEN.high - 1, OPEN.high, OPEN.back, CHIMNEY.z1 - 1);
  // The lintel over it, a pale dressed stone, then the breast up to the roof and the stack through it.
  block(stones[1]!, OPEN.x0 - 1, OPEN.x1 + 1, OPEN.high, OPEN.high + 3, CHIMNEY.z0, CHIMNEY.z1 + 0.6);
  stonework(CHIMNEY.x0, CHIMNEY.x1, OPEN.high + 3, BACK_WALL.high, CHIMNEY.z0, CHIMNEY.z1, 2);
  const stack = { x0: CHIMNEY.x0 + 7, x1: CHIMNEY.x1 - 9, z0: CHIMNEY.z0 + 1, z1: CHIMNEY.z1 - 3 };
  stonework(stack.x0, stack.x1, BACK_WALL.high, CHIMNEY.top - 2, stack.z0, stack.z1, 0);
  block(stones[1]!, stack.x0 - 1, stack.x1 + 1, CHIMNEY.top - 2, CHIMNEY.top, stack.z0 - 1, stack.z1 + 1);

  // ---------- The back wall, timber over a stone plinth, with the loft's round window ----------

  const WALL_THICK = 2;
  /** How high the back wall reaches at x: up under the roof over it. */
  const wallTop = (x: number): number => (x <= ROOF.kitchen.x0 ? playRoofAt(x) : kitchenRoofAt(0)) - ROOF_THICK;
  {
    const outline = new Shape();
    outline.moveTo(-2, 0);
    outline.lineTo(PLACE.width + 2, 0);
    outline.lineTo(PLACE.width + 2, wallTop(PLACE.width));
    outline.lineTo(ROOF.kitchen.x0, wallTop(PLACE.width));
    outline.lineTo(ROOF.kitchen.x0, wallTop(ROOF.kitchen.x0));
    outline.lineTo((ROOF.play.x0 + ROOF.play.x1) / 2, wallTop((ROOF.play.x0 + ROOF.play.x1) / 2));
    outline.lineTo(-2, wallTop(-2));
    outline.closePath();
    const hole = new Path();
    hole.absarc(LOFT_WINDOW.x, LOFT_WINDOW.y, LOFT_WINDOW.r, 0, Math.PI * 2, true);
    outline.holes.push(hole);
    const g = new ExtrudeGeometry(outline, { depth: WALL_THICK, bevelEnabled: false, curveSegments: 20 });
    g.scale(RU, RU, RU);
    const wall = new Mesh(g, woodPale);
    wall.position.copy(at(0, -WALL_THICK));
    wall.castShadow = true;
    wall.receiveShadow = true;
    frame.add(wall);
    // Upright battens on its inside face, where the chimney and the window leave room.
    for (let x = 0; x <= PLACE.width; x += 15) {
      if (x > CHIMNEY.x0 - 2 && x < CHIMNEY.x1 + 2) continue;
      const top = wallTop(x) - 0.4;
      const nearWindow = Math.abs(x - LOFT_WINDOW.x) < LOFT_WINDOW.r + 2;
      if (nearWindow) {
        block(wood, x - 1, x + 1, 0, LOFT_WINDOW.y - LOFT_WINDOW.r - 1.5, 0, 0.6);
        block(wood, x - 1, x + 1, LOFT_WINDOW.y + LOFT_WINDOW.r + 1.5, top, 0, 0.6);
      } else block(wood, x - 1, x + 1, 0, top, 0, 0.6);
    }
    // A stone plinth along its foot, and a beam where the deck meets it.
    stonework(-2, CHIMNEY.x0, 0, 5, -0.2, 0.9, 1);
    stonework(CHIMNEY.x1, PLACE.width + 2, 0, 5, -0.2, 0.9, 2);
  }
  // The round window: a deep frame, a cross, and a pane that is pale by day and lit warm at night.
  const paneMat = new MeshStandardMaterial({ color: '#d4e6f2', roughness: 0.3, metalness: 0, emissive: '#d4e6f2', emissiveIntensity: 0.25, side: DoubleSide });
  {
    const w = LOFT_WINDOW;
    const ring = new Mesh(new TorusGeometry(w.r * RU, 0.75 * RU, 10, 36), woodDark);
    ring.position.copy(at(w.x, 0.3, w.y));
    ring.castShadow = true;
    frame.add(ring);
    const pane = new Mesh(new CircleGeometry(w.r * RU, 36), paneMat);
    pane.position.copy(at(w.x, -WALL_THICK / 2, w.y));
    frame.add(pane);
    block(woodDark, w.x - w.r, w.x + w.r, w.y - 0.4, w.y + 0.4, -WALL_THICK / 2 - 0.3, -WALL_THICK / 2 + 0.3);
    block(woodDark, w.x - 0.4, w.x + 0.4, w.y - w.r, w.y + w.r, -WALL_THICK / 2 - 0.3, -WALL_THICK / 2 + 0.3);
    // A sill under it.
    block(woodLight, w.x - w.r - 1.5, w.x + w.r + 1.5, w.y - w.r - 1.6, w.y - w.r - 0.6, 0, 1.6);
  }

  // ---------- The half walls at the sides ----------

  /** A side wall from z0 to z1, from the ground up to `top`, with a pale cap. `side` -1 is the left (outside x 0). */
  const sideWall = (side: -1 | 1, z0: number, z1: number, top: number): void => {
    const [x0, x1] = side < 0 ? [-WALL_THICK, 0] : [PLACE.width, PLACE.width + WALL_THICK];
    block(woodPale, x0, x1, 0, top, z0, z1);
    block(woodLight, x0 - 0.4, x1 + 0.4, top, top + 0.8, z0 - 0.4, z1 + 0.4);
    // Battens on its inside face.
    const face = side < 0 ? 0 : PLACE.width;
    for (let z = z0 + 6; z < z1 - 2; z += 14) block(wood, face - 0.3, face + 0.3, 0, top, z - 1, z + 1);
  };
  sideWall(1, 0, HALF_WALL.z1, HALF_WALL.high);
  // On the left the wall stands as high over the deck, and over the loft, as a half wall stands over the ground,
  // so the deck's and the loft's left edges are walled and not edges to fall from.
  sideWall(-1, 0, LOFT.z1, LOFT.y + HALF_WALL.high);
  sideWall(-1, LOFT.z1, HALF_WALL.z1, DECK.y + HALF_WALL.high);

  // ---------- The deck (playroom) and the loft (bedroom), their posts and rails ----------

  boarded(DECK.x0, DECK.x1, DECK.z0, DECK.z1, DECK.y, DECK.thick, 'z', 9);
  // A deep beam along its open edges, front and right.
  block(woodDark, DECK.x0, DECK.x1 + 0.6, DECK.y - 3, DECK.y - 0.2, DECK.z1, DECK.z1 + 0.8);
  block(woodDark, DECK.x1, DECK.x1 + 0.8, DECK.y - 3, DECK.y - 0.2, DECK.z0, DECK.z1);
  // Posts under it (the cosy corner under the deck is left open).
  for (const [x, z] of [[2, DECK.z1 - 1], [(DECK.x0 + DECK.x1) / 2, DECK.z1 - 1], [DECK.x1 - 1, DECK.z1 - 1], [DECK.x1 - 1, DECK.z1 / 2], [DECK.x1 - 1, 2]] as const) {
    block(woodDark, x - POST / 2, x + POST / 2, 0, DECK.y - 3, z - POST / 2, z + POST / 2);
  }
  const stepsWide = STEPS.x1 + 2;
  // Front: open where the steps arrive. Right: all along.
  rail(stepsWide, DECK.z1, DECK.x1, DECK.z1, DECK.y);
  rail(DECK.x1, DECK.z0 + 1, DECK.x1, DECK.z1, DECK.y);

  boarded(LOFT.x0, LOFT.x1, LOFT.z0, LOFT.z1, LOFT.y, LOFT.thick, 'z', 9);
  block(woodDark, LOFT.x0, LOFT.x1 + 0.6, LOFT.y - 2.4, LOFT.y - 0.2, LOFT.z1, LOFT.z1 + 0.8);
  block(woodDark, LOFT.x1, LOFT.x1 + 0.8, LOFT.y - 2.4, LOFT.y - 0.2, LOFT.z0, LOFT.z1);
  for (const [x, z] of [[2, LOFT.z1 - 1], [LOFT.x1 - 1, LOFT.z1 - 1], [LOFT.x1 - 1, 2]] as const) {
    block(woodDark, x - POST / 2, x + POST / 2, DECK.y, LOFT.y - 2.4, z - POST / 2, z + POST / 2);
  }
  // Front: all along. Right: open at the ladder.
  const LADDER_WIDE = 8;
  rail(LOFT.x0 + 1, LOFT.z1, LOFT.x1, LOFT.z1, LOFT.y);
  rail(LOFT.x1, LOFT.z0 + 1, LOFT.x1, LADDER.z - LADDER_WIDE / 2 - 1, LOFT.y);
  rail(LOFT.x1, LADDER.z + LADDER_WIDE / 2 + 1, LOFT.x1, LOFT.z1, LOFT.y);

  // ---------- The steps and the ladder ----------

  {
    const run = (STEPS.zBottom - STEPS.zTop) / STEPS.count;
    for (let i = 0; i < STEPS.count; i++) {
      const z1 = STEPS.zBottom - i * run;
      const top = ((i + 1) * DECK.y) / STEPS.count;
      // Each step a solid block down to the ground, its tread a lighter board with a lip.
      block(boards[i % 3]!, STEPS.x0, STEPS.x1, 0, top - 0.8, z1 - run, z1);
      block(woodLight, STEPS.x0 - 0.3, STEPS.x1 + 0.3, top - 0.8, top, z1 - run, z1 + 0.4);
    }
    // A handrail down the open side, on three posts.
    const x = STEPS.x1 + 0.8;
    const railY = (z: number): number => RAIL_HIGH + (DECK.y * (STEPS.zBottom - z)) / (STEPS.zBottom - STEPS.zTop);
    for (const z of [STEPS.zBottom - 1, (STEPS.zBottom + STEPS.zTop) / 2, STEPS.zTop + 1]) block(woodDark, x - 0.6, x + 0.6, 0, railY(z), z - 0.6, z + 0.6);
    beam(woodLight, [x, railY(STEPS.zBottom - 1) - 0.5, STEPS.zBottom - 1], [x, railY(STEPS.zTop + 1) - 0.5, STEPS.zTop + 1], 1.3, 1.1);
  }
  {
    // The ladder leans from the deck onto the loft's right edge: its foot out on the deck, its top over the loft's rim.
    const foot = LADDER.x + 3;
    const head = LOFT.x1 + 0.5;
    const over = 3;
    const hy = LADDER.to + over;
    for (const dz of [-LADDER_WIDE / 2, LADDER_WIDE / 2]) beam(wood, [foot, LADDER.from, LADDER.z + dz], [head, hy, LADDER.z + dz], 1, 1.2);
    const rungs = 5;
    for (let i = 1; i <= rungs; i++) {
      const t = (i * (LADDER.to - LADDER.from)) / (rungs * (hy - LADDER.from));
      const x = foot + (head - foot) * t;
      const y = LADDER.from + (hy - LADDER.from) * t;
      rung(woodLight, [x, y, LADDER.z - LADDER_WIDE / 2], [x, y, LADDER.z + LADDER_WIDE / 2], 0.5);
    }
  }

  // ---------- The posts and beams that hold the roofs' front edges ----------

  for (const [x, z] of POSTS) {
    const top = (z <= ROOF.play.z1 && x <= ROOF.play.x1 - 4 ? playRoofAt(x) : kitchenRoofAt(z)) - ROOF_THICK;
    block(woodDark, x - POST / 2, x + POST / 2, 0, top, z - POST / 2, z + POST / 2);
    block(stones[2]!, x - POST, x + POST, 0, 1.2, z - POST, z + POST);
  }
  // A tie beam across the gable's front, and a header along the kitchen's front.
  const playFront = POSTS.filter(([, z]) => z <= ROOF.play.z1);
  const kitchenFront = POSTS.filter(([, z]) => z > ROOF.play.z1);
  const tieY = ROOF.play.eave - ROOF_THICK - 1.2;
  block(woodDark, Math.min(...playFront.map(([x]) => x)) - 1, Math.max(...playFront.map(([x]) => x)) + 1, tieY - 1.6, tieY, playFront[0]![1] - 1, playFront[0]![1] + 1);
  const headY = ROOF.kitchen.front - ROOF_THICK - 0.2;
  block(woodDark, Math.min(...kitchenFront.map(([x]) => x)) - 1, Math.max(...kitchenFront.map(([x]) => x)) + 1, headY - 1.8, headY, kitchenFront[0]![1] - 1, kitchenFront[0]![1] + 1);
  // A beam from the kitchen's front back to the gable's corner post, under the lean-to's left edge.
  beam(woodDark, [ROOF.kitchen.x0, headY - 0.9, kitchenFront[0]![1]], [ROOF.kitchen.x0, kitchenRoofAt(ROOF.play.z1) - ROOF_THICK - 0.9, ROOF.play.z1 - 2], 2, 1.8);

  // ---------- The roofs: rows of shingles, each a shade apart. The page hides them all with its Roof button. ----------

  const roof = new Group();
  roof.name = 'hearth-roofs';
  frame.add(roof);
  roofs.push(roof);
  {
    // The gable over the deck and the loft: two slopes from the eaves at its sides up to the ridge along the middle.
    const r = ROOF.play;
    const mid = (r.x0 + r.x1) / 2;
    const ROWS = 6;
    for (const side of [-1, 1]) {
      const eaveX = side < 0 ? r.x0 : r.x1;
      for (let i = 0; i < ROWS; i++) {
        const xa = eaveX + ((mid - eaveX) * i) / ROWS;
        // (Each row reaches a little over the next, up to the ridge.)
        const xb = eaveX + (mid - eaveX) * Math.min(1, (i + 1.15) / ROWS);
        const lift = i % 2 === 0 ? 0 : 0.25;
        const za = (r.z0 + r.z1) / 2;
        beam(shingles[i % 2]!, [xa, playRoofAt(xa) - ROOF_THICK / 2 + lift, za], [xb, playRoofAt(xb) - ROOF_THICK / 2 + lift, za], r.z1 - r.z0, ROOF_THICK, roof);
      }
      // Barge boards along the open front gable.
      beam(woodDark, [eaveX, r.eave - 0.4, r.z1 + 0.5], [mid, r.ridge - 0.4, r.z1 + 0.5], 1.2, 2.2, roof);
    }
    block(woodDark, mid - 1.2, mid + 1.2, r.ridge - 0.6, r.ridge + 0.8, r.z0 - 0.5, r.z1 + 0.5, roof);
  }
  {
    // The lean-to over the kitchen: rows running along x, from the back wall down to the front.
    const r = ROOF.kitchen;
    const ROWS = 7;
    const xm = (r.x0 + r.x1) / 2;
    for (let i = 0; i < ROWS; i++) {
      const za = r.z0 + ((r.z1 - r.z0) * i) / ROWS;
      const zb = Math.min(r.z1, r.z0 + ((r.z1 - r.z0) * (i + 1.12)) / ROWS);
      const lift = i % 2 === 0 ? 0 : 0.25;
      beam(shingles[(i + 1) % 2]!, [xm, kitchenRoofAt(za) - ROOF_THICK / 2 + lift, za], [xm, kitchenRoofAt(zb) - ROOF_THICK / 2 + lift, zb], r.x1 - r.x0, ROOF_THICK, roof);
    }
    beam(woodDark, [r.x0 - 0.2, kitchenRoofAt(r.z1) - 0.6, r.z1 + 0.6], [r.x1 + 0.2, kitchenRoofAt(r.z1) - 0.6, r.z1 + 0.6], 2.2, 1.2, roof);
  }

  // ---------- The playroom's round rug: a soft blue rim, a cream middle and a stitched ring (as the game room's mat) ----------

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
    rug.position.copy(at(RUG.x, RUG.z, DECK.y + 0.06));
    rug.receiveShadow = true;
    frame.add(rug);
  }

  // ---------- The fishbowl on its stand, on the porch ----------

  {
    const s = FISHBOWL;
    const stand = new Group();
    const top = new Mesh(new CylinderGeometry(4 * RU, 4 * RU, 0.8 * RU, 24), wood);
    top.position.y = (s.stand - 0.4) * RU;
    const leg = new Mesh(new CylinderGeometry(0.8 * RU, 0.8 * RU, (s.stand - 0.8) * RU, 12), woodDark);
    leg.position.y = ((s.stand - 0.8) / 2) * RU;
    const foot = new Mesh(new CylinderGeometry(2.6 * RU, 3 * RU, 0.6 * RU, 20), woodDark);
    foot.position.y = 0.3 * RU;
    for (const m of [top, leg, foot]) {
      m.castShadow = true;
      m.receiveShadow = true;
      stand.add(m);
    }
    place(stand, s.x, s.z, 0);
    frame.add(stand);
    const bowl = animal('fishbowl', { fish: s.fish });
    place(bowl, s.x, s.z, s.stand);
    hearth.add(bowl);
  }

  // ---------- Today's things, each the game's own shape, shown in its state from a fresh roaming-room game ----------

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
    // The torch hangs in an iron ring on the wall, as on the game room's wall spots.
    if (spot.kind === 'torch') wallRing(spot.x, spot.z, spot.y);
  }

  function platformSlab(x: number, z: number, y: number): Group {
    const slab = new Group();
    const wide = (2 * PLATFORM_HALF_WIDTH * PX_PER_UNIT) / 50;
    const top = new Mesh(cube, matte('#f6f4f0', 0.7));
    top.scale.set(wide, 0.3, 2.3);
    top.position.y = -0.15;
    top.castShadow = top.receiveShadow = true;
    slab.add(top);
    const puff = new CylinderGeometry(0.5, 0.2, 0.3, 16);
    const puffMat = matte('#e4e0d8', 0.7);
    for (const side of [-1, 1]) {
      const m = new Mesh(puff, puffMat);
      m.position.set(side * wide * 0.3, -0.45, 0);
      m.castShadow = true;
      slab.add(m);
    }
    place(slab, x, z, y);
    return slab;
  }
  function wallRing(x: number, z: number, y: number): void {
    const spot = new Group();
    place(spot, x, 0, y);
    const plate = new Mesh(cube, iron);
    plate.scale.set(0.36, 0.6, 0.1);
    plate.position.set(0, -0.38, 0.05);
    const arm = new Mesh(cube, iron);
    arm.scale.set(0.07, 0.07, z * RU);
    arm.position.set(0, -0.12, (z * RU) / 2);
    const hoop = new Mesh(new TorusGeometry(0.26, 0.035, 8, 20), iron);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.set(0, 0.2, z * RU);
    const stem = new Mesh(cube, iron);
    stem.scale.set(0.07, 0.34, 0.07);
    stem.position.set(0, 0.03, z * RU);
    for (const m of [plate, arm, hoop, stem]) {
      m.castShadow = true;
      spot.add(m);
    }
    frame.add(spot);
  }

  // ---------- The two critters ----------

  for (const c of CRITTERS) {
    const body = buildCritter(lookFromSeed(c.seed));
    body.update({ state: puppetState(c.state), time: 0 });
    place(body.group, c.x, c.z, c.y);
    body.group.rotation.y = c.turn;
    hearth.add(body.group);
  }

  // ---------- Night: warm lights at the fire, the torch, the candle and the lava lamp; the loft window glows ----------

  const glows: { light: PointLight; day: number; night: number }[] = [];
  const warm = (x: number, z: number, y: number, colour: string, night: number, reach: number): void => {
    const light = new PointLight(colour, 0, reach * RU, 1.2);
    light.position.copy(at(x, z, y));
    hearth.add(light);
    glows.push({ light, day: 0, night });
  };
  const spotOf = (kind: string) => HEARTH_THINGS.find((t) => t.kind === kind);
  {
    const fire = spotOf('cauldron');
    if (fire) warm(fire.x, fire.z - 3, fire.y + 5, '#ffb26b', 7, 60);
    const torch = spotOf('torch');
    if (torch) warm(torch.x, torch.z + 4, torch.y + 2, '#ffc07a', 3.5, 40);
    const candle = spotOf('candle');
    if (candle) warm(candle.x, candle.z + 2, candle.y + 8, '#ffd08a', 2.5, 32);
    const lamp = spotOf('lamp');
    if (lamp) warm(lamp.x + 2, lamp.z, lamp.y + 9, '#ffb98c', 2.2, 30);
  }
  nightHooks.push((night: boolean) => {
    for (const g of glows) g.light.intensity = night ? g.night : g.day;
    paneMat.color.set(night ? '#ffd58c' : '#d4e6f2');
    paneMat.emissive.set(night ? '#ffc56e' : '#d4e6f2');
    paneMat.emissiveIntensity = night ? 1.1 : 0.25;
  });

  return hearth;
}

/** The layout's word for how a critter feels, as a state the puppet has ('happy' is not one: the nearest is 'content'). */
function puppetState(word: string): PuppetState {
  if ((STATES as readonly string[]).includes(word)) return word as PuppetState;
  return 'content';
}

/** Every triangle in a group's meshes (for the report: the structure's budget). */
export function trianglesIn(o: Object3D): number {
  let n = 0;
  o.traverse((c) => {
    const g = (c as Mesh).geometry as BufferGeometry | undefined;
    if (!(c as Mesh).isMesh || !g) return;
    n += (g.index ? g.index.count : g.attributes.position!.count) / 3;
  });
  return n;
}
