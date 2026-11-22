// The "what it's thinking" panel. It only reads the Thinking summary from the core.

import type { MeaningKind, Thinking } from '../core/index.ts';

function el<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing element #${id}`);
  return found as T;
}

const FEELING: Record<string, string> = {
  hunger: 'hungry',
  tiredness: 'tired',
  boredom: 'bored',
  loneliness: 'lonely',
  distress: 'upset',
  pain: 'sore',
  fear: 'scared',
};

/**
 * What a word means, in plain terms: "the ball", "to push", "its name", "feeling hungry", "its cry when hurt".
 * A known noun or verb reads with its "the" / "to"; a guess drops them ("maybe ball or push?").
 */
export function describeMeaning(kind: MeaningKind, name: string, known: boolean): string {
  switch (kind) {
    case 'noun':
      // (C1a: 'critter' is the other one in the room.)
      if (name === 'critter') return 'the other critter';
      return known ? `the ${name}` : name;
    case 'verb':
      return known ? `to ${name}` : name;
    case 'who':
      return 'its name';
    case 'feel':
      return `feeling ${name}`;
    // (H1: how things are, and its own body: "hot" = hot things, or feeling hot.)
    case 'trait':
      return known ? `${name} things` : name;
    case 'body':
      return name;
    default:
      // (Pass 15: its word for a cry works a little like the button.)
      return known ? `its cry when ${name} (said, it works a little like ${name === 'hurt' ? 'Scold' : 'Pat'})` : `its cry when ${name}`;
  }
}

interface Row {
  root: HTMLElement;
  label: HTMLElement;
  fill: HTMLElement;
  num: HTMLElement | null;
}

function makeRow(parent: HTMLElement, withNumber: boolean): Row {
  const root = document.createElement('div');
  root.className = 'bar-row';
  const label = document.createElement('span');
  label.className = 'label';
  const track = document.createElement('span');
  track.className = 'track';
  const fill = document.createElement('i');
  fill.className = 'fill';
  track.append(fill);
  root.append(label, track);
  let num: HTMLElement | null = null;
  if (withNumber) {
    num = document.createElement('span');
    num.className = 'num';
    root.append(num);
  }
  parent.append(root);
  return { root, label, fill, num };
}

/** Keep a list of bar rows the same length as the data, reusing elements. */
function syncRows(parent: HTMLElement, rows: Row[], count: number, withNumber: boolean): void {
  while (rows.length < count) rows.push(makeRow(parent, withNumber));
  while (rows.length > count) rows.pop()!.root.remove();
}

export class Panel {
  private driveRows: Row[] = [];
  private attentionRows: Row[] = [];
  private actionRows: Row[] = [];
  private creditRows: Row[] = [];
  private wordsKey = 'not drawn yet';
  private readonly onForget: (word: string) => void;
  /** The forget × beside each word is a debugging tool (pass 15: fixing a wrong word is pat and scold now). */
  private readonly debugOn: () => boolean;

  constructor(onForget: (word: string) => void, debugOn: () => boolean = () => false) {
    this.onForget = onForget;
    this.debugOn = debugOn;
  }

  /** What the page calls a critter, by id, for "from Mo" in the word list (C1b, UI8). */
  private nameOf: (id: number) => string = (id) => `Critter ${id + 1}`;
  private affinityKey = '';

