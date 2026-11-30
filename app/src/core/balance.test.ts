import { describe, expect, it } from 'vitest';
import { A_LITTLE_FROM, effectGrid, EVEN_FROM, eyeEffects, feelingBalance, feelingEffects, KIND_NAMES, sleepCycleMin } from './balance.ts';
import { defaultGenome, type Genome } from './genome.ts';
import { DRIVES, KINDS } from './types.ts';
import { ROOMS } from './world.ts';

/**
 * Genome numbers that change no feeling and don't make anything catch its eye: how far, how long, how likely. Every other
 * number under world, body and chem has to be read by balance.ts (directly, or through world.ts's things), so a pass
 * that adds an effect can't leave the dashboard's balance score and grid behind without this test saying so.
 */
const NOT_FEELINGS = [
  'world.fallChancePerSec', 'world.fallBusyTimes',
  // (FL: where an edge begins, how far back it steps, where the bed catches a fall: not how much.)
  'world.edgeNear', 'world.edgeClear', 'world.bedCatch',
  // (HT: the share of a fall the bed let land, unused since the bed is soft: core/soft.ts.)
  'world.bedFallShare',
  'body.climbSpeed', 'body.standOff', 'body.comeStandOff', 'body.actSeconds', 'body.comeMinSec', 'body.handFedSec', 'body.carrySpeed', 'body.holdAhead',
  'body.carryTurnFromWall', 'body.approachTimeoutSec', 'body.throwSpeed', 'body.patsToWake', 'body.patWakeWindowSec',
  // (BT: how many words said while it sleeps wake it, and how close together.)
  'body.wordsToWake', 'body.wordWakeWindowSec',
  // (How many drinks the urn holds: how often it can come round, which needs you to refill it anyway.)
  'world.urnDrinks',
  // (A yuck's lesson, as a multiple of its upset's punishment: it teaches, but changes no feeling. Thirteenth pass, section 7.)
  'world.yuckLesson',
  // (Where it goes to sleep by itself, not how much a sleep eases: Rob, 11/20.)
  'body.sleepNeedsQuiet', 'body.sleepWindowNear', 'world.candleWakesWithin',
  // (Disappointment's when and how fast, and how long its frown shows: not how much. Rob, 11/21.)
  'mind.expectLearns', 'mind.disappointShowSec',
  // (NP: what didn't work drops. A lesson that changes no feeling, like a yuck's: how big, when, how fast forgotten.)
  'mind.unpaidLesson', 'mind.unpaidNeedAbove', 'mind.unpaidGrows', 'mind.unpaidMost', 'mind.unpaidForgetSec', 'mind.unpaidSpread',
  // (Whether a go counts as exercise: a label for cards, worked out from the effort. Rob, 11/21.)
  'body.exerciseAt',
  // (H2a: where a loaf comes out, how fast and from how near the fountain fills the urn, how much the ice box holds.)
  'world.breadOutSide', 'world.fountainFillSec', 'world.fountainFillRange', 'world.iceboxHolds',
  'chem.rewardHalfLifeSec', 'chem.punishmentHalfLifeSec', 'chem.rewardPerDriveDrop', 'chem.punishmentPerDriveRise', 'chem.patRewardFloor', 'chem.scoldPunishmentFloor',
  // (H1: how hot its body and things get, and where and when the cauldron fills the bowl. Temperature changes a feeling
  // only through how fast it climbs by itself, which the score lists as a modifier, not counted: Rob's table.)
  'heat.roomAir', 'heat.bodyPerSec', 'heat.bodyFullGap', 'heat.perEffort', 'heat.foodWarms', 'heat.foodHalfLifeSec', 'heat.hotSoup', 'heat.coldSoup',
  'heat.torchHeat', 'heat.torchRange', 'heat.cauldronHeat', 'heat.cauldronRange', 'heat.candleHeat', 'heat.candleRange', 'heat.bedHeat', 'heat.bedRange',
  'heat.lightsWithin', 'heat.fillRange', 'heat.fillSec', 'heat.feelRamp',
  // (H2b: where and when the fruit falls, ripens and goes; the fountain's water's warmth; how a fever's clock runs, how
  // warm it makes it, how it walks and how much less it does. A fever changes feelings by its ache and its climbs.)
  'world.fruitFallSide', 'world.fruitRipeSec', 'world.fruitRotSec', 'heat.fountainWater',
  // (GF step C: how long a fallen fruit is rotten before it is gone.)
  'world.fruitRottenSec',
  // (GF: how long the cauldron's fire burns on its own: a time, not a feeling.)
  'heat.cauldronBurnSec',
  // (11/22: how fast a warm thing or the bed warms a cold body and how far, how the cauldron heats and cools, and how far
  // each light widens its sight: temperature and sight, not a feeling. Warm bread's comfort is read: balance.ts.)
  'heat.warmPerSec', 'heat.warmFull', 'heat.warmUpTo', 'heat.bedBlanket', 'heat.cauldronHeatSec', 'heat.cauldronCoolHalfSec',
  // (HC: how near the fan chills the cauldron, how fast a thing you hold fills, the ice box's cold: temperature again.)
  'heat.fanChillsWithin', 'heat.heldFillSec', 'heat.iceboxChill', 'heat.iceboxChillRange',
  // (GH: how the cauldron's heat follows its fire, and how much faster a body warms by it: temperature, not a feeling.)
  'heat.fireEmbers', 'heat.potWarmShare', 'heat.fireWarmsPerSec',
  // (TE: when a leaf grows back, how near the hot water, and tea's mending of a low state.)
  'world.leafGrowsSec', 'world.teaRange', 'world.teaMends',
  // (FD: when bread goes stale and how a cold loaf ages; and what the slow cure does to low states and a fever's clock.)
  'world.breadStaleSec', 'world.breadColdAges', 'world.plantCureMends', 'world.plantCureFeverTimes',
  'heat.torchSight', 'world.lampSight', 'world.candleSight',
  // (H3: the fan bot's flight and how near a flame it blows out; how cold the ice box makes what is in it and how fast; the
  // fan bot's cold and its reach: temperature, not a feeling; and how tired it needs to be to sleep by the fountain,
  // which is where it sleeps, not how much a sleep eases. How much faster it sleeps there is read: balance.ts.)
  'world.fanSpeed', 'world.fanBlowRange', 'heat.iceboxCold', 'heat.iceboxHalfLifeSec', 'heat.fanCold', 'heat.fanRange', 'body.lullSleepShare',
  'sick.fever.restTimes', 'sick.fever.byFireTimes', 'sick.fever.coolTimes', 'sick.fever.warmPerSec', 'sick.fever.warmShare', 'sick.fever.walk', 'sick.fever.doesLess',
];
const notFeeling = (path: string): boolean => NOT_FEELINGS.some((p) => path === p || path.startsWith(p + '.')) || /^chem\.drives\.[a-z]+\.start$/.test(path);

