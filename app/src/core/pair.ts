// The second critter (C1a: MC2, MC3; affinity itself is in others.ts): another critter coming into the room, what a pat on
// one means to the other, a second of company, and one critter coming to, nuzzling or swatting the other.

import { applyDriveChanges, driftDrive, fadePerTick } from './chemistry.ts';
import { CRITTER, closeTo, coolTo, otherOf, tickAffinity, warmTo } from './others.ts';
import { defaultGenome } from './genome.ts';
import { confirmPending, echoFor, forgetWord, meaningOf, pendingLive } from './language.ts';
import type { Critter, SimEvent, SimState } from './types.ts';
import { TICK_HZ } from './types.ts';
import { FEAR, LONELINESS, MAX_CRITTERS } from './base.ts';
import { forCritter, living, newborn, say } from './critters.ts';
import { clampRoom, livedSpan, upHigh, worldGenome } from './room.ts';
import { inSight } from './sight.ts';
import { wakeUp } from './sleep.ts';

/**
 * Another critter comes into the room (C1a, UI9): a newborn with no words, with the first one's genes, a little smaller
 * and with a different number of ear petals, so the two are told apart by shape (and a bluer coat besides). It arrives a
 * little way off from the first, facing it. Never more than two: a dead one's place can be taken, an empty room can't.
 */
export function addCritter(s: SimState, ev: SimEvent[] = []): Critter | null {
  const alive = living(s);
  if (alive.length === 0 || alive.length >= MAX_CRITTERS) return null;
  const dead = s.critters.find((c) => c.pet.dead);
  if (!dead && s.critters.length >= MAX_CRITTERS) return null;
  const id = dead ? dead.id : [0, 1, 2].find((n) => !s.critters.some((c) => c.id === n))!;
  const first = alive[0];
  // (The middle of the stretch it lives in: R1's new stretch has only the room's structure.)
  const middle = livedSpan(s) / 2;
  const x = clampRoom(s, first.pet.x + (first.pet.x <= middle ? 1 : -1) * NEWCOMER_APART);
  const me = newborn(id, worldGenome(s), x);
  // The newcomer is a stranger to the one that stayed: it forgets how much it liked a critter that died, and the word it
  // had for that one's name, which would now name this one.
  first.social.affinity = first.genome.social.affinityStart;
  for (const w of [...first.lang.words]) {
    const m = meaningOf(w);
    if (m && m.kind === 'noun' && m.index === CRITTER) forgetWord(first, w.text);
  }
  // Its look is the default genome's, or the blue small one, whichever the one that stayed is not: a replacement never
  // shrinks again, and the two coats never become one. (C1b replaces this look.)
  const base = defaultGenome().look;
  const stayedBlue = first.genome.look.body === BLUE_COAT;
  const look = me.genome.look;
  look.earPetals = first.genome.look.earPetals === 5 ? 3 : 5;
  look.size = stayedBlue ? base.size : base.size * 0.85;
  look.body = stayedBlue ? base.body : BLUE_COAT;
  look.spots = stayedBlue ? base.spots : '#5f87b8';
  me.pet.facing = first.pet.x >= x ? 1 : -1;
  me.brain.redecideAt = s.tick;
  if (dead) s.critters[s.critters.indexOf(dead)] = me;
  else s.critters.push(me);
  s.critters.sort((a, b) => a.id - b.id);
  ev.push({ type: 'arrived', tick: s.tick, who: me.id });
  return me;
}

/** The blue coat of the second, smaller critter. */
const BLUE_COAT = '#8fb8e8';

/** How far from the first critter a new one arrives: close enough to notice it, a little over its close range. */
const NEWCOMER_APART = 25;

/**
 * It saw the player pat the other critter (C1a, MC2). If it was taking the tap on the other as "this is about it" and
 * a word is on its mind for it, the pat is a "yes" to it as well: that word is the other's name, in one go. Nothing
 * else: the pat itself is the other's.
 */
export function sawPatted(s: SimState, me: Critter, other: Critter, ev: SimEvent[]): void {
  if (!pendingLive(s, me) || me.lang.pending.guessing || !(me.brain.pointed[CRITTER] > 0) || !inSight(s, me, other.pet.x)) return;
  const confirmed = confirmPending(s, me, ev);
  say(s, me, echoFor(confirmed), ev);
}

/**
 * A second of company, by tenths: close to the other critter its affinity rises, apart it fades. Close to one it hardly
 * knows (affinity under `strangerBelow`) it gets a little scared, the less it knows it the more, up to `strangerFearMax`;
 * close to one it likes, its loneliness builds up slower (`closeEasesLoneliness` of the build-up, at full affinity).
 * Both quietly, the way a drift is: being near the other is not something it did. Alone in the room, nothing happens.
 */
export function tickSocial(s: SimState, me: Critter, _ev: SimEvent[]): void {
  const other = otherOf(s, me);
  if (!other) return;
  const g = me.genome.social;
  const close = closeTo(me, other);
  tickAffinity(me, close, fadePerTick(g.apartHalfLifeSec), TICK_HZ);
  if (!close) return;
  const a = me.social.affinity;
  if (a < g.strangerBelow && !me.pet.asleep && me.chem.drives[FEAR] < g.strangerFearMax) {
    const rise = (g.strangerFearPerSec * (1 - a / g.strangerBelow)) / TICK_HZ;
    driftDrive(me, FEAR, Math.min(rise, g.strangerFearMax - me.chem.drives[FEAR]));
  }
  const buildUp = me.genome.chem.drives.loneliness.driftPerSec / TICK_HZ;
  if (buildUp > 0 && a > 0) driftDrive(me, LONELINESS, -buildUp * g.closeEasesLoneliness * a);
}

/**
 * It came to the other critter, nuzzled it, or swatted or nipped it (the class's affordances, world.ts: what it feels
 * itself is applied there). A meeting or a nuzzle warms each to the other; a nuzzle is company for the other too. A swat
 * shoves the other away, hurts and frightens it, wakes it, and it likes the one that did it less.
 */
export function touchOther(s: SimState, me: Critter, other: Critter, how: 'meet' | 'nuzzle' | 'swat', away: number, ev: SimEvent[]): void {
  const g = other.genome.social;
  if (how !== 'swat') {
    warmTo(me, me.genome.social.meetRise);
    warmTo(other, g.meetRise);
    if (how === 'nuzzle') {
      forCritter(other, ev, () => {
        applyDriveChanges(s, other, { loneliness: -g.nuzzleRelief }, 1, 'nuzzled by the other critter', ev, { loneliness: g.comfortAbove });
      });
    }
    return;
  }
  coolTo(other, g.hitDrop);
  forCritter(other, ev, () => {
    if (!upHigh(other)) other.pet.x = clampRoom(s, other.pet.x + away * me.genome.social.swatShove);
    applyDriveChanges(s, other, { pain: g.swatHurt, fear: g.swatScare }, 1, 'swatted by the other critter', ev);
    if (other.pet.asleep) wakeUp(s, other, ev, 'other');
  });
}
