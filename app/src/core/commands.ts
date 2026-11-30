// What the player does (C1a, MC9): words, a pat, a scolding, a tap, pointing, calling, feeding by hand, lighting and
// pressing things. `applyCommand` is the one door; the rest are what each command does to a critter or a thing.
// (Moving a thing, and holding one up, are in movement.ts.)

import { crackMelon } from './living/plants.ts';
import { floorFits, gardenCommand } from './living/actions.ts';
import { solidsAt } from './solids.ts';
import { driftDrive, injectPunishment, injectReward, raiseDrive, reduceDrive } from './chemistry.ts';
import { lowMods } from './low.ts';
import { CRITTER, otherOf } from './others.ts';
import { actionInFocus, aimedAtOther, aimedAtSelf, confirmPending, denyPending, echoFor, forgetWord, hear, pairScoldWord, pendingLive, sameScoldedAct, startListening, startsKnown } from './language.ts';
import type { Critter, Command, DriveName, SimEvent, SimState } from './types.ts';
import { CLASSES, DRIVES, TICK_HZ, VERBS } from './types.ts';
import { beginAction } from './action.ts';
import { COME, DELIGHTED, DISTRESS, EAT, FOOD, HURT, LONELINESS, SLEEP, WAIT, WAKE_UP, secToTicks } from './base.ts';
import { backCryWords, correctWord, cryWordsSaid, quietYelps } from './cries.ts';
import { eachLiving, forCritter, living, say, scheduleRedecide, selectedCritter, targetOf } from './critters.ts';
import { holdByHand, homeHere, letGo, movePiece, moveThing, takenFrom } from './movement.ts';
import { FLOOR, LADDER, MOVE_BUTTON, UNMOVABLE } from './world.ts';
import { handledByYou, letOut } from './living/animals.ts';
import { gongOf, moveGong, ringGong } from './things/gong.ts';
import { addCritter, sawPatted } from './pair.ts';
import { endCaution, toldOff } from './caution.ts';
import { clampRoom, objectOfClass, onSurfaceX, perchOf, putOnFloor, putOnSurface, roomDepth, setDepth, setState, solidsOf, worldGenome } from './room.ts';
import { COMES, dropGesture, noticed, rollGesture, wasSnap } from './gesture.ts';
import { catchEye, inSight } from './sight.ts';
import { patWhileAsleep, wordWhileAsleep } from './sleep.ts';
import { squeak } from './things/doll.ts';
import { switchLamp } from './things/light.ts';
import { pressJambox } from './things/music.ts';
import { toggleTorch } from './things/fire.ts';
import { putOutLantern } from './things/lantern.ts';
import { pressBreadBox } from './things/bread.ts';
import { putInIcebox, switchIcebox, takeFromIcebox } from './things/icebox.ts';
import { switchFan } from './things/fan.ts';
import { setNight } from './night.ts';
import { pull } from './things/tea.ts';
import { tempOf, youChanges } from './overrides.ts';
import type { DriveChanges } from './world.ts';

/**
 * What the player did, for every critter it reaches (C1a, MC9): every critter hears words, and anything done to the room
 * (a thing moved, lit, squeezed) reaches every critter whose own senses catch it. A pat, a scolding, a tap, "Name it" and
 * feeding by hand go to one: the one the command names, or the selected one. So do your gestures (TU, Rob 11/23: "tuned
 * to the last one tapped"): pointing, holding a thing up, Snap and Wag. And only the selected one acts on your words
 * (`forIt`); the other overhears them.
 */
