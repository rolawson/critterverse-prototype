// The genome: every number that could differ between two pets.
// There is no breeding yet, but the simulation never uses a tunable number
// that isn't read from here. Breeding later means mixing two of these objects,
// not rewriting the simulation.
//
// Times are in seconds so the numbers stay readable. The core converts to ticks.

import type { DriveName, VerbName } from './types.ts';

export interface DriveGene {
  /** Level at birth, 0 to 1. */
  start: number;
  /** How fast it builds up by itself, per second. Building up this way is not punished. */
  driftPerSec: number;
  /** How fast it fades by itself. 0 means it never fades on its own. */
  halfLifeSec: number;
}

/**
 * An inborn connection weight, so a newborn is not a complete blank.
 * Inputs: "bias", "see:ball", "feel:hunger", "feel:hunger+see:food", "hear:push".
 * A positive weight pushes toward the output, a negative one holds it back.
 */
export interface InstinctGene {
  tract: 'attention' | 'decision';
  input: string;
  output: string;
  weight: number;
}

export interface Genome {
  version: 1;

  chem: {
    drives: Record<DriveName, DriveGene>;
    rewardHalfLifeSec: number;
    punishmentHalfLifeSec: number;
    /** Reward released per unit a drive actually falls. */
    rewardPerDriveDrop: number;
    /** Punishment released per unit a drive is pushed up by something that happened. */
    punishmentPerDriveRise: number;
    /** A pat eases loneliness by this much (reward follows from the drop). */
    patLonelinessRelief: number;
    /** A pat always carries at least this much reward, even when the pet isn't lonely. */
    patRewardFloor: number;
    /** A scolding raises distress by this much (punishment follows from the rise). */
    scoldDistress: number;
    /** A scolding always carries at least this much punishment. */
    scoldPunishmentFloor: number;
    /** Being spoken to is a little company: each thing the player says eases loneliness by this much. */
    voiceLonelinessRelief: number;
    health: {
      start: number;
      /** How much each drive wears on its health when it stays too high. 0 means that drive never makes it ill. */
      needs: Record<DriveName, number>;
      /** A need starts to wear on its health above this level. */
      strainAbove: number;
      /** Health lost per second with one need at its worst. */
      lossPerSec: number;
      /** Health comes back only while every need that matters is below this. */
      recoverBelow: number;
      gainPerSec: number;
      /** It falls ill below this, and is well again above the other. */
      illBelow: number;
      wellAbove: number;
    };
  };

  brain: {
    /** How far one unit of reward or punishment moves a fully responsible connection. */
    learnRate: number;
    /** How fast the "recently responsible" marker fades. */
    responsibleHalfLifeSec: number;
    /** How fast a fast weight drifts back toward the slow weight. */
    fastWeightFadeHalfLifeSec: number;
    /** Share of each fast-weight jump that ends up in the slow weight for good. */
    slowWeightKeep: number;
    /** Randomness added to each action's score. This is the pet's curiosity. */
    decisionNoise: number;
    attentionNoise: number;
    /** Activity of the always-on input. Lower means learning generalises less across situations. */
    biasActivity: number;
    /** Activity of the "I see a ball" inputs. Lower means habits tied to an object, whatever the mood, stay weaker. */
    seeActivity: number;
    /** Doing the same thing again gets a little less appealing each time, for a while. */
    actionFatigueStep: number;
    actionFatigueHalfLifeSec: number;
    /** Bonus for carrying on looking at the same thing. */
    attentionStickiness: number;
    attentionFatigueStep: number;
    attentionFatigueHalfLifeSec: number;
    /** Nearby things draw the eye. */
    proximityPull: number;
    /**
     * Over how many room units that pull fades to nothing. (It was the room's width, 100, until the tenth pass made
     * the room twice as wide: a thing at the far end of the big room now has no pull at all.)
     */
    proximityRange: number;
    /** Moving things draw the eye. */
    movementPull: number;
    /** The player pointing at something draws the eye. */
    pointPull: number;
    pointHalfLifeSec: number;
    /** How loud a heard word is as an input to the brain. */
    wordPull: number;
    heardHalfLifeSec: number;
    /** Pause between hearing or being pointed at something and reacting. */
    reactionSec: number;
    instincts: InstinctGene[];
  };

