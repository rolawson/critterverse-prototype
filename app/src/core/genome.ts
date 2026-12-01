// The genome: every number that could differ between two pets.
// There is no breeding yet, but the simulation never uses a tunable number
// that isn't read from here. Breeding later means mixing two of these objects,
// not rewriting the simulation.
//
// Times are in seconds so the numbers stay readable. The core converts to ticks.

import { GARDEN_HEARS } from './living/hears.ts';
import type { DriveName, VerbName } from './types.ts';
import type { LookGenes } from './look.ts';
import { DEFAULT_LOOK, completeGameLook } from './look.ts';

export interface DriveGene {
  /** Level at birth, 0 to 1. */
  start: number;
  /** How fast it builds up by itself, per second. Building up this way is not punished. */
  driftPerSec: number;
  /** How fast it fades by itself. 0 means it never fades on its own. */
  halfLifeSec: number;
  /**
   * Once something has set it off (it is above `climbsAbove`), it keeps rising by itself, by this share of its own level
   * a second, until something eases it (twelfth pass: upset and sore). So a little upset grows slowly and a lot grows
   * fast. Unpunished, like the drift. 0 for a drive that doesn't.
   */
  climbShare: number;
  climbsAbove: number;
}

/**
 * What one low state does to the pet while it is in it (twelfth pass). 1 (or 0 for the added amounts) means no change.
 * Several at once multiply (or add up).
 */