export function applyCommand(s: SimState, c: Command, ev: SimEvent[]): void {
  switch (c.type) {
    case 'listen':
      eachLiving(s, ev, (me) => startListening(s, me));
      break;
    case 'say':
      if (typeof c.text !== 'string') break;
      eachLiving(s, ev, (me) => heardSaid(s, me, c.text, ev));
      break;
    case 'pat': {
      const me = targetOf(s, c.who);
      forCritter(me, ev, () => patted(s, me, ev));
      if (!me.pet.dead) for (const other of living(s)) if (other !== me) forCritter(other, ev, () => sawPatted(s, other, me, ev));
      break;
    }
    case 'scold': {
      const me = targetOf(s, c.who);
      forCritter(me, ev, () => scolded(s, me, ev));
      break;
    }
    case 'point':
      forTuned(s, ev, (me) => pointedAt(s, me, c.cls, ev, 'tap'));
      break;
    case 'snap':
      forTuned(s, ev, (me) => snapped(s, me, c.cls, ev));
      break;
    case 'wag':
      forTuned(s, ev, (me) => wagged(s, me, c.cls, ev));
      break;
    case 'select': {
      const me = targetOf(s, c.who);
      if (me.pet.dead) break;
      s.selected = me.id;
      forCritter(me, ev, () => tapped(s, me));
      // The other one, if it can see it, takes the tap as a point at this critter: what you say next is its name (MC2).
      // (TU: for its ears only. It doesn't draw its eye, so it no longer comes over: decide.ts.)
      for (const other of living(s)) {
        if (other !== me && inSight(s, other, me.pet)) forCritter(other, ev, () => pointedAt(s, other, CRITTER, ev));
      }
      break;
    }
    case 'call': {
      const me = targetOf(s, c.who);
      forCritter(me, ev, () => called(s, me));
      break;
    }
    case 'feed': {
      const me = targetOf(s, c.who);
      forCritter(me, ev, () => handFeed(s, me, ev));
      break;
    }
    case 'unpoint':
      eachLiving(s, ev, (me) => unpointed(s, me));
      break;
    case 'seen':
      if (typeof c.on === 'boolean') s.seen = c.on;
      break;
    case 'hold':
      // (GF: the goldfish and the gate can't be lifted; a shuffle bug lifted curls up into a rock. GF step C: nor the pot,
      // the plant or the mound: they move by the Move button, `move`.)
      if (isUnmovable(s, c.id) || byMoveButton(s, c.id)) break;
      holdByHand(s, c.id, c.x, ev, c.z);
      if (s.youHold === c.id) handledByYou(s, s.objects.find((o) => o.id === c.id));
      break;
    case 'hand': {
      // The player's hand comes into the room (the pointer is over it), moves about in it, or leaves.
      const hand = s.objects.find((o) => o.kind === 'hand');
      if (!hand) break;
      if (c.x === null) {
        hand.present = false;
      } else if (typeof c.x === 'number' && Number.isFinite(c.x)) {
        hand.present = true;
        // (RR: anywhere over the floor, in a room with depth.)
        putOnFloor(s, hand, c.x, typeof c.z === 'number' && Number.isFinite(c.z) ? c.z : undefined);
        homeHere(hand);
        hand.vx = 0;
      }
      break;
    }
    case 'move':
      if (isUnmovable(s, c.id)) break;
      // (GF step C: the pot, the plant and the mound, only onto open floor, in one go.)
      if (byMoveButton(s, c.id)) {
        if (typeof c.z === 'number') moveHeavy(s, c.id, c.x, c.z, ev);
        break;
      }
      moveThing(s, c.id, c.x, c.onto, ev, c.z, c.vx, c.vz);
      handledByYou(s, s.objects.find((o) => o.id === c.id), true);
      // (HT slice 2: a whole sweet melon put down, from any height, cracks: living/plants.ts.)
      {
        const o = s.objects.find((t) => t.id === c.id);
        if (o?.kind === 'melon' && s.youHold !== o.id) crackMelon(s, o, 'put down');
      }
      break;
    case 'piece':
      movePiece(s, c.piece, c.x, ev, c.z);
      break;
    case 'toggle':
      toggleThing(s, c.id, ev);
      break;
    case 'forget': {
      const me = targetOf(s, c.who);
      if (typeof c.word === 'string') forgetWord(me, c.word);
      break;
    }
    case 'add':
      addCritter(s, ev);
      break;
    case 'icebox':
      // (H2a: you put a thing in the basket, or take one out. H3: the ice box, and each thing's own button takes it out.)
      if (Number.isInteger(c.id)) {
        if (c.put) putInIcebox(s, c.id, ev);
        // (GF step C: a shuffle bug taken out runs, and where it lands may be its patch.)
        else if (takeFromIcebox(s, c.id, ev)) letOut(s, s.objects.find((o) => o.id === c.id), true);
      }
      break;
    case 'pull':
      // (TE: you pull a leaf or the flower off the plant.)
      if (Number.isInteger(c.id)) pull(s, c.id, ev);
      break;
    // GA, GB: the Garden's actions (core/living/actions.ts).
    case 'pick':
    case 'water':
    case 'feedFish':
    case 'topUp':
    case 'plant':
    case 'pushMound':
    case 'basket':
    case 'pot':
    case 'gate':
    case 'moveBowl':
    case 'patBug':
      gardenCommand(s, c, ev);
      break;
    // GF step B: the gong (core/things/gong.ts).
    case 'ring': {
      const g = gongOf(s, typeof c.id === 'number' ? c.id : undefined);
      if (g) ringGong(s, g, 'you', ev);
      break;
    }
    case 'moveGong':
      if (typeof c.x === 'number' && typeof c.z === 'number') moveGong(s, c.x, c.z, ev);
      break;
    // HT slice 5: the sun-and-moon button (core/night.ts).
    case 'night':
      if (typeof c.on === 'boolean') setNight(s, c.on);
      break;
  }
}

