// What an action does when it lands: the feelings it moves, what it costs, what it teaches, and the thing's own part (a
// ball rolling, the jack popping, the flower eaten, a throw). Disappointment is judged here too (the mind's, 11/21).

import { eatenByCritter, touchedLiving } from './living/animals.ts';
import { eatHoney } from './living/fliers.ts';
import { pushGate } from './living/gate.ts';
import { JACK_HEARD, LOUDS, hearLoud } from './loud.ts';
import { ringGong } from './things/gong.ts';
import { putOutLantern } from './things/lantern.ts';
import { applyDriveChanges, driftDrive, injectPunishment } from './chemistry.ts';
import { rememberHurt } from './others.ts';
import { effortOf, exertion, exertionHeat } from './body.ts';
import { felt, freshness, sourceOf, wears } from './mind.ts';
import { lowMods } from './low.ts';
import { critterOfBody } from './others.ts';
import type { Critter, ClassName, DriveName, KindName, SimEvent, SimState, VerbName, WorldObject } from './types.ts';
import { CLASSES, DRIVES, TICK_HZ } from './types.ts';
import type { Affordance } from './world.ts';
import { FLOOR, HIGH_SHELF, PLANT_STAGES, canGoOnHighFloor, BALL_KICK_SPEED, BALL_ROLL_SPEED, CLASS_DEFS, NO_RELIEF_BELOW, NUDGE_LIMIT, NUDGE_STEP, ROOM_MARGIN, SELF_CARE_RELIEF, TOUCH_VERBS, JACK_POP } from './world.ts';
import { FEAR, HUNGER, PAIN, TIREDNESS, USED_MAX, secToTicks, zeros } from './base.ts';
import { spreadPain } from './cries.ts';
import { eachLiving, heldByOther } from './critters.ts';
import { mend } from './health.ts';
import { caughtRolling, downFromShelf, homeHere, letGo } from './movement.ts';
import { touchOther } from './pair.ts';
import { clampDepth, clampRoom, onSurfaceX, perchOf, putOnSurface, roomDepth, setDepth, roomWidth, setState, stopRolling, surfaceOf } from './room.ts';
import { apart, toward } from './place.ts';
import { catchEye } from './sight.ts';
import { cameDownFrom } from './caution.ts';
import { frightWakes } from './sleep.ts';
import { squeak } from './things/doll.ts';
import { switchLamp } from './things/light.ts';
import { pressJambox } from './things/music.ts';
import { startPlantCure, useWater } from './things/plant.ts';
import { biteLoaf, pressBreadBox } from './things/bread.ts';
import { getUsedTo, usedTo } from './used.ts';
import { foodHeat, fountainWaterTemp, warmBy } from './heat.ts';
import { eatFruit } from './things/fruit.ts';
import { usePart } from './things/tea.ts';
import { catchSickness } from './fever.ts';
import { judgeTry } from './unpaid.ts';
import { ateGift, helpLands } from './helping.ts';
import { ateForNothing } from './wanting.ts';

/**
 * What let it down just now, if anything, while its frown shows (Rob, 11/21: the let-down is a disappointment now). The
 * thing (null for an action on nothing, a jump on the spot) and the feeling it expected most of.
 */
export function letDownBy(s: SimState, me: Critter): { kind: KindName | null; drive: DriveName } | null {
  const pet = me.pet;
  if (pet.dead || pet.asleep || s.tick >= pet.letDown.until || pet.letDown.drive < 0) return null;
  return { kind: pet.letDown.kind || null, drive: DRIVES[pet.letDown.drive] };
}

/**
 * Disappointment (Rob, 11/21; the genome's `mind`). It expects of each thing what doing that to it gave it before, worn
 * thin as it is used to it. A go that pays nothing when it expected something is a dip, sized by what it expected: a
 * lesson that changes no feeling, or a rise in upset (`disappointUpset`). A go that does nothing at all (pushing the bed)
 * is judged against what that action has paid on anything. A thing with its own when-nothing-to-ease effect (a tummy
 * ache) has that instead. Then the expectation moves toward what it got: the habit fades, and comes back when it pays.
 */