  lang: {
    /** How much one hearing strengthens a word's link to what is present. */
    learnUp: number;
    /** How much one hearing weakens the word's links to what is absent. */
    learnDown: number;
    /** A firmly known word changes more slowly. 0 = no protection, 1 = frozen once fully known. */
    stability: number;
    /** A new word sticks less to a thing that already has a word. */
    mutualExclusivity: number;
    /** A word's strongest meaning suppresses its other meanings. */
    oneMeaningPerWord: number;
    /** Link strength at which the pet treats a word as known and starts using it. */
    knownThreshold: number;
    /** Links weaker than this don't move the pet at all when the word is heard. */
    quietBelow: number;
    /** A known word stays known until it drops this far below the threshold, so it doesn't flicker. */
    knownSlack: number;
    /** A heard word makes the pet stop and think again only if its link is at least this strong. */
    reactAbove: number;
    /** How long "what I was just looking at / doing" stays available to pin a word on. */
    traceHalfLifeSec: number;
    /** How much the action stands out, for word learning, in each situation. */
    verbSalienceActing: number;
    verbSalienceMoving: number;
    verbSalienceApproaching: number;
    verbSalienceWaiting: number;
    /** How much the thing it is looking at stands out when the player has NOT pointed at anything. */
    nounSalienceUnpointed: number;
    /** Pointing at a thing makes it the subject of the next word for a couple of seconds. */
    pointingGain: number;
    /** While the player is pointing, everything except the pointed-at thing is muted by this much. */
    pointingMutesOthers: number;
    /** How long the "you started typing at this moment" note stays usable. */
    listenWindowSec: number;
    /** When there is such a note, how much the moment the word finally arrives still counts. */
    arrivalWeight: number;
    /** A pat just after an unsure word means "yes, that": the link to what is present jumps by this share of what is left. */
    confirmUp: number;
    /** ...and the word's links to everything that is not present drop by this share. */
    confirmDown: number;
    /** People pat a moment late: for this long after it starts something new, a pat is about the thing before. */
    patLagSec: number;
    /** How much a "yes, that" spills onto actions other than the one the pat was about. */
    confirmSpill: number;
    /** A scolding just after an unsure word means "no, not that": its links to what is present drop by this share. */
    denyDown: number;
    /** How long after an unsure word a pat or a scolding still counts as an answer about it. */
    confirmWindowSec: number;
    /** How long it keeps trying things to find out what a new word means. */
    guessSec: number;
    /** A guess that ends without a pat counts as a quiet "no": the word's link to that action drops by this share. */
    guessMiss: number;
    /** While guessing, just standing there is this much less appealing. */
    guessWaitPenalty: number;
    /** How firmly the player must be singling something out for a new word to count as its name, not a thing to guess. */
    namingAbove: number;
    /** While guessing, an action it has just tried is this much less appealing. */
    triedStep: number;
    triedHalfLifeSec: number;
    /** While guessing it is this many times more random than usual. */
    guessNoiseGain: number;
    /**
     * A feeling is "present" for a word heard now only above this level of the drive, and in proportion
     * to how far above. So a calm pet doesn't pin every word on a feeling.
     */
    feelAbove: Record<DriveName, number>;
    /** How far above that level a drive has to climb for the feeling to be fully present. */
    feelRamp: number;
    /** With the pet tapped ("this is about you"), a feeling counts this much lower down... */
    selectedFeelDrop: number;
    /** ...and reaches full strength in this share of the usual climb. */
    selectedRampShare: number;
    /** With the pet tapped and a word heard, the word is its name unless a feeling is at least this strong. */
    selectedNameBelow: number;
    /**
     * How present a feeling or a cry can be for a word heard while the pet is also doing something. Held below the
     * "action in full swing" level, so an action word taught while it happens to be hungry stays an action word.
     */
    innerCap: number;
    /**
     * A word said while a feeling is at least this strongly present (or a cry at least `yelpHoldAbove`) waits for a
     * pat "straight away": for `feelHoldSec` the pet doesn't start guessing, and a pat in that time is about how it
     * feels, not about what it is doing. Set high on purpose: only a plainly felt feeling gets this.
     */
    feelHoldAbove: number;
    yelpHoldAbove: number;
    /** When the pat arrives, the waiting counts as long as the feeling is still at least this share of that. */
    feelHoldKeep: number;
    feelHoldSec: number;
    /** Like `oneMeaningPerWord`, for a word whose main meaning is a feeling or a cry. */
    innerOneMeaning: number;
    /** How long a cry stays on its mind as the thing a word said now is about. */
    yelpTraceHalfLifeSec: number;
    /** It cries out "hurt" when punishment is at least this strong. */
    yelpHurtAbove: number;
    /** It cries out "delighted" when reward is at least this strong. */
    yelpDelightAbove: number;
    /** Only a word said within this long after a cry can be about the cry (and keeps it on its mind while it waits for a pat). */
    yelpWordWindowSec: number;
    /** A cry still counts as "a moment ago" in the thinking readout while this much of it is left in its mind. */
    yelpFreshAbove: number;
    /** It won't cry out again for this long. */
    yelpCooldownSec: number;
    /** A pat or a scolding that answers a word isn't a reaction: no cry for this long after one. */
    yelpAnswerQuietSec: number;
    /** Once it knows a word for a feeling, it says it by itself no more often than this. */
    feelSpeakCooldownSec: number;
    /** Chance per second of saying it, while the feeling is at its strongest and the cooldown is over. */
    feelTalkPerSec: number;
    /** The longest run of words it will take as one word ("wake up"). */
    maxPhraseWords: number;
    /** Chance it puts its own name in front of what it says, once it has one. */
    selfTalk: number;
    /** Each time the pet uses a word itself, its link firms up by this share of what is left. */
    rehearsal: number;
    /** Chance of saying what it is doing when it starts an action it has words for. */
    talkativeness: number;
    speakCooldownSec: number;
    maxWords: number;
  };