/** A gesture reaches only the critter you are tuned to (TU): the selected one, if it is alive. */
function forTuned(s: SimState, ev: SimEvent[], act: (me: Critter) => void): void {
  const me = selectedCritter(s);
  if (me && !me.pet.dead) forCritter(me, ev, () => act(me));
}

/**
 * Is this said to it (TU)? Alone, always. With another in the room: if it starts with its own name; or if you are tuned
 * to it and it doesn't start with the other's. The other overhears. (Just after you tapped the other, a word it doesn't
 * know may be the other's name: it hears that in full, so it learns the name in one go, as before: MC2.)
 */
function forIt(s: SimState, me: Critter, text: string): boolean {
  const other = otherOf(s, me);
  if (!other || aimedAtSelf(me, text)) return true;
  if (aimedAtOther(me, text, CRITTER) || aimedAtSelf(other, text)) return false;
  if (selectedCritter(s) === me) return true;
  return me.brain.pointed[CRITTER] >= me.genome.lang.namingAbove && !startsKnown(me, text);
}

/**
 * What a pat, a scolding or your voice does to the feelings (EM: the numbers Rob can set, `youChanges`; at the game's own, the
 * genome's). The one feeling each is about goes through the body's reward or punishment, as it always did: loneliness eased
 * (a pat, your voice, `lead`), upset raised (a scolding). Every other feeling, and a sign the other way, is quiet, like a
 * drift. `answers` is how much it counts in a low state. Returns the reward or punishment released by the lead feeling.
 * (BT, the teaching floor: a quiet easing brings a feeling no lower than `chem.soothedFloor`, and does nothing below it.
 * Loneliness, the pat's own reward, is eased as it always was. An easing lands in full; a rise goes through the harm dial.)
 */
function applyYou(s: SimState, me: Critter, changes: DriveChanges, answers: number, source: string, lead: number = LONELINESS): number {
  let released = 0;
  const floor = me.genome.chem.soothedFloor;
  for (let d = 0; d < DRIVES.length; d++) {
    const v = changes[DRIVES[d] as DriveName];
    if (!v) continue;
    if (d === lead && lead === LONELINESS && v < 0) released += reduceDrive(s, me, d, -v * answers, source);
    else if (d === lead && lead === DISTRESS && v > 0) released += raiseDrive(s, me, d, v * answers, source);
    else if (v < 0 && d !== LONELINESS) {
      const room = me.chem.drives[d] - floor;
      if (room > 0) driftDrive(me, d, -Math.min(room, -v * answers));
    } else driftDrive(me, d, v * answers);
  }
  return released;
}

/**
 * Your voice is company, whoever the words were for (EM: its numbers are Rob's if he set them). Said to it, it is being
 * taught (BT, Rob 11/23): it soothes lonely, bored, tired, scared and upset, never sore. Overheard, only the company.
 */
function voiceCompany(s: SimState, me: Critter, toIt = false): void {
  const c = me.genome.chem;
  const base = toIt
    ? { loneliness: -c.voiceLonelinessRelief, boredom: -c.voiceBoredomRelief, tiredness: -c.voiceTirednessRelief, fear: -c.voiceFearRelief, distress: -c.voiceUpsetRelief }
    : { loneliness: -c.voiceLonelinessRelief };
  applyYou(s, me, youChanges('voice', base), 1, 'your voice');
}

