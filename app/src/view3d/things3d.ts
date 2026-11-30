// Things as 3D shapes (pass 3D, slice 3; research/3d-prototype.md, D2, D3, D5).
//
// Here: the candle, the soup bowl, the jambox, the plant and the cauldron. The rest are in the files beside this one
// (shapes-works.ts, shapes-toys.ts, shapes-food.ts) and are gathered into `SHAPES` at the bottom. Each is built whole,
// since the camera turns, from the same sizes and colours the flat game draws it with (50 stage pixels are one unit).
// A thing in `SHAPES` is drawn as its shape; a thing that isn't would still be the flat game's drawing on a card
// (room3d.ts). The room doesn't care which (D5): a shape file, later, would be one more entry here.
//
// The soft-light rules carry over (D3): no outlines, steam as soft wisps (the flat game's own, on a small card that
// faces the camera), cold as ice on the rim. Each state reads by shape or lightness, never by colour alone.

import { CircleGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Group, MeshBasicMaterial, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import type { Mesh } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { COLD, HOT, PLANT_STAGES, fruitOnPlant, inFlower, potHeat, traitOf } from '../core/index.ts';
import { leavesOff } from '../core/things/tea.ts';
import { fireLeft } from '../core/things/fire.ts';
import { Kit, flame, frost, glow, shade, wisps } from './kit3d.ts';
import type { Flame, Thing3D } from './kit3d.ts';
import { FOOD } from './shapes-food.ts';
import { TOYS } from './shapes-toys.ts';
import { WORKS } from './shapes-works.ts';
import { GARDEN_SHAPES, perkOf } from './garden3d.ts';

export type { Thing3D } from './kit3d.ts';
import { gong } from './gong3d.ts';
import { HT_SHAPES } from './ht3d.ts';

// --- The candle: a brass dish, a pale wax stick with a drip down it, a wick, and a flame when it is lit. ----------------

function candle(): Thing3D {
  const kit = new Kit();
  kit.lathe([[0, 0], [0.4, 0], [0.44, 0.05], [0.43, 0.09], [0.3, 0.05], [0, 0.04]], kit.mat('#b8935a', 0.45, 0.35));
  const wax = kit.mat('#f1e8d6', 0.6);
  kit.lathe([[0, 0.04], [0.18, 0.04], [0.18, 0.95], [0.16, 0.99], [0.07, 0.975], [0, 0.965]], wax, kit.group, 22);
  // The drip, down one side.
  const drip = kit.mesh(new SphereGeometry(1, 10, 8), wax);
  drip.scale.set(0.045, 0.2, 0.045);
  drip.position.set(-0.165, 0.76, 0.07);
  const bead = kit.mesh(new SphereGeometry(0.055, 10, 8), wax);
  bead.position.set(-0.17, 0.56, 0.07);
  const wick = kit.mesh(new CylinderGeometry(0.012, 0.012, 0.13, 6), kit.mat('#2f2722'));
  wick.position.y = 1.03;
  const fire = flame(kit, 0.22, 0.5, 0);
  fire.group.position.y = 0.99;
  const halo = glow(kit, 2.5, 0.33);
  halo.position.y = 1.25;
  return {
    group: kit.group,
    top: 1.1,
    half: 0.44,
    update(_s, o, time): void {
      const lit = o.state === 'lit';
      fire.group.visible = halo.visible = lit;
      // An unlit wick leans over, a lit one stands in its flame.
      wick.rotation.z = lit ? 0 : -0.35;
      if (lit) {
        fire.update(time);
        halo.material.opacity = 0.3 + 0.05 * Math.sin(time * 9);
      }
    },
    dispose: () => kit.dispose(),
  };
}

// --- The soup bowl: a glazed bowl. Full, the soup's surface is at its rim; empty, you see down into its pale inside. ---

function soup(): Thing3D {
  const kit = new Kit();
  const GLAZE = '#6f8fab';
  kit.lathe([[0, 0], [0.24, 0], [0.3, 0.03], [0.46, 0.22], [0.54, 0.45], [0.56, 0.62]], kit.mat(GLAZE, 0.4));
  const inside = kit.mat('#e6ecef', 0.5);
  inside.side = DoubleSide;
  kit.lathe([[0.545, 0.615], [0.5, 0.45], [0.42, 0.25], [0.26, 0.1], [0, 0.08]], inside);
  const rim = kit.mesh(new TorusGeometry(0.553, 0.022, 8, 32), kit.mat(shade(GLAZE, 0.3), 0.35));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.62;
  const broth = kit.mesh(new CircleGeometry(0.515, 32), kit.mat('#d29a52', 0.3), kit.group, false);
  broth.rotation.x = -Math.PI / 2;
  broth.position.y = 0.565;
  broth.receiveShadow = true;
  const shine = kit.mesh(new CircleGeometry(1, 16), kit.mat(shade('#d29a52', 0.3), 0.3), broth, false);
  shine.scale.set(0.17, 0.05, 1);
  shine.position.set(-0.14, 0.12, 0.004);
  const steam = wisps(kit, 0.6);
  const ice = frost(kit, 0.553, 0.62);
  return {
    group: kit.group,
    top: 0.62,
    half: 0.56,
    update(s, o, time, yaw): void {
      broth.visible = o.state !== 'empty';
      const t = traitOf(s, o);
      steam.update(time, yaw, 11, t === HOT ? 30 : 0);
      ice.visible = t === COLD;
    },
    dispose: () => kit.dispose(),
  };
}

// --- The jambox: a speaker box on legs. Playing, its light is on, its big cone pulses and rings go out from its sides. ---

function jambox(): Thing3D {
  const kit = new Kit();
  const BODY = '#5e667c';
  const body = kit.mat(BODY, 0.6);
  const dark = kit.mat(shade(BODY, -0.35), 0.7);
  const cabinet = kit.mesh(new RoundedBoxGeometry(1.12, 1.32, 0.8, 4, 0.13), body);
  cabinet.position.y = 0.76;
  for (const x of [-0.38, 0.38]) for (const z of [-0.26, 0.26]) kit.mesh(new CylinderGeometry(0.06, 0.05, 0.14, 10), dark).position.set(x, 0.07, z);
  // The front baffle, set into the cabinet, and a plain plate on its back.
  const baffle = kit.mesh(new RoundedBoxGeometry(0.92, 1.12, 0.06, 3, 0.09), kit.mat(shade(BODY, -0.22), 0.75));
  baffle.position.set(0, 0.76, 0.385);
  const plate = kit.mesh(new RoundedBoxGeometry(0.6, 0.5, 0.05, 3, 0.06), dark);
  plate.position.set(0, 0.66, -0.39);
  // A handle on top.
  const handle = kit.mesh(new TorusGeometry(0.2, 0.035, 8, 18, Math.PI), dark);
  handle.position.y = 1.4;
  // The cones: a pale surround that catches the light, the dark cone, a lit cap in the middle.
  const cone = (r: number, y: number): Group => {
    const g = new Group();
    const surround = kit.mesh(new CylinderGeometry(r + 0.05, r + 0.05, 0.03, 28), kit.mat('#b3b8c4', 0.5), g);
    surround.rotation.x = Math.PI / 2;
    const dish = kit.mesh(new SphereGeometry(r, 24, 12), kit.mat('#3a3f4d', 0.55), g);
    dish.scale.z = 0.22;
    dish.position.z = 0.012;
    const cap = kit.mesh(new SphereGeometry(r * 0.36, 16, 10), kit.mat('#8a91a2', 0.4), g);
    cap.scale.z = 0.6;
    cap.position.z = r * 0.2;
    g.position.set(0, y, 0.425);
    kit.group.add(g);
    return g;
  };
  const big = cone(0.3, 0.62);
  cone(0.13, 1.12);
  // The light on top: lit and pale while it plays, a dark socket with a pale rim when it doesn't.
  const socket = kit.mesh(new TorusGeometry(0.07, 0.018, 8, 16), kit.mat(shade(BODY, 0.3), 0.5));
  socket.position.set(0.34, 1.26, 0.42);
  const bulbOn = kit.lit('#fff3d6');
  const bulbOff = kit.mat(shade(BODY, -0.5), 0.6);
  const bulb = kit.mesh(new SphereGeometry(0.055, 12, 10), bulbOff, kit.group, false);
  bulb.position.copy(socket.position);
  const halo = glow(kit, 0.5, 0.5);
  halo.position.copy(socket.position).setZ(0.46);
  // Sound: thin rings going out from both sides while it plays.
  const ringMat = [0, 1].map(() => kit.keep(new MeshBasicMaterial({ color: '#3a3f4d', transparent: true, depthWrite: false, toneMapped: false })));
  const rings: { mesh: Mesh; side: number; lag: number }[] = [];
  for (const side of [-1, 1]) {
    for (const lag of [0, 1]) {
      const mesh = kit.mesh(new TorusGeometry(0.26, 0.018, 6, 24), ringMat[lag]!, kit.group, false);
      mesh.rotation.y = Math.PI / 2;
      rings.push({ mesh, side, lag });
    }
  }
  return {
    group: kit.group,
    top: 1.45,
    half: 0.58,
    update(_s, o, time): void {
      const playing = o.state === 'playing';
      big.scale.setScalar(playing ? 1 + 0.07 * Math.sin(time * 14) : 1);
      bulb.material = playing ? bulbOn : bulbOff;
      halo.visible = playing;
      for (const r of rings) {
        r.mesh.visible = playing;
        if (!playing) continue;
        const t = (time * 0.9 + r.lag * 0.5) % 1;
        r.mesh.position.set(r.side * (0.62 + t * 0.7), 0.72, 0);
        r.mesh.scale.setScalar(0.7 + t * 0.9);
        ringMat[r.lag]!.opacity = 0.55 * (1 - t);
      }
    },
    dispose: () => kit.dispose(),
  };
}

// --- The plant: a terracotta pot, and a stem that is taller with more leaves at each stage (told by shape and size). ----

const LEAF = '#62905a';
const PETAL = '#e7b25a';
/** How tall the stem is at each stage, in units (the flat game's PLANT_STEM, in stage pixels, over 50). */
const STEM = [14, 30, 52, 70, 80].map((px) => px / 50);

function plantStageOf(state: string): number {
  if (inFlower(state)) return PLANT_STAGES.length - 1;
  if (state === 'spent') return PLANT_STAGES.length - 2;
  return Math.max(0, (PLANT_STAGES as readonly string[]).indexOf(state));
}

function plant(): Thing3D {
  const kit = new Kit();
  const POT = '#b86e4b';
  const SOIL_Y = 0.69;
  kit.lathe([[0, 0], [0.26, 0], [0.36, 0.56], [0.42, 0.56], [0.42, 0.74], [0.35, 0.74], [0.35, 0.66]], kit.mat(POT, 0.8));
  const soil = kit.mat('#7a5c40', 0.95);
  const bed = kit.mesh(new CircleGeometry(0.35, 24), soil, kit.group, false);
  bed.rotation.x = -Math.PI / 2;
  bed.position.y = SOIL_Y;
  bed.receiveShadow = true;

  // What grows: built again whenever it grows, loses a leaf, or its fruit changes. That is seldom.
  let grown: Kit | null = null;
  let grownAs = '';
  let head: Group | null = null;
  const self: Thing3D = {
    group: kit.group,
    top: SOIL_Y + STEM[0]!,
    half: 0.45,
    update(s, o, time): void {
      const watered = s.tick < s.plant.wateredUntil;
      // Watered, the soil is a little darker (GF: lightness only, matte, as the Garden's beds; no shine, no puddle).
      soil.color.set(watered ? '#5a4330' : '#7a5c40');
      const pulled = leavesOff(s);
      const key = `${o.state}|${pulled}`;
      if (key !== grownAs) {
        grownAs = key;
        if (grown) {
          kit.group.remove(grown.group);
          grown.dispose();
        }
        grown = new Kit();
        head = grow(grown, o.state, pulled);
        grown.group.position.y = SOIL_Y;
        kit.group.add(grown.group);
        const stage = plantStageOf(o.state);
        self.top = SOIL_Y + STEM[stage]! + (stage >= 3 ? 0.3 : 0.1);
      }
      const stage = plantStageOf(o.state);
      // It sways a little, more the taller it is.
      if (grown) grown.group.rotation.z = Math.sin(time * 1.3 + o.x) * (0.012 + stage * 0.006);
      // (GF: watered by the can, it perks up a moment, its leaves standing higher, as the Garden's plants do.)
      const perk = perkOf(o.id, time);
      if (grown) grown.group.scale.set(1 - 0.05 * perk, 1 + 0.12 * perk, 1 - 0.05 * perk);
      if (head) head.rotation.y = time * 0.2;
    },
    dispose(): void {
      grown?.dispose();
      kit.dispose();
    },
  };
  return self;
}

/** The stem, leaves and top of the plant at this state, standing on the soil. Returns the flower's head, if it has one. */
function grow(kit: Kit, state: string, pulled: number): Group | null {
  const stage = plantStageOf(state);
  const high = STEM[stage]!;
  const green = kit.mat(LEAF, 0.7);
  const stem = kit.mesh(new CylinderGeometry(0.022 + stage * 0.004, 0.03 + stage * 0.005, high, 8), kit.mat(shade(LEAF, -0.12), 0.75));
  stem.position.y = high / 2;
  const pairs = stage <= 1 ? 1 : stage === 2 ? 2 : 3;
  for (let k = 0; k < pairs; k++) {
    const t = pairs === 1 ? 0.95 : 0.35 + (k / (pairs - 1)) * 0.5;
    const long = (stage === 0 ? 8 : 12 + stage * 3 - k * 2) / 50;
    for (const side of [-1, 1]) {
      // (TE: a leaf pulled off leaves a gap, from the bottom up, right then left.)
      if (stage >= 2 && pulled > 2 * k + (side === 1 ? 0 : 1)) continue;
      // Each pair is turned a little round the stem from the one under it, so it is a plant from every side.
      const turn = new Group();
      turn.position.y = high * t;
      turn.rotation.y = (side === 1 ? 0 : Math.PI) + k * 1.05;
      const droop = new Group();
      droop.rotation.z = -(0.9 - k * 0.15);
      turn.add(droop);
      const blade = kit.mesh(new SphereGeometry(1, 12, 8), green, droop);
      blade.scale.set(long / 2, 0.024, long * 0.27);
      blade.position.x = long / 2;
      kit.group.add(turn);
    }
  }
  if (state === 'spent') {
    // The flower gone: a bare stalk with a dry, drooping tip where it was.
    const dry = kit.mat('#8a6c46', 0.9);
    const stalk = kit.mesh(new CylinderGeometry(0.014, 0.018, 0.2, 6), dry);
    stalk.position.set(0.05, high + 0.07, 0);
    stalk.rotation.z = -0.7;
    const tip = kit.mesh(new SphereGeometry(1, 8, 6), dry);
    tip.scale.set(0.045, 0.06, 0.045);
    tip.position.set(0.14, high + 0.08, 0);
    return null;
  }
  if (stage === 3) {
    // A bud: a closed teardrop, the petals' colour just showing at its tip.
    const pts: [number, number][] = [];
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      pts.push([0.15 * Math.sin(Math.PI * Math.pow(u, 0.7)), 0.36 * u]);
    }
    kit.lathe(pts, kit.mat(shade(LEAF, 0.1), 0.7), kit.group, 14).position.y = high - 0.04;
    const tip = kit.mesh(new ConeGeometry(0.05, 0.13, 10), kit.mat(PETAL, 0.6));
    tip.position.y = high + 0.3;
    return null;
  }
  if (stage < 4) return null;
  // In flower: five rounded petals round a dark middle, open to the sky and tipped a little to the front.
  const tilt = new Group();
  tilt.position.y = high + 0.06;
  tilt.rotation.x = 0.22;
  kit.group.add(tilt);
  const head = new Group();
  tilt.add(head);
  const petal = kit.mat(PETAL, 0.6);
  for (let k = 0; k < 5; k++) {
    const turn = new Group();
    turn.rotation.y = (k / 5) * Math.PI * 2;
    const lift = new Group();
    lift.rotation.z = 0.3;
    turn.add(lift);
    const p = kit.mesh(new SphereGeometry(1, 12, 8), petal, lift);
    p.scale.set(0.17, 0.035, 0.136);
    p.position.x = 0.19;
    head.add(turn);
  }
  const middle = kit.mesh(new SphereGeometry(0.11, 14, 10), kit.mat('#6f4a2c', 0.8), head);
  middle.scale.y = 0.6;
  // Its fruit: one or two plums hanging from the upper leaves, the first on the right.
  const n = fruitOnPlant(state);
  const plum = kit.mat('#5b5fa6', 0.45);
  const stalk = kit.mat('#5e4630', 0.9);
  for (let i = 0; i < n; i++) {
    const side = i === 0 ? 1 : -1;
    const hang = new Group();
    hang.position.set(side * 0.3, high * 0.85, 0.08);
    kit.mesh(new CylinderGeometry(0.01, 0.01, 0.14, 5), stalk, hang).position.y = -0.07;
    kit.mesh(new SphereGeometry(0.13, 14, 12), plum, hang).position.y = -0.25;
    kit.group.add(hang);
  }
  return head;
}

