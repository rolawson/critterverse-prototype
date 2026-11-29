// Catching a feeling, comforting, and bringing food (C3b, Rob 11/28: research/c3-others.md, "Rob's answers" 2 and 3).
//
// Catching ("a little"). At a moment it reads the other's face (faces.ts: at most once per face every `faces.everySec`,
// while it is awake and the other is in sight and within hearing):
// - read as scared, its own fear rises by `faces.catchShare` times the other's fear;
// - read as upset (or angry), sore, lonely or hungry (or their low states), its own upset rises by `catchShare` times the
//   other's strongest feeling (hungry is HQ's call, so that feeding can be learned);
// - never past `faces.catchCap`: at or past it already, nothing happens;
// - read as content, its upset eases by `faces.contentEase`.
// The rises go through the body's one path (chemistry.ts), so the harm dial applies and they teach as any rise does. What
// it caught of each feeling is kept (`social.caught`), never more than it now feels.
//
// Comforting and giving are ordinary choices, never scripted: a face it reads as needing it catches its eye (on the
// other's body, as a cry does), and what pays is what it caught, eased by the nuzzle or the gift itself, so the brain
// credits that action with it as it credits a thing's effects (NP). A nuzzle of one it reads as sore, scared, upset or
// lonely soothes it like half a pat (BT's soothing, commands.ts). Food it holds, not very hungry itself, it can take to
// the other ('drop' while it looks at the other: it walks over and puts it down within the other's reach, since a critter
// can't eat what the other holds, MC3a). The one helped likes the helper more, like a meeting (LK).
//
// With one critter nothing here runs; with `faces.help` 0 nothing here runs either.

import { applyDriveChanges, reduceDrive } from './chemistry.ts';
import { COMFORTED_BY_OTHER, soothedByOther } from './commands.ts';
import { DISTRESS, FEAR, HUNGER, LONELINESS, PAIN, secToTicks } from './base.ts';
import { forCritter } from './critters.ts';
import { CONTENT, readFace } from './faces.ts';
import type { Face } from './faces.ts';
import { faceOf } from './faces.ts';
import { otherOf, critterOfBody, warmTo } from './others.ts';
import { toward } from './place.ts';
import { putOnFloor, stopRolling } from './room.ts';
import { DRIVES } from './types.ts';
import type { Critter, KindName, SimEvent, SimState, WorldObject } from './types.ts';
import type { Affordance } from './world.ts';
import { FLOOR, affordanceFor as affordanceFrom } from './world.ts';

/** The notes its feelings change under (uses.ts and balance.ts know them). */
export const CAUGHT_FRIGHT = "caught the other critter's fright";
export const CAUGHT_UPSET = "caught the other critter's upset";
export const EASED_BY_CONTENT = "eased by the other critter's content face";
export const EASED_BY_COMFORTING = 'comforting the other critter eased what it caught';
export const EASED_BY_GIVING = 'giving the other critter food eased what it caught';
export { COMFORTED_BY_OTHER };

/** Readings whose face catches its upset: upset (and angry), sore, lonely, hungry. */
const UPSETTING: readonly number[] = [DISTRESS, PAIN, LONELINESS, HUNGER];
/** Readings that need comforting: sore, scared, upset, lonely. */
const NEEDS_COMFORT: readonly number[] = [PAIN, FEAR, DISTRESS, LONELINESS];

const helpOn = (me: Critter): boolean => me.genome.faces.help > 0;

/** What it has caught of each feeling, kept no higher than it now feels (a caught feeling that faded is gone). */
export function caughtOf(me: Critter): number[] {
  const c = (me.social.caught ??= new Array<number>(DRIVES.length).fill(0));
  for (let d = 0; d < DRIVES.length; d++) c[d] = Math.max(0, Math.min(c[d], me.chem.drives[d]));
  return c;
}

/** Its feeling `d` rises a little from what it read, never past `catchCap`; what landed is kept as caught. */
function catchUp(s: SimState, me: Critter, d: number, otherLevel: number, note: string, ev: SimEvent[]): void {
  const g = me.genome.faces;
  const level = me.chem.drives[d];
  if (level >= g.catchCap) return;
  const amount = Math.min(g.catchShare * otherLevel, g.catchCap - level);
  if (!(amount > 0)) return;
  forCritter(me, ev, () => applyDriveChanges(s, me, { [DRIVES[d]]: amount }, 1, note, ev));
  caughtOf(me)[d] += me.chem.drives[d] - level;
}

/**
 * A moment it reads the other's face (faces.ts calls this once per moment). It catches a little of the feeling it reads,
 * or is eased by a content face; a face that needs it catches its eye.
 */
export function readMoment(s: SimState, me: Critter, other: Critter, face: Face, ev: SimEvent[]): void {
  if (!helpOn(me)) return;
  const r = readFace(me, face);
  if (r < 0) return;
  caughtOf(me);
  if (r === FEAR) catchUp(s, me, FEAR, other.chem.drives[FEAR], CAUGHT_FRIGHT, ev);
  else if (UPSETTING.includes(r)) catchUp(s, me, DISTRESS, Math.max(...other.chem.drives), CAUGHT_UPSET, ev);
  else if (r === CONTENT) forCritter(me, ev, () => applyDriveChanges(s, me, { distress: -me.genome.faces.contentEase }, 1, EASED_BY_CONTENT, ev));
  if (NEEDS_COMFORT.includes(r) || r === HUNGER) me.social.faceCaughtAt = s.tick;
}