/** It hears what the player said. */
function heardSaid(s: SimState, me: Critter, text: string, ev: SimEvent[]): void {
  const g = me.genome;
  // Words for the other critter ("mo eat", and Mo is the other; or, since TU, any, while you are tuned to the other): it
  // only overhears them (MC9). They still teach it, and your voice is still company.
  if (!forIt(s, me, text)) {
    hear(s, me, text, ev, true);
    voiceCompany(s, me);
    return;
  }
  // Its word for a cry ("good", "no"): a little of that feeling, and an answer to a word already on its mind, before it
  // hears the rest (pass 15). "jump good" doesn't answer "jump" from the same sentence.
  const answered = cryWordsSaid(s, me, text, ev);
  // "no candle" is not "go to the candle": the thing's name doesn't call it over (measured, the call drew it back to
  // the candle and it touched it more). The lesson is aimed at the thing anyway (tickAim).
  const notThat = me.lang.aim.at > s.tick ? me.lang.aim.cls : -1;
  const calledBefore = notThat >= 0 ? me.brain.heardNoun[notThat] : 0;
  const before = ev.length;
  // It hears the words first, then enjoys the company (so "lonely" is heard while it is still lonely).
  const asleep = me.pet.asleep;
  const loudest = hear(s, me, text, ev);
  if (notThat >= 0) me.brain.heardNoun[notThat] = calledBefore;
  voiceCompany(s, me, true);
  // Asleep, a command it knows (its name included) is a call to get up first: "Spot, eat!" wakes it, and the
  // command is still ringing when it is up.
  let stirOnly = false;
  if (asleep) {
    let call = 0;
    for (let v = 0; v < VERBS.length; v++) if (v !== SLEEP && v !== WAKE_UP) call = Math.max(call, me.brain.heardVerb[v]);
    if (call > me.brain.heardVerb[WAKE_UP]) me.brain.heardVerb[WAKE_UP] = call;
    // (BT, the 11/22 plan: any other word, "sleep" or one it doesn't know, only stirs it, so "sleep" can be taught while
    // it sleeps; a second inside `wordWakeWindowSec` wakes it, and it gets up: no thinking again over that.)
    if (!(me.brain.heardVerb[WAKE_UP] > 0)) {
      stirOnly = true;
      wordWhileAsleep(s, me, ev);
    }
  }
  const heardEvent = ev.slice(before).find((e) => e.type === 'heard');
  if (heardEvent && heardEvent.type === 'heard' && !me.pet.asleep) say(s, me, echoFor([...answered, ...heardEvent.words]), ev);
  // If any of it meant something, stop and think again. Asleep, a word it knows for something to do stirs it up.
  if (!stirOnly && (loudest >= g.lang.reactAbove || asleep)) scheduleRedecide(s, me, g.brain.reactionSec);
  // Torn about a word (pass 15): it holds still with its head tilted, and acts when that's over.
  if (me.pet.tiltUntil > s.tick) scheduleRedecide(s, me, (me.pet.tiltUntil - s.tick) / TICK_HZ);
}

/** What a pat does to the feelings: Rob's numbers if he set them, else the genome's (BT: no longer tiredness). */
export function patChanges(g: Critter['genome']): DriveChanges {
  const c = g.chem;
  return youChanges('pat', { loneliness: -c.patLonelinessRelief, tiredness: -c.patTirednessRelief, fear: -c.patFearRelief, distress: -c.patUpsetRelief, pain: -c.patSoreRelief, boredom: -c.patBoredomRelief });
}

/**
 * C3b: the other critter comforted it with a nuzzle: soothed like `share` of a pat (`faces.comfortShare`, half), the
 * feelings a pat soothes, down to `chem.soothedFloor` (BT). Returns the reward its eased loneliness released.
 */
export function soothedByOther(s: SimState, me: Critter, share: number): number {
  return applyYou(s, me, patChanges(me.genome), share, COMFORTED_BY_OTHER);
}
export const COMFORTED_BY_OTHER = 'comforted by the other critter';

/** The player pats it. */
function patted(s: SimState, me: Critter, ev: SimEvent[]): void {
  const g = me.genome;
  // A pat that answers a word ("yes, that") is not a surprise: it won't make the pet cry out.
  // The answer is worked out before the pat eases its loneliness, so "lonely" can still be confirmed.
  const answering = pendingLive(s, me);
  // (BT fixes, 11/28: the words this Pat answers. Said again straight after, they are the lesson going on, not its praise word.)
  me.lang.patAnswered = { texts: answering ? [...me.lang.pending.texts] : [], tick: s.tick };
  const confirmed = answering ? confirmPending(s, me, ev) : [];
  if (answering) quietYelps(s, me);
  // Mostly a drive reducer (company eases loneliness), plus a small reward that is always there so teaching feels
  // fair even when the pet isn't lonely. In some low states it counts for less (anger) or more (trauma).
  // Since the twelfth pass a pat also eases tiredness and fear. That part is quiet: no reward of its own, so a pat
  // teaches as strongly as before and a calm pat still doesn't make it squeal.
  const answers = lowMods(me).answers;
  // (EM: Rob's own numbers for what a pat does, over the genome's, each feeling he set or added: loneliness eased is the
  // reward and the rest is quiet, as it was. The game's own since BT, Rob 11/23: sore, lonely, bored, scared and upset, a
  // pat soothes; tired, no longer.)
  const fromDrive = applyYou(s, me, patChanges(g), answers, 'a pat');
  injectReward(me, g.chem.patRewardFloor * answers);
  me.pet.lastPattedAt = s.tick;
  // (CN: a pat ends its Caution.)
  endCaution(me);
  // (A pat backs its praise word, if it was said a moment ago: pass 15.)
  backCryWords(s, me, DELIGHTED);
  ev.push({ type: 'reward', tick: s.tick, amount: fromDrive + g.chem.patRewardFloor * answers, source: 'a pat' });
  if (answering) say(s, me, echoFor(confirmed), ev);
  // (One pat doesn't stir a sleeping pet: Rob, 11/20. It sleeps on, a little less tired. A few in quick succession
  // do wake it: thirteenth pass, Rob.)
  if (me.pet.asleep) patWhileAsleep(s, me, ev);
}

