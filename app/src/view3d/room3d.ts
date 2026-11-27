// The room in 3D, with the live game in it (pass 3D, slice 2; research/3d-prototype.md, A2, B3, C5, D1).
//
// The game's rules have no depth: a critter or a thing has a place along the room and a level. So depth here is for
// looks only, and it all comes from one function, `depthOf`: shelves and wall spots at the back wall, the platform a
// little out from it, things on the floor in front of that, and the critters in front of the things, each in its own
// lane so two at the same place stand one behind the other (C5). A real floor, later, replaces that one function.
//
// What is real 3D here: the floor, the four walls and the windows, the mat, the stoop, the ladder, the two shelves, the
// wall spots, the floating platform, and the critters (critter3d.ts, posed by the game's own `poseFor`).
// What is not yet: the things. Each is the flat game's own drawing of it on a card that stands up and turns to face the
// camera, a paper cut-out, until slices 3 and 5 build them as shapes.
//
// Lengths: 50 stage pixels of the flat game are one unit here, as for the critter, so the flat game's numbers carry over.

import { BoxGeometry, CanvasTexture, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, TorusGeometry } from 'three';
import type { BufferGeometry, Material, Texture } from 'three';
import { HIGH_SHELF, LADDER, LOW_SHELF, PIECE_DEFS, PLATFORM_HALF_WIDTH, PLATFORM_HEIGHT, ROOMS, TICK_HZ, WALL_SPOT_HEIGHT, ladderReaches, wallSpotIndex } from '../core/index.ts';
import type { Critter, SimState } from '../core/index.ts';
import { poseFor } from '../view/render/critter.ts';
import { FLOOR_Y, PX_PER_UNIT, roomToPx, worldWidthPx } from '../view/render/stage.ts';
import { drawThing, heldLift } from '../view/render/things.ts';
import { buildCritter } from './critter3d.ts';
import type { Critter3D } from './critter3d.ts';

type Thing = SimState['objects'][number];

/** Stage pixels to a unit. */
const PX = 50;
/** A room unit (the rules' own length) in units here. */
const RU = PX_PER_UNIT / PX;
const WALL_HIGH = FLOOR_Y / PX;
/** How deep the room is, front to back. For looks only. */
export const ROOM_DEPTH = 7.6;

/** Where each kind of place sits between the back wall (0) and the front of the room. */
const LANE = { wall: 0.35, shelf: 1.1, platform: 1.7, things: 2.7, ladderFoot: 2.9, critters: [4.5, 5.8] };

/** A thing's card: how much of the flat drawing it shows round the thing's foot (stage pixels), and how sharp. */
const CARD = { wide: 260, up: 235, down: 45, sharp: 1.5 };