  body: {
    /** Room units per second. */
    walkSpeed: number;
    /** How close it has to be to touch something. */
    reach: number;
    /** Where it stands to act on a thing, as a share of its reach. */
    standOff: number;
    /** Where it stands when told to come: closer than for acting. */
    comeStandOff: number;
    /** Share of its walking speed it keeps while ill. */
    illWalkSpeed: number;
    /** Tiredness gained per room unit walked. (0.0002 until the tenth pass made the room wider.) */
    walkTirePerUnit: number;
    actSeconds: Record<VerbName, number>;
    /** Coming over always takes at least this long, so the player can see it happen. */
    comeMinSec: number;
    /** Eating from the player's hand takes this long: long enough to say a word over it and pat. */
    handFedSec: number;
    /** Carrying something, it walks at this share of its usual speed. */
    carrySpeed: number;
    /** A held thing sits this far in front of it (room units). */
    holdAhead: number;
    /** Starting to carry something this close to a wall it is facing, it turns round first (room units). */
    carryTurnFromWall: number;
    /** It gives up walking over to something after this long. (12 since the tenth pass's wider room; 6 before.) */
    approachTimeoutSec: number;
    /** It can only fall asleep once it is at least this tired. Below that, lying down is a short rest. */
    sleepAbove: number;
    /** A sleep lasts until it has slept off its tiredness down to this level, but at least and at most these long. */
    sleepWakeBelow: number;
    sleepMinSec: number;
    sleepMaxSec: number;
  };

