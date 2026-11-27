// Toys and furniture as 3D shapes (pass 3D): the ball, the doll, the jack-in-the-box, the lava lamp, the bed and the
// trampoline. Built as the five in things3d.ts are: whole, since the camera turns, from the sizes and colours the flat game
// draws them with (things.ts and furniture.ts; 50 stage pixels are one unit), each standing on its foot at y = 0.
//
// The same soft-light rules (D3): no outlines, rounded forms, real light for the shading. Each state reads by shape,
// height or lightness, never by colour alone.

import { BackSide, CapsuleGeometry, CatmullRomCurve3, CylinderGeometry, Group, MeshBasicMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import type { Material, Mesh, Object3D } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TICK_HZ, VERBS } from '../core/index.ts';
import { Kit, glow, shade } from './kit3d.ts';
import type { Thing3D } from './kit3d.ts';

// --- Shared bits ------------------------------------------------------------------------------------------------------

/** Seconds since the last frame, for easing: a whole second on the first, so it starts as it is; a tenth at most after a pause. */
function clock(): (time: number) => number {
  let last = -1;
  return (time) => {
    const dt = last < 0 ? 1 : Math.min(0.1, Math.max(0, time - last));
    last = time;
    return dt;
  };
}

/** How far to go toward a target this frame, so a change takes about as long at any frame rate. */
function easeBy(dt: number, rate: number): number {
  return 1 - Math.exp(-dt * rate);
}

/** A spot on a round head's surface, `yaw` round from the front and `pitch` down from its middle. What goes in it faces out. */
function onHead(head: Object3D, r: number, yaw: number, pitch: number): Group {
  const turn = new Group();
  turn.rotation.set(pitch, yaw, 0, 'YXZ');
  head.add(turn);
  const spot = new Group();
  spot.position.z = r;
  turn.add(spot);
  return spot;
}

/** A button eye or a blush: a small flattened bead, half set into the face. */
function dot(kit: Kit, spot: Object3D, r: number, material: Material, tall = 1): Mesh {
  const m = kit.mesh(new SphereGeometry(r, 10, 8), material, spot, false);
  m.scale.set(1, tall, 0.45);
  return m;
}

/** A stitched smile: a thin arc, the lower part of a circle, `gap` short of level at each end. */
function smile(kit: Kit, spot: Object3D, r: number, colour: string, gap: number): void {
  const arc = kit.mesh(new TorusGeometry(r, 0.012, 6, 14, Math.PI - 2 * gap), kit.mat(colour, 0.8), spot, false);
  arc.rotation.z = Math.PI + gap;
}

// --- The ball: blue, with two yellow panels running from a pale button to its twin on the far side. It rolls as it goes. -

function ball(): Thing3D {
  const kit = new Kit();
  const R = 24 / 50;
  // It turns round the axis from button to button, which points out of its front, as the flat ball turns round its middle.
  const spin = new Group();
  spin.position.y = R;
  kit.group.add(spin);
  const axis = new Group();
  axis.rotation.x = Math.PI / 2;
  spin.add(axis);
  const blue = kit.mat('#4f7fb8', 0.5);
  const yellow = kit.mat('#efc95a', 0.5);
  // Four panels round the axis: the yellow ones a radian wide and opposite each other, blue between.
  const panels = [[-0.5, 1, yellow], [0.5, Math.PI - 1, blue], [Math.PI - 0.5, 1, yellow], [Math.PI + 0.5, Math.PI - 1, blue]] as const;
  for (const [from, wide, paint] of panels) kit.mesh(new SphereGeometry(R, Math.round(wide * 6), 16, from, wide), paint, axis);
  // The buttons where the panels meet, a hair proud of the ball so they never flicker into it.
  const cream = kit.mat('#f4efe4', 0.5);
  for (const from of [0, Math.PI - 0.17]) kit.mesh(new SphereGeometry(R * 1.006, 14, 3, 0, Math.PI * 2, from, 0.17), cream, axis, false);
  return {
    group: kit.group,
    top: 2 * R,
    half: R,
    update(): void {
      // It rolls without slipping: turned by how far along the room it is over its radius, clockwise going right.
      spin.rotation.z = -kit.group.position.x / R;
    },
    dispose: () => kit.dispose(),
  };
}