export interface LowEffect {
  /** Its name, shown on the page ("stupor"). */
  name: string;
  /** Share of its walking speed it keeps. */
  walk: number;
  /** Drives that build up by themselves while it is in it, a second. Unpunished, like a drive's drift (negative eases). */
  drives: Record<DriveName, number>;
  /** How much its feelings count in the brain, as inputs (less: drives count for less). */
  feelInputs: number;
  /** How much it looks about (the randomness of what it looks at). */
  attentionNoise: number;
  /** How random its choices are. Below 1 it sticks to its habits more; above 1 its habits count for less, it is reckless. */
  decisionNoise: number;
  /** How much longer it sleeps. */
  sleepLonger: number;
  /** Added to standing about: it does less. */
  doesLess: number;
  /** Added to walking away: it avoids things. */
  avoids: number;
  /** How much a pat, a scolding, pointing, showing and your hand count (below 1 it responds less to you; above, it relies on you more). */
  answers: number;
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
    /** A pat also eases tiredness and fear this much (twelfth pass). It doesn't wake a sleeping pet. */
    patTirednessRelief: number;
    patFearRelief: number;
    /** A pat eases upset this much too (thirteenth pass). Quiet, like the pat's tiredness and fear relief. */
    patUpsetRelief: number;
    /** BT (Rob, 11/23): a pat soothes sore and bored too, quietly. (It no longer eases tired: `patTirednessRelief` 0.) */
    patSoreRelief: number;
    patBoredomRelief: number;
    /**
     * BT (Rob, 11/23: being taught soothes lonely, bored, tired, scared and upset, never sore): each thing said to it eases
     * these, quietly, besides `voiceLonelinessRelief`. Not for words aimed at the other critter.
     */
    voiceBoredomRelief: number;
    voiceTirednessRelief: number;
    voiceFearRelief: number;
    voiceUpsetRelief: number;
    /** BT (Rob, 11/23: a scold eases tired): a scolding eases tiredness this much, quietly. */
    scoldTirednessRelief: number;
    /**
     * BT, the teaching floor (Rob, 11/23: "a teaching floor is good"; HQ: "so nothing is soothed to zero", about 30): a pat,
     * your voice and a scolding soothe a feeling no lower than this. Not loneliness, whose easing is the pat's reward.
     */
    soothedFloor: number;
    /**
     * Boredom builds faster in a bare view (thirteenth pass, Rob): awake, seeing `boredomBusyAt` things or more it builds
     * at its own rate; seeing none, `boredomBareTimes` as fast; in a straight line between. Asleep, as before.
     */
    boredomBareTimes: number;
    boredomBusyAt: number;
    /**
     * LK (Rob, 11/25: "critters never get very upset; upset should often come with scared and sore"). Whatever raises
     * sore or scared (a hurt, a fright, sore climbing by itself, a stranger close by) raises upset by this share of the
     * rise, quietly (no punishment of its own: the hurt or fright has taught). The rise has had the harm dial already.
     * 0 turns it off.
     */
    upsetWithHurt: number;
    /**
     * FR (Rob, 11/29: "critters rarely seem to get upset. and a lot of things relieve upset"): upset from wanting, in
     * wanting.ts, quietly (no punishment: it isn't what it was doing that upset it). Awake, a need past the line where it
     * shows (hungry, `lang.feelAbove`; not lonely or tired: cranky, it went for what calms upset instead of company or sleep) raises upset by up to `wantUpsetPerSec` a second, by how far past
     * (none at the line, all of it at the top), unless what it is doing eases that need, and never past `wantUpsetUpTo`
     * (past where upset shows, short of anger: measured, without it a lonely critter alone got angry, chose worse and died
     * of loneliness). A try that fails (the thing it went for gone, out of reach, a climb it can't make, or giving up
     * getting there) raises it `thwartUpset`, and so (Rob, 11/30) does eating something that eases no hunger while hungry
     * past the line (the lamp, the empty bowl or urn; not a drink), by how plainly it feels hungry. Woken by anything but itself (you, the other critter, a sound), `wokenUpset`
     * times how tired it still is. 0 turns each off. (Tried and taken out, 11/29: a want met easing upset as much as the
     * need; 40 newborns alone in the Hearth starved and tired more with it, 2 of hunger.)
     */
    wantUpsetPerSec: number;
    wantUpsetUpTo: number;
    thwartUpset: number;
    wokenUpset: number;
  };

  /**
   * Low states and death (twelfth pass, in place of the single "ill" state and the health level). Each feeling has its
   * own low state: it goes into it while the feeling is above `above`, and comes out slowly once it is below
   * `leaveBelow`. A feeling at `deathAt` or more for `deathAfterSec` (counted only while the game is in view) kills it.
   */
  low: {
    above: number;
    leaveBelow: number;
    /** Out of the low state this long after the feeling has eased. */
    recoverSec: number;
    deathAt: number;
    deathAfterSec: number;
    /** Below `deathAt` the death clock runs back this many times as fast as it ran up. */
    deathClockBack: number;
    /** Lonely and low, it sobs about this often. */
    sobEverySec: number;
    states: Record<DriveName, LowEffect>;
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
    /**
     * A strong need keeps it on track (TF; NP for tiredness; Rob, 11/25 and 11/28): awake, what catches its eye (things
     * near, moving, giving off, just happening, a tap), the randomness of where it looks and the learned pulls of its
     * other feelings count for 1 − `needFocus` × its strongest need (hungry, tired, scared, sore, lonely), so what it
     * learned to look at for that need counts for more. Nothing pulls it to a thing itself (Rob, 11/23). 0 turns it off.
     */
    needFocus: number;
    /**
     * Boredom the other way (TF): bored more than it needs anything, what catches its eye and where its eye wanders count
     * for 1 + `boredWiden` × its boredom, so it is drawn to the new. 0 turns it off. (In depression it no longer does.)
     */
    boredWiden: number;
    /**
     * GF step C (Rob, 11/29): a thing that eases its strongest need (hungry, food; tired, a bed) isn't damped by
     * `needFocus` but pulls harder: what catches its eye about it counts for 1 + `needPull` × how strong the need is
     * (up to twice at the fullest). 0: it counts as it is, undamped. See decide.ts `needCalmFor`.
     */
    needPull: number;
    /**
     * GF step C (Rob, 11/29: "hungry critters should obviously try eating when presented with an unfamiliar object"):
     * hungrier than this, with the thing it looks at within `tryNewWithin` and new to its mouth (it has never tried
     * eating that kind: `pet.tasted`), the input "is: hungry by a new thing" is on, and its instinct leans to eat.
     */
    tryNewAbove: number;
    tryNewWithin: number;
    /**
     * GF step C: startled, it holds back. While a fright or a hurt is still with it (`chem.punishment` above this), what
     * eases its need doesn't pull harder (`needPull`) and it doesn't lean to try what's new: so the fright of a squeeze
     * lands on the doll, not on the food it turns back to.
     */
    frightHolds: number;
    /**
     * A feeling is strong (TF) from here up: below it, nothing changes (a newborn's everyday hunger and boredom leave its
     * eye as it was); from here to 1 the focus or the widening grows in a straight line to `needFocus` or `boredWiden`.
     */
    strongFrom: number;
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
    /**
     * A thing whose comfort is in looking at it (its look eases a feeling a second: the plant, the lava lamp) helps a
     * little just by being in its eyes (Rob, 11/21): while its eyes are on it and it isn't stopping to look, this share
     * of what a look gives a second. A proper look still gives all of it. 0 turns it off.
     */
    seenShare: number;
    /** The player pointing at something draws the eye. */
    pointPull: number;
    pointHalfLifeSec: number;
    /** A tap it noticed, with nothing said, is "look at this": for that moment looking counts this much more (TU, TP). */
    lookAtTap: number;
    /**
     * TP (Rob, 11/24): a tap or a Snap on a thing works by how far the critter is from it and how far it sees now, and
     * never out of its sight. Within `gestureNear` of the thing it is the `Near` chance, falling in a straight line to the
     * `Far` chance at the edge of its sight (which the lights move out). `snapCome`: it comes. `snapLook`: it looks, at
     * least. `tapGo`: the tap draws it as a Snap does (no "come" in it). `tapSee`: it looks, at least. A tap makes no
     * sound: on a thing behind its back it counts `tapBehind` as much.
     */
    gestureNear: number;
    snapComeNear: number;
    snapComeFar: number;
    snapLookFar: number;
    tapGoNear: number;
    tapGoFar: number;
    tapSeeNear: number;
    tapSeeFar: number;
    tapBehind: number;
    /** A look at a thing you tapped lasts while the tap is at least this fresh (it starts at 1 and fades). Then its eye is its own. */
    tapLooksTo: number;
    /**
     * The player showing it a thing (holding it up in its sight) draws the eye this much, and for this long after it is
     * put down (twelfth pass). Separate from pointing, so the two can be measured apart.
     */
    showPull: number;
    showHalfLifeSec: number;
    /**
     * What it can see from the floor, as a share of the room's width on each side of it: showing a thing, pointing at it
     * and hearing the jambox only count within it. From the floating platform it sees the whole room. Since 11/22 each
     * light that is on widens it (its `light.widens` in world.ts: the lit torch, the lava lamp, the lit candle), up to the
     * whole room; hearing stays at this share.
     */
    sightShare: number;
    /** A thing that has just caught its eye (dropped, thrown, popped, filled) fades from it by half every so many seconds. */
    eyeCatchHalfLifeSec: number;
    /** How loud a heard word is as an input to the brain. */
    wordPull: number;
    heardHalfLifeSec: number;
    /** Pause between hearing or being pointed at something and reacting. */
    reactionSec: number;
    /**
     * A touch that hurts teaches every way of touching that thing at once (thirteenth pass): the punishment for a burn
     * reaches each touching action (push, hit, bite, grab, carry, throw) on the connections about that thing (seeing
     * it, and each feeling paired with seeing it), at this share. Its general habits aren't touched. 0 turns it off.
     */
    painSpreads: number;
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
    /** Showing it a thing makes that thing the subject of the next word, like pointing (twelfth pass). */
    showGain: number;
    /**
     * Its name said on its own with your hand on a thing (within this many steps) means "come and look at this": it
     * comes to the thing and looks at it. `nameNearShows` above 0 also counts as showing the thing (0 by default).
     */
    nameNearRange: number;
    nameNearShows: number;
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
    /** A near-word it takes for a word it knows acts on that word at this share of full strength, until a pat or scolding settles it. */
    nearStrength: number;
    /**
     * Fixing a wrong word (pass 15, Rob: let it play out, fix it with pat and scold). A scolding within `wrongWordSec` of
     * starting an action that carried out a word it knows ("jump", and it jumped) also weakens that word's link to what
     * it did, by this share: less than `denyDown` for a word it is still learning, because old habits stick.
     */
    wrongWordDown: number;
    wrongWordSec: number;
    /**
     * Its teaching report (11/22, Rob: "can my teaching be assessed?"): a word for an action it knows, heard as a command,
     * counts as done if it starts that action within `obeyWithinSec`, and as not done otherwise. The latest `obeyKeep`
     * count as "recently".
     */
    obeyWithinSec: number;
    obeyKeep: number;
    /**
     * ...and the word is in doubt for `doubtSec`: heard, it waits for a yes or a no, as for a word it is still learning, and
     * acts on it at `doubtStrength` of full strength. A pat for the right thing then moves the meaning over; a scolding
     * pushes the old one further down.
     */
    doubtSec: number;
    doubtStrength: number;
    /**
     * Torn between two meanings: a word it knows (or doubts) whose second meaning is at least `tornAt` of its first. Hearing
     * a torn or doubted word, it holds still and tilts its head for `tiltSec`, then acts.
     */
    tornAt: number;
    tiltSec: number;
    /**
     * Praise and scold words (pass 15, Rob: they are its words for its two cries). A word said within `yelpWordWindowSec`
     * of a cry, with no pat, counts as this share of a pat's "yes" straight away, so a few pairings teach it. (The plan's
     * default was a third. Measured, a third left 5 to 7 pets in 30 never learning it in 8 goes: the pats reward what it
     * is doing, so it does it again and the word goes to that; and a pet scolded four times is too upset to yelp. At 0.47,
     * 60 of 60 learn "no" and 59 of 60 "good", in 3 pairings; at 0.49 "no" takes 2.)
     */
    cryPairShare: number;
    /**
     * Hearing its word for being delighted ("good") brings back this much reward, its word for being hurt ("no") this much
     * punishment: about half a pat's (0.4 and its company) or a scolding's (about 0.5). No feeling changes: company, calm
     * and rest still come from your hand. It answers a word on its mind like the Pat or Scold button.
     */
    praiseWordReward: number;
    scoldWordPunishment: number;
    /**
     * It wears off: heard without a real pat or scolding (or that cry) within `cryBackedSec` either side, its pull drops
     * by `cryWears`; backed, it gets back `cryRecovers` of what it had lost. The meaning stays.
     */
    cryBackedSec: number;
    cryWears: number;
    cryRecovers: number;
    /**
     * "no" and a thing ("no candle"): the punishment arrives `scoldAimSec` after the sentence, so the look comes first,
     * and this share of it spreads over every touching action on that thing, as a burn's does (without raising soreness).
     */
    scoldAimSec: number;
    scoldAimSpreads: number;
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
    /**
     * BT, its own name (Rob, 11/25). Tapped while it plainly feels something, a word counts toward its name at this share
     * of the tap (before BT: none, the word went to the feeling alone), so a new name lands over a few rounds whatever it
     * feels, while a feeling word still lands in one go.
     */
    renameShare: number;
    /**
     * BT: a word said tapped again within this many seconds of the last time is taken as its name, whatever it feels (you
     * are insisting). A feeling word taught by a tap long ago, said tapped again, is still the feeling.
     */
    renameWithinSec: number;
    /** BT: a Pat that firms up a word as its name takes this share of the rise off every other word for itself: one name. */
    nameTakesOver: number;
    /**
     * BT, the exclusivity of a Pat (the 11/22 plan, change 2): a word another word already means is cut by this, not by
     * `mutualExclusivity`, when a Pat says "yes, that". Hearing alone keeps the full cut; a word in doubt does too.
     */
    mutualExclusivityPat: number;
    /**
     * BT, "no" (Rob, 11/25): a word said this soon before the Scold button is its scold word's (its hurt cry's), at
     * `cryPairShare` a go, as a word said straight after the cry is. (BT fixes, 11/28: every go, its scold word too, so
     * it firms with repeats; 3 s, was 2, as typing on a phone and the mic are slow.)
     */
    scoldPairSec: number;
    /**
     * BT fixes (Rob 11/28: "there doesn't seem to be a pat word at all"): a word said this soon after the Pat button is its
     * praise word's (its delighted cry's), at `cryPairShare` a go, and settled: not learned as what it is doing. Not a word
     * still on its mind, its name, or one it knows for an action (that is the command); and not after a Pat that answered
     * a word (that Pat ended a lesson, and the next word is the next lesson).
     */
    patPairSec: number;
    /**
     * BT fixes (Rob 11/28: "scold word is slowly working but wont commit"): a word it knows for something else (a feeling,
     * a thing, or before a Scold an action), said alone before a Scold or after a Pat this many goes running, moves over to
     * that cry from this go on. The goes before are what they always were: one word-then-Scold on a word it carried out
     * is the correction ("wrong word for what you did"). Never its name.
     */
    moveFromGoes: number;
    /** BT fixes: goes count as running while each comes within this many seconds of the last. */
    moveWithinSec: number;
    /** Chance of saying what it is doing when it starts an action it has words for. */
    talkativeness: number;
    speakCooldownSec: number;
    maxWords: number;
  };

  body: {
    /** Room units per second. */
    walkSpeed: number;
    /** Up or down the ladder, room units per second (R1). Climbing tires it as walking the same distance does. */
    climbSpeed: number;
    /** How close it has to be to touch something. */
    reach: number;
    /** Where it stands to act on a thing, as a share of its reach. */
    standOff: number;
    /** Where it stands when told to come: closer than for acting. */
    comeStandOff: number;
    /**
     * Effort (Rob, 11/21: one home for what an action costs): how hard each action is on the body, a go. 1 is a jump, a
     * short burst of hard effort. A thing that makes an action harder or easier gives a multiplier on the row
     * (`effortTimes` in world.ts); it never charges a cost of its own. See body.ts.
     */
    effort: Record<VerbName, number>;
    /** Effort a room unit walked, and a room unit carried on top of walking. */
    walkEffortPerUnit: number;
    carryEffortPerUnit: number;
    /**
     * The converter (body.ts, `exertion`): tiredness and hunger a unit of effort costs, unpunished, like walking's tiring.
     * Plain multiplication for now; a real exertion model would replace it.
     */
    tirePerEffort: number;
    hungerPerEffort: number;
    /** Effort a go at least this much is exercise: a label worked out from the effort, for cards and the dashboard. */
    exerciseAt: number;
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
    /**
     * Where it goes to sleep by itself (Rob, 11/20): not within a lit candle's light, the lava lamp's while it is on, near
     * the jambox while it plays (within `jamNearRange`), or within `sleepWindowNear` steps of a window. Told "sleep", it
     * sleeps anywhere. 1 is on; 0 is the old rule (anywhere, once tired enough).
     */
    sleepNeedsQuiet: number;
    sleepWindowNear: number;
    /**
     * Near the fountain it sleeps more easily (H3, Rob 11/22: "much like proximity to lamp makes it harder to sleep"):
     * within a sound's `lulls` steps (the fountain's), it can go to sleep once it is `lullSleepShare` of `sleepAbove` tired,
     * and sleep there eases tiredness `lullSleepTimes` as fast. A light or a window still keeps it from going to sleep
     * there by itself.
     */
    lullSleepShare: number;
    lullSleepTimes: number;
    /** A sleep lasts until it has slept off its tiredness down to this level, but at least and at most these long. */
    sleepWakeBelow: number;
    /**
     * A hungry pet wakes up (Rob, 11/21, for NEXT-PASS section 1): asleep, it wakes once hunger is above this, and by
     * itself it won't go to sleep that hungry (told "sleep", it does, and wakes). 0 turns it off.
     */
    hungerWakesAbove: number;
    sleepMinSec: number;
    sleepMaxSec: number;
    /** A thrown thing leaves its paws this fast (room units a second), then rolls to a stop. */
    throwSpeed: number;
    /** Asleep, one pat doesn't wake it; this many within this many seconds do (thirteenth pass, Rob). */
    patsToWake: number;
    patWakeWindowSec: number;
    /**
     * BT, "sleep" taught while it sleeps (the 11/22 plan, change 1): a word said while it sleeps that isn't one it knows for
     * something to do stirs it and no more; this many inside `wordWakeWindowSec` wake it.
     */
    wordsToWake: number;
    wordWakeWindowSec: number;
  };

  /** What things in the room do to it. (The older things keep their numbers in world.ts; every new one lives here.) */
  world: {
    /** Touching a lit candle raises pain this much. Punishment follows from the rise, as for any drive. */
    candleBurn: number;
    /** A flickering flame catches the eye this much, the way something moving does. */
    flameDrawsEye: number;
    /**
     * Biting an unlit candle, the jack-in-the-box, the doll or the lamp: a little yuck (distress), like the ball. Since
     * the twelfth pass upset no longer fades, so these are a quarter of what they were (0.1; the ball 0.15, chewing the
     * bed 0.12, hitting it 0.1). At half, a newborn exploring was at upset 0.56 after 5 minutes even when fed, and most
     * then died of it once left alone.
     */
    toyBite: number;
    ballBite: number;
    /**
     * Eating the apple when it is barely hungry: a tummy ache (upset). Was 0.04, written into the apple; the twelfth pass
     * makes it a quarter of that, like the other yucks, since upset no longer fades.
     */
    tummyAche: number;
    bedChew: number;
    bedHit: number;
    /**
     * A yuck's lesson (thirteenth pass, NEXT-PASS section 7, Rob's yes on 11/20), as a multiple of the punishment its
     * upset gives. It reaches only the connections about the thing (looking at it, and seeing it, alone and with each
     * feeling), so it learns "not that", not "don't eat". It changes no feeling. 0 is the old lesson, the upset alone.
     */
    yuckLesson: number;
    /** The jack-in-the-box popping out raises fear this much. */
    jackFright: number;
    /**
     * The jack-in-the-box is scary and fun, and a little company (thirteenth pass, Rob). Its pop eases boredom
     * `jackFun` and loneliness `jackCompany`; boinging the open jack eases boredom `jackBoingFun` and loneliness
     * `jackBoingCompany`. (It gets used to the pop, its fright and its fun, by the mind's one rule: `mind` below.)
     */
    jackFun: number;
    jackCompany: number;
    jackBoingFun: number;
    jackBoingCompany: number;
    /**
     * Lying down with the doll (cuddling it) eases upset and boredom this much a second, and makes it sleepy (tiredness
     * up once, unpunished, like walking). Rob, 11/20 (eleventh pass). Until then a cuddle eased loneliness (0.08, then
     * 0.02 from the tenth pass) and tiredness (0.03 a second): the squeak and the hug are the doll's company now.
     */
    dollCuddleCalmPerSec: number;
    dollCuddleFunPerSec: number;
    /**
     * ...and since 11/21 (Rob, for NEXT-PASS section 1: company it can find alone) a little loneliness a second, once it
     * has heard the doll squeak, like sleeping with it.
     */
    dollCuddleCompanyPerSec: number;
    dollCuddleSleepy: number;
    /** Watching the lava lamp eases boredom this much a second. */
    lampLookPerSec: number;
    /** The lava lamp's slow blobs catch the eye this much (while it is on: thirteenth pass). */
    lampDrawsEye: number;
    /**
     * The lava lamp turns on and off (thirteenth pass, Rob). Switched on (by you, or the critter pushing or hitting it),
     * it catches the eye this much as the blobs start, fading. On, it lights up what is near it: things within
     * `lampLightRange` catch the eye up to `lampLightPull` more, and within its light rest and sleep ease tiredness at
     * `lampSleepShare` of the rate (where it and a lit candle's light overlap, the stronger counts). Unlike the candle's
     * glow, it doesn't make it drowsy. Off, it does nothing.
     */
    lampOnCatch: number;
    lampLightPull: number;
    lampLightRange: number;
    lampSleepShare: number;
    /** On, its light widens how far every critter sees from the floor by this share of the lived span each way (11/22). */
    lampSight: number;
    /**
     * Holding (or carrying) the doll eases boredom this much a second, and tires it this much (unpunished) (twelfth
     * pass; until then holding it eased loneliness, 0.06 a second).
     */
    dollHoldFunPerSec: number;
    dollHoldTirePerSec: number;
    /** Cuddling the doll (lying down with it) eases fear this much a second (twelfth pass). */
    dollCuddleFearPerSec: number;
    /** Holding or carrying the ball eases boredom this much a second. */
    ballHoldFunPerSec: number;
    /**
     * A short lie-down on the bed eases tiredness this much a second (0.13 until the tenth pass, 0.05 until the
     * twelfth); anywhere else, the other. Both below sleep on the bed, which is the best way (Rob, 11/20). A lie-down only
     * eases tiredness above `restPaysAbove`; below it the boredom it costs is all it gets.
     */
    bedRestPerSec: number;
    floorRestPerSec: number;
    restPaysAbove: number;
    /** Lying down is a little boring, a second (punished, as any rise is). */
    restBoredPerSec: number;
    /** Resting on the bed eases soreness slowly, a second. */
    bedRestSorePerSec: number;
    /** Resting or sleeping on the bed makes it bored and a little hungrier, a second (unpunished, like a drift). */
    bedBoredPerSec: number;
    bedHungryPerSec: number;
    /** Asleep with the doll, tiredness eased per second (between the floor's and the bed's). */
    sleepDollPerSec: number;
    /** Any sleep eases fear this much a second. */
    sleepCalmsFearPerSec: number;
    /** Asleep on the bed, tiredness eased per second. */
    sleepBedPerSec: number;
    /**
     * Asleep on the bed with the doll beside it (within its reach), tiredness eased per second: the best sleep of all
     * (thirteenth pass, Rob: "quite effective, especially with the doll").
     */
    sleepBedDollPerSec: number;
    /** Asleep anywhere else (on the floor, or curled up with the doll), tiredness eased per second. */
    sleepFloorPerSec: number;
    /**
     * Asleep with the doll, loneliness eased per second too, and (SL, Rob 11/23) upset, and fear more than any sleep does;
     * on the bed with the doll beside it, the same.
     */
    dollSleepPerSec: number;
    dollSleepCalmPerSec: number;
    dollSleepBravePerSec: number;
    /** Asleep where the fountain lulls it, upset eased per second too (SL, Rob 11/23). */
    lullCalmPerSec: number;
    /**
     * Jumping on the bed: boredom and upset it eases, and how many times a plain jump's effort it takes (HC, Rob 11/23:
     * a jump tires it "a little tiny bit" unless an object is involved).
     */
    bedJumpFun: number;
    bedJumpCalm: number;
    bedJumpEffort: number;
    /** Bouncing on the trampoline eases boredom and upset (distress)... */
    trampolineFun: number;
    trampolineCalm: number;
    /** ...and makes it a little sore (pain) and a little scared (fear). Those rises are punished, as any rise is. */
    trampolineSore: number;
    trampolineScare: number;
    /**
     * NP (Rob, 11/25: "a bored critter should come back to it"): a bounce counts this much of a repeat toward getting used
     * to it (the mind's one rule, `mind.getsUsed`), so its fun wears thin more slowly than other things'. 1 is like any.
     */
    trampolineWears: number;
    /**
     * Things that make an action harder (Rob, 11/21: a multiplier on the body's row, never a cost of their own). Jumping on
     * the trampoline goes higher: `trampolineJumpEffort` times a jump. Rolling or kicking the ball about is a game of ball,
     * running after it: `ballPlayEffort` times a push or a hit. Pushing something heavy that doesn't move (the bed, the
     * trampoline, the platform) is straining: `heavyPushEffort` times a push.
     */
    trampolineJumpEffort: number;
    ballPlayEffort: number;
    heavyPushEffort: number;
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
     * A knock (R1): it fell off the ladder or the high shelf (the same chance a second as on the platform), or hopped
     * down from the high shelf with no ladder there. A little sore and a little scared, punished like any rise.
     */
    knockHurt: number;
    knockScare: number;
    /**
     * FL (11/24): falls only near an edge. Within `edgeNear` steps of an end of the high shelf or the platform it may fall
     * (the two chances above); anywhere else up there, never. By the edge it gets a little scared, `edgeScarePerSec` a
     * second to no more than `edgeFearMax` in all, and the scare the edge gave it goes again, `edgeEasePerSec`, once it
     * steps back or gets down. Stepping back takes it `edgeNear` and `edgeClear` more from the end.
     */
    edgeNear: number;
    edgeClear: number;
    edgeScarePerSec: number;
    edgeFearMax: number;
    edgeEasePerSec: number;
    /** FL: a fall that lands within `bedCatch` steps of the bed's middle is softer: this share of it lands. */
    bedCatch: number;
    bedFallShare: number;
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
     * first time; it gets used to it by the mind's one rule (`mind` below)...
     */
    squeakFright: number;
    /** ...eases loneliness and wakes it up a little (tiredness down) (and from the first squeak on, holding the doll is a comfort)... */
    squeakComfort: number;
    squeakWakes: number;
    /** ...and catches the eye this much, fading by half every so many seconds. */
    squeakDrawsEye: number;
    squeakHalfLifeSec: number;
    /** A lit candle lights up what is near it: things within this distance catch the eye up to this much more. */
    candleLightPull: number;
    candleLightRange: number;
    /**
     * The lit candle (SL, Rob 11/23: "it should make it harder to sleep when it's close. but it should reduce tiredness
     * and scared and upset when it's a little farther"). Within `candleWakesWithin` steps it keeps it awake and perks it up:
     * tiredness down this much a second. Farther, within its light, its glow soothes: tiredness down `candleRestPerSec`,
     * fear `candleGlowBravePerSec` and upset `candleGlowCalmPerSec` a second, and a sleep there eases faster
     * (`body.lullSleepTimes`). All quietly, unrewarded, so the flame doesn't draw it. (Until SL the whole glow both made it
     * drowsy and kept it awake.)
     */
    candleWakesWithin: number;
    candleRestPerSec: number;
    candleGlowBravePerSec: number;
    candlePerkPerSec: number;
    /** The jack-in-the-box popping also upsets it this much (twelfth pass). */
    jackUpset: number;
    /** A squeak eases upset this much (twelfth pass). */
    squeakCalm: number;
    /** The soup eases soreness (the best way) and fear, and speeds recovery from a low state: each one this much nearer its end. */
    soupHeal: number;
    soupSoothe: number;
    soupMends: number;
    /** The soup's smell catches the eye this much while it is full. */
    soupSmellDrawsEye: number;
    /** Throwing: boredom it eases for the apple, the ball and anything else. (Its effort is the body's.) */
    appleThrowFun: number;
    ballThrowFun: number;
    throwFun: number;
    /** How strongly each of these catches the eye, at first: dropping a thing, throwing it, the jack popping, a bounce on the bed, filling the soup, starting the jambox. */
    dropCatch: number;
    throwCatch: number;
    popCatch: number;
    bounceCatch: number;
    fillCatch: number;
    musicCatch: number;
    /**
     * The jambox (twelfth pass): pressed, it plays for `jamSec`. While it plays, within `jamNearRange` (but beyond its
     * reach) it eases tiredness, boredom and upset this much a second; farther off, less, down to nothing at the edge of
     * its sight. Within its reach it is too loud: fear up, and none of the good. Pressing it is a little fun at once.
     * Played more than `jamTooMuchSec` of the last ten minutes, music bores and upsets it instead.
     */
    jamSec: number;
    jamNearRange: number;
    /**
     * While it plays, the music catches the eye this much (its sound: see `Senses` in world.ts). 0 since the music came
     * in: only its start catches the eye (`musicCatch`, fading). Rob, 11/21: here so it can be tuned.
     */
    musicDrawsEye: number;
    jamTiredPerSec: number;
    jamBoredPerSec: number;
    jamUpsetPerSec: number;
    jamLoudFearPerSec: number;
    jamStartFun: number;
    jamTooMuchSec: number;
    /**
     * Small comforts for upset (thirteenth pass, Rob): eating the apple (a bite), pushing, hitting or throwing the ball
     * (a go), resting or sleeping on the bed (a second), watching the lava lamp (a second), nuzzling or pawing your hand.
     * The critter's own doing, so each is a reward: it can learn to calm itself. Sitting in a lit candle's glow (within
     * its light, beyond its reach) eases it too, a second, quietly (no reward), so the flame doesn't draw it.
     */
    appleCalm: number;
    ballCalm: number;
    bedCalmPerSec: number;
    lampCalmPerSec: number;
    handCalm: number;
    candleGlowCalmPerSec: number;
    /**
     * A lit candle's light spoils sleep (thirteenth pass, Rob: "like sleeping with the lights on"): close to it (SL: within
     * `candleWakesWithin`, was its whole light), a rest or a sleep eases tiredness at this share of the rate. The sleep is no longer for it, so it wakes less rested.
     */
    candleSleepShare: number;
    /** Lit, its light widens how far every critter sees from the floor by this share of the lived span each way (11/22). */
    candleSight: number;
    /**
     * The plant (thirteenth pass, Rob). Five stages, sprout to flower; the first step takes `plantFirstStageSec` of game
     * time and each one after `plantStageGrows` times as long. Under a window it grows `plantWindowTimes` as fast, and
     * for `plantWaterSec` after it is watered `plantWaterTimes` as fast (both: their product).
     */
    plantFirstStageSec: number;
    plantStageGrows: number;
    plantWindowTimes: number;
    plantWaterTimes: number;
    plantWaterSec: number;
    /**
     * Looking at the plant eases upset and loneliness this much a second when it is in flower, and at each stage its
     * share of that (sprout to flower: `plantStageShares`). In flower it catches the eye a little.
     */
    plantLookCalmPerSec: number;
    plantLookCompanyPerSec: number;
    plantStageShares: number[];
    flowerDrawsEye: number;
    /**
     * Eating the flower while low cures it at a rate: each feeling it is low in eases `flowerBite` at once (a reward),
     * then `flowerCurePerSec` more a second for `flowerCureSec`, but no lower than `flowerCureFloor` (quiet). Eaten
     * while it is well, the flower is bitter (upset `flowerBitter`). Either way the plant is cut back to a sprout.
     */
    flowerBite: number;
    flowerCurePerSec: number;
    flowerCureSec: number;
    flowerCureFloor: number;
    flowerBitter: number;
    /**
     * The glass urn of water (thirteenth pass, Rob): a drink eases hunger, upset and fear this much, and (since H2b, TE18)
     * tiredness `waterRefresh` only when the water is cold; warm water tires it a little (`heat.waterWarmTires`). It holds
     * `urnDrinks` drinks; a drink or a watering uses one.
     */
    waterFill: number;
    waterRefresh: number;
    waterCalm: number;
    waterSoothe: number;
    urnDrinks: number;
    /**
     * H2a (11/21, Rob: things come from somewhere). The bread box: pressed (by you, or it pushes or hits it) while no loaf
     * is out, a loaf comes out `breadOutSide` steps beside it, and the press is a little fun (`breadboxFun`, so a clunk
     * later is a let-down). Pressed while a loaf is out, even half eaten, it clunks and gives nothing. A loaf is three
     * bites, each a third of the apple (`breadBiteFill` of hunger, a third of `appleCalm` of upset), and each eases
     * tiredness `breadBiteRest`.
     */
    breadBiteFill: number;
    breadBiteRest: number;
    breadboxFun: number;
    breadOutSide: number;
    /**
     * The fountain (H2a): it fills the urn put within `fountainFillRange` steps of it, from empty to full in
     * `fountainFillSec`, with tepid water. Watching it eases boredom `fountainLookPerSec` a second, like the lava lamp.
     * Within `fountainSoundRange` its sound makes it a little sleepy (`fountainDrowsyPerSec`, quiet, like the candle's
     * glow; awake only, and its sound doesn't keep it from sleeping). Both wear thin: the look by the mind's one rule,
     * the sound as one more go of "the fountain's sound" every `fountainUsedEverySec` it hears it. Its sound catches the
     * eye `fountainSoundPull`.
     */
    fountainFillSec: number;
    fountainFillRange: number;
    fountainLookPerSec: number;
    fountainSoundRange: number;
    fountainDrowsyPerSec: number;
    fountainUsedEverySec: number;
    fountainSoundPull: number;
    /** The ice box (H2a's basket; H3): how many things it holds (Rob, 11/22: 3). */
    iceboxHolds: number;
    /** Within this many steps of the fountain, it sleeps more easily (H3: its sound's `lulls`; `body.lullSleepShare`). */
    fountainLullRange: number;
    /**
     * The fan bot (H3, Rob's TE11). Flying (its move setting), it goes `fanSpeed` steps a second along the room and back.
     * On or flying, it blows out a lit candle or the lit torch within `fanBlowRange` steps along the room. Its cold is
     * `heat.fanCold`.
     */
    fanSpeed: number;
    fanBlowRange: number;
    /**
     * The plant's fruit (H2b, Rob's TE14). After the flower, `fruitStageSec[0]` later a fruit grows on it, `[1]` later a
     * second, `[2]` later one falls, `[3]` later the other falls and the flower goes, and `[4]` later it is a bud again
     * (HQ's default for "after stage 9": it starts again from the bud). Each step goes faster under a window or watered,
     * as its growing does. A fruit falls `fruitFallSide` steps from the pot. On the floor it is ripe for `fruitRipeSec`,
     * then overripe for `fruitRotSec`, then rotten for `fruitRottenSec` (GF step C, Rob 11/29: "should take a pretty long
     * time": a day ripe, half a day overripe, half a day rotten, at a 20-minute day), then gone. Rotten is overripe to a
     * critter (the same sight and the same fever), and a bigger meal for a bug. Ripe, eating it fills `fruitFill` (more than a whole loaf) and calms
     * `fruitCalm`, and its colour catches the eye `fruitDrawsEye`. Overripe, it fills `overripeFill`, it smells (catching
     * the eye `overripeSmell`), and eating it brings on a fever (`sick.fever`). The plant only grows by day; until day and
     * night (D1) it is always day.
     */
    fruitStageSec: number[];
    fruitFallSide: number;
    fruitRipeSec: number;
    fruitRotSec: number;
    fruitRottenSec: number;
    fruitFill: number;
    fruitCalm: number;
    fruitDrawsEye: number;
    /**
     * FD (Rob, 11/23; the numbers are HQ's defaults). Bread goes stale `breadStaleSec` after it came out of the box; a cold
     * loaf ages `breadColdAges` times as fast, and one kept in the ice box, switched on, not at all (as a fruit). Stale, a
     * bite fills `breadStaleShare` of what a fresh one does (Rob's own number for it, if he set one) and eases nothing else.
     */
    breadStaleSec: number;
    breadColdAges: number;
    breadStaleShare: number;
    /**
     * FD (Rob, 11/23: fruit and flower "heal all ailments over time, regardless of their temp"). For `plantCureSec` after
     * eating a ripe fruit or a flower: every feeling eases `plantCurePerSec`, no lower than `plantCureFloor` (quiet), each
     * low state comes `plantCureMends` a second nearer its end, and a fever's clock runs `plantCureFeverTimes` as fast. The
     * flower's own cure while low (above) is on top.
     */
    plantCureSec: number;
    plantCurePerSec: number;
    plantCureFloor: number;
    plantCureMends: number;
    plantCureFeverTimes: number;
    /**
     * TE (Rob, 11/23; the numbers are HQ's defaults). A leaf used up grows back on the plant after `leafGrowsSec`; eaten raw
     * it fills `leafFill`. A leaf, ripe fruit or flower put down within `teaRange` steps of the urn's hot water makes tea. A
     * drink of it fills as water does (`waterFill`, `waterSoothe`), mends a low state `teaMends` and starts the plant's slow
     * cure; hot or tepid, soreness −`teaSore`, upset −`teaCalm` and boredom −`teaFun`; cold, soreness −`teaColdSore`, upset
     * −`teaColdCalm` and boredom −`teaColdFun`.
     */
    leafGrowsSec: number;
    leafFill: number;
    teaRange: number;
    teaSore: number;
    teaCalm: number;
    teaFun: number;
    teaColdSore: number;
    teaColdCalm: number;
    teaColdFun: number;
    teaMends: number;
    overripeFill: number;
    overripeSmell: number;
    /**
     * Glimmers (thirteenth pass, Rob): two things that go together, put next to each other by the critter, sparkle and
     * ease boredom `glimmerPay` at once (0 turns the payoff off). The sparkle lasts `glimmerSec` and catches the eye
     * `glimmerCatch`. It gets used to a pair's glimmer by the mind's one rule (`mind` below). The doll and the bed pay once,
     * then not until they've been apart `glimmerApartSec`.
     */
    glimmerPay: number;
    glimmerSec: number;
    glimmerCatch: number;
    glimmerApartSec: number;
    // (The let-down, `letDownPerSec`, was here: upset a second while it looked at the empty bowl, the empty urn or the
    // plant out of flower, needing what it gave before. Since 11/21 that is the mind's disappointment: `mind` below.)
    /**
     * A fright wakes it up (thirteenth pass, Rob): tiredness falls by this share of what fear rose (the jack's pop, a
     * squeak, a fall from the platform, music too close). Quiet, so it doesn't learn to scare itself awake.
     */
    frightWakes: number;
  };

  /** Rules about experience in general (Rob, 11/21: the mind's home). */
  mind: {
    /**
     * Getting used to things: it keeps a count for each thing it does to each thing (bouncing on the bed, popping the
     * jack, hearing the squeak, a pair's glimmer). Each repeat counts `getsUsed` as much as the one before, and the count
     * is forgotten by half every `forgetHalfLifeSec`, whatever it does meanwhile. Which feelings wear thin is one switch
     * each in `wearsThin`: -1, the easing of it wears thin (fun: boredom eased); +1, the rise of it (frights: fear
     * raised); 0, never (needs: hunger, rest, soreness; company; upset).
     */
    getsUsed: number;
    forgetHalfLifeSec: number;
    wearsThin: Record<DriveName, number>;
    /**
     * Disappointment (Rob, 11/21: in place of "tired for nothing" and the let-down). It expects of each thing what doing
     * that to it gave it before, feeling by feeling, worn thin as it is used to it, and only what it feels now where the
     * thing only pays above a level (your hand, a rest). A go that pays nothing (less than the thing's worthwhile amount)
     * when it expected at least `disappointAbove` is a dip of `disappointment` times what it expected. A go that does
     * nothing at all (no feeling, nothing moves: pushing the bed) is judged against what that action has paid on
     * anything. A thing with its own when-nothing-to-ease effect (a tummy ache) has that instead. Each go moves its
     * expectation `expectLearns` of the way to what it got, so a let-down fades the habit and a payoff brings it back.
     * `disappointUpset` 0: the dip is a lesson that changes no feeling, like a yuck's (a punishment with no upset kept);
     * 1: it is upset, a rise in upset (which lasts). Its frown shows for `disappointShowSec`.
     */
    disappointment: number;
    disappointAbove: number;
    expectLearns: number;
    disappointUpset: number;
    disappointShowSec: number;
    /**
     * What didn't work drops (NP; Rob, 11/26: "a habit is learned for the feeling it had at the time"). A try at a thing
     * that eases nothing and makes nothing happen (a nip at the other critter, licking the empty bowl, lapping at the
     * fountain, a clunk of the empty bread box), while a feeling was at `unpaidNeedAbove` or more, is a lesson against that
     * try for that feeling: the hold-back from "that feeling, seeing that thing" to the action grows by `unpaidLesson`
     * times the feeling's level (at the learning rate, as any lesson), times 1 + `unpaidGrows` for each such try at it it
     * still remembers, up to `unpaidMost` times. It forgets those tries by half every `unpaidForgetSec`; the lesson
     * itself fades as any lesson does. Once it moves on, nothing that pays later counts for that try. 0 turns it off.
     */
    unpaidLesson: number;
    unpaidNeedAbove: number;
    unpaidGrows: number;
    unpaidMost: number;
    unpaidForgetSec: number;
    /**
     * NP: the share of that lesson that also reaches seeing that thing, whatever it feels ("the fountain isn't for eating").
     * (Not the feeling alone, "eating doesn't pay when hungry": tried at 0.25 and 0.5, meals came slower and more died.)
     */
    unpaidSpread: number;
  };

  /**
   * Getting on with the other critter (C1a, MC3; Rob, 11/21). Each has an affinity for the other, 0 to 1, starting at
   * `affinityStart`. Close (within `closeRange` steps), it rises `closePerSec` a second, a share of what is left to 1, and
   * each meeting (coming to it, nuzzling it, being nuzzled) adds `meetRise` of what is left. A swat or a nip from the
   * other takes `hitDrop` off, as a fright it caused. Apart, it fades back to `affinityStart` by half every
   * `apartHalfLifeSec` (only down: a grudge is kept until they spend time together).
   *
   * Below `strangerBelow`, the other close by is a stranger: fear rises up to `strangerFearPerSec` a second (less the
   * nearer its affinity is to `strangerBelow`), to no more than `strangerFearMax`: a little scared. Close by, its
   * loneliness builds up slower by `closeEasesLoneliness` times its affinity (a share of the build-up, quiet).
   *
   * Coming to the other eases loneliness `comeRelief`, nuzzling it `nuzzleRelief` (for both of them), only while lonely
   * above `comfortAbove`, like your hand. A swat (hit) or a nip (eat) shoves the other `swatShove` steps and makes it
   * `swatHurt` sore and `swatScare` scared. The other's voice catches its eye `voiceCatch`, fading like any eye-catch.
   * Whatever it does to the other, it stands `meetApart` steps from it (within reach), beside it, not on top of it.
   */
  social: {
    affinityStart: number;
    closeRange: number;
    meetApart: number;
    closePerSec: number;
    meetRise: number;
    hitDrop: number;
    apartHalfLifeSec: number;
    strangerBelow: number;
    strangerFearPerSec: number;
    strangerFearMax: number;
    closeEasesLoneliness: number;
    comeRelief: number;
    nuzzleRelief: number;
    comfortAbove: number;
    swatShove: number;
    swatHurt: number;
    swatScare: number;
    voiceCatch: number;
    /**
     * TU (Rob, 11/24: "if they dont like each other they shouldnt be following each other"). How much of its pull the
     * other has on its eye, by how much it likes it: none at `pullFrom`, all of it at `pullFull`, up to `pullMost` times
     * above that. Under `followFrom` it doesn't go to the other by itself at all, only when you tap, name or tell it.
     */
    pullFrom: number;
    pullFull: number;
    pullMost: number;
    followFrom: number;
    /**
     * TP (Rob, 11/24): what the other critter is using, or is nearer to on its way there, catches its eye this much less
     * and is this much less worth touching, so the two don't do the same thing at once or fight over food. Not for what
     * shares well (`SHARED`), and not when you told it. In full while its strongest feeling is at `takenCalm` or less, not at
     * all at `takenDesperate` or more.
     */
    takenEye: number;
    takenDo: number;
    takenCalm: number;
    takenDesperate: number;
    /**
     * C2 (MC4, MC5): talking to each other. It hears what the other says within `hearRange` steps, awake. A word the
     * other says about what both are looking at (or doing), or the other's name for itself while it looks at the other,
     * teaches it at `hearShare` of the rate your words do. It warns the other off a thing that hurt it ("no candle") at
     * most every `warnEverySec`, and calls the other by name when lonelier than `callAbove` (feeling strength, 0 to 1)
     * and apart, at most every `callEverySec`. A 0 switches either off. Doing what it was told within `followSec` counts
     * as following it (MC3's biggest rise).
     */
    hearRange: number;
    hearShare: number;
    warnEverySec: number;
    callAbove: number;
    callEverySec: number;
    followSec: number;
    /**
     * C3c (MC6; Rob, 11/28, research/c3-others.md "Rob's answers" 4): the urge to teach. A number of its own, 0 to
     * `urgeCap` (the middle, never past it), not one of the seven feelings: it never kills, has no low state and moves no
     * feeling. It builds `urgePerSec` a second while both are awake and close (`closeRange`), and eases `urgeEase` each
     * time the other follows a word it taught. At `teachAbove` or more, at most every `teachEverySec` (0 switches teaching
     * off), with the other awake, in sight, within hearing and looking at a thing it has a word for, it says that word to
     * the other. The other saying the word, or heading for or touching the thing, within `followSec` is followed: the
     * teacher's "yes". Close, that is a nuzzle, which counts as `yesShare` of a pat for that word in the other's learning.
     */
    urgeCap: number;
    urgePerSec: number;
    urgeEase: number;
    teachAbove: number;
    teachEverySec: number;
    yesShare: number;
    /**
     * LK: liking that is earned (Rob, 11/25: they follow each other endlessly whatever their liking). Being close only
     * raises it a little (`closePerSec`, above, was 0.003). Good moments raise it, as a share of what is left to 1: coming to
     * it `comeRise` (a nuzzle, either way, `meetRise`), and playing or resting side by side, `sideBySidePerSec` a second
     * while both are close and both rest or sleep, or both are busy at things (not each other, and not eating). Bad ones
     * lower it: the other taking what it was going for or holding, `takenDrop`; a push from it, `pushDrop` (a swat or a nip,
     * `hitDrop`).
     */
    comeRise: number;
    sideBySidePerSec: number;
    takenDrop: number;
    pushDrop: number;
    /**
     * LK: a critter it knows catches its eye less each time it moves. Each time the other sets off walking in its sight it
     * counts `moveWears` of a repeat (the mind's `getsUsed`, forgotten by half every `forgetHalfLifeSec`), and the other's
     * moving pulls on its eye that much less.
     */
    moveWears: number;
    /**
     * LK: company wears thin, and after a while tires it (from TM). Time close adds up, and halves every `companyRestSec`
     * apart. For `companyLastsSec` (times 1 + `likedLasts` × its liking: longer the more it likes the other) close by, its
     * loneliness doesn't build up (EM); over as long again, it builds up more and more, and the other draws its eye less and
     * less, until neither the eye nor company keeps it there. Then it doesn't go to the other by itself.
     */
    companyLastsSec: number;
    likedLasts: number;
    companyRestSec: number;
    /**
     * LK: one it doesn't like (under `avoidBelow`, the liking it starts with: it has come to like it less than a stranger): when the other comes over to it, or to a thing within `avoidNear` of it
     * from further off, it walks away for `avoidSec` (not while a need is at `takenDesperate` or more) (a Caution with no hurt or fright in it: caution.ts). It pushes it away (`pushShove` steps) only while
     * upset at `pushUpsetAbove` or more, and never nuzzles it. Liked or not, it swats or nips the other by itself only while
     * upset at `swatUpsetAbove` or more. Told to, it does.
     */
    avoidBelow: number;
    avoidNear: number;
    avoidSec: number;
    pushUpsetAbove: number;
    pushShove: number;
    swatUpsetAbove: number;
    /**
     * LK: jealous. The other takes (picks up or eats) what it was going for or holding: upset rises `jealousUpset` times
     * how little it likes the other (1 − liking), and it likes it `takenDrop` less.
     */
    jealousUpset: number;
    /**
     * LK (was SP): bodies apart. Standing (not walking over) nearer than `spaceApart` to the other on the same level, it
     * eases away `spacePerSec` steps a second, never out of reach of what it is doing.
     */
    spaceApart: number;
    spacePerSec: number;
  };

  /**
   * Hot and cold (H1, 11/21: Rob's TE1 to TE8, TE15 to TE17, on HQ's defaults). Temperatures run 0 (the cold end) to 1 (the
   * hot end), 0.5 the middle; the comfortable band is `bandLow` to `bandHigh` (the middle third), where it changes nothing.
   *
   * Heat is a sense (TE5): a thing that gives off heat (its `senses.heat` in world.ts: the lit torch, the lit cauldron, the
   * lit candle, the bed) warms the air around it by its strength, less the further away it is, along the room and in
   * height, to nothing at its range. The room's own air is `roomAir` (D1 will make it warmer by day, cooler at night).
   *
   * Its body drifts toward the air where it stands at no more than `bodyPerSec` a second (a quarter of the slowest
   * feeling's own climb, tiredness's 0.001: TE2), at full speed while the gap is `bodyFullGap` or more and slower as it
   * closes. Exercise warms it `perEffort` a unit of effort (the third output of the body's converter, body.ts). Eating
   * moves it `foodWarms` of the food's own warmth past the middle (hot soup warms it, cold soup cools it).
   *
   * Rob's table (TE3), `climbs`, by feeling: +1 climbs faster when hot (and slower when cold), -1 slower when hot (and
   * faster when cold). Past the band it scales how fast each feeling climbs by itself (its own drift and its own climb, the
   * genome's `chem.drives`), up to 1 ± `endTimes` at the very end; never what things add or take away. It never kills by
   * itself (TE4): it hurts only through the feelings it speeds up.
   *
   * Food and drink carry their temperature (TE6): a bowl drifts toward the air where it is, the gap halving every
   * `foodHalfLifeSec` (hot soup is tepid in about 2 minutes, unless it stands by a fire). The cauldron's soup is `hotSoup`
   * while it is lit and `coldSoup` while it is not. Soup by its warmth (TE17): hot is today's soup and also eases boredom
   * `soupHotFun`, and (HC, Rob 11/23: "hot soup is medicinal") only hot soup heals soreness and fear and mends a low state.
   * Tepid and cold fill as much, with a small calm (`soupPlainCalm`), and cold also bores it `soupColdBored` and refreshes
   * it (tiredness −`soupColdRefresh`).
   *
   * The torch (TE7) and the cauldron (TE8): a lit torch within `lightsWithin` steps along the room lights a candle as it
   * comes close. The cauldron's fire (GF, Rob 11/29: "it should light the fire under the cauldron, and that fire should go
   * out over time"): a lit torch coming within `lightsWithin` lights it, and it burns `cauldronBurnSec` on its own, then
   * goes out; a lit torch that stays close keeps it at full. A pour from the can or the turning fan's wind puts it out.
   * An empty bowl within `fillRange` of the cauldron is filled
   * `fillSec` after it got there. Touched, the lit torch burns `torchBurn` and the lit cauldron `cauldronBurn` (the candle,
   * `world.candleBurn`). The lit torch's light is between the candle's and the lava lamp's.
   *
   * It feels hot or cold plainly (for a word, TR4) from `feelRamp` past the band's edge.
   */
  heat: {
    roomAir: number;
    bandLow: number;
    bandHigh: number;
    endTimes: number;
    climbs: Record<DriveName, number>;
    bodyPerSec: number;
    bodyFullGap: number;
    perEffort: number;
    foodWarms: number;
    foodHalfLifeSec: number;
    hotSoup: number;
    coldSoup: number;
    soupHotFun: number;
    soupColdBored: number;
    soupColdRefresh: number;
    /** Tepid or cold soup calms it this much (HC): the hot bowl's calm is the soup's own (`world.soupCalm`). */
    soupPlainCalm: number;
    torchHeat: number;
    torchRange: number;
    cauldronHeat: number;
    cauldronRange: number;
    /**
     * GH (Rob, 11/29: "being near the fire should increase hot"): the cauldron's heat follows its fire, not its pot. Lit,
     * it gives off `cauldronHeat`, all of it fresh and down to `fireEmbers` of it as embers (fire.ts `fireLeft`); out,
     * only the pot's leftover warmth, at `potWarmShare` of it (a chilled pot still cools the air by all of its cold, HC).
     * By the fire a body warms `fireWarmsPerSec` a second faster (heat.ts `tickBodyHeat`), up to the air where it stands.
     */
    fireEmbers: number;
    potWarmShare: number;
    fireWarmsPerSec: number;
    candleHeat: number;
    candleRange: number;
    bedHeat: number;
    bedRange: number;
    torchBurn: number;
    cauldronBurn: number;
    torchGlow: number;
    torchLightRange: number;
    torchLightPull: number;
    torchSleepShare: number;
    /** Lit, its light widens how far every critter sees from the floor by this share of the lived span each way (11/22). */
    torchSight: number;
    lightsWithin: number;
    /** How long the cauldron's fire burns once lit, with no lit torch near (GF, Rob 11/29: "that fire should go out over time"). */
    cauldronBurnSec: number;
    fillRange: number;
    fillSec: number;
    feelRamp: number;
    /**
     * Water by its warmth (H2b, Rob's TE18): every drink fills the same (`world.waterFill`); cold water eases tiredness
     * (`world.waterRefresh`), tepid water only fills (and its small calm), warm water tires it `waterWarmTires`. The
     * fountain's water is `fountainWater` (cold since H3); in the urn it drifts toward the air where it stands, as the soup does,
     * so an urn by the lit torch or the lit cauldron warms.
     */
    waterWarmTires: number;
    fountainWater: number;
    /**
     * The ice box, switched on (H3, Rob 11/22): what is in it cools toward `iceboxCold`, the gap halving every
     * `iceboxHalfLifeSec` (hot soup cold in about 30 s; TE10). Switched off, what is in it goes toward the room's air, as
     * food does (`foodHalfLifeSec`).
     */
    iceboxCold: number;
    iceboxHalfLifeSec: number;
    /**
     * The fan bot's cold (H3, TE11, TE5): on or flying, it cools the air by `fanCold`, less the further away along the room
     * and in height, to nothing at `fanRange` steps. It hangs in the air, so the floor under it cools by less than this.
     */
    fanCold: number;
    fanRange: number;
    /**
     * Warm things warm it (Rob, 11/22: "it would be nice to have warming elements"). Beside the plain drift toward the air,
     * a critter in a warm thing's heat (the heat its things add to the air where it stands, past the room's own) warms
     * `warmPerSec` a second faster at full warmth (`warmFull` of heat or more; less, the less), but only up to `warmUpTo`
     * (the middle): a warm thing takes the chill off quickly, and staying by it still makes it hot only at the plain pace.
     * Resting or asleep on the bed is a blanket: `bedBlanket` more of that warmth.
     */
    warmPerSec: number;
    warmFull: number;
    warmUpTo: number;
    bedBlanket: number;
    /**
     * The cauldron has a temperature of its own (Rob, 11/22: "the cauldron should stay warm for quite a while"): its
     * warmth, 0 cold to 1 at its hottest. Left alone it is as warm as the room, tepid (HC, Rob 11/23: "unlit pot is tepid.
     * but the fan should make it go cold, just as the torch makes it go hot"; `potRest`). While its fire is lit (since GF
     * burning on its own once the torch lights it, `cauldronBurnSec`) it heats to full in `cauldronHeatSec`; while the turning fan is within `fanChillsWithin` steps it cools to
     * its coldest as fast; both at once, it stays as it is. Once they go, the gap to the room halves every
     * `cauldronCoolHalfSec`. Its heat in the air, the soup it fills (from
     * `coldSoup` to `hotSoup`) and how it looks all follow its warmth.
     */
    cauldronHeatSec: number;
    cauldronCoolHalfSec: number;
    /** How near along the room the turning fan chills the cauldron (HC): as near as the torch heats it. */
    fanChillsWithin: number;
    /**
     * You hold the bowl by the cauldron, or the urn by the fountain (HC, Rob 11/23: "dispensers should work when i'm
     * holding an object"): it fills in this many seconds, and a full one is swapped for fresh.
     */
    heldFillSec: number;
    /** The ice box switched on gives off a little cold (HC): it cools the air by this, to nothing at its range. */
    iceboxChill: number;
    iceboxChillRange: number;
    /**
     * Warm bread (Rob, 11/22). The loaf carries a temperature like the soup (a fresh one from the box is the room's air) and
     * warms by the torch or the cauldron. A bite of warm bread (past the band) is a small comfort, like hot soup but less:
     * upset −`hotBreadCalm` and boredom −`hotBreadFun`
     * (FD, Rob 11/23: "hot bread makes critters more happy"; they were `warmBreadCalm` 0.02 and `warmBreadFun` 0.03, and
     * a new name gives every saved critter the new numbers); and, like all food, it warms the body. Tepid or cold, it just fills.
     */
    hotBreadCalm: number;
    hotBreadFun: number;
  };

  /**
   * Sickness (H2b, Rob's SK1 and SK3). Fever, the first external sickness: from eating overripe fruit. It lasts
   * `lastsSec` of its own clock, which runs `restTimes` as fast while it rests or sleeps, `byFireTimes` as fast where the
   * air is hot (past the comfortable band: by a fire) and `coolTimes` as fast where it is cold (H3's fan and ice box).
   * While it lasts its body warms `warmPerSec` a second, up to `warmShare` of the way from the middle to the hot end
   * above where it would be; once it ends, that warmth goes again at the same pace (the fever breaks). Each feeling
   * climbs by itself `climbs` times as fast (sore and tired, 1.5), soreness builds `aches` a second by itself (it aches),
   * it walks at `walk` of its speed and does a little less (`doesLess`, as a low state's). It hurts only through its
   * feelings (TE4), and it never spreads (SK5).
   */
  sick: {
    fever: {
      lastsSec: number;
      restTimes: number;
      byFireTimes: number;
      coolTimes: number;
      warmPerSec: number;
      warmShare: number;
      climbs: Record<DriveName, number>;
      aches: number;
      walk: number;
      doesLess: number;
    };
  };

  /**
   * Caution (CN, Rob 11/24: "Adrenaline + Wariness perhaps can be a single 'thing', Caution"; caution.ts). It starts when
   * scared rises `fearJolt`, or sore `painJolt`, in about a second, or when a rise of `crossJolt` takes either over its low
   * line, or it falls. For `fleeSec` it moves away from what it came from (`flee` added to leaving, `walk` times as fast);
   * over `lastsSec` in all, fading, it looks at it less (`look` off its pull on the eye), acts on it less (`act` off the
   * score) and keeps back when within `near` steps of it (`back` added to leaving). Who to blame: what it acted on in the
   * last `blameSec`. Repeats wear thin, by the mind's rule; worn to under `least` it doesn't start. `lastsSec` 0: off.
   * A Wag starts it too (WG), about the thing wagged at: `toldSec` in all, and no wearing thin. `toldSec` 0: it doesn't.
   */
  caution: {
    fearJolt: number;
    painJolt: number;
    crossJolt: number;
    fleeSec: number;
    lastsSec: number;
    flee: number;
    walk: number;
    look: number;
    act: number;
    back: number;
    near: number;
    blameSec: number;
    least: number;
    toldSec: number;
  };

  /**
   * C3a (MC11, Rob 11/28: "faces are learned, not known"): reading the other's face by lift (HQ, 11/28; faces.ts). While
   * awake, with the other in sight and within `social.hearRange`, each time it sees the other show a face (at most once
   * per face every `everySec`) it counts the moment, and each of its own feelings at `strongAbove` or more (content: none
   * is), for that face and over all faces. A feeling that rose by `riseBy` or more within `riseSec` counts 2. A cry or a
   * feeling word from the other while it shows the face counts `cryWeight` moments with that feeling. Counts halve every
   * `fadeHalfLifeSec`. It reads a face as a feeling once it has seen it `minSeen` times, with that feeling `minBoth` times,
   * and the feeling's lift for that face (how much more often it felt it with that face than with any) is `liftAbove` or
   * more and the highest. `learn` 0 switches it off (and C3b with it).
   * Born reading (Rob, 11/28): the faces in `innate` (and their low states) it reads from birth as their own feeling; those
   * are never counted, never fade and are never learned over.
   */
  faces: {
    innate: string[];
    learn: number;
    strongAbove: number;
    everySec: number;
    riseBy: number;
    riseSec: number;
    cryWeight: number;
    fadeHalfLifeSec: number;
    minSeen: number;
    minBoth: number;
    liftAbove: number;
    /**
     * C3b (Rob, 11/28; helping.ts). `help` 0 switches all of C3b off. At a moment it reads the other's face (as above):
     * read as scared, its fear rises `catchShare` times the other's fear; read as upset, angry, sore, lonely or hungry (or
     * their low states), its upset rises `catchShare` times the other's strongest feeling; never past `catchCap`. Read as
     * content, its upset eases `contentEase`. A face it reads as sore, scared, upset, lonely or hungry catches its eye
     * `helpCatch` on the other's body, as a cry does (`social.voiceCatch`). A nuzzle of one it reads as sore, scared, upset
     * or lonely soothes it as `comfortShare` of a pat (down to `chem.soothedFloor`). Holding food, with its own hunger under
     * `giveBelow`, it can carry the food to the other and put it down within its reach; eaten by the other within
     * `giftSec`, that is a gift eaten. Comforting and giving ease what it caught.
     */
    help: number;
    catchShare: number;
    catchCap: number;
    contentEase: number;
    helpCatch: number;
    comfortShare: number;
    giveBelow: number;
    giftSec: number;
  };


  /** Appearance (C1b: the colours, size, roundness, ear count and eye size, and the lab's six shape genes). Only the view reads these. */
  look: LookGenes;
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
  const out = fill(defaultGenome(), saved) as Genome;
  // (The look has its own check: every gene a game option or in range, and the six shape genes of a save from before
  // them filled in from the old eight, with no change to the save's version.)
  const given = saved !== null && typeof saved === 'object' ? (saved as { look?: unknown }).look : undefined;
  out.look = completeGameLook(given);
  return out;
}