  /** What things in the room do to it. (The older things keep their numbers in world.ts; every new one lives here.) */
  world: {
    /** Touching a lit candle raises pain this much. Punishment follows from the rise, as for any drive. */
    candleBurn: number;
    /** A flickering flame catches the eye this much, the way something moving does. */
    flameDrawsEye: number;
    /** Biting an unlit candle, the jack-in-the-box, the doll or the lamp: a little yuck (distress), like the ball. */
    toyBite: number;
    /** The jack-in-the-box popping out raises fear this much. */
    jackFright: number;
    /**
     * Lying down with the doll (cuddling it) eases upset and boredom this much a second, and makes it sleepy (tiredness
     * up once, unpunished, like walking). Rob, 11/20 (eleventh pass). Until then a cuddle eased loneliness (0.08, then
     * 0.02 from the tenth pass) and tiredness (0.03 a second): the squeak and the hug are the doll's company now.
     */
    dollCuddleCalmPerSec: number;
    dollCuddleFunPerSec: number;
    dollCuddleSleepy: number;
    /** Watching the lava lamp eases boredom this much a second. */
    lampLookPerSec: number;
    /** The lava lamp's slow blobs catch the eye this much. */
    lampDrawsEye: number;
    /** Holding the doll eases loneliness this much a second, for as long as it holds it. (0.03 until the tenth pass.) */
    dollHoldPerSec: number;
    /** A short lie-down on the bed eases tiredness this much a second. (0.13 until the tenth pass; sleep does the real work now.) */
    bedRestPerSec: number;
    /** Asleep on the bed, tiredness eased per second. */
    sleepBedPerSec: number;
    /** Asleep anywhere else (on the floor, or curled up with the doll), tiredness eased per second. */
    sleepFloorPerSec: number;
    /** Asleep with the doll, loneliness eased per second too. */
    dollSleepPerSec: number;
    /** Jumping on the bed: boredom it eases... */
    bedJumpFun: number;
    /** ...and tiredness it adds, without punishment, like walking. */
    bedJumpTire: number;
    /** Bouncing on the trampoline eases boredom and upset (distress)... */
    trampolineFun: number;
    trampolineCalm: number;
    /** ...and makes it a little sore (pain) and a little scared (fear). Those rises are punished, as any rise is. */
    trampolineSore: number;
    trampolineScare: number;
    /** Pushing something heavy that doesn't move (the trampoline): tiredness it costs. */
    heavyPushTire: number;
    /**
     * The player's hand is a comfort only while the pet is lonelier than this: below it, seeing or touching the hand
     * eases nothing, and so teaches it nothing (the way food only pays when it is hungry).
     */
    handComfortAbove: number;
    /** Looking at the hand eases loneliness this much a second... */
    handSeePerSec: number;
    /** ...coming up to it this much once... */
    handNearRelief: number;
    /** ...and nuzzling or pawing it this much. */
    handTouchRelief: number;
    /**
     * The floating platform (eleventh pass). Climbing up eases boredom and upset, and is a little scary. Up there it
     * sees the whole room: distance stops dimming things (1 = everything counts as near; 0 = no better than the floor).
     */
    climbFun: number;
    climbCalm: number;
    climbScare: number;
    platformSight: number;
    /** Being up there is fun in itself: boredom eased a second, for as long as it stays (so it lingers). */
    platformFunPerSec: number;
    /**
     * Up there it may fall: this chance a second while it keeps still, times `fallBusyTimes` while it bounces, pushes
     * or hits. A fall makes it sore, scared and upset (punished, as any rise is: it learns from what it was doing).
     */
    fallChancePerSec: number;
    fallBusyTimes: number;
    fallHurt: number;
    fallScare: number;
    fallUpset: number;
    /**
     * The soup (eleventh pass): it fills less than the apple, but it is a comfort: warm and calming (upset down) and
     * sleepy (tiredness up, unpunished, like walking). The bowl stays empty until the player refills it.
     */
    soupFill: number;
    soupCalm: number;
    soupSleepy: number;
    /** Knocking the bowl over spills it: a little upset. */
    soupSpill: number;
    /** Like the apple: eating it when not really hungry (less relief than `soupWorthAbove`) is a little tummy ache. */
    soupAche: number;
    soupWorthAbove: number;
    /**
     * The doll squeaks when the player squeezes it or the pet pushes or hits it. A squeak frightens it this much the
     * first time, times `squeakGetsUsed` for each squeak it has heard since (it gets used to it)...
     */
    squeakFright: number;
    squeakGetsUsed: number;
    /** ...eases loneliness and wakes it up a little (tiredness down) (and from the first squeak on, holding the doll is a comfort)... */
    squeakComfort: number;
    squeakWakes: number;
    /** ...and catches the eye this much, fading by half every so many seconds. */
    squeakDrawsEye: number;
    squeakHalfLifeSec: number;
    /** A lit candle lights up what is near it: things within this distance catch the eye up to this much more. */
    candleLightPull: number;
    candleLightRange: number;
  };

  /** Appearance. Only the view reads these. */
  look: {
    body: string;
    belly: string;
    spots: string;
    earUnderside: string;
    size: number;
    roundness: number;
    earPetals: number;
    eyeSize: number;
  };
}

/**
 * Fill in anything a saved genome is missing from the defaults.
 * A save made by an older build then still loads, instead of feeding `undefined` into the maths.
 */
export function completeGenome(saved: unknown): Genome {
  const fill = (base: unknown, given: unknown): unknown => {
    if (Array.isArray(base)) return Array.isArray(given) ? given : base;
    if (base !== null && typeof base === 'object') {
      const out: Record<string, unknown> = {};
      const g = given !== null && typeof given === 'object' && !Array.isArray(given) ? (given as Record<string, unknown>) : {};
      for (const [key, value] of Object.entries(base as Record<string, unknown>)) out[key] = fill(value, g[key]);
      return out;
    }
    if (typeof base === 'number') return typeof given === 'number' && Number.isFinite(given) ? given : base;
    return typeof given === typeof base ? given : base;
  };
  return fill(defaultGenome(), saved) as Genome;
}

