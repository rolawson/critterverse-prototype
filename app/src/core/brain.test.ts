import { describe, expect, it } from 'vitest';
import { fadeFraction, fadeResponsible, markResponsible, newTract, reinforce, settle } from './brain.ts';
import { fadePerTick, raiseDrive, reduceDrive, tickChemistry } from './chemistry.ts';
import { defaultGenome } from './genome.ts';
import { createSim, run, step } from './sim.ts';
import { ticks } from './testkit.ts';
import type { SimState } from './types.ts';
import { DRIVES, TICK_HZ, VERBS } from './types.ts';

const HUNGER = DRIVES.indexOf('hunger');

describe('the body: drives release reward and punishment', () => {
  it('rewards a drive that actually falls', () => {
    const s = createSim(1);
    s.critters[0].chem.drives[HUNGER] = 0.6;
    reduceDrive(s, s.critters[0], HUNGER, 0.4, 'test');
    expect(s.critters[0].chem.drives[HUNGER]).toBeCloseTo(0.2);
    expect(s.critters[0].chem.reward).toBeCloseTo(0.4 * s.critters[0].genome.chem.rewardPerDriveDrop);
  });

  it('gives nothing for reducing a drive that is not there (eating when full)', () => {
    const s = createSim(1);
    s.critters[0].chem.drives[HUNGER] = 0;
    reduceDrive(s, s.critters[0], HUNGER, 0.4, 'test');
    expect(s.critters[0].chem.reward).toBe(0);
  });

  it('only rewards the part of the drive that was there', () => {
    const s = createSim(1);
    s.critters[0].chem.drives[HUNGER] = 0.1;
    reduceDrive(s, s.critters[0], HUNGER, 0.4, 'test');
    expect(s.critters[0].chem.reward).toBeCloseTo(0.1 * s.critters[0].genome.chem.rewardPerDriveDrop);
  });

  it('punishes a drive pushed up by something that happened', () => {
    const s = createSim(1);
    raiseDrive(s, s.critters[0], DRIVES.indexOf('distress'), 0.2, 'test');
    expect(s.critters[0].chem.punishment).toBeCloseTo(0.2 * s.critters[0].genome.chem.punishmentPerDriveRise);
  });

  it('does not punish a drive that just builds up with time', () => {
    const s = createSim(1);
    const before = s.critters[0].chem.drives[HUNGER];
    for (let i = 0; i < 100; i++) tickChemistry(s.critters[0]);
    expect(s.critters[0].chem.drives[HUNGER]).toBeGreaterThan(before);
    expect(s.critters[0].chem.punishment).toBe(0);
  });

  it('lets reward wear off quickly', () => {
    const s = createSim(1);
    s.critters[0].chem.reward = 0.5;
    for (let i = 0; i < ticks(s.critters[0].genome.chem.rewardHalfLifeSec); i++) tickChemistry(s.critters[0]);
    expect(s.critters[0].chem.reward).toBeCloseTo(0.25, 2);
  });
});

