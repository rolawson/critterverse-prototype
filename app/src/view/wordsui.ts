// The Words list and "How well it's taught" (SC). Words: a picture or an action's icon, the made-up word, the standard word
// beside it (muted: this is where the English belongs), a "?" on one it is not sure of, and the debug × to forget. Taught:
// one bar with the usual mark for how often it did as told, and a row for each word with four dots for how sure it is and a
// mark for how fast it was learned against the test critters. Nothing told apart by colour alone.

import type { Critter, MeaningKind, SimState, Thinking } from '../core/index.ts';
import { NORMS } from '../core/teaching.ts';
import { classItem } from './critterline.ts';
import { fillPercent, fmtLevel } from './feelmath.ts';
import type { HintItem } from './hints.ts';
import { make, putItems } from './parts.ts';
import { critterRef } from './picref.ts';
import { critterSig } from './pictures.ts';
import type { ClassName } from '../core/index.ts';

/** What a word means, as a picture or an icon (and a label, for a feeling). */
export function meaningItems(kind: MeaningKind | 'yelp', name: string, me: Critter, other: Critter | undefined): HintItem[] {
  if (kind === 'noun') {
    const item = classItem(name as ClassName, other);
    return item ? [item] : [];
  }
  if (kind === 'verb') return [{ icon: name as never }];
  if (kind === 'who') return [{ pic: critterRef(me.id, critterSig(me)) }];
  if (kind === 'feel') return [{ label: name }];
  // (BT, Rob 11/25: its word for the hurt cry is its scold word, and works as the Scold button does; shown as that button,
  // and its word for delight as the Pat button. Before, both showed as "a cry", and "no" read as its word for a hurt.)
  if (kind === 'yelp') return [{ icon: name === 'hurt' ? 'scold' : 'pat' }];
  return [];
}

/** What a word means, in the standard word (this is for Words, where English belongs). */
export function standardWord(kind: MeaningKind | 'yelp', name: string): string {
  if (kind === 'noun') return name === 'critter' ? 'the other critter' : name;
  if (kind === 'who') return 'its name';
  if (kind === 'yelp') return name === 'hurt' ? 'its scold word (like Scold)' : 'its praise word (like Pat)';
  return name;
}

/** Four dots for how sure: filled ones first. */
function dotsEl(filled: number): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', '72');
  svg.setAttribute('height', '16');
  svg.setAttribute('viewBox', '0 0 72 16');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `sure ${filled} of 4`);
  svg.classList.add('dots');
  for (let i = 0; i < 4; i++) {
    const c = document.createElementNS(ns, 'circle');
    c.setAttribute('cx', String(8 + i * 18));
    c.setAttribute('cy', '8');
    c.setAttribute('r', '6');
    c.setAttribute('stroke', '#2f2a25');
    c.setAttribute('stroke-width', '1.5');
    c.setAttribute('fill', i < filled ? '#2f2a25' : 'none');
    svg.append(c);
  }
  return svg;
}

const PACE_MARK: Record<string, string> = { faster: '▲', 'as fast': '=', 'a little slower': '▼', slower: '▼', 'not counted': '?' };

export class WordsUI {
  private wordsKey = '';
  private taughtKey = '';
  private open = new Set<string>();

  update(s: SimState, t: Thinking, me: Critter, other: Critter | undefined, debug: boolean, forget: (word: string) => void): void {
    this.words(s, t, me, other, debug, forget);
    this.taught(s, t, me, other);
  }

