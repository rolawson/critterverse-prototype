// Low states (twelfth pass): what each feeling does to the pet when it stays high.
//
// Each drive has its own low state: stupor (hunger), languor (tiredness), depression (boredom, and loneliness),
// anger (upset), handicapped (sore) and trauma (scared). The numbers for each are in the genome (`low.states`).
// This file only reads them and adds them up for the states the pet is in right now, so the rest of the
// simulation can ask one question: "how does being low change this?"

import type { Critter, DriveName } from './types.ts';
import { DRIVES } from './types.ts';

/** Every low state's effect, added up (or multiplied) for the states it is in now. All "no change" when it is in none. */
export interface LowMods {
  walk: number;
  /** Drives building up by themselves, a second (unpunished). Same order as DRIVES. */
  drives: number[];
  feelInputs: number;
  attentionNoise: number;
  decisionNoise: number;
  sleepLonger: number;
  doesLess: number;
  avoids: number;
  answers: number;
}

/** Is it in this drive's low state right now? */
export function inLow(me: Critter, d: number): boolean {
  return (me.pet.low?.[d] ?? 0) > 0;
}

/** The name of a drive's low state ("stupor"). */
export function lowName(me: Critter, d: number): string {
  return me.genome.low.states[DRIVES[d] as DriveName].name;
}

export function lowMods(me: Critter): LowMods {
  const m: LowMods = { walk: 1, drives: DRIVES.map(() => 0), feelInputs: 1, attentionNoise: 1, decisionNoise: 1, sleepLonger: 1, doesLess: 0, avoids: 0, answers: 1 };
  const low = me.pet.low ?? [];
  for (let d = 0; d < DRIVES.length; d++) {
    if (!(low[d] > 0)) continue;
    const e = me.genome.low.states[DRIVES[d] as DriveName];
    m.walk *= e.walk;
    for (let k = 0; k < DRIVES.length; k++) m.drives[k] += e.drives[DRIVES[k] as DriveName] ?? 0;
    m.feelInputs *= e.feelInputs;
    m.attentionNoise *= e.attentionNoise;
    m.decisionNoise *= e.decisionNoise;
    m.sleepLonger *= e.sleepLonger;
    m.doesLess += e.doesLess;
    m.avoids += e.avoids;
    m.answers *= e.answers;
  }
  // (A fever, H2b: what it can do, the same way. It isn't a low state: see fever.ts and sickness.ts.)
  if ((me.pet.fever ?? 0) > 0 && me.genome.sick) {
    const f = me.genome.sick.fever;
    m.walk *= f.walk;
    m.drives[DRIVES.indexOf('pain')] += f.aches;
    m.doesLess += f.doesLess;
  }
  return m;
}
