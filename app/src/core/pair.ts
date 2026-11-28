// The second critter (C1a: MC2, MC3; affinity itself is in others.ts): another critter coming into the room, what a pat on
// one means to the other, a second of company, and one critter coming to, nuzzling or swatting the other.

import { applyDriveChanges, driftDrive, fadePerTick } from './chemistry.ts';
import { COMPANY_GIVEN, companyOf, nuzzledChanges, strangerFearPerSec } from './overrides.ts';
import { blameThing } from './caution.ts';
import { BODY_ID, CRITTER, closeTo, coolTo, otherOf, tickAffinity, warmTo } from './others.ts';
import { hashSeed, lookApart } from './look.ts';
import { confirmPending, echoFor, forgetWord, meaningOf, pendingLive } from './language.ts';
import type { Critter, SimEvent, SimState } from './types.ts';
import { TICK_HZ } from './types.ts';
import { FEAR, MAX_CRITTERS } from './base.ts';
import { forCritter, living, newborn, say } from './critters.ts';
import { clampDepth, clampRoom, livedSpan, roomDepth, roomWidth, upHigh, worldGenome } from './room.ts';
import { inSight } from './sight.ts';
import { wakeUp } from './sleep.ts';
import { companyEases, tickAffinityRules } from './affinity.ts';
import { toward } from './place.ts';

/**
 * Another critter comes into the room (C1a, UI9): a newborn with no words, with the first one's genes and its own look
 * (a different ear shape and tail, a different pattern and a coat a clear step lighter or darker, C1b), so the two are told
 * apart by shape. It arrives a little way off from the first, facing it. Never more than two: a dead one's place can be taken, an empty room can't.
 */
export function addCritter(s: SimState, ev: SimEvent[] = []): Critter | null {
  const alive = living(s);
  if (alive.length === 0 || alive.length >= MAX_CRITTERS) return null;
  const dead = s.critters.find((c) => c.pet.dead);
  if (!dead && s.critters.length >= MAX_CRITTERS) return null;
  const id = dead ? dead.id : [0, 1, 2].find((n) => !s.critters.some((c) => c.id === n))!;
  const first = alive[0];
  // (The middle of the stretch it lives in: R1's new stretch has only the room's structure.)
  // (RR: of the room itself, in a room with depth, which is no wider than it sees; and the newcomer as deep in as the first.)
  const middle = roomDepth(s) > 0 ? roomWidth(s) / 2 : livedSpan(s) / 2;
  const x = clampRoom(s, first.pet.x + (first.pet.x <= middle ? 1 : -1) * NEWCOMER_APART);
  const me = newborn(id, worldGenome(s), x, s.tick, first.pet.z === undefined ? undefined : clampDepth(s, first.pet.z));
  // The newcomer is a stranger to the one that stayed: it forgets how much it liked a critter that died, and the word it
  // had for that one's name, which would now name this one.
  first.social.affinity = first.genome.social.affinityStart;
  for (const w of [...first.lang.words]) {
    const m = meaningOf(w);
    if (m && m.kind === 'noun' && m.index === CRITTER) forgetWord(first, w.text);
  }
  // Its look is the lab's genes, rolled from a hash of the run (read, never advanced) so it differs from the survivor's
  // in ear shape and tail, in pattern, and in lightness (LK3, C1b). A replacement is rolled the same way.
  me.genome.look = lookApart(first.genome.look, hashSeed(s.rng, s.tick, id));
  me.pet.facing = first.pet.x >= x ? 1 : -1;
  me.brain.redecideAt = s.tick;
  if (dead) s.critters[s.critters.indexOf(dead)] = me;
  else s.critters.push(me);
  s.critters.sort((a, b) => a.id - b.id);
  ev.push({ type: 'arrived', tick: s.tick, who: me.id });
  return me;
}

/** How far from the first critter a new one arrives: close enough to notice it, a little over its close range. */
const NEWCOMER_APART = 25;

/**
 * It saw the player pat the other critter (C1a, MC2). If it was taking the tap on the other as "this is about it" and
 * a word is on its mind for it, the pat is a "yes" to it as well: that word is the other's name, in one go. Nothing
 * else: the pat itself is the other's.
 */
export function sawPatted(s: SimState, me: Critter, other: Critter, ev: SimEvent[]): void {
  if (!pendingLive(s, me) || me.lang.pending.guessing || !(me.brain.pointed[CRITTER] > 0) || !inSight(s, me, other.pet)) return;
  const confirmed = confirmPending(s, me, ev);
  say(s, me, echoFor(confirmed), ev);
}

