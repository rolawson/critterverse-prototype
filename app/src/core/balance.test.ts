import { describe, expect, it } from 'vitest';
import { effectGrid, eyeEffects, feelingBalance, feelingEffects, KIND_NAMES } from './balance.ts';
import { defaultGenome, type Genome } from './genome.ts';
import { DRIVES, KINDS } from './types.ts';

/**
 * Genome numbers that change no feeling and don't make anything catch its eye: how far, how long, how likely. Every other
 * number under world, body and chem has to be read by balance.ts (directly, or through world.ts's things), so a pass
 * that adds an effect can't leave the dashboard's balance score and grid behind without this test saying so.
 */
const NOT_FEELINGS = [
  'world.fallChancePerSec', 'world.fallBusyTimes', 'world.squeakGetsUsed', 'world.squeakForgetHalfLifeSec',
  'body.standOff', 'body.comeStandOff', 'body.actSeconds', 'body.comeMinSec', 'body.handFedSec', 'body.carrySpeed', 'body.holdAhead',
  'body.carryTurnFromWall', 'body.approachTimeoutSec', 'body.sleepAbove', 'body.sleepWakeBelow', 'body.sleepMinSec', 'body.sleepMaxSec', 'body.throwSpeed',
  'chem.rewardHalfLifeSec', 'chem.punishmentHalfLifeSec', 'chem.rewardPerDriveDrop', 'chem.punishmentPerDriveRise', 'chem.patRewardFloor', 'chem.scoldPunishmentFloor',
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
    const all = ['world', 'body', 'chem'].flatMap((part) => numberPaths(g[part as 'world' | 'body' | 'chem'], part));
    // (Where a feeling doesn't climb by itself, the level it would climb from means nothing.)
    const idle = (p: string): boolean => /^chem\.drives\.([a-z]+)\.climbsAbove$/.test(p) && g.chem.drives[p.split('.')[2] as keyof Genome['chem']['drives']].climbShare === 0;
    expect(all.filter((p) => !notFeeling(p) && !idle(p) && !seen.has(p))).toEqual([]);
  });

  it('lists only real numbers as not changing a feeling', () => {
    const g = defaultGenome();
    const all = ['world', 'body', 'chem'].flatMap((part) => numberPaths(g[part as 'world' | 'body' | 'chem'], part));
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
    const apple = fx.find((e) => e.feeling === 'hunger' && e.source === 'Apple' && e.per === 'go' && e.dose < 0);
    expect(apple?.dose).toBe(-0.45);
    expect(apple?.counted).toBe(true);
    const sleep = fx.find((e) => e.feeling === 'tiredness' && e.source === 'Bed' && e.how === 'slept on the bed');
    expect(sleep?.dose).toBeCloseTo(-g.world.sleepBedPerSec * g.body.actSeconds.sleep, 6);
    const pat = fx.find((e) => e.feeling === 'loneliness' && e.how === 'a pat');
    expect(pat?.who).toBe('you');
    expect(pat?.counted).toBe(false);
  });

  it('counts each source once a side, and scores from 0 to 100', () => {
    const fx = feelingEffects();
    for (const d of DRIVES) {
      const keys = fx.filter((e) => e.feeling === d && e.counted && e.who !== 'itself').map((e) => `${e.who === 'body' ? e.how : e.source}|${Math.sign(e.dose)}`);
      expect(new Set(keys).size).toBe(keys.length);
    }
    for (const b of feelingBalance()) {
      expect(b.score).toBeGreaterThanOrEqual(0);
      expect(b.score).toBeLessThanOrEqual(100);
      expect(b.raised).toBeGreaterThanOrEqual(0);
      expect(b.eased).toBeGreaterThanOrEqual(0);
    }
  });

  it('shows what catches its eye, and one grid row per thing', () => {
    const g = defaultGenome();
    const eyes = eyeEffects(g);
    expect(eyes.find((e) => e.source === 'Candle' && e.kind === 'always')?.pull).toBe(g.world.flameDrawsEye);
    expect(eyes.find((e) => e.source === 'Jack-in-the-box' && e.how === 'pops open')?.pull).toBe(g.world.popCatch);
    const grid = effectGrid(feelingEffects(g), eyes);
    for (const k of KINDS) if (k !== 'hand') expect(grid.some((r) => r.source === KIND_NAMES[k])).toBe(true);
    const apple = grid.find((r) => r.source === 'Apple');
    expect(apple?.cells.hunger.ease).toBe(0.45);
    const candle = grid.find((r) => r.source === 'Candle');
    expect(candle?.cells.pain.raise).toBe(g.world.candleBurn);
    expect(candle?.eye).toBe(g.world.flameDrawsEye);
  });
});
