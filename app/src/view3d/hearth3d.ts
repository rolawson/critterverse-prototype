// The Hearth's scenery on the game's 3D page (pass HH; research/hearth-garden.md, sections 11 and 12a): the fire-ring
// courtyard under its living tree, its whimsy, the fence and gate, and the Garden beyond (look only), all from the
// mock-up's own builders (mock3d/), so the game looks like the mock-up Rob liked. The game's things and critters are
// not in it: room3d.ts draws them where the rules put them.
//
// Phone cost: every fixed piece is merged by material into one mesh each (the mock-up merges the Hearth's structure;
// here the whimsy, the fence, the hedge and the Garden's plants go in too), so the whole place is a few dozen draws.
// The tree's crown stays its own mesh: it fades when it would hide the critters or the deck (`fade`).

import { BoxGeometry, BufferGeometry, Float32BufferAttribute, Matrix4, Mesh, MeshStandardMaterial, Raycaster, Vector3 } from 'three';
import type { Camera, Group as GroupT, Material, Object3D } from 'three';
import { Group } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildGarden } from '../mock3d/garden.ts';
import { buildHearth } from '../mock3d/hearth.ts';
import { COURT, DECKS, LEVELS, PLACE, SLIDE } from '../mock3d/layout.ts';
import { chuteY, DECK_SURF } from '../mock3d/hearth.ts';
import { alongArc, inArc } from '../core/hearth.ts';
import { at, nightHooks, roofs, RU, tall } from '../mock3d/space.ts';

export interface HearthScenery {
  /** The whole place, its middle along x at x 0 and its back at z 0 (room units times RU): the caller puts it in place. */
  group: GroupT;
  /** Ease the crown toward faded or shown. `hidden`: points (in the group's parent's space) that must not be hidden by it.
   *  The platforms (the decks, the ramps, their rails and the slide) fade the same way when they would hide one of those
   *  points, or when `under` (the camera looks in underneath the bedroom deck). */
  fade(camera: Camera, close: boolean, hidden: Vector3[], dt: number, under?: boolean): void;
  /**
   * GF: the fire ring's own flames and glowing coals, by how much fire is left (core `fireLeft`, 0 to 1; 0 is out): full
   * and tall when fresh, lower and fewer as it burns down, below `EMBERS_BELOW` only glowing coals and two low tongues,
   * out none at all (the coals stay, dark).
   */
  fire(left: number, time: number): void;
  /** How many draws the platforms take, and how faded they are now (1 is whole), for checking. */
  platforms: { meshes: number; shown(): number };
  /** How many meshes went into how many (for the phone's numbers). */
  merged: { from: number; to: number };
  dispose(): void;
}

/** How faded the crown gets: enough to see the deck and the critters through it, still plainly a canopy. */
const FADED = 0.22;
/** How faded the platforms get (HH, Rob: "platforms don't turn translucent to show what's beneath them"). */
const PLATFORM_FADED = 0.25;

/** A plain material (no picture on it): its colour can ride in the vertices, so every such piece of one finish merges. */
function plain(m: Material): m is MeshStandardMaterial {
  const s = m as MeshStandardMaterial;
  return (s.isMeshStandardMaterial ?? false) && !s.map && !s.emissiveMap && !s.alphaMap && !s.normalMap && !m.transparent;
}

/** A plain material's finish, as a key (its colour left out): roughness to the nearest 0.05 is plenty. */
function finishKey(m: MeshStandardMaterial): string {
  return [Math.round(m.roughness * 20), Math.round(m.metalness * 20), m.emissive.getHexString(), m.emissiveIntensity.toFixed(2), m.flatShading, m.side, m.alphaTest].join('|');
}

/** A copy of a mesh's geometry with just a position, a normal and a colour (its material's times its own), indexed. */
function painted(g: BufferGeometry, m: MeshStandardMaterial, to: Matrix4): BufferGeometry | null {
  const pos = g.getAttribute('position');
  if (!pos) return null;
  const out = new BufferGeometry();
  out.setAttribute('position', pos.clone());
  if (g.getAttribute('normal')) out.setAttribute('normal', g.getAttribute('normal').clone());
  else out.computeVertexNormals();
  const n = pos.count;
  const own = m.vertexColors ? g.getAttribute('color') : undefined;
  const cols = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    cols[i * 3] = m.color.r * (own ? own.getX(i) : 1);
    cols[i * 3 + 1] = m.color.g * (own ? own.getY(i) : 1);
    cols[i * 3 + 2] = m.color.b * (own ? own.getZ(i) : 1);
  }
  out.setAttribute('color', new Float32BufferAttribute(cols, 3));
  out.setIndex(g.index ? g.index.clone() : [...Array(n).keys()]);
  out.applyMatrix4(to);
  return out;
}