  /**
   * How much each critter likes the other, each way (C1b, UI7): one outlined bar a way, its length the number, with the
   * words for it. Hidden with one critter in the room.
   */
  setAffinity(rows: { label: string; value: number; words: string }[]): void {
    const box = el('affinity');
    box.hidden = rows.length === 0;
    const key = rows.map((r) => `${r.label}|${r.value.toFixed(2)}|${r.words}`).join(';');
    if (key === this.affinityKey) return;
    this.affinityKey = key;
    box.textContent = '';
    for (const r of rows) {
      const row = document.createElement('div');
      row.className = 'aff-row';
      const label = document.createElement('span');
      label.className = 'aff-label';
      label.textContent = r.label;
      const track = document.createElement('span');
      track.className = 'track';
      track.setAttribute('role', 'img');
      track.setAttribute('aria-label', `${r.label}: ${r.value.toFixed(2)} of 1, ${r.words}`);
      const fill = document.createElement('i');
      fill.className = 'fill pick';
      fill.style.width = `${Math.round(Math.max(0, Math.min(1, r.value)) * 100)}%`;
      track.append(fill);
      const num = document.createElement('span');
      num.className = 'aff-num';
      num.textContent = `${r.value.toFixed(2)} ${r.words}`;
      row.append(label, track, num);
      box.append(row);
    }
  }

  update(t: Thinking, nameOf?: (id: number) => string): void {
    if (nameOf) this.nameOf = nameOf;
    const mins = Math.floor(t.seconds / 60);
    const secs = Math.floor(t.seconds % 60);
    el('age').textContent = `· age ${mins}:${String(secs).padStart(2, '0')}`;

    el('looking').textContent = t.lookingAt === 'critter' ? 'the other critter' : t.lookingAt ? `the ${t.lookingAt}` : 'nothing yet';
    el('doing').textContent = t.phase === 'approach' ? `${t.doing} (walking over)` : t.doing;
    el('why').textContent = t.why.length
      ? t.why.map((w) => `${w.label} ${w.amount >= 0 ? '+' : '−'}${Math.abs(w.amount).toFixed(2)}`).join(', ')
      : 'no strong reason: it is just trying things';

    // Life: full until a feeling sits at its worst (twelfth pass). The note says which low states it is in.
    const health = el('health');
    health.style.width = `${Math.round((t.dead ? 0 : t.health) * 100)}%`;
    health.className = t.dead || t.dying ? 'fill bad' : t.ill ? 'fill' : 'fill good';
    const states = [...new Set(t.lows.map((l) => l.state))];
    el('healthnote').textContent = t.dead
      ? 'gone'
      : t.dying
        ? `${Math.ceil(t.dying.secondsLeft)} s left`
        : t.recovering
          ? 'recovering'
          : states.length
          ? states.join(', ')
          : 'well';

    const drives = el('drives');
    syncRows(drives, this.driveRows, t.drives.length, true);
    t.drives.forEach((d, i) => {
      const row = this.driveRows[i];
      row.label.textContent = FEELING[d.name] ?? d.name;
      row.fill.style.width = `${Math.round(d.level * 100)}%`;
      row.num!.textContent = d.level.toFixed(2);
    });
    el('reward').style.width = `${Math.min(100, Math.round(t.reward * 160))}%`;
    el('punish').style.width = `${Math.min(100, Math.round(t.punishment * 160))}%`;

    const credit = el('credit');
    if (t.credit.length === 0) {
      syncRows(credit, this.creditRows, 0, true);
      if (!credit.querySelector('.empty')) {
        const none = document.createElement('div');
        none.className = 'empty';
        none.textContent = 'nothing recent';
        credit.append(none);
      }
    } else {
      credit.querySelector('.empty')?.remove();
      syncRows(credit, this.creditRows, t.credit.length, true);
      t.credit.forEach((c, i) => {
        const row = this.creditRows[i];
        row.label.textContent = c.label;
        row.fill.className = i === 0 ? 'fill pick' : 'fill dim';
        row.fill.style.width = `${Math.round(Math.min(1, c.share * 2) * 100)}%`;
        row.num!.textContent = `${Math.round(Math.min(1, c.share * 2) * 100)}%`;
      });
    }

    this.temperature(t);

    this.scoreRows(el('attention'), this.attentionRows, t.attention.filter((a) => a.visible));
    // (An action it can't do right now, like dropping with nothing held, isn't shown.)
    this.scoreRows(el('actions'), this.actionRows, t.actions.filter((a) => a.score > -90));
    this.words(t);
    this.taught(t);
  }

