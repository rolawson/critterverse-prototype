// The naturalist's digest: turn the pet's raw event log into a timeline a person could read.
//
// Plain code, no language model, no randomness: the same events always give the same lines.
// It only reads SimEvents (the same ones the game's log panel gets), so it changes nothing in the pet
// and works the same on a scripted session and on a log exported from real play.
//
// Each timeline line is a "receipt": the field notes must quote these lines to back every claim,
// and checkReceipts() below confirms that each quote really is in the timeline.

import type { MeaningKind, SimEvent } from '../core/types.ts';

/** Same as TICK_HZ in the core. Kept as a plain number so this file needs nothing from the core at run time. */
export const TICKS_PER_SECOND = 10;

/** A stretch of the pet pottering about is cut into chunks no longer than this, so the timeline keeps its sense of time. */
const RUN_MAX_TICKS = 30 * TICKS_PER_SECOND;

export interface DigestLine {
  /** Tick the line starts at. */
  tick: number;
  /** The finished line, clock included: `[0:11.9] heard: ...`. */
  text: string;
}

export interface DigestCounts {
  events: number;
  decisions: number;
  wordsHeard: number;
  wordsLearned: number;
  pats: number;
  scolds: number;
  handFeeds: number;
  meals: number;
  ownMeals: number;
  timesIll: number;
  cries: number;
}

export interface Digest {
  /** Length of the session in seconds, to one decimal place. */
  seconds: number;
  lines: DigestLine[];
  /** A few plain sentences of totals, worked out from the events alone. */
  summary: string[];
  counts: DigestCounts;
}

/** A tick as minutes, seconds and tenths: 119 -> "0:11.9". */
export function clock(tick: number): string {
  const t = Math.max(0, Math.round(tick));
  const tenths = t % TICKS_PER_SECOND;
  const totalSec = Math.floor(t / TICKS_PER_SECOND);
  const sec = totalSec % 60;
  const min = Math.floor(totalSec / 60);
  return `${min}:${sec < 10 ? '0' : ''}${sec}.${tenths}`;
}

/** What a word means, in words: `the thing "food"`, `the action "eat"`, `its own name`. */
export function meaningPhrase(kind: MeaningKind, name: string): string {
  switch (kind) {
    case 'noun':
      return `the thing "${name}"`;
    case 'verb':
      return `the action "${name}"`;
    case 'who':
      return 'its own name';
    case 'feel':
      return `the feeling "${name}"`;
    case 'yelp':
      return `its "${name}" cry`;
    // (H1: a trait a thing shows, and its body feeling hot or cold.)
    case 'trait':
      return `things that are "${name}"`;
    case 'body':
      return `itself ${name}`;
  }
}

const PAT = 'a pat';
const SCOLDING = 'a scolding';

type Feeling = { tick: number; good: boolean; source: string; used: boolean };

interface Run {
  start: number;
  end: number;
  /** What it did, in the order it first did each thing, with how many times. */
  items: Map<string, number>;
}