/** Merge every plain mesh under `root` by its finish (baked to `root`'s space). The crown and anything see-through are left alone. */
function mergeStatic(root: Group, keep: Set<Object3D>): { from: number; to: number } {
  root.updateMatrixWorld(true);
  const toRoot = new Matrix4().copy(root.matrixWorld).invert();
  const bins = new Map<string, { material: MeshStandardMaterial; cast: boolean; receive: boolean; parts: BufferGeometry[]; from: Mesh[] }>();
  const m = new Matrix4();
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || keep.has(mesh) || mesh.userData.platform || (mesh as unknown as { isInstancedMesh?: boolean }).isInstancedMesh || (mesh as unknown as { isSkinnedMesh?: boolean }).isSkinnedMesh) return;
    if (Array.isArray(mesh.material) || !plain(mesh.material) || Object.keys(mesh.geometry.morphAttributes).length) return;
    m.multiplyMatrices(toRoot, mesh.matrixWorld);
    // (A mirrored piece would come out inside out: it stays as it is.)
    if (m.determinant() <= 0) return;
    const key = `${finishKey(mesh.material)}#${mesh.castShadow}${mesh.receiveShadow}`;
    const part = painted(mesh.geometry, mesh.material, m);
    if (!part) return;
    let bin = bins.get(key);
    if (!bin) {
      const src = mesh.material;
      const material = new MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: src.roughness, metalness: src.metalness, emissive: src.emissive, emissiveIntensity: src.emissiveIntensity, flatShading: src.flatShading, side: src.side });
      bins.set(key, (bin = { material, cast: mesh.castShadow, receive: mesh.receiveShadow, parts: [], from: [] }));
    }
    bin.parts.push(part);
    bin.from.push(mesh);
  });
  let from = 0;
  let to = 0;
  for (const bin of bins.values()) {
    from += bin.from.length;
    const merged = mergeGeometries(bin.parts, false);
    for (const g of bin.parts) g.dispose();
    if (!merged) {
      to += bin.from.length;
      bin.material.dispose();
      continue;
    }
    const one = new Mesh(merged, bin.material);
    one.castShadow = bin.cast;
    one.receiveShadow = bin.receive;
    one.matrixAutoUpdate = false;
    root.add(one);
    for (const old of bin.from) {
      old.parent?.remove(old);
      old.geometry.dispose();
    }
    to += 1;
  }
  return { from, to };
}

/** GF: below this much fire left, the fire ring shows only its coals and two low tongues (as the cauldron's, things3d.ts). */
const EMBERS_BELOW = 0.15;

/** The night hooks the shapes' modules added on loading, kept the first time the scenery is built. */
let moduleHooks: ((night: boolean) => void)[] | null = null;

