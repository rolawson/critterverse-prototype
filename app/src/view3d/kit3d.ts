// What the 3D things are built with (pass 3D, slices 3 and 5): the kit that tracks what a shape is made of, and the
// parts they share: a soft glow, a flame, steam, ice. The shapes themselves are in things3d.ts and the files beside it.

import {
  AdditiveBlending,
  BufferAttribute,
  CanvasTexture,
  Color,
  ConeGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector2,
} from 'three';
import type { BufferGeometry, Material, Object3D } from 'three';
import type { SimState } from '../core/index.ts';
import { drawWisps } from '../view/render/finish.ts';

export type Thing = SimState['objects'][number];

export interface Thing3D {
  group: Group;
  /** How tall it stands and half how wide (units): where its button goes, and how big a tap it takes. */
  top: number;
  half: number;
  /** GA: how far over where it stands it is drawn (a fruit up on its plant, a fish in its bowl): where its tap is. */
  lift?: number;
  /** GF: how far aside from where the rules have it it is drawn (units; a flower drawn on its plant's stalk): its tap and its rings go there. */
  aside?: { x: number; z: number };
  /** Show it as it is now. `yaw` is which way round the camera stands, for the little cards that face it. */
  update(s: SimState, o: Thing, time: number, yaw: number): void;
  dispose(): void;
}

/** A colour, paler (k above 0) or darker (below). */
export function shade(hex: string, k: number): string {
  const c = new Color(hex);
  c.lerp(new Color(k >= 0 ? '#ffffff' : '#000000'), Math.abs(k));
  return `#${c.getHexString()}`;
}

/** What a shape is built with, and what has to be thrown away with it. */
export class Kit {
  readonly group = new Group();
  private readonly bin: { dispose(): void }[] = [];

  mat(colour: string, roughness = 0.85, metalness = 0): MeshStandardMaterial {
    const m = new MeshStandardMaterial({ color: colour, roughness, metalness });
    this.bin.push(m);
    return m;
  }
  /** A colour that is its own light: a flame, a lit lamp. */
  lit(colour: string): MeshBasicMaterial {
    const m = new MeshBasicMaterial({ color: colour, toneMapped: false });
    this.bin.push(m);
    return m;
  }
  keep<T extends { dispose(): void }>(x: T): T {
    this.bin.push(x);
    return x;
  }
  mesh(geometry: BufferGeometry, material: Material | Material[], parent: Object3D = this.group, shadows = true): Mesh {
    this.bin.push(geometry);
    const m = new Mesh(geometry, material);
    m.castShadow = shadows;
    m.receiveShadow = shadows;
    parent.add(m);
    return m;
  }
  /** A shape turned on a lathe from a profile of (how far out, how high) points. */
  lathe(points: [number, number][], material: Material, parent: Object3D = this.group, segments = 28): Mesh {
    return this.mesh(new LatheGeometry(points.map(([r, y]) => new Vector2(r, y)), segments), material, parent);
  }
  dispose(): void {
    for (const x of this.bin) x.dispose();
  }
}

// One soft round glow, shared by every flame and lamp.
let glowTexture: CanvasTexture | null = null;
function glowMap(): CanvasTexture {
  if (glowTexture) return glowTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  glowTexture = new CanvasTexture(c);
  return glowTexture;
}

