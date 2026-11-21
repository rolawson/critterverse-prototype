import { describe, expect, it } from 'vitest';
import { tokenize, unitsOf } from './language.ts';
import { createSim, run, step } from './sim.ts';
import {
  knows,
  oldFeelings,
  runUntil,
  strengthOf,
  teachName,
  teachNoun,
  teachVerb,
  teachVerbByPat,
  ticks,
  typeAndSay,
} from './testkit.ts';
import { defaultGenome } from './genome.ts';
import { CLASSES, VERBS } from './types.ts';
/** The three things of the classic room, the one createSim(seed) makes. */
const CLASSIC = ['food', 'ball', 'bed'] as const;

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const BALL = CLASSES.indexOf('ball');
const PUSH = VERBS.indexOf('push');
const REST = VERBS.indexOf('rest');
const WAIT = VERBS.indexOf('wait');

describe('hearing', () => {
  it('splits what was typed into at most five plain lowercase words', () => {
    expect(tokenize('  Push the BALL, now!! ')).toEqual(['push', 'the', 'ball', 'now']);
    expect(tokenize('one two three four five six seven')).toHaveLength(5);
    expect(tokenize('ball ball ball')).toEqual(['ball']);
    expect(tokenize('123 !!!')).toEqual([]);
  });

  it('treats an accented word as one word however it was typed', () => {
    expect(tokenize('cafe\u0301')).toEqual(tokenize('caf\u00e9'));
    expect(tokenize('caf\u00e9')).toHaveLength(1);
  });

  it('counts a point made after typing has started', () => {
    // Start typing, then point, then send. The word should still go to the pointed-at thing.
    const s = createSim(2);
    run(s, ticks(5));
    for (let i = 0; i < 4; i++) {
      step(s, [{ type: 'listen' }]);
      run(s, 3);
      step(s, [{ type: 'point', cls: BALL }]);
      run(s, 5);
      step(s, [{ type: 'say', text: 'ball' }]);
      run(s, ticks(2));
    }
    expect(knows(s, 'ball', 'noun', 'ball')).toBe(true);
  });

  it('one hearing is not enough to know a word', () => {
    const s = createSim(1);
    run(s, ticks(5));
    step(s, [{ type: 'point', cls: BALL }]);
    run(s, ticks(1));
    step(s, [{ type: 'say', text: 'ball' }]);
    expect(strengthOf(s, 'ball')).toBeGreaterThan(0);
    expect(knows(s, 'ball', 'noun', 'ball')).toBe(false);
  });

  it('echoes an unsure word with a question mark, and announces the moment it clicks', () => {
    const s = createSim(1);
    run(s, ticks(5));
    const r = teachNoun(s, 'ball', 'ball');
    const said = r.events.filter((e) => e.type === 'said').map((e) => (e.type === 'said' ? e.text : ''));
    expect(said[0]).toBe('ball?');
    expect(said).toContain('ball!');
    expect(r.events.some((e) => e.type === 'learned' && e.word === 'ball' && e.kind === 'noun')).toBe(true);
  });
});

describe('learning a word takes a realistic number of repetitions', () => {
  it('a noun: point, wait for it to look, type. Two to six times.', () => {
    for (const seed of SEEDS) {
      for (const cls of CLASSIC) {
        const s = createSim(seed);
        run(s, ticks(10));
        const r = teachNoun(s, cls, cls);
        expect(r.learned, `seed ${seed}, ${cls}`).toBe(true);
        expect(r.reps, `seed ${seed}, ${cls}`).toBeGreaterThanOrEqual(2);
        expect(r.reps, `seed ${seed}, ${cls}`).toBeLessThanOrEqual(6);
      }
    }
  });

  it('a verb: type it while the pet is doing the thing. Two to eight times, inside a minute and a half.', () => {
    for (const seed of SEEDS) {
      const s = createSim(seed);
      run(s, ticks(5));
      const r = teachVerb(s, 'push', 'push');
      expect(r.learned, `seed ${seed}`).toBe(true);
      expect(r.reps, `seed ${seed}`).toBeGreaterThanOrEqual(2);
      expect(r.reps, `seed ${seed}`).toBeLessThanOrEqual(8);
      expect(r.seconds, `seed ${seed}`).toBeLessThan(90);
    }
  });

  it('works for any word the player makes up, not just English ones', () => {
    const s = createSim(4);
    run(s, ticks(5));
    expect(teachNoun(s, 'ball', 'blorp').learned).toBe(true);
    expect(knows(s, 'blorp', 'noun', 'ball')).toBe(true);
  });

  it('a slow typist still teaches the right thing', () => {
    let learned = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed);
      run(s, ticks(5));
      if (teachVerb(s, 'push', 'push', { typingSec: 2.5 }).learned) learned++;
    }
    expect(learned).toBeGreaterThanOrEqual(9);
  });

  it('keeps three nouns and a verb apart', () => {
    for (const seed of SEEDS.slice(0, 5)) {
      // (Thirteenth pass: getting about tires it, and a pet asleep half the lesson is a test of sleep, not of words.)
      const s = createSim(seed, oldFeelings());
      run(s, ticks(5));
      for (const cls of CLASSIC) teachNoun(s, cls, cls);
      teachVerb(s, 'push', 'push');
      for (const cls of CLASSIC) expect(knows(s, cls, 'noun', cls), `seed ${seed}, ${cls}`).toBe(true);
      expect(knows(s, 'push', 'verb', 'push'), `seed ${seed}`).toBe(true);
    }
  });

  it('learns nothing if the genome says it cannot', () => {
    const g = defaultGenome();
    g.lang.learnUp = 0;
    const s = createSim(1, g);
    run(s, ticks(5));
    expect(teachNoun(s, 'ball', 'ball').learned).toBe(false);
  });
});

