// Tenth pass (11/20, after Rob's play notes): the name keeps its capitals, info cards, two words for one action.

import { describe, expect, it } from 'vitest';
import { decisionInputLabels, decisionInputs } from './brain.ts';
import { thingCard } from './describe.ts';
import { NINTH_PASS_HOLDING, NINTH_PASS_PERCHED } from './fixtures/ninth-pass-saves.ts';
import { defaultGenome } from './genome.ts';
import { tokenize, tokenizeCased, unitsOf } from './language.ts';
import { canDo, createSim, deserialize, deserializeWithNotes, roomWidth, run, serialize, step } from './sim.ts';
import { appleInstead, knows, runUntil, teachName, teachNameByTap, teachNoun, teachVerbByPat, ticks, typeAndSay, preH3Layout } from './testkit.ts';
import type { SimEvent, SimState } from './types.ts';
import { CLASSES, DRIVES, KINDS, VERBS } from './types.ts';

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const GRAB = VERBS.indexOf('grab');

describe('the name keeps its capitals', () => {
  it('matches in lowercase but keeps the spelling', () => {
    expect(tokenize('Mochi PUSH ball')).toEqual(['mochi', 'push', 'ball']);
    expect(tokenizeCased('Mochi push')).toEqual([
      { word: 'mochi', shown: 'Mochi' },
      { word: 'push', shown: 'push' },
    ]);
    // The same word twice, spelled two ways, is still one word.
    expect(tokenizeCased('Mochi mochi')).toEqual([{ word: 'mochi', shown: 'Mochi' }]);
  });

  it('a name typed with a capital is stored in lowercase and shown as typed: in the log, the panel and its own speech', () => {
    for (const seed of SEEDS.slice(0, 5)) {
      const s = createSim(seed);
      const r = teachNameByTap(s, 'Mochi');
      expect(r.learned).toBe(true);
      expect(knows(s, 'mochi', 'who', 'itself')).toBe(true);
      const w = s.critters[0].lang.words.find((x) => x.text === 'mochi')!;
      expect(w.spelling).toBe('Mochi');
      const learned = r.events.find((e) => e.type === 'learned');
      expect(learned && learned.type === 'learned' && learned.shown).toBe('Mochi');
      // Lowercase still finds it, and calls it.
      typeAndSay(s, 'mochi');
      expect(s.critters[0].pet.calledAt).toBe(s.tick - 1);
    }
  });

  it('it says its own name with the capital', () => {
    const s = createSim(3);
    teachName(s, 'Mochi', { pat: true });
    expect(knows(s, 'mochi', 'who', 'itself')).toBe(true);
    teachVerbByPat(s, 'jump', 'jump');
    const said: string[] = [];
    for (let t = 0; t < ticks(120); t++) for (const e of step(s)) if (e.type === 'said') said.push(e.text);
    expect(said.some((t) => t.startsWith('Mochi '))).toBe(true);
    expect(said.some((t) => t.startsWith('mochi'))).toBe(false);
  });

  it('a name first typed in lowercase (an older pet) takes the capital the first time it is typed with one, and keeps it', () => {
    const s = createSim(2);
    teachName(s, 'mochi', { pat: true });
    const w = s.critters[0].lang.words.find((x) => x.text === 'mochi')!;
    expect(w.spelling).toBeUndefined();
    typeAndSay(s, 'Mochi');
    expect(w.spelling).toBe('Mochi');
    typeAndSay(s, 'MOCHI');
    expect(w.spelling).toBe('Mochi');
  });

  it('phrases keep their spelling too, and a save without spellings (older builds) still loads', () => {
    const s = createSim(4);
    typeAndSay(s, 'Wake Up');
    expect(unitsOf(s.critters[0], 'wake up')).toEqual(['wake up']);
    expect(s.critters[0].lang.words.find((x) => x.text === 'wake up')?.spelling).toBe('Wake Up');
    const old = JSON.parse(serialize(s)) as SimState;
    for (const w of old.critters[0].lang.words) delete w.spelling;
    const back = deserialize(JSON.stringify(old));
    expect(back.critters[0].lang.words.find((x) => x.text === 'wake up')?.spelling).toBeUndefined();
    // A spelling that isn't text is refused.
    const broken = JSON.parse(serialize(s)) as { critters: { lang: { words: { spelling: unknown }[] } }[] };
    broken.critters[0].lang.words[0].spelling = 7;
    expect(() => deserialize(JSON.stringify(broken))).toThrow();
  });
});

