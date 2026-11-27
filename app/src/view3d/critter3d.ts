// The critter as 3D shapes, built from its look genes (pass 3D, slice 1a; research/3d-prototype.md, C1).
//
// The same genes the flat puppet draws (core/look.ts), the same proportions (view/puppet.ts: 50 puppet pixels are one
// unit here, so the body is one unit across at size 1), and the same rule: every part is whole all the way round, so
// the camera can turn (B5). One soft blob, stubby arms, flat feet, and the swappable parts: ears, a tail, a top, a skin
// pattern, a blush and paw pads.
//
// The skin is one painted picture wrapped round the blob: body colour, the pattern, the belly, the blush. It is
// painted point by point from where each point sits on the ball, so a spot is round at the top of the head too.
//
// Slice 1a has three moves (stand, walk, hop) so the shapes can be judged alive. Feelings and the twelve actions are
// slice 1b. This module knows nothing about the simulation.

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
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry, Material, Texture } from 'three';
import type { LookGenes } from '../core/look.ts';

export type Move = 'stand' | 'walk' | 'hop';

export interface Critter3D {
  /** Its feet are at the group's origin, and it faces +z. */
  group: Group;
  /** Move it for this moment. `t` is seconds; a frozen `t` is a still picture. */
  update(t: number, move: Move): void;
  dispose(): void;
}

const FRONT = new Vector3(0, 0, 1);
/** How far back it tips to look up at the camera, in radians (about 15 degrees). */
const LOOK_UP = 0.27;
const RIGHT = new Vector3(1, 0, 0);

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

/** The blush mark, in the puppet's own pixels (50 to a unit), at the origin. */
function blushPath(c: CanvasRenderingContext2D, shape: LookGenes['blushShape']): void {
  switch (shape) {
    case 'oval':
      c.beginPath();
      c.ellipse(0, 0, 9, 5, 0, 0, Math.PI * 2);
      c.fill();
      break;
    case 'heart':
      c.beginPath();
      c.moveTo(0, 5);
      c.bezierCurveTo(-9, -1, -4.5, -7, 0, -2.5);
      c.bezierCurveTo(4.5, -7, 9, -1, 0, 5);
      c.fill();
      break;
    case 'dots':
      for (const [x, y] of [
        [-5, 1],
        [1, -2],
        [6, 2],
      ] as const) {
        c.beginPath();
        c.arc(x, y, 2.6, 0, Math.PI * 2);
        c.fill();
      }
      break;
    case 'lines':
      c.lineWidth = 2;
      c.lineCap = 'round';
      for (let i = -1; i <= 1; i++) {
        c.beginPath();
        c.moveTo(i * 5 - 2, 4);
        c.lineTo(i * 5 + 2, -4);
        c.stroke();
      }
      break;
  }
}