  private words(s: SimState, t: Thinking, me: Critter, other: Critter | undefined, debug: boolean, forget: (word: string) => void): void {
    const unsure = t.words.filter((w) => !w.known || w.inDoubt || !w.meaning);
    const known = t.words.length - unsure.length;
    const count = t.words.length ? (unsure.length ? `${known} · ${unsure.length} ?` : `${known}`) : '';
    const countEl = document.getElementById('wordcount')!;
    if (countEl.textContent !== count) countEl.textContent = count;
    const key = `${debug}|${critterSig(me)}|${other?.id}|${t.words.map((w) => `${w.shown}|${w.known}|${w.meaning?.name}|${w.meaning?.kind}|${w.otherGuess?.name}|${w.inDoubt}|${w.both}`).join(';')}`;
    if (key === this.wordsKey) return;
    this.wordsKey = key;
    const box = document.getElementById('words')!;
    box.textContent = '';
    if (t.words.length === 0) {
      box.append(make('div', 'empty', 'None yet'));
      return;
    }
    for (const w of t.words) {
      const row = make('div', 'w');
      const sure = w.known && !w.inDoubt && !!w.meaning;
      if (w.meaning) putItems(row, s, meaningItems(w.meaning.kind, w.meaning.name, me, other), { pic: 36, icon: 26 });
      row.append(make('b', '', sure ? w.shown : `${w.shown} ?`));
      const std: string[] = [];
      if (w.meaning) std.push(standardWord(w.meaning.kind, w.meaning.name));
      if (!sure && w.otherGuess) {
        std.push(`or ${standardWord(w.otherGuess.kind, w.otherGuess.name)}`);
      }
      if (w.alsoSense) std.push(`and ${standardWord(w.alsoSense.kind, w.alsoSense.name)}`);
      const stdEl = make('span', 'std', std.join(', ').replace(', or', ', or').replace(', and', ', and'));
      if (w.both) stdEl.textContent += ' ⇄';
      row.append(stdEl);
      if (!sure && w.otherGuess) putItems(row, s, meaningItems(w.otherGuess.kind, w.otherGuess.name, me, other), { pic: 36, icon: 26 });
      if (debug) {
        const x = make('button', 'forget', '×') as HTMLButtonElement;
        x.type = 'button';
        x.setAttribute('aria-label', `Forget ${w.shown}`);
        x.addEventListener('click', () => forget(w.text));
        row.append(x);
      }
      box.append(row);
    }
  }

  private taught(s: SimState, t: Thinking, me: Critter, other: Critter | undefined): void {
    const r = t.teaching;
    const count = r.obeyed.told ? `${r.obeyed.did} of ${r.obeyed.told}` : '–';
    const countEl = document.getElementById('taughtcount')!;
    if (countEl.textContent !== count) countEl.textContent = count;
    const key = JSON.stringify([r, critterSig(me), [...this.open]]);
    if (key === this.taughtKey) return;
    this.taughtKey = key;
    const share = r.obeyed.told ? r.obeyed.did / r.obeyed.told : 0;
    document.getElementById('obeyfill')!.style.width = `${fillPercent(share)}%`;
    document.getElementById('obeynorm')!.style.left = `${fillPercent(r.obeyed.norm)}%`;
    document.getElementById('obeymark')!.style.left = `${fillPercent(r.obeyed.norm)}%`;
    document.getElementById('obeytrack')!.setAttribute('aria-label', r.obeyed.told ? `Did as told ${r.obeyed.did} of the last ${r.obeyed.told} times; test critters about ${Math.round(r.obeyed.norm * 100)}%` : 'Not told anything yet');
    const list = document.getElementById('taughtwords')!;
    list.textContent = '';
    const rowFor = (id: string, kind: MeaningKind | 'yelp', name: string | null, shown: string, sure: number, mark: string, detail: string): void => {
      const btn = make('button', 'w btn') as HTMLButtonElement;
      btn.type = 'button';
      btn.setAttribute('aria-expanded', String(this.open.has(id)));
      if (name !== null) putItems(btn, s, meaningItems(kind, name, me, other), { pic: 36, icon: 26 });
      btn.append(make('b', '', shown), make('span', 'std', ''), dotsEl(Math.max(0, Math.min(4, Math.round(sure * 4)))), make('em', 'pace', mark));
      btn.addEventListener('click', () => {
        if (this.open.has(id)) this.open.delete(id);
        else this.open.add(id);
        this.taughtKey = '';
        this.taught(s, t, me, other);
      });
      list.append(btn);
      if (this.open.has(id)) list.append(make('div', 'wnums', detail));
    };
    for (const w of r.words) {
      const norm = NORMS[w.kind];
      const how = w.goes === null ? 'learned before the count' : w.kind === 'verb' ? `${w.sec} s of teaching` : `${w.goes} ${w.goes === 1 ? 'go' : 'goes'}`;
      const test = norm.sec !== undefined ? `${norm.sec} s` : `${norm.goes} ${norm.goes === 1 ? 'go' : 'goes'}`;
      rowFor(w.word, w.kind, w.name, w.shown, w.sure, PACE_MARK[w.pace] ?? '?', `sure ${fmtLevel(w.sure)} · ${how} · test critters ${test}`);
    }
    for (const w of r.unsure) {
      if (r.words.some((x) => x.word === w.word)) continue;
      rowFor(`u${w.word}`, w.guess?.kind ?? 'noun', w.guess?.name ?? null, w.shown, w.sure, '?', `sure ${fmtLevel(w.sure)} · heard ${w.timesHeard}×`);
    }
    if (r.words.length === 0 && r.unsure.length === 0) list.append(make('div', 'empty', 'None yet'));
  }
}