/** Collapse the raw events into a readable timeline. Deterministic. */
export function digest(events: readonly SimEvent[]): Digest {
  const lines: DigestLine[] = [];
  const counts: DigestCounts = {
    events: events.length,
    decisions: 0,
    wordsHeard: 0,
    wordsLearned: 0,
    pats: 0,
    scolds: 0,
    handFeeds: 0,
    meals: 0,
    ownMeals: 0,
    timesIll: 0,
    cries: 0,
  };
  const heardWords = new Set<string>();
  const learned: string[] = [];
  let lastTick = 0;

  let run: Run | null = null;
  let doing: { verb: string; target: string } | null = null;
  /** The last "said" line, while repeats of it can still be folded in. */
  let saying: { index: number; tick: number; text: string; times: number; last: number } | null = null;
  /** Rewards and punishments waiting for the effect that caused them (same tick). */
  let feelings: Feeling[] = [];
  /** Events already written out by looking ahead (a pat that comes just after the word it confirmed). */
  const consumed = new Set<number>();

  const flushRun = (): void => {
    if (!run) return;
    const parts = [...run.items].map(([what, n]) => (n > 1 ? `${what} x${n}` : what));
    const span = run.end > run.start ? `${clock(run.start)} to ${clock(run.end)}` : clock(run.start);
    lines.push({ tick: run.start, text: `[${span}] it did: ${parts.join('; ')}` });
    run = null;
  };
  const flushFeelings = (): void => {
    for (const f of feelings) {
      if (f.used) continue;
      flushRun();
      lines.push({ tick: f.tick, text: `[${clock(f.tick)}] felt ${f.good ? 'good' : 'bad'}: ${f.source}` });
    }
    feelings = [];
  };
  /** A line that matters by itself. Ends the current stretch of pottering and any run of repeated sayings. */
  const note = (tick: number, text: string, keepSaying = false): number => {
    flushRun();
    if (!keepSaying) saying = null;
    lines.push({ tick, text: `[${clock(tick)}] ${text}` });
    return lines.length - 1;
  };
  const context = (): string => (doing ? ` (it was in the middle of: ${doing.verb}, at the ${doing.target})` : '');
  const pat = (tick: number): void => {
    counts.pats++;
    note(tick, `PAT from the player${context()}`);
  };

  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (consumed.has(i)) continue;
    if (e.tick > lastTick) lastTick = e.tick;
    // A feeling with no effect to pin it on, from an earlier tick, is written out by itself.
    if (feelings.length > 0 && feelings[0].tick !== e.tick) flushFeelings();

    switch (e.type) {
      case 'decided':
        counts.decisions++;
        doing = { verb: e.verb, target: e.target };
        break;

      case 'reward':
      case 'punishment': {
        const good = e.type === 'reward';
        if (good && e.source === PAT) pat(e.tick);
        else if (!good && e.source === SCOLDING) {
          counts.scolds++;
          note(e.tick, `SCOLDED by the player${context()}`);
        } else feelings.push({ tick: e.tick, good, source: e.source, used: false });
        break;
      }

      case 'effect': {
        const tags: string[] = [];
        for (const f of feelings) {
          if (f.used || f.tick !== e.tick) continue;
          if (f.source === e.note) tags.push(f.good ? 'liked it' : 'disliked it');
          else if (f.source === `${e.note}, for nothing`) tags.push('got little out of it');
          else continue;
          f.used = true;
        }
        const what = tags.length ? `${e.note} [${tags.join(', ')}]` : e.note;
        const untold = events[i + 1]?.type === 'selfcare' && events[i + 1].tick === e.tick;
        const meal = e.verb === 'eat' && e.target === 'food';
        if (meal) counts.meals++;
        if (untold) {
          consumed.add(i + 1);
          if (meal) {
            counts.ownMeals++;
            note(e.tick, `FED ITSELF without being told: ${what}`);
          } else note(e.tick, `saw to a need of its own without being told: ${what}`);
        } else if (meal) {
          note(e.tick, what);
        } else {
          if (run && e.tick - run.start > RUN_MAX_TICKS) flushRun();
          if (!run) run = { start: e.tick, end: e.tick, items: new Map() };
          run.end = e.tick;
          run.items.set(what, (run.items.get(what) ?? 0) + 1);
        }
        break;
      }

      case 'selfcare':
        // Normally folded into the effect just before it. Here only if the log was cut between the two.
        note(e.tick, `saw to a need of its own without being told: ${e.verb}, at the ${e.target}`);
        break;

      case 'heard': {
        const parts = e.words.map((w) => {
          heardWords.add(w.text);
          const m = w.meaning ? meaningPhrase(w.meaning.kind, w.meaning.name) : null;
          if (w.justLearned && m) return `"${w.text}" (this hearing settled it: ${m})`;
          if (w.known && m) return `"${w.text}" (knows it: ${m})`;
          if (m) return `"${w.text}" (not sure yet; best guess ${m}, strength ${w.strength.toFixed(2)})`;
          return `"${w.text}" (no idea yet)`;
        });
        note(e.tick, `heard: ${parts.join(' + ')}`);
        break;
      }

      case 'learned': {
        // The pat that confirms a word is logged just after the word it confirms. Show the pat first.
        for (let j = i + 1; j < events.length && events[j].tick === e.tick; j++) {
          const next = events[j];
          if (next.type === 'reward' && next.source === PAT && !consumed.has(j)) {
            consumed.add(j);
            pat(e.tick);
            break;
          }
        }
        counts.wordsLearned++;
        learned.push(`"${e.word}" = ${meaningPhrase(e.kind, e.name)} (at ${clock(e.tick)})`);
        note(e.tick, `LEARNED "${e.word}" = ${meaningPhrase(e.kind, e.name)}`);
        break;
      }

      case 'said':
        if (saying && saying.text === e.text) {
          saying.times++;
          saying.last = e.tick;
          lines[saying.index].text = `[${clock(saying.tick)}] said "${e.text}" (${saying.times} times, the last at ${clock(saying.last)})`;
        } else {
          const index = note(e.tick, `said "${e.text}"`);
          saying = { index, tick: e.tick, text: e.text, times: 1, last: e.tick };
        }
        break;

      case 'yelped':
        counts.cries++;
        note(e.tick, e.word ? `cried out with its own word "${e.word}" (${e.kind})` : `cried out (${e.kind})`, true);
        break;

      case 'health':
        if (e.ill) counts.timesIll++;
        note(e.tick, e.ill ? 'FELL ILL' : 'got well again', true);
        break;

      case 'handfed':
        counts.handFeeds++;
        note(e.tick, "took the food from the player's hand", true);
        break;
    }
  }
  flushFeelings();
  flushRun();
  counts.wordsHeard = heardWords.size;

  const seconds = lastTick / TICKS_PER_SECOND;
  const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
  const summary = [
    `Session length: ${clock(lastTick)} (${seconds.toFixed(1)} seconds), ${plural(counts.events, 'event')}, ${plural(counts.decisions, 'decision')} by the pet.`,
    `Words: ${plural(counts.wordsHeard, 'different word')} heard, ${counts.wordsLearned} learned${learned.length ? `: ${learned.join('; ')}` : ''}.`,
    `From the player: ${plural(counts.pats, 'pat')}, ${plural(counts.scolds, 'scolding')}, ${plural(counts.handFeeds, 'hand-feed')}.`,
    `Food and health: ${plural(counts.meals, 'meal')}, ${counts.ownMeals} of them without being told; fell ill ${plural(counts.timesIll, 'time')}; cried out ${plural(counts.cries, 'time')}.`,
  ];
  return { seconds, lines, summary, counts };
}

