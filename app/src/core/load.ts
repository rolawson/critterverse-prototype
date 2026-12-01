// The rest of loading, for a save of any version once it is a room of critters: names brought up to date, anything taken out
// dropped, arrays laid out for this build, every number checked, and anything new put in.

import { ATT, DEC, addMissingInstincts } from './brain.ts';
import type { Genome } from './genome.ts';
import { defaultGenome } from './genome.ts';
import type { Critter, KindName, Layout, LayoutKey, SimState, Tract } from './types.ts';
import { BODY_FEELS, CLASSES, DRIVES, KINDS, TRAITS, VERBS, WHO, YELPS, currentLayout } from './types.ts';
import { AIR, FLOOR, GRABBABLE, HIGH_SHELF, KIND_DEFS, LADDER, LOW_SHELF, PIECES, PIECE_DEFS, NUDGE_LIMIT, ROOM_MARGIN, SLIDING, canGoOnHighFloor, canGoOnPlatform, canGoOnWall, ROOMS, classIndexFor, wallSpotIndex, canHang, hookIndex } from './world.ts';
import { JAM_MINUTES, USED_MAX, USED_NAME_MAX } from './base.ts';
import { newObject, setState, settleUp, surfaceOf } from './room.ts';
import { noCaution, sourceInRoom } from './caution.ts';
import type { LoadNotes } from './save.ts';
import { notASave } from './save.ts';
import { instinctsNewSince, renameOldNames, retireOldThings, retiredName, upgradeLayout } from './upgrade.ts';
import { afterNewThings, beforeNewThings } from './things/sources.ts';
import { lightCauldron } from './things/fire.ts';
import { BALL_SPOT, CANDLE_SPOT, DOLL_SPOT, FISHBOWL, FOUNTAIN_SPOT, GONG_SPOT, JACK_SPOT, OLD_FISHBOWL, OLD_FOUNTAIN_SPOTS, OLD_PLANT_SPOT, OLD_STEP_B_SPOTS, OLD_TORCH_POSTS, OLD_URN_SPOTS, ON_PLATFORM, PLANT_SPOT, PLATFORM_SPOT, TRAMPOLINE_SPOT, URN_SPOT, slideDistance, slideSpot, torchSpot } from './hearth.ts';
import { placeBowl } from './living/actions.ts';
import { rampDistance, rampSpot } from './ramp.ts';
import { depthOf } from './place.ts';
import { validFaceTable } from './faces.ts';
import { gardenOk, lifeOk, newGarden, roomHasGarden } from './living/state.ts';

function sameLayout(a: Layout, b: Layout): boolean {
  const same = (x: string[], y: string[]): boolean => x.length === y.length && x.every((n, i) => n === y[i]);
  return same(a.classes, b.classes) && same(a.verbs, b.verbs) && same(a.drives, b.drives) && same(a.states, b.states) && !!a.holds === !!b.holds;
}

function isLayout(l: unknown): l is Layout {
  const names = (a: unknown): boolean => Array.isArray(a) && a.every((n) => typeof n === 'string');
  const o = l as Layout;
  return !!o && typeof o === 'object' && names(o.classes) && names(o.verbs) && names(o.drives) && names(o.states) && (o.holds === undefined || typeof o.holds === 'boolean');
}

/**
 * The rest of loading, for a save of any version once it is a room of critters: names brought up to date, anything
 * taken out dropped, arrays laid out for this build, every number checked, and anything new put in.
 */