/** The player scolds it. */
function scolded(s: SimState, me: Critter, ev: SimEvent[]): void {
  const g = me.genome;
  if (pendingLive(s, me)) quietYelps(s, me);
  const answers = lowMods(me).answers;
  // (EM: Rob's own numbers for what a scolding does: upset raised is the punishment, the rest is quiet. BT, Rob 11/23: a
  // scold eases tired.)
  const fromDrive = applyYou(s, me, youChanges('scold', { distress: g.chem.scoldDistress, tiredness: -g.chem.scoldTirednessRelief }), answers, 'a scolding', DISTRESS);
  injectPunishment(me, g.chem.scoldPunishmentFloor * answers);
  me.pet.lastScoldedAt = s.tick;
  backCryWords(s, me, HURT);
  ev.push({ type: 'punishment', tick: s.tick, amount: fromDrive + g.chem.scoldPunishmentFloor * answers, source: 'a scolding' });
  // A word said just before the scolding counts toward its scold word (BT, "no": Rob 11/25), and is settled: it doesn't
  // go off guessing what it means. (It is "no, not that" to whatever else it was taken for.)
  const paired = pairScoldWord(s, me, ev);
  // If a word is still on its mind, the scolding also means "no, that's not what it means",
  // and it won't try the same thing again for a while. (BT: not the act a scolding has just opened the guess about.)
  if (pendingLive(s, me) && !sameScoldedAct(me)) denyPending(s, me);
  if ((paired.length > 0 || pendingLive(s, me)) && !sameScoldedAct(me)) me.brain.tried[actionInFocus(s, me)] += g.lang.triedStep;
  // (BT fixes: a word the scolding paired toward its scold word is about the scolding, not a word it carried out wrongly.)
  if (paired.length > 0) me.lang.actedOn.texts = me.lang.actedOn.texts.filter((t) => !paired.includes(t));
  // Right after it carried out a word it knows, the scolding is about the word too (pass 15).
  correctWord(s, me, ev);
  // A scolding stops it in its tracks.
  scheduleRedecide(s, me, g.brain.reactionSec);
}

/** The player tapped a thing in the room: for this critter, a point at it, if it can see it. */
function pointedAt(s: SimState, me: Critter, cls: number, ev: SimEvent[], how: 'tap' | 'snap' | 'name' = 'name'): void {
  const g = me.genome;
  // You can only point at something that is there, and (thirteenth pass, Rob) that it can see from where it is. A tap
  // on a thing out of its sight makes no point and takes back any earlier one; the page says it can't see that.
  const target = Number.isInteger(cls) && cls >= 0 && cls < CLASSES.length ? objectOfClass(s, me, cls) : null;
  if (target && !inSight(s, me, target)) {
    if (pendingLive(s, me) && !me.lang.pending.guessing) me.lang.pending.until = -1;
    me.brain.pointed.fill(0);
    ev.push({ type: 'unseen', tick: s.tick, kind: target.kind });
    return;
  }
  if (!target) return;
  // A click means this thing and nothing else. If a word was waiting for a "yes" about
  // something else, the player has moved on.
  if (pendingLive(s, me) && !me.lang.pending.guessing) me.lang.pending.until = -1;
  // What the gesture does to it, by how far it is from the thing (TP). The same gesture again straight away is the same
  // gesture: tapping over and over doesn't roll it again.
  // (A Snap after a tap is a new gesture. A Snap again doesn't keep the first one fresh, so 2 s on it can be tried again.)
  const fresh = me.brain.pointed[cls];
  // (One already answering a Snap isn't put off by another, or by a tap on the same thing.)
  const answering = me.brain.drawn === COMES && fresh >= STILL_COMING;
  const again = how !== 'name' && (answering || (fresh >= SAME_GESTURE && (how === 'tap' || wasSnap(me.brain.drawn))));
  if (!again) dropGesture(me);
  if (how !== 'name' && !again) me.brain.drawn = rollGesture(s, me, how, target);
  me.brain.pointed.fill(0);
  me.brain.shown.fill(0);
  me.brain.pointed[cls] = again && how === 'snap' && !answering ? fresh : 1;
  me.brain.called = 0;
  me.brain.selected = 0;
  // If the player had already started typing, the point changes what the word is about:
  // take the note again so it includes the pointing.
  const note = me.lang.listening;
  if (note.tick >= 0 && s.tick - note.tick <= g.lang.listenWindowSec * TICK_HZ) startListening(s, me);
  // (Not noticed, it carries on with what it was doing.)
  if (how === 'name' || noticed(me.brain.drawn)) scheduleRedecide(s, me, g.brain.reactionSec);
}