// --- The doll: a rag doll sitting on the floor, in a dress, with yarn hair and button eyes. Squashed while it is cuddled,
// and squeaking rings from its head when pressed. ------------------------------------------------------------------------

function doll(): Thing3D {
  const kit = new Kit();
  const SKIN = '#e9c7a6';
  const skin = kit.mat(SKIN, 0.9);
  const hair = kit.mat('#9a5a44', 0.95);
  // Everything but the squeak, squashed from its foot (wider and lower) while a critter cuddles it.
  const body = new Group();
  kit.group.add(body);
  // Its legs, sticking out in front from under the hem, as a sitting doll's do.
  for (const side of [-1, 1]) {
    const leg = kit.mesh(new CapsuleGeometry(0.07, 0.18, 4, 10), skin, body);
    leg.rotation.x = Math.PI / 2;
    leg.position.set(side * 0.13, 0.07, 0.32);
  }
  // The dress: the flat one's flared outline, turned.
  kit.lathe([[0, 0], [0.3, 0], [0.37, 0.025], [0.38, 0.08], [0.341, 0.215], [0.285, 0.38], [0.211, 0.575], [0.12, 0.8], [0.06, 0.81], [0, 0.81]], kit.mat('#6f9a90', 0.9), body);
  const collar = kit.mesh(new SphereGeometry(1, 18, 10), kit.mat('#efe6d6', 0.85), body);
  collar.scale.set(0.17, 0.06, 0.17);
  collar.position.y = 0.79;
  // Arms down its sides, the hands out a little, along the flare of the dress.
  for (const side of [-1, 1]) {
    const arm = kit.mesh(new CapsuleGeometry(0.075, 0.22, 4, 10), skin, body);
    arm.position.set(side * 0.26, 0.42, 0.03);
    arm.rotation.z = side * 0.6;
  }
  // The head: yarn hair over its top and down its back, a bunch on each side, button eyes and a stitched smile.
  const HEAD_R = 0.26;
  const head = new Group();
  head.position.y = 0.98;
  body.add(head);
  kit.mesh(new SphereGeometry(HEAD_R, 24, 16), skin, head);
  kit.mesh(new SphereGeometry(HEAD_R + 0.012, 24, 8, 0, Math.PI * 2, 0, 1.15), hair, head);
  kit.mesh(new SphereGeometry(HEAD_R + 0.018, 16, 12, Math.PI, Math.PI, 0, 2.1), hair, head);
  for (const side of [-1, 1]) {
    const bunch = kit.mesh(new SphereGeometry(1, 12, 10), hair, head);
    bunch.scale.set(0.08, 0.1, 0.08);
    bunch.position.set(side * 0.28, -0.02, 0);
  }
  const button = kit.mat('#3a2e28', 0.5);
  for (const side of [-1, 1]) dot(kit, onHead(head, HEAD_R, side * 0.355, 0.08), 0.038, button);
  smile(kit, onHead(head, HEAD_R, 0, 0.31), 0.064, shade(SKIN, -0.4), 0.35);
  // The squeak: two thin arcs going out from its head on one side, as the flat game's do, on a stand that faces the camera.
  const squeak = new Group();
  squeak.position.y = 1.0;
  squeak.visible = false;
  kit.group.add(squeak);
  const rings = [0, 1].map(() => {
    const fade = kit.keep(new MeshBasicMaterial({ color: '#46403b', transparent: true, depthWrite: false, toneMapped: false }));
    const ring = kit.mesh(new TorusGeometry(0.32, 0.02, 6, 14, 1.1), fade, squeak, false);
    ring.rotation.z = -0.55;
    return { ring, fade };
  });
  const TOP = 1.26;
  const HALF = 0.42;
  const tick = clock();
  const self: Thing3D = {
    group: kit.group,
    top: TOP,
    half: HALF,
    update(s, o, time, yaw): void {
      const cuddled = s.critters.some((c) => c.pet.attention === o.cls && VERBS[c.pet.action] === 'rest' && c.pet.phase === 'act');
      const k = easeBy(tick(time), 12);
      body.scale.x += ((cuddled ? 1.08 : 1) - body.scale.x) * k;
      body.scale.y += ((cuddled ? 0.9 : 1) - body.scale.y) * k;
      body.scale.z = body.scale.x;
      self.top = TOP * body.scale.y;
      self.half = HALF * body.scale.x;
      // For a second and a bit after the last press, fading as it goes.
      const at = Math.max(...s.critters.map((c) => c.pet.squeakAt));
      const age = at >= 0 ? (s.tick - at) / TICK_HZ : -1;
      squeak.visible = age >= 0 && age <= 1.2;
      if (!squeak.visible) return;
      squeak.rotation.y = yaw - kit.group.rotation.y;
      rings.forEach(({ ring, fade }, i) => {
        const t = (age * 0.8 + i / 2) % 1;
        ring.scale.set(1 + t, 1 + t, 1);
        fade.opacity = (1 - age / 1.2) * Math.sin(t * Math.PI) * 0.85;
      });
    },
    dispose: () => kit.dispose(),
  };
  return self;
}