export function loadRoom(s: SimState, savedVersion: number, respread: boolean, capped: boolean): { state: SimState; notes: LoadNotes } {
  const bad = notASave;
  for (const me of s.critters) renameOldNames(s, me);
  if (!isLayout(s.layout) || (s.room !== 'classic' && s.room !== 'full' && s.room !== 'roam' && s.room !== 'hearth')) bad();
  /** The layout it was saved with, before it is brought up to date. */
  const savedLayout = s.layout;
  // Only ever upgraded, never cut down: a save naming anything this build doesn't have (made by a newer build, or
  // broken) is refused, rather than loaded with what it learned about that thing thrown away. Names must be unique.
  // The one exception is what was taken out on purpose (RETIRED): that is dropped, and the page says so.
  {
    const now = currentLayout();
    const fits = (from: string[], to: string[], kind: LayoutKey): boolean =>
      new Set(from).size === from.length && from.every((n) => to.includes(n) || retiredName(kind, n));
    if (
      !fits(savedLayout.classes, now.classes, 'classes') ||
      !fits(savedLayout.verbs, now.verbs, 'verbs') ||
      !fits(savedLayout.drives, now.drives, 'drives') ||
      !fits(savedLayout.states, now.states, 'states')
    )
      bad();
  }
  const retired = retireOldThings(s, savedLayout);
  if (!sameLayout(s.layout, currentLayout())) upgradeLayout(s, s.layout);
  // The full room is twice as wide since the tenth pass: each thing goes to its new place (a thing the pet holds stays
  // in its paws), and the pet to the middle. Walking across it takes longer, so it gives up walking over later.
  if (respread && Array.isArray(s.objects)) {
    const room = ROOMS[s.room];
    for (const o of s.objects) {
      const home = room.things.find((r) => r && o && r.kind === o.kind);
      if (!home) continue;
      o.x = home.x;
      o.homeX = home.x;
      o.vx = 0;
    }
    for (const me of s.critters) {
      me.pet.x = room.petX;
      // (A pet saved asleep wakes up where it went to sleep: on its bed, or by the doll.)
      const bed = me.pet.asleep ? s.objects.find((o) => o.cls === me.pet.attention && o.present) : undefined;
      if (bed) me.pet.x = bed.x;
      me.genome.body.approachTimeoutSec = Math.max(me.genome.body.approachTimeoutSec, defaultGenome().body.approachTimeoutSec);
    }
  }

  // The lava lamp turns on and off since the thirteenth pass: a lamp saved before that (always going) comes in off.
  let lampOff = false;
  if (Array.isArray(s.objects)) {
    for (const o of s.objects) {
      if (!o || o.kind !== 'lamp' || o.state === 'off' || o.state === 'on') continue;
      setState(o, 'off');
      lampOff = true;
    }
  }

  const numbers = (a: unknown, length: number): boolean =>
    Array.isArray(a) && a.length === length && a.every((n) => typeof n === 'number' && Number.isFinite(n));
  const tract = (t: Tract | undefined, nIn: number, nOut: number): boolean =>
    !!t &&
    t.nIn === nIn &&
    t.nOut === nOut &&
    [t.excFast, t.excSlow, t.inhFast, t.inhSlow, t.responsible].every((a) => numbers(a, nIn * nOut));
  const C = CLASSES.length;
  const V = VERBS.length;
  const W = WHO.length;
  const Y = YELPS.length;
  const D = DRIVES.length;
  const T = TRAITS.length;
  const B = BODY_FEELS.length;
  const whole = (n: unknown): boolean => typeof n === 'number' && Number.isFinite(n);
  const spellings = (a: unknown): boolean => a === undefined || (Array.isArray(a) && a.length <= 200 && a.every((x) => typeof x === 'string' && x.length <= 80));
  // (BT fixes, 11/28: an optional list of words with a tick.)
  const saidList = (a: { texts?: unknown; tick?: unknown } | undefined): boolean =>
    a === undefined ||
    (!!a && typeof a === 'object' && Array.isArray(a.texts) && a.texts.length <= 20 && a.texts.every((x) => typeof x === 'string') && Number.isInteger(a.tick));
  const unitNumbers = (a: unknown, length: number): boolean => numbers(a, length) && (a as number[]).every((n) => n >= 0 && n <= 1);
  const int = (n: unknown): boolean => Number.isInteger(n);

  // States the game itself could once reach are put right rather than refused (R1 review, 11/21): holding a thing
  // that can't be carried (it lets go), and asleep off the floor (it wakes). And holding a thing gone from the room: the
  // other critter ate the loaf in its paws (H1/H2a review, 11/21; it lets go). A refused save loses the critters.
  for (const me of s.critters) {
    if (!me?.pet || !Array.isArray(s.objects)) continue;
    const held = Number.isInteger(me.pet.holding) && me.pet.holding >= 0 ? s.objects.find((o) => o?.id === me.pet.holding) : undefined;
    if (held && (!GRABBABLE.includes(held.kind) || held.present !== true)) me.pet.holding = -1;
    // (HH: asleep up on a high floor with an area, the Hearth's deck, is asleep on a floor: kept.)
    if (me.pet.asleep === true && me.pet.perch !== FLOOR && !(me.pet.perch === HIGH_SHELF && ROOMS[s.room]?.highFloor)) me.pet.asleep = false;
    // (CN: wary of a thing no longer in the save: it isn't any more.)
    if (me.pet.caution && Number.isInteger(me.pet.caution.thing) && !sourceInRoom(s, me.pet.caution.thing)) me.pet.caution = noCaution();
    // (An action pinned to a thing no longer in the save, one an upgrade took out: it finds its thing by class again.)
    if (Number.isInteger(me.pet.target) && me.pet.target >= 0 && !s.objects.some((o) => o?.id === me.pet.target)) me.pet.target = -1;
  }

  // (FL: the high shelf is longer. One the player had put against the wall comes in from it, so its end isn't in the wall.)
  if (s.structure && typeof s.structure === 'object' && s.room in ROOMS) {
    const most = ROOMS[s.room].width - ROOM_MARGIN - PIECE_DEFS.highShelf.half;
    const least = ROOM_MARGIN + PIECE_DEFS.highShelf.half;
    if (s.structure.highShelf > most && s.structure.highShelf <= ROOMS[s.room].width) s.structure.highShelf = most;
    if (s.structure.highShelf < least && s.structure.highShelf >= 0) s.structure.highShelf = least;
  }

  /** Caution (CN): ticks left no more than it began with, wary of something in the room or of a high place. */
  const cautionOk = (me: Critter): boolean => {
    const p = me.pet;
    const c = p.caution;
    return (
      !!c &&
      (typeof c === 'object' && int(c.thing) && int(c.place) && whole(c.x) && int(c.left) && c.left >= 0 && int(c.total) && c.total >= 1 && c.left <= c.total && c.total <= 36000 && int(c.flee) && c.flee >= 0 && c.flee <= c.total && typeof c.fear === 'boolean' && typeof c.pain === 'boolean') &&
      numbers(p.jolt, 2) &&
      int(p.rose) &&
      !!p.blame &&
      int(p.blame.thing) &&
      int(p.blame.place) &&
      !!p.actedOnThing &&
      int(p.actedOnThing.id) &&
      int(p.actedOnThing.tick)
    );
  };

  /** Everything about one critter checks out, and what it holds or stands on is in the room. */
  const critterOk = (me: Critter): boolean =>
    numbers(me.chem.drives, DRIVES.length) &&
    whole(me.chem.reward) &&
    whole(me.chem.punishment) &&
    whole(me.chem.yuck) &&
    me.chem.yuck >= 0 &&
    whole(me.chem.fallLesson) &&
    me.chem.fallLesson >= 0 &&
    me.chem.fallLesson <= 1 &&
    whole(me.pet.edgeScare) &&
    me.pet.edgeScare >= 0 &&
    me.pet.edgeScare <= 1 &&
    // (CN: Caution, of a thing or a place that can be here.)
    cautionOk(me) &&
    whole(me.chem.health) &&
    me.chem.health >= 0 &&
    me.chem.health <= 1 &&
    typeof me.pet.prompted === 'boolean' &&
    typeof me.pet.ill === 'boolean' &&
    unitNumbers(me.pet.low, D) &&
    numbers(me.pet.deathClock, D) &&
    me.pet.deathClock.every((n) => n >= 0) &&
    typeof me.pet.dead === 'boolean' &&
    int(me.pet.diedOf) &&
    me.pet.diedOf >= -1 &&
    me.pet.diedOf < D &&
    (!me.pet.dead || me.pet.diedOf >= 0) &&
    int(me.pet.diedAt) &&
    int(me.pet.lastSobAt) &&
    usedCounts(me.pet.used) &&
    tract(me.brain.attention, ATT.size, C) &&
    tract(me.brain.decision, DEC.size, V) &&
    numbers(me.brain.attentionFatigue, C) &&
    numbers(me.brain.actionFatigue, V) &&
    numbers(me.brain.heardNoun, C) &&
    numbers(me.brain.heardVerb, V) &&
    numbers(me.brain.pointed, C) &&
    int(me.brain.drawn) &&
    me.brain.drawn >= 0 &&
    me.brain.drawn <= 5 &&
    numbers(me.brain.shown, C) &&
    whole(me.brain.called) &&
    whole(me.brain.selected) &&
    numbers(me.brain.tried, V) &&
    numbers(me.brain.attentionScores, C) &&
    numbers(me.brain.actionScores, V) &&
    whole(me.brain.redecideAt) &&
    numbers(me.lang.nounTrace, C) &&
    numbers(me.lang.verbTrace, V) &&
    unitNumbers(me.lang.yelpTrace, Y) &&
    !!me.lang.listening &&
    whole(me.lang.listening.tick) &&
    numbers(me.lang.listening.noun, C) &&
    numbers(me.lang.listening.verb, V) &&
    numbers(me.lang.listening.who, W) &&
    unitNumbers(me.lang.listening.feel, D) &&
    unitNumbers(me.lang.listening.yelp, Y) &&
    // (H1: traits, and its body hot or cold.)
    unitNumbers(me.lang.listening.trait, T) &&
    unitNumbers(me.lang.listening.body, B) &&
    !!me.lang.pending &&
    Array.isArray(me.lang.pending.texts) &&
    me.lang.pending.texts.every((t) => typeof t === 'string') &&
    whole(me.lang.pending.since) &&
    whole(me.lang.pending.until) &&
    whole(me.lang.pending.holdUntil) &&
    typeof me.lang.pending.guessing === 'boolean' &&
    (me.lang.pending.byScold === undefined || typeof me.lang.pending.byScold === 'boolean') &&
    Array.isArray(me.lang.words) &&
    me.lang.words.every(
      (w) =>
        !!w &&
        typeof w.text === 'string' &&
        numbers(w.noun, C) &&
        numbers(w.verb, V) &&
        numbers(w.who, W) &&
        unitNumbers(w.feel, D) &&
        unitNumbers(w.yelp, Y) &&
        unitNumbers(w.trait, T) &&
        unitNumbers(w.body, B) &&
        whole(w.timesHeard) &&
        typeof w.known === 'boolean' &&
        // How the player spelled it (tenth pass). Older saves have none.
        (w.spelling === undefined || (typeof w.spelling === 'string' && w.spelling.length <= 80)) &&
        // Near-words (11/21): optional lists of spellings. Older saves have none.
        spellings(w.alsoSpelled) &&
        spellings(w.keptApart) &&
        // Pass 15: optional doubt, and a cry word's pull and the hearing it waits to see backed.
        (w.doubtUntil === undefined || int(w.doubtUntil)) &&
        (w.pull === undefined || (whole(w.pull) && w.pull >= 0 && w.pull <= 1)) &&
        (w.cryHeardAt === undefined || int(w.cryHeardAt)) &&
        // (TF: it was once its name. Older saves have none.)
        (w.wasName === undefined || typeof w.wasName === 'boolean') &&
        // (11/22, the teaching report: when it first heard it, and how it was learned. Older saves have neither.)
        (w.heardAt === undefined || int(w.heardAt)) &&
        // (BT: how many times it was said tapped. Older saves have none.)
        (w.tapped === undefined || (!!w.tapped && typeof w.tapped === 'object' && int(w.tapped.at) && typeof w.tapped.again === 'boolean')) &&
        // (BT fixes, 11/28: goes running toward a cry word. Older saves have none.)
        (w.moveGoes === undefined ||
          (!!w.moveGoes && typeof w.moveGoes === 'object' && int(w.moveGoes.cry) && w.moveGoes.cry >= 0 && w.moveGoes.cry < Y && int(w.moveGoes.n) && w.moveGoes.n >= 0 && int(w.moveGoes.at))) &&
        (w.learnedIn === undefined ||
          (!!w.learnedIn && typeof w.learnedIn === 'object' && int(w.learnedIn.goes) && w.learnedIn.goes >= 0 && whole(w.learnedIn.sec) && w.learnedIn.sec >= 0)),
    ) &&
    // (11/22, the teaching report: the command it is carrying out, if any, and how the latest went.)
    !!me.pet.told &&
    typeof me.pet.told === 'object' &&
    int(me.pet.told.verb) &&
    me.pet.told.verb >= -1 &&
    me.pet.told.verb < V &&
    int(me.pet.told.at) &&
    Array.isArray(me.pet.obeyed) &&
    me.pet.obeyed.length <= 200 &&
    me.pet.obeyed.every((n) => n === 0 || n === 1) &&
    !!me.lang.lastKnown &&
    Array.isArray(me.lang.lastKnown.texts) &&
    me.lang.lastKnown.texts.length <= 20 &&
    me.lang.lastKnown.texts.every((x) => typeof x === 'string') &&
    int(me.lang.lastKnown.tick) &&
    // (BT fixes, 11/28: the last thing said, and the words the last Pat answered. Older saves have neither.)
    saidList(me.lang.lastSaid) &&
    saidList(me.lang.patAnswered) &&
    !!me.lang.actedOn &&
    Array.isArray(me.lang.actedOn.texts) &&
    me.lang.actedOn.texts.length <= 20 &&
    me.lang.actedOn.texts.every((x) => typeof x === 'string') &&
    int(me.lang.actedOn.tick) &&
    int(me.lang.actedOn.action) &&
    me.lang.actedOn.action >= 0 &&
    me.lang.actedOn.action < V &&
    int(me.lang.actedOn.cls) &&
    me.lang.actedOn.cls >= -1 &&
    me.lang.actedOn.cls < C &&
    !!me.lang.aim &&
    int(me.lang.aim.at) &&
    int(me.lang.aim.cls) &&
    me.lang.aim.cls >= -1 &&
    me.lang.aim.cls < C &&
    whole(me.lang.aim.amount) &&
    me.lang.aim.amount >= 0 &&
    me.lang.aim.amount <= 1 &&
    int(me.pet.tiltUntil) &&
    (me.lang.pending.near === undefined ||
      (!!me.lang.pending.near && typeof me.lang.pending.near.heard === 'string' && typeof me.lang.pending.near.word === 'string')) &&
    whole(me.pet.x) &&
    // (RR: how deep into the room it stands, in a room with depth and only there. An old save has none: depth 0.)
    depthOk(s, me.pet.z) &&
    (me.pet.caution.z === undefined || depthOk(s, me.pet.caution.z)) &&
    whole(me.pet.facing) &&
    int(me.pet.attention) &&
    me.pet.attention >= -1 &&
    me.pet.attention < C &&
    int(me.pet.action) &&
    me.pet.action >= 0 &&
    me.pet.action < V &&
    (me.pet.phase === 'approach' || me.pet.phase === 'act') &&
    int(me.pet.phaseTicks) &&
    typeof me.pet.effectDone === 'boolean' &&
    // (The thing its action is about: none, or one of the room's. H2b review, 11/21.)
    int(me.pet.target) &&
    (me.pet.target === -1 || s.objects.some((o) => o?.id === me.pet.target)) &&
    int(me.pet.actionStartedAt) &&
    whole(me.pet.said.tick) &&
    int(me.pet.lastSpokeAt) &&
    int(me.pet.lastPattedAt) &&
    int(me.pet.lastScoldedAt) &&
    int(me.pet.previousAction) &&
    me.pet.previousAction >= 0 &&
    me.pet.previousAction < V &&
    !!me.pet.said &&
    typeof me.pet.said.text === 'string' &&
    whole(me.pet.calledAt) &&
    !!me.pet.lastYelp &&
    int(me.pet.lastYelp.kind) &&
    me.pet.lastYelp.kind >= -1 &&
    me.pet.lastYelp.kind < Y &&
    whole(me.pet.lastYelp.tick) &&
    int(me.pet.yelpReadyAt) &&
    int(me.pet.lastFeltAt) &&
    typeof me.pet.handFed === 'boolean' &&
    typeof me.pet.startled === 'boolean' &&
    // The thing in the player's hand is one that is there, and not in the pet's mouth.
    (s.youHold === -1 || s.objects.some((o) => o.id === s.youHold && o.present && o.kind !== 'hand' && o.id !== me.pet.holding)) &&
    // A thing up on a platform (or a shelf: R1) is on one that is there, and is a thing that can go up.
    // (H1: a wall spot holds only the torch.)
    // (H3: the fan bot is in the air, and nothing else is.)
    s.objects.every((o) => (o.kind === 'fan' ? o.on === AIR : o.on === FLOOR || (o.on !== AIR && (surfaceOf(s, o.on)?.area ? canGoOnHighFloor(o.kind) : canGoOnPlatform(o.kind)) && o.id !== me.pet.holding && !!surfaceOf(s, o.on) && (wallSpotIndex(o.on) < 0 || canGoOnWall(o.kind)) && (hookIndex(o.on) < 0 || canHang(o.kind))))) &&
    int(me.pet.holding) &&
    (me.pet.holding === -1 || s.objects.some((o) => o.id === me.pet.holding && o.present && GRABBABLE.includes(o.kind))) &&
    typeof me.pet.asleep === 'boolean' &&
    int(me.pet.wakeAt) &&
    // Asleep, it is doing "sleep" (or still walking over to its bed to do it).
    (!me.pet.asleep || VERBS[me.pet.action] === 'sleep') &&
    int(me.pet.perch) &&
    // (On the floor, the platform, the high shelf or the ladder: R1.)
    (me.pet.perch === FLOOR || (me.pet.perch === LADDER ? !!s.structure : !!surfaceOf(s, me.pet.perch) && me.pet.perch !== LOW_SHELF && me.pet.perch !== AIR && wallSpotIndex(me.pet.perch) < 0 && hookIndex(me.pet.perch) < 0)) &&
    // (Its temperature, H1: 0 to 1.)
    whole(me.pet.temp) &&
    me.pet.temp >= 0 &&
    me.pet.temp <= 1 &&
    // (A fever, H2b: seconds of it left, and the warmth it has brought, no more than its share of the way to hot.)
    whole(me.pet.fever) &&
    me.pet.fever >= 0 &&
    me.pet.fever <= 3600 &&
    whole(me.pet.feverWarmth) &&
    me.pet.feverWarmth >= 0 &&
    me.pet.feverWarmth <= 0.5 &&
    // (Never asleep up there: it would fall. HH: but on the Hearth's deck, a railed floor, yes.)
    (me.pet.perch === FLOOR || !me.pet.asleep || (me.pet.perch === HIGH_SHELF && !!ROOMS[s.room].highFloor)) &&
    whole(me.pet.up) &&
    (me.pet.round === undefined || me.pet.round === 1 || me.pet.round === -1) &&
    me.pet.up >= 0 &&
    me.pet.up <= 100 &&
    // (HH: or sliding down the room's slide.)
    (me.pet.ladder === 0 || me.pet.ladder === 1 || me.pet.ladder === -1 || (me.pet.ladder === SLIDING && !!ROOMS[s.room].slide)) &&
    (me.pet.ladder !== 0) === (me.pet.perch === LADDER) &&
    int(me.pet.squeaksHeard) &&
    me.pet.squeaksHeard >= 0 &&
    int(me.pet.squeakAt) &&
    // (GF step B: the last loud sound it heard.)
    (me.pet.heard === undefined || (!!me.pet.heard && int(me.pet.heard.id) && int(me.pet.heard.at) && whole(me.pet.heard.pull))) &&
    Array.isArray(me.pet.patsAsleep) &&
    me.pet.patsAsleep.length <= 20 &&
    me.pet.patsAsleep.every((t) => Number.isInteger(t)) &&
    (me.pet.tasted === undefined || (Array.isArray(me.pet.tasted) && me.pet.tasted.length <= KINDS.length && me.pet.tasted.every((k) => (KINDS as readonly string[]).includes(k)))) &&
    (me.pet.wordsAsleep === undefined || (Array.isArray(me.pet.wordsAsleep) && me.pet.wordsAsleep.length <= 20 && me.pet.wordsAsleep.every((t) => Number.isInteger(t)))) &&
    int(me.pet.cureUntil) &&
    numbers(me.pet.cureDrives, D) &&
    int(me.pet.plantCureUntil) &&
    expectations(me.pet.expects, D) &&
    !!me.pet.letDown &&
    (me.pet.letDown.kind === '' || (KINDS as readonly string[]).includes(me.pet.letDown.kind)) &&
    int(me.pet.letDown.drive) &&
    me.pet.letDown.drive >= -1 &&
    me.pet.letDown.drive < D &&
    int(me.pet.letDown.until) &&
    // (NP: what didn't work lately, and the last try judged.)
    usedCounts(me.pet.unpaid) &&
    !!me.pet.judged &&
    int(me.pet.judged.verb) &&
    int(me.pet.judged.cls) &&
    int(me.pet.judged.at) &&
    // (How much it likes the other critter: C1a. A save from before has it filled in.)
    !!me.social &&
    whole(me.social.affinity) &&
    me.social.affinity >= 0 &&
    me.social.affinity <= 1 &&
    // (LK: company added up, and whether the other was walking: optional.)
    (me.social.company === undefined || (whole(me.social.company) && me.social.company >= 0)) &&
    (me.social.sawMoving === undefined || typeof me.social.sawMoving === 'boolean') &&
    // (C3a: what the other's faces mean to it. A save from before has none: an empty table.)
    validFaceTable(me.social.faces) &&
    // (C3b: what it caught of each feeling, when a face last caught its eye, its last gift. Optional.)
    (me.social.caught === undefined || (Array.isArray(me.social.caught) && me.social.caught.length === DRIVES.length && me.social.caught.every((v) => whole(v) && v >= 0 && v <= 1))) &&
    (me.social.faceCaughtAt === undefined || int(me.social.faceCaughtAt)) &&
    (me.social.gave === undefined || (!!me.social.gave && int(me.social.gave.id) && int(me.social.gave.at))) &&
    // (C3c: the urge to teach, 0 to 1 here: the cap is the genome's and is kept by the rules; what it last taught, and when.)
    (me.social.urge === undefined || (whole(me.social.urge) && me.social.urge >= 0 && me.social.urge <= 1)) &&
    (me.social.taught === undefined || (!!me.social.taught && int(me.social.taught.cls) && me.social.taught.cls >= 0 && me.social.taught.cls < CLASSES.length && typeof me.social.taught.text === 'string' && int(me.social.taught.at))) &&
    (me.social.taughtAt === undefined || int(me.social.taughtAt));
  const objectIds = new Set(Array.isArray(s.objects) ? s.objects.map((o) => o?.id) : []);
  const ok =
    whole(s.tick) &&
    whole(s.rng) &&
    typeof s.seen === 'boolean' &&
    int(s.youHold) &&
    !!s.jam &&
    int(s.jam.until) &&
    numbers(s.jam.log, JAM_MINUTES) &&
    int(s.jam.minute) &&
    Array.isArray(s.objects) &&
    s.objects.every(
      (o) =>
        !!o &&
        whole(o.x) &&
        depthOk(s, o.z) &&
        depthOk(s, o.homeZ) &&
        whole(o.vx) &&
        (o.vz === undefined || whole(o.vz)) &&
        whole(o.homeX) &&
        whole(o.returnsAt) &&
        typeof o.present === 'boolean' &&
        (KINDS as readonly string[]).includes(o.kind) &&
        typeof o.state === 'string' &&
        (KIND_DEFS[o.kind].states.length === 0 ? o.state === '' : KIND_DEFS[o.kind].states.includes(o.state)) &&
        int(o.id) &&
        int(o.cls) &&
        o.cls === classIndexFor(o.kind, o.state) &&
        int(o.on) &&
        int(o.catchAt) &&
        whole(o.catchPull) &&
        // (The other critter is never one of the room's things: C1a.)
        o.kind !== 'critter' &&
        (o.movedBy === undefined || int(o.movedBy)) &&
        (o.rangAt === undefined || int(o.rangAt)) &&
        // (H1: food's temperature, 0 to 1; a candle by the torch; a bowl waiting at the cauldron.)
        (o.temp === undefined || (whole(o.temp) && o.temp >= 0 && o.temp <= 1)) &&
        // (11/22: the cauldron's own warmth, 0 to 1. Only the cauldron has one.)
        (o.warmth === undefined || (o.kind === 'cauldron' && whole(o.warmth) && o.warmth >= 0 && o.warmth <= 1)) &&
        // (GF: when the cauldron's fire burns out, while it is lit. Only the cauldron has one.)
        (o.burnsOutAt === undefined || (o.kind === 'cauldron' && int(o.burnsOutAt))) &&
        // (TE: when a leaf used up has grown back. Only a leaf has one.)
        (o.growsAt === undefined || (o.kind === 'leaf' && int(o.growsAt))) &&
        // (FD: how long a loaf has aged. Only a loaf has one.)
        (o.agedSec === undefined || (o.kind === 'bread' && whole(o.agedSec) && o.agedSec >= 0)) &&
        // (HT: a food's time in the switched-on ice box, and the tick its grace after it ends.)
        (o.chill === undefined || (whole(o.chill) && o.chill >= 0)) &&
        (o.graceUntil === undefined || int(o.graceUntil)) &&
        (o.byFire === undefined || typeof o.byFire === 'boolean') &&
        (o.fillsAt === undefined || int(o.fillsAt)) &&
        // (H2b: a fruit off the plant has the tick it fell, no later than now; one on the plant is away. Only fruit fall.)
        (o.fellAt === undefined || (o.kind === 'fruit' && int(o.fellAt) && o.fellAt <= s.tick)) &&
        (o.kind !== 'fruit' || !o.present || o.fellAt !== undefined) &&
        // (H3: the fan bot's way while it flies.)
        (o.dir === undefined || (o.kind === 'fan' && (o.dir === 1 || o.dir === -1))) &&
        // (GA, GB: a living thing's state, sound; only on a thing of the room's Garden.)
        (o.life === undefined || lifeOk(o, objectIds)),
    ) &&
    gardenOk(s) &&
    // (HT slice 3: night, slice 5's button's; nothing sets it yet.)
    (s.night === undefined || typeof s.night === 'boolean') &&
    new Set(s.objects.map((o) => o.id)).size === s.objects.length &&
    // (The room's structure, R1: where each piece is, inside the walls; the room has it exactly when its kind of room does.)
    (s.structure === undefined
      ? !ROOMS[s.room].structure
      : !!ROOMS[s.room].structure && !!s.structure && typeof s.structure === 'object' && PIECES.every((k) => whole(s.structure![k]) && s.structure![k] >= 0 && s.structure![k] <= ROOMS[s.room].width)) &&
    // (RR: how deep each piece is, in a room with depth and only there.)
    (s.structureZ === undefined
      ? !((ROOMS[s.room].depth ?? 0) > 0 && ROOMS[s.room].structureZ)
      : (ROOMS[s.room].depth ?? 0) > 0 && !!ROOMS[s.room].structureZ && !!s.structureZ && typeof s.structureZ === 'object' && PIECES.every((k) => depthOk(s, s.structureZ![k]) && s.structureZ![k] !== undefined)) &&
    // (The wall spots, H1: as many as its kind of room has, each inside the walls.)
    (s.wallSpots === undefined
      ? !ROOMS[s.room].wallSpots
      : Array.isArray(s.wallSpots) && s.wallSpots.length === (ROOMS[s.room].wallSpots?.length ?? 0) && s.wallSpots.every((x) => whole(x) && x >= 0 && x <= ROOMS[s.room].width)) &&
    // (HH6: the place it names is its room's, when its room is one; old saves name none.)
    (s.place === undefined || s.place === ROOMS[s.room].place?.id) &&
    !!s.plant &&
    whole(s.plant.grownSec) &&
    s.plant.grownSec >= 0 &&
    int(s.plant.wateredUntil) &&
    !!s.urn &&
    int(s.urn.drinks) &&
    s.urn.drinks >= 0 &&
    s.urn.drinks <= 100 &&
    // (The urn looks empty exactly when it has no drinks left.)
    s.objects.every((o) => o.kind !== 'urn' || (o.state === 'empty') === (s.urn.drinks === 0)) &&
    !!s.glimmer &&
    typeof s.glimmer.dollBedArmed === 'boolean' &&
    int(s.glimmer.dollBedApartSince) &&
    Array.isArray(s.glimmer.shows) &&
    s.glimmer.shows.length <= 10 &&
    s.glimmer.shows.every((g) => !!g && Array.isArray(g.ids) && g.ids.every((id) => int(id)) && int(g.window) && int(g.until)) &&
    sameLayout(s.layout, currentLayout()) &&
    s.critters.every(critterOk) &&
    // (Two critters never hold the same thing.)
    new Set(s.critters.map((c) => c.pet.holding).filter((h) => h >= 0)).size === s.critters.filter((c) => c.pet.holding >= 0).length;
  if (!ok) bad();
  // (How high each critter stands follows from its place: R1.)
  for (const me of s.critters) settleUp(s, me);
  // (HH, Rob's second play: the Hearth's deck is at 40, was 28, and the landing at 20, was 14. On the deck it stands at
  // the deck's height already, by its place. On the ramp or the slide it is as high as the ramp or the slide is where it
  // is, so one saved at the old heights comes in at the new, not inside the planks or floating under them.)
  for (const me of s.critters) {
    if (me.pet.perch !== LADDER) continue;
    const room = ROOMS[s.room];
    const up = me.pet.ladder === SLIDING && room.slide ? slideSpot(room.slide, slideDistance(room.slide, me.pet.x, depthOf(me.pet))).up : room.ramp ? rampSpot(room.ramp, rampDistance(room.ramp, me.pet.x, depthOf(me.pet))).up : undefined;
    // (GF: a height it was saved at that is already the ramp's, give or take a rounding, is kept as it was, so a save
    // loads back exactly.)
    if (up !== undefined && !(Math.abs(up - me.pet.up) < 1e-9)) me.pet.up = up;
  }

  // (H2a, with no new version: the full room's apple becomes the loaf, and the ice box's and the fountain's numbers are
  // checked. See things/sources.ts.)
  const breadForApple = beforeNewThings(s, respread);
  // Anything its room has that it was saved without (a pet from before the candle) is put in the room, where a
  // newborn would find it.
  const addedThings: KindName[] = [];
  let nextId = s.objects.reduce((m, o) => Math.max(m, o.id), -1) + 1;
  const had = new Map<KindName, number>();
  for (const o of s.objects) had.set(o.kind, (had.get(o.kind) ?? 0) + 1);
  const seen = new Map<KindName, number>();
  for (const r of ROOMS[s.room].things) {
    // (As many of each kind as its room has: two fruit, H2b. H3: the ones it lacks are the room's last of that kind, so a
    // save with its one loaf gets the spare loaves, away, not a second loaf out.)
    const j = seen.get(r.kind) ?? 0;
    seen.set(r.kind, j + 1);
    if (j < (had.get(r.kind) ?? 0)) continue;
    // (On the level its room puts it: the torch on its wall spot, H1.)
    const o = newObject(nextId++, r.kind, r.x, r.on !== undefined && surfaceOf(s, r.on) ? r.on : FLOOR, (ROOMS[s.room].depth ?? 0) > 0 ? (r.z ?? 0) : undefined);
    // (H3: a spare loaf comes in away, as a new room has it.)
    if (r.away) o.present = false;
    s.objects.push(o);
    if (!addedThings.includes(r.kind)) addedThings.push(r.kind);
  }
  // (H2a: the ice box up on the low shelf, and the bread box following the loaf.)
  afterNewThings(s, addedThings);
  // (GA, GB: a Hearth saved before the Garden gets its Garden now: its first living things, from the pools just put in.)
  if (!s.garden && roomHasGarden(s.room)) newGarden(s);
  // (GF: a Hearth saved before GF has its fountain in the pantry, small: out by the gate now, three times as wide, and
  // the urn beside it if it still stood where it started; the plant, with its fruit, leaves and flower, off the
  // fountain's new spot. Moved anywhere else, they stay where they were put.)
  if (s.room === 'hearth') {
    const at = (o: { x: number; z?: number }, p: { x: number; z: number }): boolean => o.x === p.x && o.z === p.z;
    for (const o of s.objects) {
      const to =
        o.kind === 'fountain' && OLD_FOUNTAIN_SPOTS.some((p) => at(o, p)) ? FOUNTAIN_SPOT
        : o.kind === 'urn' && OLD_URN_SPOTS.some((p) => at(o, p)) ? URN_SPOT
        // (The plant within a nudge of where it stood: under the fountain now.)
        : ['plant', 'fruit', 'leaf', 'flower'].includes(o.kind) && Math.hypot(o.x - OLD_PLANT_SPOT.x, (o.z ?? 0) - OLD_PLANT_SPOT.z) <= NUDGE_LIMIT ? PLANT_SPOT
        : undefined;
      if (!to || o.on !== FLOOR) continue;
      o.x = to.x;
      o.z = to.z;
      o.homeX = to.x;
      o.homeZ = to.z;
    }
    stepCSpots(s);
  }
  // (GF, Rob 11/29: a cauldron saved lit, before its fire burnt down by itself, has a full fire.)
  for (const o of s.objects) if (o.kind === 'cauldron' && o.state === 'lit' && typeof o.burnsOutAt !== 'number') lightCauldron(s, o);

  // A pet born before the 5th pass has no urge to eat when hungry, so it would never feed itself however long it
  // was played with: give it that one instinct, and nothing else, so an old pet otherwise behaves as it did.
  // Only for a save made before this build (version 6). The eating fix did not change the save version, and later
  // builds re-saved old pets as version 4 or 5 with their old genome, so the version alone can't tell a pet born
  // before the fix; but a pet saved by this build or later is never changed on load, so a replay stays exact.
  const eatingUrge = defaultGenome().brain.instincts.filter((g) => g.tract === 'decision' && g.input === 'feel:hunger' && g.output === 'eat');
  const added: Genome['brain']['instincts'] = [];
  for (const me of s.critters) {
    if (savedVersion < 6) added.push(...addMissingInstincts(me.genome, me.brain.attention, me.brain.decision, eatingUrge));
    // Listening for words about anything new since it was saved: a newborn is born with these, and without them a word
    // for the candle could never turn its head. Only for what is new, so nothing it already had is touched.
    if (!sameLayout(savedLayout, currentLayout())) {
      for (const g of addMissingInstincts(me.genome, me.brain.attention, me.brain.decision, instinctsNewSince(savedLayout), true)) added.push(g);
    }
  }
  // The player's hand is wherever the pointer is now, not where it was when the pet was saved: it starts away.
  for (const o of s.objects) if (o.kind === 'hand') o.present = false;
  // Nothing is in the player's hand when the page opens.
  s.youHold = -1;
  // The page says when it is in view; until it does, it is.
  s.seen = true;
  const notes: LoadNotes = {
    gaveEatingUrge: added.some((g) => g.tract === 'decision' && g.input === 'feel:hunger' && g.output === 'eat' && g.weight > 0),
    eased: capped,
    addedInstincts: added.map((g) => `${g.input} -> ${g.output}`),
    addedThings,
    removedThings: retired.removed,
    forgotWords: retired.forgot,
    respread,
    lampOff,
    breadForApple,
  };
  return { state: s, notes };
}

