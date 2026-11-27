// The room in 3D, with the live game in it (pass 3D, slice 2; research/3d-prototype.md, A2, B3, C5, D1).
//
// The game's rules have no depth: a critter or a thing has a place along the room and a level. So depth here is for
// looks only, and it all comes from one function, `depthOf`: shelves and wall spots at the back wall, the platform a
// little out from it, things on the floor in front of that, and the critters in front of the things, each in its own
// lane so two at the same place stand one behind the other (C5). A real floor, later, replaces that one function.
//
// What is real 3D here: the floor, the four walls and the windows, the mat, the stoop, the ladder, the two shelves, the
// wall spots, the floating platform, and the critters (critter3d.ts, posed by the game's own `poseFor`).
// The things: five are shapes (things3d.ts, slice 3). Each of the rest is still the flat game's own drawing of it on a
// card that stands up and turns to face the camera, a paper cut-out, until slice 5 builds them.
//
// Lengths: 50 stage pixels of the flat game are one unit here, as for the critter, so the flat game's numbers carry over.

import { BoxGeometry, CanvasTexture, CatmullRomCurve3, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, RingGeometry, SRGBColorSpace, Shape, ShapeGeometry, SphereGeometry, Sprite, SpriteMaterial, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import type { BufferGeometry, Material, Texture } from 'three';
import { CLASSES, living, HIGH_SHELF, LADDER, LOW_SHELF, PIECE_DEFS, PLATFORM_HALF_WIDTH, PLATFORM_HEIGHT, ROOMS, TICK_HZ, VERBS, WALL_SPOT_HEIGHT, ladderReaches, wallSpotIndex } from '../core/index.ts';
import type { Critter, SimState } from '../core/index.ts';
import { givesOff } from '../core/reach.ts';
import { poseFor, selectedOf } from '../view/render/critter.ts';
import { drawReach, noteTap } from '../view/render/reach.ts';
import { BED_TOP, FLOOR_Y, PX_PER_UNIT, TRAMPOLINE_TOP, roomToPx, view, worldWidthPx } from '../view/render/stage.ts';
import { drawThing, heldLift } from '../view/render/things.ts';
import { buildCritter } from './critter3d.ts';
import type { Critter3D } from './critter3d.ts';
import { SHAPES } from './things3d.ts';
import type { Thing3D } from './things3d.ts';

type Thing = SimState['objects'][number];

/** Stage pixels to a unit. */
const PX = 50;
/** A room unit (the rules' own length) in units here. */
const RU = PX_PER_UNIT / PX;
const WALL_HIGH = FLOOR_Y / PX;
/** How deep the room is, front to back. For looks only. */
export const ROOM_DEPTH = 7.6;

/** Where each kind of place sits between the back wall (0) and the front of the room. */
const LANE = { wall: 0.35, shelf: 1.1, platform: 1.7, things: 2.7, ladderFoot: 2.9, critters: [3.9, 6.3] };

/** A thing's card: how much of the flat drawing it shows round the thing's foot (stage pixels), and how sharp. */
const CARD = { wide: 260, up: 235, down: 45, sharp: 1.5 };

/** How far below the floor line the flat game draws a thing's foot, in units. */
const SUNK = 10 / PX;

/** How high a critter is on the bed's mattress (sunk in a little) and on the trampoline's mat, as the shapes are built. */
const ON_BED = 0.74;
const ON_TRAMPOLINE = 0.76;

const WOOD = '#c39f78';
const WOOD_DARK = '#7d5b3a';
const IRON = '#5f5550';

/** Something a tap can land on: where its middle is, how big round it is, and where its top is (for its buttons). */
export interface Target {
  kind: 'critter' | 'thing';
  /** The critter's id, or the thing's. */
  id: number;
  x: number;
  y: number;
  z: number;
  r: number;
  top: number;
  /** How high its foot is. */
  foot: number;
}

/** A piece of the room's structure, for dragging: a line from `a` to `b`, and how near it (units) counts as on it. */
export interface Handle {
  piece: 'stoop' | 'ladder' | 'lowShelf' | 'highShelf';
  a: { x: number; y: number; z: number };
  b: { x: number; y: number; z: number };
  near: number;
}

/** How tall and half how wide each thing on a card is drawn (stage pixels), for taps. The rest are about 60 by 34. */
const CARD_SIZE: Partial<Record<string, [number, number]>> = {
  bed: [44, 78], trampoline: [40, 78], lamp: [112, 26], fountain: [92, 62], icebox: [84, 46], breadbox: [62, 46], torch: [92, 22], urn: [58, 24],
  ball: [40, 22], bread: [34, 28], food: [34, 18], fruit: [26, 16], leaf: [16, 16], flower: [22, 16], jack: [64, 30], doll: [64, 28], fan: [56, 34],
};

export interface Room3D {
  group: Group;
  /** Its length, in units. */
  width: number;
  /** The state it was built for: a new game (a crash, a reset) needs a new room. */
  state: SimState;
  /** Show the game as it is now. `yaw` is which way round the camera stands, so walls can hide and cards can turn. */
  update(s: SimState, time: number, dt: number, yaw: number): void;
  /** Where along the room the first living critter is, for the camera to follow. */
  focusX(): number;
  /** A thing in the player's hand (being dragged): it is drawn with its foot here, not where the rules have it. */
  carry: { id: number; x: number; y: number } | null;
  /** The player is saying something (typing, or a word just sent): the critters prick up, as in the flat game. */
  listening: boolean;
  /** The pieces of the room that can be dragged along it (E2), each as the line a finger has to be near. */
  handles(): Handle[];
  /** What a tap can land on, as last drawn. */
  targets(): Target[];
  dispose(): void;
}

export function buildRoom(s: SimState): Room3D {
  const group = new Group();
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const textures: Texture[] = [];
  const room = ROOMS[s.room];
  const width = worldWidthPx(s) / PX;
  const X = (roomX: number): number => roomToPx(roomX) / PX;

  const matte = (colour: string, roughness = 0.92): MeshStandardMaterial => {
    const m = new MeshStandardMaterial({ color: colour, roughness, metalness: 0 });
    materials.push(m);
    return m;
  };
  /** A box with its middle at (x, y, z). */
  const box = (parent: Group, material: Material, x: number, y: number, z: number, w: number, h: number, d: number, shadows = true): Mesh => {
    const g = new BoxGeometry(w, h, d);
    geometries.push(g);
    const m = new Mesh(g, material);
    m.position.set(x, y, z);
    m.castShadow = shadows;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // --- The room itself (Rob, 11/27: "update the aesthetics of the room itself so that it doesn't look so drab", with
  // his concept picture of a warm corner room). A tiled floor on a thick base, peach walls with a darker band below a
  // rail and a pale cap on top, windows that look out on sky and hills with a patch of sun on the floor, a soft rug with
  // a stitched line, and a string of lights under the high shelf. All of it is looks: nothing here is a thing in the game.

  /** A picture painted once, to wrap round a shape. */
  const paint = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): CanvasTexture => {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    draw(cv.getContext('2d')!);
    const tex = new CanvasTexture(cv);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
    textures.push(tex);
    return tex;
  };
  /** A flat sheet lying on the floor, `over` above it, from x0 to x1 and z0 to z1. */
  const lay = (material: Material, x0: number, x1: number, z0: number, z1: number, over: number): Mesh => {
    const g = new PlaneGeometry(x1 - x0, z1 - z0);
    g.rotateX(-Math.PI / 2);
    geometries.push(g);
    const m = new Mesh(g, material);
    m.position.set((x0 + x1) / 2, over, (z0 + z1) / 2);
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  /** A wall colour that keeps its own colour: a wall faces the room, not the light, so it glows a little of itself. */
  const glowing = (colour: string, by = 0.42): MeshStandardMaterial => {
    const m = matte(colour);
    m.emissive.set(colour);
    m.emissiveIntensity = by;
    return m;
  };

  // The base: a thick slab the room stands on, with a pale lip that shows as a border round the tiles.
  const EDGE = 0.5;
  box(group, matte('#e3b98f'), width / 2, -0.56, ROOM_DEPTH / 2, width + 2 * EDGE, 0.88, ROOM_DEPTH + 2 * EDGE, false);
  box(group, matte('#fbead4'), width / 2, -0.06, ROOM_DEPTH / 2, width + 2 * EDGE + 0.06, 0.12, ROOM_DEPTH + 2 * EDGE + 0.06, false).receiveShadow = true;

  // The floor: square tiles, each a shade apart from its neighbours, with pale lines between.
  const TILE = 1.25;
  const tiles = paint(256, 256, (c) => {
    c.fillStyle = '#fbe9d0';
    c.fillRect(0, 0, 256, 256);
    const shades = ['#f6d6ae', '#f3cfa3', '#f8dcb8', '#f5d3a9'];
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        c.fillStyle = shades[(i * 3 + j * 5 + ((i * j) % 3)) % 4]!;
        c.beginPath();
        c.roundRect(i * 64 + 1.5, j * 64 + 1.5, 61, 61, 6);
        c.fill();
      }
    }
  });
  tiles.wrapS = tiles.wrapT = RepeatWrapping;
  tiles.repeat.set(width / (TILE * 4), ROOM_DEPTH / (TILE * 4));
  const floorMat = new MeshStandardMaterial({ map: tiles, roughness: 0.88, metalness: 0 });
  materials.push(floorMat);
  lay(floorMat, 0, width, 0, ROOM_DEPTH, 0.002);

  // Where the floor meets the back wall it is a little darker, fading out into the room.
  {
    const shade = paint(4, 64, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 64);
      g.addColorStop(0, 'rgba(160,100,55,0.34)');
      g.addColorStop(1, 'rgba(160,100,55,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 4, 64);
    });
    const m = new MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false });
    materials.push(m);
    lay(m, 0, width, 0, 1.3, 0.004).receiveShadow = false;
  }

  // The four walls. Whichever stand between the camera and the room are hidden, like a doll's house (B3).
  const WALL_THICK = 0.3;
  const DADO = 1.05;
  // (The wall above the rail has a faint pattern of paler dots, so a long stretch of it isn't one flat colour.)
  const papered = (base: string, dot: string, across: number): MeshStandardMaterial => {
    const paper = paint(64, 64, (c) => {
      c.fillStyle = base;
      c.fillRect(0, 0, 64, 64);
      c.fillStyle = dot;
      for (const [x, y] of [[32, 32], [0, 0], [64, 0], [0, 64], [64, 64]] as const) {
        c.beginPath();
        c.arc(x, y, 5.5, 0, Math.PI * 2);
        c.fill();
      }
    });
    paper.wrapS = paper.wrapT = RepeatWrapping;
    paper.repeat.set(across / 1.1, WALL_HIGH / 1.1);
    const m = new MeshStandardMaterial({ map: paper, emissiveMap: paper, emissive: '#ffffff', emissiveIntensity: 0.42, roughness: 0.92, metalness: 0 });
    materials.push(m);
    return m;
  };
  const wallMat = papered('#fbe6cf', '#fdf0de', width);
  const dadoMat = glowing('#f4cfab');
  const endMat = papered('#f6d9bd', '#fae6d0', ROOM_DEPTH);
  const endDado = glowing('#ecc39d');
  const trimMat = glowing('#fff5e8', 0.3);
  const back = new Group();
  const front = new Group();
  const left = new Group();
  const right = new Group();
  group.add(back, front, left, right);
  /** A wall along the room, its inner face at `z`; `face` is the way that face looks (+1 toward the front). */
  const longWall = (g: Group, z: number, face: number): void => {
    const mid = z - (face * WALL_THICK) / 2;
    box(g, wallMat, width / 2, WALL_HIGH / 2, mid, width + 2 * WALL_THICK, WALL_HIGH, WALL_THICK, false);
    // The darker band below, its rail, the skirting, and the pale cap along the top.
    box(g, dadoMat, width / 2, DADO / 2, z + face * 0.012, width, DADO, 0.024, false);
    box(g, trimMat, width / 2, DADO + 0.04, z + face * 0.03, width, 0.08, 0.06, false);
    box(g, trimMat, width / 2, 0.08, z + face * 0.04, width, 0.16, 0.08, false);
    box(g, trimMat, width / 2, WALL_HIGH + 0.06, mid, width + 2 * WALL_THICK + 0.12, 0.12, WALL_THICK + 0.12, false);
  };
  /** A wall across an end of the room, its inner face at `x`. */
  const endWall = (g: Group, x: number, face: number): void => {
    const mid = x - (face * WALL_THICK) / 2;
    box(g, endMat, mid, WALL_HIGH / 2, ROOM_DEPTH / 2, WALL_THICK, WALL_HIGH, ROOM_DEPTH, false);
    box(g, endDado, x + face * 0.012, DADO / 2, ROOM_DEPTH / 2, 0.024, DADO, ROOM_DEPTH, false);
    box(g, trimMat, x + face * 0.03, DADO + 0.04, ROOM_DEPTH / 2, 0.06, 0.08, ROOM_DEPTH, false);
    box(g, trimMat, x + face * 0.04, 0.08, ROOM_DEPTH / 2, 0.08, 0.16, ROOM_DEPTH, false);
    box(g, trimMat, mid, WALL_HIGH + 0.06, ROOM_DEPTH / 2, WALL_THICK + 0.12, 0.12, ROOM_DEPTH + 0.12, false);
  };
  longWall(back, 0, 1);
  longWall(front, ROOM_DEPTH, -1);
  endWall(left, 0, 1);
  endWall(right, width, -1);

  // The windows, in the back wall (stage pixels 50 to 160 down): a deep pale frame with a cross in it and a sill, and
  // through it the sky, a few clouds and green hills. Under each, a patch of sun lies on the floor.
  const frameMat = glowing('#fffaf2', 0.25);
  const outside = paint(256, 192, (c) => {
    const sky = c.createLinearGradient(0, 0, 0, 192);
    sky.addColorStop(0, '#8fcaf0');
    sky.addColorStop(0.75, '#d6eefb');
    c.fillStyle = sky;
    c.fillRect(0, 0, 256, 192);
    c.fillStyle = '#ffffff';
    const cloud = (x: number, y: number, k: number): void => {
      for (const [dx, dy, r] of [[0, 0, 16], [18, -8, 20], [40, 0, 15], [20, 6, 18]] as const) {
        c.beginPath();
        c.arc(x + dx * k, y + dy * k, r * k, 0, Math.PI * 2);
        c.fill();
      }
    };
    cloud(34, 46, 1);
    cloud(160, 70, 0.8);
    // Far hills, near hills, and round trees along them.
    const hill = (colour: string, x: number, y: number, rx: number, ry: number): void => {
      c.fillStyle = colour;
      c.beginPath();
      c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      c.fill();
    };
    hill('#a9d99a', 60, 200, 130, 62);
    hill('#a9d99a', 230, 205, 110, 70);
    hill('#7fc46f', 150, 215, 150, 58);
    for (const [x, y, r] of [[24, 150, 20], [58, 160, 16], [206, 148, 22], [238, 160, 16], [120, 168, 13]] as const) hill('#5aa856', x, y, r, r);
  });
  const paneMat = new MeshBasicMaterial({ map: outside });
  materials.push(paneMat);
  const sunMat = new MeshBasicMaterial({
    map: paint(64, 64, (c) => {
      // Four soft panes of light, the cross of the window dark between them.
      c.filter = 'blur(2.5px)';
      c.fillStyle = '#fff';
      for (const [x, y] of [[6, 6], [35, 6], [6, 35], [35, 35]] as const) c.fillRect(x, y, 23, 23);
    }),
    color: '#fffbe6',
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
  });
  materials.push(sunMat);
  for (const [a, b] of room.windows) {
    const x0 = X(a);
    const x1 = X(b);
    const y0 = (FLOOR_Y - 160) / PX;
    const y1 = (FLOOR_Y - 50) / PX;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    box(back, frameMat, cx, cy, 0.04, x1 - x0 + 0.34, y1 - y0 + 0.34, 0.12, false);
    const pane = new PlaneGeometry(x1 - x0, y1 - y0);
    geometries.push(pane);
    const glass = new Mesh(pane, paneMat);
    glass.position.set(cx, cy, 0.105);
    back.add(glass);
    box(back, frameMat, cx, cy, 0.11, 0.1, y1 - y0, 0.04, false);
    box(back, frameMat, cx, cy, 0.11, x1 - x0, 0.1, 0.04, false);
    box(back, trimMat, cx, y0 - 0.2, 0.14, x1 - x0 + 0.6, 0.1, 0.3, false);
    // The sun through it: on the floor in front, leaning the way the light falls.
    const g = new PlaneGeometry(x1 - x0, 2.5);
    g.rotateX(-Math.PI / 2);
    const at = g.getAttribute('position');
    for (let i = 0; i < at.count; i++) at.setX(i, at.getX(i) + (at.getZ(i) + 1.25) * 0.55);
    geometries.push(g);
    const patch = new Mesh(g, sunMat);
    patch.position.set(cx + 0.3, 0.006, 2.1);
    group.add(patch);
  }

  // The play mat the ball stays on: a soft rug with round corners, a darker rim and a stitched line inside it.
  {
    const [a, b] = room.mat;
    const x0 = (roomToPx(a) - 34) / PX;
    const x1 = (roomToPx(b) + 34) / PX;
    const w = x1 - x0;
    const d = ROOM_DEPTH - LANE.things - 0.2;
    const r = Math.min(1.5, w / 2, d / 2);
    const outline = new Shape();
    outline.moveTo(-w / 2 + r, -d / 2);
    outline.lineTo(w / 2 - r, -d / 2);
    outline.absarc(w / 2 - r, -d / 2 + r, r, -Math.PI / 2, 0, false);
    outline.lineTo(w / 2, d / 2 - r);
    outline.absarc(w / 2 - r, d / 2 - r, r, 0, Math.PI / 2, false);
    outline.lineTo(-w / 2 + r, d / 2);
    outline.absarc(-w / 2 + r, d / 2 - r, r, Math.PI / 2, Math.PI, false);
    outline.lineTo(-w / 2, -d / 2 + r);
    outline.absarc(-w / 2 + r, -d / 2 + r, r, Math.PI, Math.PI * 1.5, false);
    const g = new ShapeGeometry(outline, 12);
    g.rotateX(-Math.PI / 2);
    geometries.push(g);
    // (Painted to the rug's own shape, so its rim and its stitches are the same width all the way round.)
    const k = 512 / w;
    const weave = paint(512, Math.max(64, Math.round(d * k)), (c) => {
      const ring = (inset: number): void => {
        c.beginPath();
        c.roundRect(inset * k, inset * k, (w - 2 * inset) * k, (d - 2 * inset) * k, Math.max(0.05, r - inset) * k);
      };
      // (A soft blue rim: the one cool colour in a warm room.)
      c.fillStyle = '#aebfe3';
      c.fillRect(0, 0, c.canvas.width, c.canvas.height);
      ring(0.16);
      c.fillStyle = '#f9e9cf';
      c.fill();
      ring(0.62);
      c.fillStyle = '#f6e1c1';
      c.fill();
      ring(0.4);
      c.strokeStyle = '#8796c4';
      c.lineWidth = 0.055 * k;
      c.lineCap = 'round';
      c.setLineDash([0.2 * k, 0.2 * k]);
      c.stroke();
    });
    // (A shape's own picture places are its lengths: the picture is stretched over the whole of it.)
    weave.repeat.set(1 / w, 1 / d);
    weave.offset.set(0.5, 0.5);
    const m = new MeshStandardMaterial({ map: weave, roughness: 1, metalness: 0 });
    materials.push(m);
    const rug = new Mesh(g, m);
    rug.position.set((x0 + x1) / 2, 0.012, (LANE.things + ROOM_DEPTH) / 2 - 0.3);
    rug.receiveShadow = true;
    group.add(rug);
  }

  // A string of small warm lights, to hang under the high shelf's front edge.
  const bulbGeo = new SphereGeometry(0.1, 14, 10);
  geometries.push(bulbGeo);
  const bulbMat = new MeshBasicMaterial({ color: '#fff6cf' });
  // (Round each bulb, a soft glow that fades out to nothing and always faces you.)
  const haloMat = new SpriteMaterial({
    map: paint(64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 2, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,196,84,0.75)');
      g.addColorStop(0.45, 'rgba(255,190,80,0.28)');
      g.addColorStop(1, 'rgba(255,190,80,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
    }),
    transparent: true,
    depthWrite: false,
  });
  const cordMat = matte('#6f5239');
  materials.push(bulbMat, haloMat);
  const stringLights = (g: Group, half: number, y: number, z: number): void => {
    const count = Math.max(4, Math.round((2 * half) / 0.7));
    const at = (u: number): Vector3 => new Vector3(-half + 2 * half * u, y - 0.05 - 0.16 * Math.sin(Math.PI * u) - 0.04 * Math.abs(Math.sin(Math.PI * u * count)), z);
    const cord = new TubeGeometry(new CatmullRomCurve3(Array.from({ length: count * 4 + 1 }, (_, i) => at(i / (count * 4)))), count * 8, 0.016, 5);
    geometries.push(cord);
    g.add(new Mesh(cord, cordMat));
    for (let i = 0; i < count; i++) {
      const p = at((i + 0.5) / count);
      const bulb = new Mesh(bulbGeo, bulbMat);
      bulb.position.set(p.x, p.y - 0.1, p.z);
      const halo = new Sprite(haloMat);
      halo.position.copy(bulb.position);
      halo.scale.setScalar(0.75);
      g.add(bulb, halo);
    }
  };

  // The room's structure (R1): the wall spots, the two shelves, the stoop and the ladder. Rob can move them in the flat
  // game, so each is a group that is slid to where the game says it is.
  const wood = matte(WOOD);
  const woodDark = matte(WOOD_DARK);
  const iron = matte(IRON, 0.6);

  const spotY = WALL_SPOT_HEIGHT * RU;
  const ring = new TorusGeometry(0.26, 0.035, 8, 20);
  geometries.push(ring);
  for (const at of room.wallSpots ?? []) {
    const spot = new Group();
    spot.position.set(X(at), spotY, 0);
    box(spot, iron, 0, -0.38, 0.05, 0.36, 0.6, 0.1);
    box(spot, iron, 0, -0.12, LANE.wall / 2, 0.07, 0.07, LANE.wall);
    const hoop = new Mesh(ring, iron);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.set(0, 0.2, LANE.wall);
    hoop.castShadow = true;
    spot.add(hoop);
    box(spot, iron, 0, 0.03, LANE.wall, 0.07, 0.34, 0.07);
    group.add(spot);
  }

  /** A shelf: a board on two brackets against the wall, its top `height` room units up. */
  const shelf = (half: number, height: number, deep: number, lights = false): Group => {
    const g = new Group();
    const w = (half * PX_PER_UNIT + 8) / PX;
    const top = height * RU;
    box(g, wood, 0, top - 0.13, deep / 2, 2 * w, 0.26, deep);
    for (const side of [-1, 1]) box(g, woodDark, side * w * 0.62, top - 0.6, deep * 0.3, 0.1, 0.68, deep * 0.6);
    if (lights) stringLights(g, w - 0.12, top - 0.26, deep - 0.06);
    group.add(g);
    return g;
  };
  const st = s.structure;
  const pieces = st
    ? {
        highShelf: shelf(PIECE_DEFS.highShelf.half, PIECE_DEFS.highShelf.height, LANE.shelf + 0.9, true),
        lowShelf: shelf(PIECE_DEFS.lowShelf.half, PIECE_DEFS.lowShelf.height, LANE.shelf + 0.5),
        stoop: new Group(),
        ladder: new Group(),
      }
    : null;
  const ladderTop = PIECE_DEFS.ladder.height * RU;
  let rail: (reaches: boolean) => void = () => {};
  let leans = false;
  if (pieces) {
    // The stoop: a low wooden step on the floor, deep enough for both critters' lanes.
    const w = (PIECE_DEFS.stoop.half * PX_PER_UNIT + 8) / PX;
    const h = PIECE_DEFS.stoop.height * RU;
    box(pieces.stoop, wood, 0, h / 2, (LANE.things + ROOM_DEPTH) / 2 - 0.5, 2 * w, h, ROOM_DEPTH - LANE.things - 0.6);
    group.add(pieces.stoop);

    // (Built again when it is dragged to or away from the shelf: reaching it and not reaching it are two shapes.)
    rail = (reaches: boolean): void => {
      pieces.ladder.clear();
      // The ladder: two rails and their rungs, leaning from the floor up to the high shelf's edge (or a little short of
      // it, against the wall, when it stands away from the shelf, so it plainly doesn't reach).
      const top = ladderTop + (reaches ? 0.08 : -0.5);
      const topZ = reaches ? LANE.shelf + 0.95 : 0.12;
      const run = LANE.ladderFoot - topZ;
      const long = Math.hypot(run, top);
      const slope = Math.atan2(run, top);
      for (const side of [-1, 1]) {
        const beam = box(pieces.ladder, matte('#a07650'), side * 0.3, top / 2, (LANE.ladderFoot + topZ) / 2, 0.11, long + 0.2, 0.11);
        beam.rotation.x = -slope;
      }
      for (let up = 0.4; up < top - 0.15; up += 0.48) {
        const t = up / top;
        box(pieces.ladder, woodDark, 0, up, LANE.ladderFoot - run * t, 0.6, 0.07, 0.07);
      }
    };
    leans = ladderReaches(s);
    rail(leans);
    group.add(pieces.ladder);
  }

  // The floating platform: a slab that hovers, a little out from the wall. One mesh, slid to where the platform is.
  const slabW = (2 * PLATFORM_HALF_WIDTH * PX_PER_UNIT) / PX;
  const platformY = PLATFORM_HEIGHT * RU;
  const slab = new Group();
  box(slab, matte('#f6f4f0', 0.7), 0, platformY - 0.15, LANE.platform, slabW, 0.3, 2.3);
  const puff = new CylinderGeometry(0.5, 0.2, 0.3, 16);
  geometries.push(puff);
  for (const side of [-1, 1]) {
    const m = new Mesh(puff, matte('#e4e0d8', 0.7));
    m.position.set(side * slabW * 0.3, platformY - 0.45, LANE.platform);
    m.castShadow = true;
    slab.add(m);
  }
  slab.visible = false;
  group.add(slab);

  // The things: each the flat game's own drawing, on a card that stands up and turns to face the camera.
  const cardGeo = new PlaneGeometry(CARD.wide / PX, (CARD.up + CARD.down) / PX);
  cardGeo.translate(0, (CARD.up - CARD.down) / 2 / PX, 0);
  geometries.push(cardGeo);
  interface Card {
    mesh: Mesh;
    ctx: CanvasRenderingContext2D;
    tex: CanvasTexture;
    drawnAt: number;
    x: number;
    z: number;
  }
  const cards = new Map<number, Card>();
  // The things that are shapes: built once each, like the critters.
  interface Shape {
    body: Thing3D;
    x: number;
    z: number;
  }
  const shapes = new Map<number, Shape>();
  const spots = new Map<number, Target>();

  // What a thing gives off (D4): the jambox's notes and waves, the soup's curls of smell, the lava lamp's sparkles, out
  // to the very distance the rules use. The flat game's own drawing of them, on a clear sheet that stands in the room
  // through the thing, along the room, since reach in the rules is along the room. (Seen from an end of the room the
  // sheet is edge on, and the marks don't show.)
  const REACH = { up: 170, down: 30, most: 1400 };
  interface Sheet {
    mesh: Mesh;
    ctx: CanvasRenderingContext2D;
    tex: CanvasTexture;
    half: number;
    sharp: number;
    drawnAt: number;
  }
  const sheets = new Map<number, Sheet>();
  const sheetFor = (id: number, half: number): Sheet => {
    let sh = sheets.get(id);
    if (sh && sh.half === half) return sh;
    if (sh) {
      group.remove(sh.mesh);
      sh.mesh.geometry.dispose();
      (sh.mesh.material as Material).dispose();
      sh.tex.dispose();
    }
    // (A long reach is drawn less sharp, so the sheet stays a size a phone takes.)
    const sharp = half > 500 ? 1 : 1.5;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(2 * half * sharp);
    canvas.height = Math.round((REACH.up + REACH.down) * sharp);
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    const geo = new PlaneGeometry((2 * half) / PX, (REACH.up + REACH.down) / PX);
    geo.translate(0, (REACH.up - REACH.down) / 2 / PX, 0);
    const mat = new MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false });
    const mesh = new Mesh(geo, mat);
    mesh.renderOrder = 2;
    group.add(mesh);
    sh = { mesh, ctx: canvas.getContext('2d')!, tex, half, sharp, drawnAt: -1 };
    sheets.set(id, sh);
    return sh;
  };
  const giving = new Set<number>();
  let looked = false;
  /** Draw what this thing gives off, if anything, on its sheet at (x, up, z). */
  const reachOf = (s: SimState, o: Thing, x: number, up: number, z: number, time: number, inHand: boolean): void => {
    const gives = o.kind === 'jambox' || o.kind === 'lamp' || o.kind === 'soup' ? givesOff(s, o) : null;
    const old = sheets.get(o.id);
    if (!gives || inHand) {
      if (!gives) giving.delete(o.id);
      if (old) old.mesh.visible = false;
      return;
    }
    // Starting up counts like a tap: stronger for a moment (not on the first look at a room that is already going).
    if (!giving.has(o.id)) {
      giving.add(o.id);
      if (looked) noteTap(o.id, time);
    }
    const sh = sheetFor(o.id, Math.min(REACH.most, Math.ceil(gives.range * PX_PER_UNIT) + 40));
    sh.mesh.visible = true;
    sh.mesh.position.set(x, up, z);
    // Twelve times a second is plenty.
    if (time - sh.drawnAt < 0.08) return;
    sh.drawnAt = time;
    const px = roomToPx(o.x);
    const footY = FLOOR_Y - heldLift(s, o);
    sh.ctx.setTransform(1, 0, 0, 1, 0, 0);
    sh.ctx.clearRect(0, 0, sh.ctx.canvas.width, sh.ctx.canvas.height);
    sh.ctx.setTransform(sh.sharp, 0, 0, sh.sharp, sh.sharp * (sh.half - px), sh.sharp * (REACH.up - footY));
    // (The flat drawing skips what is off its screen: here nothing is.)
    view.left = -1e6;
    view.width = 2e6;
    drawReach(sh.ctx, { ...s, objects: [o] }, [px], time);
    sh.tex.needsUpdate = true;
  };
  const cardFor = (o: Thing): Card => {
    let c = cards.get(o.id);
    if (c) return c;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(CARD.wide * CARD.sharp);
    canvas.height = Math.round((CARD.up + CARD.down) * CARD.sharp);
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    textures.push(tex);
    const mat = new MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.02, depthWrite: false, side: DoubleSide, toneMapped: false });
    materials.push(mat);
    const mesh = new Mesh(cardGeo, mat);
    group.add(mesh);
    // Not all at once: each card is drawn again twice a second, and they take turns.
    c = { mesh, ctx: canvas.getContext('2d')!, tex, drawnAt: -1 - (o.id % 10) * 0.05, x: X(o.x), z: LANE.things };
    cards.set(o.id, c);
    return c;
  };

  // The critters, each built once from its look.
  interface Live {
    body: Critter3D;
    x: number;
    z: number;
    heading: number;
    /** Sideways, for looks: what keeps it from standing inside the other one (Rob, 11/27). */
    aside: number;
    /** Where it was last drawn, for taps and its buttons: its middle, and how big round it is. */
    at: { x: number; y: number; z: number; r: number };
    /** The ring under it when it has been called or tapped. */
    called: Mesh;
  }
  const lives = new Map<number, Live>();

  // The rings on the floor (the flat game's own, E1): a dashed one, going round, under the thing the selected critter is
  // looking at, with a ring that spreads from it when you point; a ring under a critter you called or tapped; and, with
  // two in the room, a double dark ring under the selected one. Told apart by shape (dashed, single, double) and by
  // where they are, never by colour alone. Flat on whatever the thing or the critter stands on, so they turn with the room.
  const flat = (colour: string, opacity: number): MeshBasicMaterial => {
    const m = new MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    materials.push(m);
    return m;
  };
  /** A flat ring of radius 1 (to its middle line), lying on the floor. */
  const hoop = (thick: number, material: Material, from = 0, sweep = Math.PI * 2): Mesh => {
    const g = new RingGeometry(1 - thick / 2, 1 + thick / 2, sweep > 3 ? 48 : 5, 1, from, sweep);
    geometries.push(g);
    const m = new Mesh(g, material);
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 2;
    return m;
  };
  const ORANGE = '#e2703a';
  const attend = new Group();
  const attendMat = flat(ORANGE, 0.9);
  {
    const DASHES = 14;
    for (let i = 0; i < DASHES; i++) attend.add(hoop(0.075, attendMat, (i / DASHES) * Math.PI * 2, (Math.PI / DASHES) * 1.05));
  }
  attend.visible = false;
  group.add(attend);
  const pointMat = flat(ORANGE, 0.6);
  const pointRing = hoop(0.06, pointMat);
  pointRing.visible = false;
  group.add(pointRing);
  const calledMat = flat('#6e5ac8', 0.7);
  const chosen = new Group();
  {
    const ink = flat('#2f2a25', 0.85);
    chosen.add(hoop(0.05, ink));
    const outer = hoop(0.032, ink);
    outer.scale.setScalar(1.14);
    chosen.add(outer);
  }
  chosen.visible = false;
  group.add(chosen);
  /** How far above what it lies on a ring is drawn, so it doesn't flicker with the floor. */
  const OVER = 0.035;

  /** How far from the back wall a critter stands: its own lane on the floor, the platform, the shelf, or up the ladder. */
  const depthOf = (me: Critter, lane: number): number => {
    const pet = me.pet;
    if (pet.perch >= 0) return LANE.platform;
    if (pet.perch === HIGH_SHELF) return LANE.shelf;
    if (pet.perch === LADDER) return LANE.ladderFoot - 0.5 - (LANE.ladderFoot - 0.5 - LANE.shelf) * Math.min(1, (pet.up * RU) / ladderTop);
    return LANE.critters[lane % LANE.critters.length]!;
  };
  // Two things at one place on the floor would stand inside each other, now that they are shapes. So the later one
  // steps back toward the wall, and a third steps forward. For looks: the rules have them at one place.
  const step = new Map<number, number>();
  const spread = (s: SimState): void => {
    step.clear();
    const placed: { x: number; at: number }[] = [];
    for (const o of s.objects) {
      if (!o.present || o.on !== -1 || o.kind === 'platform' || o.kind === 'hand' || o.kind === 'fan') continue;
      if (s.critters.some((c) => c.pet.holding === o.id)) continue;
      const x = X(o.x);
      const taken = new Set(placed.filter((p) => Math.abs(p.x - x) < 0.95).map((p) => p.at));
      const at = [0, -1, 0.85, -1.7].find((d) => !taken.has(d)) ?? 0;
      if (at !== 0) step.set(o.id, at);
      placed.push({ x, at });
    }
  };

  /** How far from the back wall a thing stands: held, it is just in front of its holder. */
  const depthOfThing = (o: Thing, s: SimState): number => {
    const holder = s.critters.find((c) => c.pet.holding === o.id);
    if (holder) return (lives.get(holder.id)?.z ?? LANE.critters[0]!) + 1.05;
    if (o.on === -1) return LANE.things + (step.get(o.id) ?? 0);
    if (wallSpotIndex(o.on) >= 0) return LANE.wall;
    if (o.on === HIGH_SHELF || o.on === LOW_SHELF) return LANE.shelf - 0.15;
    return LANE.platform + 0.4;
  };

  let focus = width / 2;

  const self: Room3D = {
    group,
    width,
    state: s,
    carry: null,
    listening: false,
    update(s: SimState, time: number, dt: number, yaw: number): void {
      const ease = Math.min(1, dt * 10);
      // The walls nearest the camera hide. (The camera stands toward +z at yaw 0, toward +x at a quarter turn.)
      const cx = Math.sin(yaw);
      const cz = Math.cos(yaw);
      front.visible = cz < -0.05;
      back.visible = cz > -0.05;
      right.visible = cx < 0.05;
      left.visible = cx > -0.05;

      if (pieces && s.structure) {
        pieces.highShelf.position.x = X(s.structure.highShelf);
        pieces.lowShelf.position.x = X(s.structure.lowShelf);
        pieces.stoop.position.x = X(s.structure.stoop);
        pieces.ladder.position.x = X(s.structure.ladder);
        if (ladderReaches(s) !== leans) {
          leans = !leans;
          rail(leans);
        }
      }

      // The things.
      spread(s);
      const seen = new Set<number>();
      slab.visible = false;
      for (const o of s.objects) {
        if (o.kind === 'hand') continue;
        if (o.kind === 'platform') {
          slab.visible = o.present;
          slab.position.x = X(o.x);
          slab.position.y = 0.05 * Math.sin(time * 1.4);
          continue;
        }
        if (!o.present) continue;
        seen.add(o.id);
        const inHand = self.carry && self.carry.id === o.id ? self.carry : null;
        const up = inHand ? inHand.y : heldLift(s, o) / PX;
        const make = SHAPES[o.kind];
        if (make) {
          let sh = shapes.get(o.id);
          if (!sh) {
            sh = { body: make(), x: X(o.x), z: depthOfThing(o, s) };
            group.add(sh.body.group);
            shapes.set(o.id, sh);
          }
          sh.x = inHand ? inHand.x : sh.x + (X(o.x) - sh.x) * ease;
          if (!inHand) sh.z += (depthOfThing(o, s) - sh.z) * ease;
          sh.body.group.position.set(sh.x, up, sh.z);
          sh.body.update(s, o, time, yaw);
          const top = sh.body.top;
          spots.set(o.id, { kind: 'thing', id: o.id, x: sh.x, y: up + top / 2, z: sh.z, r: Math.max(sh.body.half, top / 2), top: up + top, foot: up });
          reachOf(s, o, sh.x, up, sh.z, time, !!inHand);
          continue;
        }
        const c = cardFor(o);
        c.x = inHand ? inHand.x : c.x + (X(o.x) - c.x) * ease;
        if (!inHand) c.z += (depthOfThing(o, s) - c.z) * ease;
        // (The flat game stands a thing a little below its floor line, on the floor's band: here that is the floor itself.)
        c.mesh.position.set(c.x, up + SUNK, c.z);
        reachOf(s, o, c.x, up, c.z + 0.02, time, !!inHand);
        {
          const [high, half] = CARD_SIZE[o.kind] ?? [60, 34];
          spots.set(o.id, { kind: 'thing', id: o.id, x: c.x, y: up + high / 2 / PX, z: c.z, r: Math.max(half, high / 2) / PX, top: up + high / PX, foot: up });
        }
        c.mesh.rotation.y = yaw;
        if (time - c.drawnAt > 0.5) {
          c.drawnAt = time;
          const px = roomToPx(o.x);
          c.ctx.setTransform(1, 0, 0, 1, 0, 0);
          c.ctx.clearRect(0, 0, c.ctx.canvas.width, c.ctx.canvas.height);
          c.ctx.setTransform(CARD.sharp, 0, 0, CARD.sharp, CARD.sharp * (CARD.wide / 2 - px), CARD.sharp * (CARD.up - FLOOR_Y));
          drawThing(c.ctx, s, o, px, time);
          c.tex.needsUpdate = true;
        }
      }
      for (const [id, c] of cards) c.mesh.visible = seen.has(id);
      for (const [id, sh] of shapes) sh.body.group.visible = seen.has(id);
      for (const id of spots.keys()) if (!seen.has(id)) spots.delete(id);
      for (const [id, sh] of sheets) if (!seen.has(id)) sh.mesh.visible = false;
      looked = true;

      // The critters.
      const here = new Set<number>();
      const stood: { me: Critter; pose: ReturnType<typeof poseFor>; live: Live; x: number; y: number; z: number; r: number; aside: number }[] = [];
      let lane = 0;
      for (const me of s.critters) {
        const gone = me.pet.dead && me.pet.diedAt >= 0 && (s.tick - me.pet.diedAt) / TICK_HZ > 3;
        if (gone) continue;
        here.add(me.id);
        const pose = poseFor(s, roomToPx(me.pet.x), time, self.listening, me);
        let live = lives.get(me.id);
        if (!live) {
          // (Its own material: each critter's called ring fades on its own.)
          live = { body: buildCritter(me.genome.look), x: pose.x / PX, z: depthOf(me, lane), heading: NaN, aside: 0, at: { x: 0, y: 0, z: 0, r: 1 }, called: hoop(0.055, calledMat.clone()) };
          materials.push(live.called.material as Material);
          live.called.visible = false;
          group.add(live.called);
          group.add(live.body.group);
          lives.set(me.id, live);
        }
        live.x += (pose.x / PX - live.x) * ease;
        // On the bed or the trampoline (the flat game says so by how high it stands): it is on the thing itself, at
        // the thing's depth and on its top, not in its own lane in front of it.
        // (And asleep at the bed, it lies on the bed: the flat game lays it on the floor in front, which a bed with a
        // real top doesn't need.)
        const bed = me.pet.perch < 0 && CLASSES[me.pet.attention] === 'bed' && VERBS[me.pet.action] === 'rest' && me.pet.phase === 'act' ? s.objects.find((o) => o.cls === me.pet.attention && o.present && o.on === -1) : undefined;
        const inBed = !!bed && Math.abs(bed.x - me.pet.x) < 6;
        const onTop = me.pet.perch < 0 && (inBed || pose.stand === BED_TOP || pose.stand === TRAMPOLINE_TOP) ? (pose.stand === TRAMPOLINE_TOP ? ON_TRAMPOLINE : ON_BED) : null;
        live.z += ((onTop ? LANE.things : depthOf(me, lane)) - live.z) * Math.min(1, dt * 5);
        stood.push({ me, pose, live, x: live.x, y: onTop ?? pose.stand / PX, z: live.z, r: me.genome.look.size, aside: 0 });
        lane++;
      }
      // Two never stand inside each other (Rob, 11/27: "the critters can currently completely overlap each other").
      // The rules can have both at one place: on the floor each has its own lane, a body apart. Where there is one
      // lane only (a shelf, the platform, the ladder) they step apart sideways. For looks: the rules don't know.
      for (let i = 0; i < stood.length; i++) {
        for (let j = i + 1; j < stood.length; j++) {
          const a = stood[i]!;
          const b = stood[j]!;
          const need = (a.r + b.r) * 0.98;
          if (Math.abs(a.y - b.y) > need * 0.8) continue;
          const dz = b.z - a.z;
          // (And never one straight behind the other, where the one in front would hide the other's face: at least
          // two thirds of a body to the side.)
          const apart = Math.max(Math.abs(dz) < need ? Math.sqrt(need * need - dz * dz) : 0, need * 0.65);
          const dx = b.x - a.x;
          if (Math.abs(dx) >= apart) continue;
          // (Which side each takes: the side it is already on; at the very same place, the lower id to the left.)
          const side = Math.abs(dx) > 0.02 ? Math.sign(dx) : a.live.aside <= b.live.aside ? 1 : -1;
          const short = (apart - Math.abs(dx)) / 2;
          a.aside -= side * short;
          b.aside += side * short;
        }
      }
      let first = true;
      const sel = s.critters.length ? selectedOf(s) : null;
      const two = living(s).length > 1;
      chosen.visible = false;
      for (const c of stood) {
        const { me, pose, live } = c;
        live.aside += (c.aside - live.aside) * Math.min(1, dt * 6);
        const x = live.x + live.aside;
        // It walks along the room, but turned three-quarters toward the side the camera is on, so its face shows from
        // the front of the room or from behind it; called, it faces the camera; climbing, the wall.
        const along = me.pet.facing >= 0 ? 1 : -1;
        const side = along * (pose.puppet.action === 'walking' ? 1.05 : 0.7);
        const want = pose.puppet.front ? yaw : pose.puppet.action === 'climbing' ? Math.PI : cz >= 0 ? side : Math.PI - side;
        if (Number.isNaN(live.heading)) live.heading = want;
        // (The short way round.)
        const turn = Math.atan2(Math.sin(want - live.heading), Math.cos(want - live.heading));
        live.heading += turn * Math.min(1, dt * 7);
        live.body.group.position.set(x, c.y, live.z);
        live.body.group.rotation.y = live.heading;
        live.body.update({ ...pose.puppet, time });
        live.at = { x, y: c.y + ((pose.lift ?? 0) / PX) + c.r * 1.05, z: live.z, r: c.r * 1.1 };
        // Called or tapped: a ring under it, wide at first and closing in as it fades.
        const attending = me.pet.dead ? 0 : Math.max(me.brain.called, me.brain.selected);
        live.called.visible = attending > 0.05;
        if (live.called.visible) {
          live.called.position.set(x, c.y + OVER, live.z);
          live.called.scale.setScalar(c.r * (1.24 + (1 - attending) * 0.6));
          (live.called.material as MeshBasicMaterial).opacity = Math.min(0.7, attending);
        }
        // With two in the room, the selected one has the double ring at its feet.
        if (two && me === sel && !me.pet.dead) {
          chosen.visible = true;
          chosen.position.set(x, c.y + OVER * 0.7, live.z);
          chosen.scale.setScalar(c.r * 1.16 + 0.16);
        }
        if (first && !me.pet.dead) {
          focus = live.x;
          first = false;
        }
      }
      // What the selected critter is looking at: the dashed ring under that thing, going round.
      const eyed = sel && !sel.pet.dead && sel.pet.attention >= 0 ? s.objects.find((o) => o.cls === sel.pet.attention) : undefined;
      const under = eyed ? spots.get(eyed.id) : undefined;
      attend.visible = !!under;
      pointRing.visible = false;
      if (under && sel) {
        const r = Math.min(1.25, Math.max(0.62, under.r * 0.95));
        attend.position.set(under.x, under.foot + OVER, under.z);
        attend.scale.setScalar(r);
        attend.rotation.y = -time * 0.5;
        const pointed = sel.brain.pointed[sel.pet.attention] ?? 0;
        if (pointed > 0.05) {
          pointRing.visible = true;
          pointRing.position.set(under.x, under.foot + OVER, under.z);
          pointRing.scale.setScalar(r * (1 + (1 - pointed) * 0.7));
          pointMat.opacity = Math.min(0.6, pointed);
        }
      }
      for (const [id, live] of lives) {
        if (here.has(id)) continue;
        group.remove(live.called);
        group.remove(live.body.group);
        live.body.dispose();
        lives.delete(id);
      }
    },
    focusX: () => focus,
    handles(): Handle[] {
      const st = self.state.structure;
      if (!st) return [];
      const out: Handle[] = [];
      for (const piece of ['highShelf', 'lowShelf'] as const) {
        const d = PIECE_DEFS[piece];
        const half = (d.half * PX_PER_UNIT) / PX;
        const y = d.height * RU - 0.13;
        out.push({ piece, a: { x: X(st[piece]) - half, y, z: LANE.shelf + 0.6 }, b: { x: X(st[piece]) + half, y, z: LANE.shelf + 0.6 }, near: 0.45 });
      }
      {
        const d = PIECE_DEFS.stoop;
        const half = (d.half * PX_PER_UNIT) / PX;
        const z = (LANE.things + ROOM_DEPTH) / 2 - 0.5;
        out.push({ piece: 'stoop', a: { x: X(st.stoop) - half, y: d.height * RU, z }, b: { x: X(st.stoop) + half, y: d.height * RU, z }, near: 1.5 });
      }
      out.push({ piece: 'ladder', a: { x: X(st.ladder), y: 0, z: LANE.ladderFoot }, b: { x: X(st.ladder), y: ladderTop, z: LANE.shelf + 0.5 }, near: 0.5 });
      return out;
    },
    targets(): Target[] {
      const out: Target[] = [...spots.values()];
      for (const [id, live] of lives) out.push({ kind: 'critter', id, x: live.at.x, y: live.at.y, z: live.at.z, r: live.at.r, top: live.at.y + live.at.r, foot: live.at.y - live.at.r });
      return out;
    },
    dispose(): void {
      for (const live of lives.values()) live.body.dispose();
      for (const sh of shapes.values()) sh.body.dispose();
      for (const sh of sheets.values()) {
        sh.mesh.geometry.dispose();
        (sh.mesh.material as Material).dispose();
        sh.tex.dispose();
      }
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
  return self;
}