describe('info cards', () => {
  it('every thing has a card, read from the world data', () => {
    const g = defaultGenome();
    for (const kind of KINDS) {
      const card = thingCard(g, kind);
      expect(card.title.length).toBeGreaterThan(0);
      expect(card.lines.length).toBeGreaterThan(0);
    }
    const apple = thingCard(g, 'food');
    expect(apple.title).toBe('Apple');
    // (Thirteenth pass: a bite eases upset a little too.)
    expect(apple.lines).toContain("eat: hunger −0.45, upset −0.04; if it wasn't really hungry: upset +0.01 (a tummy ache); it's gone; another comes in 6 s");
  });

  it('numbers from the genome show as that pet has them', () => {
    const g = defaultGenome();
    g.world.candleBurn = 0.7;
    expect(thingCard(g, 'candle').lines).toContain('lit, push: soreness +0.7');
  });
});

describe('two words for one action', () => {
  // Rob's question (11/20): "play" for the doll and "pick up" for the apple. Each word is learned on its own, so both
  // can come to mean grab. (A word that means an action and a thing together is not built: "play" means grab, whatever
  // it is looking at.)
  it('"play" and "pick up", both taught for grab, both work: "play doll" and "pick up apple"', () => {
    let both = 0;
    let obeyed = 0;
    const tries = SEEDS.length * 2;
    for (const seed of SEEDS) {
      const s = preH3Layout(createSim(seed, undefined, 'full'));
      // (H2a: the apple put back by the soup, where this test was written for it; the full room has the loaf now.)
      appleInstead(s);
      run(s, ticks(5));
      teachNoun(s, 'doll', 'doll', { pat: true });
      teachNoun(s, 'food', 'apple', { pat: true });
      const a = teachVerbByPat(s, 'grab', 'play');
      run(s, ticks(3));
      const b = teachVerbByPat(s, 'grab', 'pick up');
      if (a.learned && b.learned && knows(s, 'play', 'verb', 'grab') && knows(s, 'pick up', 'verb', 'grab')) both++;
      for (const [said, thing] of [['play doll', 'doll'], ['pick up apple', 'food']] as const) {
        // Wait until it has put down anything it holds, then ask.
        runUntil(s, () => s.critters[0].pet.holding < 0 && !s.critters[0].pet.asleep, ticks(40));
        run(s, ticks(2));
        const events: SimEvent[] = typeAndSay(s, said);
        const target = CLASSES.indexOf(thing);
        if (runUntil(s, () => s.critters[0].pet.action === GRAB && s.critters[0].pet.attention === target && s.critters[0].pet.phase === 'act', ticks(15), events)) obeyed++;
      }
    }
    // Twelfth pass: one pet in ten (seed 7) guesses "look" for the second word, not grab. Throwing (new) now takes
    // some of the turns it would have spent picking things up, so it grabs less while it is guessing.
    expect(both).toBeGreaterThanOrEqual(SEEDS.length - 1);
    expect(obeyed).toBeGreaterThanOrEqual(tries - 3);
  });
});

// --- B: the bed, sleep, the trampoline, the bigger room ---------------------------------------------------------

const TIRED = DRIVES.indexOf('tiredness');
const BORED = DRIVES.indexOf('boredom');
const DISTRESS = DRIVES.indexOf('distress');
const PAIN = DRIVES.indexOf('pain');
const FEAR = DRIVES.indexOf('fear');
const SLEEP = VERBS.indexOf('sleep');
const WAKE = VERBS.indexOf('wake up');

