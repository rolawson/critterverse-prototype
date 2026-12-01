// The simulation loop. No drawing, no timers, no browser: just state in, state out.
//
//   const pet = createSim(seed);
//   const events = step(pet, commands);   // advances one tick (a tenth of a simulated second)
//
// Same seed + same commands on the same ticks = the same run, every time.

import { tickChemistry } from './chemistry.ts';
import type { Genome } from './genome.ts';
import { defaultGenome } from './genome.ts';
import { seedRng } from './rng.ts';
import type { Command, RoomName, SimEvent, SimState, WorldObject } from './types.ts';
import { currentLayout } from './types.ts';
import { LADDER, ROOMS } from './world.ts';
import { tickAction } from './action.ts';
import { JAM_MINUTES, zeros } from './base.ts';
import { applyCommand } from './commands.ts';
import { maybeSayFeeling, tickAim, tickCryWords, tickYelp } from './cries.ts';
import { eachLiving, living, newborn, selectedCritter } from './critters.ts';
import { decide } from './decide.ts';
import { tickLow } from './health.ts';
import { tickWanting } from './wanting.ts';
import { tickFading, tickLearning, tickTraces } from './learning.ts';
import { keepOutOfThings, tickHolding, tickObjects, tickPerch } from './movement.ts';
import { buildUpShare, tickSocial } from './pair.ts';
import { newGlimmer, newObject, newStructure, newStructureZ, newWallSpots } from './room.ts';
import { tickBareView, tickHand, tickSeen } from './sight.ts';
import { tickGlimmer } from './things/glimmers.ts';
import { tickCandle } from './things/light.ts';
import { tickJarGlow, tickLanterns } from './things/lantern.ts';
import { tickAroma } from './aroma.ts';
import { tickMusic } from './things/music.ts';
import { tickCure, tickPlant, tickPlantCure } from './things/plant.ts';
import { lightCauldron, tickFire } from './things/fire.ts';
import { tickBodyHeat, tickFoodHeat } from './heat.ts';
import { syncBreadBox, tickBread } from './things/bread.ts';
import { tickFountain, tickFountainSound } from './things/fountain.ts';
import { tickFruit } from './things/fruit.ts';
import { tickCaution } from './caution.ts';
import { tickJealous } from './affinity.ts';
import { tickFan } from './things/fan.ts';
import { tickIcebox } from './things/icebox.ts';
import { tickFever } from './fever.ts';
import { tickTalk } from './talk.ts';
import { tickFaces } from './faces.ts';
import { newGarden, roomHasGarden } from './living/state.ts';
import { tickLiving } from './living/index.ts';

// The sim's public API stays here: everything that used to be exported from this file still is, from the file it now lives in.
export { canDo } from './action.ts';
export { HIDDEN_SCORE, MAX_CRITTERS } from './base.ts';
export { living, critterById, selectedCritter } from './critters.ts';
export { letDownBy } from './effects.ts';
export { addCritter, tickSocial } from './pair.ts';
export { roomWidth, worldGenome, objectOfClass } from './room.ts';
export { serialize, deserialize, deserializeWithNotes, asOneCritterSave } from './save.ts';
export type { LoadNotes } from './save.ts';
export { inSight, thingsInView, boredomPace, visibility } from './sight.ts';
export { quietForSleep, whyNoSleep } from './sleep.ts';
export { dollBeside } from './things/doll.ts';
export { GLIMMER_PAIRS } from './things/glimmers.ts';
export { restShare } from './things/light.ts';
export { musicPlayedSec, tooMuchMusic } from './things/music.ts';
export { plantGrowRate, plantWatered } from './things/plant.ts';
export { LAYOUT_V6, upgradeLayout } from './upgrade.ts';

/**
 * A newborn pet. `room` is what is around it: the classic room is the first three things (the tests and the older
 * measurements use it, so their numbers stay comparable); the page uses the full room. It is the room's first critter;
 * `addCritter` brings in a second (C1a).
 */
