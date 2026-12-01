// GF: what pouring the watering can leaves (research/gf-garden-finish.md, section 7), on the game's 3D page: a puddle
// on the ground where it ran out onto nothing (the rules' `poured` with `puddle`), which fades; a small cool puff on each
// critter it was poured on (`cooled`); and a puff of steam where it put a fire out (`doused`). Look only: the rules
// already did it. Told by shape and lightness: the puddle is a dark wet patch with a pale shine, the puffs pale rounds
// rising, the steam's taller and slower. GF step C (Rob 11/29): a filled drop over each plant a pour watered, sinking into
// it; and over an empty can held still over something, an outlined drop, empty (its outline only, facing you).

import { CircleGeometry, DoubleSide, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, RingGeometry, Shape, ShapeGeometry, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three';
import type { Camera, Object3D } from 'three';

/** How long a puddle lasts (seconds): it spreads, stays, then fades and shrinks to nothing. */
const PUDDLE_SEC = 9;
/** How long a puff lasts. */
const PUFF_SEC = 1.3;
const STEAM_SEC = 2.2;
/** GF: the thin wisp of smoke off a fire that burnt down or was blown out. */
const SMOKE_SEC = 3.2;
/** HT slice 2: a melon's crack, quick. */
const CRACK_SEC = 0.7;
/** HT slice 4: a sting's jolt on a critter (quick), and the warb's song, its arcs spreading out from it. */
const STING_SEC = 0.45;
const SONG_SEC = 1.6;
/** How long the gong's faint ring takes to spread to its reach and fade. */
const RING_SEC = 2.6;
/** GF step C: how long a watered plant's drop takes to sink into it, and how long the empty can's outlined drop shows. */
const SINK_SEC = 1.0;
const EMPTY_SEC = 1.1;
/** A drop's height (room units), and how high over a plant's top a sinking one starts. */
const DROP_HIGH = 0.5;
const SINK_FROM = 0.9;

/** A drop's right half, from its round bottom (0, 0) up to its point (0, 1): a lathe makes it whole, a mirror its outline. */
function dropHalf(): Vector2[] {
  const r = 0.34;
  const pts: Vector2[] = [];
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI * 0.62;
    pts.push(new Vector2(r * Math.sin(a), r - r * Math.cos(a)));
  }
  pts.push(new Vector2(0, 1));
  return pts;
}
/** The empty drop: its outline only, a band round where the drop would be, nothing inside (empty is an outline). */
function dropOutline(): ShapeGeometry {
  const half = dropHalf();
  const loop = [...half, ...half.slice(1, -1).reverse().map((p) => new Vector2(-p.x, p.y))];
  const mid = new Vector2(0, 0.38);
  const outer = new Shape(loop);
  const inner = new Shape(loop.map((p) => p.clone().sub(mid).multiplyScalar(0.62).add(mid)).reverse());
  outer.holes.push(inner);
  return new ShapeGeometry(outer, 6);
}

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
  /** A second material its bits use (HT slice 2: the melon's rind beside its flesh). */
  also?: MeshStandardMaterial;
}

