// The room in 3D, with the live game in it (pass 3D, slice 2; research/3d-prototype.md, A2, B3, C5, D1).
//
// The room has a real floor (RR, the roaming room): the rules say where a critter or a thing is along the room and how
// deep into it, and this draws it there. Depth here is the rules' own, through `Z`. (A room with no depth, the flat
// game's, has everything on one line down its middle; this page no longer opens one.)
//
// What is real 3D here: the floor, the four walls and the windows, the mat, the stoop, the ladder, the two shelves, the
// wall spots, the floating platform, and the critters (critter3d.ts, posed by the game's own `poseFor`).
// The things: five are shapes (things3d.ts, slice 3). Each of the rest is still the flat game's own drawing of it on a
// card that stands up and turns to face the camera, a paper cut-out, until slice 5 builds them.
//
// Lengths: 50 stage pixels of the flat game are one unit here, as for the critter, so the flat game's numbers carry over.

import { BoxGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, RingGeometry, SRGBColorSpace, Shape, ShapeGeometry, SphereGeometry, Sprite, SpriteMaterial, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import type { BufferGeometry, Camera, Material, Texture } from 'three';
import { CLASSES, FLOOR, living, HIGH_SHELF, LADDER, LOW_SHELF, PIECE_DEFS, PLATFORM_HALF_WIDTH, PLATFORM_HEIGHT, ROOMS, TICK_HZ, VERBS, WALL_SPOT_HEIGHT, ladderReaches } from '../core/index.ts';
import { SLIDING } from '../core/world.ts';
import { apart } from '../core/place.ts';
import { bowlSpot, standOnUnder } from '../core/room.ts';
import { STOOP_DEPTH_HALF, wallSpotIndex } from '../core/world.ts';
import type { Critter, SimEvent, SimState } from '../core/index.ts';
import { givesOffAll, goesWith, togethers } from '../core/reach.ts';
import { poseFor, selectedOf } from '../view/render/critter.ts';
import { drawReach, noteTap } from '../view/render/reach.ts';
import { BED_TOP, FLOOR_Y, PX_PER_UNIT, TRAMPOLINE_TOP, pxToRoom, roomToPx, view, worldWidthPx } from '../view/render/stage.ts';
import { COURT, DECKS, FENCE, inArc, slideDistance } from '../core/hearth.ts';
import { chuteY, DECK_SURF } from '../mock3d/hearth.ts';
import { buildHearthScenery } from './hearth3d.ts';
import { fireLeft } from '../core/things/fire.ts';
import { BASKET_DRAWS, BOWL_AT, BOWL_TARGET, LIVING_SHAPES, basketNest, beginGarden, buildBowl, endGarden, fadeGarden, groundUnder, heardGarden, noteDry, notePerk, notePour, showNest } from './garden3d.ts';
import { makeSplashes } from './pour3d.ts';
import { gongLook, noteRang } from './gong3d.ts';
import { LOUDS } from '../core/louds.ts';
import { HEDGE, NEST, PLACE } from '../core/garden.ts';
import { drawThing, heldLift } from '../view/render/things.ts';
import { buildCritter } from './critter3d.ts';
import type { Critter3D } from './critter3d.ts';
import { SHAPES } from './things3d.ts';
import { HANG, crook, noteBounce, seatNow, sinceBounce } from './ht3d.ts';
import { leafPlatform, poseLeaf } from '../mock3d/ht-shapes.ts';
import { HOOK, hookIndex } from '../core/world.ts';
import { HOOK_DROP, HOOK_REACH } from '../core/hearth.ts';
import type { Thing3D } from './things3d.ts';

type Thing = SimState['objects'][number];

/** Stage pixels to a unit. */
const PX = 50;
/** A room unit (the rules' own length) in units here. */
const RU = PX_PER_UNIT / PX;
const WALL_HIGH = FLOOR_Y / PX;
/** How deep a room with no depth in its rules is drawn (the flat game's rooms), front to back. */
const FLAT_DEPTH = 7.6;
/** How far out from the back wall a spot at depth 0 is drawn (a wall spot's ring), and the floor past the deepest spot. */
const Z_BACK = 0.35;
const Z_FRONT = 0.9;
/** How far a board reaches each side of its line into the room: a shelf on the wall, and one standing free on legs. */
const BOARD = { wall: 0.75, free: 1.05 };
/** A shelf this near the back wall (units) hangs on it; further out it stands on legs. */
const HANGS_WITHIN = 2.4;
/** How far in front of its own depth the ladder's foot stands, so it leans. */
const LADDER_OUT = 0.55;
/** How high a piece in move mode is lifted off the floor. */
const LIFT = 0.15;

/** A thing's card: how much of the flat drawing it shows round the thing's foot (stage pixels), and how sharp. */
const CARD = { wide: 260, up: 235, down: 45, sharp: 1.5 };

/** How far below the floor line the flat game draws a thing's foot, in units. */
const SUNK = 10 / PX;

/** How high a critter is on the bed's mattress (sunk in a little) and on the trampoline's mat, as the shapes are built. */
const ON_BED = 0.74;
/** How far the mattress's top is over where a critter lies on it: what a thing put on the bed stands on. */
const MATTRESS_OVER = 0.88 - ON_BED;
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
  /** GF: it hangs up off what it stands on (a fruit on its plant, a flower on its stalk): rings go round its middle. */
  hangs?: boolean;
}

/** A piece of the room's structure, or the floating platform, for its Move button: a line from `a` to `b`, and how near it (units) counts as on it. */
export interface Handle {
  piece: 'stoop' | 'ladder' | 'lowShelf' | 'highShelf' | 'platform';
  /** The platform's id (the pieces have none). */
  id: number;
  a: { x: number; y: number; z: number };
  b: { x: number; y: number; z: number };
  near: number;
  /** Where it stands on the floor plan, and about how far it reaches round that, for the mark under it while it is moved. */
  at: { x: number; z: number };
  half: number;
}

/** A surface a thing can be put up on, as the line of its top: a shelf, the platform, a wall spot. */
export interface Surface3D {
  /** The rules' level: the platform's id, a shelf, a wall spot. */
  on: number;
  a: { x: number; y: number; z: number };
  b: { x: number; y: number; z: number };
  /** How far its top reaches each side of its line, front to back (a wall spot: none). */
  half: number;
  /** How high a thing's foot is drawn when it is on it. */
  foot: number;
  /** A wall spot: its line is the ring on the back wall, not a top to stand on. */
  wall: boolean;
  /** HH: a wall spot out in the room, on a post (the Hearth's torch): `a` is its ring, met by the finger's line passing near it. */
  post?: boolean;
  /** HH: a floor with an area (the Hearth's bedroom deck), at `a.y`: is this spot (units here) on it? Its line is then unused. */
  area?: (x: number, z: number) => boolean;
  /** HT: a lantern hook: `a` is its hang point, met by the finger's line passing near it (a lantern or a jar hangs there). */
  hook?: boolean;
}

/** Where a carried thing (or a piece being moved) will come down: a spot on what it lies on, and how big round. */
export interface Landing {
  x: number;
  y: number;
  z: number;
  r: number;
  /** On a wall spot: the mark stands on the wall, round the ring. */
  wall?: boolean;
  /** The level it lands on (the floor is -1), for the rings of what the carried thing goes with. None: it goes to a critter or into the ice box. */
  on?: number;
}

/** How tall and half how wide each thing on a card is drawn (stage pixels), for taps. The rest are about 60 by 34. */
const CARD_SIZE: Partial<Record<string, [number, number]>> = {
  bed: [44, 78], trampoline: [40, 78], lamp: [112, 26], fountain: [92, 62], icebox: [84, 46], breadbox: [62, 46], torch: [92, 22], urn: [58, 24],
  ball: [40, 22], bread: [34, 28], food: [34, 18], fruit: [26, 16], leaf: [16, 16], flower: [22, 16], jack: [64, 30], doll: [64, 28], fan: [56, 34],
};

