// The mark over a critter (SC): the state mark above its head, and with two critters the card with its name and feeling. Tap
// either and the feeling it shows opens in a popover. This says where that tap lands and which feeling it is.

import { DRIVES, strongestFeeling } from '../core/index.ts';
import type { Critter, SimState } from '../core/index.ts';
import { FLOOR_Y, roomToPx, standPx } from './render/stage.ts';
import { puppetBox } from './puppet.ts';

/** The feeling a critter's mark shows: the deepest low state's feeling, else the strongest it plainly has. Null for none. */
export function markedFeeling(s: SimState, me: Critter): number | null {
  if (me.pet.dead) return null;
  let deepest = -1;
  for (let d = 0; d < DRIVES.length; d++) if ((me.pet.low?.[d] ?? 0) > 0 && (deepest < 0 || me.chem.drives[d] > me.chem.drives[deepest])) deepest = d;
  if (deepest >= 0) return deepest;
  const f = strongestFeeling(s, me);
  return f ? DRIVES.indexOf(f.drive) : null;
}

/** Where the top of a critter's head is, in stage pixels. */
export function crownY(me: Critter): number {
  const box = puppetBox(me.genome.look, { state: 'content', facing: 1, time: 0 });
  return FLOOR_Y + 8 - box.top - standPx(me);
}

/** The critter whose mark (or card) is at this point, with the feeling it shows, or null. */
export function markAt(s: SimState, px: number, py: number): { who: number; drive: number } | null {
  for (const me of s.critters) {
    const drive = markedFeeling(s, me);
    if (drive === null) continue;
    const x = roomToPx(me.pet.x);
    const crown = crownY(me);
    // (The mark is just over the head; the card, with two, a little higher.)
    if (Math.abs(px - x) <= 46 && py >= crown - 84 && py <= crown + 4) return { who: me.id, drive };
  }
  return null;
}
