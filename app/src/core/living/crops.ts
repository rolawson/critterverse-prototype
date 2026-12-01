// HT slice 3 (research/ht-gp-gw-night.md, "The Garden's plants"): what the brassica and the datulip do beyond growing
// through their phases (plants.ts does that, as for every plant). The brassica's leaves grow back one at a time and are
// eaten off the plant; in flower it has flowers to eat. The datulip, grown, is a closed tulip by day and an open trumpet
// at night. Each one's state (its look to a critter, world.ts `KIND_DEFS`) follows. The corn's cobs are fruit
// (plants.ts: their bites, and gone from the ground after a while).

import type { Critter, SimState, WorldObject } from '../types.ts';
import { setState } from '../room.ts';
import { nightNow } from '../things/fruit.ts';
import { BRASSICA_GROWS } from './kinds.ts';
import { noteLiving } from './state.ts';

/**
 * A brassica's tick, after its phase's (`rate`: how fast it grew this tick, 0 while a need isn't met). A sprout has no
 * leaves; in leaf or with a head, a leaf grows back every `leafEverySec` of growth, up to `leavesMost`; one that starts
 * grown (the Garden's first) starts with them all. In flower it has `flowers` to eat, and grows no leaves.
 */
export function tickBrassica(_s: SimState, o: WorldObject, rate: number, dt: number): void {
  const l = o.life!;
  if (l.phase === 'sprout' || l.phase === 'seed') {
    l.leaves = 0;
    l.more = 0;
  } else {
    if (l.leaves === undefined) l.leaves = BRASSICA_GROWS.leavesMost;
    if (l.phase !== 'flowering' && l.leaves < BRASSICA_GROWS.leavesMost) {
      l.more = (l.more ?? 0) + dt * rate;
      if (l.more >= BRASSICA_GROWS.leafEverySec) {
        l.more = 0;
        l.leaves++;
      }
    } else l.more = 0;
  }
  // (HT slice 4: its cut stump goes once it grows its next head.)
  if (l.phase === 'head') delete l.cut;
  if (l.phase === 'flowering') l.flowers ??= BRASSICA_GROWS.flowers;
  else delete l.flowers;
  const state = l.phase === 'sprout' ? 'sprout' : l.phase === 'flowering' ? ((l.flowers ?? 0) > 0 ? 'flowering' : 'bare') : l.leaves > 0 ? l.phase : 'bare';
  if (o.state !== state) setState(o, state);
}

/** A critter eats off a brassica (physical 'finish' on the plant): a flower if it is in flower, else a leaf. The plant stays. */
export function nibbleBrassica(s: SimState, me: Critter, o: WorldObject): void {
  const l = o.life;
  if (!l) return;
  if (l.phase === 'flowering' && (l.flowers ?? 0) > 0) {
    l.flowers!--;
    noteLiving(s, o, 'a flower eaten', me.id);
  } else if ((l.leaves ?? 0) > 0) {
    l.leaves!--;
    noteLiving(s, o, 'a leaf eaten', me.id);
  }
  tickBrassica(s, o, 0, 0);
}

/** The datulip's tick: grown, it is closed by day and open at night (`nightNow`); in sprout or bud, its phase. */
export function tickDatulip(s: SimState, o: WorldObject): void {
  const l = o.life!;
  const state = l.phase === 'grown' ? (nightNow(s) ? 'open' : 'closed') : l.phase;
  if (o.state === state) return;
  const was = o.state;
  setState(o, state);
  if (state === 'open') noteLiving(s, o, 'opened');
  else if (state === 'closed' && was === 'open') noteLiving(s, o, 'closed');
}