export interface Room3D {
  group: Group;
  /** Its length, and how deep it is front to back, in units. */
  width: number;
  depth: number;
  /** A depth here (units from the back wall) as the rules' own (room units into the room), and the other way. */
  roomZ(z: number): number;
  floorZ(roomZ: number): number;
  /** The state it was built for: a new game (a crash, a reset) needs a new room. */
  state: SimState;
  /** Show the game as it is now. `yaw` is which way round the camera stands, so walls can hide and cards can turn. */
  update(s: SimState, time: number, dt: number, yaw: number): void;
  /** Where on the floor the first living critter is (along the room, and from the back wall), for the camera to follow. */
  focus(): { x: number; z: number };
  /** A thing in the player's hand (being dragged): it is drawn with its foot here, not where the rules have it. */
  carry: { id: number; x: number; y: number; z: number } | null;
  /** What a thing can be put up on (E2): each surface's top as a line, and the level the rules call it. */
  surfaces(): Surface3D[];
  /** The player is saying something (typing, or a word just sent): the critters prick up, as in the flat game. */
  listening: boolean;
  /** Where the thing in the player's hand, or the piece being moved, will come down: a mark is drawn there. */
  landing: Landing | null;
  /**
   * GF: the fishbowl being moved (its Move button): drawn lifted a little at (x, z), units here, and pale where it can't
   * land (`fits` false). None: it stands where the rules have it.
   */
  bowlMove: { x: number; z: number; fits: boolean } | null;
  /** GF step B: the gong being moved (its Move button), as the bowl: lifted at (x, z), pale where it can't land. */
  gongMove: { id: number; x: number; z: number; fits: boolean } | null;
  /** GF: what the rules just said (the can poured: the can tips, a puddle, a cool puff, steam off a fire put out). */
  heard(events: readonly SimEvent[]): void;
  /** GF step C: the empty can (its id) held still over something: it tips and shakes dry, an outlined drop over it. */
  dry(id: number): void;
  /** A piece in move mode: it is drawn lifted a little, and what is on a shelf with it. */
  raised: 'stoop' | 'ladder' | 'lowShelf' | 'highShelf' | null;
  /** The pieces of the room (and the floating platform) that have a Move button, each as the line a finger has to be near. */
  handles(): Handle[];
  /** What a tap can land on, as last drawn. */
  targets(): Target[];
  /** HH: the Hearth (no walls; its scenery from the mock-up; the deck for the high shelf). */
  hearth: boolean;
  /** Where on the ground a thing put down at (x, z) comes down (units here): inside the walls, or in the Hearth inside the fence and off the ramp. */
  floorSpot(x: number, z: number): { x: number; z: number };
  /** Before each picture (HH): the tree's crown fades when the camera is close, or when it would hide a critter or the
   *  selected thing; the platforms fade when they would hide those, the thing in the hand or `also` (the tapped thing),
   *  or when `under` (the camera low, looking in under the deck). */
  look(camera: Camera, close: boolean, dt: number, under?: boolean, also?: { x: number; y: number; z: number }[]): void;
  /** HH: how many draws the platforms take and how whole they are now, for checking. */
  platforms: { meshes: number; shown(): number } | null;
  /** The phone's numbers (HH): how many scenery meshes were merged into how many. */
  merged: { from: number; to: number } | null;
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
  // Depth (RR): the rules' own. `Z` is how far from the back wall a depth is drawn. (A room with no depth: its middle.)
  const deep = (room.depth ?? 0) > 0;
  const ROOM_DEPTH = deep ? Z_BACK + room.depth! * RU + Z_FRONT : FLAT_DEPTH;
  const Z = (roomZ: number | undefined): number => (deep ? Z_BACK + (roomZ ?? 0) * RU : ROOM_DEPTH / 2);
  const roomZ = (z: number): number => (deep ? (z - Z_BACK) / RU : 0);
  // HH: the Hearth, the fire-ring courtyard: no walls, its own scenery, the bedroom deck in place of the high shelf.
  const hearthy = s.room === 'hearth';
  /** How far over a level the planks' top is, in the Hearth (units): what a thing or a critter on a deck or the ramp stands on. */
  const deckTop = DECK_SURF * RU;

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

  const back = new Group();
  const front = new Group();
  const left = new Group();
  const right = new Group();
  group.add(back, front, left, right);
  // HH: the Hearth has no walls, tiles or windows: its scenery is the mock-up's courtyard, whimsy, fence and Garden
  // (hearth3d.ts), put so its spots are the rules' own (its middle along x at the room's 90, its back at depth 0).
  const scenery = hearthy ? buildHearthScenery({ merge: !new URLSearchParams(location.search).has('nomerge'), gardenShadows: new URLSearchParams(location.search).has('nomerge') }) : null;
  if (scenery) {
    scenery.group.position.set(X(COURT.cx), 0, Z(0));
    group.add(scenery.group);
  }
  // GB: the fishbowl on its stump, its water at the rules' level (the Hearth's scenery leaves it to the game).
  const bowl = hearthy && s.garden ? buildBowl(X(BOWL_AT.x), Z(BOWL_AT.z)) : null;
  if (bowl) group.add(bowl.group);
  // GF: the can's pour: a puddle, a cool puff, steam (pour3d.ts). Heard between pictures, shown at the next.
  const splashes = makeSplashes();
  group.add(splashes.group);
  let news: SimEvent[] = [];
  let dried: number | null = null;