/** A tap this fresh on the same thing (about 2 s) is still the same tap. */
const SAME_GESTURE = 0.63;

/** A Snap this fresh (about 7 s) is still being answered. */
const STILL_COMING = 0.2;

/**
 * Snap on a thing (TU, TP, Rob): "come to this". A point at it, and, if it answers (by how far off it is: `rollGesture`),
 * the call "come", as if it knew the word. No reward in it: pat it for coming. Asleep, or out of its sight, it does nothing.
 */
function snapped(s: SimState, me: Critter, cls: number, ev: SimEvent[]): void {
  pointedAt(s, me, cls, ev, 'snap');
  if (me.brain.pointed[cls] > 0 && me.brain.drawn === COMES) me.brain.heardVerb[COME] = 1;
}

/**
 * Wag on a thing (TU, Rob): "stay off this". The lesson "no candle" teaches (`tickAim`): about that thing only, whether or
 * not it is touching it, with no word needed. The tap that opened the button was not "look at this", so that goes, and so
 * do a Snap's "come" and any word still going with it. Then it backs off and keeps away for a while (WG: Caution).
 */
function wagged(s: SimState, me: Critter, cls: number, ev: SimEvent[]): void {
  const g = me.genome;
  const target = Number.isInteger(cls) && cls >= 0 && cls < CLASSES.length ? objectOfClass(s, me, cls) : null;
  if (!target) return;
  me.brain.pointed.fill(0);
  me.brain.shown.fill(0);
  if (!inSight(s, me, target)) {
    ev.push({ type: 'unseen', tick: s.tick, kind: target.kind });
    return;
  }
  dropGesture(me);
  me.brain.heardNoun[cls] = 0;
  me.brain.heardVerb.fill(0);
  if (pendingLive(s, me) && !me.lang.pending.guessing) me.lang.pending.until = -1;
  const amount = Math.min(1, g.lang.scoldWordPunishment * lowMods(me).answers);
  me.lang.aim = { at: s.tick + Math.max(1, secToTicks(g.lang.scoldAimSec)), cls, amount };
  toldOff(s, me, target.id, ev);
  // It stops in its tracks, as for a scolding.
  scheduleRedecide(s, me, g.brain.reactionSec);
}

/** The player tapped this critter: "this is about you". It stops and looks at the player; the next word is about its inside. */
function tapped(s: SimState, me: Critter): void {
  const g = me.genome;
  if (pendingLive(s, me) && !me.lang.pending.guessing) me.lang.pending.until = -1;
  me.brain.selected = 1;
  me.brain.called = 0;
  me.brain.pointed.fill(0);
  me.brain.shown.fill(0);
  me.pet.calledAt = s.tick;
  if (me.brain.heardVerb[WAIT] < 1) me.brain.heardVerb[WAIT] = 1;
  const note = me.lang.listening;
  if (note.tick >= 0 && s.tick - note.tick <= g.lang.listenWindowSec * TICK_HZ) startListening(s, me);
  scheduleRedecide(s, me, g.brain.reactionSec);
}

/** "Hey, you." It stops and looks at the player, and the next word is about the pet itself. */
export function called(s: SimState, me: Critter): void {
  const g = me.genome;
  if (pendingLive(s, me) && !me.lang.pending.guessing) me.lang.pending.until = -1;
  me.brain.called = 1;
  me.brain.selected = 0;
  me.brain.pointed.fill(0);
  me.brain.shown.fill(0);
  me.pet.calledAt = s.tick;
  if (me.brain.heardVerb[WAIT] < 1) me.brain.heardVerb[WAIT] = 1;
  const note = me.lang.listening;
  if (note.tick >= 0 && s.tick - note.tick <= g.lang.listenWindowSec * TICK_HZ) startListening(s, me);
  scheduleRedecide(s, me, g.brain.reactionSec);
}

