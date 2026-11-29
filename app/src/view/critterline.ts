// The critter section (SC): folded, it is one line, the name, the action as an icon and a picture of what it is looking at;
// a notable moment (a word learned, a cry, a fall, a death) takes the line for a few seconds and then it goes back. Open, it
// has the critter's own age, what moved it, the Aa switch, the recent log as picture rows, how much the two like each other,
// its urge to teach the other (C3c), the other's faces it can read (C3a), and how it chose. English shows only while Aa is on.

import type { ClassName, Critter, Face, SimState, Thinking } from '../core/index.ts';
import { CONTENT, DRIVES, FEELINGS, FEELING_FACE, facesKnown, urgeOf } from '../core/index.ts';
import { fmtLevel } from './feelmath.ts';
import type { HintItem } from './hints.ts';
import { DOING } from './hints.ts';
import { iconEl } from './icons.ts';
import { inputItems } from './inputparts.ts';
import type { LogRow } from './logmap.ts';
import { make, picEl, putIcons, putItems } from './parts.ts';
import { classRef, critterRef } from './picref.ts';
import { critterSig } from './pictures.ts';
import { englishOn } from './aa.ts';
import { drawPuppet, drawStateMark } from './puppet.ts';
import type { PuppetState } from './puppet.ts';

export const LOG_ROWS = 7;
/** How long a notable moment holds the closed line. */
export const NOTABLE_MS = 4000;

export function clock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** A score as the page prints it: ".48", "−.12". */
export function fmtScore(v: number): string {
  return v < 0 && v <= -0.005 ? `−${fmtLevel(-v)}` : fmtLevel(v);
}

/** The picture or mark for a class of thing that a critter looks at. */
export function classItem(cls: ClassName, other: Critter | undefined): HintItem | null {
  if (cls === 'hand') return { icon: 'hand' };
  if (cls === 'critter') return other ? { pic: critterRef(other.id, critterSig(other)) } : null;
  const ref = classRef(cls);
  return ref ? { pic: ref } : null;
}

interface Stored {
  row: LogRow;
  at: number;
}

/** The face of the feeling it reads a face as: its mark in the corner (C3a). */
function readAs(reading: number): PuppetState {
  const face: Face = reading === CONTENT ? 'content' : FEELING_FACE[DRIVES[reading]];
  return face;
}

export class CritterUI {
  private readonly rows: Stored[] = [];
  private logKey = '';
  private takenUntil = 0;
  private taken: LogRow | null = null;
  private lineKey = '';
  private bodyKey = '';
  private facesKey = '';
  private urgeKey = '';
  private showAll = false;

  constructor() {
    document.getElementById('ageic')?.append(iconEl('clock', 22));
    document.getElementById('showall')?.addEventListener('click', () => {
      this.showAll = !this.showAll;
      document.getElementById('showall')!.textContent = this.showAll ? 'Show fewer' : 'Show all';
      this.bodyKey = '';
    });
  }

  /** A row is told: it goes in the log, and a notable one about the critter on show takes the line. */
  add(row: LogRow, at: number, selectedId: number, now: number): void {
    this.rows.unshift({ row, at });
    this.rows.length = Math.min(this.rows.length, LOG_ROWS);
    this.logKey = '';
    if (row.notable && (row.who === null || row.who === selectedId)) {
      this.taken = row;
      this.takenUntil = now + NOTABLE_MS;
      this.lineKey = '';
    }
  }

  clearRows(): void {
    this.rows.length = 0;
    this.logKey = '';
    this.taken = null;
    this.lineKey = '';
  }

  /** Aa changed: draw again. */
  refresh(): void {
    this.logKey = '';
    this.lineKey = '';
    this.bodyKey = '';
    this.facesKey = '';
    this.urgeKey = '';
  }

  update(s: SimState, t: Thinking, me: Critter, name: string, now: number, pairs: { a: Critter; b: Critter; value: number }[]): void {
    const other = s.critters.find((c) => c !== me && !c.pet.dead);
    if (this.taken && now > this.takenUntil) {
      this.taken = null;
      this.lineKey = '';
    }
    this.drawLine(s, t, me, name, other);
    this.drawLog(s);
    this.drawBody(s, t, other, pairs);
    this.drawUrge(s, me, other);
    this.drawFaces(me, other);
  }