/** Start the pet doing `verb` to the thing of class `cls`, from where it stands, the way a decision would. */
function startDoing(s: SimState, cls: string, verb: string): void {
  s.critters[0].pet.previousAction = s.critters[0].pet.action;
  s.critters[0].pet.attention = CLASSES.indexOf(cls as (typeof CLASSES)[number]);
  s.critters[0].pet.action = VERBS.indexOf(verb as (typeof VERBS)[number]);
  s.critters[0].brain.redecideAt = -1;
  // (beginAction runs inside the next decision; doing it by hand: a phase and a fresh clock.)
  s.critters[0].pet.phase = 'approach';
  s.critters[0].pet.phaseTicks = 0;
  s.critters[0].pet.effectDone = false;
  s.critters[0].pet.actionStartedAt = s.tick;
}

/** A tired pet, lying on the bed and asleep. */
function asleepOnBed(seed: number): SimState {
  const s = preH3Layout(createSim(seed, undefined, 'full'));
  run(s, ticks(3));
  s.critters[0].chem.drives[TIRED] = 0.8;
  startDoing(s, 'bed', 'sleep');
  runUntil(s, () => s.critters[0].pet.asleep, ticks(15));
  return s;
}

describe('jumping on the bed', () => {
  it('it gets up on the bed to bounce; boredom goes down, tiredness up, and the tiredness is not a punishment', () => {
    const s = createSim(1, undefined, 'full');
    const bed = s.objects.find((o) => o.kind === 'bed')!;
    // (Thirteenth pass: from a few steps away, so the boredom it builds walking over doesn't count.)
    s.critters[0].pet.x = bed.x + 20;
    s.critters[0].chem.drives[BORED] = 0.5;
    s.critters[0].chem.drives[TIRED] = 0.2;
    startDoing(s, 'bed', 'jump');
    const events: SimEvent[] = [];
    runUntil(s, () => events.some((e) => e.type === 'effect' && e.verb === 'jump'), ticks(15), events);
    expect(s.critters[0].pet.x).toBe(bed.x);
    // (Boredom creeps up a little while it walks over.)
    expect(s.critters[0].chem.drives[BORED]).toBeLessThan(0.5 - defaultGenome().world.bedJumpFun + 0.03);
    // (Tiring as a jump is, the body's: Rob, 11/21.)
    expect(s.critters[0].chem.drives[TIRED]).toBeGreaterThan(0.2 + defaultGenome().body.effort.jump * defaultGenome().body.tirePerEffort - 0.01);
    expect(events.some((e) => e.type === 'punishment' && e.source.includes('bed'))).toBe(false);
    expect(events.find((e) => e.type === 'effect')).toMatchObject({ note: 'bounced on the bed' });
  });
});

