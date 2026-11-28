// The critter as 3D shapes, built from its look genes (pass 3D, slice 1a; research/3d-prototype.md, C1).
//
// The same genes the flat puppet draws (core/look.ts), the same proportions (view/puppet.ts: 50 puppet pixels are one
// unit here, so the body is one unit across at size 1), and the same rule: every part is whole all the way round, so
// the camera can turn (B5). One soft blob, stubby arms, flat feet, and the swappable parts: ears, a tail, a top, a skin
// pattern, a blush and paw pads.
//
// The skin is one painted picture wrapped round the blob: body colour, the pattern, the belly. It is
// painted point by point from where each point sits on the ball, so a spot is round at the top of the head too.
//
// How it feels and what it is doing (slice 1b) come from the flat puppet's own rig (`puppetRig`): the squash, the lift,
// the ears, the arms, the feet, the lids. Its face is painted on by the puppet's own face drawing, on a patch of skin
// over the front of the blob, and the printed marks (sparkles, z's, tears, a rain cloud) are the puppet's own, on a
// card that always faces the camera. So the 3D critter has every feeling and action the flat one has, and a change to
// the puppet's rig changes both. This module knows nothing about the simulation.

import {
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Quaternion,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry, Material, Texture } from 'three';
import type { LookGenes } from '../core/look.ts';
import { drawPuppetFace, drawPuppetMarks, eyeIsSolid, hasMarks, puppetRig } from '../view/puppet.ts';
import type { PuppetArm, PuppetHandTo, PuppetPose } from '../view/puppet.ts';

export interface Critter3D {
  /** Its feet are at the group's origin, and it faces +z. */
  group: Group;
  /** Pose it: how it feels, what it is doing, and the time (seconds; a frozen time is a still picture). */
  update(pose: PuppetPose): void;
  dispose(): void;
}

/** Puppet pixels to a unit here: the flat puppet's body is 100 pixels across at size 1. */
const PX = 50;
/** How much of the front of the blob the painted face covers, as a share of its half-width. */
const FACE = 0.9;
const FACE_PX = 320;
/** The card for the printed marks: what part of the puppet's drawing it shows (pixels, feet at the origin, y down). */
const CARD = { left: -160, top: -290, size: 320, px: 512 };

const FRONT = new Vector3(0, 0, 1);
/** How far back it tips to look up at the camera, in radians (about 15 degrees). */
const LOOK_UP = 0.27;
const RIGHT = new Vector3(1, 0, 0);
const UP = new Vector3(0, 1, 0);

/** Lighter (t above 0) or darker (below), as the puppet's `shade`. */
function shade(c: string, t: number): Color {
  return new Color(c).lerp(new Color(t < 0 ? '#000000' : '#ffffff'), Math.abs(t));
}

