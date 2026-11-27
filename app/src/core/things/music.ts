// The jambox (twelfth pass): pressing it, its clock and the minute log of how much it played, and how every critter hears
// the music.

import { apart } from '../place.ts';
import { applyDriveChanges } from '../chemistry.ts';
import { nearRangeOf, nearbyChanges } from '../overrides.ts';
import type { Critter, SimEvent, SimState, WorldObject } from '../types.ts';
import { TICK_HZ } from '../types.ts';
import { FEAR, JAM_MINUTES, secToTicks } from '../base.ts';
import { eachLiving } from '../critters.ts';
import { livedSpan, roomWidth, setState, upHigh, worldGenome } from '../room.ts';
import { catchEye, inEarshot } from '../sight.ts';
import { blameThing } from '../caution.ts';
import { frightWakes, wakeUp } from '../sleep.ts';

/** Seconds the jambox has played in the last ten minutes. */
export function musicPlayedSec(s: SimState): number {
  return s.jam.log.reduce((a, b) => a + b, 0);
}

/** Has it had too much music lately? Then more of it bores and upsets it instead (Rob, 11/20). */
export function tooMuchMusic(s: SimState): boolean {
  return musicPlayedSec(s) > worldGenome(s).world.jamTooMuchSec;
}

/**
 * The jambox is pressed (by the player, or the pet pushes or hits it): it plays for a minute, or, while it plays, turns
 * off (Rob, 11/20: on/off, not "start again"). Turning it off catches no eye. The overuse log has only what it played.
 */
export function pressJambox(s: SimState, o: WorldObject, by: 'you' | 'it', ev: SimEvent[]): void {
  const w = worldGenome(s).world;
  if (o.state === 'playing') {
    setState(o, 'off');
    s.jam.until = -1;
    ev.push({ type: 'music', tick: s.tick, on: false, by });
    return;
  }
  setState(o, 'playing');
  s.jam.until = s.tick + secToTicks(w.jamSec);
  catchEye(s, o, w.musicCatch);
  ev.push({ type: 'music', tick: s.tick, on: true, by });
  // Music coming on within earshot wakes it (thirteenth pass, Rob; earshot is its sight, the music's own range).
  eachLiving(s, ev, (me) => {
    if (me.pet.asleep && inEarshot(s, me, o)) wakeUp(s, me, ev, by === 'it' ? 'other' : 'you');
  });
}

/** The jambox's clock: the minute log moves on, and the music stops when its time is up. Returns the jambox if it plays. */
function tickJambox(s: SimState, ev: SimEvent[]): WorldObject | null {
  const minute = Math.floor(s.tick / (60 * TICK_HZ));
  if (minute !== s.jam.minute) {
    const shift = Math.min(JAM_MINUTES, Math.max(0, minute - s.jam.minute));
    for (let i = 0; i < shift; i++) {
      s.jam.log.pop();
      s.jam.log.unshift(0);
    }
    s.jam.minute = minute;
  }
  const box = s.objects.find((o) => o.kind === 'jambox');
  if (!box || box.state !== 'playing') return null;
  if (!box.present || s.tick >= s.jam.until) {
    setState(box, 'off');
    s.jam.until = -1;
    ev.push({ type: 'music', tick: s.tick, on: false, by: 'itself' });
    return null;
  }
  s.jam.log[0] += 1 / TICK_HZ;
  return box;
}

/** The music plays on (or stops), and every critter hears it. */
export function tickMusic(s: SimState, ev: SimEvent[]): void {
  const box = tickJambox(s, ev);
  if (box) eachLiving(s, ev, (me) => hearMusic(s, me, box, ev));
}

/**
 * While the jambox plays: how good it is depends on how far away the pet is. Right up close it is too loud (fear, and
 * none of the good); a little way off it is at its best; farther, less; out of sight, nothing. Played too much lately,
 * it bores and upsets it instead.
 */
function hearMusic(s: SimState, me: Critter, box: WorldObject, ev: SimEvent[]): void {
  if (me.pet.dead || !inEarshot(s, me, box)) return;
  const w = me.genome.world;
  const reach = me.genome.body.reach;
  const d = apart(box, me.pet);
  if (d <= reach && !upHigh(me)) {
    const fear = me.chem.drives[FEAR];
    blameThing(me, box.id);
    applyDriveChanges(s, me, nearbyChanges('musicClose', { fear: w.jamLoudFearPerSec }), 1 / TICK_HZ, 'the music, too loud', ev);
    frightWakes(me, me.chem.drives[FEAR] - fear);
    return;
  }
  // (Reckoned on the stretch it lives in, as before R1 widened the room.)
  // (Up high it hears from the whole room, as it sees the whole room: R1 review, 11/21.)
  const edge = upHigh(me) ? roomWidth(s) : me.genome.brain.sightShare * livedSpan(s);
  const near = nearRangeOf('jambox', w.jamNearRange);
  const share = d <= near ? 1 : edge > near ? Math.max(0, 1 - (d - near) / (edge - near)) : 0;
  if (share <= 0) return;
  if (tooMuchMusic(s)) {
    applyDriveChanges(s, me, nearbyChanges('musicMuch', { boredom: w.jamBoredPerSec, distress: w.jamUpsetPerSec }), share / TICK_HZ, 'the music, again', ev);
  } else {
    applyDriveChanges(s, me, nearbyChanges('musicFar', { tiredness: -w.jamTiredPerSec, boredom: -w.jamBoredPerSec, distress: -w.jamUpsetPerSec }), share / TICK_HZ, 'the music', ev);
  }
}