/** The digest as text: the totals, then the timeline, one line per receipt. */
export function formatDigest(d: Digest): string {
  return ['SUMMARY', ...d.summary.map((s) => `- ${s}`), '', 'TIMELINE', ...d.lines.map((l) => l.text)].join('\n');
}

const EVENT_TYPES = new Set(['heard', 'learned', 'said', 'yelped', 'decided', 'effect', 'health', 'handfed', 'selfcare', 'reward', 'punishment']);

/**
 * Read an event log from parsed JSON. Accepts a bare array of events or an object with an `events` array
 * (so an exported log can carry a seed or a note alongside). Throws a plain-language error if it is neither.
 */
export function parseEventLog(json: unknown): SimEvent[] {
  const list = Array.isArray(json) ? json : (json as { events?: unknown } | null)?.events;
  if (!Array.isArray(list)) throw new Error('Expected a JSON array of events, or an object with an "events" array.');
  list.forEach((e, i) => {
    const ok = e && typeof e === 'object' && typeof e.tick === 'number' && EVENT_TYPES.has(e.type);
    if (!ok) throw new Error(`Event ${i} is not a Critters event (it needs a known "type" and a numeric "tick").`);
  });
  return list as SimEvent[];
}

export interface ReceiptCheck {
  /** How many quoted lines the notes contain. */
  quoted: number;
  /** Quotes that are not in the timeline. An empty list means every receipt is real. */
  missing: string[];
  /**
   * Paragraphs of the notes that say something but have no quoted line in them or straight after them.
   * The "try next" section is left out: a suggestion is not a claim about the log.
   */
  unbacked: string[];
}

const squash = (s: string): string => s.replace(/\s+/g, ' ').trim();

/**
 * Check the field notes' receipts. Every line of the notes that starts with ">" must be a timeline line,
 * or a piece of one at least 12 characters long ("..." may stand for a part left out).
 */
export function checkReceipts(notes: string, d: Digest): ReceiptCheck {
  const timeline = d.lines.map((l) => squash(l.text));
  const result: ReceiptCheck = { quoted: 0, missing: [], unbacked: unbackedParagraphs(notes) };
  for (const raw of notes.split('\n')) {
    const m = /^\s*>\s?(.*)$/.exec(raw);
    if (!m) continue;
    let quote = squash(m[1].trim().replace(/^`+|`+$/g, ''));
    // A model often wraps the whole line in quotation marks. Take one pair off, but only around a clock time,
    // so a line that really ends in a quotation mark keeps it.
    const wrapped = /^["“]\[(.*)["”]$/.exec(quote);
    if (wrapped) quote = `[${wrapped[1]}`;
    if (!quote) continue;
    result.quoted++;
    const pieces = quote.split(/\.\.\.|…/).map(squash).filter(Boolean);
    const longEnough = pieces.some((p) => p.length >= 12);
    const found = longEnough && timeline.some((line) => pieces.every((p) => line.includes(p)));
    if (!found) result.missing.push(quote);
  }
  return result;
}

const isQuote = (line: string): boolean => /^\s*>/.test(line);

/** Paragraphs with no receipt in them or directly under them. Headings and the "try next" section are skipped. */
function unbackedParagraphs(notes: string): string[] {
  const blocks = notes
    .split(/\n\s*\n/)
    .map((b) => b.split('\n').filter((l) => l.trim() !== ''))
    .filter((b) => b.length > 0);
  const out: string[] = [];
  let suggestion = false;
  blocks.forEach((block, i) => {
    const heading = block.find((l) => /^\s*#/.test(l));
    if (heading) suggestion = /try next/i.test(heading);
    const prose = block.filter((l) => !isQuote(l) && !/^\s*#/.test(l) && !/^\s*-{3,}\s*$/.test(l));
    if (suggestion || prose.length === 0) return;
    const backedHere = block.some(isQuote);
    const backedNext = blocks[i + 1]?.every(isQuote) ?? false;
    if (!backedHere && !backedNext) out.push(squash(prose.join(' ')));
  });
  return out;
}