  /**
   * C3c: its urge to teach the other, under the liking: its portrait, the speech mark, the other's portrait, then a track
   * from 0 to 1 with a mark at the middle, where the urge stops (Rob, 11/28: never past the middle), and the number. It is
   * no bar among the feelings. Empty, the track is an outline with nothing in it; the fill is as long as the number.
   * Hidden while there is no other critter.
   */
  private drawUrge(s: SimState, me: Critter, other: Critter | undefined): void {
    const urge = urgeOf(me);
    const key = `${me.id}|${other?.id}|${urge.toFixed(2)}|${englishOn()}`;
    if (key === this.urgeKey) return;
    this.urgeKey = key;
    let row = document.getElementById('urge');
    if (!row) {
      const aff = document.getElementById('affinity');
      if (!aff) return;
      row = make('div', 'arow');
      row.id = 'urge';
      row.style.cssText = 'border-top:1.5px solid var(--soft, #e6dccd)';
      aff.after(row);
    }
    row.hidden = !other;
    row.textContent = '';
    if (!other) return;
    const a = picEl(s, critterRef(me.id, critterSig(me)));
    const b = picEl(s, critterRef(other.id, critterSig(other)));
    const bar = make('b', 'abar');
    bar.style.position = 'relative';
    const fill = make('i');
    fill.style.width = `${Math.max(0, Math.min(1, urge)) * 100}%`;
    const mid = make('s');
    mid.style.cssText = 'position:absolute;left:50%;top:0;bottom:0;width:0;border-left:2px solid var(--ink2, #6b6157)';
    bar.append(fill, mid);
    const label = `Its urge to teach the other: ${fmtLevel(urge)} of 1 (it stops at ${fmtLevel(me.genome.social.urgeCap)})`;
    bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label', label);
    row.title = label;
    if (a) row.append(a);
    row.append(iconEl('say', 16));
    if (b) row.append(b);
    row.append(bar, make('em', '', fmtLevel(urge)));
    if (englishOn()) row.append(make('span', 'en', 'urge to teach'));
  }

  /**
   * C3a: the other's faces it has seen, in a row under the liking, drawn by the game's own puppet in the other's look.
   * One it can't read yet is faint, with no ring; one it reads is full strength in a dark ring, with the mark of the
   * feeling it reads it as at its corner (lightness and an outline, never colour). Hidden while there is no other critter.
   */
  private drawFaces(me: Critter, other: Critter | undefined): void {
    const known = facesKnown(me);
    const key = `${me.id}|${other?.id}|${known.map((k) => `${k.face}${k.reads}`).join()}|${englishOn()}`;
    if (key === this.facesKey) return;
    this.facesKey = key;
    let row = document.getElementById('faces');
    if (!row) {
      const aff = document.getElementById('affinity');
      if (!aff) return;
      row = make('div', 'facesrow');
      row.id = 'faces';
      row.setAttribute('aria-label', 'The faces it can read');
      row.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:6px;border-top:1.5px solid var(--soft, #e6dccd);padding:6px 0 4px';
      (document.getElementById('urge') ?? aff).after(row);
    }
    row.hidden = known.length === 0 || !other;
    row.textContent = '';
    const look = (other ?? me).genome.look;
    const ratio = Math.min(2, globalThis.devicePixelRatio || 1);
    for (const { face, reads } of known) {
      const box = make('span', 'face');
      const read = reads >= 0;
      const feeling = read ? (reads === CONTENT ? 'content' : FEELINGS[DRIVES[reads]]) : '';
      box.style.cssText = `display:inline-flex;flex-direction:column;align-items:center;font-size:11px;line-height:1.1`;
      const c = document.createElement('canvas');
      const size = 40;
      c.width = size * ratio;
      c.height = size * ratio;
      c.style.cssText = `width:${size}px;height:${size}px;border-radius:50%;box-sizing:border-box;${read ? 'opacity:1;border:2.5px solid var(--ink, #2f2a25)' : 'opacity:0.3;border:2.5px solid transparent'}`;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.scale(ratio, ratio);
        drawPuppet(ctx, look, { state: face, time: 0.4, facing: 1 }, size / 2, size - 5, 0.27);
        if (read) {
          ctx.beginPath();
          ctx.arc(size - 9, 9, 8, 0, Math.PI * 2);
          ctx.fillStyle = '#fffaf0';
          ctx.fill();
          drawStateMark(ctx, readAs(reads), size - 9, 9, 13, 0);
        }
      }
      c.setAttribute('role', 'img');
      c.setAttribute('aria-label', read ? `${face}: it reads this as ${feeling}` : `${face}: not read yet`);
      c.title = c.getAttribute('aria-label')!;
      box.append(c);
      if (englishOn()) box.append(make('span', 'en', read ? feeling : '?'));
      row.append(box);
    }
  }