/**
 * GF step C (Rob, 11/29: "a thing still where the last build put it moves to its new spot; a thing Rob moved himself
 * stays where he put it"): in a Hearth, each of the things that moved in step C, still at its step B spot (hearth.ts
 * `OLD_STEP_B_SPOTS`, on its level), goes to its new one: the gong, the platform, the trampoline, the doll and the candle
 * up on the deck, the jack and the ball by the tree; the lamp and the jambox onto the platform, if it is at its new spot.
 * The torch and its wall spot, still at either old post by the fire ring (45 degrees before step C, 115 after), go to
 * the front-right standing stone (GF, Rob 11/29; hearth.ts `TORCH_STONE`, `OLD_TORCH_POSTS`); a torch carried
 * elsewhere stays, its wall spot with it. The fishbowl, still at its first spot,
 * moves with its fish (`placeBowl`). (The fountain and the urn: `OLD_FOUNTAIN_SPOTS`, above.)
 */
function stepCSpots(s: SimState): void {
  const at = (o: { x: number; z?: number }, p: { x: number; z: number }): boolean => o.x === p.x && o.z === p.z;
  const place = (o: { x: number; z?: number; homeX: number; homeZ?: number; on: number }, to: { x: number; z: number }, on: number): void => {
    o.x = to.x;
    o.z = to.z;
    o.homeX = to.x;
    o.homeZ = to.z;
    o.on = on;
  };
  const NEW: Partial<Record<KindName, { x: number; z: number }>> = { gong: GONG_SPOT, platform: PLATFORM_SPOT, trampoline: TRAMPOLINE_SPOT, doll: DOLL_SPOT, candle: CANDLE_SPOT, jack: JACK_SPOT, ball: BALL_SPOT };
  const OLD = OLD_STEP_B_SPOTS as Partial<Record<KindName, { x: number; z: number }>>;
  for (const o of s.objects) {
    const old = OLD[o.kind];
    const to = NEW[o.kind];
    const wasOn = o.kind === 'candle' ? HIGH_SHELF : FLOOR;
    if (!old || !to || !at(o, old) || o.on !== wasOn) continue;
    place(o, to, o.kind === 'candle' || o.kind === 'doll' ? HIGH_SHELF : FLOOR);
  }
  const platform = s.objects.find((o) => o.kind === 'platform' && o.present && at(o, PLATFORM_SPOT));
  for (const o of s.objects) {
    if ((o.kind !== 'lamp' && o.kind !== 'jambox') || !platform) continue;
    const old = OLD_STEP_B_SPOTS[o.kind];
    if (at(o, old) && o.on === FLOOR) place(o, { x: platform.x + ON_PLATFORM[o.kind], z: platform.z ?? 0 }, platform.id);
  }
  const near = (a: number | undefined, b: number): boolean => typeof a === 'number' && Math.abs(a - b) < 1e-6;
  const stone = torchSpot();
  if (s.wallSpots && OLD_TORCH_POSTS.some((p) => near(s.wallSpots![0], p.x))) s.wallSpots[0] = stone.x;
  for (const o of s.objects) if (o.kind === 'torch' && OLD_TORCH_POSTS.some((p) => near(o.x, p.x) && near(o.z, p.z))) place(o, stone, o.on);
  const g = s.garden;
  if (g && (g.bowl.x === undefined || (g.bowl.x === OLD_FISHBOWL.x && g.bowl.z === OLD_FISHBOWL.z))) placeBowl(s, OLD_FISHBOWL, FISHBOWL.x, FISHBOWL.z);
}

/** A save's expectations: by name, a number a feeling, finite and not negative, and not too many. */
/** A depth (RR): a number inside its room's floor, in a room with depth; none at all in a room without. */
function depthOk(s: SimState, z: unknown): boolean {
  const deep = ROOMS[s.room].depth ?? 0;
  if (z === undefined) return true;
  return deep > 0 && typeof z === 'number' && Number.isFinite(z) && z >= 0 && z <= deep;
}

function expectations(x: unknown, n: number): boolean {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return false;
  const entries = Object.entries(x as Record<string, unknown>);
  return entries.length <= USED_MAX && entries.every(([k, v]) => k.length <= USED_NAME_MAX && Array.isArray(v) && v.length === n && v.every((y) => typeof y === 'number' && Number.isFinite(y) && y >= 0));
}

/** A save's counts: names to how used it is, finite and not negative, and not too many. */
function usedCounts(u: unknown): boolean {
  if (!u || typeof u !== 'object' || Array.isArray(u)) return false;
  const entries = Object.entries(u as Record<string, unknown>);
  return entries.length <= USED_MAX && entries.every(([k, v]) => k.length <= USED_NAME_MAX && typeof v === 'number' && Number.isFinite(v) && v >= 0);
}