  private taughtKey = 'not drawn yet';

  /**
   * How well it is taught (11/22): each word it knows, what it means and how sure it is, how fast it learned it against
   * the test critters; the words it has wrong or is unsure of; and how often lately it did what it was told. Printed
   * words and shapes, never colour alone.
   */
  private taught(t: Thinking): void {
    const r = t.teaching;
    const key = JSON.stringify(r);
    if (key === this.taughtKey) return;
    this.taughtKey = key;
    const kinds: [string, string, string][] = [
      ['noun', 'thing', 'things'],
      ['verb', 'action', 'actions'],
      ['who', 'name', 'names'],
      ['feel', 'feeling', 'feelings'],
      ['yelp', 'cry word', 'cry words'],
      ['trait', 'word for how things are', 'words for how things are'],
      ['body', 'word for how it feels', 'words for how it feels'],
    ];
    const parts = kinds
      .map(([k, one, many]) => {
        const n = r.words.filter((w) => w.kind === k).length;
        return n === 0 ? '' : k === 'who' ? 'its name' : `${n} ${n === 1 ? one : many}`;
      })
      .filter(Boolean);
    el('taughtsum').textContent = r.words.length
      ? `Knows ${r.words.length} word${r.words.length === 1 ? '' : 's'}: ${parts.join(', ')}. ` +
        (r.counted ? `Learned as fast as the test critters: ${r.asFast} of the ${r.counted} it was timed on.` : 'None was timed (learned before the report kept count).')
      : 'Knows no words yet.';

    // Did as told: an outlined bar, its fill the share; a printed tick where the test critters are.
    const share = r.obeyed.told ? r.obeyed.did / r.obeyed.told : 0;
    el('obeyfill').style.width = `${Math.round(share * 100)}%`;
    el('obeynorm').style.left = `${Math.round(r.obeyed.norm * 100)}%`;
    el('obeynum').textContent = r.obeyed.told ? `${r.obeyed.did} of ${r.obeyed.told}` : 'none yet';
    el('obeytrack').setAttribute('aria-label', r.obeyed.told ? `Did as told ${r.obeyed.did} of the last ${r.obeyed.told} times; test critters about ${Math.round(r.obeyed.norm * 100)}%` : 'Not told anything yet');
    el('obeynote').textContent = r.obeyed.told
      ? `${Math.round(share * 100)}% of the last ${r.obeyed.told} commands (the line: test critters, about ${Math.round(r.obeyed.norm * 100)}%). ${share >= r.obeyed.norm - 0.05 ? 'As good as them.' : 'Below them: say the word, and Pat the moment it does it.'}`
      : 'Say a word it knows for an action, and this counts whether it does it.';

    const MARK: Record<string, string> = { faster: '▲ faster', 'as fast': '= as fast', 'a little slower': '▽ a little slower', slower: '▼ slower', 'not counted': '· not timed' };
    const list = el('taughtwords');
    list.textContent = '';
    for (const w of r.words) {
      const li = document.createElement('li');
      const text = document.createElement('span');
      text.className = 'text';
      text.textContent = w.shown;
      const how = w.goes === null ? 'learned before the count' : w.kind === 'verb' ? `${w.sec} s of teaching, ${w.goes} ${w.goes === 1 ? 'say' : 'says'}` : `${w.goes} ${w.goes === 1 ? 'go' : 'goes'}`;
      const means = ` = ${describeMeaning(w.kind, w.name, true)}${w.alsoBody ? ', and feeling it' : ''} · sure ${w.sure.toFixed(2)} · ${how} · `;
      const pace = document.createElement('span');
      pace.className = 'pace';
      pace.textContent = MARK[w.pace] ?? w.pace;
      pace.title = `Test critters: ${w.norm}`;
      li.append(text, document.createTextNode(means), pace);
      list.append(li);
    }

    const WHY: Record<string, string> = { corrected: 'you corrected it: not sure now', torn: 'torn between two meanings', learning: 'still learning' };
    el('unsurehead').hidden = r.unsure.length === 0;
    const unsure = el('unsurewords');
    unsure.textContent = '';
    for (const w of r.unsure) {
      const li = document.createElement('li');
      const text = document.createElement('span');
      text.className = 'text';
      text.textContent = w.shown;
      const guess = w.guess ? `, maybe ${describeMeaning(w.guess.kind, w.guess.name, false)}` : ', no idea yet';
      li.append(text, document.createTextNode(` · ${WHY[w.why]}${guess} (sure ${w.sure.toFixed(2)}, heard ${w.timesHeard}×)`));
      unsure.append(li);
    }

    const seen = new Set(r.words.map((w) => w.kind));
    el('taughtnorms').textContent = seen.size
      ? `The test critters: ${[...seen].map((k) => r.words.find((w) => w.kind === k)!.norm).join('; ')}.`
      : '';
  }

