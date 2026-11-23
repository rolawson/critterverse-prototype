// Saves from before H2a (11/21): where food and drink come from now, filled in on load with no change to the save's
// version (H1 has version 16). In the full room the apple becomes the loaf (the same thing in the room, so a critter
// holding the apple holds the loaf, and its word for the apple is its word for the bread: both are 'food' to it); the
// bread box, the fountain and the ice box are put in like any new thing; the ice box goes up on the low shelf.

import type { KindName, SimState } from '../types.ts';
import { FLOOR, LOW_SHELF, ROOMS } from '../world.ts';
import { canGoInIcebox } from './icebox.ts';
import { setState, worldGenome } from '../room.ts';
import { notASave } from '../save.ts';
import { syncBreadBox } from './bread.ts';

/**
 * Before anything new is put in the room: the full room's apple becomes the loaf, whole (out if the apple was out; if it
 * was eaten and waiting to come back, no loaf is out), where the apple was (or, in a save spread out into the wider room,
 * where a new room has its loaf). What it came to expect of the apple it expects of the loaf. Then
 * the ice box's and the fountain's own numbers are checked. Returns whether an apple became a loaf.
 */
export function beforeNewThings(s: SimState, respread: boolean): boolean {
  let became = false;
  if (s.room === 'full' && !s.objects.some((o) => o.kind === 'bread')) {
    for (const o of s.objects) {
      if (o.kind !== 'food') continue;
      o.kind = 'bread';
      // (11/22: the loaf carries a temperature; the apple had none.)
      o.temp = 0.5;
      setState(o, 'whole');
      if (!o.present) o.returnsAt = -1;
      // (A save brought into the wider room has every thing at its new place: the loaf's is beside the bread box.)
      const home = ROOMS.full.things.find((r) => r.kind === 'bread');
      if (respread && home && s.critters.every((c) => c.pet.holding !== o.id)) {
        o.x = home.x;
        o.homeX = home.x;
        o.on = FLOOR;
        o.vx = 0;
      }
      became = true;
      for (const me of s.critters) {
        for (const key of Object.keys(me.pet.expects)) {
          if (!key.endsWith(' food')) continue;
          const to = `${key.slice(0, -' food'.length)} bread`;
          if (!me.pet.expects[to]) me.pet.expects[to] = me.pet.expects[key];
          delete me.pet.expects[key];
        }
        if (me.pet.letDown.kind === 'food') me.pet.letDown.kind = 'bread';
      }
    }
  }
  // (What is in the ice box: things of the room that can go in it, out of the room, in nobody's paws, each once, no more
  // than it holds, and only in a room that has an ice box.)
  if (s.icebox !== undefined) {
    const inside = s.icebox;
    const ok =
      Array.isArray(inside) &&
      inside.every((id) => Number.isInteger(id)) &&
      new Set(inside).size === inside.length &&
      inside.length <= worldGenome(s).world.iceboxHolds &&
      (inside.length === 0 || s.objects.some((o) => o.kind === 'icebox')) &&
      inside.every((id) => {
        const o = s.objects.find((t) => t.id === id);
        return !!o && canGoInIcebox(o.kind) && !o.present && o.returnsAt < 0 && s.critters.every((c) => c.pet.holding !== id);
      });
    if (!ok) notASave();
  }
  if (s.fountain !== undefined && !(s.fountain && typeof s.fountain === 'object' && typeof s.fountain.fillSec === 'number' && Number.isFinite(s.fountain.fillSec) && s.fountain.fillSec >= 0)) notASave();
  return became;
}

/**
 * After the new things are in: the ice box starts on the low shelf (where the room has one), and the box follows the loaf.
 * A save from before H1 gets the cauldron, and its soup bowl goes beside it, where a new room has the bowl: the cauldron
 * fills only a bowl within reach, and the old bowl, by where the apple was, never got refilled (H1/H2a review, 11/21).
 */
export function afterNewThings(s: SimState, added: readonly KindName[]): void {
  if (added.includes('cauldron')) {
    const home = ROOMS[s.room].things.find((r) => r.kind === 'soup');
    const bowl = s.objects.find((o) => o.kind === 'soup');
    // (Nobody holds it: a critter can't carry the bowl, and your hand is empty after a reload.)
    if (home && bowl) {
      bowl.x = home.x;
      bowl.homeX = home.x;
      bowl.on = FLOOR;
      bowl.vx = 0;
    }
  }
  if (added.includes('icebox') && s.structure) {
    const icebox = s.objects.find((o) => o.kind === 'icebox');
    if (icebox) {
      icebox.on = LOW_SHELF;
      icebox.x = s.structure.lowShelf;
      icebox.homeX = icebox.x;
    }
  }
  syncBreadBox(s);
}