  if (!hearthy) {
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
  // through it the sky, a few clouds and green hills.
  // (The patch of sun on the floor under each is gone: Rob, 11/27, "blank window pane artifacts on the floor that look
  // strange". On his phone they were hard white squares: Safari doesn't soften a painted picture's edges.)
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
  const WIN_LOW = (FLOOR_Y - 160) / PX;
  const WIN_HIGH = (FLOOR_Y - 50) / PX;
  /** A window in a wall: `g` is the wall's group, built facing the room along +z from its middle, then turned and put in place. */
  const windowIn = (wall: Group, wide: number, place: (w: Group) => void): void => {
    const w = new Group();
    const cy = (WIN_LOW + WIN_HIGH) / 2;
    const high = WIN_HIGH - WIN_LOW;
    box(w, frameMat, 0, cy, 0.04, wide + 0.34, high + 0.34, 0.12, false);
    const pane = new PlaneGeometry(wide, high);
    geometries.push(pane);
    const glass = new Mesh(pane, paneMat);
    glass.position.set(0, cy, 0.105);
    w.add(glass);
    box(w, frameMat, 0, cy, 0.11, 0.1, high, 0.04, false);
    box(w, frameMat, 0, cy, 0.11, wide, 0.1, 0.04, false);
    box(w, trimMat, 0, WIN_LOW - 0.2, 0.14, wide + 0.6, 0.1, 0.3, false);
    place(w);
    wall.add(w);
  };
  for (const [a, b] of room.windows) windowIn(back, X(b) - X(a), (w) => w.position.set((X(a) + X(b)) / 2, 0, 0));
  // (RR: and in an end wall, from where to where into the room.)
  for (const win of deep ? (room.sideWindows ?? []) : []) {
    const [a, b] = win.z;
    const isLeft = win.wall === 'left';
    windowIn(isLeft ? left : right, Z(b) - Z(a), (w) => {
      w.rotation.y = isLeft ? Math.PI / 2 : -Math.PI / 2;
      w.position.set(isLeft ? 0 : width, 0, (Z(a) + Z(b)) / 2);
    });
  }

  // The play mat the ball stays on: a soft rug with round corners, a darker rim and a stitched line inside it.
  {
    const [a, b] = room.mat;
    const x0 = (roomToPx(a) - 34) / PX;
    const x1 = (roomToPx(b) + 34) / PX;
    const w = x1 - x0;
    // (RR: a patch of the floor, as deep as the rules' mat; in a room with no depth, most of the floor's depth.)
    const [z0, z1] = deep && room.matZ ? [Z(room.matZ[0]) - 0.6, Z(room.matZ[1]) + 0.6] : [ROOM_DEPTH * 0.3, ROOM_DEPTH - 0.4];
    const d = z1 - z0;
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
    rug.position.set((x0 + x1) / 2, 0.012, (z0 + z1) / 2);
    rug.receiveShadow = true;
    group.add(rug);
  }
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
  /** HH: a wall spot out in the room (GF: the Hearth's torch, on its standing stone): where it stands and how high it holds the torch (units). */
  const postOf = (i: number, now: SimState): { x: number; z: number; top: number } | null => {
    const at = room.wallSpotsAt?.[i];
    const x = (now.wallSpots ?? room.wallSpots ?? [])[i];
    return at && typeof x === 'number' ? { x: X(x), z: Z(at.z), top: at.height * RU } : null;
  };
  // (GF: the Hearth's torch stands in an iron bracket on top of its standing stone, drawn with the stone in the
  // scenery, mock3d/hearth.ts; its wall spot is only the ring a carried torch lands in, `postOf`.)
  for (const at of hearthy ? [] : (room.wallSpots ?? [])) {
    const spot = new Group();
    spot.position.set(X(at), spotY, 0);
    box(spot, iron, 0, -0.38, 0.05, 0.36, 0.6, 0.1);
    box(spot, iron, 0, -0.12, Z_BACK / 2, 0.07, 0.07, Z_BACK);
    const hoop = new Mesh(ring, iron);
    hoop.rotation.x = Math.PI / 2;
    hoop.position.set(0, 0.2, Z_BACK);
    hoop.castShadow = true;
    spot.add(hoop);
    box(spot, iron, 0, 0.03, Z_BACK, 0.07, 0.34, 0.07);
    group.add(spot);
  }

  /**
   * A shelf: a board, its top `height` room units up, its middle line at the group's own place. Near the back wall it
   * hangs on it, on two brackets (built again when it is dragged out or back: `hang`); out in the room (RR) it stands
   * on four legs, a loft you can walk under.
   */
  const shelf = (half: number, height: number, lights = false): { g: Group; hang: (z: number) => void; hung: boolean | null } => {
    const g = new Group();
    const w = (half * PX_PER_UNIT + 8) / PX;
    const top = height * RU;
    const out = { g, hung: null as boolean | null, hang: (_z: number): void => {} };
    out.hang = (z: number): void => {
      const hung = z < HANGS_WITHIN;
      if (hung === out.hung) return;
      out.hung = hung;
      g.clear();
      if (hung) {
        // (From the wall out to a little past its line.)
        const deepBy = z + BOARD.wall;
        box(g, wood, 0, top - 0.13, BOARD.wall - deepBy / 2, 2 * w, 0.26, deepBy);
        for (const side of [-1, 1]) box(g, woodDark, side * w * 0.62, top - 0.6, -z + deepBy * 0.3, 0.1, 0.68, deepBy * 0.6);
        if (lights) stringLights(g, w - 0.12, top - 0.26, BOARD.wall - 0.06);
      } else {
        box(g, wood, 0, top - 0.13, 0, 2 * w, 0.26, 2 * BOARD.free);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, woodDark, sx * (w - 0.12), (top - 0.26) / 2, sz * (BOARD.free - 0.12), 0.14, top - 0.26, 0.14);
        // (A rail along the back and the ends, so it reads as somewhere to stand.)
        box(g, woodDark, 0, top + 0.3, -BOARD.free + 0.05, 2 * w, 0.07, 0.07);
        for (const sx of [-1, 1]) box(g, woodDark, sx * (w - 0.05), top + 0.15, -BOARD.free + 0.05, 0.07, 0.3, 0.07);
        if (lights) stringLights(g, w - 0.12, top - 0.26, BOARD.free - 0.06);
      }
    };
    group.add(g);
    return out;
  };
  const st = s.structure;
  /** How deep each piece is: the rules' own, in a room with depth. */
  const pieceZ = (piece: 'stoop' | 'ladder' | 'lowShelf' | 'highShelf', now: SimState): number => (deep ? Z(now.structureZ?.[piece]) : piece === 'stoop' ? ROOM_DEPTH * 0.62 : piece === 'ladder' ? 2.3 : 1.1);
  const pieces = st
    ? {
        highShelf: shelf(PIECE_DEFS.highShelf.half, PIECE_DEFS.highShelf.height, true),
        lowShelf: shelf(PIECE_DEFS.lowShelf.half, PIECE_DEFS.lowShelf.height),
        stoop: new Group(),
        ladder: new Group(),
      }
    : null;
  const ladderTop = PIECE_DEFS.ladder.height * RU;
  let rail: (reaches: boolean, run: number) => void = () => {};
  let leans = false;
  let leanRun = NaN;
  /** Where the ladder's foot and its top are, front to back: it leans from in front of its own depth up to the shelf's front edge. */
  const ladderLine = (now: SimState): { foot: number; top: number } => {
    const foot = pieceZ('ladder', now) + LADDER_OUT;
    const shelfZ = pieceZ('highShelf', now);
    const edge = shelfZ + (pieces?.highShelf.hung ? BOARD.wall : BOARD.free);
    return ladderReaches(now) ? { foot: Math.max(foot, edge + 0.35), top: edge } : { foot, top: foot - 0.5 };
  };
  if (pieces) {
    // The stoop: a low wooden step on the floor.
    const w = (PIECE_DEFS.stoop.half * PX_PER_UNIT + 8) / PX;
    const h = PIECE_DEFS.stoop.height * RU;
    if (hearthy) {
      // (HH: in the courtyard the stoop is a low flat stone, as the pantry's paving is.)
      const g = new CylinderGeometry(1, 1.05, h, 24);
      g.translate(0, h / 2, 0);
      g.scale(w, 1, STOOP_DEPTH_HALF * RU + 0.15);
      geometries.push(g);
      const m = new Mesh(g, matte('#c3b8a6', 0.92));
      m.castShadow = m.receiveShadow = true;
      pieces.stoop.add(m);
    } else box(pieces.stoop, wood, 0, h / 2, 0, 2 * w, h, deep ? 2 * STOOP_DEPTH_HALF * RU + 0.3 : ROOM_DEPTH * 0.6);
    group.add(pieces.stoop);

    // (Built again when it is dragged to or away from the shelf: reaching it and not reaching it are two shapes.)
    rail = (reaches: boolean, run: number): void => {
      pieces.ladder.clear();
      // The ladder: two rails and their rungs, leaning from the floor (the group's own place) back to the high shelf's
      // edge, or standing a little short of it when it stands away from the shelf, so it plainly doesn't reach.
      const top = ladderTop + (reaches ? 0.08 : -0.5);
      const long = Math.hypot(run, top);
      const slope = Math.atan2(run, top);
      for (const side of [-1, 1]) {
        const beam = box(pieces.ladder, matte('#a07650'), side * 0.3, top / 2, -run / 2, 0.11, long + 0.2, 0.11);
        beam.rotation.x = -slope;
      }
      for (let up = 0.4; up < top - 0.15; up += 0.48) {
        const t = up / top;
        box(pieces.ladder, woodDark, 0, up, -run * t, 0.6, 0.07, 0.07);
      }
    };
    group.add(pieces.ladder);
    // (HH: the Hearth's up-high level is the bedroom deck and its way up the ramp, both the scenery's: no shelf, no ladder.)
    if (hearthy) pieces.highShelf.g.visible = pieces.ladder.visible = false;
  }

  // The floating platform (HT): a giant leaf that hovers, a little out from the wall, the mock-up's own (mock3d/ht-shapes.ts),
  // its walk surface at the platform's top. It bobs, tips a little toward a critter on it, and dips under a bounce.
  const slabW = (2 * PLATFORM_HALF_WIDTH * PX_PER_UNIT) / PX;
  const platformY = PLATFORM_HEIGHT * RU;
  const slab = leafPlatform();
  slab.visible = false;
  group.add(slab);
  const leafNode = slab.getObjectByName('leaf');
  /** How far the leaf's top is drawn off the platform's top `dx` room units along it from its middle, now (units). */
  const leafDy = (dx: number): number => (leafNode ? (leafNode.position.y + dx * Math.sin(leafNode.rotation.z)) * RU : 0);
  /** Each critter's jump on the stool or the leaf, while it lasts: which, and how far through. To see it land. */
  const jumps = new Map<number, { id: number; progress: number }>();
  // HT: a lantern hook standing on the ground (the fountain's shepherd's crook); the others hang from the scenery.
  const crooks = hearthy ? (room.hooks ?? []).filter((h) => h.y <= HOOK_REACH).map((h) => {
    const c = crook(h.y);
    c.group.position.set(X(h.x), 0, Z(h.z));
    group.add(c.group);
    return c;
  }) : [];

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

  // What a thing gives off (D4; AV: everything the rules give it, sound, light, smell, warmth, cold, the fan's wind), out
  // to the very distance the rules use, the sheet as wide as its longest reach. The flat game's own drawing of them, on a clear sheet that stands in the room
  // through the thing and turns to face you: reach in the rules is a round now (RR), so any upright slice through the
  // thing shows it truly.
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
  const reachOf = (s: SimState, o: Thing, x: number, up: number, z: number, time: number, inHand: boolean, yaw: number): void => {
    const all = givesOffAll(s, o);
    const gives = all.length > 0 ? all.reduce((a, b) => (b.range > a.range ? b : a)) : null;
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
    sh.mesh.rotation.y = yaw;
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
    c = { mesh, ctx: canvas.getContext('2d')!, tex, drawnAt: -1 - (o.id % 10) * 0.05, x: X(o.x), z: Z(o.z) };
    cards.set(o.id, c);
    return c;
  };

  // The critters, each built once from its look.
  interface Live {
    body: Critter3D;
    x: number;
    z: number;
    heading: number;
    /** Sideways and front to back, for looks: what keeps it from standing inside the other one (Rob, 11/27). */
    aside: number;
    back: number;
    /** Which way it last went over the floor (an angle, 0 toward the front of the room); none before it has moved. */
    way: number;
    /** Where it was last drawn, for taps and its buttons: its middle, and how big round it is. */
    at: { x: number; y: number; z: number; r: number };
    /** The ring under it when it has been called or tapped. */
    called: Mesh;
    /**
     * How high it stands, drawn (RR, a room with depth, on the floor): eased toward the rules' height, from where the
     * last change began, so stepping up onto the bed or the trampoline is a small hop, not a snap.
     */
    up?: { now: number; from: number; to: number };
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
  /** GF step B: how long a critter standing still turns toward a loud sound it just heard (seconds). */
  const HEARD_TURN_SEC = 2.5;