/** A low state's effects: anything not given is "no change". */
function lowEffect(name: string, given: Partial<Omit<LowEffect, 'name' | 'drives'>> & { drives?: Partial<Record<DriveName, number>> }): LowEffect {
  const drives: Record<DriveName, number> = { hunger: 0, tiredness: 0, boredom: 0, loneliness: 0, distress: 0, pain: 0, fear: 0 };
  Object.assign(drives, given.drives ?? {});
  return {
    name,
    walk: given.walk ?? 1,
    drives,
    feelInputs: given.feelInputs ?? 1,
    attentionNoise: given.attentionNoise ?? 1,
    decisionNoise: given.decisionNoise ?? 1,
    sleepLonger: given.sleepLonger ?? 1,
    doesLess: given.doesLess ?? 0,
    avoids: given.avoids ?? 0,
    answers: given.answers ?? 1,
  };
}

/**
 * Numbers whose meaning changed in the twelfth pass, as paths into the genome. A pet saved before it gets today's
 * values for these on load, so the new rules (feelings that hold, the doll and the bed's new effects) apply to it too.
 * Some were retuned because of the new rules: loneliness builds slower and the yucks are smaller because they no longer
 * fade, and sleep is a little shorter and does more. Every other number it was born with stays as it was.
 */
export const RETUNED_V11: readonly string[] = [
  'chem.drives.distress.halfLifeSec',
  'chem.drives.pain.halfLifeSec',
  'chem.drives.fear.halfLifeSec',
  'chem.drives.loneliness.driftPerSec',
  'world.dollCuddleSleepy',
  'world.bedRestPerSec',
  'world.toyBite',
  'world.sleepBedPerSec',
  'world.sleepFloorPerSec',
  'body.sleepMinSec',
];