// --- The cauldron: an iron pot on three legs over two logs. Lit, flames under it and soup bubbling in it. -----------------

function cauldron(): Thing3D {
  const kit = new Kit();
  const IRON = '#4a4543';
  // The logs: bark with pale cut ends; grey and dull when the fire is out.
  const bark = kit.mat('#7a5234', 0.95);
  const cut = kit.mat('#d9b17c', 0.9);
  for (const turn of [-0.5, 0.5]) {
    const log = kit.mesh(new CylinderGeometry(0.1, 0.1, 1.24, 12), [bark, cut, cut]);
    log.rotation.set(0, turn, Math.PI / 2);
    log.position.set(0, 0.1, turn * 0.1);
  }
  const fires: Flame[] = [];
  // (Five, in a ring under the pot's belly, so there is fire from every side.)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.5;
    const f = flame(kit, 0.34, 0.56 + (i % 2) * 0.12, i * 1.9);
    f.group.position.set(Math.cos(a) * 0.6, 0.05, Math.sin(a) * 0.6);
    fires.push(f);
  }
  const warm = glow(kit, 2.6, 0.32);
  warm.position.y = 0.3;
  // Embers, for when the fire is out and the pot is still warm: round coals with a glowing middle.
  const embers: { coal: Mesh; heart: MeshBasicMaterial }[] = [];
  const coalMat = kit.mat('#2b2020', 0.9);
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4;
    const coal = kit.mesh(new SphereGeometry(0.09, 10, 8), coalMat);
    coal.scale.y = 0.65;
    coal.position.set(Math.cos(a) * (0.22 + (i % 3) * 0.1), 0.05, Math.sin(a) * (0.22 + (i % 2) * 0.12));
    const heart = kit.keep(new MeshBasicMaterial({ color: '#ffb05a', transparent: true, toneMapped: false }));
    const lit = kit.mesh(new SphereGeometry(0.055, 8, 6), heart, coal, false);
    lit.position.y = 0.05;
    embers.push({ coal, heart });
  }
  // Three short legs, then the pot.
  const iron = kit.mat(IRON, 0.7, 0.2);
  iron.side = DoubleSide;
  const legMat = kit.mat(shade(IRON, -0.2), 0.75, 0.2);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    const leg = kit.mesh(new CylinderGeometry(0.045, 0.04, 0.5, 8), legMat);
    leg.position.set(Math.cos(a) * 0.56, 0.22, Math.sin(a) * 0.56);
    leg.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
  }
  kit.lathe([[0, 0.16], [0.3, 0.18], [0.58, 0.32], [0.74, 0.56], [0.76, 0.74], [0.7, 0.96], [0.64, 1.08], [0.68, 1.16], [0.62, 1.15], [0.6, 1.02]], iron);
  const rim = kit.mesh(new TorusGeometry(0.67, 0.05, 10, 36), kit.mat(shade(IRON, -0.1), 0.55, 0.3));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 1.16;
  // What is in it: warm soup, or a cold, still surface.
  const brothMat = kit.mat('#d39a52', 0.35);
  const broth = kit.mesh(new CircleGeometry(0.62, 32), brothMat, kit.group, false);
  broth.rotation.x = -Math.PI / 2;
  broth.position.y = 1.09;
  broth.receiveShadow = true;
  const bubbleMat = kit.mat('#ffeecd', 0.3);
  const bubbles = [0, 1, 2].map((i) => {
    const b = kit.mesh(new SphereGeometry(0.07, 10, 8), bubbleMat, kit.group, false);
    b.position.set(-0.28 + i * 0.28, 1.09, i === 1 ? 0.18 : -0.1);
    return b;
  });
  const steam = wisps(kit, 1.2);
  const ice = frost(kit, 0.67, 1.16);
  return {
    group: kit.group,
    top: 1.2,
    half: 0.8,
    update(s, o, time, yaw): void {
      const lit = o.state === 'lit';
      bark.color.set(lit ? '#7a5234' : '#6a625c');
      cut.color.set(lit ? '#d9b17c' : '#9d958d');
      // GF (Rob 11/29: the fire "should go out over time"): the flames by how much fire is left (fire.ts `fireLeft`),
      // told by size and how many: fresh, all five tall; burning down, lower and fewer; near the end (`EMBERS_BELOW`),
      // only two low tongues over the coals and a faint glow; out, none.
      const left = fireLeft(s, o);
      const ending = lit && left < EMBERS_BELOW;
      const k = ending ? 0 : (left - EMBERS_BELOW) / (1 - EMBERS_BELOW);
      const burning = !lit ? 0 : ending ? 2 : Math.max(3, Math.ceil(5 * (0.4 + 0.6 * k)));
      warm.visible = lit;
      warm.material.opacity = ending ? 0.1 : 0.14 + 0.18 * k;
      warm.scale.setScalar(ending ? 1.4 : 1.8 + 0.8 * k);
      fires.forEach((f, i) => {
        // (The ones that go first are every other one round the ring, so what is left still stands round the pot.)
        const order = [0, 2, 4, 1, 3][i]!;
        f.group.visible = lit && order < burning;
        if (!f.group.visible) return;
        f.update(time);
        const high = ending ? 0.22 : 0.4 + 0.6 * k;
        f.group.scale.multiply(flameSize.set(ending ? 0.6 : 0.7 + 0.3 * k, high, ending ? 0.6 : 0.7 + 0.3 * k));
      });
      // The fire's light on its belly.
      iron.emissive.set('#ff9a50');
      iron.emissiveIntensity = lit ? 0.05 : 0;
      brothMat.color.set(lit ? '#d39a52' : '#a69a86');
      bubbles.forEach((b, i) => {
        b.visible = lit;
        const t = (time * 1.3 + i / 3) % 1;
        b.scale.setScalar(0.15 + Math.sin(t * Math.PI));
        b.scale.y *= 0.5;
      });
      // By its own warmth (11/22): embers glow under it as it cools, fewer and dimmer; chilled, ice on its rim.
      const heat = potHeat(s.critters[0]!.genome, o);
      const glowing = ending ? 6 : !lit && heat > 0.02 ? Math.max(1, Math.round(heat * 6)) : 0;
      embers.forEach((e, i) => {
        e.coal.visible = i < glowing;
        e.heart.opacity = (0.35 + 0.6 * heat) * (0.75 + 0.25 * Math.sin(time * 3 + i * 1.9));
      });
      const t = traitOf(s, o);
      ice.visible = t === COLD && !lit;
      // Steam: full while it is lit and hot, less as it cools, a thin wisp while it is only warm.
      const [spread, high] = t === COLD ? [0, 0] : t === HOT ? (lit ? [11, 30] : [7, 24]) : heat > 0.15 ? [3, 16] : [0, 0];
      steam.update(time, yaw, spread!, high!);
    },
    dispose: () => kit.dispose(),
  };
}

/** GF: below this much fire left, the cauldron's fire is only embers and two low tongues of flame. */
const EMBERS_BELOW = 0.15;
const flameSize = new Vector3();

/** The things that are shapes, by kind. The rest are still cards. */
export const SHAPES: Partial<Record<string, () => Thing3D>> = { candle, soup, jambox, plant, cauldron, ...WORKS, ...TOYS, ...FOOD, ...GARDEN_SHAPES, gong, ...HT_SHAPES };
