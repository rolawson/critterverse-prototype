// GF: what pouring the watering can leaves (research/gf-garden-finish.md, section 7), on the game's 3D page: a puddle
// on the ground where it ran out onto nothing (the rules' `poured` with `puddle`), which fades; a small cool puff on each
// critter it was poured on (`cooled`); and a puff of steam where it put a fire out (`doused`). Look only: the rules
// already did it. Told by shape and lightness: the puddle is a dark wet patch with a pale shine, the puffs pale rounds
// rising, the steam's taller and slower.

import { CircleGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, RingGeometry, SphereGeometry } from 'three';

/** How long a puddle lasts (seconds): it spreads, stays, then fades and shrinks to nothing. */
const PUDDLE_SEC = 9;
/** How long a puff lasts. */
const PUFF_SEC = 1.3;
const STEAM_SEC = 2.2;
/** How long the gong's faint ring takes to spread to its reach and fade. */
const RING_SEC = 2.6;

interface Puddle {
  g: Group;
  at: number;
  mat: MeshStandardMaterial;
  shine: MeshBasicMaterial;
}
interface Puff {
  g: Group;
  at: number;
  sec: number;
  mat: MeshStandardMaterial;
  bits: Mesh[];
}

export interface Splashes {
  group: Group;
  /** Water run out onto the ground at (x, y, z), units in the room's space. */
  puddle(x: number, y: number, z: number, time: number): void;
  /** A small cool puff on a critter (its middle), or steam off a fire put out. */
  puff(x: number, y: number, z: number, time: number, steam?: boolean): void;
  /** GF step B: one very faint ring spreading over the ground from `from` to `to` (units) and fading (the gong's bong). */
  ring(x: number, y: number, z: number, from: number, to: number, time: number): void;
  update(time: number): void;
  dispose(): void;
}

export function makeSplashes(): Splashes {
  const group = new Group();
  const disc = new CircleGeometry(1, 28);
  disc.rotateX(-Math.PI / 2);
  const ring = new RingGeometry(0.55, 0.68, 28, 1, 2.2, 1.6);
  ring.rotateX(-Math.PI / 2);
  const ball = new SphereGeometry(0.14, 8, 6);
  const puddles: Puddle[] = [];
  const hoop = new RingGeometry(0.985, 1, 96);
  hoop.rotateX(-Math.PI / 2);
  const rings: { m: Mesh; mat: MeshBasicMaterial; at: number; from: number; to: number }[] = [];
  const puffs: Puff[] = [];
  return {
    group,
    puddle(x, y, z, time) {
      const mat = new MeshStandardMaterial({ color: '#4d5a60', roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const shine = new MeshBasicMaterial({ color: '#f2f8fb', transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
      const g = new Group();
      g.position.set(x, y + 0.02, z);
      const pool = new Mesh(disc, mat);
      pool.scale.set(1, 1, 0.72);
      pool.renderOrder = 1;
      const glint = new Mesh(ring, shine);
      glint.position.y = 0.004;
      glint.renderOrder = 1;
      g.add(pool, glint);
      group.add(g);
      puddles.push({ g, at: time, mat, shine });
      if (puddles.length > 4) drop(puddles.shift()!);
    },
    puff(x, y, z, time, steam = false) {
      const mat = new MeshStandardMaterial({ color: steam ? '#eceae6' : '#e8f3f8', roughness: 1, transparent: true, depthWrite: false, emissive: steam ? '#000000' : '#bcd8e4', emissiveIntensity: steam ? 0 : 0.3 });
      const g = new Group();
      g.position.set(x, y, z);
      const bits = Array.from({ length: steam ? 6 : 7 }, () => {
        const b = new Mesh(ball, mat);
        g.add(b);
        return b;
      });
      group.add(g);
      puffs.push({ g, at: time, sec: steam ? STEAM_SEC : PUFF_SEC, mat, bits });
      if (puffs.length > 8) dropPuff(puffs.shift()!);
    },
    ring(x, y, z, from, to, time) {
      // (A warm dark bronze, very see-through: on the light paving and the grass alike it reads only as a faint line.)
      const mat = new MeshBasicMaterial({ color: '#6b4f2a', transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const m = new Mesh(hoop, mat);
      m.position.set(x, y + 0.05, z);
      m.renderOrder = 2;
      group.add(m);
      rings.push({ m, mat, at: time, from, to });
      if (rings.length > 3) dropRing(rings.shift()!);
    },
    update(time) {
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i]!;
        const t = (time - r.at) / RING_SEC;
        if (t >= 1 || t < 0) {
          dropRing(r);
          rings.splice(i, 1);
          continue;
        }
        // Out fast at first and slowing, as a sound's ring does; swelling in, then fading to nothing at its reach.
        const out = 1 - (1 - t) * (1 - t);
        const rad = r.from + (r.to - r.from) * out;
        r.m.scale.set(rad, 1, rad);
        r.mat.opacity = 0.28 * Math.min(1, t * 10) * (1 - t);
      }
      for (let i = puddles.length - 1; i >= 0; i--) {
        const p = puddles[i]!;
        const t = (time - p.at) / PUDDLE_SEC;
        if (t >= 1 || t < 0) {
          drop(p);
          puddles.splice(i, 1);
          continue;
        }
        // Spreads over its first half second; from halfway it fades and shrinks a little.
        const spread = Math.min(1, (time - p.at) / 0.5);
        const fade = t < 0.5 ? 1 : 1 - (t - 0.5) / 0.5;
        p.g.scale.setScalar(0.3 + 0.9 * spread - 0.25 * (1 - fade));
        p.mat.opacity = 0.6 * fade;
        p.shine.opacity = 0.5 * fade;
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const p = puffs[i]!;
        const t = (time - p.at) / p.sec;
        if (t >= 1 || t < 0) {
          dropPuff(p);
          puffs.splice(i, 1);
          continue;
        }
        const steam = p.sec === STEAM_SEC;
        p.bits.forEach((b, k) => {
          const a = (k / p.bits.length) * Math.PI * 2 + t * 0.8;
          const r = (steam ? 0.15 + 0.2 * t : 0.25 + 0.45 * t) * (1 + 0.15 * (k % 2));
          b.position.set(Math.cos(a) * r, (steam ? 0.2 + 1.6 * t : 0.1 + 0.6 * t) + 0.06 * k * (steam ? 1 : 0), Math.sin(a) * r);
          b.scale.setScalar(0.7 + (steam ? 2.2 : 1.4) * t);
        });
        p.mat.opacity = 0.8 * (1 - t) * Math.min(1, t * 8);
      }
    },
    dispose() {
      for (const p of puddles) drop(p);
      for (const p of puffs) dropPuff(p);
      for (const r of rings) dropRing(r);
      hoop.dispose();
      disc.dispose();
      ring.dispose();
      ball.dispose();
    },
  };
  function drop(p: Puddle): void {
    group.remove(p.g);
    p.mat.dispose();
    p.shine.dispose();
  }
  function dropRing(r: { m: Mesh; mat: MeshBasicMaterial }): void {
    group.remove(r.m);
    r.mat.dispose();
  }
  function dropPuff(p: Puff): void {
    group.remove(p.g);
    p.mat.dispose();
  }
}
