// Four of the works as 3D shapes (pass 3D; research/3d-prototype.md, D2, D3, D5): the torch, the fountain, the ice box
// and the fan bot. Built like the five in things3d.ts: whole, since the camera turns, from the sizes and colours the flat
// game draws them with (50 stage pixels are one unit; the flat drawing's lowest point, a few pixels under its floor
// line, is y = 0 here). Each state reads by shape or lightness, never by colour alone.

import {
  CanvasTexture,
  CapsuleGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  ConeGeometry,
  DoubleSide,
  Group,
  MeshBasicMaterial,
  PlaneGeometry,
  QuadraticBezierCurve3,
  RingGeometry,
  SRGBColorSpace,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import type { Material, Mesh, Object3D } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { wallSpotIndex } from '../core/index.ts';
import { fountainRim } from '../core/room.ts';
import { FOOTPRINTS } from '../core/world.ts';
import { TORCH_HANG } from '../view/render/things.ts';
import { Kit, flame, glow, shade } from './kit3d.ts';
import type { Thing3D } from './kit3d.ts';

/** Stage pixels to a unit. */
const PX = 50;

// --- The torch: a wooden handle with an iron cup on top. On a wall spot the bracket's ring holds it, hanging lower; on --
// the floor or a shelf it stands in a three-legged foot. Lit, a tall flame and a warm glow; out, a dark, charred cup.

const IRON = '#4d4846';

function torch(): Thing3D {
  const kit = new Kit();
  // All of it is built up from the handle's foot (y = 0), in one group: standing, that is lifted onto its legs; on the
  // wall it is let down, so the cloth band sits in the bracket's ring (the room's ring is 10 pixels over the spot).
  const body = new Group();
  kit.group.add(body);
  // The handle, narrower at the foot.
  kit.lathe([[0, 0], [0.055, 0], [0.07, 0.025], [0.12, 0.76], [0, 0.76]], kit.mat('#94683f', 0.8), body, 18);
  // The cloth bound round its top.
  kit.lathe([[0.112, 0.62], [0.132, 0.632], [0.14, 0.67], [0.134, 0.708], [0.116, 0.72]], kit.mat('#cdbb9a', 0.95), body, 18);
  // The iron cup, wide at its mouth, with a paler lip.
  const iron = kit.mat(IRON, 0.65, 0.25);
  iron.emissive.set('#ff9a50');
  kit.lathe([[0, 0.72], [0.12, 0.72], [0.145, 0.735], [0.255, 0.975], [0.262, 0.995], [0.235, 0.99], [0.225, 0.95], [0, 0.94]], iron, body);
  const lip = kit.mesh(new TorusGeometry(0.25, 0.018, 8, 28), kit.mat(shade(IRON, 0.18), 0.55, 0.25), body);
  lip.rotation.x = Math.PI / 2;
  lip.position.y = 0.995;
  // The pitch in it: a low mound, charred black when it is out.
  const pitch = kit.mat('#26211f', 0.95);
  kit.lathe([[0.232, 0.95], [0.16, 0.965], [0, 0.972]], pitch, body, 24);
  const fire = flame(kit, 24 / PX, 40 / PX, 0.7, body);
  fire.group.position.y = 0.96;
  const halo = glow(kit, (2 * 74) / PX, 0.37, body);
  halo.position.y = 1.2;

  // The foot: three iron legs from low on the handle out to the floor, two to the front and one behind.
  const foot = new Group();
  body.add(foot);
  const legMat = kit.mat(IRON, 0.7, 0.2);
  const join = new Vector3(0, 14 / PX, 0);
  const up = new Vector3(0, 1, 0);
  for (const a of [Math.PI / 6, (5 * Math.PI) / 6, -Math.PI / 2]) {
    // (Its toe a capsule's round end up, so the leg rests on the floor rather than in it.)
    const toe = new Vector3(Math.cos(a) * (13 / PX), -6 / PX + 0.02, Math.sin(a) * (13 / PX));
    const along = join.clone().sub(toe);
    const leg = kit.mesh(new CapsuleGeometry(0.03, along.length() - 0.03, 4, 8), legMat, foot);
    leg.position.copy(toe).add(join).multiplyScalar(0.5);
    leg.quaternion.setFromUnitVectors(up, along.normalize());
  }

  /** Standing, the handle's foot is this high (the legs reach under it); on the wall, this far under the spot. */
  const STAND = 6 / PX;
  const HANG = -TORCH_HANG / PX;
  /** GF: on the Hearth's standing stone it stands upright in the bracket's socket, its foot this far down into it. */
  const SOCKETED = -0.12;
  const self: Thing3D = {
    group: kit.group,
    top: STAND + 1,
    half: 0.28,
    update(s, o, time): void {
      // (On the wall it hangs in the ring, lower than it would stand, so its flame stays inside the room. GF: the Hearth's
      // wall spot is the top of a standing stone: there it stands up in its bracket, the whole handle showing.)
      const onWall = wallSpotIndex(o.on) >= 0;
      body.position.y = onWall ? (s.room === 'hearth' ? SOCKETED : HANG) : STAND;
      foot.visible = !onWall;
      // Its button and tap go by the cup's mouth.
      self.top = body.position.y + 1;
      const lit = o.state === 'lit';
      fire.group.visible = halo.visible = lit;
      pitch.color.set(lit ? '#3a2a1e' : '#26211f');
      // The flame's light on the cup.
      iron.emissiveIntensity = lit ? 0.06 : 0;
      if (lit) {
        fire.update(time);
        halo.material.opacity = 0.34 + 0.05 * Math.sin(time * 8);
      }
    },
    dispose: () => kit.dispose(),
  };
  return self;
}

// --- The fountain: a stone basin on a short column, with water always arcing out of a spout and rippling in the bowl. ----
// It can't be switched off, so it always moves.

const STONE = '#b7b0a4';
const WATER = '#8fb3cc';

function fountain(): Thing3D {
  const kit = new Kit();
  // One turned stone: the round foot, the column, the bowl's underside (the flat drawing's curve, from where it meets
  // the column out to the lip), the lip, and down the inside.
  const under: [number, number][] = [];
  for (let i = 0; i <= 8; i++) {
    const t = 0.84 * (1 - i / 8);
    const u = 1 - t;
    under.push([0.66 * u * u + 2 * 0.56 * u * t, 0.82 * u * u + 2 * 0.48 * u * t + 0.48 * t * t]);
  }
  kit.lathe(
    [
      [0, 0], [0.4, 0], [0.44, 0.04], [0.44, 0.12], [0.4, 0.16], [0.16, 0.16], [0.16, 0.48],
      ...under,
      [0.675, 0.855], [0.66, 0.882], [0.62, 0.885], [0.6, 0.86], [0.585, 0.8], [0.55, 0.7], [0.42, 0.62], [0, 0.6],
    ],
    kit.mat(STONE, 0.9),
    kit.group,
    36,
  );
  // The water in the bowl, a little clear so its stone floor shows through.
  const WATER_Y = 0.79;
  const pool = kit.mat(WATER, 0.15);
  pool.transparent = true;
  pool.opacity = 0.85;
  const surface = kit.mesh(new CircleGeometry(0.6, 36), pool, kit.group, false);
  surface.rotation.x = -Math.PI / 2;
  surface.position.y = WATER_Y;
  surface.receiveShadow = true;
  // The spout, standing up out of the water.
  kit.lathe([[0, 0.7], [0.06, 0.7], [0.06, 1.25], [0.072, 1.275], [0.055, 1.3], [0, 1.305]], kit.mat(shade(STONE, -0.12), 0.9), kit.group, 16);

  // Four arcs of water from its top, one each way round, with drops running down each. (The flat drawing's two, to
  // either side, are the two the camera sees square on from the front.)
  const SPOUT_Y = 1.32;
  const arc = new QuadraticBezierCurve3(new Vector3(0, 0, 0), new Vector3(14 / PX, 18 / PX, 0), new Vector3(25 / PX, WATER_Y - SPOUT_Y, 0));
  const sheet = kit.mat('#e4f0f8', 0.2);
  sheet.transparent = true;
  sheet.depthWrite = false;
  const dropMat = kit.mat(shade(WATER, -0.2), 0.2);
  const tube = new TubeGeometry(arc, 24, 0.028, 8, false);
  const bead = new SphereGeometry(0.042, 10, 8);
  const jets: { g: Group; drops: Mesh[] }[] = [];
  for (let i = 0; i < 4; i++) {
    const g = new Group();
    g.position.y = SPOUT_Y;
    g.rotation.y = (i * Math.PI) / 2;
    kit.group.add(g);
    kit.mesh(tube, sheet, g, false);
    const drops = [0, 1, 2].map(() => {
      const d = kit.mesh(bead, dropMat, g, false);
      d.scale.set(0.8, 1.05, 0.8);
      return d;
    });
    jets.push({ g, drops });
  }
  // Rings spreading out over the water.
  const ripple = new RingGeometry(0.92, 1, 40);
  const rings = [0, 1].map(() => {
    const mat = kit.mat('#ffffff', 0.3);
    mat.transparent = true;
    mat.depthWrite = false;
    const mesh = kit.mesh(ripple, mat, kit.group, false);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = WATER_Y + 0.005;
    return { mesh, mat };
  });
  const self: Thing3D = {
    group: kit.group,
    top: 1.42,
    half: 0.68,
    update(s, _o, time): void {
      // GF: the Hearth's is three times as wide and tall (its footprint, the rules' `RoomDef.footprints`, against the
      // Room's): the same stone, scaled to it. The Room's stays as it was.
      const base = FOOTPRINTS.fountain?.along ?? 4;
      const k = (base + fountainRim(s)) / base;
      if (kit.group.scale.x !== k) kit.group.scale.setScalar(k);
      self.top = 1.42 * k;
      self.half = 0.68 * k;
      // The water's push comes and goes a little, so each arc swells and settles, and shimmers as it does.
      sheet.opacity = 0.72 + 0.06 * Math.sin(time * 9);
      jets.forEach((j, i) => {
        j.g.scale.setScalar(1 + 0.03 * Math.sin(time * 5 + i * 1.7));
        j.drops.forEach((d, k) => arc.getPoint((time * 1.4 + k / 3) % 1, d.position));
      });
      rings.forEach((r, k) => {
        const t = (time * 0.8 + k / 2) % 1;
        const radius = (6 + 19 * t) / PX;
        r.mesh.scale.set(radius, radius, 1);
        r.mat.opacity = 0.85 * (1 - t);
      });
    },
    dispose: () => kit.dispose(),
  };
  return self;
}

// --- The ice box: a chest with a lid and a handle on top, and how many things are in it on a printed tag (0 when empty).
// On, a snowflake on its face, frost teeth hanging under the lid and a cool sheen; off, plain. Told by shape and lightness.

const ICEBOX = '#a9b9c2';

/** A snowflake laid on a face: six spokes, each with a little fork, raised a hair off it. */
function snowflake(kit: Kit, mat: Material, parent: Object3D, x: number, y: number, z: number): Group {
  const g = new Group();
  g.position.set(x, y, z);
  parent.add(g);
  const R = 8 / PX;
  const THIN = 0.016;
  const spoke = new CapsuleGeometry(THIN, R - 2 * THIN, 3, 6);
  const twig = new CapsuleGeometry(THIN * 0.85, 0.32 * R - 2 * THIN * 0.85, 3, 6);
  const lay = (geo: CapsuleGeometry, fromX: number, fromY: number, a: number, long: number): void => {
    // (A capsule stands along y; turned by a less a quarter turn, it lies along a.)
    const m = kit.mesh(geo, mat, g, false);
    m.rotation.z = a - Math.PI / 2;
    m.position.set(fromX + (Math.cos(a) * long) / 2, fromY + (Math.sin(a) * long) / 2, 0);
  };
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    lay(spoke, 0, 0, a, R);
    // The fork, two thirds of the way out.
    const fx = Math.cos(a) * R * 0.6;
    const fy = Math.sin(a) * R * 0.6;
    for (const side of [-0.6, 0.6]) lay(twig, fx, fy, a + side, 0.32 * R);
  }
  g.visible = false;
  return g;
}

