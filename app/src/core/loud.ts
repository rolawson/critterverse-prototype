// Loud (GF step B, research/ht-hearth-toys.md "Loud: one rule for loud things"; Rob 11/28: "I wonder if we should have
// a 'loud' property so we can copy these combinations of effects to different objects"). A thing that makes a loud
// burst of sound carries `reach`, `close` and `strength`, and every loud sound does the same to each critter in reach:
// - very close (within `close`): it is scared, and a sleeper wakes;
// - within `reach`: the sound catches its eye, fading with the squeak's half-life, more the nearer it is; awake, it
//   perks up (tiredness eases), more the nearer it is, to nothing at the edge; a sleeper beyond `close` sleeps on;
// - it gets used to each source (the mind's one rule): each repeat scares and perks less, and it forgets in time.
// A sound's own extras (the doll's comfort) scale by nearness too. Whether it goes over is its own choice: nothing here
// makes it come. Distance by `apart`, from the thing's rim where it has one (room.ts `rimOf`).

import { apart } from './place.ts';
import { applyDriveChanges } from './chemistry.ts';
import { felt } from './mind.ts';
import { blameThing } from './caution.ts';
import { scheduleRedecide } from './critters.ts';
import { frightWakes, wakeUp } from './sleep.ts';
import { getUsedTo, usedTo } from './used.ts';
import { rimOf } from './room.ts';
import { FEAR } from './base.ts';
import { DRIVES } from './types.ts';
import type { Critter, SimEvent, SimState, WorldObject } from './types.ts';
import type { DriveChanges } from './world.ts';

export { LOUDS, type Loud } from './louds.ts';
import type { Loud } from './louds.ts';

/** How near a critter is to a loud thing, 1 at it to 0 at the edge of its reach; undefined beyond reach. And whether it is very close. */
export function loudNearness(s: SimState, me: Critter, o: WorldObject, loud: Loud): { near: number; close: boolean } | undefined {
  const d = Math.max(0, apart(o, me.pet) - rimOf(s, o));
  if (d > loud.reach) return undefined;
  return { near: loud.reach > 0 ? 1 - d / loud.reach : 1, close: d <= loud.close };
}

/**
 * One critter hears a loud sound from `o` (the shared rule above). `changes` are the sound's full effects: its `fear`
 * lands only very close, its `tiredness` easing only awake, and everything (fear aside) scales by nearness; all by
 * `strength`, worn thin by how used it is to `source`. `draws` is the eye-catch right by it. Returns how near it was,
 * or undefined when it was out of reach (nothing happens then).
 */
export function hearLoud(
  s: SimState,
  me: Critter,
  o: WorldObject,
  loud: Loud,
  source: string,
  changes: DriveChanges,
  draws: number,
  note: string,
  ev: SimEvent[],
  wokenBy: 'you' | 'other' = 'other',
): { near: number; close: boolean } | undefined {
  const at = loudNearness(s, me, o, loud);
  if (!at || me.pet.dead) return undefined;
  const scaled: DriveChanges = {};
  for (const d of DRIVES) {
    const v = changes[d];
    if (v === undefined || v === 0) continue;
    if (d === 'fear') {
      if (at.close && v > 0) scaled.fear = v * loud.strength;
    } else if (d === 'tiredness' && v < 0) {
      if (!me.pet.asleep) scaled.tiredness = v * at.near * loud.strength;
    } else scaled[d] = v * at.near * loud.strength;
  }
  const heard = felt(me.genome, scaled, usedTo(me, source));
  getUsedTo(me, source);
  if (at.close && me.pet.asleep) wakeUp(s, me, ev, wokenBy);
  me.pet.heard = { id: o.id, at: s.tick, pull: draws * at.near * loud.strength };
  const fear = me.chem.drives[FEAR];
  if ((heard?.fear ?? 0) > 0) blameThing(me, o.id);
  applyDriveChanges(s, me, heard, 1, note, ev);
  frightWakes(me, me.chem.drives[FEAR] - fear);
  if (!me.pet.asleep) scheduleRedecide(s, me, me.genome.brain.reactionSec);
  return at;
}

/** The notes the hearers' changes are reported under (uses.ts maps them): the jack's pop heard by the others, and the gong. */
export const JACK_HEARD = 'heard the jack pop';
export const GONG_RANG = 'the gong rang';
/** What it gets used to, hearing the gong: one source, however near. */
export const GONG_SOUND = "the gong's ring";
