// The "what it's thinking" readout.
// A read-only summary of the pet's state in plain terms. It changes nothing.
// This is the first "kit": a view on numbers the simulation already holds.

import { DEC, decisionInputLabels, decisionInputs } from './brain.ts';
import { isGuessing, meaningName, meaningOf } from './language.ts';
import { HIDDEN_SCORE } from './sim.ts';
import type { ActionPhase, ClassName, DriveName, MeaningKind, SimState, VerbName } from './types.ts';
import { CLASSES, DRIVES, TICK_HZ, VERBS } from './types.ts';

export interface ThinkingWord {
  text: string;
  known: boolean;
  strength: number;
  timesHeard: number;
  meaning: { kind: MeaningKind; name: string } | null;
  /** The second-best guess, when the pet is torn between two meanings. */
  otherGuess: { name: string; strength: number } | null;
}

export interface Thinking {
  seconds: number;
  drives: { name: DriveName; level: number }[];
  reward: number;
  punishment: number;
  health: number;
  ill: boolean;
  lookingAt: ClassName | null;
  doing: VerbName;
  phase: ActionPhase;
  attention: { name: ClassName; score: number; visible: boolean; chosen: boolean }[];
  actions: { name: VerbName; score: number; chosen: boolean }[];
  /** The inputs that pushed hardest for (or against) the chosen action. */
  why: { label: string; amount: number }[];
  /** What a pat or a scolding would land on if it came right now. */
  credit: { label: string; share: number }[];
  words: ThinkingWord[];
  /** The word it is trying things to work out, if any. */
  guessing: string | null;
  /** The word a pat right now would confirm, if any. */
  unsureOf: string | null;
}

const FEELING: Record<DriveName, string> = {
  hunger: 'hungry',
  tiredness: 'tired',
  boredom: 'bored',
  loneliness: 'lonely',
  distress: 'upset',
};

/** Turn an input cell's name into plain words. */
export function describeInput(label: string): string {
  if (label === 'bias') return 'habit';
  return label
    .split('+')
    .map((part) => {
      const [kind, name] = part.split(':');
      if (kind === 'feel') return FEELING[name as DriveName] ?? name;
      if (kind === 'see') return `sees ${name}`;
      if (kind === 'hear') return `heard a word for "${name}"`;
      return part;
    })
    .join(' + ');
}

export function inspect(s: SimState): Thinking {
  const pet = s.pet;
  const V = VERBS.length;
  const decision = s.brain.decision;

  const why: { label: string; amount: number }[] = [];
  if (pet.attention >= 0) {
    const x = decisionInputs(s);
    const labels = decisionInputLabels();
    for (let i = 0; i < DEC.size; i++) {
      if (x[i] === 0) continue;
      const k = i * V + pet.action;
      const amount = x[i] * (decision.excFast[k] - decision.inhFast[k]);
      if (Math.abs(amount) >= 0.05) why.push({ label: describeInput(labels[i]), amount });
    }
    why.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
    why.length = Math.min(why.length, 3);
  }

  const credit: { label: string; share: number }[] = [];
  for (let c = 0; c < CLASSES.length; c++) {
    for (let v = 0; v < V; v++) {
      const share = decision.responsible[(DEC.see + c) * V + v];
      if (share >= 0.08) credit.push({ label: `${VERBS[v]} ${CLASSES[c]}`, share });
    }
  }
  credit.sort((a, b) => b.share - a.share);
  credit.length = Math.min(credit.length, 3);

  const words: ThinkingWord[] = s.lang.words.map((w) => {
    const m = meaningOf(w);
    let other: { name: string; strength: number } | null = null;
    const consider = (name: string, strength: number, isMain: boolean): void => {
      if (isMain || strength < 0.1) return;
      if (!other || strength > other.strength) other = { name, strength };
    };
    w.noun.forEach((a, c) => consider(CLASSES[c], a, m?.kind === 'noun' && m.index === c));
    w.verb.forEach((a, v) => consider(VERBS[v], a, m?.kind === 'verb' && m.index === v));
    w.who.forEach((a, p) => consider('itself', a, m?.kind === 'who' && m.index === p));
    return {
      text: w.text,
      known: w.known,
      strength: m?.strength ?? 0,
      timesHeard: w.timesHeard,
      meaning: m ? { kind: m.kind, name: meaningName(m) } : null,
      otherGuess: other,
    };
  });
  words.sort((a, b) => b.strength - a.strength);

  return {
    seconds: s.tick / TICK_HZ,
    drives: DRIVES.map((name, d) => ({ name, level: s.chem.drives[d] })),
    reward: s.chem.reward,
    punishment: s.chem.punishment,
    health: s.chem.health,
    ill: s.pet.ill,
    lookingAt: pet.attention >= 0 ? (CLASSES[pet.attention] as ClassName) : null,
    doing: VERBS[pet.action] as VerbName,
    phase: pet.phase,
    attention: CLASSES.map((name, c) => ({
      name,
      score: s.brain.attentionScores[c],
      visible: s.brain.attentionScores[c] > HIDDEN_SCORE,
      chosen: c === pet.attention,
    })),
    actions: VERBS.map((name, v) => ({ name, score: s.brain.actionScores[v], chosen: v === pet.action })),
    why,
    credit,
    words,
    guessing: isGuessing(s) ? s.lang.pending.texts[0] : null,
    unsureOf: s.lang.pending.texts.length > 0 && s.tick <= s.lang.pending.until ? s.lang.pending.texts[0] : null,
  };
}