function icebox(): Thing3D {
  const kit = new Kit();
  const DEEP = 0.76;
  const FACE = DEEP / 2;
  // The chest, then the lid a little wider over it, its handle, and the latch under the lid's front.
  const chestMat = kit.mat(ICEBOX, 0.75);
  const lidMat = kit.mat(shade(ICEBOX, 0.12), 0.7);
  for (const m of [chestMat, lidMat]) m.emissive.set('#e3eef5');
  const chest = kit.mesh(new RoundedBoxGeometry(1.12, 0.72, DEEP, 4, 0.1), chestMat);
  chest.position.y = 0.36;
  const lid = kit.mesh(new RoundedBoxGeometry(1.24, 0.22, DEEP + 0.12, 4, 0.08), lidMat);
  lid.position.y = 0.77;
  const handle = kit.mesh(new RoundedBoxGeometry(0.36, 0.14, 0.18, 3, 0.06), kit.mat(shade(ICEBOX, -0.2), 0.7));
  handle.position.y = 0.91;
  const latch = kit.mesh(new RoundedBoxGeometry(0.16, 0.12, 0.06, 2, 0.025), kit.mat(shade(ICEBOX, -0.35), 0.7));
  latch.position.set(0, 0.6, FACE + 0.02);

  // The count, printed big on a small canvas and drawn again only when it changes.
  const W = 64;
  const H = 60;
  const SHARP = 2;
  const canvas = document.createElement('canvas');
  canvas.width = W * SHARP;
  canvas.height = H * SHARP;
  const ctx = canvas.getContext('2d')!;
  const tex = kit.keep(new CanvasTexture(canvas));
  tex.colorSpace = SRGBColorSpace;
  const ink = kit.mat('#ffffff', 0.7);
  ink.map = tex;
  ink.transparent = true;
  const card = kit.mat('#f6f0e2', 0.8);
  const ice = kit.mat('#f1f8fc', 0.35);
  ice.emissive.set('#cfe3ee');
  ice.emissiveIntensity = 0.55;
  // The tag and the snowflake are on the front, and again on the back turned round, so they read from behind too.
  const flakes: Group[] = [];
  for (const back of [false, true]) {
    const face = new Group();
    face.rotation.y = back ? Math.PI : 0;
    kit.group.add(face);
    const tag = kit.mesh(new RoundedBoxGeometry(0.32, 0.3, 0.03, 2, 0.012), card, face);
    tag.position.set(0.32, 0.37, FACE + 0.012);
    const label = kit.mesh(new PlaneGeometry(0.3, 0.28), ink, face, false);
    label.position.set(0.32, 0.37, FACE + 0.03);
    flakes.push(snowflake(kit, ice, face, -0.24, 0.37, FACE + 0.008));
  }
  const print = (n: number): void => {
    ctx.setTransform(SHARP, 0, 0, SHARP, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const text = String(n);
    // (A long number is set smaller, to stay on its tag.)
    ctx.font = '700 46px system-ui, sans-serif';
    const wide = ctx.measureText(text).width;
    if (wide > W - 6) ctx.font = `700 ${Math.floor((46 * (W - 6)) / wide)}px system-ui, sans-serif`;
    ctx.fillStyle = '#3a3026';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, W / 2, H / 2 + 2);
    tex.needsUpdate = true;
  };

  // Frost teeth hanging from under the lid's edge, all the way round, long and short by turns as in the flat drawing.
  // (Each starts a little up inside the lid and against the chest, so none pokes out past the lid's rounded edge.)
  const teeth = new Group();
  teeth.visible = false;
  kit.group.add(teeth);
  const tooth = (x: number, z: number, longOne: boolean): void => {
    const long = (longOne ? 7 : 4.5) / PX + 0.01;
    const t = kit.mesh(new ConeGeometry(0.045, long, 7), ice, teeth, false);
    t.rotation.x = Math.PI;
    t.position.set(x, 0.68 - long / 2, z);
  };
  for (let k = -3; k <= 3; k++) for (const side of [-1, 1]) tooth((k * 8.5) / PX, side * (FACE + 0.015), k % 2 === 0);
  for (let k = -2; k <= 2; k++) for (const side of [-1, 1]) tooth(side * 0.575, k * 0.15, k % 2 === 0);

  let printed = -1;
  return {
    group: kit.group,
    top: 0.98,
    half: 0.62,
    update(s, o): void {
      const on = o.state === 'on';
      teeth.visible = on;
      for (const f of flakes) f.visible = on;
      // On, a cool sheen: paler and glossier. Off, plain and matte.
      chestMat.emissiveIntensity = lidMat.emissiveIntensity = on ? 0.2 : 0;
      chestMat.roughness = on ? 0.35 : 0.75;
      lidMat.roughness = on ? 0.35 : 0.7;
      const count = s.icebox?.length ?? 0;
      if (count !== printed) {
        printed = count;
        print(count);
      }
    },
    dispose: () => kit.dispose(),
  };
}

