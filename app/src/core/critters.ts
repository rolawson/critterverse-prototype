// The critters in the room (C1a): a newborn, which are alive, which is selected, doing something for each critter and
// marking the events as its own, and what one critter does to say something or think again.

import { ATT, DEC, applyInstincts, newTract } from './brain.ts';
import type { Genome } from './genome.ts';
import type { Critter, SimEvent, SimState, WorldObject } from './types.ts';
import { BODY_FEELS, CLASSES, DRIVES, TICK_HZ, TRAITS, VERBS, WHO, YELPS } from './types.ts';
import { zeros } from './base.ts';
import { noCaution } from './caution.ts';

/** A newborn critter with these genes, at x (RR: and `z` deep, in a room with depth): no words, nothing learned but its instincts. */
export function newborn(id: number, genome: Genome, x: number, born = 0, z?: number): Critter {
  // Copy the genome so the critter owns its own, and so it is plain data like everything else.
  const g = JSON.parse(JSON.stringify(genome)) as Genome;
  const attention = newTract(ATT.size, CLASSES.length);
  const decision = newTract(DEC.size, VERBS.length);
  applyInstincts(g, attention, decision);
  return {
    id,
    born,
    genome: g,
    chem: {
      drives: DRIVES.map((d) => g.chem.drives[d].start),
      reward: 0,
      punishment: 0,
      yuck: 0,
      fallLesson: 0,
      health: 1,
    },
    brain: {
      attention,
      decision,
      attentionFatigue: zeros(CLASSES.length),
      actionFatigue: zeros(VERBS.length),
      heardNoun: zeros(CLASSES.length),
      heardVerb: zeros(VERBS.length),
      pointed: zeros(CLASSES.length),
      drawn: 0,
      shown: zeros(CLASSES.length),
      called: 0,
      selected: 0,
      tried: zeros(VERBS.length),
      attentionScores: zeros(CLASSES.length),
      actionScores: zeros(VERBS.length),
      redecideAt: 0,
    },
    lang: {
      words: [],
      nounTrace: zeros(CLASSES.length),
      verbTrace: zeros(VERBS.length),
      yelpTrace: zeros(YELPS.length),
      listening: {
        tick: -1,
        noun: zeros(CLASSES.length),
        verb: zeros(VERBS.length),
        who: zeros(WHO.length),
        feel: zeros(DRIVES.length),
        yelp: zeros(YELPS.length),
        trait: zeros(TRAITS.length),
        body: zeros(BODY_FEELS.length),
      },
      pending: { texts: [], since: -1, until: -1, guessing: false, holdUntil: -1 },
      lastKnown: { texts: [], tick: -1 },
      actedOn: { texts: [], tick: -1, action: 0, cls: -1 },
      aim: { at: -1, cls: -1, amount: 0 },
    },
    pet: {
      x,
      ...(z !== undefined ? { z } : {}),
      facing: 1,
      attention: -1,
      action: 0,
      previousAction: 0,
      phase: 'act',
      phaseTicks: 0,
      effectDone: true,
      target: -1,
      prompted: false,
      actionStartedAt: 0,
      said: { text: '', tick: -1 },
      lastSpokeAt: -1,
      lastPattedAt: -1,
      lastScoldedAt: -1,
      calledAt: -1,
      ill: false,
      low: zeros(DRIVES.length),
      deathClock: zeros(DRIVES.length),
      dead: false,
      diedOf: -1,
      diedAt: -1,
      lastSobAt: -1,
      used: {},
      lastYelp: { kind: -1, tick: -1 },
      yelpReadyAt: 0,
      lastFeltAt: -1,
      handFed: false,
      startled: false,
      holding: -1,
      asleep: false,
      wakeAt: -1,
      perch: -1,
      up: 0,
      ladder: 0,
      edgeScare: 0,
      caution: noCaution(),
      jolt: [0, 0],
      rose: 0,
      blame: { thing: -1, place: -1 },
      actedOnThing: { id: -1, tick: -1 },
      // (H1: born neither hot nor cold.)
      temp: 0.5,
      fever: 0,
      feverWarmth: 0,
      squeaksHeard: 0,
      squeakAt: -1,
      patsAsleep: [],
      cureUntil: -1,
      cureDrives: zeros(DRIVES.length),
      plantCureUntil: -1,
      expects: {},
      letDown: { kind: '', drive: -1, until: -1 },
      unpaid: {},
      judged: { verb: -1, cls: -1, at: -1 },
      tiltUntil: -1,
      // (11/22: the teaching report. No command yet.)
      told: { verb: -1, at: -1 },
      obeyed: [],
    },
    social: { affinity: g.social.affinityStart },
  };
}

export function say(s: SimState, me: Critter, text: string, ev: SimEvent[], to?: number): void {
  if (!text) return;
  me.pet.said = { text, tick: s.tick };
  me.pet.lastSpokeAt = s.tick;
  ev.push(to === undefined ? { type: 'said', tick: s.tick, text } : { type: 'said', tick: s.tick, text, to });
}

export function scheduleRedecide(s: SimState, me: Critter, delaySec: number): void {
  const at = s.tick + Math.round(delaySec * TICK_HZ);
  if (me.brain.redecideAt < 0 || at < me.brain.redecideAt) me.brain.redecideAt = at;
}

/** The critters still alive, first to last. */
export function living(s: SimState): Critter[] {
  return s.critters.filter((me) => !me.pet.dead);
}

/** Does the other critter hold this thing? Two critters never hold the same one (a save like that is refused). */
export function heldByOther(s: SimState, me: Critter, o: WorldObject): boolean {
  return s.critters.some((c) => c !== me && c.pet.holding === o.id);
}

/** The critter with this id, if it is in the room. */
export function critterById(s: SimState, id: number): Critter | undefined {
  return s.critters.find((me) => me.id === id);
}

/** The selected critter: the one a pat or a scolding goes to (MC9). One always is. */
export function selectedCritter(s: SimState): Critter {
  return critterById(s, s.selected) ?? s.critters[0];
}

/** The critter a command is for: the one it names, or else the selected one. */
export function targetOf(s: SimState, who: number | undefined): Critter {
  return (typeof who === 'number' ? critterById(s, who) : undefined) ?? selectedCritter(s);
}

/** Say which critter the events pushed since `from` happened to, where they don't say already. */
export function tag(me: Critter, ev: SimEvent[], from: number): void {
  for (let i = from; i < ev.length; i++) if (ev[i].who === undefined) ev[i].who = me.id;
}

/** Do this for each critter still alive, in order, with what happens to each marked as its own. */
export function eachLiving(s: SimState, ev: SimEvent[], f: (me: Critter) => void): void {
  for (const me of s.critters) {
    if (me.pet.dead) continue;
    const from = ev.length;
    f(me);
    tag(me, ev, from);
  }
}

/** Do this for one critter (if it is alive), with what happens marked as its own. */
export function forCritter(me: Critter, ev: SimEvent[], f: () => void): void {
  if (me.pet.dead) return;
  const from = ev.length;
  f();
  tag(me, ev, from);
}