describe('sleep', () => {
  it('only once tired enough: below that it can lie down, but not sleep', () => {
    const s = createSim(2, undefined, 'full');
    s.critters[0].pet.attention = CLASSES.indexOf('bed');
    s.critters[0].chem.drives[TIRED] = 0.3;
    expect(canDo(s, s.critters[0], SLEEP)).toBe(false);
    expect(canDo(s, s.critters[0], VERBS.indexOf('rest'))).toBe(true);
    expect(canDo(s, s.critters[0], WAKE)).toBe(false);
    s.critters[0].chem.drives[TIRED] = defaultGenome().body.sleepAbove;
    expect(canDo(s, s.critters[0], SLEEP)).toBe(true);
  });

  it('a long state of 12 to 60 seconds (SL: was 20; twelfth pass: was 30) that it perceives; asleep it can only sleep on or wake up; it wakes by itself', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const s = asleepOnBed(seed);
      expect(s.critters[0].pet.asleep).toBe(true);
      const fell = s.tick;
      const length = (s.critters[0].pet.wakeAt - fell) / 10;
      expect(length).toBeGreaterThanOrEqual(12);
      expect(length).toBeLessThanOrEqual(60);
      const labels = decisionInputLabels();
      expect(decisionInputs(s, s.critters[0])[labels.indexOf('is:asleep')]).toBeGreaterThan(0);
      for (let v = 0; v < VERBS.length; v++) expect(canDo(s, s.critters[0], v), VERBS[v]).toBe(v === SLEEP || v === WAKE);
      const events: SimEvent[] = [];
      runUntil(s, () => !s.critters[0].pet.asleep, ticks(65), events);
      expect(s.critters[0].pet.asleep).toBe(false);
      expect((s.tick - fell) / 10).toBeGreaterThanOrEqual(12);
      expect(events.find((e) => e.type === 'sleep')).toMatchObject({ asleep: false, by: 'itself' });
      // Getting up is the "wake up" action (a stretch), and it has slept its tiredness off.
      expect(s.critters[0].pet.action).toBe(WAKE);
      expect(s.critters[0].chem.drives[TIRED]).toBeLessThan(0.2);
    }
  });

  it('talking to it stirs it; a command it knows wakes it, and it then does the command', () => {
    let wokeAndAte = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const s = preH3Layout(createSim(seed, undefined, 'full'));
      // (H2a: the apple put back by the soup, where this test was written for it; the full room has the loaf now.)
      appleInstead(s);
      run(s, ticks(5));
      teachNoun(s, 'food', 'apple', { pat: true });
      teachVerbByPat(s, 'eat', 'eat');
      s.critters[0].chem.drives[TIRED] = 0.8;
      s.critters[0].chem.drives[DRIVES.indexOf('hunger')] = 0.7;
      startDoing(s, 'bed', 'sleep');
      runUntil(s, () => s.critters[0].pet.asleep, ticks(15));
      expect(s.critters[0].pet.asleep).toBe(true);
      const events = typeAndSay(s, 'eat apple');
      runUntil(s, () => events.some((e) => e.type === 'effect' && e.verb === 'eat' && e.target === 'food'), ticks(20), events);
      if (events.some((e) => e.type === 'sleep' && !e.asleep && e.by === 'you') && events.some((e) => e.type === 'effect' && e.verb === 'eat')) wokeAndAte++;
    }
    expect(wokeAndAte).toBeGreaterThanOrEqual(5);
  });

  it('feeding it by hand, or pulling the bed out from under it, wakes it', () => {
    const a = asleepOnBed(1);
    const ev = step(a, [{ type: 'feed' }]);
    expect(a.critters[0].pet.asleep).toBe(false);
    expect(ev.some((e) => e.type === 'sleep' && !e.asleep && e.by === 'you')).toBe(true);
    const b = asleepOnBed(2);
    const bed = b.objects.find((o) => o.kind === 'bed')!;
    step(b, [{ type: 'move', id: bed.id, x: 60 }]);
    expect(b.critters[0].pet.asleep).toBe(false);
  });

  it('"wake up" means something now: say it while it sleeps, pat when it gets up', () => {
    let learned = 0;
    for (const seed of SEEDS) {
      const s = asleepOnBed(seed);
      // Say it until it gets up (talking stirs it), then pat, as the hint says.
      for (let tries = 0; tries < 4 && s.critters[0].pet.asleep; tries++) {
        typeAndSay(s, 'wake up');
        runUntil(s, () => !s.critters[0].pet.asleep, ticks(3));
      }
      if (!s.critters[0].pet.asleep && s.critters[0].pet.action === WAKE) {
        run(s, ticks(0.5));
        step(s, [{ type: 'pat' }]);
      }
      if (knows(s, 'wake up', 'verb', 'wake up')) learned++;
    }
    expect(learned).toBeGreaterThanOrEqual(8);
  });

  it('saved asleep, it carries on identically; a pet left alone falls asleep by itself, and the run is the same each time', () => {
    const a = asleepOnBed(4);
    const b = deserialize(serialize(a));
    run(a, ticks(90));
    run(b, ticks(90));
    expect(serialize(a)).toBe(serialize(b));
    // (Twelfth pass: two minutes, was ten. Most pets left alone now sleep within five. Thirteenth pass: rather than one
    // seed picked for it, some of the first ten fall asleep within five minutes, and each run is the same both times.)
    let slept = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const one = createSim(seed, undefined, 'full');
      const two = createSim(seed, undefined, 'full');
      const ev = run(one, ticks(300));
      run(two, ticks(300));
      expect(serialize(one)).toBe(serialize(two));
      if (ev.some((e) => e.type === 'sleep' && e.asleep)) slept++;
    }
    expect(slept).toBeGreaterThan(0);
  });
});