  // Where a carried thing will come down (Rob, 11/27: "needs a UI element on the landing point to make clear where the
  // object will drop"): a soft dark disc the size of its foot, with a clear pale rim and a thin dark edge round that, so
  // it reads on the light floor and on wood alike. Filled, so it is never taken for the rings above, which are all open.
  const landing = new Group();
  {
    const disc = new CircleGeometry(1, 40);
    disc.rotateX(-Math.PI / 2);
    geometries.push(disc);
    const fill = new Mesh(disc, flat('#2a1e16', 0.34));
    fill.renderOrder = 2;
    const rim = hoop(0.16, flat('#fffaf0', 0.95));
    const edge = hoop(0.05, flat('#2a1e16', 0.7));
    edge.scale.setScalar(1.11);
    landing.add(fill, rim, edge);
  }
  landing.visible = false;
  group.add(landing);

  // What a carried thing goes with (Rob, 11/27: "need proximity indicator for: urn is close to fountain, ..."): a thin
  // blue ring round each such thing, as far out as it has to be put; thicker, and with a second ring inside it, while
  // the carried thing would land inside it. And a row of small dots from one thing to the other for every pair that is
  // close enough and working now, with a slow twinkle running along it. Built once and reused: rings kept by size.
  const BLUE = '#2f5d9a';
  const togetherMat = flat(BLUE, 0.85);
  const ringGeos = new Map<string, RingGeometry>();
  const ringOf = (r: number, thick: number): RingGeometry => {
    const key = `${r.toFixed(2)}:${thick}`;
    let g = ringGeos.get(key);
    if (!g) {
      g = new RingGeometry(Math.max(0.01, r - thick / 2), r + thick / 2, 64);
      g.rotateX(-Math.PI / 2);
      geometries.push(g);
      ringGeos.set(key, g);
    }
    return g;
  };
  interface RingSlot {
    outer: Mesh;
    inner: Mesh;
  }
  const ringSlots: RingSlot[] = [];
  const ringSlot = (i: number): RingSlot => {
    let slot = ringSlots[i];
    if (!slot) {
      const outer = new Mesh(ringOf(1, 0.05), togetherMat);
      const inner = new Mesh(ringOf(1, 0.05), togetherMat);
      outer.renderOrder = inner.renderOrder = 2;
      group.add(outer, inner);
      slot = { outer, inner };
      ringSlots.push(slot);
    }
    return slot;
  };
  const dotGeo = new CircleGeometry(0.065, 10);
  dotGeo.rotateX(-Math.PI / 2);
  geometries.push(dotGeo);
  const dots: Mesh[] = [];
  const MOST_DOTS = 160;
  /** Where a link's end is: at the thing's foot; for a torch on the wall, on the floor under it. */
  const linkEnd = (s: SimState, id: number): { x: number; y: number; z: number } | null => {
    const t = spots.get(id);
    const o = s.objects.find((x) => x.id === id);
    if (!t || !o) return null;
    return wallSpotIndex(o.on) >= 0 ? { x: t.x, y: 0, z: Math.max(0.5, t.z + 0.3) } : { x: t.x, y: t.foot, z: t.z };
  };
  const showTogether = (s: SimState, time: number): void => {
    // The rings, while a thing is carried.
    let rings = 0;
    const carried = self.carry ? s.objects.find((o) => o.id === self.carry!.id) : undefined;
    const land = self.landing;
    for (const w of carried ? goesWith(s, carried) : []) {
      const t = spots.get(w.id);
      const o = s.objects.find((x) => x.id === w.id);
      if (!t || !o || rings >= 8) continue;
      const r = w.range * RU;
      // (Close enough by floor distance; filling, watering and brewing also need the same level, lighting doesn't.)
      const sameLevel = w.does === 'lights' || (land?.on !== undefined && land.on === o.on);
      const near = !!land && land.on !== undefined && sameLevel && Math.hypot(land.x - t.x, land.z - t.z) <= r;
      const slot = ringSlot(rings++);
      slot.outer.geometry = ringOf(r, near ? 0.14 : 0.05);
      slot.outer.position.set(t.x, t.foot + OVER, t.z);
      slot.outer.visible = true;
      slot.inner.visible = near && r > 0.4;
      if (slot.inner.visible) {
        slot.inner.geometry = ringOf(r - 0.24, 0.05);
        slot.inner.position.copy(slot.outer.position);
      }
    }
    for (let i = rings; i < ringSlots.length; i++) ringSlots[i]!.outer.visible = ringSlots[i]!.inner.visible = false;
    // The links, always.
    let used = 0;
    for (const p of togethers(s)) {
      // (Not for the thing in the hand: its ring says it, and a link to a thing in the air is a stray line of dots.)
      if (carried && (p.a === carried.id || p.b === carried.id)) continue;
      const a = linkEnd(s, p.a);
      const b = linkEnd(s, p.b);
      if (!a || !b) continue;
      // (GF: each end at its thing's foot's edge, not its middle: the Hearth's big fountain hid the link under its basin,
      // and the can by it stands so near that a link from middle to middle lay under the can.)
      const d0 = Math.hypot(b.x - a.x, b.z - a.z);
      for (const [end, other, id] of [[a, b, p.a], [b, a, p.b]] as const) {
        const t = spots.get(id);
        const d = Math.hypot(other.x - end.x, other.z - end.z);
        const pull = Math.min(d0 * 0.4, (t?.r ?? 0) * 0.6);
        if (d > 0.01) {
          end.x += ((other.x - end.x) / d) * pull;
          end.z += ((other.z - end.z) / d) * pull;
        }
      }
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      const n = Math.max(3, Math.min(40, Math.round(len / 0.28)));
      // (A little curve, to one side, so it reads as a link and not as a line on the floor.)
      const bow = Math.min(0.6, len * 0.12);
      const sx = len > 0.01 ? -dz / len : 0;
      const sz = len > 0.01 ? dx / len : 0;
      const run = ((time * 0.35 + p.a * 0.37) % 1.3) - 0.15;
      for (let i = 0; i < n && used < MOST_DOTS; i++) {
        let d = dots[used];
        if (!d) {
          d = new Mesh(dotGeo, togetherMat);
          d.renderOrder = 2;
          group.add(d);
          dots.push(d);
        }
        used++;
        const u = (i + 0.5) / n;
        const side = bow * Math.sin(Math.PI * u);
        d.position.set(a.x + dx * u + sx * side, a.y + (b.y - a.y) * u + OVER * 3, a.z + dz * u + sz * side);
        d.scale.setScalar(1 + 1.3 * Math.max(0, 1 - Math.abs(u - run) / 0.12));
        d.visible = true;
      }
    }
    for (let i = used; i < dots.length; i++) dots[i]!.visible = false;
  };

  /** How far from the back wall a critter stands: where the rules have it; up the ladder, along the ladder's lean. */
  const depthOf = (me: Critter, now: SimState): number => {
    const pet = me.pet;
    // (HH: on the ramp the rules have it on the ramp's middle line, at its own depth.)
    if (hearthy) return Z(pet.z);
    if (pet.perch === LADDER) {
      const line = ladderLine(now);
      return line.foot - 0.45 - (line.foot - 0.45 - line.top) * Math.min(1, (pet.up * RU) / ladderTop);
    }
    return Z(pet.z);
  };
  // Two things at one place on the floor would stand inside each other, now that they are shapes. So the later one
  // steps back toward the wall, and a third steps forward. For looks: the rules have them at one place.
  const step = new Map<number, number>();
  const spread = (s: SimState): void => {
    step.clear();
    const placed: { x: number; z: number; at: number }[] = [];
    for (const o of s.objects) {
      if (!o.present || o.on !== -1 || o.kind === 'platform' || o.kind === 'hand' || o.kind === 'fan') continue;
      // (GA: living things stand where the rules have them: a fruit by its plant, a row of seedlings, bugs together.)
      if (LIVING_SHAPES.has(o.kind) || o.kind === 'gate' || o.kind === 'gong' || o.kind === 'bench') continue;
      // (HT: hung on a hook, it hangs there.)
      if (hookIndex(o.on) >= 0) continue;
      // (A thing on the bed or the trampoline is on it, where the rules have it: neither it nor what it stands on steps aside.)
      if (standOnUnder(s, o)) continue;
      if (s.critters.some((c) => c.pet.holding === o.id)) continue;
      const x = X(o.x);
      const z = Z(o.z);
      const taken = new Set(placed.filter((p) => Math.abs(p.x - x) < 0.95 && Math.abs(p.z - z) < 0.95).map((p) => p.at));
      const at = [0, -1, 0.85, -1.7].find((d) => !taken.has(d)) ?? 0;
      if (at !== 0) step.set(o.id, at);
      placed.push({ x, z, at });
    }
  };