describe('the learning rule', () => {
  it('reward strengthens only the connections that were responsible', () => {
    const t = newTract(3, 2);
    markResponsible(t, [1, 0, 0.5], 1); // inputs 0 and 2 were feeding output 1
    reinforce(t, 0.5, 0, 0.1);
    expect(t.excFast[0 * 2 + 1]).toBeGreaterThan(0);
    expect(t.excFast[2 * 2 + 1]).toBeGreaterThan(0);
    expect(t.excFast[2 * 2 + 1]).toBeLessThan(t.excFast[0 * 2 + 1]); // half as active, half the credit
    expect(t.excFast[1 * 2 + 1]).toBe(0); // silent input
    expect(t.excFast[0 * 2 + 0]).toBe(0); // losing output
    expect(t.inhFast.every((w) => w === 0)).toBe(true);
  });

  it('punishment strengthens the hold-back weights instead', () => {
    const t = newTract(2, 2);
    markResponsible(t, [1, 0], 0);
    reinforce(t, 0, 0.5, 0.1);
    expect(t.inhFast[0]).toBeGreaterThan(0);
    expect(t.excFast.every((w) => w === 0)).toBe(true);
  });

  it('a late reward still lands, but for less; a very late one does not', () => {
    const learnAfter = (seconds: number): number => {
      const t = newTract(1, 1);
      markResponsible(t, [1], 0);
      const fade = fadePerTick(3);
      for (let i = 0; i < seconds * TICK_HZ; i++) fadeResponsible(t, fade);
      reinforce(t, 0.5, 0, 0.1);
      return t.excFast[0];
    };
    const prompt = learnAfter(0);
    const late = learnAfter(3);
    const tooLate = learnAfter(40);
    expect(late).toBeGreaterThan(0);
    expect(late).toBeCloseTo(prompt / 2, 3); // one half-life later
    expect(tooLate).toBe(0);
  });

  it('fast weights jump and fade; slow weights keep a share for good', () => {
    const t = newTract(1, 1);
    markResponsible(t, [1], 0);
    reinforce(t, 0, 1, 0.4); // one hard scolding
    const jump = t.inhFast[0];
    expect(jump).toBeCloseTo(0.4);
    expect(t.inhSlow[0]).toBe(0); // the lasting opinion hasn't moved yet

    const keep = 0.25;
    const fade = fadeFraction(60);
    for (let i = 0; i < 60 * TICK_HZ; i++) settle(t, fade, keep);
    // A minute later: most of the sting has gone, some has become opinion.
    expect(t.inhFast[0]).toBeLessThan(jump * 0.7);
    expect(t.inhSlow[0]).toBeGreaterThan(0);

    for (let i = 0; i < 3600 * TICK_HZ; i++) settle(t, fade, keep);
    // Much later: fast and slow agree, on a quarter of the original jump.
    expect(t.inhFast[0]).toBeCloseTo(jump * keep, 3);
    expect(t.inhSlow[0]).toBeCloseTo(jump * keep, 3);
  });

  it('never pushes a weight past 1', () => {
    const t = newTract(1, 1);
    for (let i = 0; i < 500; i++) {
      markResponsible(t, [1], 0);
      reinforce(t, 1, 1, 0.5);
    }
    expect(t.excFast[0]).toBeLessThanOrEqual(1);
    expect(t.inhFast[0]).toBeLessThanOrEqual(1);
  });
});

/** Count how often each action is chosen while a "player" reacts to one of them. */
function shareOf(verb: string, reaction: 'pat' | 'scold' | 'none', seconds: number): number {
  let chosen = 0;
  let total = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const s: SimState = createSim(seed);
    let reactAt = -1;
    for (let t = 0; t < ticks(seconds); t++) {
      const cmd = t === reactAt && reaction !== 'none' ? [{ type: reaction } as const] : [];
      for (const e of step(s, cmd)) {
        if (e.type !== 'decided') continue;
        // Only count the second half, after the player has had time to make a difference.
        if (t > ticks(seconds) / 2) {
          total++;
          if (e.verb === verb) chosen++;
        }
        // The player reacts about half a second after seeing it start.
        if (e.verb === verb) reactAt = t + 5;
      }
    }
  }
  return chosen / total;
}

describe('pat and scold shape behaviour', () => {
  it('patting an action makes it more common', () => {
    const base = shareOf('jump', 'none', 120);
    const patted = shareOf('jump', 'pat', 120);
    expect(patted).toBeGreaterThan(base * 1.3);
  });

  it('scolding an action makes it less common', () => {
    const base = shareOf('push', 'none', 120);
    const scolded = shareOf('push', 'scold', 120);
    expect(scolded).toBeLessThan(base * 0.7);
  });

  it('learns from the world too: biting the ball hurts, so it does it less', () => {
    // A pet with no wariness about putting things in its mouth, so there is something to unlearn.
    const curious = defaultGenome();
    curious.brain.instincts = curious.brain.instincts.filter((i) => !(i.input === 'bias' && i.output === 'eat'));
    const eatBall = (from: number, to: number): number => {
      let n = 0;
      for (let seed = 1; seed <= 10; seed++) {
        const s = createSim(seed, curious);
        run(s, ticks(from));
        for (const e of run(s, ticks(to - from))) {
          if (e.type === 'decided' && e.verb === 'eat' && e.target === 'ball') n++;
        }
      }
      return n;
    };
    // Same pet, same length of time: the first two minutes against minutes eight to ten.
    expect(eatBall(480, 600)).toBeLessThan(eatBall(0, 120));
  });
});

describe('a scolding stops it', () => {
  it('makes the pet think again straight away', () => {
    const s = createSim(2);
    run(s, ticks(5));
    const before = s.critters[0].pet.actionStartedAt;
    step(s, [{ type: 'scold' }]);
    run(s, ticks(0.5));
    expect(s.critters[0].pet.actionStartedAt).toBeGreaterThan(before);
    expect(VERBS[s.critters[0].pet.action]).toBeDefined();
  });
});
