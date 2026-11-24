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

/** Where a card over a critter was drawn (stage pixels). */
export interface CardBox {
  me: Critter;
  left: number;
  top: number;
  w: number;
  h: number;
}

/**
 * The critter whose card or mark is at this point, with the feeling it shows, or null. A card is drawn over everything, so
 * it takes the tap. The mark over a head is small, and a thing under the finger (`onThing`) comes before it, so a thing on
 * a shelf over a critter can still be tapped.
 */
export function markAt(s: SimState, px: number, py: number, cards: readonly CardBox[], onThing: boolean): { who: number; drive: number } | null {
  for (let i = cards.length - 1; i >= 0; i--) {
    const c = cards[i];
    if (px < c.left || px > c.left + c.w || py < c.top || py > c.top + c.h) continue;
    const drive = markedFeeling(s, c.me);
    return drive === null ? null : { who: c.me.id, drive };
  }
  if (onThing) return null;
  for (const me of s.critters) {
    const drive = markedFeeling(s, me);
    if (drive === null) continue;
    const crown = crownY(me);
    if (Math.abs(px - roomToPx(me.pet.x)) <= 46 && py >= crown - 44 && py <= crown + 4) return { who: me.id, drive };
  }
  return null;
}