  private drawLine(s: SimState, t: Thinking, me: Critter, name: string, other: Critter | undefined): void {
    const row = this.taken;
    const doing = t.dead ? 'gone' : t.asleepFor !== null ? 'sleep' : t.doing;
    const key = `${name}|${row ? row.key + row.word + row.pics.length : `${doing}|${t.lookingAt}|${other?.id}`}|${englishOn()}|${me.id}`;
    if (key === this.lineKey) return;
    this.lineKey = key;
    document.getElementById('cname')!.textContent = name;
    const parts = document.getElementById('cparts')!;
    parts.textContent = '';
    const en = document.getElementById('cen')!;
    if (row) {
      putIcons(parts, row.icons.length ? row.icons : [], 26);
      if (row.word) parts.append(make('span', 'pw', row.word));
      if (row.feel) parts.append(make('span', 'pw', row.feel));
      for (const ref of row.pics) {
        const img = picEl(s, ref);
        if (img) parts.append(img);
      }
      if (row.notice) parts.append(make('span', 'pw', row.notice));
      en.textContent = row.english;
      return;
    }
    if (t.dead) parts.append(iconEl('gone', 26));
    else {
      parts.append(iconEl(doing === 'gone' ? 'gone' : (doing as never), 26));
      const item = t.lookingAt ? classItem(t.lookingAt, other) : null;
      if (item) putItems(parts, s, [item], { pic: 36, icon: 26 });
    }
    en.textContent = t.dead ? 'gone' : `${DOING[doing] ?? doing}${t.lookingAt ? ` · the ${t.lookingAt}` : ''}`;
  }

  private drawLog(s: SimState): void {
    const key = `${englishOn()}|${this.rows.map((r) => r.at + r.row.key).join(',')}`;
    if (key === this.logKey) return;
    this.logKey = key;
    const log = document.getElementById('log')!;
    log.textContent = '';
    const two = s.critters.filter((c) => !c.pet.dead).length > 1;
    for (const { row, at } of this.rows) {
      const li = make('li', row.tone);
      li.append(make('span', 'tm', clock(at)));
      if (row.actor !== null && two) {
        const c = s.critters.find((x) => x.id === row.actor);
        if (c) {
          const img = picEl(s, critterRef(c.id, critterSig(c)), 'actor');
          if (img) li.append(img);
        }
      }
      putIcons(li, row.icons, 24);
      if (row.word) li.append(make('span', 'yw', row.word));
      if (row.feel) li.append(make('span', 'fl', row.feel));
      for (const ref of row.pics) {
        const img = picEl(s, ref);
        if (img) li.append(img);
      }
      if (row.notice) li.append(make('span', 'nt', row.notice));
      if (row.english && row.key !== 'notice') li.append(make('span', 'en', row.english));
      log.append(li);
    }
    if (this.rows.length === 0) log.append(make('li', 'empty', ''));
  }

