// Low states and death (twelfth pass): going into a low state and coming out, the death clock, sobbing, and the soup
// (medicine) bringing a low state nearer its end.

import { driftDrive } from './chemistry.ts';
import { inLow, lowMods, lowName } from './low.ts';
import type { Critter, SimEvent, SimState } from './types.ts';
import { DRIVES, TICK_HZ } from './types.ts';
import { letGo } from './movement.ts';
import { deathOf } from './overrides.ts';

/**
 * Each feeling has its own low state (stupor, languor, depression, anger, handicapped, trauma: see low.ts). It goes into
 * it while the feeling is high, and comes back out slowly once the feeling has eased; soup speeds that up. While it is
 * in one, some drives build up by themselves (a hungry pet gets tired, sore and upset). A feeling at its worst for long
 * enough kills it: the clock counts only while the game is in view, and runs back down while the feeling isn't at its
 * worst. The low state always comes first, so there is a warning.
 */
export function tickLow(s: SimState, me: Critter, ev: SimEvent[]): void {
  const g = me.genome.low;
  // (EM: the tuned death clock, if one is set, over the genome's: the level, and how long it takes.)
  const deathAt = deathOf('deathAt', g.deathAt);
  const deathAfterSec = deathOf('deathAfterSec', g.deathAfterSec);
  const pet = me.pet;
  const wasIll = pet.ill;
  const dt = 1 / TICK_HZ;
  for (let d = 0; d < DRIVES.length; d++) {
    const level = me.chem.drives[d];
    const was = pet.low[d] > 0;
    if (level > g.above) pet.low[d] = 1;
    else if (level < g.leaveBelow && pet.low[d] > 0) {
      const next = pet.low[d] - (g.recoverSec > 0 ? dt / g.recoverSec : 1);
      pet.low[d] = next > 1e-6 ? next : 0;
    }
    const now = pet.low[d] > 0;
    if (now !== was) ev.push({ type: 'low', tick: s.tick, drive: DRIVES[d], state: lowName(me, d), on: now });
    // The death clock.
    const clock = pet.deathClock[d];
    if (level >= deathAt) {
      if (s.seen) {
        if (clock === 0) ev.push({ type: 'dying', tick: s.tick, drive: DRIVES[d] });
        pet.deathClock[d] = clock + dt;
      }
    } else if (clock > 0) pet.deathClock[d] = Math.max(0, clock - dt * g.deathClockBack);
  }
  // What being low does to its other feelings (unpunished, like a drift).
  const mods = lowMods(me);
  for (let d = 0; d < DRIVES.length; d++) if (mods.drives[d] !== 0) driftDrive(me, d, mods.drives[d] * dt);
  pet.ill = pet.low.some((v) => v > 0);
  if (pet.ill !== wasIll) ev.push({ type: 'health', tick: s.tick, ill: pet.ill });
  // How much life is left: all of it, until a feeling sits at its worst.
  const worst = Math.max(...pet.deathClock);
  me.chem.health = deathAfterSec > 0 ? Math.max(0, 1 - worst / deathAfterSec) : 1;
  if (deathAfterSec > 0 && worst >= deathAfterSec) {
    pet.dead = true;
    pet.diedOf = pet.deathClock.indexOf(worst);
    pet.diedAt = s.tick;
    pet.asleep = false;
    pet.wakeAt = -1;
    if (pet.holding >= 0) letGo(s, me, ev);
    ev.push({ type: 'died', tick: s.tick, drive: DRIVES[pet.diedOf] });
    return;
  }
  // Lonely and low, it sobs now and then (a sound, not a word).
  const lonely = DRIVES.indexOf('loneliness');
  if (inLow(me, lonely) && !pet.asleep && g.sobEverySec > 0 && s.tick - Math.max(pet.lastSobAt, pet.lastSpokeAt) >= g.sobEverySec * TICK_HZ) {
    pet.lastSobAt = s.tick;
    pet.said = { text: 'sniff…', tick: s.tick };
    pet.lastSpokeAt = s.tick;
    ev.push({ type: 'sob', tick: s.tick });
  }
}

/**
 * Bring each low state it is in this much nearer its end (the soup is medicine). Only once the feeling has eased. A state
 * it ends says so, as one that runs out does (thirteenth pass: until then the log never said it was over).
 */
export function mend(s: SimState, me: Critter, amount: number, ev: SimEvent[]): void {
  for (let d = 0; d < DRIVES.length; d++) {
    if (!(me.pet.low[d] > 0) || me.chem.drives[d] > me.genome.low.above) continue;
    const next = me.pet.low[d] - amount;
    me.pet.low[d] = next > 1e-6 ? next : 0;
    if (me.pet.low[d] === 0) ev.push({ type: 'low', tick: s.tick, drive: DRIVES[d], state: lowName(me, d), on: false });
  }
}
