// HT, slice 1, on the game's 3D page (research/ht-gp-gw-night.md, "The Hearth"; research/ht-shapes.md): the mushroom
// stool, the bench (the Garden's potting bench, drawn by the scenery), the candle lanterns, the starfly jars and the
// fountain's lantern hook. The shapes are the mock-up's own (mock3d/ht-shapes.ts, whimsy.ts); this only wires them to the
// rules. The leaf (the floating platform) is room3d.ts's, where the slab was.
//
// A bounce on the stool or the leaf: room3d.ts sees a critter's jump on it land and calls `noteBounce`; the stool squashes
// and springs back, the leaf dips. A hung thing: room3d.ts draws its foot `HANG[kind]` below its hook's hang point.

import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, TorusGeometry } from 'three';
import { BENCH } from '../core/garden.ts';
import { CANDLE_LANTERN, STARFLY_JAR, bounceStool, candleLantern, flickerCandle, glowStarfly, starflyJar, stoolSeat } from '../mock3d/ht-shapes.ts';
import { mushroomStool } from '../mock3d/whimsy.ts';
import { PX_PER_UNIT } from '../view/render/stage.ts';
import type { Thing3D } from './kit3d.ts';

const RU = PX_PER_UNIT / 50;

/** How far below its hook's hang point a hung thing's foot is (room units): the top of its loop, the shape's own. */
export const HANG: Partial<Record<string, number>> = { lantern: CANDLE_LANTERN.hang, jar: STARFLY_JAR.hang };

/** How far below its hook's hang point a hung thing's foot is drawn (units here). */
export function hangDrop(kind: string): number {
  return (HANG[kind] ?? 4) * RU;
}

/** When a critter's bounce last landed on each stool or leaf (page seconds), by its id. */
const bouncedAt = new Map<number, number>();
export function noteBounce(id: number, time: number): void {
  bouncedAt.set(id, time);
}
/** Seconds since the last bounce landed on it (large if none). */
export function sinceBounce(id: number, time: number): number {
  return time - (bouncedAt.get(id) ?? -1e9);
}

/** How high each stool's seat is drawn now (room units), squashed by a bounce: where a critter on it sits. */
export const seatNow = new Map<number, number>();

function stool(): Thing3D {
  const group = mushroomStool(0);
  const seat = stoolSeat(group);
  return {
    group,
    top: seat * RU,
    half: 3 * RU,
    update(_s, o, time) {
      seatNow.set(o.id, bounceStool(group, sinceBounce(o.id, time)));
    },
    dispose() {},
  };
}

/** The bench is the Garden scenery's own potting bench: nothing more is drawn, but it is a thing to tap and sit on. */
function bench(): Thing3D {
  return { group: new Group(), top: BENCH.y * RU, half: 3 * RU, update() {}, dispose() {} };
}

/** A candle lantern: lit (its flame flickers) or out, the same squat jar either way. */
function lantern(): Thing3D {
  const group = new Group();
  const lit = candleLantern(true);
  const out = candleLantern(false);
  group.add(lit, out);
  return {
    group,
    top: CANDLE_LANTERN.high * RU,
    half: CANDLE_LANTERN.wide * RU,
    update(_s, o, time) {
      const on = o.state === 'lit';
      lit.visible = on;
      out.visible = !on;
      if (on) flickerCandle(lit, time, o.id * 1.7);
    },
    dispose() {},
  };
}

/** A starfly jar: empty, a plain corked jar; with a starfly (slice 5), its light swells and fades at night. */
function jar(): Thing3D {
  const group = new Group();
  const empty = starflyJar(false);
  const full = starflyJar(true);
  group.add(empty, full);
  return {
    group,
    top: STARFLY_JAR.high * RU,
    half: STARFLY_JAR.wide * 1.4 * RU,
    update(_s, o, time) {
      const fly = o.state === 'starfly';
      full.visible = fly;
      empty.visible = !fly;
      if (fly) glowStarfly(full, time, o.id);
    },
    dispose() {},
  };
}

export const HT_SHAPES: Partial<Record<string, () => Thing3D>> = { stool, bench, lantern, jar };

/**
 * A lantern hook standing on the ground (the fountain's): a dark iron shepherd's crook, its hang point `y` room units up
 * at the group's origin (in x and z), its post a little to one side. Three draws.
 */
export function crook(y: number): { group: Group; dispose(): void } {
  const iron = new MeshStandardMaterial({ color: '#4c4642', roughness: 0.45, metalness: 0.3 });
  const post = new CylinderGeometry(0.22, 0.3, y + 1.2, 8);
  post.translate(-1.6, (y + 1.2) / 2, 0);
  const bend = new TorusGeometry(0.8, 0.2, 6, 14, Math.PI);
  bend.translate(-0.8, y + 1.2, 0);
  const inner = new Group();
  inner.scale.setScalar(RU);
  for (const g of [post, bend]) {
    const m = new Mesh(g, iron);
    m.castShadow = true;
    inner.add(m);
  }
  // (The crook's tip, a short drop to the hang point.)
  const tip = new Mesh(new CylinderGeometry(0.17, 0.17, 1.25, 6), iron);
  tip.position.set(0, y + 0.6, 0);
  inner.add(tip);
  const group = new Group();
  group.add(inner);
  return {
    group,
    dispose() {
      post.dispose();
      bend.dispose();
      tip.geometry.dispose();
      iron.dispose();
    },
  };
}