const WOOD = '#c39f78';
const WOOD_DARK = '#7d5b3a';
const IRON = '#5f5550';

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

  // The floor and its skirting.
  const floorMat = matte('#e9cfa9');
  box(group, floorMat, width / 2, -0.2, ROOM_DEPTH / 2, width, 0.4, ROOM_DEPTH, false);
  box(group, matte('#dcbd92'), width / 2, 0.06, 0.04, width, 0.12, 0.08, false);

  // The four walls. Whichever stand between the camera and the room are hidden, like a doll's house (B3).
  // (A wall faces the room, not the light: it glows a little of its own colour, so it stays the pale wall it is.)
  const wallMat = matte('#f9ecd8');
  wallMat.emissive.set('#f9ecd8');
  wallMat.emissiveIntensity = 0.42;
  const endMat = matte('#ead9bf');
  endMat.emissive.set('#ead9bf');
  endMat.emissiveIntensity = 0.42;
  const back = new Group();
  const front = new Group();
  const left = new Group();
  const right = new Group();
  group.add(back, front, left, right);
  box(back, wallMat, width / 2, WALL_HIGH / 2, -0.1, width, WALL_HIGH, 0.2, false);
  box(front, wallMat, width / 2, WALL_HIGH / 2, ROOM_DEPTH + 0.1, width, WALL_HIGH, 0.2, false);
  box(left, endMat, -0.1, WALL_HIGH / 2, ROOM_DEPTH / 2, 0.2, WALL_HIGH, ROOM_DEPTH + 0.4, false);
  box(right, endMat, width + 0.1, WALL_HIGH / 2, ROOM_DEPTH / 2, 0.2, WALL_HIGH, ROOM_DEPTH + 0.4, false);

  // The windows, in the back wall: a pane of sky in a pale frame with a cross in it (stage pixels 50 to 160 down).
  const frameMat = matte('#fffaf2', 0.8);
  const paneMat = new MeshBasicMaterial({ color: '#d7ecf5' });
  materials.push(paneMat);
  for (const [a, b] of room.windows) {
    const x0 = X(a);
    const x1 = X(b);
    const y0 = (FLOOR_Y - 160) / PX;
    const y1 = (FLOOR_Y - 50) / PX;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    box(back, frameMat, cx, cy, 0.03, x1 - x0 + 0.24, y1 - y0 + 0.24, 0.1, false);
    const pane = new PlaneGeometry(x1 - x0, y1 - y0);
    geometries.push(pane);
    const glass = new Mesh(pane, paneMat);
    glass.position.set(cx, cy, 0.085);
    back.add(glass);
    box(back, frameMat, cx, cy, 0.09, 0.1, y1 - y0, 0.04, false);
    box(back, frameMat, cx, cy, 0.09, x1 - x0, 0.1, 0.04, false);
  }

  // The play mat the ball stays on.
  {
    const [a, b] = room.mat;
    const x0 = (roomToPx(a) - 34) / PX;
    const x1 = (roomToPx(b) + 34) / PX;
    box(group, matte('#f3d9b4'), (x0 + x1) / 2, 0.015, (LANE.things + ROOM_DEPTH) / 2 - 0.3, x1 - x0, 0.03, ROOM_DEPTH - LANE.things - 0.2, false);
  }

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
  const shelf = (half: number, height: number, deep: number): Group => {
    const g = new Group();
    const w = (half * PX_PER_UNIT + 8) / PX;
    const top = height * RU;
    box(g, wood, 0, top - 0.13, deep / 2, 2 * w, 0.26, deep);
    for (const side of [-1, 1]) box(g, woodDark, side * w * 0.62, top - 0.6, deep * 0.3, 0.1, 0.68, deep * 0.6);
    group.add(g);
    return g;
  };
  const st = s.structure;
  const pieces = st
    ? {
        highShelf: shelf(PIECE_DEFS.highShelf.half, PIECE_DEFS.highShelf.height, LANE.shelf + 0.9),
        lowShelf: shelf(PIECE_DEFS.lowShelf.half, PIECE_DEFS.lowShelf.height, LANE.shelf + 0.5),
        stoop: new Group(),
        ladder: new Group(),
      }
    : null;
  const ladderTop = PIECE_DEFS.ladder.height * RU;
  if (pieces) {
    // The stoop: a low wooden step on the floor, deep enough for both critters' lanes.
    const w = (PIECE_DEFS.stoop.half * PX_PER_UNIT + 8) / PX;
    const h = PIECE_DEFS.stoop.height * RU;
    box(pieces.stoop, wood, 0, h / 2, (LANE.things + ROOM_DEPTH) / 2 - 0.5, 2 * w, h, ROOM_DEPTH - LANE.things - 0.6);
    group.add(pieces.stoop);

    // The ladder: two rails and their rungs, leaning from the floor up to the high shelf's edge (or a little short of
    // it, against the wall, when it stands away from the shelf, so it plainly doesn't reach).
    const reaches = ladderReaches(s);
    const top = ladderTop + (reaches ? 0.08 : -0.5);
    const topZ = reaches ? LANE.shelf + 0.95 : 0.12;
    const run = LANE.ladderFoot - topZ;
    const long = Math.hypot(run, top);
    const slope = Math.atan2(run, top);
    for (const side of [-1, 1]) {
      const rail = box(pieces.ladder, matte('#a07650'), side * 0.3, top / 2, (LANE.ladderFoot + topZ) / 2, 0.11, long + 0.2, 0.11);
      rail.rotation.x = -slope;
    }
    for (let up = 0.4; up < top - 0.15; up += 0.48) {
      const t = up / top;
      box(pieces.ladder, woodDark, 0, up, LANE.ladderFoot - run * t, 0.6, 0.07, 0.07);
    }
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
  }
  const lives = new Map<number, Live>();

  /** How far from the back wall a critter stands: its own lane on the floor, the platform, the shelf, or up the ladder. */
  const depthOf = (me: Critter, lane: number): number => {
    const pet = me.pet;
    if (pet.perch >= 0) return LANE.platform;
    if (pet.perch === HIGH_SHELF) return LANE.shelf;
    if (pet.perch === LADDER) return LANE.ladderFoot - 0.5 - (LANE.ladderFoot - 0.5 - LANE.shelf) * Math.min(1, (pet.up * RU) / ladderTop);
    return LANE.critters[lane % LANE.critters.length]!;
  };
  /** How far from the back wall a thing stands: held, it is just in front of its holder. */
  const depthOfThing = (o: Thing, s: SimState): number => {
    const holder = s.critters.find((c) => c.pet.holding === o.id);
    if (holder) return (lives.get(holder.id)?.z ?? LANE.critters[0]!) + 1.05;
    if (o.on === -1) return LANE.things;
    if (wallSpotIndex(o.on) >= 0) return LANE.wall;
    if (o.on === HIGH_SHELF || o.on === LOW_SHELF) return LANE.shelf - 0.15;
    return LANE.platform + 0.4;
  };

  let focus = width / 2;

  return {
    group,
    width,
    state: s,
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
      }

      // The things.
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
        const c = cardFor(o);
        c.x += (X(o.x) - c.x) * ease;
        c.z += (depthOfThing(o, s) - c.z) * ease;
        c.mesh.position.set(c.x, heldLift(s, o) / PX, c.z);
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

      // The critters.
      const here = new Set<number>();
      let lane = 0;
      let first = true;
      for (const me of s.critters) {
        const gone = me.pet.dead && me.pet.diedAt >= 0 && (s.tick - me.pet.diedAt) / TICK_HZ > 3;
        if (gone) continue;
        here.add(me.id);
        const pose = poseFor(s, roomToPx(me.pet.x), time, false, me);
        let live = lives.get(me.id);
        if (!live) {
          live = { body: buildCritter(me.genome.look), x: pose.x / PX, z: depthOf(me, lane), heading: NaN };
          group.add(live.body.group);
          lives.set(me.id, live);
        }
        live.x += (pose.x / PX - live.x) * ease;
        live.z += (depthOf(me, lane) - live.z) * Math.min(1, dt * 5);
        // It walks along the room, but turned three-quarters toward the side the camera is on, so its face shows from
        // the front of the room or from behind it; called, it faces the camera; climbing, the wall.
        const along = me.pet.facing >= 0 ? 1 : -1;
        const side = along * (pose.puppet.action === 'walking' ? 1.05 : 0.7);
        const want = pose.puppet.front ? yaw : pose.puppet.action === 'climbing' ? Math.PI : cz >= 0 ? side : Math.PI - side;
        // (The short way round.)
        if (Number.isNaN(live.heading)) live.heading = want;
        const turn = Math.atan2(Math.sin(want - live.heading), Math.cos(want - live.heading));
        live.heading += turn * Math.min(1, dt * 7);
        live.body.group.position.set(live.x, pose.stand / PX, live.z);
        live.body.group.rotation.y = live.heading;
        live.body.update({ ...pose.puppet, time });
        if (first && !me.pet.dead) {
          focus = live.x;
          first = false;
        }
        lane++;
      }
      for (const [id, live] of lives) {
        if (here.has(id)) continue;
        group.remove(live.body.group);
        live.body.dispose();
        lives.delete(id);
      }
    },
    focusX: () => focus,
    dispose(): void {
      for (const live of lives.values()) live.body.dispose();
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
    },
  };
}
