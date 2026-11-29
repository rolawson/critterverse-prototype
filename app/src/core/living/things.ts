// The Garden's things (GA): the watering can filling by the fountain or the rain barrel, the can or the urn put down by
// planted spots watering them (PL3), a picked flower put down by an empty pot standing in it, and food (or a shuffle bug)
// falling into the fishbowl (GB, Rob: "any food dropped on the fish tank").

import type { SimState, WorldObject } from '../types.ts';
import { FLOOR } from '../world.ts';
import { setState } from '../room.ts';
import { apart, apartFrom } from '../place.ts';
import { useWater } from '../things/plant.ts';
import { BOWL, GARDEN_THINGS, GOLDFISH, WETNESS } from './kinds.ts';
import { consumeThing, noteLiving } from './state.ts';
import { pour, wetAround } from './plants.ts';
import { potFlower } from './actions.ts';

const heldBy = (s: SimState, o: WorldObject): 'you' | number | undefined => (s.youHold === o.id ? 'you' : s.critters.find((c) => c.pet.holding === o.id)?.id);

/** Is any planted spot (a plant or a seed with a wetness) near here? */
function plantedNear(s: SimState, x: number, z: number): boolean {
  return s.objects.some((o) => o.present && o.life?.wet !== undefined && apartFrom(o, x, z) <= WETNESS.wetsWithin);
}

/**
 * A thing put down (by you or a critter) since last tick, and by whom: it was held, or it stands somewhere new. The Garden
 * keeps where each such thing last stood (`last`).
 */
function putDown(s: SimState, o: WorldObject): { by: 'you' | number } | undefined {
  const g = s.garden!;
  const key = String(o.id);
  const was = g.last[key];
  const holder = heldBy(s, o);
  g.last[key] = { x: o.x, z: o.z ?? 0, held: holder !== undefined, ...(typeof holder === 'number' ? { by: holder } : {}) };
  if (!was || holder !== undefined || !o.present || o.on !== FLOOR) return undefined;
  const moved = Math.hypot(was.x - o.x, was.z - (o.z ?? 0)) > 0.5;
  if (!was.held && !moved) return undefined;
  return { by: was.held && was.by !== undefined ? was.by : 'you' };
}

export function tickGardenThings(s: SimState): void {
  const g = s.garden;
  if (!g) return;
  const can = s.objects.find((o) => o.kind === 'can');
  const urn = s.objects.find((o) => o.kind === 'urn');
  // The can fills standing by the fountain or the rain barrel, as the urn does (`fillSec`).
  if (can && can.present && can.state !== 'full') {
    const fountain = s.objects.find((o) => o.kind === 'fountain' && o.present);
    const near = (fountain && apart(can, fountain) <= GARDEN_THINGS.can.fillWithin) || GARDEN_THINGS.can.fillFrom.some((p) => apart(can, p) <= GARDEN_THINGS.can.fillWithin);
    if (near) {
      g.canFill += 0.1;
      if (g.canFill >= GARDEN_THINGS.can.fillSec) {
        setState(can, 'full');
        noteLiving(s, can, 'filled');
      }
    } else g.canFill = 0;
  }
  // Put down by planted spots, the full can waters them all (and is empty), the urn gives them one drink of its water.
  for (const o of [can, urn]) {
    if (!o) continue;
    const down = putDown(s, o);
    if (!down || !plantedNear(s, o.x, o.z ?? 0)) continue;
    if (o.kind === 'can' && o.state === 'full') pour(s, o, o.x, o.z ?? 0, down.by);
    else if (o.kind === 'urn' && s.urn.drinks > 0 && o.state !== 'tea') {
      wetAround(s, o.x, o.z ?? 0);
      useWater(s, o);
      noteLiving(s, o, 'watered', down.by);
    }
  }
  // A picked flower put down by an empty pot stands in it.
  for (const b of s.objects) {
    if (b.kind !== 'bloom' || !b.present || b.life?.stem !== undefined) continue;
    const down = putDown(s, b);
    if (!down) continue;
    const pot = s.objects.find((p) => p.kind === 'pot' && p.state === 'empty' && p.present && apart(p, b) <= GARDEN_THINGS.potWithin);
    if (pot) potFlower(s, b, pot, down.by);
  }
  // Food put down by the fishbowl falls in: it is used up as it falls, and waits in the water as a morsel for the fish.
  for (const o of s.objects) {
    if (!o.present || o.on !== FLOOR || heldBy(s, o) !== undefined || o.life?.stem !== undefined) continue;
    if (o.kind === 'shufflebug' || !GOLDFISH.eats.includes(o.kind)) continue;
    if (apartFrom(o, BOWL.x, BOWL.z) > BOWL.catchWithin) continue;
    noteLiving(s, o, 'fell in the bowl');
    consumeThing(s, o);
    g.bowl.meals = Math.min(50, g.bowl.meals + 1);
  }
  // (Forget where things stood that have gone.)
  for (const key of Object.keys(g.last)) {
    const o = s.objects.find((x) => String(x.id) === key);
    if (!o || !o.present) delete g.last[key];
  }
}