  private drawBody(s: SimState, t: Thinking, other: Critter | undefined, pairs: { a: Critter; b: Critter; value: number }[]): void {
    document.getElementById('age')!.textContent = clock(t.age);
    // What moved it.
    const why = document.getElementById('why')!;
    const whyKey = JSON.stringify(t.why.map((w) => [w.raw, Math.round(w.amount * 100)]));
    const topAttention = [...t.attention].filter((a) => a.visible).sort((a, b) => b.score - a.score);
    const topActions = [...t.actions].filter((a) => a.score > -90).sort((a, b) => b.score - a.score);
    const credit = t.credit[0];
    const key = `${whyKey}|${this.showAll}|${topAttention.map((a) => a.name + a.score.toFixed(2) + a.chosen).join()}|${topActions.map((a) => a.name + a.score.toFixed(2) + a.chosen).join()}|${credit ? credit.verb + credit.cls : ''}|${pairs.map((p) => p.a.id + p.value.toFixed(2)).join()}|${other?.id}`;
    if (key === this.bodyKey) return;
    this.bodyKey = key;
    why.textContent = '';
    const otherRef = other ? { id: other.id, sig: critterSig(other) } : null;
    if (t.why.length === 0) why.append(iconEl('doubt', 20), make('span', 'en', 'no strong reason: it is just trying things'));
    for (const w of t.why.slice(0, 2)) {
      const wrap = make('span', 'whyparts');
      putItems(wrap, s, inputItems(w.raw, otherRef), { icon: 20, pic: 24, labelClass: 'wl' });
      wrap.append(make('span', 'en', w.label), make('b', '', `${w.amount >= 0 ? '+' : '−'}${fmtLevel(Math.abs(w.amount))}`));
      why.append(wrap);
    }
    // How much they like each other.
    const aff = document.getElementById('affinity')!;
    aff.hidden = pairs.length === 0;
    aff.textContent = '';
    for (const p of pairs) {
      const row = make('div', 'arow');
      const a = picEl(s, critterRef(p.a.id, critterSig(p.a)));
      const b = picEl(s, critterRef(p.b.id, critterSig(p.b)));
      const bar = make('b', 'abar');
      const fill = make('i');
      fill.style.width = `${Math.max(0, Math.min(1, p.value)) * 100}%`;
      bar.append(fill);
      bar.setAttribute('role', 'img');
      bar.setAttribute('aria-label', `Likes it ${p.value.toFixed(2)} of 1`);
      if (a) row.append(a);
      row.append(iconEl('heart', 16));
      if (b) row.append(b);
      row.append(bar, make('em', '', fmtLevel(p.value)));
      aff.append(row);
    }
    // How it chose.
    const att = document.getElementById('attention')!;
    const act = document.getElementById('actions-rows')!;
    att.textContent = '';
    act.textContent = '';
    const cut = this.showAll ? 99 : 3;
    for (const a of topAttention.slice(0, cut)) att.append(this.scoreRow(s, classItem(a.name, other), a.score, a.chosen, 'att', a.name));
    topActions.slice(0, cut).forEach((a, i) => {
      const r = this.scoreRow(s, { icon: a.name as never }, a.score, a.chosen, 'act', a.name);
      if (i === 0) r.classList.add('first');
      act.append(r);
    });
    // A pat or a scold now lands on:
    const land = document.getElementById('credit')!;
    land.textContent = '';
    const pat = make('span', 'patic');
    pat.append(iconEl('pat', 30));
    const scold = make('span', 'scoldic');
    scold.append(iconEl('scold', 30));
    land.append(pat, scold);
    if (credit) {
      land.append(iconEl('arrow', 20), iconEl(credit.verb as never, 24));
      const item = classItem(credit.cls, other);
      if (item) putItems(land, s, [item], { pic: 32 });
      land.append(make('span', 'en', `lands on ${credit.label}`));
    } else land.append(make('span', 'en', 'nothing recent'));
  }

  private scoreRow(s: SimState, item: HintItem | null, score: number, chosen: boolean, kind: string, english: string): HTMLElement {
    const row = make('div', `srow ${kind}${chosen ? ' chosen' : ''}`);
    row.append(make('span', 'mk', chosen ? '▶' : ''));
    if (item) putItems(row, s, [item], { pic: 32, icon: 24 });
    row.append(make('span', 'en', english));
    const bar = make('b', 'sbar');
    const fill = make('i');
    fill.style.width = `${Math.max(0, Math.min(1, score)) * 100}%`;
    bar.append(fill);
    row.append(bar, make('em', '', fmtScore(score)));
    return row;
  }
}
