// Getting used to things, one rule: a familiarity count per source (what it did, to what). Each repeat
// counts 75% of the last; the count is forgotten by half about every 90 s. Fun and frights wear thin; needs and company
// don't. It replaces the jack's, the squeak's and the glimmer's own rules.

import { describe, expect, it } from 'vitest';
import { bodyCard, thingCard } from './describe.ts';
import { defaultGenome, type Genome } from './genome.ts';
import { felt, freshness, sourceOf, wears, wornAtPace } from './mind.ts';
import { createSim, deserialize, run, serialize, step } from './sim.ts';
import { dollBy, ticks } from './testkit.ts';
import type { ClassName, DriveName, SimState, VerbName } from './types.ts';
import { CLASSES, DRIVES, KINDS, VERBS } from './types.ts';
import { CLASS_DEFS, GRABBABLE, KIND_DEFS, ROOMS, VERB_DEFS, classIndexFor, type Affordance, type AffordanceSource } from './world.ts';

const D = (n: string) => DRIVES.indexOf(n as DriveName);

/** Nothing builds up by itself, so what a go does is all that changes a feeling. */
function stillGenome(): Genome {
  const g = defaultGenome();
  for (const d of DRIVES) g.chem.drives[d].driftPerSec = 0;
  g.chem.boredomBareTimes = 1;
  g.low.deathAfterSec = 0;
  g.body.tirePerEffort = 0;
  g.body.hungerPerEffort = 0;
  // (A wait lasts as long as a test forgets for, so it can stand still: see `forget`.)
  g.body.actSeconds.wait = 600;
  return g;
}

/** A room with this thing in this state, and the feelings with room to move: bored, lonely, unafraid. */
function roomWith(kind: string, state: string): SimState {
  const s = createSim(7, stillGenome(), 'full');
  const o = s.objects.find((x) => x.kind === kind)!;
  if (state) {
    o.state = state;
    o.cls = classIndexFor(o.kind, state);
  }
  // (H2a: the bread box is ready only while no loaf is out; it follows the loaf every tick.)
  if (kind === 'breadbox' && state === 'ready') s.objects.find((x) => x.kind === 'bread')!.present = false;
  // (H2b: the fruit is away on the plant until it falls: put it on the floor, fallen just now.)
  if (kind === 'leaf' || kind === 'flower') s.objects.find((x) => x.kind === kind)!.present = true;
  if (kind === 'fruit') {
    o.present = true;
    o.fellAt = s.tick;
    o.x = 103;
  }
  s.critters[0].chem.drives.fill(0);
  s.critters[0].chem.drives[D('boredom')] = 0.9;
  s.critters[0].chem.drives[D('loneliness')] = 0.9;
  s.critters[0].chem.drives[D('hunger')] = 0.5;
  s.critters[0].chem.drives[D('tiredness')] = 0.3;
  return s;
}

/** One go of `verb` on `cls`, in a copy of the room, as used to things as `used` says: how each feeling moved, and the counts after. */
function oneGo(base: SimState, cls: string, verb: VerbName, used: Record<string, number>): { moved: number[]; used: Record<string, number> } {
  const s = structuredClone(base);
  s.critters[0].pet.used = { ...used };
  const o = s.objects.find((x) => CLASSES[x.cls] === cls)!;
  s.critters[0].pet.x = Math.min(220, o.x + 3);
  if (VERB_DEFS[verb].needsGrabbable) s.critters[0].pet.holding = o.id;
  s.critters[0].pet.attention = o.cls;
  s.critters[0].pet.previousAction = s.critters[0].pet.action;
  s.critters[0].pet.action = VERBS.indexOf(verb);
  s.critters[0].brain.redecideAt = -1;
  s.critters[0].pet.phase = 'approach';
  s.critters[0].pet.phaseTicks = 0;
  s.critters[0].pet.effectDone = false;
  s.critters[0].pet.actionStartedAt = s.tick;
  const start = s.tick;
  const before = s.critters[0].chem.drives.slice();
  for (let i = 0; i < ticks(20); i++) {
    step(s);
    if (s.critters[0].pet.actionStartedAt !== start) break;
  }
  return { moved: s.critters[0].chem.drives.map((v, d) => v - before[d]), used: s.critters[0].pet.used };
}

/** Forget for a while: a sim standing about that long, its counts carried in and out. */
function forget(base: SimState, used: Record<string, number>, sec: number): Record<string, number> {
  const s = structuredClone(base);
  s.critters[0].pet.used = { ...used };
  // Standing still the whole time, doing nothing it could get used to.
  s.critters[0].pet.action = VERBS.indexOf('wait');
  s.critters[0].pet.phase = 'act';
  s.critters[0].pet.phaseTicks = 0;
  s.critters[0].pet.effectDone = true;
  s.critters[0].brain.redecideAt = -1;
  run(s, ticks(sec));
  return s.critters[0].pet.used;
}