/** The tap opened a thing's button; pressing the button means the tap was about the button, not about naming it. */
function unpointed(s: SimState, me: Critter): void {
  if (!me.brain.pointed.some((p) => p > 0)) return;
  me.brain.pointed.fill(0);
  const note = me.lang.listening;
  if (note.tick >= 0 && s.tick - note.tick <= me.genome.lang.listenWindowSec * TICK_HZ) startListening(s, me);
}

/**
 * (H1: the page lights the candle and refills the soup only with the debug switch on. The torch lights the candle, and the
 * cauldron fills the bowl; the commands stay for the tests and the measurements, which light and fill as they always did.)
 * The player lights the candle or blows it out, shuts the jack-in-the-box once it has popped, squeezes the doll, presses
 * the jambox, switches the lamp, or fills the soup or the urn. (Opening the jack is the pet's doing, never the player's:
 * the fright has to follow something the pet did.)
 */
function toggleThing(s: SimState, id: number, ev: SimEvent[]): void {
  const g = worldGenome(s);
  const o = s.objects.find((t) => t.id === id);
  // (Nothing out of the room is pressed or lit: the candle and the jack once could be. H1/H2a review, 11/21.)
  if (!o || !o.present) return;
  // Lighting a candle the pet holds: the player takes it and puts it down first. A burn the pet didn't cause would
  // punish whatever it happened to be doing.
  if (o.kind === 'candle') {
    eachLiving(s, ev, (me) => {
      if (me.pet.holding === o.id) letGo(s, me, ev, true);
    });
  }
  if (o.kind === 'doll' && o.present) {
    // Squeezing the doll: it squeaks, and every critter hears it.
    eachLiving(s, ev, (me) => squeak(s, me, ev, 'you'));
    return;
  }
  if (o.kind === 'jambox' && o.present) {
    // Pressing the jambox: music on, or off while it plays (Rob, 11/20).
    pressJambox(s, o, 'you', ev);
    return;
  }
  if (o.kind === 'lantern' && o.present) {
    // (HT: a lit candle lantern's button puts it out. Unlit, it has none: it is lit by bringing a flame near.)
    putOutLantern(s, o, 'snuffed', ev);
    return;
  }
  if (o.kind === 'torch' && o.present) {
    // The torch (H1, TE7): Rob lights it, or puts it out. Lit, it lights a candle close by, and the cauldron.
    toggleTorch(s, o, ev);
    return;
  }
  if (o.kind === 'breadbox' && o.present) {
    // Pressing the bread box (H2a): a loaf comes out, or it clunks.
    pressBreadBox(s, o, 'you', ev);
    return;
  }
  if (o.kind === 'icebox' && o.present) {
    // The ice box's switch (H3, Rob 11/22): on, it cools what is in it; off, it only keeps things.
    switchIcebox(s, o, ev);
    return;
  }
  if (o.kind === 'fan' && o.present) {
    // The fan bot's button (H3): off, on, flying.
    switchFan(s, o, ev);
    return;
  }
  if (o.kind === 'lamp' && o.present) {
    // The lava lamp's switch (thirteenth pass).
    switchLamp(s, o, 'you', ev);
    return;
  }
  if (o.kind === 'urn' && o.present) {
    // Refilling the urn (thirteenth pass): back to full, whenever it isn't. Its look catches the eye, like the soup's.
    if (s.urn.drinks >= g.world.urnDrinks) return;
    s.urn.drinks = g.world.urnDrinks;
    setState(o, 'full');
    // (H2b: a debug refill, as the fountain's: cold since H3.)
    o.temp = tempOf('fountainWater', g.heat.fountainWater);
    catchEye(s, o, g.world.fillCatch);
    ev.push({ type: 'toggled', tick: s.tick, kind: o.kind, state: o.state });
    return;
  }
  if (o.kind === 'candle') setState(o, o.state === 'lit' ? 'out' : 'lit');
  else if (o.kind === 'jack' && o.state === 'open') setState(o, 'shut');
  else if (o.kind === 'soup' && o.state === 'empty') {
    setState(o, 'full');
    // (Since H1 a debug refill: the cauldron is where soup comes from. Filled this way it is tepid.)
    o.temp = 0.5;
    // A fresh bowl's smell: it catches the eye, strongly at first.
    catchEye(s, o, g.world.fillCatch);
  } else return;
  ev.push({ type: 'toggled', tick: s.tick, kind: o.kind, state: o.state });
}

/**
 * The player holds the food up to its mouth, and it takes it: luring, as you would with a puppy. It needs no words,
 * so it is the way to get a bite out of a pet that doesn't know "eat" yet, and the bite is an "eat" the player can
 * say the word over and pat. It is a real meal: a hungry pet feels the relief, and that teaches it food is good.
 * The pet chews from the hand for longer than a meal it takes itself, so there is time to say the word.
 */