/** The skin: one picture wrapped round the ball. `cheeks` is where the blush goes (directions from the middle). */
function paintSkin(look: LookGenes, cheeks: [number, number, number][]): CanvasTexture {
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

  // The blush, drawn on top. Near the middle of the picture a unit on the ball is W / 2π pixels.
  const px = W / (2 * Math.PI) / 50;
  c.fillStyle = 'rgba(238,110,125,0.6)';
  c.strokeStyle = 'rgba(238,110,125,0.7)';
  for (const [dx, dy, dz] of cheeks) {
    const lon = Math.atan2(dx, dz);
    const lat = Math.asin(dy);
    c.save();
    c.translate((0.25 + lon / (2 * Math.PI)) * W, (0.5 - lat / Math.PI) * H);
    c.scale(px / Math.cos(lat), px);
    blushPath(c, look.blushShape);
    c.restore();
  }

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
  /** A point on the blob's skin and which way the skin faces there, from a direction out of its middle. */
  const onBody = (dx: number, dy: number, dz: number): { p: Vector3; n: Vector3 } => {
    const [x, y, z] = unit(dx, dy, dz);
    return { p: new Vector3(x * RX, CY + y * RY, z * RZ), n: new Vector3(x / RX, y / RY, z / RZ).normalize() };
  };
  /** The same from the puppet's flat face: across and up as shares of the body's half-width and half-height. */
  const onFace = (xn: number, yn: number): { p: Vector3; n: Vector3; d: [number, number, number] } => {
    const zn = Math.sqrt(Math.max(0.02, 1 - xn * xn - yn * yn));
    return { ...onBody(xn, yn, zn), d: unit(xn, yn, zn) };
  };

  // Everything but the feet squashes and sways together, about the floor.
  const upper = new Group();
  group.add(upper);

  // The face: eyes low and wide, a small nose, a little mouth (puppet: eyes 0.36 apart from the middle, 0.08 up).
  const er = 0.19 * look.eyeSize;
  const eyeYn = 0.08;
  const cheekYn = eyeYn - (1.95 * er) / RY;
  const cheeks = [-1, 1].map((side) => onFace(side * 0.58, cheekYn).d);

  const skin = paintSkin(look, cheeks);
  textures.push(skin);
  const skinMat = new MeshStandardMaterial({ map: skin, roughness: 0.88, metalness: 0 });
  materials.push(skinMat);
  const body = new Mesh(ball, skinMat);
  body.position.y = CY;
  body.scale.set(RX, RY, RZ);
  body.castShadow = true;
  body.receiveShadow = true;
  upper.add(body);

  const eyeMat = new MeshPhysicalMaterial({ color: '#2a1b14', roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05 });
  const glintMat = new MeshBasicMaterial({ color: '#ffffff' });
  materials.push(eyeMat, glintMat);
  const eyes: Group[] = [];
  for (const side of [-1, 1]) {
    const { p, n } = onFace(side * 0.36, eyeYn);
    const eye = new Group();
    eye.position.copy(p).addScaledVector(n, -er * 0.3);
    eye.quaternion.setFromUnitVectors(FRONT, n);
    eye.scale.set(er, er * 1.15, er * 0.7);
    const dark = new Mesh(smallBall, eyeMat);
    eye.add(dark);
    // Two glints, upper left and lower right, as the puppet has: they make the eye read as glossy from any side.
    const big = new Mesh(smallBall, glintMat);
    big.position.set(-0.3, 0.38, 0.8);
    big.scale.setScalar(0.25);
    const small = new Mesh(smallBall, glintMat);
    small.position.set(0.32, -0.3, 0.86);
    small.scale.setScalar(0.12);
    eye.add(big, small);
    upper.add(eye);
    eyes.push(eye);
  }

  const mouthYn = eyeYn - (1.75 * er) / RY;
  const lineMat = matte(shade(look.body, -0.62), 0.6);
  const smile = new TorusGeometry(0.055, 0.017, 8, 14, Math.PI);
  geometries.push(smile);
  for (const side of [-1, 1]) {
    const { p, n } = onFace(side * 0.055, mouthYn);
    const m = new Mesh(smile, lineMat);
    m.position.copy(p).addScaledVector(n, 0.004);
    m.quaternion.setFromUnitVectors(FRONT, n);
    // The lower half of the ring: a smile.
    m.rotateZ(Math.PI);
    upper.add(m);
  }
  {
    const { p, n } = onFace(0, mouthYn + 0.075 / RY);
    const nose = blob(upper, matte('#e2868c', 0.5), p.x, p.y, p.z, 0.05, 0.036, 0.03);
    nose.position.addScaledVector(n, 0.004);
    nose.castShadow = false;
  }

  // The arms: stubby, at the sides, a little forward.
  const armMat = matte(look.body);
  const arms: Group[] = [];
  for (const side of [-1, 1]) {
    const { p } = onBody(side * 0.93, -0.2, 0.3);
    const arm = new Group();
    arm.position.copy(p);
    blob(arm, armMat, side * 0.08, -0.1, 0.02, 0.17, 0.26, 0.17).rotation.z = side * 0.5;
    upper.add(arm);
    arms.push(arm);
  }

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
    group.add(foot);
    feet.push(foot);
  }

  // The ears: one to three a side, set apart along the edge of the head, each with an inner ear.
  const innerMat = new MeshPhysicalMaterial({ color: look.earUnderside, roughness: 0.32, iridescence: 0.55, iridescenceIOR: 1.3 });
  materials.push(innerMat);
  const earMat = matte(look.body);
  const pointed = look.earShape === 'pointed' ? taperedBall() : null;
  if (pointed) geometries.push(pointed);
  const n = Math.max(1, Math.min(3, Math.round(look.earPetals)));
  const k = 1 / (1 + 0.2 * (n - 1));
  const ears: { g: Group; rest: number; side: number }[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const spread = i - (n - 1) / 2;
      const off = spread * 0.34 * side;
      const hang = look.earShape === 'floppy';
      const a = side * (hang ? 0.85 : 0.84) + off;
      const ear = new Group();
      // Along the head's edge as the puppet has them, and stepped front to back so they don't lie in one flat fan.
      ear.position.set(Math.sin(a) * RX * 0.93, CY + Math.cos(a) * RY * 0.93, -spread * 0.2 * (hang ? 0.6 : 1));
      // More upright than the flat puppet's (0.72): ears that stick straight out sideways vanish when seen from the side.
      const tilt = hang ? side * 2.65 + off * 0.5 : side * 0.52 + off * 0.25;
      ear.rotation.set(0, side * 0.3, -tilt);
      // (half-width, half-length, half-thickness, how far out its middle is)
      const [w, len, thick, out] =
        look.earShape === 'lobe' ? [0.23, 0.335, 0.11, 0.24] : look.earShape === 'round' ? [0.28, 0.28, 0.12, 0.07] : look.earShape === 'pointed' ? [0.27, 0.39, 0.12, 0.33] : [0.25, 0.43, 0.11, 0.32];
      const geo = pointed ?? smallBall;
      blob(ear, earMat, 0, out * k, 0, w * k, len * k, thick * k, geo);
      const inner = blob(ear, innerMat, 0, (out - 0.03) * k, thick * k * 0.62, w * k * 0.56, len * k * 0.66, thick * k * 0.6, geo);
      inner.castShadow = false;
      upper.add(ear);
      ears.push({ g: ear, rest: -tilt, side });
    }
  }

  // The tail, at the back and a little below the middle.
  const tail = new Group();
  tail.position.set(0, CY - 0.45 * RY, -0.86 * RZ);
  upper.add(tail);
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
  top.position.set(0, 2 * RY - 0.03, 0.06);
  upper.add(top);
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

  // It looks up a little. The camera looks down on the room, and a face set level on a ball would point at the floor
  // from there: tipped back, the eyes and the belly meet the camera, as they do in the concept pictures.
  const head = new Group();
  head.position.y = CY;
  head.rotation.x = -LOOK_UP;
  for (const part of [...upper.children]) {
    part.position.y -= CY;
    head.add(part);
  }
  upper.add(head);

  group.scale.setScalar(look.size);

  const eyeScaleY = er * 1.15;
  const lean = new Quaternion();
  return {
    group,
    update(t: number, move: Move): void {
      // Always: breathing, a blink every few seconds, ears that sway, a tail that wags.
      const breath = Math.sin(t * 1.8);
      const blink = t % 3.7 < 0.11 ? 0.12 : 1;
      for (const e of eyes) e.scale.y = eyeScaleY * blink;
      for (let i = 0; i < ears.length; i++) ears[i]!.g.rotation.z = ears[i]!.rest + 0.045 * Math.sin(t * 1.3 + i * 1.7);
      tail.rotation.y = 0.32 * Math.sin(t * 3.1);

      let sx = 1 + 0.012 * breath;
      let sy = 1 - 0.018 * breath;
      let lift = 0;
      let sway = 0;
      const step = [0, 0];
      const raise = [0, 0];
      let swing = 0;
      if (move === 'walk') {
        // A waddle: it rocks side to side, and each foot lifts and slides forward in turn.
        const s = Math.sin(t * 8);
        sway = 0.07 * s;
        lift = 0.04 * Math.abs(s);
        step[0] = 0.14 * s;
        step[1] = -0.14 * s;
        raise[0] = 0.1 * Math.max(0, Math.cos(t * 8));
        raise[1] = 0.1 * Math.max(0, -Math.cos(t * 8));
        swing = 0.5 * s;
      } else if (move === 'hop') {
        // A hop: it squashes on the floor and stretches in the air.
        const h = Math.abs(Math.sin(t * 3.2));
        lift = h * 0.75;
        sy = 0.88 + 0.2 * Math.min(1, h * 2.2);
        sx = 1 + (1 - sy) * 0.6;
        raise[0] = raise[1] = h * 0.68;
        swing = -0.9 * h;
      }
      upper.scale.set(sx, sy, sx);
      upper.position.y = lift;
      upper.quaternion.copy(lean.setFromAxisAngle(FRONT, sway));
      for (let i = 0; i < 2; i++) {
        feet[i]!.position.z = 0.34 + step[i]!;
        feet[i]!.position.y = 0.16 + raise[i]!;
        // Walking, the arms swing in turn; hopping, both go up.
        arms[i]!.quaternion.setFromAxisAngle(RIGHT, move === 'hop' ? swing : (i === 0 ? 1 : -1) * swing);
      }
    },
    dispose(): void {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const x of textures) x.dispose();
    },
  };
}