export function buildHearthScenery(opts: { merge?: boolean; gardenShadows?: boolean } = {}): HearthScenery {
  // (The mock-up's builders hand their roof, tall things and night lights to its page through these lists: the game's
  // page has its own crown fade, so those start empty each time. HT slice 5: the night hooks the shapes' own modules
  // added when they loaded (the lanterns', the starflies', the datura's, the jar lanterns') are kept; only what a build
  // adds is dropped, so building again doesn't pile them up.)
  roofs.length = 0;
  tall.length = 0;
  moduleHooks ??= nightHooks.slice();
  nightHooks.length = 0;
  nightHooks.push(...moduleHooks);

  const group = new Group();
  group.name = 'hearth-scenery';
  // The diorama's base: earth under the whole place, as the mock-up's page has it.
  const base = new Mesh(new BoxGeometry((PLACE.width + 8) * RU, 12 * RU, (PLACE.depth + 8) * RU), new MeshStandardMaterial({ color: '#9a7d5e', roughness: 0.95 }));
  base.position.copy(at(PLACE.width / 2, PLACE.depth / 2, -6.2));
  base.receiveShadow = true;
  group.add(base);
  group.add(buildHearth({ gameDraws: true }));
  const garden = buildGarden({ noFountain: true, game: true });
  // (Phone cost: the Garden's plants cast no shadows here. Its fence and hedge still do. From the courtyard's views the
  // plants' shadows fall outside the sun's shadow box anyway, and a merged mesh can't be left out of it by place.)
  if (opts.gardenShadows !== true) {
    garden.traverse((o) => {
      const mesh = o as Mesh;
      if (mesh.isMesh && !(mesh as unknown as { isInstancedMesh?: boolean }).isInstancedMesh) mesh.castShadow = false;
    });
  }
  group.add(garden);

  // The mock-up's night lights (point lights at its own fixed spots for the fire, the torch, the candle and the lamp) are
  // taken out: the game's fire burns down and goes out, and its torch and candle move and go out, so lights at fixed
  // spots would show warmth that isn't there. (HT slice 5: night is the sky, the moon and the glowing things.)
  const lights: Object3D[] = [];
  group.traverse((o) => {
    if ((o as unknown as { isLight?: boolean }).isLight) lights.push(o);
  });
  for (const l of lights) l.parent?.remove(l);

  const crown = (group.getObjectByName('hearth-crown') as Mesh | undefined) ?? null;
  // The platforms: already merged by the mock-up into a mesh per finish (planks, the logs under them, rails, the slide),
  // each with its own material, so they fade apart from the rest at no extra draws.
  const platforms: Mesh[] = [];
  group.traverse((o) => {
    if ((o as Mesh).isMesh && o.userData.platform) platforms.push(o as Mesh);
  });
  const merged = opts.merge === false ? { from: 0, to: 0 } : mergeStatic(group, new Set(crown ? [crown] : []));

  // The crown's own material, faded by easing its opacity. Its depth is still written, so its lobes hide one another
  // and it reads as one soft canopy, not a stack of see-through balls.
  const crownMat = crown ? (crown.material as MeshStandardMaterial) : null;
  let shown = 1;
  const ray = new Raycaster();
  const way = new Vector3();
  const local = new Vector3();
  let blockedAt = -1;
  let blocked = false;
  let frame = 0;
  // (Whether a platform hides a point: walked from the point toward the camera a room unit at a time, in room units, by
  // the platforms' own shapes from the rules (core/hearth.ts), not by their triangles: cheap enough for a phone.)
  const spiral = [DECKS.ramp1, DECKS.landing, DECKS.ramp2, DECKS.bed] as const;
  const slideRun = Math.hypot(SLIDE.foot.x - SLIDE.top.x, SLIDE.foot.z - SLIDE.top.z);
  const slideDir = { x: (SLIDE.foot.x - SLIDE.top.x) / slideRun, z: (SLIDE.foot.z - SLIDE.top.z) / slideRun };
  const RAIL = 6.5;
  const coversAt = (x: number, y: number, z: number): boolean => {
    for (const d of spiral) {
      if (!inArc(d, x, z, COURT.cx, COURT.cz)) continue;
      const t = d.y0 === d.y1 ? 0 : Math.min(1, Math.max(0, alongArc(d, x, z)));
      const surf = d.y0 + (d.y1 - d.y0) * t + DECK_SURF;
      const r = Math.hypot(x - COURT.cx, z - COURT.cz);
      const edge = r - d.r0 < 1.6 || d.r1 - r < 1.6;
      if (y > surf - 2.6 && y < surf + (edge ? RAIL : 0.3)) return true;
    }
    const dx = x - SLIDE.top.x;
    const dz = z - SLIDE.top.z;
    const along = dx * slideDir.x + dz * slideDir.z;
    const across = Math.abs(dz * slideDir.x - dx * slideDir.z);
    if (along > -3.5 && along < slideRun + 3 && across < SLIDE.wide / 2 + 0.5) {
      const floor = chuteY(along);
      if (y > floor - 1 && y < floor + (across > SLIDE.wide / 2 - 1.5 ? 7.5 : 1.5)) return true;
    }
    return false;
  };
  const back = new Vector3();
  const platformMats = platforms.map((m) => m.material as MeshStandardMaterial);
  let platShown = 1;
  let platBlocked = false;
  let platAt = -1;
  let platFrame = 0;
  const hides = (camera: Camera, hidden: Vector3[]): boolean => {
    camera.getWorldDirection(back).negate();
    for (const p of hidden) {
      local.copy(p);
      group.parent?.localToWorld(local);
      group.worldToLocal(local);
      // (In room units: the group's middle along x is the place's middle, its back at z 0.)
      let x = local.x / RU + PLACE.width / 2;
      let y = local.y / RU;
      let z = local.z / RU;
      // (Up to just over the bedroom deck's rails: higher than that, nothing of the platforms is left to hide it.)
      for (let k = 0; k < 220 && y < LEVELS.bed + RAIL + 1.5; k++) {
        x += back.x;
        y += back.y;
        z += back.z;
        if (k > 1 && coversAt(x, y, z)) return true;
      }
    }
    return false;
  };
  const fadePlatforms = (camera: Camera, hidden: Vector3[], dt: number, under: boolean): void => {
    if (platforms.length === 0) return;
    if (platFrame++ % 6 === 0) {
      platBlocked = hides(camera, hidden);
      if (platBlocked) platAt = performance.now();
    }
    const want = under || platBlocked || performance.now() - platAt < 1200 ? PLATFORM_FADED : 1;
    platShown += (want - platShown) * Math.min(1, dt * 4);
    if (Math.abs(want - platShown) < 0.005) platShown = want;
    const see = platShown < 0.995;
    for (let i = 0; i < platforms.length; i++) {
      const mat = platformMats[i]!;
      if (mat.transparent !== see) {
        mat.transparent = see;
        mat.needsUpdate = true;
      }
      mat.opacity = see ? platShown : 1;
      // (Faded, they no longer hide what is under them from the sun's point of view either: a faint deck, a faint shadow.)
      platforms[i]!.castShadow = !see || platShown > 0.6;
      platforms[i]!.renderOrder = see ? 2 : 0;
    }
  };
  const fireGroup = group.getObjectByName('hearth-fire');
  const flames = fireGroup ? fireGroup.children.filter((c) => c.name === 'hearth-fire-flame') : [];
  const embers = fireGroup?.getObjectByName('hearth-fire-embers') ?? null;
  return {
    group,
    merged,
    fire(left, time) {
      const ending = left > 0 && left < EMBERS_BELOW;
      const k = ending || left <= 0 ? 0 : (left - EMBERS_BELOW) / (1 - EMBERS_BELOW);
      const burning = left <= 0 ? 0 : ending ? 2 : Math.max(2, Math.ceil(flames.length * (0.4 + 0.6 * k)));
      if (embers) embers.visible = left > 0;
      flames.forEach((f, i) => {
        // (Every other one goes first, so what is left still stands round the pot.)
        const order = [0, 2, 1, 3][i] ?? i;
        f.visible = order < burning;
        if (!f.visible) return;
        const lick = 1 + 0.12 * Math.sin(time * 9 + i * 1.7);
        const wide = ending ? 0.6 : 0.7 + 0.3 * k;
        f.scale.set(wide, (ending ? 0.22 : 0.4 + 0.6 * k) * lick, wide);
      });
    },
    platforms: { meshes: platforms.length, shown: () => platShown },
    fade(camera: Camera, close: boolean, hidden: Vector3[], dt: number, under = false): void {
      fadePlatforms(camera, hidden, dt, under);
      if (!crown || !crownMat) return;
      // (Whether it hides a critter or the selected thing: a line from each toward the camera, a few times a second.)
      if (!close && frame++ % 6 === 0) {
        camera.getWorldDirection(way).negate();
        blocked = false;
        for (const p of hidden) {
          local.copy(p);
          group.parent?.localToWorld(local);
          ray.set(local, way);
          if (ray.intersectObject(crown, false).length > 0) {
            blocked = true;
            break;
          }
        }
        blockedAt = performance.now();
      }
      const want = close || (blocked && performance.now() - blockedAt < 2000) ? FADED : 1;
      shown += (want - shown) * Math.min(1, dt * 4);
      if (Math.abs(want - shown) < 0.005) shown = want;
      const see = shown < 0.995;
      if (crownMat.transparent !== see) {
        crownMat.transparent = see;
        crownMat.needsUpdate = true;
      }
      crownMat.opacity = see ? shown : 1;
      // (Faded, it is drawn after what is under it.)
      crown.renderOrder = see ? 1 : 0;
    },
    dispose(): void {
      const geos = new Set<BufferGeometry>();
      const mats = new Set<Material>();
      group.traverse((o) => {
        const mesh = o as Mesh;
        if (!mesh.isMesh) return;
        geos.add(mesh.geometry);
        for (const mm of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) mats.add(mm);
      });
      for (const g of geos) g.dispose();
      for (const mm of mats) mm.dispose();
    },
  };
}