// --- The jack-in-the-box: a painted wooden box with a crank. Shut, its lid is down; open, the lid is flung back, the dark
// way in shows, and a jester on a spring bobs out of it. (One painted colour with a panel, not stripes: stripes mean "in
// progress".) ------------------------------------------------------------------------------------------------------------

function jack(): Thing3D {
  const kit = new Kit();
  const PAINT = '#a9584a';
  const BOX = 0.96;
  const BOX_H = 0.92;
  kit.mesh(new RoundedBoxGeometry(BOX, BOX_H, BOX, 4, 0.06), kit.mat(PAINT, 0.8)).position.y = BOX_H / 2;
  // A raised panel on each side, with a pale diamond on all but the crank's.
  const panel = kit.mat(shade(PAINT, 0.12), 0.8);
  const cream = kit.mat('#e8d9b8', 0.8);
  for (let k = 0; k < 4; k++) {
    const face = new Group();
    face.rotation.y = (k * Math.PI) / 2;
    kit.group.add(face);
    kit.mesh(new RoundedBoxGeometry(0.68, 0.64, 0.04, 2, 0.015), panel, face).position.set(0, 0.44, BOX / 2 + 0.01);
    // (k = 1 is the right-hand side, where the crank is.)
    if (k === 1) continue;
    // A four-sided prism stood on its point is the diamond.
    const diamond = kit.mesh(new CylinderGeometry(1, 1, 1, 4).rotateX(Math.PI / 2).scale(0.18, 0.22, 0.02), cream, face, false);
    diamond.position.set(0, 0.44, BOX / 2 + 0.035);
  }
  // The crank on its right side: an axle out, an arm up, a wooden knob.
  const iron = kit.mat('#5d5550', 0.6, 0.3);
  const axle = kit.mesh(new CylinderGeometry(0.03, 0.03, 0.18, 8), iron);
  axle.rotation.z = Math.PI / 2;
  axle.position.set(0.57, 0.52, 0);
  kit.mesh(new CapsuleGeometry(0.03, 0.18, 3, 8), iron).position.set(0.66, 0.61, 0);
  kit.mesh(new SphereGeometry(0.07, 12, 10), kit.mat('#7a5f48', 0.7)).position.set(0.66, 0.74, 0);
  // The way in, dark, just proud of the box's top: under the lid when it is shut, plain to see from above when it is open.
  kit.mesh(new RoundedBoxGeometry(0.8, 0.02, 0.8, 2, 0.008), kit.mat(shade(PAINT, -0.55), 0.95), kit.group, false).position.y = BOX_H + 0.003;
  // The lid, hinged along the box's left top edge, as the flat one swings.
  const hinge = new Group();
  hinge.position.set(-0.52, 0.91, 0);
  kit.group.add(hinge);
  kit.mesh(new RoundedBoxGeometry(1.04, 0.14, 1.04, 3, 0.05), kit.mat(shade(PAINT, -0.12), 0.8), hinge).position.set(0.52, 0.06, 0);
  // The spring: a coil, built at its usual length and stretched as the jester bobs.
  const SPRING_L = 0.68;
  const coil: Vector3[] = [];
  for (let i = 0; i <= 96; i++) {
    const t = i / 96;
    const a = t * 6 * Math.PI * 2;
    coil.push(new Vector3(0.16 * Math.cos(a), t * SPRING_L, 0.16 * Math.sin(a)));
  }
  const spring = kit.mesh(new TubeGeometry(new CatmullRomCurve3(coil), 192, 0.022, 6), kit.mat('#8d8a86', 0.4, 0.5));
  spring.position.y = 0.9;
  // The jester: a round face on a ruff, button eyes, a blush and a smile, and a cap leaning a little with a bell on its tip.
  const FACE = '#f0dfc6';
  const HEAD_R = 0.3;
  const jester = new Group();
  kit.group.add(jester);
  kit.mesh(new SphereGeometry(HEAD_R, 24, 16), kit.mat(FACE, 0.85), jester);
  const ruff = kit.mesh(new SphereGeometry(1, 18, 10), cream, jester);
  ruff.scale.set(0.24, 0.08, 0.24);
  ruff.position.y = -0.26;
  const ink = kit.mat('#3a2e28', 0.5);
  const blush = kit.mat('#e2b7a2', 0.9);
  for (const side of [-1, 1]) {
    dot(kit, onHead(jester, HEAD_R, side * 0.375, -0.2), 0.036, ink, 1.22);
    dot(kit, onHead(jester, HEAD_R, side * 0.64, 0.2), 0.06, blush, 0.67);
  }
  smile(kit, onHead(jester, HEAD_R, 0, 0.2), 0.08, shade(FACE, -0.45), 0.3);
  const cap = new Group();
  cap.rotation.z = -0.1;
  jester.add(cap);
  kit.lathe([[0, 0.1], [0.24, 0.12], [0.285, 0.16], [0.22, 0.3], [0.13, 0.46], [0.05, 0.6], [0, 0.66]], kit.mat('#5d78a3', 0.8), cap, 20);
  kit.mesh(new SphereGeometry(0.064, 12, 10), cream, cap).position.y = 0.68;
  /** Where the jester's head is when it is all the way out (the flat game's, 46 pixels over the box). */
  const HEAD_UP = 1.84;
  const SHUT_TOP = 1.04;
  const OPEN_TOP = HEAD_UP + 0.72;
  let lid = 0;
  let pop = 0;
  const tick = clock();
  const self: Thing3D = {
    group: kit.group,
    top: SHUT_TOP,
    half: 0.73,
    update(_s, o, time): void {
      const dt = tick(time);
      const open = o.state === 'open';
      // The lid swings over and back; the jester springs up as it opens, and is gone the moment it shuts.
      lid += ((open ? 2.2 : 0) - lid) * easeBy(dt, 14);
      hinge.rotation.z = lid;
      pop = open ? pop + (1 - pop) * easeBy(dt, 16) : 0;
      jester.visible = spring.visible = open;
      const headY = 0.9 + (HEAD_UP - 0.12 * Math.sin(time * 6) - 0.9) * pop;
      jester.position.y = headY;
      spring.scale.y = Math.max(0.02, headY - 0.3 - 0.9) / SPRING_L;
      // Taller with the jester out; wider with the lid flung out to the left.
      self.top = SHUT_TOP + (OPEN_TOP - SHUT_TOP) * pop;
      self.half = Math.max(0.73, 0.52 - 1.04 * Math.cos(lid) + 0.13 * Math.sin(lid));
    },
    dispose: () => kit.dispose(),
  };
  return self;
}