describe('responding to words it knows', () => {
  it('looks at the ball when it hears its word for ball', () => {
    let trials = 0;
    let looked = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed);
      run(s, ticks(5));
      teachNoun(s, 'ball', 'ball');
      for (let i = 0; i < 4; i++) {
        run(s, ticks(8));
        if (!runUntil(s, () => s.critters[0].pet.attention !== BALL, ticks(30))) continue;
        step(s, [{ type: 'say', text: 'ball' }]);
        trials++;
        if (runUntil(s, () => s.critters[0].pet.attention === BALL, ticks(1.5))) looked++;
      }
    }
    expect(trials).toBeGreaterThan(20);
    expect(looked / trials).toBeGreaterThan(0.7);
  });

  it('pushes when it hears its word for push, and pushes the ball for "push ball"', () => {
    let trials = 0;
    let pushed = 0;
    let pushedBall = 0;
    for (const seed of SEEDS) {
      // (The eleventh pass's feelings: this is about speaking, not about a pet that gets cross or tired. Twelfth pass.)
      const s = createSim(seed, oldFeelings());
      run(s, ticks(5));
      teachNoun(s, 'ball', 'ball');
      teachVerb(s, 'push', 'push');
      for (let i = 0; i < 3; i++) {
        run(s, ticks(8));
        runUntil(s, () => s.critters[0].pet.action !== PUSH, ticks(30));
        step(s, [{ type: 'say', text: 'push' }]);
        trials++;
        if (runUntil(s, () => s.critters[0].pet.action === PUSH, ticks(1.5))) pushed++;

        run(s, ticks(8));
        runUntil(s, () => !(s.critters[0].pet.action === PUSH && s.critters[0].pet.attention === BALL), ticks(30));
        step(s, [{ type: 'say', text: 'push ball' }]);
        if (runUntil(s, () => s.critters[0].pet.action === PUSH && s.critters[0].pet.attention === BALL, ticks(1.5))) pushedBall++;
      }
    }
    expect(pushed / trials).toBeGreaterThan(0.8);
    expect(pushedBall / trials).toBeGreaterThan(0.7);
  });

  it('using a known word as a command does not unteach it', () => {
    const s = createSim(3);
    run(s, ticks(5));
    teachNoun(s, 'ball', 'ball');
    for (let i = 0; i < 15; i++) {
      run(s, ticks(6));
      step(s, [{ type: 'say', text: 'ball' }]);
    }
    expect(knows(s, 'ball', 'noun', 'ball')).toBe(true);
  });
});

describe('speaking', () => {
  it('says two-word phrases of its own once it has a verb and a noun', () => {
    let spoke = 0;
    for (const seed of SEEDS) {
      // (The eleventh pass's feelings: this is about speaking, not about a pet that gets cross or tired. Twelfth pass.)
      const s = createSim(seed, oldFeelings());
      run(s, ticks(5));
      teachNoun(s, 'ball', 'ball');
      teachVerb(s, 'push', 'push');
      // Just watch for two minutes. No commands.
      const said = run(s, ticks(120)).filter((e) => e.type === 'said');
      if (said.some((e) => e.type === 'said' && e.text === 'push ball')) spoke++;
    }
    expect(spoke).toBeGreaterThanOrEqual(8);
  });

  it('says nothing before it has learned anything', () => {
    const s = createSim(1);
    expect(run(s, ticks(120)).some((e) => e.type === 'said')).toBe(false);
  });
});