  /**
   * Its body heat (H1, TE1): the marker on the bar where its temperature is, the blue cold end and the orange hot end as
   * wide as the room outside the comfortable band, and a line saying what it does now.
   */
  private temperature(t: Thinking): void {
    const h = t.temperature;
    const pct = (v: number): string => `${(Math.max(0, Math.min(1, v)) * 100).toFixed(1)}%`;
    el('tempmark').style.left = pct(h.value);
    el('tempcold').style.width = pct(h.bandLow);
    el('temphot').style.width = pct(1 - h.bandHigh);
    el('tempnum').textContent = h.value.toFixed(2);
    const where = h.trait ?? 'comfortable';
    el('temptrack').setAttribute('aria-label', `Body heat ${h.value.toFixed(2)}, from 0 cold to 1 hot: ${where}`);
    const air = `the air here ${Math.min(1, h.air).toFixed(2)}${h.air > 1 ? '+' : ''}`;
    // (H2b: a fever first, with how long it has left and what speeds it: rest, or a fire slowing it.)
    const fever = h.fever
      ? `fever, about ${Math.ceil(h.fever.secLeft / Math.max(0.1, h.fever.pace))} s left${h.fever.pace > 1.01 ? ' (resting helps)' : h.fever.pace < 0.99 ? ' (the heat here makes it last)' : ''}`
      : '';
    // (11/22: a cold body by a warm thing, or lying on the bed, warms up fast to the middle.)
    const warming = h.value < 0.5 && h.warming > 0.02 ? (h.onBed ? 'warming up under the bed\'s blanket' : 'a warm thing is warming it up') : '';
    if (!h.trait && !fever) {
      el('tempnote').textContent = [`${where} · ${air}`, warming].filter(Boolean).join(' · ');
      return;
    }
    const faster = h.climbs.filter((c) => c.times > 1.005).map((c) => `${FEELING[c.drive] ?? c.drive} ×${c.times.toFixed(2)}`);
    const slower = h.climbs.filter((c) => c.times < 0.995).map((c) => `${FEELING[c.drive] ?? c.drive} ×${c.times.toFixed(2)}`);
    const parts = [fever, `${where} · ${air}`, warming].filter(Boolean);
    if (faster.length) parts.push(`climbing faster: ${faster.join(', ')}`);
    if (slower.length) parts.push(`slower: ${slower.join(', ')}`);
    el('tempnote').textContent = parts.join(' · ');
  }

  private scoreRows(parent: HTMLElement, rows: Row[], items: { name: string; score: number; chosen: boolean }[]): void {
    syncRows(parent, rows, items.length, true);
    const scores = items.map((i) => i.score);
    const lo = Math.min(...scores, 0) - 0.05;
    const hi = Math.max(...scores, 0.5);
    items.forEach((item, i) => {
      const row = rows[i];
      row.root.className = item.chosen ? 'bar-row chosen' : 'bar-row';
      row.label.textContent = item.name;
      row.fill.className = item.chosen ? 'fill pick' : 'fill dim';
      row.fill.style.width = `${Math.round(((item.score - lo) / (hi - lo)) * 100)}%`;
      row.num!.textContent = item.score.toFixed(2);
    });
  }