  /** Where a thing stands on the floor plan (along the room, from the back wall): held, it is just ahead of its holder. */
  const placeOfThing = (o: Thing, s: SimState): { x: number; z: number } => {
    const holder = s.critters.find((c) => c.pet.holding === o.id);
    const live = holder ? lives.get(holder.id) : undefined;
    if (live) return { x: live.x + Math.sin(live.heading) * 0.95, z: live.z + Math.cos(live.heading) * 0.95 };
    if (o.on === -1) return { x: X(o.x), z: Math.max(0.5, Z(o.z) + (step.get(o.id) ?? 0)) };
    // (Up on a wall spot, a shelf or the platform: at that surface's own depth, which the rules gave it.)
    return { x: X(o.x), z: Z(o.z) };
  };

  const focus = { x: width / 2, z: ROOM_DEPTH / 2 };
  /** Ease its drawn height toward `to`, with a small hop up (or down) while it changes. */
  const stepUp = (live: Live, to: number, dt: number): number => {
    const u = (live.up ??= { now: to, from: to, to });
    if (Math.abs(to - u.to) > 1e-6) {
      u.from = u.now;
      u.to = to;
    }
    u.now += (to - u.now) * Math.min(1, dt * 9);
    if (Math.abs(to - u.now) < 1e-4) u.now = to;
    const span = Math.abs(u.to - u.from);
    return u.now + (span > 0.05 ? 0.3 * span * Math.sin(Math.PI * (1 - Math.abs(to - u.now) / span)) : 0);
  };

  const self: Room3D = {
    group,
    width,
    state: s,
    carry: null,
    listening: false,
    landing: null,
    raised: null,
    bowlMove: null,
    gongMove: null,
    heard(events) {
      for (const e of events) if (e.type === 'poured' || e.type === 'rang' || e.type === 'fire') news.push(e);
    },
    dry(id) {
      dried = id;
    },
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
        for (const piece of ['highShelf', 'lowShelf'] as const) {
          const z = pieceZ(piece, s);
          pieces[piece].hang(z);
          pieces[piece].g.position.set(X(s.structure[piece]), 0, z);
        }
        pieces.stoop.position.set(X(s.structure.stoop), 0, pieceZ('stoop', s));
        const line = ladderLine(s);
        pieces.ladder.position.set(X(s.structure.ladder), 0, line.foot);
        // (A piece in move mode is lifted a little off the floor.)
        for (const piece of ['highShelf', 'lowShelf', 'stoop', 'ladder'] as const) (piece === 'highShelf' || piece === 'lowShelf' ? pieces[piece].g : pieces[piece]).position.y = self.raised === piece ? LIFT : 0;
        const run = line.foot - line.top;
        if (ladderReaches(s) !== leans || Math.abs(run - leanRun) > 0.02) {
          leans = ladderReaches(s);
          leanRun = run;
          rail(leans, run);
        }
      }