export function createSim(seed: number, genome: Genome = defaultGenome(), room: RoomName = 'classic'): SimState {
  // (H2a: a thing can start up on a shelf, as the ice box does; H1: the torch on a wall spot.)
  // (H3: the spare loaves start away.)
  const deep = (ROOMS[room].depth ?? 0) > 0;
  const objects: WorldObject[] = ROOMS[room].things.map((r, i) => {
    // (RR: and how deep into the room, in a room with depth.)
    const o = newObject(i, r.kind, r.x, r.on, deep ? (r.z ?? 0) : undefined);
    if (r.away) o.present = false;
    return o;
  });
  // (R1: the room's stoop, ladder and shelves where they start out; none in the classic room. H1: its wall spots.)
  const structure = newStructure(room);
  const wallSpots = newWallSpots(room);
  const structureZ = newStructureZ(room);
  const state: SimState = {
    version: 20,
    layout: currentLayout(),
    room,
    tick: 0,
    rng: seedRng(seed),
    critters: [newborn(0, genome, ROOMS[room].petX, 0, deep ? (ROOMS[room].petZ ?? 0) : undefined)],
    selected: 0,
    objects,
    seen: true,
    youHold: -1,
    jam: { until: -1, log: zeros(JAM_MINUTES), minute: 0 },
    plant: { grownSec: 0, wateredUntil: -1 },
    // (The world's numbers are the first critter's genes: see `worldGenome`.)
    urn: { drinks: genome.world.urnDrinks },
    glimmer: newGlimmer(),
    ...(structure ? { structure } : {}),
    ...(wallSpots ? { wallSpots } : {}),
    ...(structureZ ? { structureZ } : {}),
    // (HH6: the save names the place, in a room that is one.)
    ...(ROOMS[room].place ? { place: ROOMS[room].place.id } : {}),
  };
  // (GF, Rob 11/29: a thing the room starts lit, the Hearth's cauldron, has its fire full.)
  ROOMS[room].things.forEach((r, i) => {
    if (r.lit && objects[i].kind === 'cauldron') lightCauldron(state, objects[i]);
  });
  // (GA, GB: a room with a Garden starts with its first living things.)
  if (roomHasGarden(room)) newGarden(state);
  return state;
}

/**
 * Advance the simulation by one tick. Returns what happened, for the view.
 *
 * Each part of the tick runs for every critter still alive, first to last, before the next part (C1a), so with one critter
 * the order is exactly what it was before there could be two: what the player did, then each body and its feelings, then
 * the room's things, then what each critter does and decides, then what it learns.
 */