// --- The fan bot: an orb with two propellers, hanging in the air. Off, its blades stand still, its eyes are dim and it --
// hangs level; on, the blades turn (a pale disc each), its eyes light and cool air falls from it in wavy threads; flying,
// it also turns to face the way it goes, tilts into it and trails speed lines.

const BODY = '#a7b3bd';
const BLADE = '#6f7c88';
/**
 * Where its orb's middle hangs: 22 pixels over the flat drawing's floor line, and that line 8 over the foot (y = 0).
 * The room lifts the whole of it to its height in the air.
 */
const MID = (22 + 8) / PX;

function fan(): Thing3D {
  const kit = new Kit();
  // Which way round it faces, then its tilt and bob, about the orb's middle.
  const facing = new Group();
  kit.group.add(facing);
  const bot = new Group();
  bot.position.y = MID;
  facing.add(bot);
  const R = 16 / PX;
  kit.mesh(new SphereGeometry(R, 28, 20), kit.mat(BODY, 0.5, 0.15), bot);
  // Its eye-band: a dark visor round the front of the orb, with two round lights in it.
  kit.mesh(new SphereGeometry(R + 0.008, 24, 8, Math.PI / 2 - 0.75, 1.5, 1.2, 0.62), kit.mat(shade(BODY, -0.45), 0.35), bot, false);
  const eyeOn = kit.lit('#f2f7fa');
  const eyeOff = kit.mat(shade(BODY, 0.1), 0.6);
  const eyes = [-1, 1].map((side) => {
    const e = kit.mesh(new SphereGeometry(0.042, 12, 10), eyeOff, bot, false);
    e.position.set(side * 0.09, 0.02, 0.317);
    return e;
  });
  // The two arms up to the propellers.
  const armMat = kit.mat(shade(BODY, -0.3), 0.6, 0.1);
  for (const side of [-1, 1]) {
    const arm = kit.mesh(new CapsuleGeometry(0.03, 0.2, 4, 8), armMat, bot);
    arm.position.set(side * 0.24, 0.34, 0);
    arm.rotation.z = -side * Math.atan2(0.16, 0.2);
  }
  // The propellers: a hub and two blades each, and a pale disc where the blades sweep while they turn.
  const bladeMat = kit.mat(BLADE, 0.55, 0.1);
  const hubMat = kit.mat(shade(BLADE, -0.1), 0.5, 0.1);
  const sweep = kit.mat('#e9eef2', 0.5);
  sweep.transparent = true;
  sweep.opacity = 0.35;
  sweep.depthWrite = false;
  sweep.side = DoubleSide;
  const rotors = [-1, 1].map((side) => {
    const at = new Group();
    at.position.set(side * 0.32, 0.46, 0);
    bot.add(at);
    kit.mesh(new SphereGeometry(0.06, 12, 8), hubMat, at).scale.y = 0.7;
    const spin = new Group();
    at.add(spin);
    for (const end of [-1, 1]) {
      const b = kit.mesh(new SphereGeometry(1, 12, 8), bladeMat, spin);
      b.scale.set(0.14, 0.018, 0.045);
      b.position.x = end * 0.16;
    }
    const disc = kit.mesh(new CircleGeometry(0.3, 28), sweep, at, false);
    disc.rotation.x = -Math.PI / 2;
    return { spin, disc };
  });
  // The cool air falling from it: wavy threads drifting down and fading, three round under it so they show from any side.
  const wave = new TubeGeometry(
    new CatmullRomCurve3([new Vector3(0, 0, 0), new Vector3(0.04, -0.05, 0), new Vector3(0, -0.1, 0), new Vector3(-0.04, -0.15, 0), new Vector3(0, -0.2, 0)]),
    16,
    0.018,
    6,
    false,
  );
  const air = [0, 1, 2].map((i) => {
    const mat = kit.keep(new MeshBasicMaterial({ color: '#c9dded', transparent: true, depthWrite: false, toneMapped: false }));
    const mesh = kit.mesh(wave, mat, bot, false);
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    mesh.position.set(Math.cos(a) * 0.16, 0, Math.sin(a) * 0.16);
    mesh.rotation.y = -a;
    return { mesh, mat };
  });
  // Speed lines behind it while it flies.
  const trail = kit.mat('#8c97a3', 0.7);
  trail.transparent = true;
  trail.opacity = 0.6;
  const speed = new Group();
  bot.add(speed);
  for (const dy of [-6, 2, 10]) {
    const line = kit.mesh(new CapsuleGeometry(0.02, 0.24, 3, 6), trail, speed, false);
    line.rotation.x = Math.PI / 2;
    line.position.set(0, -dy / PX, -0.58);
  }

  let face = 0;
  let last = -1;
  return {
    group: kit.group,
    top: MID + 0.5,
    half: 0.62,
    update(_s, o, time): void {
      const turning = o.state === 'on' || o.state === 'flying';
      const flying = o.state === 'flying';
      const dir = o.dir === -1 ? -1 : 1;
      // Flying, it turns (not snaps) to face the way it goes; hanging, it faces the front of the room.
      const want = flying ? (dir * Math.PI) / 2 : 0;
      const dt = last < 0 ? 1 : Math.min(0.1, Math.max(0, time - last));
      last = time;
      face += (want - face) * Math.min(1, dt * 6);
      facing.rotation.y = face;
      // (Turning, it bobs a little as it hangs; flying, it tilts into the way it goes.)
      bot.rotation.x = flying ? 0.12 : 0;
      bot.position.y = MID + (turning ? (Math.sin(time * 3) * 1.5) / PX : 0);
      speed.visible = flying;
      rotors.forEach((r, i) => {
        r.disc.visible = turning;
        r.spin.rotation.y = turning ? time * 22 + i * 1.3 : 0.4 + i * 1.1;
      });
      for (const e of eyes) e.material = turning ? eyeOn : eyeOff;
      air.forEach((a, i) => {
        a.mesh.visible = turning;
        if (!turning) return;
        const t = (time * 0.9 + i / 3) % 1;
        a.mesh.position.y = -(18 + t * 26) / PX;
        a.mat.opacity = 0.85 * (1 - t);
      });
    },
    dispose: () => kit.dispose(),
  };
}

/** The works that are shapes, by kind. */
export const WORKS: Partial<Record<string, () => Thing3D>> = { torch, fountain, icebox, fan };