/**
 * Numbers retuned in the thirteenth pass (Rob's answers, 11/20): rest and sleep rest it more. A pet saved before gets
 * today's values for these on load, so it sleeps as a newborn does now. (More join this list as the pass goes on.)
 */
export const RETUNED_V12: readonly string[] = [
  'world.bedRestPerSec',
  'world.floorRestPerSec',
  'world.sleepDollPerSec',
  'world.sleepBedPerSec',
  'world.sleepFloorPerSec',
  // (Getting about tiring it more, section 15, was 'body.walkTirePerUnit' and 'body.exerciseTire' here. Since 11/21 those
  // are the body's effort rows, which an older save doesn't have, so it gets today's.)
];

/**
 * Numbers retuned by HC (Rob, 11/23: hot, tepid and cold, and what tires it). A critter saved before gets today's values
 * for these on load, so Rob's own critters live by them too.
 */
export const RETUNED_V19: readonly string[] = [
  'heat.foodWarms',
  'heat.bodyPerSec',
  'heat.cauldronBurn',
  'heat.cauldronCoolHalfSec',
  'world.bedJumpFun',
  'world.trampolineFun',
  'world.trampolineJumpEffort',
  'body.effort.jump',
  'body.walkEffortPerUnit',
];

/**
 * Numbers retuned by SL (Rob, 11/23: what helps it sleep), from what they were. A saved critter that still has the old
 * number takes today's on load; one someone changed by hand stays. (By value, not by save version: another pass was being
 * built at the same time.)
 */