const resolve = (g: Genome, a: AffordanceSource | undefined, state?: string): Affordance | null => (!a ? null : typeof a === 'function' ? a(g, state) : a);

/** Every thing, in every state, and every action on it that changes a feeling that wears thin (or one that never does). */
function cases(g: Genome, which: (d: DriveName, v: number) => boolean): { kind: string; state: string; cls: ClassName; verb: VerbName; drives: DriveName[]; wears: number }[] {
  const out: { kind: string; state: string; cls: ClassName; verb: VerbName; drives: DriveName[]; wears: number }[] = [];
  for (const kind of KINDS) {
    if (kind === 'hand' || kind === 'jambox') continue; // (Your hand isn't in the room by itself; the jambox's fun is its music's.)
    if (!ROOMS.full.things.some((t) => t.kind === kind)) continue; // (GA, GB: the Garden's things are in the Hearth only; this is the full room.)
    for (const state of KIND_DEFS[kind].states.length ? KIND_DEFS[kind].states : ['']) {
      const cls = KIND_DEFS[kind].classFor(state);
      for (const verb of VERBS) {
        let a = resolve(g, CLASS_DEFS[cls].affordances[verb], state);
        if (!a && VERB_DEFS[verb].needsGrabbable && GRABBABLE.includes(kind)) a = resolve(g, VERB_DEFS[verb].anywhere);
        if (!a) continue;
        if (verb === 'sleep' || verb === 'eat') continue; // (A sleep never counts as a repeat; eating is a need.)
        const drives = DRIVES.filter((d) => which(d, a.drives?.[d] ?? 0) || which(d, a.drivesPerSec?.[d] ?? 0));
        // (NP: a thing can count less than a whole repeat, the trampoline: `wears`.)
        if (drives.length && !out.some((c) => c.cls === cls && c.verb === verb)) out.push({ kind, state, cls, verb, drives, wears: a.wears ?? 1 });
      }
    }
  }
  return out;
}