function handFeed(s: SimState, me: Critter, ev: SimEvent[]): void {
  const food = objectOfClass(s, me, FOOD);
  if (!food) return;
  // (On the ladder its paws are busy: the food is put down at the ladder's foot instead. R1.)
  if (me.pet.perch === LADDER) return moveThing(s, food.id, me.pet.x, undefined, ev, me.pet.z);
  // Picking the food up was about getting it, not naming it: nothing is singled out any more.
  if (pendingLive(s, me) && !me.lang.pending.guessing) me.lang.pending.until = -1;
  // If it was guessing what a word means, the guessing is set aside while it eats from your hand: the clock stops for
  // the bite, and the bite is not one of its guesses (an unpatted one does not count as "not eat", see decide()).
  if (pendingLive(s, me) && me.lang.pending.guessing) me.lang.pending.until += secToTicks(me.genome.body.handFedSec);
  // A word said just before is about this bite, not about how it was feeling: stop waiting for a pat about that.
  me.lang.pending.holdUntil = -1;
  me.brain.pointed.fill(0);
  me.brain.shown.fill(0);
  me.brain.called = 0;
  me.brain.selected = 0;
  if (s.youHold === food.id) s.youHold = -1;
  // The food ends up right in front of it. If it is not finished, it stays there on the floor.
  const pet = me.pet;
  // (Held out to it while it has the food in its mouth: it lets go, and eats from your hand.)
  // (And held by the other critter: your hand takes it from its mouth first, so two never hold the same thing.)
  for (const other of living(s)) if (other !== me && other.pet.holding === food.id) forCritter(other, ev, () => letGo(s, other, ev, true));
  if (pet.holding === food.id) letGo(s, me, ev, true);
  food.vx = 0;
  food.x = clampRoom(s, pet.x + pet.facing * me.genome.body.reach * 0.5);
  if (Math.abs(food.x - pet.x) < 1) food.x = clampRoom(s, pet.x - pet.facing * me.genome.body.reach * 0.5);
  setDepth(s, food, pet.z);
  // (Up on the platform, what it doesn't finish is left up there.)
  const perch = perchOf(s, me);
  food.on = perch ? perch.id : -1;
  if (perch?.area) putOnSurface(s, perch, food, food.x);
  else if (perch) food.x = onSurfaceX(s, perch, food.x);
  pet.previousAction = pet.action;
  pet.attention = FOOD;
  pet.action = EAT;
  me.brain.redecideAt = -1;
  beginAction(s, me, ev);
  pet.handFed = true;
  pet.prompted = true;
  // It is on its mind at once, so a word said in the same moment is pinned on the bite.
  me.lang.nounTrace[FOOD] = 1;
  me.lang.verbTrace[EAT] = me.genome.lang.verbSalienceActing;
  ev.push({ type: 'handfed', tick: s.tick });
}

/**
 * GF step C: does this thing move only by the Move button (world.ts `MOVE_BUTTON`: the pot, the plant, the mound)? In a
 * room with depth (the 3D page's); in a flat room the plant is dragged along it as before.
 */
function byMoveButton(s: SimState, id: number): boolean {
  const o = s.objects.find((t) => t.id === id);
  return !!o && MOVE_BUTTON[o.kind] !== undefined && roomDepth(s) > 0;
}

/**
 * GF step C: move the pot, the Hearth's plant or the mound (the Move button), onto open floor (`floorFits`, its
 * `MOVE_BUTTON` round clear of every solid piece, solid thing, fence and critter); else nothing moves. On the floor where
 * it lands. The mound's bugs' home is the mound, so it moves with it.
 */
export function moveHeavy(s: SimState, id: number, x: number, z: number, ev: SimEvent[]): boolean {
  const o = s.objects.find((t) => t.id === id);
  const r = o ? MOVE_BUTTON[o.kind] : undefined;
  if (!o || !o.present || r === undefined || !floorFits(s, x, z, r, solidsAt(solidsOf(s), 'ground'), (t) => t === o)) return false;
  eachLiving(s, ev, (me) => takenFrom(s, me, o, ev));
  if (s.youHold === o.id) s.youHold = -1;
  o.on = FLOOR;
  o.x = x;
  o.z = z;
  homeHere(o);
  return true;
}

/** GF: the things you can't pick up or move (world.ts `UNMOVABLE`: the goldfish, the gate). */
function isUnmovable(s: SimState, id: number): boolean {
  const o = s.objects.find((t) => t.id === id);
  return !!o && UNMOVABLE.includes(o.kind);
}