export const RETUNED_SL: readonly (readonly [string, number])[] = [
  ['world.sleepDollPerSec', 0.035],
  ['world.candleGlowCalmPerSec', 0.001],
  ['body.sleepMinSec', 20],
];

/**
 * Numbers retuned by NP (11/28: what paid well sticks), from what they were: a saved critter still on the old number
 * takes today's on load, as for SL.
 */
export const RETUNED_NP: readonly (readonly [string, number])[] = [['world.trampolineFun', 0.35]];

/** Numbers retuned by LK (11/28: liking that is earned; a let-down is upsetting), from what they were. */
export const RETUNED_LK: readonly (readonly [string, number])[] = [['social.closePerSec', 0.003], ['mind.disappointUpset', 0]];

/** Numbers retuned by BT (11/28: a pat no longer eases tiredness, Rob 11/23), from what they were. */
export const RETUNED_BT: readonly (readonly [string, number])[] = [
  ['chem.patTirednessRelief', 0.1],
  // (BT fixes, 11/28: the window before a Scold, 3 s, was 2.)
  ['lang.scoldPairSec', 2],
];

/** Take today's number for each of these paths that still has its old one. */
export function retuneFrom(g: Genome, from: Genome, olds: readonly (readonly [string, number])[]): void {
  for (const [path, old] of olds) {
    const keys = path.split('.');
    const last = keys[keys.length - 1];
    const at = keys.slice(0, -1).reduce<Record<string, unknown> | undefined>((o, k) => o?.[k] as Record<string, unknown> | undefined, g as unknown as Record<string, unknown>);
    if (at && at[last] === old) retune(g, from, [path]);
  }
}