/** The note an upsetting let-down reports under (uses.ts maps it to the balance's row). */
export const LET_DOWN = 'let down: it paid before and paid nothing now';

function expectAndJudge(
  s: SimState, me: Critter,
  verb: VerbName,
  obj: WorldObject | null,
  aff: Affordance,
  count: number,
  before: readonly number[],
  got: readonly number[],
  relief: number,
  didNothing: boolean,
  ev: SimEvent[],
): void {
  const g = me.genome;
  const m = g.mind;
  const f = freshness(g, count);
  const thinning = DRIVES.map((d) => wears(g, d, -1));
  // What it got, as it would be fresh: what it learns to expect.
  const fresh = got.map((v, d) => (thinning[d] && f > 0 ? v / f : v));
  const ownKey = obj ? `${verb} ${obj.kind}` : verb;
  const anyKey = `${verb} (anything)`;
  const basis = me.pet.expects[ownKey] ?? (didNothing ? me.pet.expects[anyKey] : undefined);
  if (basis && !aff.ifNoRelief && relief < (aff.worthwhileAbove ?? NO_RELIEF_BELOW)) {
    let expected = 0;
    let most = -1;
    for (let d = 0; d < DRIVES.length; d++) {
      // (It doesn't expect comfort it doesn't need, where the thing only pays above a level: your hand, a rest.)
      const floor = aff.floors?.[DRIVES[d]];
      if (floor !== undefined && before[d] <= floor) continue;
      const e = (basis[d] ?? 0) * (thinning[d] ? f : 1);
      expected += e;
      if (most < 0 || e > (basis[most] ?? 0) * (thinning[most] ? f : 1)) most = d;
    }
    if (expected >= m.disappointAbove && m.disappointment > 0) {
      const dip = m.disappointment * expected;
      // (LK: on by default since 11/28. One note for every let-down, so the dashboard's count knows it: what let it down is
      // in the 'disappointed' event.)
      if (m.disappointUpset > 0) applyDriveChanges(s, me, { distress: dip }, 1, LET_DOWN, ev);
      else injectPunishment(me, dip * g.chem.punishmentPerDriveRise);
      me.pet.letDown = { kind: obj?.kind ?? '', drive: most, until: s.tick + secToTicks(m.disappointShowSec) };
      ev.push({ type: 'disappointed', tick: s.tick, verb, target: obj ? (CLASSES[obj.cls] as ClassName) : null, expected, dip });
    }
  }
  const learn = (key: string): void => {
    const e = me.pet.expects[key] ?? (fresh.some((v) => v > 1e-3) ? zeros(DRIVES.length) : undefined);
    if (!e) return;
    for (let d = 0; d < DRIVES.length; d++) e[d] += m.expectLearns * (fresh[d] - e[d]);
    if (e.every((v) => v < 1e-3)) delete me.pet.expects[key];
    else me.pet.expects[key] = e;
  };
  learn(ownKey);
  learn(anyKey);
  // (So a broken run can't grow it for ever: the least expected go first.)
  const keys = Object.keys(me.pet.expects);
  if (keys.length > USED_MAX) {
    const sum = (k: string) => me.pet.expects[k].reduce((a, b) => a + b, 0);
    delete me.pet.expects[keys.reduce((a, b) => (sum(a) <= sum(b) ? a : b))];
  }
}

/** Effort turned into what it costs (body.ts, `exertion`), applied the way a drift is: unpunished. */
export function exert(me: Critter, effort: number): void {
  const cost = exertion(me.genome, effort);
  for (let d = 0; d < DRIVES.length; d++) {
    const v = cost[DRIVES[d]];
    if (v) driftDrive(me, d, v);
  }
  // (The converter's third output: exercise warms it. H1, TE5.)
  warmBy(me, exertionHeat(me.genome, effort));
}

/** Drives that build up a second while an action lasts, unpunished (see `drifts` in world.ts). */
export function applyDrifts(me: Critter, drifts: NonNullable<Affordance['drifts']>): void {
  for (let d = 0; d < DRIVES.length; d++) {
    const v = drifts[DRIVES[d]];
    if (v) driftDrive(me, d, v / TICK_HZ);
  }
}