describe('correcting it', () => {
  it('forgets a word when told to', () => {
    const s = createSim(1);
    run(s, ticks(5));
    teachNoun(s, 'ball', 'ball');
    step(s, [{ type: 'forget', word: 'ball' }]);
    expect(s.critters[0].lang.words.find((w) => w.text === 'ball')).toBeUndefined();
  });

  it('pins a word on the moment the player started typing, not only on when it arrived', () => {
    // Same pet, same moment. One hears the word typed "at once"; the other 2.5 seconds later.
    // Thanks to the note taken at the first keystroke, the slow one still links it to the push.
    const s = createSim(6);
    run(s, ticks(5));
    runUntil(s, () => s.critters[0].pet.action === PUSH && s.critters[0].pet.phase === 'act', ticks(120));
    typeAndSay(s, 'shove', 2.5);
    const w = s.critters[0].lang.words.find((x) => x.text === 'shove')!;
    const strongest = Math.max(...w.verb, ...w.noun);
    expect(w.verb[PUSH]).toBe(strongest);
  });
});

describe('phrases', () => {
  it('takes a run of new words as one word', () => {
    const s = createSim(1);
    run(s, ticks(5));
    expect(unitsOf(s.critters[0], 'wake up')).toEqual(['wake up']);
    step(s, [{ type: 'say', text: 'wake up' }]);
    expect(s.critters[0].lang.words.map((w) => w.text)).toEqual(['wake up']);
  });

  it('keeps a word it knows apart from the new words around it', () => {
    const s = createSim(1);
    run(s, ticks(5));
    teachNoun(s, 'ball', 'ball');
    expect(unitsOf(s.critters[0], 'look at ball')).toEqual(['look at', 'ball']);
    expect(unitsOf(s.critters[0], 'ball wake up')).toEqual(['ball', 'wake up']);
  });

  it('still hears "push ball" as two words once it knows either', () => {
    const s = createSim(2);
    run(s, ticks(5));
    // Said together before it knew anything: one lump.
    step(s, [{ type: 'say', text: 'push ball' }]);
    expect(s.critters[0].lang.words.map((w) => w.text)).toEqual(['push ball']);
    teachNoun(s, 'ball', 'ball');
    expect(unitsOf(s.critters[0], 'push ball')).toEqual(['push', 'ball']);
  });

  it('learns a two-word phrase for an action and then obeys it', () => {
    let learned = 0;
    let obeyed = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed);
      run(s, ticks(5));
      if (!teachVerbByPat(s, 'rest', 'lie down').learned) continue;
      learned++;
      run(s, ticks(10));
      runUntil(s, () => s.critters[0].pet.action !== REST, ticks(40));
      step(s, [{ type: 'say', text: 'lie down' }]);
      if (runUntil(s, () => s.critters[0].pet.action === REST, ticks(1.5))) obeyed++;
    }
    expect(learned).toBeGreaterThanOrEqual(8);
    expect(obeyed).toBeGreaterThanOrEqual(learned - 1);
  });
});