/** Set each of these genome paths to its value in `from`. */
export function retune(g: Genome, from: Genome, paths: readonly string[]): void {
  for (const path of paths) {
    const keys = path.split('.');
    let to: Record<string, unknown> = g as unknown as Record<string, unknown>;
    let src: Record<string, unknown> = from as unknown as Record<string, unknown>;
    for (const k of keys.slice(0, -1)) {
      to = to[k] as Record<string, unknown>;
      src = src[k] as Record<string, unknown>;
      if (!to || !src) break;
    }
    const last = keys[keys.length - 1];
    if (to && src && last in src) to[last] = src[last];
  }
}

export function defaultGenome(): Genome {
  return {
    version: 1,

    chem: {
      drives: {
        hunger: { start: 0.15, driftPerSec: 0.004, halfLifeSec: 0, climbShare: 0, climbsAbove: 0 },
        // (0.002 until the tenth pass. With sleep, tiredness is something it sleeps off every few minutes.)
        tiredness: { start: 0.1, driftPerSec: 0.001, halfLifeSec: 0, climbShare: 0, climbsAbove: 0 },
        boredom: { start: 0.4, driftPerSec: 0.006, halfLifeSec: 0, climbShare: 0, climbsAbove: 0 },
        loneliness: { start: 0.3, driftPerSec: 0.0015, halfLifeSec: 0, climbShare: 0, climbsAbove: 0 },
        // Twelfth pass (Rob, 11/20): upset and sore no longer fade. Once something sets them off they keep rising until
        // something eases them; scared holds where it is. (Until then upset halved every 12 s, sore every 4 s, scared every 6 s.)
        distress: { start: 0, driftPerSec: 0, halfLifeSec: 0, climbShare: 0.0015, climbsAbove: 0.3 },
        pain: { start: 0, driftPerSec: 0, halfLifeSec: 0, climbShare: 0.001, climbsAbove: 0.3 },
        fear: { start: 0, driftPerSec: 0, halfLifeSec: 0, climbShare: 0, climbsAbove: 0 },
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
      // (BT: a pat no longer eases tiredness, Rob 11/23. Was 0.1.)
      patTirednessRelief: 0,
      patFearRelief: 0.15,
      patUpsetRelief: 0.04,
      patSoreRelief: 0.08,
      patBoredomRelief: 0.05,
      voiceBoredomRelief: 0.04,
      voiceTirednessRelief: 0.03,
      voiceFearRelief: 0.03,
      voiceUpsetRelief: 0.03,
      scoldTirednessRelief: 0.05,
      soothedFloor: 0.3,
      boredomBareTimes: 2,
      boredomBusyAt: 10,
      // (LK, 11/28: HQ's default, for Rob to check.)
      upsetWithHurt: 0.5,
      // (FR, 11/29: HQ's numbers, measured, for Rob to try.)
      wantUpsetPerSec: 0.01,
      wantUpsetUpTo: 0.45,
      thwartUpset: 0.15,
      wokenUpset: 0.4,
    },

    low: {
      above: 0.7,
      leaveBelow: 0.6,
      recoverSec: 20,
      deathAt: 0.95,
      deathAfterSec: 180,
      deathClockBack: 2,
      sobEverySec: 20,
      states: {
        // Hungry: slow, tired, sore, upset, not interested in doing things.
        hunger: lowEffect('stupor', { walk: 0.6, drives: { tiredness: 0.001, pain: 0.0005, distress: 0.0005 }, doesLess: 0.15 }),
        // Tired: slow, drives count for less, sleeps longer, looks about less.
        tiredness: lowEffect('languor', { walk: 0.7, feelInputs: 0.6, sleepLonger: 1.5, attentionNoise: 0.5 }),
        // Bored: tired, drives count for less, looks about less, sticks to its habits more.
        boredom: lowEffect('depression', { drives: { tiredness: 0.001 }, feelInputs: 0.6, attentionNoise: 0.5, decisionNoise: 0.6 }),
        // Lonely: does less, sad, frowns, cries (the sobbing: see `sobEverySec`).
        loneliness: lowEffect('depression', { doesLess: 0.4 }),
        // Upset: less careful, reckless, responds less to pats, scolds, pointing and you.
        distress: lowEffect('anger', { decisionNoise: 1.6, attentionNoise: 1.4, answers: 0.5 }),
        // Sore: slow, tired, upset, scared, does less.
        pain: lowEffect('handicapped', { walk: 0.5, drives: { tiredness: 0.001, distress: 0.0005, fear: 0.0005 }, doesLess: 0.15 }),
        // Scared: habits count for less, relies on you more, avoids things, upset, less tired.
        fear: lowEffect('trauma', { decisionNoise: 1.5, answers: 1.5, avoids: 0.4, drives: { distress: 0.0005, tiredness: -0.001 } }),
      },
    },

    brain: {
      learnRate: 0.07,
      responsibleHalfLifeSec: 3,
      fastWeightFadeHalfLifeSec: 60,
      slowWeightKeep: 0.25,
      decisionNoise: 0.22,
      attentionNoise: 0.2,
      // (NP, TF: HQ's defaults for Rob to check.)
      needFocus: 0.6,
      boredWiden: 0.5,
      needPull: 1,
      tryNewAbove: 0.5,
      tryNewWithin: 20,
      frightHolds: 0.05,
      strongFrom: 0.4,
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
      seenShare: 0.5,
      pointPull: 2.0,
      pointHalfLifeSec: 3,
      lookAtTap: 1.2,
      gestureNear: 12,
      snapComeNear: 1,
      snapComeFar: 0.15,
      snapLookFar: 0.5,
      tapGoNear: 0.45,
      tapGoFar: 0.05,
      tapSeeNear: 0.95,
      tapSeeFar: 0.2,
      tapBehind: 0.6,
      tapLooksTo: 0.5,
      showPull: 2.0,
      showHalfLifeSec: 3,
      sightShare: 0.5,
      eyeCatchHalfLifeSec: 2.5,
      wordPull: 2.0,
      heardHalfLifeSec: 3,
      reactionSec: 0.3,
      painSpreads: 1,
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
        { tract: 'decision', input: 'hear:throw', output: 'throw', weight: 0.8 },
        { tract: 'attention', input: 'hear:jambox', output: 'jambox', weight: 0.9 },
        { tract: 'attention', input: 'hear:playing jambox', output: 'playing jambox', weight: 0.9 },
        { tract: 'attention', input: 'hear:plant', output: 'plant', weight: 0.9 },
        { tract: 'attention', input: 'hear:plant in flower', output: 'plant in flower', weight: 0.9 },
        { tract: 'attention', input: 'hear:water', output: 'water', weight: 0.9 },
        { tract: 'attention', input: 'hear:empty urn', output: 'empty urn', weight: 0.9 },
        { tract: 'attention', input: 'hear:glowing lamp', output: 'glowing lamp', weight: 0.9 },
        // C1a: the other critter's name turns its head to it.
        { tract: 'attention', input: 'hear:critter', output: 'critter', weight: 0.9 },
        // It is born playful and knows to lie down when tired. When hungry it has the urge to put
        // things in its mouth, but it does NOT know which thing is food: that it finds out by
        // biting the wrong things, or sooner if you tell it.
        { tract: 'attention', input: 'feel:tiredness', output: 'bed', weight: 0.5 },
        { tract: 'attention', input: 'feel:boredom', output: 'ball', weight: 0.4 },
        // Hungry: try eating whatever it is looking at. Not hungry: leave things out of its mouth.
        { tract: 'decision', input: 'feel:hunger', output: 'eat', weight: 0.35 },
        { tract: 'decision', input: 'bias', output: 'eat', weight: -0.5 },
        // GF step C (Rob, 11/29: "hungry critters should obviously try eating when presented with an unfamiliar object"):
        // hungry, with a thing new to its mouth in front of it, it leans hard to try it. A food, it learns it; not a food,
        // it learns that, and once tried the kind isn't new any more (brain.ts `hungryByNew`).
        { tract: 'decision', input: 'is:hungry by a new thing', output: 'eat', weight: 1.2 },
        // Tired: it lies down, and once it is tired enough (see `sleepAbove`) it goes to sleep. Asleep, it tends to
        // sleep on when something stirs it, and to wake up when it isn't tired any more.
        { tract: 'decision', input: 'feel:tiredness', output: 'rest', weight: 0.1 },
        { tract: 'decision', input: 'feel:tiredness', output: 'sleep', weight: 0.8 },
        { tract: 'decision', input: 'is:asleep', output: 'sleep', weight: 0.3 },
        { tract: 'decision', input: 'is:asleep', output: 'wake up', weight: 0.5 },
        // Up on the platform it likes it there, and is in no hurry to come down (Rob, 11/20: "make it linger"). (+0.2,
        // a pull to come down, in the first round of the eleventh pass: it stayed about 2 s.)
        { tract: 'decision', input: 'is:on platform', output: 'descend', weight: -0.6 },
        // FL: by an edge up high, a pull to step back from it (`leave`, up there, is stepping back).
        { tract: 'decision', input: 'is:at edge', output: 'leave', weight: 0.9 },
        // FL: hungry, it comes down. Falls used to bring it down; without them it liked it up there till it starved (left
        // alone 20 minutes, 7.6 of 30 died, and 5.3 with this; 5.9 before FL, all on TU). Not hungry, it lingers as before.
        { tract: 'decision', input: 'feel:hunger', output: 'descend', weight: 0.6 },
        // A few starting hunches. Weak on purpose: experience should matter more.
        { tract: 'decision', input: 'feel:boredom+see:ball', output: 'push', weight: 0.3 },
        { tract: 'decision', input: 'feel:boredom', output: 'jump', weight: 0.2 },
        { tract: 'decision', input: 'bias', output: 'come', weight: 0.4 },
        { tract: 'decision', input: 'bias', output: 'rest', weight: -0.6 },
        // H2a: a word for the bread box, the fountain or the ice box turns its head to it. (Nothing about pressing the box
        // when hungry: whether it learns that is B4's question, measured, not written.)
        { tract: 'attention', input: 'hear:bread box', output: 'bread box', weight: 0.9 },
        { tract: 'attention', input: 'hear:fountain', output: 'fountain', weight: 0.9 },
        { tract: 'attention', input: 'hear:ice box', output: 'ice box', weight: 0.9 },
        // H2b: a word for the fruit, ripe or overripe, turns its head to it.
        { tract: 'attention', input: 'hear:fruit', output: 'fruit', weight: 0.9 },
        { tract: 'attention', input: 'hear:overripe fruit', output: 'overripe fruit', weight: 0.9 },
        // TE: a word for the leaf, the picked flower or the tea turns its head to it.
        { tract: 'attention', input: 'hear:leaf', output: 'leaf', weight: 0.9 },
        { tract: 'attention', input: 'hear:picked flower', output: 'picked flower', weight: 0.9 },
        { tract: 'attention', input: 'hear:tea', output: 'tea', weight: 0.9 },
        // GA, GB: a word for any of the Garden's living things or things turns its head to it (the usual instinct, nothing
        // more: it isn't born knowing a tomato is food, and eating a bug is learned, never instinct: Rob, 11/28).
        ...GARDEN_HEARS.map((c) => ({ tract: 'attention' as const, input: `hear:${c}`, output: c, weight: 0.9 })),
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
      showGain: 1.6,
      nameNearRange: 8,
      nameNearShows: 0,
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
      nearStrength: 0.5,
      wrongWordDown: 0.35,
      wrongWordSec: 3,
      // (11/22: the teaching report's "did what it was told". 10 s is the guess window's half; the last 20 commands.)
      obeyWithinSec: 10,
      obeyKeep: 20,
      doubtSec: 120,
      doubtStrength: 0.5,
      tornAt: 0.6,
      tiltSec: 1,
      cryPairShare: 0.47,
      praiseWordReward: 0.2,
      scoldWordPunishment: 0.25,
      cryBackedSec: 3,
      cryWears: 0.05,
      cryRecovers: 0.5,
      scoldAimSec: 0.5,
      scoldAimSpreads: 1,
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
      renameShare: 0.5,
      renameWithinSec: 60,
      nameTakesOver: 1,
      mutualExclusivityPat: 0.3,
      scoldPairSec: 3,
      patPairSec: 3,
      moveFromGoes: 3,
      moveWithinSec: 20,
      talkativeness: 0.75,
      speakCooldownSec: 2.5,
      maxWords: 24,
    },

    body: {
      walkSpeed: 24,
      // (R1: the high shelf, 22 up, in about 2 seconds.)
      climbSpeed: 11,
      reach: 9,
      standOff: 0.8,
      comeStandOff: 0.4,
      // (Rob, 11/21: one row each, folding in the thirteenth pass's tiring numbers. With the converter at 0.03 tiredness
      // and 0.005 hunger a unit, a jump, a climb, and pushing or hitting the ball cost what exercise did, 0.03 and 0.005;
      // a throw 0.05, as it did with its own +0.02 on top; a pick-up 0.01; walking 0.0002 a unit and carrying 0.0001 on
      // top. Pushing or hitting anything else is light, 0.006; eating, looking and lying down cost nothing.)
      effort: {
        wait: 0,
        come: 0,
        leave: 0,
        push: 0.2,
        hit: 0.2,
        eat: 0,
        rest: 0,
        // (HC, 11/23: was 1. 19 of 20 jumps in Rob's room were at nothing bouncy, and were half of all its tiredness.)
        jump: 0.15,
        look: 0,
        grab: 1 / 3,
        carry: 1 / 3,
        drop: 0,
        sleep: 0,
        'wake up': 0,
        climb: 1,
        descend: 0,
        throw: 5 / 3,
      },
      // (HC, 11/23: was 0.0002 / 0.03. Playing with things tires it, getting about less so.)
      walkEffortPerUnit: 0.0001 / 0.03,
      carryEffortPerUnit: 0.0001 / 0.03,
      tirePerEffort: 0.03,
      hungerPerEffort: 0.003,
      exerciseAt: 1,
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
        throw: 1.0,
      },
      comeMinSec: 0.8,
      handFedSec: 3,
      carrySpeed: 0.7,
      holdAhead: 2,
      carryTurnFromWall: 20,
      approachTimeoutSec: 12,
      sleepAbove: 0.6,
      sleepNeedsQuiet: 1,
      sleepWindowNear: 5,
      // (H3, HQ's defaults for Rob's "promote sleep": the lamp's rule turned round.)
      lullSleepShare: 0.8,
      lullSleepTimes: 1.25,
      sleepWakeBelow: 0.06,
      hungerWakesAbove: 0.8,
      // (SL, Rob 11/23: "critters should sleep less on average". Was 20: a nap that had slept its tiredness off in 10 s
      // went on to 20.)
      sleepMinSec: 12,
      sleepMaxSec: 60,
      throwSpeed: 25,
      patsToWake: 3,
      patWakeWindowSec: 5,
      wordsToWake: 2,
      wordWakeWindowSec: 15,
    },

    world: {
      candleBurn: 0.5,
      flameDrawsEye: 0.3,
      toyBite: 0.025,
      ballBite: 0.04,
      tummyAche: 0.01,
      bedChew: 0.03,
      bedHit: 0.025,
      yuckLesson: 6,
      jackFright: 0.45,
      jackFun: 0.15,
      jackCompany: 0.05,
      jackBoingFun: 0.05,
      jackBoingCompany: 0.03,
      dollCuddleCalmPerSec: 0.03,
      dollCuddleFunPerSec: 0.03,
      dollCuddleCompanyPerSec: 0.02,
      // (0.04 in the eleventh pass: Rob, 11/20, "cuddling with the doll doesn't make it sleepy".)
      dollCuddleSleepy: 0,
      lampLookPerSec: 0.1,
      lampDrawsEye: 0.15,
      lampOnCatch: 0.6,
      lampLightPull: 0.35,
      lampLightRange: 35,
      lampSleepShare: 0.33,
      // (11/22, Rob: lights make the room more visible. The torch the most, the lamp next, the candle least; all three on
      // and it sees the whole room: 0.5 + 0.3 + 0.2 + 0.1.)
      lampSight: 0.2,
      dollHoldFunPerSec: 0.02,
      dollHoldTirePerSec: 0.002,
      dollCuddleFearPerSec: 0.03,
      ballHoldFunPerSec: 0.01,
      // (Thirteenth pass, Rob: rest and sleep rest it more, so a sleep is shorter. Were bed rest 0.018, floor rest 0.01,
      // asleep with the doll 0.024, on the bed 0.03, on the floor 0.018.)
      bedRestPerSec: 0.03,
      floorRestPerSec: 0.015,
      restPaysAbove: 0.3,
      restBoredPerSec: 0.01,
      bedRestSorePerSec: 0.01,
      bedBoredPerSec: 0.003,
      bedHungryPerSec: 0.001,
      // (SL: was 0.035, hardly more than the floor's 0.03.)
      sleepDollPerSec: 0.045,
      sleepCalmsFearPerSec: 0.01,
      sleepBedPerSec: 0.05,
      sleepBedDollPerSec: 0.07,
      sleepFloorPerSec: 0.03,
      dollSleepPerSec: 0.01,
      dollSleepCalmPerSec: 0.01,
      dollSleepBravePerSec: 0.02,
      lullCalmPerSec: 0.01,
      bedJumpFun: 0.2,
      bedJumpCalm: 0.1,
      bedJumpEffort: 1 / 0.15,
      // (NP: twice what it was, 0.35, and it wears thin more slowly: `trampolineWears`.)
      trampolineFun: 0.7,
      trampolineCalm: 0.15,
      trampolineSore: 0.03,
      trampolineScare: 0.03,
      trampolineWears: 0.5,
      // (Of a plain jump's effort: 1.5 of a hard burst, as it was before plain jumps were made light.)
      trampolineJumpEffort: 1.5 / 0.15,
      ballPlayEffort: 5,
      heavyPushEffort: 5,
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
      // (R1: half the platform's fall, and no upset: "a small knock".)
      knockHurt: 0.1,
      knockScare: 0.12,
      // (FL: every number here is a default for Rob to check.)
      edgeNear: 4,
      edgeClear: 1.5,
      edgeScarePerSec: 0.05,
      edgeFearMax: 0.25,
      edgeEasePerSec: 0.1,
      bedCatch: 8,
      bedFallShare: 0.25,
      soupFill: 0.3,
      soupCalm: 0.12,
      soupSleepy: 0.06,
      soupSpill: 0.06,
      soupAche: 0.04,
      soupWorthAbove: 0.2,
      squeakFright: 0.3,
      squeakComfort: 0.06,
      squeakWakes: 0.04,
      squeakDrawsEye: 0.6,
      squeakHalfLifeSec: 4,
      candleLightPull: 0.25,
      candleLightRange: 30,
      candleWakesWithin: 10,
      candleRestPerSec: 0.002,
      candleGlowBravePerSec: 0.004,
      candlePerkPerSec: 0.004,
      jackUpset: 0.1,
      squeakCalm: 0.05,
      soupHeal: 0.25,
      soupSoothe: 0.15,
      soupMends: 0.5,
      soupSmellDrawsEye: 0.1,
      appleThrowFun: 0.1,
      ballThrowFun: 0.3,
      throwFun: 0.05,
      dropCatch: 0.4,
      throwCatch: 0.4,
      popCatch: 0.6,
      bounceCatch: 0.25,
      fillCatch: 0.5,
      musicCatch: 0.6,
      jamSec: 60,
      jamNearRange: 30,
      musicDrawsEye: 0,
      jamTiredPerSec: 0.004,
      jamBoredPerSec: 0.008,
      jamUpsetPerSec: 0.006,
      jamLoudFearPerSec: 0.01,
      jamStartFun: 0.04,
      jamTooMuchSec: 180,
      appleCalm: 0.04,
      ballCalm: 0.03,
      bedCalmPerSec: 0.002,
      lampCalmPerSec: 0.01,
      handCalm: 0.04,
      // (SL: was 0.001.)
      candleGlowCalmPerSec: 0.004,
      candleSleepShare: 0.5,
      candleSight: 0.1,
      plantFirstStageSec: 120,
      plantStageGrows: 1.5,
      plantWindowTimes: 2,
      plantWaterTimes: 2,
      plantWaterSec: 300,
      plantLookCalmPerSec: 0.015,
      // (0.01 until 11/21: Rob, company it can find alone, NEXT-PASS section 1.)
      plantLookCompanyPerSec: 0.08,
      plantStageShares: [0.2, 0.4, 0.6, 0.8, 1],
      flowerDrawsEye: 0.08,
      flowerBite: 0.05,
      flowerCurePerSec: 0.01,
      flowerCureSec: 60,
      flowerCureFloor: 0.6,
      flowerBitter: 0.04,
      waterFill: 0.38,
      waterRefresh: 0.3,
      waterCalm: 0.04,
      waterSoothe: 0.04,
      urnDrinks: 3,
      // (H2a, 11/21: defaults, not tuned. A bite is a third of the apple's 0.45; the press is as much fun as a jump.)
      breadBiteFill: 0.15,
      breadBiteRest: 0.05,
      breadboxFun: 0.08,
      breadOutSide: 13,
      // (The fountain fills the urn in about 10 s (Rob's default); its look is the lava lamp's, its sound the candle glow's
      // drowsiness.)
      fountainFillSec: 10,
      fountainFillRange: 10,
      fountainLookPerSec: 0.1,
      fountainSoundRange: 30,
      fountainDrowsyPerSec: 0.002,
      fountainUsedEverySec: 10,
      fountainSoundPull: 0.05,
      // (H3, Rob 11/22: 3; the basket held 4.)
      iceboxHolds: 3,
      fountainLullRange: 30,
      // (H3 defaults: end to end and back in about 2 minutes; it blows out a flame it comes right over.)
      fanSpeed: 6,
      fanBlowRange: 10,
      // (H2b, 11/21: defaults, not tuned. A ripe fruit fills more than a whole loaf (0.45), an overripe one less; ripe 2
      // minutes on the floor, overripe 3, then gone. After the flower, about 3.5 minutes to the first fallen fruit.)
      fruitStageSec: [90, 60, 60, 60, 120],
      fruitFallSide: 6,
      // (GF step C, Rob 11/29: "hopefully fruits/veggies dont rot/overripen too quickly": ripe a day, overripe half a day,
      // rotten half a day, at a 20-minute day. Were 120 and 180, and no rotten.)
      fruitRipeSec: 1200,
      fruitRotSec: 600,
      fruitRottenSec: 600,
      fruitFill: 0.55,
      fruitCalm: 0.04,
      fruitDrawsEye: 0.08,
      // (FD, 11/23: defaults, not tuned.)
      breadStaleSec: 600,
      breadColdAges: 0.25,
      breadStaleShare: 0.75,
      plantCureSec: 60,
      plantCurePerSec: 0.002,
      plantCureFloor: 0.3,
      plantCureMends: 0.005,
      plantCureFeverTimes: 2,
      // (TE, 11/24: defaults, not tuned.)
      leafGrowsSec: 120,
      leafFill: 0.05,
      teaRange: 6,
      teaSore: 0.6,
      teaCalm: 0.1,
      teaFun: 0.05,
      teaColdSore: 0.45,
      teaColdCalm: 0.2,
      teaColdFun: 0.15,
      teaMends: 0.5,
      overripeFill: 0.3,
      overripeSmell: 0.12,
      glimmerPay: 0.1,
      glimmerSec: 2,
      glimmerCatch: 0.4,
      glimmerApartSec: 120,
      frightWakes: 1,
    },

    // (Rob, 11/21. It replaces the jack's, the squeak's and the glimmer's own: 0.8, 0.8 and 0.7 a repeat, forgotten by half
    // every 90, 90 and 120 s.)
    mind: {
      getsUsed: 0.75,
      forgetHalfLifeSec: 90,
      wearsThin: { hunger: 0, tiredness: 0, boredom: -1, loneliness: 0, distress: 0, pain: 0, fear: 1 },
      disappointment: 0.15,
      disappointAbove: 0.02,
      expectLearns: 0.5,
      // (LK, 11/28: 1, a let-down raises upset; it was 0, a lesson only. HQ's default, for Rob to check.)
      disappointUpset: 1,
      disappointShowSec: 3,
      // (NP: HQ's defaults for Rob to check.)
      unpaidLesson: 6,
      unpaidNeedAbove: 0.3,
      unpaidGrows: 1,
      unpaidMost: 4,
      unpaidForgetSec: 180,
      unpaidSpread: 0.5,
    },

    // (C1a, 11/21: defaults, not tuned. Company numbers as your hand's; close is a little over three reaches.)
    // (CN: every number here is a default for Rob to check.)
    caution: {
      fearJolt: 0.12,
      painJolt: 0.12,
      crossJolt: 0.02,
      fleeSec: 6,
      lastsSec: 20,
      flee: 1,
      walk: 1.25,
      look: 0.5,
      act: 0.8,
      back: 0.3,
      near: 25,
      blameSec: 3,
      least: 0.25,
      // (WG, 11/24: HQ's default, not Rob's number.)
      toldSec: 40,
    },

    // (C3a, 11/28: Rob's 0.6, his innate faces and his hour-long half-life; the lift rule and its other numbers are HQ's, not tuned.)
    faces: {
      innate: ['scared', 'sore'],
      learn: 1,
      strongAbove: 0.6,
      everySec: 3,
      riseBy: 0.15,
      riseSec: 5,
      cryWeight: 3,
      fadeHalfLifeSec: 3600,
      minSeen: 6,
      minBoth: 2,
      liftAbove: 1.5,
      // (C3b, 11/28: Rob's a tenth, the middle and half a pat; HQ's 0.6 for "very hungry". The content ease, the eye-catch
      // (a cry's) and the minute a gift waits are HQ's defaults, not tuned.)
      help: 1,
      catchShare: 0.1,
      catchCap: 0.5,
      contentEase: 0.02,
      helpCatch: 0.5,
      comfortShare: 0.5,
      giveBelow: 0.6,
      giftSec: 60,
    },

    social: {
      affinityStart: 0.1,
      closeRange: 30,
      meetApart: 8,
      closePerSec: 0.0007,
      meetRise: 0.05,
      hitDrop: 0.15,
      apartHalfLifeSec: 600,
      strangerBelow: 0.3,
      strangerFearPerSec: 0.01,
      strangerFearMax: 0.25,
      closeEasesLoneliness: 0.6,
      comeRelief: 0.05,
      nuzzleRelief: 0.12,
      comfortAbove: 0.4,
      swatShove: 6,
      // Rob, 11/21: swats and nips do no harm for now (they still shove, wake and lower affinity). They were 0.1 and
      // 0.15, and a pair left alone 20 minutes lost 47 of 60; at 0, 28 of 60 (41 of 60 with the C1a review fixes). C2 may bring the harm back.
      swatHurt: 0,
      swatScare: 0,
      voiceCatch: 0.5,
      // (TU, 11/24: defaults, not tuned.)
      pullFrom: 0.1,
      pullFull: 0.5,
      pullMost: 1.25,
      followFrom: 0.3,
      takenEye: 0.5,
      takenDo: 0.4,
      takenCalm: 0.3,
      takenDesperate: 0.7,
      // (C2, 11/22: defaults, not tuned. Hearing about a third of the room; half the learning of your words, since
      // nobody pats.)
      hearRange: 120,
      hearShare: 0.5,
      warnEverySec: 10,
      callAbove: 0.5,
      callEverySec: 20,
      followSec: 8,
      // (C3c, 11/28: Rob's middle and half a pat; the rest HQ's defaults, not tuned. About 75 s close before the first
      // teaching, about 4 minutes to the cap; one followed word takes off what 50 s close puts on.)
      urgeCap: 0.5,
      urgePerSec: 0.002,
      urgeEase: 0.1,
      teachAbove: 0.15,
      teachEverySec: 12,
      yesShare: 0.5,
      // (LK, 11/28: HQ's defaults, for Rob to check. `closePerSec` was 0.003.)
      comeRise: 0.02,
      sideBySidePerSec: 0.01,
      takenDrop: 0.06,
      pushDrop: 0.08,
      moveWears: 0.15,
      companyLastsSec: 180,
      likedLasts: 3,
      companyRestSec: 120,
      avoidBelow: 0.1,
      avoidNear: 15,
      avoidSec: 5,
      pushUpsetAbove: 0.3,
      pushShove: 4,
      swatUpsetAbove: 0.6,
      jealousUpset: 0.15,
      spaceApart: 12,
      spacePerSec: 4,
    },

    // (H1, 11/21: HQ's defaults, not tuned. Rob's table in `climbs`; the body a quarter of tiredness's own 0.001 a second.)
    heat: {
      roomAir: 0.5,
      bandLow: 1 / 3,
      bandHigh: 2 / 3,
      endTimes: 0.5,
      climbs: { hunger: -1, tiredness: 1, boredom: -1, loneliness: -1, distress: 1, pain: 1, fear: 1 },
      // (HC, 11/23: was 0.00025, a quarter of the slowest feeling's climb.)
      bodyPerSec: 0.0005,
      bodyFullGap: 0.1,
      perEffort: 0.001,
      // (HC, 11/23: was 0.1, so each bowl moved its body 0.04 and took 160 s or more to wear off; critters by the unlit pot
      // ate one a minute and were cold 67% of the time.)
      foodWarms: 0.04,
      foodHalfLifeSec: 90,
      hotSoup: 0.9,
      coldSoup: 0.1,
      soupHotFun: 0.08,
      soupColdBored: 0.05,
      soupColdRefresh: 0.08,
      soupPlainCalm: 0.04,
      // (11/22: was 0.6 to 40; on its wall spot it warmed the floor only 26 steps either side, to 0.69 under it. Now about
      // 46 either side, 0.73 under it.)
      torchHeat: 0.55,
      torchRange: 55,
      // (GH, 11/29: was 0.45, times the pot's warmth; a critter at the ring's edge (12 to 15 steps) stood a minute and
      // warmed only 0.03, never hot. Now the fire's.)
      cauldronHeat: 0.6,
      cauldronRange: 25,
      fireEmbers: 1 / 3,
      potWarmShare: 0.15,
      fireWarmsPerSec: 0.004,
      // (11/22: was 0.15 to 12.)
      candleHeat: 0.2,
      candleRange: 20,
      bedHeat: 0.12,
      bedRange: 8,
      torchBurn: 0.75,
      // (HC, 11/23: was 0.9, nearly the whole bar, right by where its soup is.)
      cauldronBurn: 0.3,
      torchGlow: 0.3,
      torchLightRange: 32,
      torchLightPull: 0.3,
      torchSleepShare: 0.4,
      torchSight: 0.3,
      lightsWithin: 12,
      // (GF, Rob 11/29: "that fire should go out over time": half of a 20-minute day.)
      cauldronBurnSec: 600,
      // (GF step C, Rob 11/29: "cauldron soup refill area can be wider so I dont have to put the bowl nearly in the fire". Was 14.)
      fillRange: 24,
      fillSec: 8,
      feelRamp: 0.1,
      // (H2b: warm water tires it a little, as hot soup's sleepiness does. H3, Rob 11/22: the fountain's water is cold, as
      // cold as the cauldron's cold soup; it is tepid in about 2 minutes in the room's air.)
      waterWarmTires: 0.05,
      fountainWater: 0.1,
      iceboxCold: 0.1,
      iceboxHalfLifeSec: 17,
      // (Under it, on the floor, the air is about 0.27, cold; 12 steps to the side still cold, 0.30; 18, the band's edge.
      // On the bed under it, the bed's own warmth keeps it just inside the band. A fever runs its course faster in the
      // cold: `sick.fever.coolTimes`.)
      fanCold: 0.5,
      fanRange: 45,
      // (11/22, Rob's warming things: a cold critter (0.2) is back in the band in about 1.5 minutes by the lit torch or
      // asleep on the bed; away from every warm thing, at the plain pace, about 5 to 9 minutes.)
      warmPerSec: 0.0012,
      warmFull: 0.25,
      warmUpTo: 0.5,
      bedBlanket: 0.3,
      // (Full in 30 s by the torch. HC, 11/23: was half every 100 s, down to cold: hot for 50 s, tepid 2 minutes. Now its
      // soup is hot for about 5 minutes after the torch goes, then tepid for good; cold from the fan, the same way round.)
      cauldronHeatSec: 30,
      cauldronCoolHalfSec: 240,
      fanChillsWithin: 12,
      heldFillSec: 2,
      iceboxChill: 0.15,
      iceboxChillRange: 15,
      hotBreadCalm: 0.06,
      hotBreadFun: 0.08,
    },

    // (H2b, 11/21: HQ's defaults from SK3, not tuned: about 3 minutes, sore and tired 1.5 times as fast, half way to hot.)
    sick: {
      fever: {
        lastsSec: 180,
        restTimes: 2,
        byFireTimes: 0.5,
        coolTimes: 1.5,
        warmPerSec: 0.005,
        warmShare: 0.5,
        climbs: { hunger: 1, tiredness: 1.5, boredom: 1, loneliness: 1, distress: 1, pain: 1.5, fear: 1 },
        aches: 0.0005,
        walk: 0.8,
        doesLess: 0.1,
      },
    },

    look: { ...DEFAULT_LOOK },
  };
}