// --- The lava lamp: a metal foot and cap with the glass between. On, the glass is lit and its blobs rise and fall; off, it
// is dull and the wax lies in a taller heap at the bottom. --------------------------------------------------------------

const GLASS_LO = 0.45;
const GLASS_HI = 2.0;
const GLASS_R_LO = 0.24;
const GLASS_R_HI = 0.16;

/** How wide the glass is inside at a height, so a blob never pokes through it. */
function glassR(y: number): number {
  return GLASS_R_LO + ((y - GLASS_LO) / (GLASS_HI - GLASS_LO)) * (GLASS_R_HI - GLASS_R_LO);
}

function lamp(): Thing3D {
  const kit = new Kit();
  const metal = kit.mat('#9a9fa6', 0.4, 0.45);
  kit.lathe([[0, 0], [0.38, 0], [0.4, 0.02], [0.395, 0.05], [0.26, 0.44], [0.255, 0.47], [0, 0.47]], metal);
  kit.lathe([[0, 1.98], [0.155, 1.98], [0.165, 2.0], [0.125, 2.15], [0.1, 2.165], [0, 2.165]], metal);
  const glass: [number, number][] = [[GLASS_R_LO, GLASS_LO], [GLASS_R_HI, GLASS_HI]];
  // The liquid is the glass's far wall seen from inside: solid, so it hides the room behind, with the wax in front of it...
  const farOff = kit.mat('#e4dde0', 0.6);
  farOff.side = BackSide;
  const farOn = kit.lit('#f7d6e2');
  farOn.side = BackSide;
  const far = kit.lathe(glass, farOff);
  far.receiveShadow = false;
  // ...and the near wall is a thin sheen over the wax.
  const nearOff = kit.mat('#e4dde0', 0.25);
  const nearOn = kit.lit('#fbe6ee');
  for (const m of [nearOff, nearOn]) {
    m.transparent = true;
    m.opacity = 0.28;
    m.depthWrite = false;
  }
  const near = kit.lathe(glass, nearOff);
  near.castShadow = near.receiveShadow = false;
  // The wax: lit while it is on (it is the lamp's light), dull when it is off.
  const waxOn = kit.lit('#d8668e');
  const waxOff = kit.mat('#a98894', 0.7);
  const blobs = [0, 1, 2, 3].map(() => kit.mesh(new SphereGeometry(1, 16, 12), waxOn, kit.group, false));
  const heap = kit.mesh(new SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), waxOff, kit.group, false);
  heap.position.y = GLASS_LO;
  // Its glow is pink, as the flat lamp's is.
  const halo = glow(kit, 2.2, 0.3);
  halo.material.color.set('#eb82a5');
  halo.position.y = 1.28;
  return {
    group: kit.group,
    top: 2.17,
    half: 0.4,
    update(_s, o, time): void {
      const on = o.state === 'on';
      far.material = on ? farOn : farOff;
      near.material = on ? nearOn : nearOff;
      heap.material = on ? waxOn : waxOff;
      // (The heap is lower while it is on: some of its wax is up in the blobs.)
      heap.scale.set(0.235, on ? 0.12 : 0.18, 0.235);
      halo.visible = on;
      if (on) halo.material.opacity = 0.28 + 0.03 * Math.sin(time * 1.5);
      blobs.forEach((b, i) => {
        b.visible = on;
        if (!on) return;
        // The flat lamp's blobs, each on its own slow rise and fall, swelling and stretching as it goes; and here a little
        // forward and back too, so they are round the glass and not in a row.
        const phase = time * (0.25 + i * 0.07) + i * 1.7;
        const tall0 = 1.2 + 0.2 * Math.sin(phase * 2);
        let r = 0.1 + 0.05 * Math.sin(phase * 1.3 + i);
        const y = Math.min(0.6 + (0.5 - 0.5 * Math.cos(phase)) * 1.24, GLASS_HI - 0.02 - r * tall0);
        r = Math.min(r, glassR(y) - 0.03);
        const ox = 0.06 * Math.sin(phase * 0.8 + i);
        const oz = 0.05 * Math.cos(phase * 0.7 + i * 2.1);
        const fit = Math.min(1, Math.max(0, glassR(y) - r - 0.02) / Math.max(1e-3, Math.hypot(ox, oz)));
        b.position.set(ox * fit, y, oz * fit);
        b.scale.set(r, r * tall0, r);
      });
    },
    dispose: () => kit.dispose(),
  };
}