export function finishAction(s: SimState, me: Critter): void {
  me.brain.redecideAt = s.tick;
}

export function applyEffect(s: SimState, me: Critter, verb: VerbName, obj: WorldObject | null, given: Affordance, ev: SimEvent[]): void {
  const aff = given.note.includes('{thing}') ? { ...given, note: given.note.replace('{thing}', obj ? CLASSES[obj.cls] : 'thing') } : given;
  // Your hand counts for less while it is angry, and for more while it is traumatised (twelfth pass).
  const scaleBy = obj?.kind === 'hand' ? lowMods(me).answers : 1;
  // Food and drink carry their temperature (H1, TE6): eaten, a hot bowl warms it and a cold one cools it.
  // (11/22: and a bite of the loaf, now that it carries one: warm bread warms it.)
  if (verb === 'eat' && obj && typeof obj.temp === 'number' && (aff.physical === 'empty' || aff.physical === 'consume' || aff.physical === 'drink' || aff.physical === 'bite')) warmBy(me, foodHeat(me.genome, obj.temp));
  // (GF: a drink from the fountain is of its own cold water, and cools it a little, as any cold drink does.)
  else if (verb === 'eat' && obj?.kind === 'fountain' && aff.physical === 'drink') warmBy(me, foodHeat(me.genome, fountainWaterTemp(me.genome)));
  const fearBefore = me.chem.drives[FEAR];
  const painBefore = me.chem.drives[PAIN];
  const before = me.chem.drives.slice();
  // Fun and frights wear thin with repeats of the same thing done to the same thing (Rob, 11/21: mind.ts).
  const source = sourceOf(verb, obj ? CLASSES[obj.cls] : null, aff);
  const count = usedTo(me, source);
  let relief = applyDriveChanges(s, me, felt(me.genome, aff.drives, count), scaleBy, aff.note, ev, aff.floors);
  // (C3b: a nuzzle that comforts the other, or food put down for it, eases what it caught from the other's face. Here,
  // before what it got is worked out, so the go is credited with it as with any thing's effect: helping.ts.)
  const help = helpLands(s, me, obj, aff, ev);
  relief += help.relief;
  // (What each feeling eased by, and whether anything changed at all, for what it comes to expect: see expectAndJudge.)
  const got = DRIVES.map((_, d) => Math.max(0, before[d] - me.chem.drives[d]));
  const moved = DRIVES.some((_, d) => Math.abs(before[d] - me.chem.drives[d]) > 1e-9);
  // (FR: hungry, it ate something that eased no hunger, and doesn't ease it as it goes: a try that failed. Not a drink.)
  if (verb === 'eat' && aff.physical !== 'drink' && !((aff.drivesPerSec?.hunger ?? 0) < 0)) ateForNothing(me, before[HUNGER], got[HUNGER]);
  getUsedTo(me, source, aff.wears ?? 1);
  // A yuck teaches its own lesson too, only about the thing (thirteenth pass, section 7): "not that", not "don't eat".
  if (aff.yuck) me.chem.yuck = Math.min(1, me.chem.yuck + me.genome.world.yuckLesson * (aff.drives?.distress ?? 0) * me.genome.chem.punishmentPerDriveRise);
  // A touch that hurts teaches every way of touching the thing at once (thirteenth pass).
  if (obj && TOUCH_VERBS.includes(verb)) {
    spreadPain(s, me, obj.cls, verb, me.chem.drives[PAIN] - painBefore);
    // (C2: it remembers what hurt it, to warn the other off it.)
    if (me.chem.drives[PAIN] - painBefore > 1e-9 && obj.kind !== 'critter') rememberHurt(me, obj);
  }
  // The jack's pop is a fright: it wakes it up (thirteenth pass).
  if (aff.physical === 'pop') frightWakes(me, me.chem.drives[FEAR] - fearBefore);
  // What the action takes out of it: the body's effort row, times what the thing says about it, through the body's one
  // converter (Rob, 11/21). Unpunished, the way walking tires it.
  exert(me, effortOf(me.genome, verb, aff.effortTimes));
  // Sleepy-making (the soup, a cuddle with the doll): what the thing does, not a cost. Unpunished.
  if (aff.sleepy) driftDrive(me, TIREDNESS, aff.sleepy);
  // Medicine: nearer the end of each low state it is in.
  if (aff.mends) mend(s, me, aff.mends, ev);
  if (aff.catches && obj) catchEye(s, obj, aff.catches);
  // It makes it sick (H2b: overripe fruit brings on a fever). Nothing shows at the time: the fever comes on by itself.
  if (aff.sickens) catchSickness(s, me, aff.sickens, ev);
  if (aff.ifNoRelief && relief < (aff.worthwhileAbove ?? NO_RELIEF_BELOW)) applyDriveChanges(s, me, aff.ifNoRelief, 1, `${aff.note}, for nothing`, ev);
  // An action that paid before and pays nothing now is a disappointment (Rob, 11/21: the mind's).
  // ("Nothing at all": no feeling moved, nothing moved, and nothing to come while it lasts: watching the plant pays a second.)
  expectAndJudge(s, me, verb, obj, aff, count, before, got, relief, !moved && (!aff.physical || aff.physical === 'none') && !aff.drivesPerSec, ev);
  // (NP: a try that paid nothing while it needed something is a lesson against it, for that feeling: unpaid.ts.)
  judgeTry(s, me, verb, obj, aff, before, got);
  const target = CLASSES[me.pet.attention] as ClassName;
  ev.push({ type: 'effect', tick: s.tick, verb, target, note: aff.note, ...(help.helped ? { helped: help.helped } : {}), ...(help.kind ? { kind: help.kind } : {}) });
  // (C3b: food the other put down for it.)
  if (verb === 'eat') ateGift(s, me, obj, ev);
  // It met a real need and nobody had just told it to: it is looking after itself.
  if (relief >= SELF_CARE_RELIEF && !me.pet.prompted) {
    ev.push({ type: 'selfcare', tick: s.tick, verb, target });
  }
  // Down from the platform needs no thing to do it to.
  if (aff.physical === 'descend') {
    // (From the high shelf: down the ladder, or a hop down that is a knock. R1.)
    if (me.pet.perch === HIGH_SHELF) return downFromShelf(s, me, ev);
    cameDownFrom(me, me.pet.perch);
    me.pet.perch = -1;
    me.pet.x = clampRoom(s, me.pet.x + me.pet.facing * me.genome.body.reach * me.genome.body.standOff);
    if (me.pet.z !== undefined) me.pet.z = clampDepth(s, me.pet.z);
    return;
  }
  if (!obj || !aff.physical || aff.physical === 'none') return;
  const away = obj.x >= me.pet.x ? 1 : -1;
  switch (aff.physical) {
    case 'meet':
    case 'nuzzle':
    case 'shove':
    case 'swat': {
      const other = critterOfBody(s, obj);
      if (other && other !== me) touchOther(s, me, other, aff.physical, away, ev);
      break;
    }
    case 'climb':
      if (obj.kind === 'platform' && me.pet.perch < 0) {
        me.pet.perch = obj.id;
        me.pet.x = obj.x;
        setDepth(s, me.pet, obj.z);
      }
      break;
    case 'squeak':
      // (Every critter hears it, as when you squeeze the doll.)
      eachLiving(s, ev, (hearer) => squeak(s, hearer, ev, 'it'));
      break;
    case 'empty':
      setState(obj, 'empty');
      break;
    case 'consume':
      // (Gone from every paw: the other critter may be the one holding it. H1/H2a review, 11/21.)
      for (const c of s.critters) if (c.pet.holding === obj.id) c.pet.holding = -1;
      obj.present = false;
      stopRolling(obj);
      obj.returnsAt = s.tick + secToTicks(CLASS_DEFS[CLASSES[obj.cls] as ClassName].returnsAfterSec);
      break;
    case 'roll':
    case 'kick':
      setRolling(s, me, obj, aff.physical === 'roll' ? BALL_ROLL_SPEED : BALL_KICK_SPEED, away);
      obj.movedBy = me.id;
      break;
    case 'nudge': {
      // It shifts a little but never strays far from where it belongs. (Food that was carried off its plate just shifts.)
      const nudged = clampRoom(s, obj.x + away * NUDGE_STEP);
      obj.x = Math.abs(obj.x - obj.homeX) > NUDGE_LIMIT ? nudged : Math.min(obj.homeX + NUDGE_LIMIT, Math.max(obj.homeX - NUDGE_LIMIT, nudged));
      // (Up on the platform, or a shelf, a nudge never pushes it off.)
      const up = obj.on !== FLOOR ? surfaceOf(s, obj.on) : undefined;
      if (up?.area) putOnSurface(s, up, obj, obj.x);
      else if (up) obj.x = onSurfaceX(s, up, obj.x);
      break;
    }
    case 'give':
      // (C3b: put down for the other already, in helpLands.)
      break;
    case 'grab':
      // (Not what the other critter took a moment ago: two never hold the same thing. Nor what is in your hand: H2b review.)
      if (me.pet.holding < 0 && !heldByOther(s, me, obj) && obj.id !== s.youHold) {
        caughtRolling(s, obj, ev);
        // (Picking it up is effort: the body's grab and carry rows, charged with the action above.)
        me.pet.holding = obj.id;
        obj.on = FLOOR;
        stopRolling(obj);
        ev.push({ type: 'holding', tick: s.tick, kind: obj.kind, held: true });
      }
      break;
    case 'drop':
      letGo(s, me, ev);
      break;
    case 'pop':
      setState(obj, 'open');
      catchEye(s, obj, me.genome.world.popCatch);
      // (One more pop it is used to: counted with every action, in applyEffect, since 11/21.)
      // (GF step B: it is loud. The others hear it, core/loud.ts; the one popping it has the jack's own rows, once.)
      for (const other of s.critters) {
        if (other === me || other.pet.dead) continue;
        const w = other.genome.world;
        hearLoud(s, other, obj, LOUDS.pop, JACK_POP, { fear: w.jackFright, tiredness: -w.squeakWakes }, w.squeakDrawsEye, JACK_HEARD, ev);
      }
      break;
    // (GF step B: the gong, hit: it rings, a loud sound, and the one hitting it is the one very close.)
    // (HT: the lit candle lantern, hit: it goes out. No burn: the flame is behind glass.)
    case 'snuff':
      putOutLantern(s, obj, 'knocked', ev);
      break;
    case 'ring':
      ringGong(s, obj, me.id, ev);
      break;
    case 'play':
      pressJambox(s, obj, 'it', ev);
      break;
    case 'switch':
      switchLamp(s, obj, 'it', ev);
      break;
    case 'drink':
      // (TE: tea starts the plant's slow cure.)
      if (obj.state === 'tea') startPlantCure(s, me);
      // (GF: the fountain never runs dry: Rob, "it always replenishes".)
      if (obj.kind !== 'fountain') useWater(s, obj);
      break;
    case 'spill':
      // Knocked over: it all spills, with no upset (it's only water).
      if (obj.kind === 'urn') {
        s.urn.drinks = 0;
        setState(obj, 'empty');
      }
      break;
    // H2a: a bite of the loaf; the bread box pressed (a loaf comes out, or it clunks: things/bread.ts).
    case 'bite':
      biteLoaf(s, obj);
      break;
    // H2b: the fruit, eaten up (things/fruit.ts); nothing brings it back but the plant.
    case 'finish':
      // (FD: a ripe one heals every ailment, slowly.)
      if (obj.kind === 'fruit' && obj.state === 'ripe') startPlantCure(s, me);
      if (obj.kind === 'fruit') eatFruit(s, me, obj);
      // (TE.)
      if (obj.kind === 'leaf') usePart(s, obj);
      // (GA, GB: a living thing, or what one gives, eaten up: back to its pool; a bug eaten dies.)
      if (obj.life) {
        if (obj.kind === 'tomato' && obj.state === 'ripe') startPlantCure(s, me);
        eatenByCritter(s, me, obj);
      }
      break;
    // (GA, GB: a living thing that answers by itself: a bug swatted, the mound pushed.)
    case 'living':
      touchedLiving(s, me, obj, verb, ev);
      break;
    // (HT slice 4: a honey eaten from the honey jar.)
    case 'honey':
      eatHoney(s, me, obj);
      break;
    // (GF: the shut gate pushed open, unless it is locked: core/living/gate.ts.)
    case 'gate':
      pushGate(s, me, obj, ev);
      break;
    case 'dispense':
    case 'clunk':
      if (obj.kind === 'breadbox') pressBreadBox(s, obj, 'it', ev);
      break;
    case 'flower': {
      // The flower is eaten. Low, it is cured at a rate for a minute (the bite itself was the first part); either way
      // the plant is cut back to a sprout.
      startPlantCure(s, me);
      const low = DRIVES.map((_, d) => (me.pet.low[d] > 0 ? 1 : 0));
      if (low.some((v) => v > 0)) {
        me.pet.cureUntil = s.tick + secToTicks(me.genome.world.flowerCureSec);
        me.pet.cureDrives = low;
      }
      // (TE: picked, only the flower is gone.)
      if (obj.kind === 'flower') usePart(s, obj);
      if (obj.kind === 'plant') {
        setState(obj, PLANT_STAGES[0]);
        s.plant.grownSec = 0;
        ev.push({ type: 'grew', tick: s.tick, stage: obj.state });
      }
      break;
    }
    case 'throw': {
      if (heldByOther(s, me, obj)) break;
      // Picked up if it wasn't already, and thrown the way it is facing: it flies, lands on the floor, and rolls.
      const pet = me.pet;
      if (pet.holding >= 0 && pet.holding !== obj.id) letGo(s, me, ev);
      if (pet.holding === obj.id) {
        pet.holding = -1;
        ev.push({ type: 'holding', tick: s.tick, kind: obj.kind, held: false });
      }
      // Facing a wall it is right up against, it turns round first.
      if ((pet.facing > 0 && pet.x > roomWidth(s) - ROOM_MARGIN - 2) || (pet.facing < 0 && pet.x < ROOM_MARGIN + 2)) pet.facing = -pet.facing;
      obj.on = FLOOR;
      obj.x = clampRoom(s, pet.x + pet.facing * me.genome.body.holdAhead);
      setDepth(s, obj, pet.z === undefined ? undefined : clampDepth(s, pet.z));
      // (HH: thrown up on a floor with an area, the deck, it lands up there and rolls on across it: railed all round.)
      const deck = perchOf(s, me);
      if (deck?.area && canGoOnHighFloor(obj.kind)) {
        obj.on = deck.id;
        putOnSurface(s, deck, obj, obj.x, pet.z);
      }
      stopRolling(obj);
      obj.vx = pet.facing * me.genome.body.throwSpeed;
      obj.movedBy = me.id;
      if (obj.kind !== 'food') homeHere(obj);
      catchEye(s, obj, me.genome.world.throwCatch);
      ev.push({ type: 'thrown', tick: s.tick, kind: obj.kind });
      break;
    }
  }
}

/**
 * A push or a kick sets the ball rolling (RR): along the room, away from it, as it always did; in a room with depth, on the
 * floor, straight away from it across the floor (the way it faces, right on top of it).
 */
function setRolling(s: SimState, me: Critter, obj: WorldObject, speed: number, away: number): void {
  // (HH: on a floor with an area, the deck, it rolls across it as on the floor, and stays up there: tickObjects.)
  const onArea = obj.on !== FLOOR && !!surfaceOf(s, obj.on)?.area;
  if (!(roomDepth(s) > 0) || (obj.on !== FLOOR && !onArea)) {
    obj.vx = away * speed;
    return;
  }
  const way = apart(me.pet, obj) > 1e-6 ? toward(me.pet, obj) : { x: me.pet.facing >= 0 ? 1 : -1, z: 0 };
  obj.vx = way.x * speed;
  obj.vz = way.z * speed;
}