describe('the trampoline', () => {
  it('bouncing on it eases boredom and upset, and makes it a little sore and a little scared', () => {
    const s = createSim(3, undefined, 'full');
    const t = s.objects.find((o) => o.kind === 'trampoline')!;
    // (0.9 since NP: a bounce eases boredom 0.7, twice what it did, more than 0.6 holds.)
    s.critters[0].chem.drives[BORED] = 0.9;
    s.critters[0].chem.drives[DISTRESS] = 0.4;
    startDoing(s, 'trampoline', 'jump');
    const events: SimEvent[] = [];
    runUntil(s, () => events.some((e) => e.type === 'effect' && e.verb === 'jump'), ticks(20), events);
    const g = defaultGenome().world;
    expect(s.critters[0].pet.x).toBe(t.x);
    expect(s.critters[0].chem.drives[BORED]).toBeLessThan(0.9 - g.trampolineFun + 0.03);
    // (LK: the bounce's little soreness and fright upset it a little too.)
    const hurt = defaultGenome().chem.upsetWithHurt * (s.critters[0].chem.drives[PAIN] + s.critters[0].chem.drives[FEAR]);
    expect(s.critters[0].chem.drives[DISTRESS]).toBeLessThan(0.4 - g.trampolineCalm + 0.03 + hurt);
    expect(s.critters[0].chem.drives[PAIN]).toBeGreaterThan(0);
    expect(s.critters[0].chem.drives[FEAR]).toBeGreaterThan(0);
    expect(events.some((e) => e.type === 'reward')).toBe(true);
  });
});

describe('the bigger room', () => {
  it('the full room is wider, with its things spread out; the classic room is as it was', () => {
    const full = createSim(1, undefined, 'full');
    // (205 since the twelfth pass, with the jambox at the far end; 230 since the thirteenth, with the plant and the urn;
    // 340 since R1, with the stoop, the ladder and the shelves past the jambox.)
    expect(roomWidth(full)).toBe(340);
    // (Not the player's hand, which is wherever the pointer is, nor the floating platform, which is up in the air.)
    // (H1: nor the torch, up on its wall spot; and the soup bowl stands beside the cauldron that fills it, on purpose.)
    // (H2b: nor the plant's fruit, away on the plant until it falls.)
    const xs = full.objects.filter((o) => o.kind !== 'hand' && o.kind !== 'platform' && o.on === -1 && o.kind !== 'soup' && o.present).map((o) => o.x).sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThanOrEqual(13);
    const bowl = full.objects.find((o) => o.kind === 'soup')!;
    const pot = full.objects.find((o) => o.kind === 'cauldron')!;
    expect(Math.abs(bowl.x - pot.x)).toBeLessThanOrEqual(full.critters[0].genome.heat.fillRange);
    const classic = createSim(1);
    expect(roomWidth(classic)).toBe(100);
    expect(classic.objects.map((o) => o.x)).toEqual([14, 50, 86]);
  });
});