describe('say it, then pat when it gets it right', () => {
  it('starts guessing when it hears a new word out of the blue', () => {
    const s = createSim(3);
    run(s, ticks(5));
    step(s, [{ type: 'say', text: 'sleep' }]);
    expect(s.critters[0].lang.pending.guessing).toBe(true);
    // It tries several different things, and never just stands there.
    const tried = new Set<string>();
    for (const e of run(s, ticks(15))) if (e.type === 'decided') tried.add(e.verb);
    expect(tried.size).toBeGreaterThanOrEqual(5);
    expect(tried.has('wait')).toBe(false);
  });

  it('does not guess when the player pointed: that word is a name', () => {
    const s = createSim(3);
    run(s, ticks(5));
    step(s, [{ type: 'point', cls: BALL }]);
    run(s, ticks(1));
    step(s, [{ type: 'say', text: 'ball' }]);
    expect(s.critters[0].lang.pending.guessing).toBe(false);
  });

  it('gives up guessing after a while', () => {
    const s = createSim(3);
    run(s, ticks(5));
    step(s, [{ type: 'say', text: 'sleep' }]);
    run(s, ticks(s.critters[0].genome.lang.guessSec + 1));
    expect(s.critters[0].lang.pending.until).toBeLessThan(s.tick);
    expect(s.critters[0].lang.words.find((w) => w.text === 'sleep')?.known).toBe(false);
  });

  it('teaches an action in one or two goes, in well under a minute', () => {
    for (const verb of ['push', 'rest', 'jump', 'eat', 'look'] as const) {
      let learned = 0;
      const secs: number[] = [];
      for (const seed of SEEDS) {
        const s = createSim(seed);
        run(s, ticks(5));
        const r = teachVerbByPat(s, verb, `${verb}word`);
        if (r.learned) {
          learned++;
          secs.push(r.seconds);
          expect(r.reps, `${verb}, seed ${seed}`).toBeLessThanOrEqual(4);
        }
      }
      expect(learned, verb).toBeGreaterThanOrEqual(9);
      secs.sort((a, b) => a - b);
      expect(secs[Math.floor(secs.length / 2)], verb).toBeLessThan(40);
    }
  });

  it('a pat also confirms a name it was just given', () => {
    const s = createSim(1);
    run(s, ticks(5));
    step(s, [{ type: 'point', cls: BALL }]);
    run(s, ticks(1));
    step(s, [{ type: 'say', text: 'ball' }]);
    expect(knows(s, 'ball', 'noun', 'ball')).toBe(false);
    run(s, ticks(1));
    const said = step(s, [{ type: 'pat' }]).filter((e) => e.type === 'said');
    expect(knows(s, 'ball', 'noun', 'ball')).toBe(true);
    expect(said.some((e) => e.type === 'said' && e.text === 'ball!')).toBe(true);
  });

  it('a scolding means "no, not that"', () => {
    const s = createSim(6);
    run(s, ticks(5));
    runUntil(s, () => s.critters[0].pet.action === PUSH && s.critters[0].pet.phase === 'act', ticks(120));
    typeAndSay(s, 'shove', 0.5);
    const before = s.critters[0].lang.words.find((w) => w.text === 'shove')!.verb[PUSH];
    expect(before).toBeGreaterThan(0.1);
    if (s.critters[0].pet.action === PUSH) {
      step(s, [{ type: 'scold' }]);
      expect(s.critters[0].lang.words.find((w) => w.text === 'shove')!.verb[PUSH]).toBeLessThan(before * 0.6);
    }
  });

  it('a pat with no word on its mind teaches no words', () => {
    const s = createSim(1);
    run(s, ticks(5));
    step(s, [{ type: 'pat' }]);
    expect(s.critters[0].lang.words).toEqual([]);
  });
});

describe('its name', () => {
  it('learns its name when called and told it, in two or three goes', () => {
    for (const seed of SEEDS) {
      const s = createSim(seed);
      run(s, ticks(5));
      const r = teachName(s, 'spot');
      expect(r.learned, `seed ${seed}`).toBe(true);
      expect(r.reps, `seed ${seed}`).toBeGreaterThanOrEqual(2);
      expect(r.reps, `seed ${seed}`).toBeLessThanOrEqual(3);
    }
  });

  it('stops and looks up when it hears its name', () => {
    let trials = 0;
    let stopped = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed);
      run(s, ticks(5));
      teachName(s, 'spot');
      for (let i = 0; i < 3; i++) {
        run(s, ticks(8));
        runUntil(s, () => s.critters[0].pet.action !== WAIT, ticks(30));
        step(s, [{ type: 'say', text: 'spot' }]);
        trials++;
        expect(s.critters[0].pet.calledAt).toBe(s.tick - 1);
        if (runUntil(s, () => s.critters[0].pet.action === WAIT, ticks(1.5))) stopped++;
      }
    }
    expect(stopped / trials).toBeGreaterThan(0.8);
  });

  it('does the thing, not the stop, when its name comes with a command', () => {
    let trials = 0;
    let pushed = 0;
    for (const seed of SEEDS.slice(0, 5)) {
      const s = createSim(seed);
      run(s, ticks(5));
      teachName(s, 'spot');
      teachNoun(s, 'ball', 'ball');
      teachVerbByPat(s, 'push', 'push');
      if (!knows(s, 'push', 'verb', 'push')) continue;
      for (let i = 0; i < 3; i++) {
        run(s, ticks(8));
        runUntil(s, () => s.critters[0].pet.action !== PUSH, ticks(30));
        step(s, [{ type: 'say', text: 'spot push ball' }]);
        trials++;
        if (runUntil(s, () => s.critters[0].pet.action === PUSH && s.critters[0].pet.attention === BALL, ticks(1.5))) pushed++;
      }
    }
    expect(trials).toBeGreaterThan(8);
    expect(pushed / trials).toBeGreaterThan(0.8);
  });

  it('talks about itself by name: "spot push ball"', () => {
    let spoke = 0;
    for (const seed of SEEDS) {
      const s = createSim(seed);
      run(s, ticks(5));
      teachName(s, 'spot');
      teachNoun(s, 'ball', 'ball');
      teachVerbByPat(s, 'push', 'push');
      const said = run(s, ticks(180)).filter((e) => e.type === 'said');
      if (said.some((e) => e.type === 'said' && e.text === 'spot push ball')) spoke++;
    }
    // (28 of 30 pets in three minutes before the tenth pass, 25 of 30 since: it sleeps now, and doesn't talk asleep.)
    expect(spoke).toBeGreaterThanOrEqual(7);
  });

  it('keeps its name apart from the names of things and actions', () => {
    for (const seed of SEEDS.slice(0, 5)) {
      const s = createSim(seed);
      run(s, ticks(5));
      teachName(s, 'spot');
      for (const cls of CLASSIC) teachNoun(s, cls, cls);
      teachVerbByPat(s, 'push', 'push');
      expect(knows(s, 'spot', 'who', 'itself'), `seed ${seed}`).toBe(true);
      for (const cls of CLASSIC) expect(knows(s, cls, 'noun', cls), `seed ${seed}, ${cls}`).toBe(true);
      expect(knows(s, 'push', 'verb', 'push'), `seed ${seed}`).toBe(true);
    }
  });
});