describe('getting used to things, one rule', () => {
  it('the rule: 100%, 75%, 56%, 42%, 32%; half forgotten every 90 s; fun and frights wear thin, needs and company never', () => {
    const g = defaultGenome();
    expect([0, 1, 2, 3, 4].map((n) => Math.round(freshness(g, n) * 100))).toEqual([100, 75, 56, 42, 32]);
    expect(g.mind.forgetHalfLifeSec).toBe(90);
    expect(wears(g, 'boredom', -0.1)).toBe(true);
    expect(wears(g, 'fear', 0.1)).toBe(true);
    for (const d of ['hunger', 'tiredness', 'pain', 'loneliness', 'distress'] as DriveName[]) {
      expect(wears(g, d, -0.1), d).toBe(false);
      expect(wears(g, d, 0.1), d).toBe(false);
    }
    expect(felt(g, { boredom: -0.2, loneliness: -0.1, fear: 0.1 }, 2)).toEqual({ boredom: -0.2 * 0.5625, loneliness: -0.1, fear: 0.1 * 0.5625 });
    // (The source is what it did, to what; a thing can name it: every way of popping the jack is the one pop.)
    expect(sourceOf('jump', 'bed')).toBe('jump bed');
    expect(sourceOf('jump', null)).toBe('jump');
    expect(sourceOf('hit', 'jack', { source: 'the jack popping' })).toBe('the jack popping');
  });

  // The plan's second guard test.
  it('for every thing, every effect on a feeling that wears thin wears thin with repeats and recovers with time', () => {
    const g = defaultGenome();
    const all = cases(g, (d, v) => wears(g, d, v));
    expect(all.length).toBeGreaterThan(8);
    const bad: string[] = [];
    for (const c of all) {
      const base = roomWith(c.kind, c.state);
      let used: Record<string, number> = {};
      const gos: number[][] = [];
      for (let i = 0; i < 3; i++) {
        const r = oneGo(base, c.cls, c.verb, used);
        gos.push(r.moved);
        used = r.used;
      }
      used = forget(base, used, 360);
      const rested = oneGo(base, c.cls, c.verb, used).moved;
      for (const d of c.drives) {
        const size = (m: number[]) => Math.abs(m[D(d)]);
        const name = `${c.verb} ${c.cls} (${d}): ${gos.map((m) => size(m).toFixed(3)).join(', ')}, rested ${size(rested).toFixed(3)}`;
        // (Each repeat counts `wears` of one since NP: the trampoline's 0.5 wears to getsUsed^0.5, about 87%.)
        const per = Math.pow(g.mind.getsUsed, c.wears);
        if (!(size(gos[0]) > 0.005)) bad.push(`${name}: the first go did nothing`);
        else if (!(size(gos[1]) < size(gos[0]) * (per + 0.1) && size(gos[2]) < size(gos[1]) * (per + 0.15))) bad.push(`${name}: didn't wear thin`);
        else if (!(size(rested) > size(gos[2]) * 1.2)) bad.push(`${name}: didn't recover`);
      }
    }
    expect(bad).toEqual([]);
  }, 120_000); // (HT slice 2: fourteen more classes to go through; it ran 19 s before, 27 s with them, and up to 58 s on GitHub's runners.)

  it('company and needs don\'t wear thin: the jack\'s company, the doll\'s squeak, the urn\'s refreshment', () => {
    const g = defaultGenome();
    const base = roomWith('jack', 'shut');
    let used: Record<string, number> = {};
    const lonely: number[] = [];
    for (let i = 0; i < 3; i++) {
      const r = oneGo(base, 'jack', 'push', used);
      lonely.push(r.moved[D('loneliness')]);
      used = r.used;
    }
    expect(lonely[2]).toBeCloseTo(lonely[0], 3);
    expect(lonely[0]).toBeLessThan(-g.world.jackCompany * 0.9);
  });

  it('bouncing on the bed wears thin, and five bounces in, a rest of 1.5 minutes brings back about half, 6 minutes nearly all', () => {
    const base = roomWith('bed', '');
    let used: Record<string, number> = {};
    const fun: number[] = [];
    for (let i = 0; i < 5; i++) {
      const r = oneGo(base, 'bed', 'jump', used);
      fun.push(-r.moved[D('boredom')]);
      used = r.used;
    }
    const g = defaultGenome();
    // (A little is forgotten during each go, so each is a touch more than 75% of the last.)
    fun.forEach((f, i) => expect(f, `bounce ${i + 1}`).toBeCloseTo(g.world.bedJumpFun * freshness(g, i), 2));
    const after = (sec: number) => -oneGo(base, 'bed', 'jump', forget(base, used, sec)).moved[D('boredom')] / g.world.bedJumpFun;
    expect(after(90)).toBeGreaterThan(0.4);
    expect(after(90)).toBeLessThan(0.6);
    expect(after(360)).toBeGreaterThan(0.85);
    // Doing something else, or the same thing to something else, is fresh.
    expect(oneGo(base, 'bed', 'push', used).moved[D('boredom')]).toBeCloseTo(0, 6);
    const tramp = roomWith('trampoline', '');
    expect(-oneGo(tramp, 'trampoline', 'jump', used).moved[D('boredom')]).toBeCloseTo(g.world.trampolineFun, 3);
  });

  it('the squeak and a glimmer go by the same rule', () => {
    const g = defaultGenome();
    const s = createSim(2, stillGenome(), 'full');
    const doll = s.objects.find((o) => o.kind === 'doll')!;
    const frights: number[] = [];
    for (let i = 0; i < 3; i++) {
      s.critters[0].chem.drives[D('fear')] = 0;
      dollBy(s);
      const ev = step(s, [{ type: 'toggle', id: doll.id }]);
      const sq = ev.find((e) => e.type === 'squeak');
      frights.push(sq && sq.type === 'squeak' ? sq.fright : -1);
    }
    expect(frights.map((f) => Math.round((f / g.world.squeakFright) * 100))).toEqual([100, 75, 56]);
  });

  it('old saves carry their habits over: the squeak, the jack\'s pop and each glimmer', () => {
    const s = createSim(3, undefined, 'full');
    run(s, ticks(5));
    const old = JSON.parse(serialize(s));
    delete old.critters[0].pet.used;
    old.critters[0].pet.squeakHabit = 2.5;
    old.critters[0].pet.jackHabit = 1.25;
    old.glimmer.habit = [0.5, 0];
    const loaded = deserialize(JSON.stringify(old));
    expect(loaded.critters[0].pet.used).toEqual({ 'the doll squeaking': 2.5, 'the jack popping': 1.25, 'a glimmer: doll and bed': 0.5 });
    expect('squeakHabit' in loaded.critters[0].pet).toBe(false);
    expect('habit' in loaded.glimmer).toBe(false);
    // A broken count is refused.
    const broken = JSON.parse(serialize(s));
    broken.critters[0].pet.used = { 'jump bed': -1 };
    expect(() => deserialize(JSON.stringify(broken))).toThrow();
  });

  it('the cards say it, and the balance score counts fun as worn by coming round once a minute', () => {
    const g = defaultGenome();
    expect(bodyCard(g).lines.some((l) => l.includes('gets used to') && l.includes('75%'))).toBe(true);
    expect(thingCard(g, 'jack').lines.some((l) => l.includes('75% as much each time'))).toBe(true);
    // Once a minute, forgotten by half every 90 s: it settles at about 1.7 repeats, 61% as fresh.
    expect(wornAtPace(g, 60)).toBeCloseTo(Math.pow(0.75, Math.pow(0.5, 60 / 90) / (1 - Math.pow(0.5, 60 / 90))), 6);
    expect(wornAtPace(g, 60)).toBeGreaterThan(0.55);
    expect(wornAtPace(g, 60)).toBeLessThan(0.65);
  });
});
