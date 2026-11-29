// The gong (GF step B, research/ht-hearth-toys.md "The gong"; Rob, 11/28: "a loud thing that draws critters' attention,
// like any other loud thing"). A thing in the Hearth, heavy: the Move button moves it (`moveGong`, onto clear floor),
// not your hand. Rung by its button, or by a critter hitting it (world.ts 'gong': a little fun for it), it makes one
// loud sound (core/loud.ts, `LOUDS.gong`): every critter in reach hears it by the shared rule, the one hitting it very
// close. A second ring within `againSec` adds nothing. Nothing makes a critter come.

import type { SimEvent, SimState, WorldObject } from '../types.ts';
import { TICK_HZ } from '../types.ts';
import { GONG_RANG, GONG_SOUND, LOUDS, hearLoud } from '../loud.ts';
import { homeHere } from '../movement.ts';
import { solidsOf } from '../room.ts';
import { solidsAt } from '../solids.ts';
import { floorFits } from '../living/actions.ts';
import { WHIMSY_HALF } from '../hearth.ts';

/** The room's gong, if it has one (or the one with this id). */
export function gongOf(s: SimState, id?: number): WorldObject | undefined {
  return s.objects.find((o) => o.kind === 'gong' && o.present && (id === undefined || o.id === id));
}

/** Ring the gong, by you or a critter (its id). False when it rang too lately (`againSec`): nothing happens then. */
export function ringGong(s: SimState, o: WorldObject, by: 'you' | number, ev: SimEvent[]): boolean {
  const L = LOUDS.gong;
  if (o.kind !== 'gong' || !o.present) return false;
  if (o.rangAt !== undefined && s.tick - o.rangAt < Math.round(L.againSec * TICK_HZ)) return false;
  o.rangAt = s.tick;
  ev.push({ type: 'rang', tick: s.tick, id: o.id, by, ...(typeof by === 'number' ? { who: by } : {}) });
  for (const c of s.critters) {
    if (c.pet.dead) continue;
    hearLoud(s, c, o, L, GONG_SOUND, { fear: L.fright, tiredness: -L.perk }, c.genome.world.squeakDrawsEye, GONG_RANG, ev, by === 'you' ? 'you' : 'other');
  }
  return true;
}

/** Move the gong (the Move button): onto clear floor only, `WHIMSY_HALF.gong` round; else nothing moves. */
export function moveGong(s: SimState, x: number, z: number, ev: SimEvent[]): boolean {
  const o = gongOf(s);
  if (!o || !floorFits(s, x, z, WHIMSY_HALF.gong, solidsAt(solidsOf(s), 'ground'), (t) => t === o)) return false;
  o.x = x;
  o.z = z;
  homeHere(o);
  ev.push({ type: 'gongMoved', tick: s.tick, id: o.id, x, z });
  return true;
}
