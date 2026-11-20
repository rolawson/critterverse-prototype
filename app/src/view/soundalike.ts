// Mic word correction. The browser's speech recogniser spells one spoken word in several ways
// ("rolly", "rollie") and sometimes hears a different word altogether ("it" for "eat"). The pet
// stores words as plain strings, so each spelling would be a different word to it.
//
// These are pure functions: no DOM, and no link to the simulation.

/**
 * A deliberately narrow "same sound, different spelling" key. It folds one thing only: the ways an
 * ending "-y" sound gets written ("rolly", "rollie", "rolley", "rolli"). Everything else is left
 * alone, because merging two different words is far worse than missing a merge: the pet would be
 * told a word the player never said.
 */
export function soundKey(word: string): string {
  const s = String(word ?? '')
    .toLowerCase()
    .replace(/[^\p{L}]/gu, '');
  // The stem needs two letters and a vowel, so "pie", "key", "ski", "they" and "hi" are untouched.
  const tail = /(ie|ey|i)$/.exec(s);
  if (!tail) return s;
  const stem = s.slice(0, tail.index);
  if (stem.length < 2 || !/[aeiou]/.test(stem)) return s;
  return `${stem}y`;
}

/** Lower-case, split on spaces, and trim punctuation from the edges of each word. */
function tokens(text: string): string[] {
  return String(text ?? '')
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter((t) => t.length > 0);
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
export function pickHeard(alternatives: string[], knownWords: string[]): HeardPick {
  const alts = (Array.isArray(alternatives) ? alternatives : []).map(tokens);
  if (alts.length === 0) return { text: '', fixes: [], changed: false };
  const first = alts[0];

  const exact = new Set<string>();
  for (const k of Array.isArray(knownWords) ? knownWords : []) for (const t of tokens(k)) exact.add(t);
  if (exact.size === 0) return { text: first.join(' '), fixes: [], changed: false };

  // Sound key -> the different known words that share it.
  const byKey = new Map<string, Set<string>>();
  for (const w of exact) {
    const key = soundKey(w);
    if (!key) continue;
    const set = byKey.get(key) ?? new Set<string>();
    set.add(w);
    byKey.set(key, set);
  }

  /** The known word to use for a token: itself, its one sound-alike, or null. */
  const resolve = (token: string): string | null => {
    if (exact.has(token)) return token;
    const key = soundKey(token);
    const set = key ? byKey.get(key) : undefined;
    return set && set.size === 1 ? [...set][0] : null;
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