/**
 * How much of its loneliness's own build-up lands this tick (EM, Rob 11/27: "if critters are interacting with each other,
 * loneliness should not be rising at all"). Close to the other critter, liked or not, none of it does: 0 at the game's own
 * setting, 1 when it isn't close or alone. `Company|buildUpCancelled` is the share that is cancelled (1 the game's own,
 * 0 means company doesn't slow it). sim.ts hands it to `tickChemistry`, which skips that much of the build-up, so the
 * feeling stays exactly where it was (at any harm dial) unless something else acts on it: pats, a voice, a visit still ease it.
 */
export function buildUpShare(s: SimState, me: Critter): number {
  const other = otherOf(s, me);
  if (!other || !closeTo(me, other)) return 1;
  // (LK: company wears thin. For a while none builds up close by; then, over as long again, more and more does.)
  return 1 - companyOf('buildUpCancelled', COMPANY_GIVEN.buildUpCancelled) * companyEases(me);
}

/**
 * A second of company, by tenths: close to the other critter its affinity rises, apart it fades. Close to one it hardly
 * knows (affinity under `strangerBelow`) it gets a little scared, the less it knows it the more, up to `strangerFearMax`.
 * Quietly, the way a drift is: being near the other is not something it did. Alone in the room, nothing happens. (Its
 * loneliness not building up close by is `buildUpShare`, above.)
 */
export function tickSocial(s: SimState, me: Critter, _ev: SimEvent[]): void {
  const other = otherOf(s, me);
  if (!other) return;
  const g = me.genome.social;
  const close = closeTo(me, other);
  tickAffinity(me, close, fadePerTick(g.apartHalfLifeSec), TICK_HZ);
  // (LK: company wearing thin, side by side, the other's moving, walking away, bodies apart.)
  tickAffinityRules(s, me, other, _ev);
  if (!close) return;
  const a = me.social.affinity;
  const fearMax = companyOf('strangerFearMax', g.strangerFearMax);
  if (a < g.strangerBelow && !me.pet.asleep && me.chem.drives[FEAR] < fearMax) {
    const rise = (strangerFearPerSec(g.strangerFearPerSec) * (1 - a / g.strangerBelow)) / TICK_HZ;
    driftDrive(me, FEAR, Math.min(rise, fearMax - me.chem.drives[FEAR]));
  }
}

/**
 * It came to the other critter, nuzzled it, or swatted or nipped it (the class's affordances, world.ts: what it feels
 * itself is applied there). A meeting or a nuzzle warms each to the other; a nuzzle is company for the other too. A swat
 * shoves the other away, hurts and frightens it, wakes it, and it likes the one that did it less.
 */
export function touchOther(s: SimState, me: Critter, other: Critter, how: 'meet' | 'nuzzle' | 'swat' | 'shove', away: number, ev: SimEvent[]): void {
  const g = other.genome.social;
  if (how === 'shove') {
    // (LK: one it doesn't like, pushed away in a foul mood: shoved, woken, liking it less. No hurt.)
    coolTo(other, g.pushDrop);
    forCritter(other, ev, () => {
      if (!upHigh(other)) {
        const way = toward(me.pet, other.pet);
        other.pet.x = clampRoom(s, other.pet.x + way.x * me.genome.social.pushShove);
        if (other.pet.z !== undefined && roomDepth(s) > 0) other.pet.z = clampDepth(s, other.pet.z + way.z * me.genome.social.pushShove);
      }
      if (other.pet.asleep) wakeUp(s, other, ev, 'other');
    });
    return;
  }
  if (how !== 'swat') {
    // (LK: coming to it is a small good moment, `comeRise`; a nuzzle, either way, `meetRise`.)
    warmTo(me, how === 'meet' ? me.genome.social.comeRise : me.genome.social.meetRise);
    warmTo(other, how === 'meet' ? g.comeRise : g.meetRise);
    if (how === 'nuzzle') {
      forCritter(other, ev, () => {
        applyDriveChanges(s, other, nuzzledChanges({ loneliness: -g.nuzzleRelief }), 1, 'nuzzled by the other critter', ev, { loneliness: g.comfortAbove });
      });
    }
    return;
  }
  coolTo(other, g.hitDrop);
  forCritter(other, ev, () => {
    if (!upHigh(other)) other.pet.x = clampRoom(s, other.pet.x + away * me.genome.social.swatShove);
    blameThing(other, BODY_ID + me.id);
    applyDriveChanges(s, other, { pain: g.swatHurt, fear: g.swatScare }, 1, 'swatted by the other critter', ev);
    if (other.pet.asleep) wakeUp(s, other, ev, 'other');
  });
}