/** The pull a face that needs it puts on the other's body, and since when (`bodyOf`): none unless it read one. */
export function faceCatch(seenBy: Critter | undefined): { at: number; pull: number } | null {
  if (!seenBy || !helpOn(seenBy)) return null;
  const at = seenBy.social.faceCaughtAt ?? -1;
  return at >= 0 ? { at, pull: seenBy.genome.faces.helpCatch } : null;
}

/** Does it read the other's face now as needing comfort (sore, scared, upset or angry, lonely, or their low states)? */
export function readsAsNeedingComfort(s: SimState, me: Critter, other: Critter): boolean {
  if (!helpOn(me)) return false;
  return NEEDS_COMFORT.includes(readFace(me, faceOf(s, other)));
}

/** It eases all it caught, by what it caught: the reward of helping, landing in the go that helped. Returns the relief. */
function easeCaught(s: SimState, me: Critter, note: string, ev: SimEvent[]): number {
  const c = caughtOf(me);
  let relief = 0;
  for (let d = 0; d < DRIVES.length; d++) {
    if (!(c[d] > 0)) continue;
    const before = me.chem.drives[d];
    reduceDrive(s, me, d, c[d], note, ev);
    relief += before - me.chem.drives[d];
    c[d] = 0;
  }
  return relief;
}

/** The food it holds, if it is food (eating it eases hunger) and a gift can be made of it now. */
function heldFood(s: SimState, me: Critter): WorldObject | null {
  if (me.pet.holding < 0) return null;
  const o = s.objects.find((x) => x.id === me.pet.holding && x.present);
  if (!o) return null;
  const eat = affordanceFrom(me.genome, 'eat', o, false);
  return eat && (eat.drives?.hunger ?? 0) < 0 ? o : null;
}

/**
 * Can it give the other the food it holds (C3b)? Holding food, its own hunger under `giveBelow`, both on the floor. Then
 * 'drop' while it looks at the other is a gift (things/affordance.ts); otherwise it is a plain put-down, as before.
 */
export function canGive(s: SimState, me: Critter, other: Critter | null): boolean {
  if (!helpOn(me) || !other || other.pet.dead) return false;
  if (me.chem.drives[HUNGER] >= me.genome.faces.giveBelow) return false;
  if (me.pet.perch !== FLOOR || other.pet.perch !== FLOOR) return false;
  return !!heldFood(s, me);
}

/** The affordance of a gift: 'drop' on the other critter's body. It walks over first (action.ts). */
export const GIVE: Affordance = { physical: 'give', note: 'brought the other critter food' };

/**
 * An action on the other critter's body lands (effects.ts, before it works out what the action paid): a nuzzle that
 * comforts, or a gift. The helper's caught feelings ease here, so the go is credited with it. Returns the relief, and how
 * it helped, for the effect's event.
 */
export function helpLands(s: SimState, me: Critter, obj: WorldObject | null, aff: Affordance, ev: SimEvent[]): { relief: number; helped?: 'comfort' | 'give'; kind?: KindName } {
  const other = critterOfBody(s, obj);
  if (!other || other === me || other.pet.dead || !helpOn(me)) return { relief: 0 };
  const g = me.genome;
  if (aff.physical === 'nuzzle' && readsAsNeedingComfort(s, me, other)) {
    forCritter(other, ev, () => soothedByOther(s, other, g.faces.comfortShare));
    // (LK: comforted, it likes the one that did it more, like a meeting.)
    warmTo(other, other.genome.social.meetRise);
    return { relief: easeCaught(s, me, EASED_BY_COMFORTING, ev), helped: 'comfort' };
  }
  if (aff.physical === 'give') {
    const food = heldFood(s, me);
    if (!food) return { relief: 0 };
    putDownFor(s, me, other, food, ev);
    me.social.gave = { id: food.id, at: s.tick };
    // (HQ, 11/28: a gift pays only for a face it reads as hungry, so food is learned as the answer to hunger, not to any
    // feeling it caught. Given to a face it doesn't read as hungry, it is still put down for the other, with no relief.)
    const forHunger = readFace(me, faceOf(s, other)) === HUNGER;
    return { relief: forHunger ? easeCaught(s, me, EASED_BY_GIVING, ev) : 0, helped: 'give', kind: food.kind };
  }
  return { relief: 0 };
}

/** It lets go of the food on the floor between them, within the other's reach. */
function putDownFor(s: SimState, me: Critter, other: Critter, food: WorldObject, ev: SimEvent[]): void {
  me.pet.holding = -1;
  stopRolling(food);
  food.on = FLOOR;
  const way = toward(other.pet, me.pet);
  const by = other.genome.body.reach / 2;
  putOnFloor(s, food, other.pet.x + way.x * by, other.pet.z === undefined ? undefined : other.pet.z + way.z * by);
  ev.push({ type: 'holding', tick: s.tick, kind: food.kind, held: false, given: true });
}

/**
 * It ate (effects.ts): if this was food the other put down for it within `giftSec`, it was fed. It likes the giver more,
 * like a meeting (LK), and the gift is counted (`fed`).
 */
export function ateGift(s: SimState, me: Critter, obj: WorldObject | null, ev: SimEvent[]): void {
  if (!obj) return;
  const giver = otherOf(s, me);
  const gave = giver?.social.gave;
  if (!giver || !gave || gave.id !== obj.id || s.tick - gave.at > secToTicks(giver.genome.faces.giftSec)) return;
  giver.social.gave = undefined;
  warmTo(me, me.genome.social.meetRise);
  ev.push({ type: 'fed', tick: s.tick, by: giver.id, kind: obj.kind });
}
