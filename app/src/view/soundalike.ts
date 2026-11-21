// Mic word correction. The browser's speech recogniser spells one spoken word in several ways
// ("rolly", "rollie") and sometimes hears a different word altogether ("it" for "eat"). The pet
// stores words as plain strings, so each spelling would be a different word to it.
//
// These are pure functions: no DOM, and no link to the simulation.

/**
 * A deliberately narrow "same sound, different spelling" key. It folds only:
 *  - the ways an ending "-y" sound gets written ("rolly", "rollie", "rolley", "rolli");
 *  - a t between vowels sounding like d, count kept ("betty", "bettie", "beddie" all key as "beddy");
 *  - the ending schwa, "-a", "-ah", "-uh", "-er", "-ar" ("sleeper", "sleepah", "sleepuh" key as "sleepa"),
 *    for words of 4+ letters whose stem has 3+ letters and a vowel.
 * Doubled letters, vowels, b/p and "-ee" are left alone, because merging two different words is far
 * worse than missing a merge: the pet would be told a word the player never said.
 */
export function soundKey(word: string): string {
  let s = String(word ?? '')
    .toLowerCase()
    .replace(/[^\p{L}]/gu, '');
  // The stem needs two letters and a vowel, so "pie", "key", "ski", "they" and "hi" are untouched.
  const yTail = /(ie|ey|i)$/.exec(s);
  if (yTail) {
    const stem = s.slice(0, yTail.index);
    if (stem.length >= 2 && /[aeiou]/.test(stem)) s = `${stem}y`;
  }
  const aTail = /(ah|uh|er|ar|a)$/.exec(s);
  if (aTail && s.length >= 4) {
    const stem = s.slice(0, aTail.index);
    if (stem.length >= 3 && /[aeiou]/.test(stem)) s = `${stem}A`;
  }
  // Flapped t: a t (or tt) between vowels sounds like d. "A" is the schwa ending marked above.
  s = s.replace(/([aeiouy])(tt|t)(?=[aeiouyA])/g, (_m, v: string, t: string) => v + 'd'.repeat(t.length));
  return s.replace(/A$/, 'a');
}

/** Lower-case, split on spaces, and trim punctuation from the edges of each word. */
function tokens(text: string): string[] {
  return String(text ?? '')
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter((t) => t.length > 0);
}

/** A word the pet has met. A plain string counts as met once, not known. */
export interface MetWord {
  text: string;
  known?: boolean;
  timesHeard?: number;
}

export interface HeardFix {
  heard: string;
  used: string;
}

export interface HeardPick {
  /** The words to send, lower-cased with edge punctuation trimmed. */
  text: string;
  /** Spellings swapped for a word the pet knows. */
  fixes: HeardFix[];
  /** False when the recogniser's own best guess was kept as it was: the caller should send that untouched. */
  changed: boolean;
}

/**
 * Choose among the recogniser's guesses for one thing the player said (best first), and correct
 * spellings towards words the pet already knows.
 *
 * A later guess can only win if it has the same number of words as the first and fewer words the
 * pet does not know. So a word is never added or dropped, and an unknown word the player may be
 * teaching is only replaced when another guess swaps it for a word the pet knows.
 */
export function pickHeard(alternatives: string[], knownWords: Array<string | MetWord>): HeardPick {
  const alts = (Array.isArray(alternatives) ? alternatives : []).map(tokens);
  if (alts.length === 0) return { text: '', fixes: [], changed: false };
  const first = alts[0];

  // Every met token, with how well the pet knows it.
  const rank = new Map<string, { known: boolean; heard: number }>();
  for (const k of Array.isArray(knownWords) ? knownWords : []) {
    const w: MetWord = typeof k === 'string' ? { text: k } : (k ?? { text: '' });
    for (const t of tokens(w.text)) {
      const prev = rank.get(t);
      const known = Boolean(w.known) || (prev?.known ?? false);
      const heard = Math.max(w.timesHeard ?? 0, prev?.heard ?? 0);
      rank.set(t, { known, heard });
    }
  }
  const exact = new Set(rank.keys());
  if (exact.size === 0) return { text: first.join(' '), fixes: [], changed: false };

  // Sound key -> the one met word to use: the known one, else the most heard. A tie means no answer.
  const byKey = new Map<string, string[]>();
  for (const w of exact) {
    const key = soundKey(w);
    if (!key) continue;
    byKey.set(key, [...(byKey.get(key) ?? []), w]);
  }
  const score = (w: string): number => (rank.get(w)!.known ? 1e9 : 0) + rank.get(w)!.heard;
  const target = new Map<string, string>();
  for (const [key, list] of byKey) {
    const sorted = [...list].sort((a, b) => score(b) - score(a));
    if (sorted.length === 1 || score(sorted[0]) > score(sorted[1])) target.set(key, sorted[0]);
  }

  /** The met word to use for a token: itself, its one sound-alike, or null. */
  const resolve = (token: string): string | null => {
    if (exact.has(token)) return token;
    const key = soundKey(token);
    return (key && target.get(key)) || null;
  };
  const unknownIn = (toks: string[]): number => toks.reduce((n, t) => n + (resolve(t) === null ? 1 : 0), 0);

  let best = 0;
  let fewest = unknownIn(first);
  alts.forEach((toks, i) => {
    if (i === 0 || toks.length !== first.length) return;
    const unknown = unknownIn(toks);
    if (unknown < fewest) {
      best = i;
      fewest = unknown;
    }
  });

  const fixes: HeardFix[] = [];
  const out = alts[best].map((t) => {
    const used = resolve(t);
    if (used === null || used === t) return t;
    fixes.push({ heard: t, used });
    return used;
  });
  return { text: out.join(' '), fixes, changed: best !== 0 || fixes.length > 0 };
}