function rgb(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** 0 below the edge, 1 above it, a soft step between: `soft` is how wide the step is. */
function edge(v: number, soft: number): number {
  return Math.min(1, Math.max(0, v / soft + 0.5));
}

function unit(x: number, y: number, z: number): [number, number, number] {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

// Where the pattern sits on the ball: a direction from its middle and a size (an angle, in radians). Kept off the
// face, which is at the front (+z), a little above the middle.
const SPOTS: [number, number, number, number][] = (
  [
  [-0.72, 0.5, -0.35, 0.27],
  [0.78, 0.3, -0.45, 0.21],
  [0.05, 0.88, -0.42, 0.23],
  [-0.3, -0.05, -0.95, 0.25],
  [0.52, -0.3, -0.8, 0.19],
  [0.93, 0.42, 0.22, 0.14],
  [-0.95, 0.08, 0.28, 0.13],
    [0.62, 0.72, 0.3, 0.13],
    [-0.5, 0.8, 0.12, 0.11],
  ] as [number, number, number, number][]
).map(([x, y, z, r]): [number, number, number, number] => [...unit(x, y, z), r]);
const PATCHES: [number, number, number, number, number][] = (
  [
  [-0.85, 0.25, -0.2, 0.52, 0.4],
  [0.2, 0.95, -0.35, 0.44, 2.1],
  [0.7, -0.2, -0.75, 0.46, 4.0],
  [-0.25, -0.35, -0.95, 0.3, 5.2],
  ] as [number, number, number, number, number][]
).map(([x, y, z, r, phase]): [number, number, number, number, number] => [...unit(x, y, z), r, phase]);
const STRIPES = [-0.74, -0.44, -0.14, 0.16];

/** How much of the pattern colour a point on the ball gets, 0 to 1. `d` is its direction from the middle. */
function patternAt(look: LookGenes, dx: number, dy: number, dz: number): number {
  switch (look.pattern) {
    case 'spots': {
      let most = 0;
      for (const [cx, cy, cz, r] of SPOTS) {
        most = Math.max(most, edge(dx * cx + dy * cy + dz * cz - Math.cos(r), 0.012));
      }
      return most;
    }
    case 'patches': {
      let most = 0;
      for (const [cx, cy, cz, r, phase] of PATCHES) {
        const along = dx * cx + dy * cy + dz * cz;
        if (along < 0.5) continue;
        // A wobbly edge: the size changes a little with the bearing round the patch's middle.
        const bearing = Math.atan2(dy - along * cy, dx * cz - dz * cx);
        const size = r * (1 + 0.16 * Math.sin(3 * bearing + phase) + 0.07 * Math.sin(5 * bearing - phase));
        most = Math.max(most, edge(size - Math.acos(Math.min(1, along)), 0.025));
      }
      return most;
    }
    case 'stripes': {
      // Bands over the back, from the tail toward the face, each bowed a little and fading out low on the sides.
      const s = dz + 0.09 * Math.sin(dy * 4);
      const width = 0.075 * edge(dy + 0.45, 0.5);
      let most = 0;
      for (const c of STRIPES) most = Math.max(most, edge(width - Math.abs(s - c), 0.014));
      return most;
    }
    case 'none':
      return 0;
  }
}

/** The skin: one picture wrapped round the ball. */
function paintSkin(look: LookGenes): CanvasTexture {
  const W = 1024;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d')!;
  const img = c.createImageData(W, H);
  const body = rgb(look.body);
  const belly = rgb(look.belly);
  const spots = rgb(look.spots);
  // The belly: a soft round patch low on the front, a little narrower than it is tall, reaching up to the mouth.
  const [bx, by, bz] = unit(0, -0.55, 0.84);
  const bellyEdge = Math.cos(0.72);
  for (let y = 0; y < H; y++) {
    const theta = ((y + 0.5) / H) * Math.PI;
    const dy = Math.cos(theta);
    const st = Math.sin(theta);
    for (let x = 0; x < W; x++) {
      const phi = ((x + 0.5) / W) * Math.PI * 2;
      const dx = -Math.cos(phi) * st;
      const dz = Math.sin(phi) * st;
      const p = patternAt(look, dx, dy, dz);
      const [nx, ny, nz] = unit(dx * 1.15, dy, dz);
      const b = edge(nx * bx + ny * by + nz * bz - bellyEdge, 0.02);
      const i = (y * W + x) * 4;
      for (let k = 0; k < 3; k++) {
        const skin = body[k]! + (spots[k]! - body[k]!) * p;
        img.data[i + k] = skin + (belly[k]! - skin) * b;
      }
      img.data[i + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** A ball pulled to a soft point at one end: a cat's ear. */
function taperedBall(): SphereGeometry {
  const g = new SphereGeometry(1, 20, 16);
  const pos = g.attributes.position!;
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) + 1) / 2;
    const k = 1 - 0.72 * Math.pow(t, 1.15);
    pos.setX(i, pos.getX(i) * k);
    pos.setZ(i, pos.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

/** A paw pad, flat, about `r` across, facing +z. */
function padGeometry(shape: LookGenes['padShape'], r: number): ShapeGeometry {
  const s = new Shape();
  switch (shape) {
    case 'round':
      s.absarc(0, 0, r * 0.85, 0, Math.PI * 2, false);
      break;
    case 'diamond':
      s.moveTo(0, r * 1.1);
      s.lineTo(r * 0.8, 0);
      s.lineTo(0, -r * 1.1);
      s.lineTo(-r * 0.8, 0);
      s.closePath();
      break;
    case 'star':
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
        const rr = i % 2 === 0 ? r * 1.15 : r * 0.52;
        if (i === 0) s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      s.closePath();
      break;
    case 'heart':
      s.moveTo(0, -r);
      s.bezierCurveTo(-r * 1.8, r * 0.2, -r * 0.9, r * 1.4, 0, r * 0.5);
      s.bezierCurveTo(r * 0.9, r * 1.4, r * 1.8, r * 0.2, 0, -r);
      break;
  }
  return new ShapeGeometry(s, 10);
}

/** The patch of skin the face is painted on: the front of the ball, with the picture laid on it straight from the front. */
function facePatch(): SphereGeometry {
  const reach = Math.asin(FACE) + 0.06;
  const g = new SphereGeometry(1, 28, 28, Math.PI / 2 - reach, reach * 2, Math.PI / 2 - reach, reach * 2);
  const pos = g.attributes.position!;
  const uv = g.attributes.uv!;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / (2 * FACE) + 0.5, pos.getY(i) / (2 * FACE) + 0.5);
  uv.needsUpdate = true;
  return g;
}

export function buildCritter(look: LookGenes): Critter3D {
  const group = new Group();
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const textures: Texture[] = [];

  const ball = new SphereGeometry(1, 48, 32);
  const smallBall = new SphereGeometry(1, 20, 14);
  geometries.push(ball, smallBall);

  const matte = (colour: Color | string, roughness = 0.88): MeshStandardMaterial => {
    const m = new MeshStandardMaterial({ color: colour, roughness, metalness: 0 });
    materials.push(m);
    return m;
  };
  /** Add a ball stretched to `(rx, ry, rz)` to a parent, casting a shadow. */
  const blob = (parent: Group, material: Material, x: number, y: number, z: number, rx: number, ry: number, rz: number, geometry: BufferGeometry = smallBall): Mesh => {
    const m = new Mesh(geometry, material);
    m.position.set(x, y, z);
    m.scale.set(rx, ry, rz);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  // The blob: one unit across, `roundness` tall for its width, a touch shallower front to back.
  const RX = 1;
  const RY = look.roundness;
  const RZ = 0.95;
  const CY = RY;

  // How it is put together, so each part of a pose has one thing to move:
  //   group   where it stands, and its size
  //   lean    tips the whole critter about its feet, and shakes it
  //   upper   squashes and lifts everything but the feet, about the floor
  //   head    the middle of the blob, tipped back to look up; every part of the body hangs off it
  const lean = new Group();
  group.add(lean);
  const upper = new Group();
  lean.add(upper);
  const head = new Group();
  head.position.y = CY;
  // It looks up a little. The camera looks down on the room, and a face set level on a ball would point at the floor
  // from there: tipped back, the eyes and the belly meet the camera, as they do in the concept pictures.
  head.rotation.x = -LOOK_UP;
  upper.add(head);

  /** A point on the blob's skin (from its middle) and which way the skin faces there, from a direction. */
  const onBody = (dx: number, dy: number, dz: number): { p: Vector3; n: Vector3 } => {
    const [x, y, z] = unit(dx, dy, dz);
    return { p: new Vector3(x * RX, y * RY, z * RZ), n: new Vector3(x / RX, y / RY, z / RZ).normalize() };
  };
  /** The same from the puppet's flat face: across and up as shares of the body's half-width and half-height. */
  const onFace = (xn: number, yn: number): { p: Vector3; n: Vector3 } => {
    const flat = xn * xn + yn * yn;
    // Past the edge of the face (a hand over the top of its head), it is a point on the rim.
    return flat < 0.98 ? onBody(xn, yn, Math.sqrt(1 - flat)) : onBody(xn, yn, 0.14 * Math.sqrt(flat));
  };

  const skin = paintSkin(look);
  textures.push(skin);
  const skinMat = new MeshStandardMaterial({ map: skin, roughness: 0.88, metalness: 0 });
  materials.push(skinMat);
  const body = new Mesh(ball, skinMat);
  body.scale.set(RX, RY, RZ);
  body.castShadow = true;
  body.receiveShadow = true;
  head.add(body);

  // The face. The eyes are real (glossy, with a lid each), low and wide as the puppet has them: 0.36 apart from the
  // middle, 0.08 up. Everything else on the face is painted on a patch of skin over the front of the blob.
  const er = 0.19 * look.eyeSize;
  const eyeYn = 0.08;
  const mouthYn = eyeYn - (1.7 * er) / RY;

  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = faceCanvas.height = FACE_PX;
  const faceCtx = faceCanvas.getContext('2d')!;
  const faceTex = new CanvasTexture(faceCanvas);
  faceTex.colorSpace = SRGBColorSpace;
  textures.push(faceTex);
  const faceMat = new MeshStandardMaterial({ map: faceTex, transparent: true, roughness: 0.88, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  materials.push(faceMat);
  const patch = facePatch();
  geometries.push(patch);
  const face = new Mesh(patch, faceMat);
  face.scale.set(RX * 1.006, RY * 1.006, RZ * 1.006);
  head.add(face);
  // The puppet draws the face for a body of size 1: the whole critter is scaled by its size here.
  const faceLook: LookGenes = { ...look, size: 1 };

  const eyeMat = new MeshPhysicalMaterial({ color: '#2a1b14', roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05 });
  const glintMat = new MeshBasicMaterial({ color: '#ffffff' });
  const lidMat = matte(shade(look.body, -0.1));
  materials.push(eyeMat, glintMat);
  const lidGeo = new SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  geometries.push(lidGeo);
  const eyes: { side: number; socket: Group; eye: Group; lid: Mesh; wet: Mesh }[] = [];
  for (const side of [-1, 1]) {
    const { p, n } = onFace(side * 0.36, eyeYn);
    const socket = new Group();
    socket.position.copy(p).addScaledVector(n, -er * 0.3);
    socket.quaternion.setFromUnitVectors(FRONT, n);
    const eye = new Group();
    socket.add(eye);
    eye.add(new Mesh(smallBall, eyeMat));
    // Two glints, upper left and lower right, as the puppet has: they make the eye read as glossy from any side.
    const big = new Mesh(smallBall, glintMat);
    big.position.set(-0.3, 0.38, 0.8);
    big.scale.setScalar(0.25);
    const small = new Mesh(smallBall, glintMat);
    small.position.set(0.32, -0.3, 0.86);
    small.scale.setScalar(0.12);
    // A third, low and to the left, when its eyes are wet.
    const wet = new Mesh(smallBall, glintMat);
    wet.position.set(-0.4, -0.36, 0.8);
    wet.scale.setScalar(0.15);
    // The lid: half a ball over the eye, swung down from behind it.
    const lid = new Mesh(lidGeo, lidMat);
    lid.scale.setScalar(1.07);
    eye.add(big, small, wet, lid);
    head.add(socket);
    eyes.push({ side, socket, eye, lid, wet });
  }
  {
    const { p, n } = onFace(0, mouthYn + 0.085 / RY);
    const nose = blob(head, matte('#e2868c', 0.5), p.x, p.y, p.z, 0.05, 0.036, 0.03);
    nose.position.addScaledVector(n, 0.004);
    nose.castShadow = false;
  }

  // The arms: a stubby limb from the shoulder to a round hand. Where the hand goes is the pose's.
  const armMat = matte(look.body);
  const arms: { side: number; shoulder: Vector3; limb: Mesh; hand: Mesh }[] = [];
  for (const side of [-1, 1]) {
    const shoulder = onFace(side * 0.9, -0.15).p;
    const limb = blob(head, armMat, 0, 0, 0, 0.15, 0.2, 0.15);
    const hand = blob(head, armMat, 0, 0, 0, 0.17, 0.17, 0.17);
    arms.push({ side, shoulder, limb, hand });
  }
  /** Where a hand goes when it has somewhere to be (the puppet's `handTarget`), a little off the skin. */
  const handAt = (to: PuppetHandTo, side: number): Vector3 => {
    const at = (xn: number, yn: number): Vector3 => {
      const { p, n } = onFace(xn, yn);
      return p.addScaledVector(n, 0.13);
    };
    switch (to) {
      case 'belly':
        return at(-side * 0.2, -0.42);
      case 'tummy':
        return at(side * 0.12, -0.4);
      case 'mouth':
        return at(side * 0.08, mouthYn - 0.12 / RY);
      case 'cheek':
        return at(side * 0.66, eyeYn - (1.5 * er) / RY);
      case 'eyes':
        return at(side * 0.34, eyeYn - (0.9 * er) / RY);
      case 'head':
        return at(side * 0.34, 0.98);
      case 'carry':
        return at(side * 0.3, mouthYn);
    }
  };
  const ARM = 0.3;
  const reach = new Vector3();
  const turn = new Quaternion();
  const placeArm = (arm: (typeof arms)[number], pose: PuppetArm): void => {
    const { side, shoulder, limb, hand } = arm;
    let h: Vector3;
    if (pose.to) {
      h = handAt(pose.to, side);
      reach.copy(h).sub(shoulder);
      if (reach.length() > ARM * 2.6) h = shoulder.clone().addScaledVector(reach.normalize(), ARM * 2.6);
    } else {
      // From hanging straight down (0) to straight out (pi/2) to straight up (pi), out to its own side, a little forward.
      h = new Vector3(shoulder.x + side * (Math.sin(pose.a) * ARM + 0.03), shoulder.y - Math.cos(pose.a) * ARM, shoulder.z + 0.08 + 0.08 * Math.sin(pose.a));
    }
    reach.copy(h).sub(shoulder);
    const len = reach.length();
    hand.position.copy(h);
    limb.position.copy(shoulder).addScaledVector(reach, 0.5);
    limb.scale.set(0.16, len / 2 + 0.1, 0.16);
    limb.quaternion.copy(turn.setFromUnitVectors(UP, reach.normalize()));
  };

  // The feet: big and flat, in the pattern colour, each with a paw pad on its toes.
  const footMat = matte(look.spots);
  const padMat = matte(look.belly, 0.7);
  const padGeo = padGeometry(look.padShape, 0.105);
  geometries.push(padGeo);
  const feet: Group[] = [];
  for (const side of [-1, 1]) {
    const foot = new Group();
    foot.position.set(side * 0.42, 0.16, 0.34);
    blob(foot, footMat, 0, 0, 0, 0.36, 0.17, 0.44).receiveShadow = true;
    const [dx, dy, dz] = unit(0, 0.62, 0.78);
    const at = new Vector3(dx * 0.36, dy * 0.17, dz * 0.44);
    const n = new Vector3(dx / 0.36, dy / 0.17, dz / 0.44).normalize();
    const pad = new Mesh(padGeo, padMat);
    pad.position.copy(at).addScaledVector(n, 0.016);
    pad.quaternion.setFromUnitVectors(FRONT, n);
    foot.add(pad);
    lean.add(foot);
    feet.push(foot);
  }

  // The ears: one to three a side, set apart along the edge of the head, each with an inner ear.
  const innerMat = new MeshPhysicalMaterial({ color: look.earUnderside, roughness: 0.32, iridescence: 0.55, iridescenceIOR: 1.3 });
  materials.push(innerMat);
  const earMat = matte(look.body);
  const pointed = look.earShape === 'pointed' ? taperedBall() : null;
  if (pointed) geometries.push(pointed);
  const count = Math.max(1, Math.min(3, Math.round(look.earPetals)));
  const k = 1 / (1 + 0.2 * (count - 1));
  const hang = look.earShape === 'floppy';
  const ears: { g: Group; side: number; off: number }[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < count; i++) {
      const spread = i - (count - 1) / 2;
      const off = spread * 0.34 * side;
      const a = side * (hang ? 0.85 : 0.84) + off;
      const ear = new Group();
      // Along the head's edge as the puppet has them, and stepped front to back so they don't lie in one flat fan.
      ear.position.set(Math.sin(a) * RX * 0.93, Math.cos(a) * RY * 0.93, -spread * 0.2 * (hang ? 0.6 : 1));
      ear.rotation.y = side * 0.3;
      // (half-width, half-length, half-thickness, how far out its middle is)
      const [w, len, thick, out] =
        look.earShape === 'lobe' ? [0.23, 0.335, 0.11, 0.24] : look.earShape === 'round' ? [0.28, 0.28, 0.12, 0.07] : look.earShape === 'pointed' ? [0.27, 0.39, 0.12, 0.33] : [0.25, 0.43, 0.11, 0.32];
      const geo = pointed ?? smallBall;
      blob(ear, earMat, 0, out * k, 0, w * k, len * k, thick * k, geo);
      const inner = blob(ear, innerMat, 0, (out - 0.03) * k, thick * k * 0.62, w * k * 0.56, len * k * 0.66, thick * k * 0.6, geo);
      inner.castShadow = false;
      head.add(ear);
      ears.push({ g: ear, side, off });
    }
  }

  // The tail, at the back and a little below the middle.
  const tail = new Group();
  tail.position.set(0, -0.45 * RY, -0.86 * RZ);
  head.add(tail);
  const tube = (points: [number, number, number][], radius: number, material: Material): void => {
    const geo = new TubeGeometry(new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z))), 28, radius, 10);
    geometries.push(geo);
    const m = new Mesh(geo, material);
    m.castShadow = true;
    tail.add(m);
  };
  switch (look.tailShape) {
    case 'curl': {
      const path: [number, number, number][] = [
        [0, 0, 0.12],
        [0, -0.02, -0.25],
        [0, 0.1, -0.48],
        [0, 0.33, -0.5],
        [0, 0.48, -0.36],
        [0, 0.47, -0.22],
      ];
      tube(path, 0.105, earMat);
      // A spot at the tip of the curl.
      blob(tail, footMat, 0, 0.47, -0.22, 0.125, 0.125, 0.125);
      break;
    }
    case 'puff': {
      tube(
        [
          [0, 0, 0.12],
          [0, 0.02, -0.15],
          [0, 0.08, -0.34],
        ],
        0.06,
        earMat,
      );
      const fluff = matte(look.belly, 0.95);
      blob(tail, fluff, 0, 0.1, -0.5, 0.23, 0.23, 0.23);
      for (let i = 0; i < 8; i++) {
        // Eight smaller puffs spread evenly over the big one.
        const y = 1 - (2 * (i + 0.5)) / 8;
        const r = Math.sqrt(1 - y * y);
        const a = i * 2.399963;
        blob(tail, fluff, Math.cos(a) * r * 0.19, 0.1 + y * 0.19, -0.5 + Math.sin(a) * r * 0.19, 0.15, 0.15, 0.15);
      }
      break;
    }
    case 'whip': {
      // Thin and long with a small fluffy tip, like a lion's.
      tube(
        [
          [0, 0, 0.12],
          [0, -0.1, -0.3],
          [0, 0.03, -0.44],
          [0, 0.18, -0.6],
          [0, 0.24, -0.8],
        ],
        0.052,
        earMat,
      );
      blob(tail, innerMat, 0, 0.24, -0.88, 0.13, 0.13, 0.13);
      blob(tail, innerMat, 0.02, 0.34, -1.0, 0.105, 0.105, 0.105);
      blob(tail, innerMat, -0.02, 0.14, -1.0, 0.105, 0.105, 0.105);
      break;
    }
    case 'none':
      break;
  }

  // The top of the head.
  const top = new Group();
  top.position.set(0, RY - 0.03, 0.06);
  head.add(top);
  switch (look.topShape) {
    case 'tuft': {
      // A small cloud of fluffy hair.
      const hair = matte(shade(look.body, 0.2), 0.95);
      const puffs: [number, number, number, number][] = [
        [-0.18, 0.1, 0, 0.14],
        [0, 0.22, 0, 0.17],
        [0.18, 0.1, 0, 0.14],
        [-0.06, 0.07, 0.12, 0.13],
        [0.08, 0.07, -0.12, 0.13],
      ];
      for (const [x, y, z, r] of puffs) blob(top, hair, x, y, z, r, r, r);
      break;
    }
    case 'cowlick': {
      // One thick lock of hair that stands up and curls over toward the face.
      const pts: Vector3[] = [new Vector3(0, -0.08, 0), new Vector3(0, 0.16, -0.03)];
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        const phi = Math.PI + t * 1.9 * Math.PI;
        const r = 0.17 * (1 - 0.5 * t);
        pts.push(new Vector3(0, 0.34 - Math.sin(phi) * r, 0.14 + Math.cos(phi) * r));
      }
      const hair = matte(shade(look.body, 0.15));
      const geo = new TubeGeometry(new CatmullRomCurve3(pts), 40, 0.085, 10);
      geometries.push(geo);
      const m = new Mesh(geo, hair);
      m.castShadow = true;
      top.add(m);
      const end = pts[pts.length - 1]!;
      blob(top, hair, end.x, end.y, end.z, 0.085, 0.085, 0.085);
      break;
    }
    case 'bun': {
      // A little round topknot with a band round its foot.
      blob(top, matte(shade(look.body, 0.1)), 0, 0.2, 0, 0.21, 0.19, 0.21);
      const band = new TorusGeometry(0.15, 0.055, 10, 24);
      geometries.push(band);
      const m = new Mesh(band, innerMat);
      m.rotation.x = Math.PI / 2;
      m.position.y = 0.05;
      top.add(m);
      break;
    }
    case 'bare':
      break;
  }

  // The printed marks: the puppet's own drawing of them, on a card that always faces the camera and is never hidden
  // behind the critter. (So a tear or a bandage sits right when it faces you, and floats when it has its back to you.)
  const cardCanvas = document.createElement('canvas');
  cardCanvas.width = cardCanvas.height = CARD.px;
  const cardCtx = cardCanvas.getContext('2d')!;
  const cardTex = new CanvasTexture(cardCanvas);
  cardTex.colorSpace = SRGBColorSpace;
  textures.push(cardTex);
  const cardMat = new SpriteMaterial({ map: cardTex, transparent: true, depthTest: false, depthWrite: false });
  materials.push(cardMat);
  const card = new Sprite(cardMat);
  card.scale.setScalar(CARD.size / PX);
  card.position.set((CARD.left + CARD.size / 2) / PX, -(CARD.top + CARD.size / 2) / PX, 0);
  card.renderOrder = 10;
  card.visible = false;
  group.add(card);

  group.scale.setScalar(look.size);

  // What was last painted, so a still face isn't painted again every picture.
  let facePainted = '';
  let faceAt = -1;
  let cardAt = -1;
  const MOVING_MOUTHS = new Set(['chatter', 'squiggle', 'pant', 'chomp', 'wail', 'grit', 'therm']);
  const pitch = new Quaternion();
  const roll = new Quaternion();

  return {
    group,
    update(pose: PuppetPose): void {
      const t = pose.time;
      const rig = puppetRig(pose);
      // What the feeling alone does, without the action: its tilt is a sideways lean, the action's a lean forward.
      const feeling = pose.action ? puppetRig({ ...pose, action: null }) : rig;

      // The body: squash and stretch, the lift of a hop, the lean, the shake.
      upper.scale.set(rig.sx, rig.sy, rig.sx);
      // (The game works a hop's height out itself and hands it over as `pose.lift`, in pixels before the critter's size.)
      const lifted = rig.lift + (pose.lift ?? 0) / look.size;
      upper.position.y = lifted / PX;
      pitch.setFromAxisAngle(RIGHT, rig.tilt - feeling.tilt);
      roll.setFromAxisAngle(FRONT, -feeling.tilt);
      lean.quaternion.copy(pitch).multiply(roll);
      lean.position.x = rig.dx / PX;

      // The ears: perked up, relaxed or flopped, with a slow sway.
      for (let i = 0; i < ears.length; i++) {
        const { g, side, off } = ears[i]!;
        const lift = rig.earSplit && side === 1 ? -1 : rig.ears;
        const up = Math.max(0, lift);
        const droop = Math.max(0, -lift);
        // More upright than the flat puppet's (0.72): ears that stick straight out sideways vanish seen from the side.
        const tilt = hang ? side * (2.65 + 0.2 * droop - 0.5 * up) + off * 0.5 : side * (0.52 - 0.16 * up + 0.95 * droop) + off * 0.25;
        g.rotation.z = -tilt + 0.04 * Math.sin(t * 1.3 + i * 1.7);
      }
      tail.rotation.y = rig.wag * 2.6;

      // The eyes: a real eye when it is open, with its lid; any other eye is painted on.
      const blink = rig.lid < 0.9 && t % 3.7 < 0.11;
      for (const { side, socket, eye, lid, wet } of eyes) {
        socket.visible = eyeIsSolid(rig, side);
        const s = er * rig.eyeScale;
        eye.scale.set(s, s * 1.15, s * 0.7);
        eye.position.set(rig.look[0] * 0.05, -rig.look[1] * 0.05, 0);
        wet.visible = rig.wet;
        const shut = blink ? 1 : rig.lid;
        lid.visible = shut > 0.02;
        lid.rotation.set((Math.min(1, shut) * 2 - 1) * (Math.PI / 2), 0, side * rig.lidTilt * 0.5);
      }

      placeArm(arms[0]!, rig.armL);
      placeArm(arms[1]!, rig.armR);

      // The feet: each lifts in its turn and steps forward as it does; in a hop they leave the floor with the body.
      const lifts = [rig.footL, rig.footR];
      for (let i = 0; i < 2; i++) {
        feet[i]!.position.y = 0.16 + (lifts[i]! * 1.6 + lifted * 0.9) / PX;
        feet[i]!.position.z = 0.34 + ((lifts[i]! - lifts[1 - i]!) / 6) * 0.11;
      }

      // The face: painted again when it changes, or twelve times a second while a part of it moves.
      const moving = rig.eyes === 'spiral' || MOVING_MOUTHS.has(rig.mouth) || !!pose.talking;
      const now = `${pose.state}|${pose.action ?? ''}|${rig.mouth}|${rig.open.toFixed(1)}|${rig.eyes}|${rig.brow}|${rig.blush.toFixed(1)}|${rig.bags}|${rig.eyeScale.toFixed(2)}`;
      if (now !== facePainted || (moving && Math.abs(t - faceAt) > 1 / 12)) {
        facePainted = now;
        faceAt = t;
        const s = FACE_PX / 2 / (FACE * PX);
        faceCtx.setTransform(1, 0, 0, 1, 0, 0);
        faceCtx.clearRect(0, 0, FACE_PX, FACE_PX);
        faceCtx.setTransform(s, 0, 0, s / RY, FACE_PX / 2, FACE_PX / 2);
        drawPuppetFace(faceCtx, faceLook, pose);
        faceTex.needsUpdate = true;
      }

      // The marks: fifteen times a second while there are any.
      const marks = hasMarks(pose);
      if (marks && Math.abs(t - cardAt) > 1 / 15) {
        cardAt = t;
        const s = CARD.px / CARD.size;
        cardCtx.setTransform(1, 0, 0, 1, 0, 0);
        cardCtx.clearRect(0, 0, CARD.px, CARD.px);
        cardCtx.setTransform(s, 0, 0, s, -CARD.left * s, -CARD.top * s);
        drawPuppetMarks(cardCtx, faceLook, pose);
        cardTex.needsUpdate = true;
      }
      card.visible = marks;
    },
    dispose(): void {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const x of textures) x.dispose();
    },
  };
}