export function defaultGenome(): Genome {
  return {
    version: 1,

    chem: {
      drives: {
        hunger: { start: 0.15, driftPerSec: 0.004, halfLifeSec: 0 },
        // (0.002 until the tenth pass. With sleep, tiredness is something it sleeps off every few minutes.)
        tiredness: { start: 0.1, driftPerSec: 0.001, halfLifeSec: 0 },
        boredom: { start: 0.4, driftPerSec: 0.006, halfLifeSec: 0 },
        loneliness: { start: 0.3, driftPerSec: 0.004, halfLifeSec: 0 },
        distress: { start: 0, driftPerSec: 0, halfLifeSec: 12 },
        // A burn smarts for a few seconds; a fright takes a little longer to wear off.
        pain: { start: 0, driftPerSec: 0, halfLifeSec: 4 },
        fear: { start: 0, driftPerSec: 0, halfLifeSec: 6 },
      },
      rewardHalfLifeSec: 0.6,
      punishmentHalfLifeSec: 0.6,
      rewardPerDriveDrop: 1.0,
      punishmentPerDriveRise: 1.5,
      patLonelinessRelief: 0.25,
      patRewardFloor: 0.4,
      scoldDistress: 0.25,
      scoldPunishmentFloor: 0.15,
      voiceLonelinessRelief: 0.04,
      health: {
        start: 1,
        needs: { hunger: 1, tiredness: 1, boredom: 0, loneliness: 0, distress: 0, pain: 0, fear: 0 },
        strainAbove: 0.7,
        lossPerSec: 0.006,
        recoverBelow: 0.5,
        gainPerSec: 0.015,
        illBelow: 0.35,
        wellAbove: 0.6,
      },
    },

    brain: {
      learnRate: 0.07,
      responsibleHalfLifeSec: 3,
      fastWeightFadeHalfLifeSec: 60,
      slowWeightKeep: 0.25,
      decisionNoise: 0.22,
      attentionNoise: 0.2,
      biasActivity: 0.25,
      seeActivity: 0.5,
      actionFatigueStep: 0.15,
      actionFatigueHalfLifeSec: 6,
      attentionStickiness: 0.25,
      attentionFatigueStep: 0.14,
      attentionFatigueHalfLifeSec: 9,
      proximityPull: 0.25,
      proximityRange: 100,
      movementPull: 0.3,
      pointPull: 2.0,
      pointHalfLifeSec: 3,
      wordPull: 2.0,
      heardHalfLifeSec: 3,
      reactionSec: 0.3,
      instincts: [
        // Listen: a word it knows calls for its object or its action.
        { tract: 'attention', input: 'hear:food', output: 'food', weight: 0.9 },
        { tract: 'attention', input: 'hear:ball', output: 'ball', weight: 0.9 },
        { tract: 'attention', input: 'hear:bed', output: 'bed', weight: 0.9 },
        { tract: 'attention', input: 'hear:candle', output: 'candle', weight: 0.9 },
        { tract: 'attention', input: 'hear:lit candle', output: 'lit candle', weight: 0.9 },
        { tract: 'attention', input: 'hear:jack', output: 'jack', weight: 0.9 },
        { tract: 'attention', input: 'hear:open jack', output: 'open jack', weight: 0.9 },
        { tract: 'attention', input: 'hear:doll', output: 'doll', weight: 0.9 },
        { tract: 'attention', input: 'hear:lamp', output: 'lamp', weight: 0.9 },
        { tract: 'decision', input: 'hear:wait', output: 'wait', weight: 0.8 },
        { tract: 'decision', input: 'hear:come', output: 'come', weight: 0.8 },
        { tract: 'decision', input: 'hear:leave', output: 'leave', weight: 0.8 },
        { tract: 'decision', input: 'hear:push', output: 'push', weight: 0.8 },
        { tract: 'decision', input: 'hear:hit', output: 'hit', weight: 0.8 },
        { tract: 'decision', input: 'hear:eat', output: 'eat', weight: 0.8 },
        { tract: 'decision', input: 'hear:rest', output: 'rest', weight: 0.8 },
        { tract: 'decision', input: 'hear:jump', output: 'jump', weight: 0.8 },
        { tract: 'decision', input: 'hear:look', output: 'look', weight: 0.8 },
        { tract: 'decision', input: 'hear:grab', output: 'grab', weight: 0.8 },
        { tract: 'decision', input: 'hear:carry', output: 'carry', weight: 0.8 },
        { tract: 'decision', input: 'hear:drop', output: 'drop', weight: 0.8 },
        { tract: 'decision', input: 'hear:sleep', output: 'sleep', weight: 0.8 },
        { tract: 'decision', input: 'hear:wake up', output: 'wake up', weight: 0.8 },
        { tract: 'attention', input: 'hear:trampoline', output: 'trampoline', weight: 0.9 },
        { tract: 'attention', input: 'hear:hand', output: 'hand', weight: 0.9 },
        { tract: 'attention', input: 'hear:platform', output: 'platform', weight: 0.9 },
        { tract: 'attention', input: 'hear:soup', output: 'soup', weight: 0.9 },
        { tract: 'attention', input: 'hear:empty bowl', output: 'empty bowl', weight: 0.9 },
        { tract: 'decision', input: 'hear:climb', output: 'climb', weight: 0.8 },
        { tract: 'decision', input: 'hear:descend', output: 'descend', weight: 0.8 },
        // It is born playful and knows to lie down when tired. When hungry it has the urge to put
        // things in its mouth, but it does NOT know which thing is food: that it finds out by
        // biting the wrong things, or sooner if you tell it.
        { tract: 'attention', input: 'feel:tiredness', output: 'bed', weight: 0.5 },
        { tract: 'attention', input: 'feel:boredom', output: 'ball', weight: 0.4 },
        // Hungry: try eating whatever it is looking at. Not hungry: leave things out of its mouth.
        { tract: 'decision', input: 'feel:hunger', output: 'eat', weight: 0.35 },
        { tract: 'decision', input: 'bias', output: 'eat', weight: -0.5 },
        // Tired: it lies down, and once it is tired enough (see `sleepAbove`) it goes to sleep. Asleep, it tends to
        // sleep on when something stirs it, and to wake up when it isn't tired any more.
        { tract: 'decision', input: 'feel:tiredness', output: 'rest', weight: 0.1 },
        { tract: 'decision', input: 'feel:tiredness', output: 'sleep', weight: 0.8 },
        { tract: 'decision', input: 'is:asleep', output: 'sleep', weight: 0.3 },
        { tract: 'decision', input: 'is:asleep', output: 'wake up', weight: 0.5 },
        // Up on the platform it likes it there, and is in no hurry to come down (Rob, 11/20: "make it linger"). (+0.2,
        // a pull to come down, in the first round of the eleventh pass: it stayed about 2 s.)
        { tract: 'decision', input: 'is:on platform', output: 'descend', weight: -0.6 },
        // A few starting hunches. Weak on purpose: experience should matter more.
        { tract: 'decision', input: 'feel:boredom+see:ball', output: 'push', weight: 0.3 },
        { tract: 'decision', input: 'feel:boredom', output: 'jump', weight: 0.2 },
        { tract: 'decision', input: 'bias', output: 'come', weight: 0.4 },
        { tract: 'decision', input: 'bias', output: 'rest', weight: -0.6 },
      ],
    },

    lang: {
      learnUp: 0.3,
      learnDown: 0.12,
      stability: 0.8,
      mutualExclusivity: 0.9,
      oneMeaningPerWord: 0.5,
      knownThreshold: 0.5,
      quietBelow: 0.12,
      knownSlack: 0.1,
      reactAbove: 0.4,
      traceHalfLifeSec: 2,
      verbSalienceActing: 1,
      verbSalienceMoving: 0.85,
      verbSalienceApproaching: 0.5,
      verbSalienceWaiting: 0.2,
      nounSalienceUnpointed: 0.45,
      pointingGain: 1.6,
      pointingMutesOthers: 0.9,
      listenWindowSec: 5,
      arrivalWeight: 0.5,
      confirmUp: 0.55,
      confirmDown: 0.4,
      patLagSec: 0.4,
      confirmSpill: 0.3,
      denyDown: 0.6,
      confirmWindowSec: 10,
      guessSec: 20,
      guessMiss: 0.3,
      guessWaitPenalty: 1,
      namingAbove: 0.25,
      triedStep: 1.0,
      triedHalfLifeSec: 15,
      guessNoiseGain: 2,
      feelAbove: { hunger: 0.4, tiredness: 0.45, boredom: 0.65, loneliness: 0.6, distress: 0.35, pain: 0.3, fear: 0.3 },
      feelRamp: 0.2,
      selectedFeelDrop: 0.1,
      selectedRampShare: 0.5,
      selectedNameBelow: 0.5,
      innerCap: 0.6,
      innerOneMeaning: 0.9,
      feelHoldAbove: 0.9,
      yelpHoldAbove: 0.5,
      yelpWordWindowSec: 6,
      yelpFreshAbove: 0.2,
      feelHoldKeep: 0.6,
      feelHoldSec: 1.5,
      yelpTraceHalfLifeSec: 5,
      yelpHurtAbove: 0.45,
      yelpDelightAbove: 0.85,
      yelpCooldownSec: 8,
      yelpAnswerQuietSec: 1,
      feelSpeakCooldownSec: 60,
      feelTalkPerSec: 0.25,
      maxPhraseWords: 3,
      selfTalk: 0.6,
      rehearsal: 0.04,
      talkativeness: 0.75,
      speakCooldownSec: 2.5,
      maxWords: 24,
    },

    body: {
      walkSpeed: 24,
      illWalkSpeed: 0.6,
      reach: 9,
      standOff: 0.8,
      comeStandOff: 0.4,
      walkTirePerUnit: 0.0001,
      actSeconds: {
        wait: 1.2,
        come: 4,
        leave: 1.6,
        push: 1.2,
        hit: 1.0,
        eat: 1.6,
        rest: 3,
        jump: 1.0,
        look: 1.4,
        grab: 1.0,
        carry: 1.6,
        drop: 0.8,
        // (A sleep's length is set by how tired it is: see sleepMinSec and sleepMaxSec.)
        sleep: 30,
        'wake up': 1.2,
        climb: 1.0,
        descend: 0.8,
      },
      comeMinSec: 0.8,
      handFedSec: 3,
      carrySpeed: 0.7,
      holdAhead: 2,
      carryTurnFromWall: 20,
      approachTimeoutSec: 12,
      sleepAbove: 0.6,
      sleepWakeBelow: 0.06,
      sleepMinSec: 30,
      sleepMaxSec: 60,
    },

    world: {
      candleBurn: 0.5,
      flameDrawsEye: 0.3,
      toyBite: 0.1,
      jackFright: 0.45,
      dollCuddleCalmPerSec: 0.03,
      dollCuddleFunPerSec: 0.03,
      dollCuddleSleepy: 0.04,
      lampLookPerSec: 0.1,
      lampDrawsEye: 0.15,
      dollHoldPerSec: 0.06,
      bedRestPerSec: 0.05,
      sleepBedPerSec: 0.02,
      sleepFloorPerSec: 0.012,
      dollSleepPerSec: 0.01,
      bedJumpFun: 0.08,
      bedJumpTire: 0.03,
      trampolineFun: 0.15,
      trampolineCalm: 0.15,
      trampolineSore: 0.03,
      trampolineScare: 0.03,
      heavyPushTire: 0.03,
      handComfortAbove: 0.4,
      handSeePerSec: 0.01,
      handNearRelief: 0.05,
      handTouchRelief: 0.12,
      climbFun: 0.1,
      climbCalm: 0.08,
      climbScare: 0.03,
      platformSight: 1,
      platformFunPerSec: 0.03,
      fallChancePerSec: 0.01,
      fallBusyTimes: 6,
      fallHurt: 0.2,
      fallScare: 0.25,
      fallUpset: 0.15,
      soupFill: 0.3,
      soupCalm: 0.12,
      soupSleepy: 0.06,
      soupSpill: 0.06,
      soupAche: 0.04,
      soupWorthAbove: 0.2,
      squeakFright: 0.3,
      squeakGetsUsed: 0.8,
      squeakComfort: 0.06,
      squeakWakes: 0.04,
      squeakDrawsEye: 0.6,
      squeakHalfLifeSec: 4,
      candleLightPull: 0.25,
      candleLightRange: 30,
    },

    look: {
      body: '#f4a57a',
      belly: '#fff0dc',
      spots: '#c97a4f',
      earUnderside: '#c8b6ff',
      size: 1,
      roundness: 0.92,
      earPetals: 3,
      eyeSize: 1,
    },
  };
}
