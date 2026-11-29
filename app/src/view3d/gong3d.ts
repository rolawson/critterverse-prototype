// GF step B: the gong on the game's 3D page (research/ht-hearth-toys.md, "The gong"). The mock-up's own look
// (mock3d/whimsy.ts): the A-frame stands still, and the disc on its cords swings when it is rung, catching the light
// for a moment (a soft highlight over its face that flares and fades: lightness, not colour). It faces the fire, as the
// mock-up's did. Rung: room3d.ts hears the rules' `rang` and calls `noteRang`.

import { AdditiveBlending, CircleGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { COURT } from '../core/hearth.ts';
import { GONG_BEAM, GONG_DISC_Y, gongPieces } from '../mock3d/whimsy.ts';
import { PX_PER_UNIT } from '../view/render/stage.ts';
import type { Thing3D } from './kit3d.ts';

const RU = PX_PER_UNIT / 50;
/** How long a ring swings the disc (seconds), and how far it swings at first (radians). */
const SWING_SEC = 3;
const SWING = 0.32;
/** How long the light caught on its face lasts. */
const GLINT_SEC = 0.9;

/** GF step B: being moved onto a spot it can't land on (room3d.ts sets it): drawn pale and see-through. */
export const gongLook = { refused: false };

/** When each gong last rang (page seconds), by its id. */
const rangAt = new Map<number, number>();
/** The gong rang (room3d.ts hears `rang`): its disc swings, and catches the light. */
export function noteRang(id: number, time: number): void {
  rangAt.set(id, time);
}

export function gong(): Thing3D {
  const group = new Group();
  const turn = new Group();
  group.add(turn);
  const { frame, disc } = gongPieces();
  turn.add(frame);
  // The disc swings round its cords' top, on the beam: a pivot there, the disc hung back down from it.
  const pivot = new Group();
  pivot.position.y = (GONG_BEAM - 0.3) * RU;
  turn.add(pivot);
  disc.position.y = -(GONG_BEAM - 0.3) * RU;
  pivot.add(disc);
  const glintMat = new MeshBasicMaterial({ color: '#fff6dc', transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending, toneMapped: false });
  const glintGeo = new CircleGeometry(3.6 * RU, 28);
  const glint = new Mesh(glintGeo, glintMat);
  // (On the disc's face, a little up and to the left, where the light from the upper left would catch it.)
  glint.position.set(-0.8 * RU, (GONG_DISC_Y - GONG_BEAM + 0.3 + 0.8) * RU, 1.15 * RU);
  glint.scale.set(1, 0.8, 1);
  pivot.add(glint);
  const mats = new Set<MeshStandardMaterial>();
  for (const part of [frame, disc]) part.traverse((m) => {
    const mm = (m as Mesh).material as MeshStandardMaterial | undefined;
    if (mm?.isMeshStandardMaterial) mats.add(mm);
  });
  let refused = false;
  const self: Thing3D = {
    group,
    top: (GONG_BEAM + 0.6) * RU,
    half: 6.6 * RU,
    update(_s, o, time) {
      // Facing the fire from wherever it stands.
      turn.rotation.y = Math.atan2(COURT.cx - o.x, COURT.cz - (o.z ?? 0));
      const since = time - (rangAt.get(o.id) ?? -1e9);
      const k = since >= 0 && since < SWING_SEC ? 1 - since / SWING_SEC : 0;
      pivot.rotation.x = k > 0 ? SWING * k * k * Math.sin(since * 7.5) : 0;
      if (gongLook.refused !== refused) {
        refused = gongLook.refused;
        for (const m of mats) {
          m.transparent = refused;
          m.opacity = refused ? 0.45 : 1;
          m.needsUpdate = true;
        }
      }
      glintMat.opacity = since >= 0 && since < GLINT_SEC ? 0.7 * (1 - since / GLINT_SEC) * Math.min(1, since * 12) : 0;
    },
    dispose() {
      glintMat.dispose();
      glintGeo.dispose();
    },
  };
  return self;
}