/** A soft warm glow round a light. It adds light to what is behind it; it never hides anything. */
export function glow(kit: Kit, size: number, strength: number, parent: Object3D = kit.group): Sprite {
  const m = kit.keep(new SpriteMaterial({ map: glowMap(), color: '#ffcf8a', transparent: true, opacity: strength, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
  const s = new Sprite(m);
  s.scale.setScalar(size);
  parent.add(s);
  return s;
}

export interface Flame {
  group: Group;
  update(time: number): void;
}
/** A flame: a teardrop, pale at its heart and orange to its tip, that licks and leans. Told from an unlit wick by being there at all. */
export function flame(kit: Kit, wide: number, high: number, seed: number, parent: Object3D = kit.group): Flame {
  const g = new Group();
  parent.add(g);
  const pts: Vector2[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    pts.push(new Vector2((wide / 2) * Math.sin(Math.PI * Math.pow(t, 0.62)), high * t));
  }
  const geo = new LatheGeometry(pts, 14);
  // Its colour goes by height: the pale heart low down, orange above. One shape, so nothing shows through anything.
  const pale = new Color('#fff1bf');
  const orange = new Color('#ff9a2e');
  const at = geo.getAttribute('position');
  const colours = new Float32Array(at.count * 3);
  const c = new Color();
  for (let i = 0; i < at.count; i++) {
    const t = Math.min(1, Math.max(0, (at.getY(i) / high - 0.12) / 0.5));
    c.copy(pale).lerp(orange, t * t * (3 - 2 * t));
    colours.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new BufferAttribute(colours, 3));
  const drop = kit.mesh(geo, kit.keep(new MeshBasicMaterial({ vertexColors: true, toneMapped: false })), g, false);
  drop.castShadow = false;
  return {
    group: g,
    update(time: number): void {
      g.scale.set(1 + 0.07 * Math.sin(time * 13 + seed), 1 + 0.13 * Math.sin(time * 9 + seed * 1.7), 1 + 0.07 * Math.cos(time * 11 + seed));
      g.rotation.z = 0.07 * Math.sin(time * 7 + seed * 2.3);
    },
  };
}

export interface Wisps {
  mesh: Mesh;
  /** Steam this wide and this tall (stage pixels, as the flat game says them), or none. */
  update(time: number, yaw: number, spread: number, height: number): void;
}
/** Steam: the flat game's own soft wisps, on a small card over the thing that turns to face the camera. */
export function wisps(kit: Kit, y: number): Wisps {
  const W = 64;
  const H = 52;
  const SHARP = 2;
  const canvas = document.createElement('canvas');
  canvas.width = W * SHARP;
  canvas.height = H * SHARP;
  const ctx = canvas.getContext('2d')!;
  const tex = kit.keep(new CanvasTexture(canvas));
  tex.colorSpace = SRGBColorSpace;
  const geo = new PlaneGeometry(W / 50, H / 50);
  geo.translate(0, H / 2 / 50, 0);
  const mesh = kit.mesh(geo, kit.keep(new MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false })), kit.group, false);
  mesh.position.y = y;
  mesh.renderOrder = 3;
  mesh.visible = false;
  let drawnAt = -1;
  return {
    mesh,
    update(time: number, yaw: number, spread: number, height: number): void {
      mesh.visible = height > 0;
      if (!mesh.visible) return;
      mesh.rotation.y = yaw - mesh.parent!.rotation.y;
      // Twelve times a second is plenty for steam.
      if (time - drawnAt < 0.08) return;
      drawnAt = time;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(SHARP, 0, 0, SHARP, 0, 0);
      drawWisps(ctx, W / 2, H - 2, time, spread, height);
      tex.needsUpdate = true;
    },
  };
}

/** Cold: a pale ring of ice on the rim, with icicles hanging from it all the way round. */
export function frost(kit: Kit, radius: number, y: number): Group {
  const g = new Group();
  const ice = kit.mat('#f1f8fc', 0.35);
  ice.emissive.set('#cfe3ee');
  ice.emissiveIntensity = 0.55;
  const ring = kit.mesh(new TorusGeometry(radius, 0.035, 8, 28), ice, g, false);
  ring.rotation.x = Math.PI / 2;
  const n = Math.max(7, Math.round(radius * 16));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.3;
    const long = 0.12 + 0.12 * ((i * 7) % 5) / 4;
    const drip = kit.mesh(new ConeGeometry(0.04, long, 7), ice, g, false);
    drip.rotation.x = Math.PI;
    drip.position.set(Math.cos(a) * radius, -long / 2, Math.sin(a) * radius);
  }
  g.position.y = y;
  g.visible = false;
  kit.group.add(g);
  return g;
}