export function step(s: SimState, commands: readonly Command[] = []): SimEvent[] {
  const ev: SimEvent[] = [];
  // Once every critter has died nothing more happens (the page offers a new pet). Only time goes on.
  if (living(s).length === 0) {
    for (const c of commands) if (c.type === 'seen') applyCommand(s, c, ev);
    tickObjects(s, ev);
    tickMusic(s, ev);
    s.tick++;
    return ev;
  }
  for (const c of commands) applyCommand(s, c, ev);
  eachLiving(s, ev, (me) => {
    // ("no candle", landing a moment after it was said; and cry words never backed wearing thin: pass 15.)
    tickAim(s, me, ev);
    tickCryWords(s, me);
    // (Before the body's own clockwork, so a reward or a punishment is seen at its full strength.)
    tickYelp(s, me, ev);
    // (Its body's temperature first: it sets how fast each feeling climbs by itself this tick. H1.)
    tickBodyHeat(s, me);
    // (A fever warms it and speeds sore and tired: H2b.)
    tickFever(s, me, ev);
    // (EM: close to the other critter its loneliness doesn't build up at all.)
    tickChemistry(me, buildUpShare(s, me));
    // (FR: a need that shows makes it cranky, slowly.)
    tickWanting(s, me);
    tickBareView(s, me);
    tickLow(s, me, ev);
  });
  // (A critter that died just now does nothing more. With none left, the tick ends here.)
  if (living(s).length === 0) {
    s.tick++;
    return ev;
  }
  // (One is always selected: if it was the one that died, the other is.)
  if (selectedCritter(s).pet.dead) s.selected = living(s)[0].id;
  eachLiving(s, ev, (me) => tickFading(s, me));
  tickObjects(s, ev);
  // (H3: the fan bot flying along the room, and blowing out a flame it comes over; before the fire, so a candle it blew out
  // isn't lit again as if the torch had just come close.)
  tickFan(s, ev);
  // (The torch lighting what is close to it, the cauldron filling the bowl, food and drink cooling or warming: H1.)
  tickFire(s, ev);
  // (HT: the candle lanterns lit as a flame comes close.)
  tickLanterns(s, ev);
  tickFoodHeat(s);
  // (H3: what is in the ice box cooling, or going to the room's air; a kept fruit's clock stopped while it is on.)
  tickIcebox(s);
  tickPlant(s, ev);
  // (H2b: the fallen fruit going overripe, then gone.)
  tickFruit(s, ev);
  // (GA, GB: the Garden's living things: plants through their phases, animals by their instincts. Only where there is one.)
  if (s.garden) tickLiving(s, ev);
  // (H2a: the fountain fills the urn by it; the bread box follows whether a loaf is out.)
  tickFountain(s, ev);
  syncBreadBox(s);
  // (FD: bread going stale; and the plant's slow cure.)
  tickBread(s, ev);
  eachLiving(s, ev, (me) => {
    tickCure(s, me);
    tickPlantCure(s, me, ev);
  });
  tickGlimmer(s);
  // (Tilting its head over a word it is torn about, it holds still: pass 15.)
  const tilting = new Map<number, boolean>();
  eachLiving(s, ev, (me) => {
    const tilts = s.tick < me.pet.tiltUntil && !me.pet.asleep;
    tilting.set(me.id, tilts);
    if (!tilts) tickAction(s, me, ev);
    tickHolding(s, me, ev);
    tickPerch(s, me, ev);
    tickHand(s, me, ev);
    tickSeen(s, me, ev);
    tickCandle(s, me);
    tickJarGlow(s, me);
    // (HT slice 2: what an aroma within reach eases or raises: core/aroma.ts.)
    tickAroma(s, me);
    tickFountainSound(s, me);
    tickSocial(s, me, ev);
  });
  tickMusic(s, ev);
  // (LK: jealous of what the other took this tick, whichever of the two acted first; before Caution, as anything upsetting.)
  eachLiving(s, ev, (me) => tickJealous(s, me, ev));
  // (CN: after everything this tick that could hurt or frighten it, before it decides.)
  eachLiving(s, ev, (me) => tickCaution(s, me, ev));
  eachLiving(s, ev, (me) => {
    // (On the ladder a decision waits until it is off it, as NOTES says: R1 review, 11/21.)
    if (me.brain.redecideAt >= 0 && s.tick >= me.brain.redecideAt && !tilting.get(me.id) && me.pet.perch !== LADDER) {
      me.brain.redecideAt = -1;
      decide(s, me, ev);
    }
    maybeSayFeeling(s, me, ev);
    tickTraces(s, me);
    tickLearning(s, me);
  });
  // (C2: with two critters, each may tell the other something, and each hears what the other said.)
  tickTalk(s, commands, ev);
  // (C3a: each learns what the other's face means, from moments they share and what it says.)
  tickFaces(s, ev);
  // (GF: whatever moved it this tick, never left standing inside a solid thing: the Hearth's big fountain.)
  eachLiving(s, ev, (me) => keepOutOfThings(s, me));
  s.tick++;
  return ev;
}

/** Run several ticks with no player input. Handy for tests and for fast-forwarding. */
export function run(s: SimState, ticks: number): SimEvent[] {
  const all: SimEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    const ev = step(s);
    for (const e of ev) all.push(e);
  }
  return all;
}