// --- The bed: a soft cushion with a mattress sunk into it and a pillow at one end. Critters lie on the mattress, whose
// top is where the flat bed's is (30 pixels over the floor line, so 0.88 over its own foot). ------------------------------

function bed(): Thing3D {
  const kit = new Kit();
  const DEEP = 1.5;
  kit.mesh(new RoundedBoxGeometry(2.6, 0.68, DEEP, 5, 0.3), kit.mat('#8475b4', 0.95)).position.y = 0.34;
  kit.mesh(new RoundedBoxGeometry(2.32, 0.48, DEEP - 0.2, 5, 0.22), kit.mat('#a99bd4', 0.95)).position.y = 0.64;
  // (Sunk a little into the mattress, as a pillow is.)
  kit.mesh(new RoundedBoxGeometry(0.84, 0.34, 0.95, 5, 0.16), kit.mat('#f3f0f6', 0.9)).position.set(0.7, 0.95, 0);
  return {
    group: kit.group,
    top: 1.12,
    half: 1.3,
    // It has one look.
    update(): void {},
    dispose: () => kit.dispose(),
  };
}

// --- The trampoline: a small round one, a dark taut mat in a padded steel-blue ring, on three splayed legs. -------------

function trampoline(): Thing3D {
  const kit = new Kit();
  // The mat's height over its foot: the flat one's, 30 pixels over the floor line.
  const TOP = 38 / 50;
  const STEEL = '#4e5c70';
  const leg = kit.mat(STEEL, 0.6, 0.3);
  const foot = kit.mat(shade(STEEL, -0.3), 0.9);
  // One leg at the front and two behind, splayed out a little at the foot, each on a soft rubber foot.
  for (let i = 0; i < 3; i++) {
    const turn = new Group();
    turn.rotation.y = -Math.PI / 2 + (i * Math.PI * 2) / 3;
    kit.group.add(turn);
    const post = kit.mesh(new CylinderGeometry(0.05, 0.05, 0.74, 10), leg, turn);
    post.position.set(0.84, 0.37, 0);
    post.rotation.z = 0.108;
    const pad = kit.mesh(new SphereGeometry(0.075, 12, 8), foot, turn);
    pad.scale.y = 0.6;
    pad.position.set(0.88, 0.04, 0);
  }
  // The mat, its edge tucked into the ring's padding.
  kit.mesh(new CylinderGeometry(0.99, 0.99, 0.03, 48), kit.mat('#323a47', 0.85)).position.y = TOP - 0.01;
  const ring = kit.mesh(new TorusGeometry(1.04, 0.065, 12, 56), kit.mat('#46698f', 0.65));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = TOP;
  return {
    group: kit.group,
    top: TOP + 0.065,
    half: 1.1,
    // It has one look: the flat one's dip is always 0.
    update(): void {},
    dispose: () => kit.dispose(),
  };
}

/** The toys and furniture that are shapes, by kind. */
export const TOYS: Partial<Record<string, () => Thing3D>> = { ball, doll, jack, lamp, bed, trampoline };