export interface Splashes {
  group: Group;
  /** Water run out onto the ground at (x, y, z), units in the room's space. */
  puddle(x: number, y: number, z: number, time: number): void;
  /** A small cool puff on a critter (its middle), or steam off a fire put out. */
  puff(x: number, y: number, z: number, time: number, steam?: boolean): void;
  /** GF: a thin wisp of smoke rising from (x, y, z): a fire that burnt out or was blown out (a doused one steams). */
  smoke(x: number, y: number, z: number, time: number): void;
  /** GF step B: one very faint ring spreading over the ground from `from` to `to` (units) and fading (the gong's bong). */
  ring(x: number, y: number, z: number, from: number, to: number, time: number): void;
  /** HT slice 2: a melon cracking open at (x, y, z), its foot there: a few bits of rind and pale flesh flung low, settling. */
  crack(x: number, y: number, z: number, time: number): void;
  /**
   * HT slice 4: a bee's sting on a critter, at its middle (x, y, z): a quick jolt of short spikes, dark and pale in turn
   * (told by shape and lightness on any coat), flicking out and gone.
   */
  sting(x: number, y: number, z: number, time: number): void;
  /**
   * HT slice 4: the warb singing at (x, y, z): three small arcs spreading out from it one after another and fading, as the
   * flat game draws a sound (no words), turned to face you.
   */
  song(x: number, y: number, z: number, time: number): void;
  /**
   * GF step C: a drop at (x, y, z), its foot there. `full`: a filled drop over a plant just watered, sinking down into it;
   * empty: an outlined drop over the empty can, held a moment.
   */
  waterDrop(x: number, y: number, z: number, time: number, full: boolean): void;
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
  const dropSolid = new LatheGeometry(dropHalf(), 16);
  const dropRim = dropOutline();
  const drops: { m: Mesh; mat: MeshStandardMaterial; at: number; full: boolean; y: number }[] = [];
  const spike = new SphereGeometry(0.1, 6, 4);
  const arc = new TorusGeometry(1, 0.045, 4, 12, 1.5);
  arc.rotateZ(-0.75);
  const stings: { g: Group; at: number; dark: MeshBasicMaterial; pale: MeshBasicMaterial; bits: Mesh[] }[] = [];
  const songs: { g: Group; at: number; mat: MeshBasicMaterial; arcs: Mesh[] }[] = [];
  /** The outlined drop is flat: it turns to face whoever looks, just before it is drawn. */
  const faceCamera = function (this: Object3D, _r: unknown, _s: unknown, camera: Camera): void {
    this.quaternion.copy(camera.quaternion);
    this.updateMatrix();
    if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
    else this.matrixWorld.copy(this.matrix);
  };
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
    crack(x, y, z, time) {
      // (Two lightnesses, rind dark and flesh pale, so it reads in grey; the same small balls as a puff, flung low.)
      const mat = new MeshStandardMaterial({ color: '#f1cf96', roughness: 0.6, transparent: true, depthWrite: false });
      const rind = new MeshStandardMaterial({ color: '#5f7d45', roughness: 0.6, transparent: true, depthWrite: false });
      const g = new Group();
      g.position.set(x, y, z);
      const bits = Array.from({ length: 8 }, (_, k) => {
        const b = new Mesh(ball, k % 3 === 0 ? rind : mat);
        g.add(b);
        return b;
      });
      group.add(g);
      puffs.push({ g, at: time, sec: CRACK_SEC, mat, bits, also: rind });
      if (puffs.length > 8) dropPuff(puffs.shift()!);
    },
    sting(x, y, z, time) {
      const dark = new MeshBasicMaterial({ color: '#2f2620', transparent: true, depthWrite: false, depthTest: false });
      const pale = new MeshBasicMaterial({ color: '#fbf3df', transparent: true, depthWrite: false, depthTest: false });
      const g = new Group();
      g.position.set(x, y, z);
      g.renderOrder = 4;
      const bits = Array.from({ length: 8 }, (_, k) => {
        const b = new Mesh(spike, k % 2 ? pale : dark);
        b.renderOrder = 4;
        // (Out every way, a little up: each spike long along its own way out.)
        const a = (k / 8) * Math.PI * 2;
        const way = new Vector3(Math.cos(a), 0.35 + 0.5 * Math.sin(a * 1.7), Math.sin(a)).normalize();
        b.userData.way = way;
        b.lookAt(way);
        g.add(b);
        return b;
      });
      group.add(g);
      stings.push({ g, at: time, dark, pale, bits });
      if (stings.length > 4) dropSting(stings.shift()!);
    },
    song(x, y, z, time) {
      const mat = new MeshBasicMaterial({ color: '#5d4526', transparent: true, opacity: 0, depthWrite: false, side: DoubleSide });
      const g = new Group();
      g.position.set(x, y, z);
      const arcs = [0, 1, 2].map(() => {
        const m = new Mesh(arc, mat);
        m.renderOrder = 3;
        m.onBeforeRender = faceCamera as Mesh['onBeforeRender'];
        g.add(m);
        return m;
      });
      group.add(g);
      songs.push({ g, at: time, mat, arcs });
      if (songs.length > 3) dropSong(songs.shift()!);
    },
    smoke(x, y, z, time) {
      // (Mid grey, darker than the pale steam, and a thin column rather than a cloud: told by lightness and shape.)
      const mat = new MeshStandardMaterial({ color: '#7d7974', roughness: 1, transparent: true, depthWrite: false });
      const g = new Group();
      g.position.set(x, y, z);
      const bits = Array.from({ length: 7 }, () => {
        const b = new Mesh(ball, mat);
        g.add(b);
        return b;
      });
      group.add(g);
      puffs.push({ g, at: time, sec: SMOKE_SEC, mat, bits });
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
    waterDrop(x, y, z, time, full) {
      // (A deep water blue, mid-dark: it stands out by lightness on the grass, the soil and the paving alike.)
      const mat = new MeshStandardMaterial({ color: '#3f7591', roughness: 0.3, transparent: true, depthWrite: false, emissive: '#1d3a4a', emissiveIntensity: full ? 0.2 : 0.6, side: DoubleSide });
      const m = new Mesh(full ? dropSolid : dropRim, mat);
      m.scale.setScalar(DROP_HIGH);
      m.position.set(x, y + (full ? SINK_FROM : 0), z);
      m.renderOrder = 3;
      if (!full) m.onBeforeRender = faceCamera as Mesh['onBeforeRender'];
      group.add(m);
      drops.push({ m, mat, at: time, full, y });
      if (drops.length > 6) dropDrop(drops.shift()!);
    },
    update(time) {
      for (let i = stings.length - 1; i >= 0; i--) {
        const st = stings[i]!;
        const t = (time - st.at) / STING_SEC;
        if (t >= 1 || t < 0) {
          dropSting(st);
          stings.splice(i, 1);
          continue;
        }
        // Flicked out fast and stretched, then shrinking away.
        const out = 0.25 + 0.75 * (1 - (1 - t) * (1 - t) * (1 - t));
        for (const b of st.bits) {
          const way = b.userData.way as Vector3;
          b.position.copy(way).multiplyScalar(out);
          b.scale.set(1 - 0.6 * t, 1 - 0.6 * t, 3.2 * (1 - 0.5 * t));
        }
        const o = Math.min(1, t * 12) * (1 - t * t);
        st.dark.opacity = o;
        st.pale.opacity = o;
      }
      for (let i = songs.length - 1; i >= 0; i--) {
        const sg = songs[i]!;
        const t = (time - sg.at) / SONG_SEC;
        if (t >= 1 || t < 0) {
          dropSong(sg);
          songs.splice(i, 1);
          continue;
        }
        // Each arc in turn, a third of the way apart, spreading from small and fading as it goes.
        sg.arcs.forEach((m, k) => {
          const u = Math.max(0, Math.min(1, (t - k * 0.22) / 0.56));
          m.visible = u > 0 && u < 1;
          m.scale.setScalar(0.25 + 0.6 * u);
          m.position.set(0.15, 0, 0);
        });
        sg.mat.opacity = 0.7 * Math.min(1, t * 6) * (1 - t);
      }
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i]!;
        const since = time - d.at;
        const sec = d.full ? SINK_SEC : EMPTY_SEC;
        if (since >= sec || since < 0) {
          dropDrop(d);
          drops.splice(i, 1);
          continue;
        }
        const t = since / sec;
        if (d.full) {
          // Falls gently onto the plant, then sinks into it, smaller as it goes in.
          const down = t < 0.6 ? (t / 0.6) * (t / 0.6) : 1;
          const into = t < 0.6 ? 0 : (t - 0.6) / 0.4;
          d.m.position.y = d.y + SINK_FROM * (1 - down) - 0.35 * into;
          d.m.scale.setScalar(DROP_HIGH * (1 - 0.7 * into));
          d.mat.opacity = Math.min(1, t * 8) * (1 - into * 0.8);
        } else {
          // Pops up over the can, a little bob, then fades.
          d.m.position.y = d.y + 0.15 * Math.min(1, t * 6) + 0.04 * Math.sin(since * 9);
          d.mat.opacity = Math.min(1, t * 8) * Math.min(1, (1 - t) * 5);
        }
      }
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
        if (p.sec === CRACK_SEC) {
          // Flung out low and fast, up a little and down onto the ground, fading as they settle.
          p.bits.forEach((b, k) => {
            const a = (k / p.bits.length) * Math.PI * 2 + 0.3 * (k % 2);
            const r = (0.35 + 0.9 * (1 - (1 - t) * (1 - t))) * (0.8 + 0.2 * (k % 3));
            b.position.set(Math.cos(a) * r, 0.12 + 0.55 * t * (1 - t) * 4 * (0.6 + 0.1 * (k % 4)), Math.sin(a) * r);
            b.scale.setScalar(0.9 - 0.3 * t);
          });
          const o = Math.min(1, t * 10) * (1 - t);
          p.mat.opacity = o;
          if (p.also) p.also.opacity = o;
          continue;
        }
        if (p.sec === SMOKE_SEC) {
          // A thin wisp: the bits strung up one over another, swaying, the top ones the most, thinning out as it rises.
          p.bits.forEach((b, k) => {
            const up = (k / p.bits.length) * 0.9 + t * 1.6;
            b.position.set(0.12 * Math.sin(up * 4 + k * 0.6) * up, 0.15 + up, 0.08 * Math.cos(up * 3 + k) * up);
            b.scale.setScalar((0.8 + 0.6 * (k / p.bits.length)) * (1 + t));
          });
          p.mat.opacity = 0.55 * (1 - t) * Math.min(1, t * 6);
          continue;
        }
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
      for (const d of drops) dropDrop(d);
      for (const st of stings) dropSting(st);
      for (const sg of songs) dropSong(sg);
      spike.dispose();
      arc.dispose();
      dropSolid.dispose();
      dropRim.dispose();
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
  function dropDrop(d: { m: Mesh; mat: MeshStandardMaterial }): void {
    group.remove(d.m);
    d.mat.dispose();
  }
  function dropSting(st: { g: Group; dark: MeshBasicMaterial; pale: MeshBasicMaterial }): void {
    group.remove(st.g);
    st.dark.dispose();
    st.pale.dispose();
  }
  function dropSong(sg: { g: Group; mat: MeshBasicMaterial }): void {
    group.remove(sg.g);
    sg.mat.dispose();
  }
  function dropPuff(p: Puff): void {
    group.remove(p.g);
    p.mat.dispose();
    p.also?.dispose();
  }
}