/** Every number in the genome under these parts, as paths ("world.candleBurn"). */
function numberPaths(obj: unknown, path: string, out: string[] = []): string[] {
  if (typeof obj === 'number') out.push(path);
  else if (obj && typeof obj === 'object' && !Array.isArray(obj)) for (const [k, v] of Object.entries(obj)) numberPaths(v, `${path}.${k}`, out);
  return out;
}

/** The genome, wrapped so that every number read from it is written down by its path. */
function recording<T extends object>(obj: T, path: string, seen: Set<string>): T {
  return new Proxy(obj, {
    get(target, key, receiver) {
      const v = Reflect.get(target, key, receiver);
      if (typeof key !== 'string') return v;
      const p = path ? `${path}.${key}` : key;
      if (v !== null && typeof v === 'object') return recording(v as object, p, seen);
      seen.add(p);
      return v;
    },
  });
}

describe('balance: how each feeling is raised and eased', () => {
  it('reads every genome number that changes a feeling or catches its eye', () => {
    const g = defaultGenome();
    const seen = new Set<string>();
    const rec = recording(g, '', seen) as Genome;
    feelingBalance(rec);
    eyeEffects(rec);
    // (And the mind's rules since 11/21: getting used to things changes how much fun and frights count.)
    const all = ['world', 'body', 'chem', 'mind', 'heat', 'sick'].flatMap((part) => numberPaths(g[part as 'world' | 'body' | 'chem' | 'mind' | 'heat' | 'sick'], part));
    // (Where a feeling doesn't climb by itself, the level it would climb from means nothing.)
    const idle = (p: string): boolean => /^chem\.drives\.([a-z]+)\.climbsAbove$/.test(p) && g.chem.drives[p.split('.')[2] as keyof Genome['chem']['drives']].climbShare === 0;
    expect(all.filter((p) => !notFeeling(p) && !idle(p) && !seen.has(p))).toEqual([]);
  });

  it('lists only real numbers as not changing a feeling', () => {
    const g = defaultGenome();
    // (And the mind's rules since 11/21: getting used to things changes how much fun and frights count.)
    const all = ['world', 'body', 'chem', 'mind', 'heat', 'sick'].flatMap((part) => numberPaths(g[part as 'world' | 'body' | 'chem' | 'mind' | 'heat' | 'sick'], part));
    for (const p of NOT_FEELINGS) expect(all.some((x) => x === p || x.startsWith(p + '.')), p).toBe(true);
  });

  it('has a name for every kind of thing', () => {
    for (const k of KINDS) expect(KIND_NAMES[k]).toBeTruthy();
  });

  it('counts the lit candle’s six ways to burn as one burn', () => {
    const g = defaultGenome();
    const burns = feelingEffects(g).filter((e) => e.feeling === 'pain' && e.source === 'Candle');
    expect(burns.length).toBe(6);
    expect(burns.filter((e) => e.counted).map((e) => e.dose)).toEqual([g.world.candleBurn]);
  });

  it('reads a thing’s numbers as the game does, and lists your part without counting it', () => {
    const g = defaultGenome();
    const fx = feelingEffects(g);
    // (H2a: the full room's food is the loaf, a bite a third of the apple's 0.45.)
    const apple = fx.find((e) => e.feeling === 'hunger' && e.source === 'Bread' && e.per === 'go' && e.dose < 0);
    expect(apple?.dose).toBe(-g.world.breadBiteFill);
    expect(apple?.counted).toBe(true);
    expect(fx.some((e) => e.source === 'Apple')).toBe(false);
    const sleep = fx.find((e) => e.feeling === 'tiredness' && e.source === 'Bed' && e.how === 'slept on the bed');
    expect(sleep?.dose).toBeCloseTo(-g.world.sleepBedPerSec * g.body.actSeconds.sleep, 6);
    const pat = fx.find((e) => e.feeling === 'loneliness' && e.how === 'a pat');
    expect(pat?.who).toBe('you');
    expect(pat?.counted).toBe(false);
  });

  it('counts each source once a side (all the sleeps as one), and scores from 0 to 100', () => {
    const fx = feelingEffects();
    for (const d of DRIVES) {
      const keys = fx.filter((e) => e.feeling === d && e.counted && e.who !== 'itself').map((e) => `${/^slept /.test(e.how) ? 'sleep' : e.who === 'body' ? e.how : e.source}|${Math.sign(e.dose)}`);
      expect(new Set(keys).size).toBe(keys.length);
    }
    for (const b of feelingBalance()) {
      expect(b.score).toBeGreaterThanOrEqual(0);
      expect(b.score).toBeLessThanOrEqual(100);
      expect(b.raised).toBeGreaterThanOrEqual(0);
      expect(b.eased).toBeGreaterThanOrEqual(0);
    }
  });

  it('counts a sleep once a sleep cycle, at its best place, and the soup since the cauldron fills it (H1)', () => {
    const g = defaultGenome();
    const fx = feelingEffects(g);
    const cycle = sleepCycleMin(g);
    // (Thirteenth pass: tired the way a busy critter gets, by itself plus walking half the time and a jump a minute.)
    // (Since 11/21 through the body's effort rows and converter: walking half the time, and a jump.)
    const busy = g.chem.drives.tiredness.driftPerSec * 60 + (g.body.walkEffortPerUnit * g.body.walkSpeed * 30 + g.body.effort.jump) * g.body.tirePerEffort;
    expect(cycle).toBeCloseTo((g.body.sleepAbove - g.body.sleepWakeBelow) / busy + (g.body.sleepMinSec + g.body.sleepMaxSec) / 120, 6);
    const doll = fx.find((e) => e.feeling === 'loneliness' && e.how === 'slept with the doll');
    expect(doll?.often).toBeCloseTo(1 / cycle, 6);
    const sleeps = fx.filter((e) => e.feeling === 'tiredness' && e.counted && /^slept /.test(e.how));
    // (Thirteenth pass: the best sleep is on the bed with the doll beside it.)
    expect(sleeps.map((e) => e.how)).toEqual(['slept on the bed with the doll beside it']);
    // (Until H1 the soup needed you to refill it, so it wasn't counted. The cauldron fills it now: X3, TE8.)
    const soup = fx.filter((e) => e.source === 'Soup' && /^ate the (hot|tepid|cold) soup/.test(e.how));
    expect(soup.length).toBeGreaterThan(0);
    for (const e of soup) expect(e.oftenWhy).not.toBe('needs you to refill it');
    const urn = fx.filter((e) => e.source === 'Water urn' && e.how.startsWith('drank'));
    for (const e of urn) expect([e.counted, e.often, e.oftenWhy]).toEqual([false, 0, 'needs you to refill it']);
  });

  it('gives five labels, a fix that reaches even when it can, and a build-up curve', () => {
    const fx = feelingEffects();
    for (const b of feelingBalance(undefined, fx)) {
      const want = b.score >= EVEN_FROM ? 'about even' : `${b.score >= A_LITTLE_FROM ? 'a little' : 'too'} ${b.eased > b.raised ? 'easy' : 'hard'}`;
      expect(b.lean).toBe(want);
      if (b.lean === 'about even') expect(b.fix).toBe('');
      else {
        expect(b.fix).not.toBe('');
        if (!b.fix.startsWith('No one number')) expect(b.fixScore).toBeGreaterThanOrEqual(EVEN_FROM);
        else expect(b.fixScore).toBeLessThan(EVEN_FROM);
      }
      expect(b.curve.length).toBe(41);
      expect(b.curve[0]).toBe(b.buildFrom);
    }
    const lonely = feelingBalance(undefined, fx).find((b) => b.feeling === 'loneliness');
    const g = defaultGenome();
    const perSec = g.chem.drives.loneliness.driftPerSec;
    expect(lonely?.lowInMin).toBeCloseTo(Math.ceil((g.low.above - g.chem.drives.loneliness.start) / perSec) / 60, 1);
  });

  it('shows what catches its eye, and one grid row per thing', () => {
    const g = defaultGenome();
    const eyes = eyeEffects(g);
    expect(eyes.find((e) => e.source === 'Candle' && e.kind === 'always')?.pull).toBe(g.world.flameDrawsEye);
    expect(eyes.find((e) => e.source === 'Jack-in-the-box' && e.how === 'pops open')?.pull).toBe(g.world.popCatch);
    const grid = effectGrid(feelingEffects(g), eyes);
    // (Not the other critter, C1a: the score is of one critter's room, SCORED_KINDS in balance.ts.)
    // (H2a: nor the apple, which the loaf replaced in the full room.)
    // (GA, GB: nor the Garden's things, which are in the Hearth only: the score is the full room's.)
    for (const k of KINDS) if (k !== 'hand' && k !== 'critter' && k !== 'food' && ROOMS.full.things.some((t) => t.kind === k)) expect(grid.some((r) => r.source === KIND_NAMES[k])).toBe(true);
    expect(grid.some((r) => r.source === KIND_NAMES.critter)).toBe(false);
    expect(grid.some((r) => r.source === KIND_NAMES.food)).toBe(false);
    const apple = grid.find((r) => r.source === 'Bread');
    expect(apple?.cells.hunger.ease).toBe(g.world.breadBiteFill);
    const candle = grid.find((r) => r.source === 'Candle');
    expect(candle?.cells.pain.raise).toBe(g.world.candleBurn);
    expect(candle?.eye).toBe(g.world.flameDrawsEye);
  });
});