describe('real saves from the ninth-pass build', () => {
  // Made with the ninth-pass build itself (commit 358ab4b), not converted: a pet named "spot" that knows "ball",
  // "push", "platform", "climb" and "get down", saved up on the platform; and one saved holding a thing.
  const perched = NINTH_PASS_PERCHED;
  const holding = NINTH_PASS_HOLDING;

  it('the perched pet loads (eleventh pass): it keeps every word, "get down" now means descend, and it is on the floor', () => {
    const before = JSON.parse(perched);
    expect(before.version).toBe(7);
    expect(before.pet.perch).toBeGreaterThanOrEqual(0);
    const { state, notes } = deserializeWithNotes(perched);
    expect(state.version).toBe(20);
    expect(notes.removedThings).toEqual([]);
    expect(notes.forgotWords).toEqual([]);
    // (H1: the torch and the cauldron. H2a: and the bread box, the fountain and the ice box. H2b: the plant's fruit, named once.)
    // (H3: and the fan bot, and the spare loaves.)
    expect(notes.addedThings.sort()).toEqual(['bread', 'breadbox', 'cauldron', 'fan', 'flower', 'fountain', 'fruit', 'hand', 'icebox', 'jambox', 'leaf', 'plant', 'soup', 'torch', 'trampoline', 'urn']);
    expect(notes.respread).toBe(true);
    expect(notes.addedInstincts).toContain('hear:wake up -> wake up');
    expect(knows(state, 'spot', 'who', 'itself')).toBe(true);
    expect(knows(state, 'ball', 'noun', 'ball')).toBe(true);
    expect(knows(state, 'push', 'verb', 'push')).toBe(true);
    expect(knows(state, 'platform', 'noun', 'platform')).toBe(true);
    expect(knows(state, 'climb', 'verb', 'climb')).toBe(true);
    expect(knows(state, 'get down', 'verb', 'descend')).toBe(true);
    expect(state.critters[0].lang.words.map((w) => w.text).sort()).toEqual(['ball', 'climb', 'get down', 'platform', 'push', 'spot']);
    expect(state.objects.filter((o) => o.kind === 'platform')).toHaveLength(1);
    expect(state.critters[0].pet.asleep).toBe(false);
    expect(state.critters[0].pet.perch).toBe(-1);
    // Its old instinct for "get down" is its instinct for descend now.
    expect(state.critters[0].genome.brain.instincts.some((g) => g.input === 'hear:descend' && g.output === 'descend')).toBe(true);
    expect(state.critters[0].genome.brain.instincts.some((g) => g.input.includes('get down') || g.output === ('get down' as string))).toBe(false);
    // Its learning is where its name says, with the same weights: "get down" carried over to descend.
    const oldLabels = decisionInputLabels(before.layout);
    const newLabels = decisionInputLabels();
    const renamed = (n: string): string => (n === 'get down' ? 'descend' : n);
    for (const label of ['bias', 'see:ball', 'feel:boredom+see:ball', 'hear:push', 'see:platform', 'hear:climb']) {
      const i = oldLabels.indexOf(label);
      const j = newLabels.indexOf(label);
      expect(i, label).toBeGreaterThanOrEqual(0);
      for (const verb of ['push', 'jump', 'eat', 'climb', 'get down']) {
        const vo = before.layout.verbs.indexOf(verb);
        const vn = VERBS.indexOf(renamed(verb) as (typeof VERBS)[number]);
        expect(state.critters[0].brain.decision.excSlow[j * VERBS.length + vn], `${label} -> ${verb}`).toBeCloseTo(before.brain.decision.excSlow[i * before.layout.verbs.length + vo], 12);
      }
    }
    // Each thing is in its new place, inside the walls. (Since R1 the room is 340 wide; H1's soup, torch and cauldron, and H2a's
    // loaf, bread box, fountain and ice box, are past the old wall.)
    for (const o of state.objects) {
      expect(o.x).toBeGreaterThanOrEqual(5);
      expect(o.x).toBeLessThanOrEqual(335);
    }
    // And it carries on for ten minutes without trouble, sleep and all, and saves and loads as itself.
    const ev = run(state, ticks(600));
    expect(serialize(state)).not.toMatch(/null|NaN|Infinity/);
    expect(ev.some((e) => e.type === 'decided')).toBe(true);
    expect(serialize(deserialize(serialize(state)))).toBe(serialize(state));
  });

  it('the pet saved holding something loads still holding it, and carries on', () => {
    const before = JSON.parse(holding);
    expect(before.pet.holding).toBeGreaterThanOrEqual(0);
    const state = deserialize(holding);
    expect(state.critters[0].pet.holding).toBe(before.pet.holding);
    run(state, ticks(120));
    expect(serialize(state)).not.toMatch(/null|NaN|Infinity/);
  });

  it('a save naming something this build never had is still refused', () => {
    const o = JSON.parse(perched);
    o.layout.verbs.push('fly');
    expect(() => deserialize(JSON.stringify(o))).toThrow();
  });
});