      // The things.
      spread(s);
      // (GA: the Garden's looks start the picture empty; each living thing shown adds its instance.)
      beginGarden(time);
      // (HT slice 2: what happened to the Garden's living things since the last picture: an apple's fall starts there.)
      const lived = heardGarden(s, time);
      if (bowl) {
        // GF: where the rules have it, or where it is being moved to (lifted, pale if it can't land there).
        const bm = self.bowlMove;
        const at = bowlSpot(s);
        bowl.moveTo(bm ? bm.x : X(at.x), bm ? bm.z : Z(at.z), bm ? LIFT : 0, !!bm && !bm.fits);
        bowl.update(s, time);
      }
      // (HT slice 4: the warb's nest on top of the apple tree, with the eggs the rules have in it. Not a thing.)
      if (hearthy && s.garden) showNest(group, X(NEST.x), NEST.y * RU, Z(NEST.z), s.garden.nest?.eggs.length ?? 0);
      const seen = new Set<number>();
      slab.visible = false;
      // GF step C (notes 9, 11): what is in the open basket is drawn by it, small, nestled in over its rim; not loose.
      const inBasket = s.garden?.basket ?? [];
      const nested: (typeof s.objects)[number][] = [];
      for (const o of s.objects) {
        if (o.kind === 'hand') continue;
        if (o.kind === 'platform') {
          slab.visible = o.present;
          const held = self.carry && self.carry.id === o.id ? self.carry : null;
          slab.position.set(held ? held.x : X(o.x), platformY + (held ? held.y : 0), held ? held.z : Z(o.z));
          // (HT: tipping toward a critter on it, room units from its middle; a bounce's landing dips it, and it springs back.)
          const rider = s.critters.find((c) => c.pet.perch === o.id && !c.pet.dead);
          poseLeaf(slab, time, rider ? { x: rider.pet.x - o.x, z: (rider.pet.z ?? 0) - (o.z ?? 0) } : null);
          const since = sinceBounce(o.id, time);
          if (leafNode && since >= 0 && since < 1.6) leafNode.position.y -= 0.9 * Math.exp(-since * 4) * Math.cos(since * 11);
          continue;
        }
        if (!o.present) continue;
        if (inBasket.includes(o.id) && !(self.carry && self.carry.id === o.id)) {
          nested.push(o);
          continue;
        }
        seen.add(o.id);
        const gm = self.gongMove && self.gongMove.id === o.id ? self.gongMove : null;
        const inHand = self.carry && self.carry.id === o.id ? self.carry : gm ? { id: o.id, x: gm.x, y: LIFT, z: gm.z } : null;
        if (o.kind === 'gong') gongLook.refused = !!gm && !gm.fits;
        // (On a shelf in move mode, it lifts with the shelf.)
        const raisedShelf = self.raised === 'highShelf' ? HIGH_SHELF : self.raised === 'lowShelf' ? LOW_SHELF : null;
        // (A thing on the bed stands on the mattress; a critter sinks into it a little, which is where the rules' top is.)
        const onBed = !inHand && !s.critters.some((c) => c.pet.holding === o.id) && standOnUnder(s, o)?.kind === 'bed' ? MATTRESS_OVER : 0;
        // (HH: on the bedroom deck, on its planks, not in them.)
        // (HT: on a lantern hook, its foot the shape's own loop below the hook's hang point.)
        const hook = hookIndex(o.on) >= 0 ? room.hooks?.[hookIndex(o.on)] : undefined;
        const up = inHand ? inHand.y : hook ? (hook.y - (HANG[o.kind] ?? HOOK_DROP)) * RU : heldLift(s, o) / PX + onBed + (raisedShelf !== null && o.on === raisedShelf ? LIFT : 0) + (hearthy && o.on === HIGH_SHELF ? deckTop : 0);
        const make = SHAPES[o.kind];
        const at = placeOfThing(o, s);
        if (make) {
          let sh = shapes.get(o.id);
          if (!sh) {
            sh = { body: make(), x: at.x, z: at.z };
            group.add(sh.body.group);
            shapes.set(o.id, sh);
          }
          sh.x = inHand ? inHand.x : sh.x + (at.x - sh.x) * ease;
          sh.z = inHand ? inHand.z : sh.z + (at.z - sh.z) * ease;
          sh.body.group.position.set(sh.x, up, sh.z);
          if (sh.body.group.scale.x !== 1) sh.body.group.scale.setScalar(1);
          sh.body.update(s, o, time, yaw);
          const top = sh.body.top;
          // (GA: a thing drawn up off where it stands, a fruit on its plant or a fish in its bowl, is tapped up there.)
          const lifted = inHand ? 0 : (sh.body.lift ?? 0);
          // (GF: drawn aside from its rules spot, a flower on its plant's stalk, it is tapped and ringed where it is drawn.)
          const aside = inHand ? undefined : sh.body.aside;
          spots.set(o.id, { kind: 'thing', id: o.id, x: sh.x + (aside?.x ?? 0), y: up + lifted + top / 2, z: sh.z + (aside?.z ?? 0), r: Math.max(sh.body.half, top / 2), top: up + lifted + top, foot: up + lifted, hangs: lifted > 0.05 && LIVING_SHAPES.has(o.kind) });
          reachOf(s, o, sh.x, up, sh.z, time, !!inHand, yaw);
          continue;
        }
        const c = cardFor(o);
        c.x = inHand ? inHand.x : c.x + (at.x - c.x) * ease;
        c.z = inHand ? inHand.z : c.z + (at.z - c.z) * ease;
        // (The flat game stands a thing a little below its floor line, on the floor's band: here that is the floor itself.)
        c.mesh.position.set(c.x, up + SUNK, c.z);
        reachOf(s, o, c.x, up, c.z + 0.02, time, !!inHand, yaw);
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
      // (The basket's things: the ones the basket draws itself are left to it; the others stand on its floor, small.)
      const bk = s.objects.find((t) => t.kind === 'basket' && t.present);
      const bsh = bk ? shapes.get(bk.id) : undefined;
      for (const o of nested) {
        if (!bk || !bsh || BASKET_DRAWS.has(o.kind)) continue;
        const make = SHAPES[o.kind];
        if (!make) continue;
        let sh = shapes.get(o.id);
        if (!sh) {
          sh = { body: make(), x: 0, z: 0 };
          group.add(sh.body.group);
          shapes.set(o.id, sh);
        }
        const nest = basketNest(bk, inBasket.indexOf(o.id));
        const bp = bsh.body.group.position;
        // (A bug curled into its rock a little bigger than food, so it reads as the stone it is.)
        const k = o.kind === 'shufflebug' ? 0.7 : 0.5;
        sh.x = bp.x + nest.dx;
        sh.z = bp.z + nest.dz;
        sh.body.group.position.set(sh.x, bp.y + nest.y - (LIVING_SHAPES.has(o.kind) ? groundUnder(o) * k : 0), sh.z);
        sh.body.group.scale.setScalar(k);
        sh.body.update(s, o, time, yaw);
        seen.add(o.id);
      }
      for (const [id, c] of cards) c.mesh.visible = seen.has(id);
      for (const [id, sh] of shapes) sh.body.group.visible = seen.has(id);
      for (const id of spots.keys()) if (!seen.has(id)) spots.delete(id);
      for (const [id, sh] of sheets) if (!seen.has(id)) sh.mesh.visible = false;
      looked = true;

      // The critters.
      const here = new Set<number>();
      const stood: { me: Critter; pose: ReturnType<typeof poseFor>; live: Live; x: number; y: number; z: number; r: number; aside: number; back: number; went: number }[] = [];
      for (const me of s.critters) {
        const gone = me.pet.dead && me.pet.diedAt >= 0 && (s.tick - me.pet.diedAt) / TICK_HZ > 3;
        if (gone) continue;
        here.add(me.id);
        const pose = poseFor(s, roomToPx(me.pet.x), time, self.listening, me);
        // (HH: the Hearth's way up is a ramp, not a ladder: it walks up it.)
        if (hearthy && me.pet.perch === LADDER && pose.puppet.action === 'climbing') pose.puppet.action = 'walking';
        // (HH: down the slide, it rides it with the flat puppet's own joy, its jumping pose: arms up, the glad face.)
        const sliding = hearthy && !!room.slide && me.pet.perch === LADDER && me.pet.ladder === SLIDING;
        if (sliding) pose.puppet.action = 'jumping';
        let live = lives.get(me.id);
        if (!live) {
          // (Its own material: each critter's called ring fades on its own.)
          live = { body: buildCritter(me.genome.look), x: pose.x / PX, z: depthOf(me, s), heading: NaN, aside: 0, back: 0, way: NaN, at: { x: 0, y: 0, z: 0, r: 1 }, called: hoop(0.055, calledMat.clone()) };
          materials.push(live.called.material as Material);
          live.called.visible = false;
          group.add(live.called);
          group.add(live.body.group);
          lives.set(me.id, live);
        }
        const wasX = live.x;
        const wasZ = live.z;
        live.x += (pose.x / PX - live.x) * ease;
        // On the bed or the trampoline (the flat game says so by how high it stands): it is on the thing itself, at
        // the thing's depth and on its top, not in its own lane in front of it.
        // (And asleep at the bed, it lies on the bed: the flat game lays it on the floor in front, which a bed with a
        // real top doesn't need.)
        const bed = me.pet.perch < 0 && CLASSES[me.pet.attention] === 'bed' && VERBS[me.pet.action] === 'rest' && me.pet.phase === 'act' ? s.objects.find((o) => o.cls === me.pet.attention && o.present && o.on === -1) : undefined;
        const inBed = !!bed && apart(bed, me.pet) < 6;
        // (The flat game says "on top" by how far along the room it is from the thing; here it must be at it in depth too.)
        const under = me.pet.attention >= 0 ? s.objects.find((o) => o.cls === me.pet.attention && o.present && o.on === -1) : undefined;
        const atIt = !!under && apart(under, me.pet) < 1.5;
        const onTop = me.pet.perch < 0 && (inBed || (atIt && (pose.stand === BED_TOP || pose.stand === TRAMPOLINE_TOP))) ? (pose.stand === TRAMPOLINE_TOP ? ON_TRAMPOLINE : ON_BED) : null;
        const stand = !onTop && (pose.stand === BED_TOP || pose.stand === TRAMPOLINE_TOP) ? 0 : pose.stand / PX;
        // (RR, a room with depth, on the floor: how high the rules have it, which is the bed's or the trampoline's top
        // whenever it is on one, eased with a little hop. The flat game's guesses above are not needed there.)
        // (HH: in the Hearth, on the ramp and the bedroom deck too, where `up` is the planks' height there.)
        // (HH: on the slide, on its chute's floor where it is drawn, as the scenery draws it, with no easing: it is fast.)
        const chute = sliding ? chuteY(slideDistance(room.slide!, pxToRoom(live.x * PX), roomZ(live.z))) * RU : null;
        if (chute !== null) live.up = { now: chute, from: chute, to: chute };
        const ruled = chute !== null ? chute : deep && me.pet.perch === FLOOR ? stepUp(live, me.pet.up * RU, dt) : hearthy && me.pet.perch < 0 ? stepUp(live, me.pet.up * RU + (me.pet.up > 0.5 ? deckTop : 0), dt) : null;
        live.z += (depthOf(me, s) - live.z) * ease;
        // Which way it is going over the floor, from how it just moved (the rules only say left or right).
        const went = Math.hypot(live.x - wasX, live.z - wasZ);
        if (went > 0.004) live.way = Math.atan2(live.x - wasX, live.z - wasZ);
        // HT: on the stool (its seat squashed by a bounce) or on the leaf (bobbing and tipping), it rides them.
        let ride = 0;
        const leaf = me.pet.perch >= 0 ? s.objects.find((o) => o.id === me.pet.perch && o.kind === 'platform') : undefined;
        if (leaf) ride = leafDy(me.pet.x - leaf.x);
        const stoolAt = me.pet.perch < 0 && me.pet.up > 0.5 ? s.objects.find((o) => o.kind === 'stool' && o.present && o.on === -1 && apart(o, me.pet) < 3) : undefined;
        if (stoolAt) ride = ((seatNow.get(stoolAt.id) ?? me.pet.up) - me.pet.up) * RU;
        // (A bounce on the leaf looks like the bed's: as high. Its landing dips the leaf; on the stool, squashes it.)
        const jumping = VERBS[me.pet.action] === 'jump' && me.pet.phase === 'act' && !me.pet.dead;
        if (jumping && leaf) {
          pose.lift = (pose.lift ?? 0) * 2;
          pose.puppet.lift = (pose.puppet.lift ?? 0) * 2;
        }
        const jumpOn = !jumping ? undefined : leaf ?? (CLASSES[me.pet.attention] === 'stool' ? s.objects.find((o) => o.cls === me.pet.attention && o.present && apart(o, me.pet) < 4) : undefined);
        const was = jumps.get(me.id);
        const progress = pose.puppet.progress ?? 0;
        if (was && was.progress > 0.6 && (!jumpOn || jumpOn.id !== was.id || progress < was.progress - 0.3)) noteBounce(was.id, time);
        if (jumpOn) jumps.set(me.id, { id: jumpOn.id, progress });
        else jumps.delete(me.id);
        stood.push({ me, pose, live, x: live.x, y: (ruled ?? onTop ?? stand) + ride, z: live.z, r: me.genome.look.size, aside: 0, back: 0, went });
      }
      // Two never stand inside each other (Rob, 11/27: "the critters can currently completely overlap each other").
      // The rules can still have both at one place (walking round each other is a later slice), so here each steps
      // half the shortfall away from the other, along the line between them. For looks: the rules don't know.
      for (let i = 0; i < stood.length; i++) {
        for (let j = i + 1; j < stood.length; j++) {
          const a = stood[i]!;
          const b = stood[j]!;
          const need = (a.r + b.r) * 0.98;
          if (Math.abs(a.y - b.y) > need * 0.8) continue;
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const d = Math.hypot(dx, dz);
          if (d >= need) continue;
          // (At the very same place: side by side along the room, the one that was already to the left staying there.)
          const ux = d > 0.02 ? dx / d : a.live.aside <= b.live.aside ? 1 : -1;
          const uz = d > 0.02 ? dz / d : 0;
          const short = (need - d) / 2;
          a.aside -= ux * short;
          a.back -= uz * short;
          b.aside += ux * short;
          b.back += uz * short;
        }
      }
      let first = true;
      const sel = s.critters.length ? selectedOf(s) : null;
      const two = living(s).length > 1;
      chosen.visible = false;
      for (const c of stood) {
        const { me, pose, live } = c;
        live.aside += (c.aside - live.aside) * Math.min(1, dt * 6);
        live.back += (c.back - live.back) * Math.min(1, dt * 6);
        const x = live.x + live.aside;
        const z = live.z + live.back;
        // Which way it faces (RR). Walking, the way it is going over the floor, whatever that shows of it. Doing
        // something to a thing, toward the thing. Otherwise the side the rules say, turned three-quarters toward the
        // camera. And standing still it never turns its back squarely on you: its face is how its feelings read.
        // Called, it faces the camera; climbing, the ladder.
        const along = me.pet.facing >= 0 ? 1 : -1;
        const walking = pose.puppet.action === 'walking' && c.went > 0.004 && !Number.isNaN(live.way);
        const eyed = me.pet.attention >= 0 && me.pet.phase === 'act' && !me.pet.asleep ? spots.get(s.objects.find((o) => o.cls === me.pet.attention && o.present)?.id ?? -1) : undefined;
        let want: number;
        if (pose.puppet.front) want = yaw;
        else if (pose.puppet.action === 'climbing') want = Math.PI;
        else if (walking) want = live.way;
        else {
          // (GF step B: a loud sound it heard just now, the gong, turns it toward the sound for a moment.)
          const heard = me.pet.heard && !me.pet.asleep && s.tick - me.pet.heard.at < HEARD_TURN_SEC * TICK_HZ ? spots.get(me.pet.heard.id) : undefined;
          const toIt = heard && Math.hypot(heard.x - x, heard.z - z) > 0.3 ? Math.atan2(heard.x - x, heard.z - z) : eyed && Math.hypot(eyed.x - x, eyed.z - z) > 0.3 ? Math.atan2(eyed.x - x, eyed.z - z) : cz >= 0 ? along * 0.7 : Math.PI - along * 0.7;
          // (No more than a bit past side-on to the camera.)
          const off = Math.atan2(Math.sin(toIt - yaw), Math.cos(toIt - yaw));
          want = yaw + Math.max(-1.95, Math.min(1.95, off));
        }
        if (Number.isNaN(live.heading)) live.heading = want;
        // (The short way round.)
        const turn = Math.atan2(Math.sin(want - live.heading), Math.cos(want - live.heading));
        live.heading += turn * Math.min(1, dt * 7);
        live.body.group.position.set(x, c.y, z);
        live.body.group.rotation.y = live.heading;
        live.body.update({ ...pose.puppet, time });
        live.at = { x, y: c.y + ((pose.lift ?? 0) / PX) + c.r * 1.05, z, r: c.r * 1.1 };
        // Called or tapped: a ring under it, wide at first and closing in as it fades.
        const attending = me.pet.dead ? 0 : Math.max(me.brain.called, me.brain.selected);
        live.called.visible = attending > 0.05;
        if (live.called.visible) {
          live.called.position.set(x, c.y + OVER, z);
          live.called.scale.setScalar(c.r * (1.24 + (1 - attending) * 0.6));
          (live.called.material as MeshBasicMaterial).opacity = Math.min(0.7, attending);
        }
        // With two in the room, the selected one has the double ring at its feet.
        if (two && me === sel && !me.pet.dead) {
          chosen.visible = true;
          chosen.position.set(x, c.y + OVER * 0.7, z);
          chosen.scale.setScalar(c.r * 1.16 + 0.16);
        }
        if (first && !me.pet.dead) {
          focus.x = live.x;
          focus.z = live.z;
          first = false;
        }
      }
      // What the selected critter is looking at: the dashed ring under that thing, going round.
      // (GF: of the things of that class, one that is shown: the Garden keeps a pool of tomatoes away, of one class.)
      const eyedThing = sel && !sel.pet.dead && sel.pet.attention >= 0 ? s.objects.find((o) => o.cls === sel.pet.attention && spots.has(o.id)) : undefined;
      const under = eyedThing ? spots.get(eyedThing.id) : undefined;
      attend.visible = !!under;
      pointRing.visible = false;
      if (under && sel) {
        // (GF, Rob 11/23: "should be around the object". A thing hanging up on a plant is ringed round its middle, at its
        // own size; the rest on what they stand on: the floor, a shelf, the deck, the torch's post.)
        const r = under.hangs ? Math.min(0.9, Math.max(0.32, under.r * 1.15)) : Math.min(1.25, Math.max(0.62, under.r * 0.95));
        const ringY = under.hangs ? under.y : under.foot + OVER;
        attend.position.set(under.x, ringY, under.z);
        attend.scale.setScalar(r);
        attend.rotation.y = -time * 0.5;
        const pointed = sel.brain.pointed[sel.pet.attention] ?? 0;
        if (pointed > 0.05) {
          pointRing.visible = true;
          pointRing.position.set(under.x, ringY, under.z);
          pointRing.scale.setScalar(r * (1 + (1 - pointed) * 0.7));
          pointMat.opacity = Math.min(0.6, pointed);
        }
      }
      // Where the thing in hand, or the piece being moved, comes down.
      const land = self.landing;
      landing.visible = !!land;
      if (land) {
        landing.rotation.x = land.wall ? Math.PI / 2 : 0;
        landing.position.set(land.x, land.y + (land.wall ? 0 : OVER * 1.3), land.wall ? Math.max(0.03, land.z) : land.z);
        landing.scale.setScalar(Math.max(0.3, land.r));
      }
      showTogether(s, time);
      // GF: the fire ring's own flames by the cauldron's fire left (core/things/fire.ts).
      if (scenery) {
        const pot = s.objects.find((o) => o.kind === 'cauldron' && o.present);
        scenery.fire(pot ? fireLeft(s, pot) : 0, time);
      }
      // HT slice 2: a whole melon let go or fallen cracks open where it lands: a small burst of rind and flesh.
      for (const e of lived) {
        if (e.kind !== 'melon' || !e.what.startsWith('cracked')) continue;
        const t = spots.get(e.id);
        if (t) splashes.crack(t.x, t.foot, t.z, time);
      }
      // HT slice 4: a bee's sting, a quick jolt on the critter it stung (the Caution sign is the rules'); the warb's song,
      // small arcs spreading from it.
      for (const e of lived) {
        if (e.kind === 'bee' && e.what === 'stung a critter' && typeof e.by === 'number') {
          const live = lives.get(e.by);
          if (live) splashes.sting(live.at.x, live.at.y - live.at.r * 0.4, live.at.z, time);
        } else if (e.kind === 'warb' && e.what === 'sang') {
          const t = spots.get(e.id);
          if (t) splashes.song(t.x, t.y, t.z, time);
        }
      }
      // GF: the can's pour, heard since the last picture: it tips (garden3d.ts), and what the water did.
      for (const e of news) {
        if (e.type === 'rang') {
          // GF step B: the gong's disc swings, and one very faint ring spreads to its reach (counted from its rim).
          noteRang(e.id, time);
          const t = spots.get(e.id);
          if (t) splashes.ring(t.x, 0, t.z, t.r, t.r + LOUDS.gong.reach * RU, time);
          continue;
        }
        if (e.type === 'fire') {
          // GF: the cauldron's fire gone out: steam where a pour doused it, a thin wisp of smoke where it burnt down or the
          // fan blew it out.
          if (e.lit || e.kind !== 'cauldron' || !e.why) continue;
          const pot = s.objects.find((o) => o.kind === 'cauldron' && o.present);
          const t = pot ? spots.get(pot.id) : undefined;
          if (!t) continue;
          if (e.why === 'doused') splashes.puff(t.x, t.foot + 0.25, t.z, time, true);
          // (From the fire's front edge, past the pot's belly, so it shows from the usual views.)
          else splashes.smoke(t.x, t.foot + 0.3, t.z + 0.7, time);
          continue;
        }
        if (e.type !== 'poured') continue;
        notePour(time);
        // GF step C (Rob 11/29: "visually see that a plant is receiving water"): each plant the pour wet (the rules' own
        // reach, `WETNESS.wetsWithin`) perks up, and a filled drop sinks into it.
        // (The rules name what took water, `watered`: the beds' plants and the Hearth's houseplant.)
        for (const id of e.watered ?? []) {
          notePerk(id, time);
          const t = spots.get(id);
          if (t) splashes.waterDrop(t.x, t.top, t.z, time, true);
        }
        if (e.puddle) splashes.puddle(X(e.x), 0, Z(e.z), time);
        for (const id of e.cooled) {
          const live = lives.get(id);
          if (live) splashes.puff(live.at.x, live.at.y, live.at.z, time);
        }
        for (const id of e.doused) {
          // (The cauldron's own steam comes with its `fire` event, above.)
          if (s.objects.find((o) => o.id === id)?.kind === 'cauldron') continue;
          const t = spots.get(id);
          if (t) splashes.puff(t.x, t.top, t.z, time, true);
        }
      }
      news = [];
      if (dried !== null) {
        noteDry(time);
        const t = spots.get(dried);
        if (t) splashes.waterDrop(t.x, t.top + 0.15, t.z, time, false);
        dried = null;
      }
      splashes.update(time);
      for (const [id, live] of lives) {
        if (here.has(id)) continue;
        group.remove(live.called);
        group.remove(live.body.group);
        live.body.dispose();
        lives.delete(id);
      }
    },
    focus: () => focus,
    hearth: hearthy,
    merged: scenery?.merged ?? null,
    platforms: scenery?.platforms ?? null,
    floorSpot(x: number, z: number): { x: number; z: number } {
      if (!hearthy) return { x: Math.min(width - 0.3, Math.max(0.3, x)), z: Math.min(ROOM_DEPTH - 0.3, Math.max(0.3, z)) };
      // (Inside the fence, and in from the courtyard's sides and back.)
      // (GA: the Hearth takes in the Garden behind its open gate: as far as the front hedge.)
      let rx = Math.min(FENCE.x1 - 3, Math.max(FENCE.x0 + 3, pxToRoom(x * PX)));
      let rz = Math.min((s.garden ? PLACE.depth - HEDGE.thick - 2 : FENCE.z - 4), Math.max(3, roomZ(z)));
      // (Never on the ramp: off its low end, to whichever edge is nearer. The rules move it out of anything else solid.)
      const r1 = DECKS.ramp1;
      if (inArc({ ...r1, r0: r1.r0 - 1.5, r1: r1.r1 + 1.5 }, rx, rz)) {
        const r = Math.hypot(rx - COURT.cx, rz - COURT.cz);
        const to = r - r1.r0 < r1.r1 - r ? r1.r0 - 2 : r1.r1 + 2;
        rx = COURT.cx + ((rx - COURT.cx) * to) / r;
        rz = COURT.cz + ((rz - COURT.cz) * to) / r;
      }
      return { x: X(rx), z: Z(rz) };
    },
    look(camera: Camera, close: boolean, dt: number, under = false, also: { x: number; y: number; z: number }[] = []): void {
      if (!scenery) return;
      // (What it must not hide: every critter, the thing the selected one is looking at, and the thing in the hand.)
      const keep: Vector3[] = [];
      for (const live of lives.values()) keep.push(new Vector3(live.at.x, live.at.y, live.at.z));
      const now = self.state;
      const sel = now.critters.length ? selectedOf(now) : null;
      const eyed = sel && sel.pet.attention >= 0 ? now.objects.find((o) => o.cls === sel.pet.attention && o.present) : undefined;
      for (const id of [eyed?.id, self.carry?.id]) {
        const t = id === undefined ? undefined : spots.get(id);
        if (t) keep.push(new Vector3(t.x, t.y, t.z));
      }
      for (const p of also) keep.push(new Vector3(p.x, p.y, p.z));
      scenery.fade(camera, close, keep, dt, under);
      // (HT slice 3: and the tall corn, stalk by stalk.)
      fadeGarden(camera, keep, group);
    },
    roomZ,
    floorZ: Z,
    depth: ROOM_DEPTH,
    handles(): Handle[] {
      const now = self.state;
      const st = now.structure;
      if (!st) return [];
      const out: Handle[] = [];
      // (HH: the bedroom deck and the ramp are the Hearth's own: only the stoop and the low shelf move.)
      for (const piece of hearthy ? (['lowShelf'] as const) : (['highShelf', 'lowShelf'] as const)) {
        const d = PIECE_DEFS[piece];
        const half = (d.half * PX_PER_UNIT) / PX;
        const y = d.height * RU - 0.13;
        const z = pieceZ(piece, now) + (pieces?.[piece].hung ? BOARD.wall : BOARD.free) - 0.15;
        out.push({ piece, id: -1, a: { x: X(st[piece]) - half, y, z }, b: { x: X(st[piece]) + half, y, z }, near: 0.45, at: { x: X(st[piece]), z: pieceZ(piece, now) }, half });
      }
      {
        const d = PIECE_DEFS.stoop;
        const half = (d.half * PX_PER_UNIT) / PX;
        const z = pieceZ('stoop', now);
        out.push({ piece: 'stoop', id: -1, a: { x: X(st.stoop) - half, y: d.height * RU, z }, b: { x: X(st.stoop) + half, y: d.height * RU, z }, near: 1.2, at: { x: X(st.stoop), z }, half });
      }
      const line = ladderLine(now);
      if (!hearthy) out.push({ piece: 'ladder', id: -1, a: { x: X(st.ladder), y: 0, z: line.foot }, b: { x: X(st.ladder), y: ladderTop, z: line.top }, near: 0.5, at: { x: X(st.ladder), z: line.foot }, half: 0.45 });
      // The floating platform: its top, where it is drawn (held, where the hand has it).
      for (const o of now.objects) {
        if (o.kind !== 'platform' || !o.present) continue;
        const held = self.carry?.id === o.id ? self.carry : null;
        const x = held ? held.x : X(o.x);
        const z = held ? held.z : Z(o.z);
        out.push({ piece: 'platform', id: o.id, a: { x: x - slabW / 2, y: platformY, z }, b: { x: x + slabW / 2, y: platformY, z }, near: 0.9, at: { x, z }, half: slabW / 2 });
      }
      return out;
    },
    surfaces(): Surface3D[] {
      const now = self.state;
      const out: Surface3D[] = [];
      const line = (on: number, mid: number, half: number, y: number, z: number, deepBy: number, foot: number, wall = false): void => void out.push({ on, a: { x: mid - half, y, z }, b: { x: mid + half, y, z }, half: deepBy, foot, wall });
      // HH: the bedroom deck, a floor with an area: a thing lands anywhere on it, under the finger.
      const high = hearthy ? room.highFloor : undefined;
      if (high) {
        const y = high.y0 * RU + deckTop;
        out.push({ on: HIGH_SHELF, a: { x: 0, y, z: 0 }, b: { x: width, y, z: 0 }, half: 0, foot: y, wall: false, area: (x, z) => inArc(high, pxToRoom(x * PX), roomZ(z)) });
      }
      // HH: the torch's spot: its ring, out in the courtyard (GF: on top of its standing stone).
      if (hearthy) {
        (now.wallSpots ?? []).forEach((_, i) => {
          const p = postOf(i, now);
          if (p) out.push({ on: -5 - i, a: { x: p.x, y: p.top + 0.2, z: p.z }, b: { x: p.x, y: p.top + 0.2, z: p.z }, half: 0, foot: p.top, wall: true, post: true });
        });
      }
      if (now.structure) {
        for (const [piece, on] of hearthy ? ([['lowShelf', LOW_SHELF]] as const) : ([['highShelf', HIGH_SHELF], ['lowShelf', LOW_SHELF]] as const)) {
          const top = PIECE_DEFS[piece].height * RU;
          line(on, X(now.structure[piece]), (PIECE_DEFS[piece].half * PX_PER_UNIT) / PX, top, pieceZ(piece, now), pieces?.[piece].hung ? BOARD.wall : BOARD.free, top);
        }
      }
      // (A wall spot's line is its ring; a torch on it hangs with its foot at the spot's own height.)
      if (!hearthy) (now.wallSpots ?? []).forEach((x, i) => line(-5 - i, X(x), 0, spotY + 0.2, Z_BACK, 0, spotY, true));
      for (const o of now.objects) if (o.kind === 'platform' && o.present) line(o.id, X(o.x), slabW / 2, platformY, Z(o.z), 1.15, platformY);
      // HT: the lantern hooks, each its own level (`HOOK - i`), at its hang point.
      (room.hooks ?? []).forEach((h, i) => {
        const at = { x: X(h.x), y: h.y * RU, z: Z(h.z) };
        out.push({ on: HOOK - i, a: at, b: at, half: 0, foot: at.y, wall: false, hook: true });
      });
      return out;
    },
    targets(): Target[] {
      const out: Target[] = [...spots.values()];
      if (bowl) out.push({ kind: 'thing', id: BOWL_TARGET, ...bowl.spot });
      for (const [id, live] of lives) out.push({ kind: 'critter', id, x: live.at.x, y: live.at.y, z: live.at.z, r: live.at.r, top: live.at.y + live.at.r, foot: live.at.y - live.at.r });
      return out;
    },
    dispose(): void {
      scenery?.dispose();
      bowl?.dispose();
      splashes.dispose();
      endGarden();
      for (const live of lives.values()) live.body.dispose();
      for (const sh of shapes.values()) sh.body.dispose();
      for (const sh of sheets.values()) {
        sh.mesh.geometry.dispose();
        (sh.mesh.material as Material).dispose();
        sh.tex.dispose();
      }
      for (const c of crooks) c.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
  return self;
}