describe('found in review', () => {
  it('still hears a phrase it knows when a new word comes first', () => {
    const s = createSim(1);
    run(s, ticks(5));
    teachVerbByPat(s, 'jump', 'wake up');
    teachVerbByPat(s, 'look', 'up');
    expect(knows(s, 'wake up', 'verb', 'jump')).toBe(true);
    expect(knows(s, 'up', 'verb', 'look')).toBe(true);
    expect(unitsOf(s.critters[0], 'please wake up')).toEqual(['please', 'wake up']);
  });

  it('never forgets a word from the sentence it is hearing to make room for the next', () => {
    const g = defaultGenome();
    g.lang.maxWords = 3;
    g.lang.maxPhraseWords = 1;
    const s = createSim(1, g);
    run(s, ticks(5));
    step(s, [{ type: 'say', text: 'one' }]);
    step(s, [{ type: 'say', text: 'two' }]);
    step(s, [{ type: 'say', text: 'three' }]);
    step(s, [{ type: 'say', text: 'zz aa yy' }]);
    const texts = s.critters[0].lang.words.map((w) => w.text);
    for (const t of s.critters[0].lang.pending.texts) expect(texts).toContain(t);
    expect(texts).toHaveLength(3);
  });

  it('forgets a half-learned lump once it knows one of the words in it', () => {
    const s = createSim(2);
    run(s, ticks(5));
    step(s, [{ type: 'say', text: 'push ball' }]);
    teachNoun(s, 'ball', 'ball');
    expect(s.critters[0].lang.words.map((w) => w.text)).not.toContain('push ball');
  });

  it('a new command lets go of the thing the last word was about', () => {
    const s = createSim(1);
    run(s, ticks(5));
    teachVerbByPat(s, 'push', 'push');
    step(s, [{ type: 'call' }]);
    run(s, ticks(1));
    step(s, [{ type: 'say', text: 'spot' }]);
    // No pat. A second later the player says something else entirely.
    run(s, ticks(1));
    step(s, [{ type: 'say', text: 'push' }]);
    expect(s.critters[0].brain.called).toBe(0);
    expect(s.critters[0].lang.words.find((w) => w.text === 'push')!.who[0]).toBeLessThan(0.02);
  });

  it('a click on a new thing ends the wait for a "yes" about the last one', () => {
    const s = createSim(1);
    run(s, ticks(20));
    step(s, [{ type: 'point', cls: BALL }]);
    run(s, ticks(1));
    step(s, [{ type: 'say', text: 'ball' }]);
    const bed = CLASSES.indexOf('bed');
    step(s, [{ type: 'point', cls: bed }]);
    expect(s.critters[0].brain.pointed[BALL]).toBe(0);
    step(s, [{ type: 'pat' }]);
    expect(knows(s, 'ball', 'noun', 'ball')).toBe(false);
  });
});