describe("the player's hand", () => {
  const LONELY = DRIVES.indexOf('loneliness');
  const HAND = CLASSES.indexOf('hand');
  const handOf = (s: SimState) => s.objects.find((o) => o.kind === 'hand')!;

  it('is away until the pointer comes over the room, follows it there, and leaves with it; the same commands give the same run', () => {
    const play = (): SimState => {
      const s = createSim(4, undefined, 'full');
      expect(handOf(s).present).toBe(false);
      step(s, [{ type: 'hand', x: 120 }]);
      expect(handOf(s)).toMatchObject({ present: true, x: 120 });
      // Off the end of the room, it stays in the room.
      step(s, [{ type: 'hand', x: 999 }]);
      expect(handOf(s).x).toBeLessThanOrEqual(roomWidth(s));
      step(s, [{ type: 'hand', x: 60 }]);
      run(s, ticks(30));
      step(s, [{ type: 'hand', x: null }]);
      expect(handOf(s).present).toBe(false);
      run(s, ticks(10));
      return s;
    };
    expect(serialize(play())).toBe(serialize(play()));
  });

  it('it can be looked at, walked to, nuzzled and pawed, but not moved, picked up or carried', () => {
    const s = createSim(1, undefined, 'full');
    step(s, [{ type: 'hand', x: 100 }]);
    s.critters[0].pet.attention = HAND;
    expect(canDo(s, s.critters[0], VERBS.indexOf('come'))).toBe(true);
    expect(canDo(s, s.critters[0], VERBS.indexOf('push'))).toBe(true);
    expect(canDo(s, s.critters[0], GRAB)).toBe(false);
    expect(canDo(s, s.critters[0], VERBS.indexOf('carry'))).toBe(false);
    step(s, [{ type: 'move', id: handOf(s).id, x: 20 }]);
    expect(handOf(s).x).toBe(100);
  });

  it('seeing it eases loneliness a little, only while it is lonely; nuzzling it eases more', () => {
    const g = defaultGenome().world;
    // Not lonely: looking at the hand does nothing for it.
    const calm = createSim(1, undefined, 'full');
    step(calm, [{ type: 'hand', x: calm.critters[0].pet.x }]);
    calm.critters[0].chem.drives[LONELY] = 0.2;
    calm.critters[0].pet.attention = HAND;
    const events: SimEvent[] = [];
    for (let t = 0; t < ticks(1); t++) {
      calm.critters[0].pet.attention = HAND;
      events.push(...step(calm));
    }
    expect(events.some((e) => e.type === 'reward' && e.source.includes('hand'))).toBe(false);
    // Lonely: it does, a little a second.
    const lonely = createSim(1, undefined, 'full');
    step(lonely, [{ type: 'hand', x: lonely.critters[0].pet.x }]);
    lonely.critters[0].chem.drives[LONELY] = 0.8;
    const before = lonely.critters[0].chem.drives[LONELY];
    for (let t = 0; t < ticks(1); t++) {
      lonely.critters[0].pet.attention = HAND;
      lonely.critters[0].pet.action = VERBS.indexOf('look');
      step(lonely);
    }
    const seen = before - lonely.critters[0].chem.drives[LONELY];
    expect(seen).toBeGreaterThan(g.handSeePerSec * 0.5);
    // Nuzzling it: a bigger step at once.
    const touch = createSim(1, undefined, 'full');
    step(touch, [{ type: 'hand', x: touch.critters[0].pet.x + 4 }]);
    touch.critters[0].chem.drives[LONELY] = 0.8;
    startDoing(touch, 'hand', 'push');
    const tev: SimEvent[] = [];
    runUntil(touch, () => tev.some((e) => e.type === 'effect' && e.target === 'hand'), ticks(10), tev);
    expect(tev.find((e) => e.type === 'effect' && e.target === 'hand')).toMatchObject({ note: 'nuzzled your hand' });
    expect(touch.critters[0].chem.drives[LONELY]).toBeLessThan(0.8 - g.handTouchRelief + 0.03);
    expect(g.handTouchRelief).toBeGreaterThan(g.handSeePerSec * 5);
    // But never below the floor: a pet that is only a little lonely is not soothed past it.
    const little = createSim(1, undefined, 'full');
    step(little, [{ type: 'hand', x: little.critters[0].pet.x + 4 }]);
    little.critters[0].chem.drives[LONELY] = g.handComfortAbove + 0.02;
    startDoing(little, 'hand', 'push');
    const lev: SimEvent[] = [];
    runUntil(little, () => lev.some((e) => e.type === 'effect' && e.target === 'hand'), ticks(10), lev);
    expect(little.critters[0].chem.drives[LONELY]).toBeGreaterThanOrEqual(g.handComfortAbove - 1e-9);
  });

  it('calling its name with the hand in the room brings it to the hand; without the hand it just looks up', () => {
    let came = 0;
    let stayed = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed, undefined, 'full');
      run(s, ticks(5));
      expect(teachNameByTap(s, 'Spot').learned).toBe(true);
      run(s, ticks(3));
      runUntil(s, () => !s.critters[0].pet.asleep, ticks(60));
      const x = s.critters[0].pet.x > 85 ? s.critters[0].pet.x - 60 : s.critters[0].pet.x + 60;
      step(s, [{ type: 'hand', x }]);
      typeAndSay(s, 'spot');
      if (runUntil(s, () => Math.abs(s.critters[0].pet.x - x) <= s.critters[0].genome.body.reach, ticks(12))) came++;
      // The hand gone: its name only makes it stop and look up.
      const t = createSim(seed, undefined, 'full');
      run(t, ticks(5));
      teachNameByTap(t, 'Spot');
      run(t, ticks(3));
      runUntil(t, () => !t.critters[0].pet.asleep, ticks(60));
      typeAndSay(t, 'spot');
      // (What it heard: "wait", and nothing about the hand.)
      if (t.critters[0].brain.heardNoun[HAND] === 0 && t.critters[0].brain.heardVerb[VERBS.indexOf('wait')] > 0 && t.critters[0].brain.heardVerb[VERBS.indexOf('come')] === 0) stayed++;
    }
    expect(came).toBeGreaterThanOrEqual(9);
    expect(stayed).toBe(SEEDS.length);
  });

  it('coming to the hand comforts a lonely pet on arrival, from near or far', () => {
    for (const away of [10, 25, 40, 60]) {
      const s = createSim(2, undefined, 'full');
      const x = s.critters[0].pet.x + away;
      step(s, [{ type: 'hand', x }]);
      s.critters[0].chem.drives[LONELY] = 0.8;
      startDoing(s, 'hand', 'come');
      const ev: SimEvent[] = [];
      runUntil(s, () => ev.some((e) => e.type === 'effect' && e.target === 'hand'), ticks(10), ev);
      const came = ev.find((e) => e.type === 'effect' && e.target === 'hand');
      expect(came, `${away} away`).toMatchObject({ note: 'came to your hand' });
      expect(Math.abs(s.critters[0].pet.x - x), `${away} away: landed on arrival`).toBeLessThanOrEqual(s.critters[0].genome.body.reach + 1);
    }
  });

  it('a save made with the hand in the room loads with it away', () => {
    const s = createSim(3, undefined, 'full');
    step(s, [{ type: 'hand', x: 50 }]);
    expect(handOf(deserialize(serialize(s))).present).toBe(false);
  });

  it('it puts down what it holds when it falls asleep', () => {
    const s = preH3Layout(createSim(1, undefined, 'full'));
    const ball = s.objects.find((o) => o.kind === 'ball')!;
    s.critters[0].pet.holding = ball.id;
    s.critters[0].chem.drives[TIRED] = 0.8;
    startDoing(s, 'bed', 'sleep');
    runUntil(s, () => s.critters[0].pet.asleep, ticks(15));
    expect(s.critters[0].pet.asleep).toBe(true);
    expect(s.critters[0].pet.holding).toBe(-1);
  });

  it('it has a card that says so', () => {
    const card = thingCard(defaultGenome(), 'hand');
    expect(card.title).toBe('Your hand');
    expect(card.lines.join('\n')).toMatch(/nuzzle|push/);
    expect(card.lines.join('\n')).toMatch(/only while loneliness is above 0.4/);
  });
});