  private words(t: Thinking): void {
    const known = t.words.filter((w) => w.known).length;
    el('wordcount').textContent = t.words.length ? `· ${known} known` : '';
    // Rebuild only when something visible changed.
    const debug = this.debugOn();
    const key = `${debug};${t.words
      .map((w) => `${w.shown}|${w.known}|${w.meaning?.name}|${w.strength.toFixed(2)}|${w.otherGuess?.name}|${w.inDoubt}|${w.from}|${w.both}|${w.alsoSense?.name}`)
      .join(';')}|${t.words.map((w) => (w.from === null ? '' : this.nameOf(w.from))).join(',')}`;
    if (key === this.wordsKey) return;
    this.wordsKey = key;

    const box = el('words');
    box.textContent = '';
    if (t.words.length === 0) {
      const none = document.createElement('div');
      none.className = 'empty';
      none.textContent = 'None yet. It was born knowing no words.';
      box.append(none);
      return;
    }
    for (const w of t.words) {
      const card = document.createElement('div');
      card.className = (w.known ? 'word known' : 'word') + (w.both ? ' both' : '');

      const line = document.createElement('div');
      const text = document.createElement('span');
      text.className = 'text';
      text.textContent = w.shown;
      const means = document.createElement('span');
      means.className = 'means';
      if (!w.meaning) means.textContent = ' · no idea yet';
      else if (w.inDoubt) {
        // Corrected (pass 15): it isn't sure, and asks when it hears it.
        const also = w.otherGuess ? ` or ${describeMeaning(w.otherGuess.kind, w.otherGuess.name, false)}` : '';
        means.textContent = ` · not sure now: ${describeMeaning(w.meaning.kind, w.meaning.name, false)}${also}?`;
      } else if (w.known) {
        // (H1, TR4: one word, two senses: "hot" = hot things, and feeling hot.)
        const also = w.alsoSense ? `, and ${describeMeaning(w.alsoSense.kind, w.alsoSense.name, true)}` : '';
        means.textContent = ` = ${describeMeaning(w.meaning.kind, w.meaning.name, true)}${also}`;
      }
      else {
        const also = w.otherGuess ? ` or ${describeMeaning(w.otherGuess.kind, w.otherGuess.name, false)}` : '';
        means.textContent = ` · maybe ${describeMeaning(w.meaning.kind, w.meaning.name, false)}${also}?`;
      }
      line.append(text, means);
      // Where it learned it, and (UI8) a mark on the words both critters know: a double border and a printed "both know".
      const origin = document.createElement('span');
      origin.className = 'origin';
      origin.textContent = ` · from ${w.from === null ? 'you' : this.nameOf(w.from)}`;
      line.append(origin);
      if (w.both) {
        const both = document.createElement('span');
        both.className = 'bothtag';
        both.textContent = ' ⇄ both know';
        line.append(both);
      }

      const forget = document.createElement('button');
      forget.type = 'button';
      forget.className = 'forget';
      forget.title = `Make it forget "${w.shown}" (a debugging tool: to fix a wrong word, scold it when it gets it wrong and pat it when it gets it right)`;
      forget.setAttribute('aria-label', `Forget ${w.shown}`);
      forget.textContent = '×';
      forget.hidden = !debug;
      forget.addEventListener('click', () => this.onForget(w.text));

      const track = document.createElement('span');
      track.className = 'track';
      const fill = document.createElement('i');
      fill.className = w.known ? 'fill good' : 'fill';
      fill.style.width = `${Math.round(w.strength * 100)}%`;
      track.append(fill);

      card.append(line, forget, track);
      box.append(card);
    }
  }
}
