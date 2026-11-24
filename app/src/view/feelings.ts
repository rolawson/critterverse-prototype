// The feelings, always on the first screen (SC): the life bar and its state word, the heat bar, and seven upright meters
// with the number above, an outlined empty track, a fill from the bottom, a dotted line where the game turns a feeling low,
// and the label under. A low feeling has a thick outline, orange, a "!" and bold type, so it does not rest on colour. Caution (CN)
// is a yield sign in the top of the sore or scared track (cautionmark.ts). Tap
// the block for long bars, with reward and punishment. Every fill is exactly as long as its number.

import { DRIVES, FEELINGS, TICK_HZ } from '../core/index.ts';
import type { Critter, SimState, Thinking } from '../core/index.ts';
import { RiseTracker, fillPercent, fmtLevel, minutesToWorst } from './feelmath.ts';
import { cautionMark, cautionSaid, cautionLook, setCautionMark } from './cautionmark.ts';
import { iconEl } from './icons.ts';
import { make } from './parts.ts';

interface Meter {
  root: HTMLElement;
  num: HTMLElement;
  fill: HTMLElement;
  line: HTMLElement;
  label: HTMLElement;
  mark: SVGElement;
}

interface LongRow {
  root: HTMLElement;
  name: HTMLElement;
  fill: HTMLElement;
  line: HTMLElement;
  num: HTMLElement;
  mark: SVGElement;
}

export class Feelings {
  private readonly meters: Meter[] = [];
  private readonly rows: LongRow[] = [];
  private readonly trackers = new Map<string, RiseTracker>();
  private openBars = false;
  private readonly root: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root;
    const meters = root.querySelector<HTMLElement>('#meters')!;
    const drives = root.querySelector<HTMLElement>('#drives')!;
    for (const d of DRIVES) {
      const label = make('span', 'ml', FEELINGS[d]);
      const num = make('span', 'mn');
      const t = make('span', 't');
      const fill = make('span', 'f');
      const line = make('span', 'l');
      // (CN: the Caution mark, inside the top of the track, centered, so the level still shows on both sides.)
      const mark = cautionMark();
      t.append(fill, line, mark);
      const m = make('div', 'm');
      m.append(num, t, label);
      meters.append(m);
      this.meters.push({ root: m, num, fill, line, label, mark });
      const name = make('span', 'hname', FEELINGS[d]);
      const tr = make('b', 'htr');
      const hf = make('i', 'hfill');
      const u = make('u');
      const longMark = cautionMark();
      tr.append(hf, u, longMark);
      const n = make('em');
      const row = make('div', 'hrow');
      row.append(name, tr, n);
      drives.append(row);
      this.rows.push({ root: row, name, fill: hf, line: u, num: n, mark: longMark });
    }
    const toggle = (): void => this.setOpen(!this.openBars);
    root.addEventListener('click', toggle);
    root.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle();
      }
    });
  }

  private setOpen(open: boolean): void {
    this.openBars = open;
    this.root.querySelector<HTMLElement>('#longbars')!.hidden = !open;
    this.root.setAttribute('aria-expanded', String(open));
  }

  /** Where each critter's feelings have been, so a rising one can say how long until its worst. Call with every panel update. */
  track(s: SimState): void {
    const t = s.tick / TICK_HZ;
    for (const c of s.critters) {
      if (c.pet.dead) continue;
      DRIVES.forEach((_, d) => {
        const key = `${c.id}.${d}`;
        let r = this.trackers.get(key);
        if (!r) this.trackers.set(key, (r = new RiseTracker()));
        r.push(t, c.chem.drives[d]);
      });
    }
  }

  /** Minutes until this critter's feeling is at its worst at the rate it is rising now, or null while it is not rising. */
  minutes(c: Critter, drive: number): number | null {
    const r = this.trackers.get(`${c.id}.${drive}`);
    return r ? minutesToWorst(c.chem.drives[drive], r.rate()) : null;
  }

  update(me: Critter, t: Thinking): void {
    const above = me.genome.low.above;
    // Life.
    const health = this.root.querySelector<HTMLElement>('#health')!;
    health.style.width = `${fillPercent(t.dead ? 0 : t.health)}%`;
    const lowLife = !t.dead && (t.health < 0.999 || t.ill || !!t.dying);
    health.classList.toggle('low', lowLife);
    const states = [...new Set(t.lows.map((l) => l.state))];
    const note = t.dead ? 'gone' : t.dying ? `${Math.ceil(t.dying.secondsLeft)} s left` : t.recovering ? 'recovering' : states.length ? states.join(', ') : 'well';
    const noteEl = this.root.querySelector<HTMLElement>('#healthnote')!;
    if (noteEl.textContent !== note) noteEl.textContent = note;
    noteEl.classList.toggle('low', lowLife || t.dead !== null);
    // Heat: too cold (blue, at the left), the comfortable band, too hot (orange, at the right), and where it is now.
    const h = t.temperature;
    this.root.querySelector<HTMLElement>('#tempcold')!.style.width = `${fillPercent(h.bandLow)}%`;
    this.root.querySelector<HTMLElement>('#temphot')!.style.width = `${fillPercent(1 - h.bandHigh)}%`;
    const band = this.root.querySelector<HTMLElement>('#tempband')!;
    band.style.left = `${fillPercent(h.bandLow)}%`;
    band.style.width = `${fillPercent(h.bandHigh - h.bandLow)}%`;
    this.root.querySelector<HTMLElement>('#tempmark')!.style.left = `${fillPercent(h.value)}%`;
    this.root.querySelector('#temptrack')!.setAttribute('aria-label', `Body heat ${h.value.toFixed(2)}, from 0 cold to 1 hot${h.trait ? `: ${h.trait}` : ''}`);
    // The seven.
    t.drives.forEach((d, i) => {
      const low = (me.pet.low?.[i] ?? 0) > 0;
      const text = fmtLevel(d.level) + (low ? ' !' : '');
      const look = cautionLook(t.dead ? null : t.caution, d.name);
      const m = this.meters[i];
      setCautionMark(m.mark, look);
      setCautionMark(this.rows[i].mark, look);
      m.root.classList.toggle('low', low);
      if (m.num.textContent !== text) m.num.textContent = text;
      m.fill.style.height = `${fillPercent(d.level)}%`;
      m.line.style.top = `${fillPercent(1 - above)}%`;
      m.root.setAttribute('aria-label', `${FEELINGS[d.name]} ${d.level.toFixed(2)}${low ? ', low' : ''}${look === 'none' ? '' : `, ${cautionSaid(t.caution)}`}`);
      const r = this.rows[i];
      r.root.classList.toggle('low', low);
      r.fill.style.width = `${fillPercent(d.level)}%`;
      r.line.style.left = `${fillPercent(above)}%`;
      if (r.num.textContent !== text) r.num.textContent = text;
    });
    // Reward and punishment: as long as their numbers.
    this.root.querySelector<HTMLElement>('#reward')!.style.width = `${fillPercent(t.reward)}%`;
    this.root.querySelector<HTMLElement>('#punish')!.style.width = `${fillPercent(t.punishment)}%`;
    this.root.querySelector('#rewardnum')!.textContent = fmtLevel(t.reward);
    this.root.querySelector('#punishnum')!.textContent = fmtLevel(t.punishment);
    // The note on body heat is words: only with Aa.
    const air = `the air here ${Math.min(1, h.air).toFixed(2)}${h.air > 1 ? '+' : ''}`;
    const tn = this.root.querySelector<HTMLElement>('#tempnote')!;
    const text = [h.trait ?? 'comfortable', air, h.fever ? `fever, about ${Math.ceil(h.fever.secLeft / Math.max(0.1, h.fever.pace))} s left` : ''].filter(Boolean).join(' · ');
    if (tn.textContent !== text) tn.textContent = text;
  }
}

/** The popover over a critter for one feeling: its name, a bar, its number, and a clock with minutes to its worst while it rises. */
export function feelPopContent(label: string, level: number, above: number, low: boolean, minutes: number | null, look: ReturnType<typeof cautionLook> = 'none', said = ''): DocumentFragment {
  const frag = document.createDocumentFragment();
  const head = make('div', 'fh');
  head.append(make('span', '', label), make('span', '', fmtLevel(level) + (low ? '!' : '')));
  const bar = make('b', 'htr');
  if (low) bar.style.borderWidth = '2.5px';
  const fill = make('i', 'hfill');
  fill.style.width = `${fillPercent(level)}%`;
  if (low) fill.style.background = 'var(--orange)';
  const u = make('u');
  u.style.left = `${fillPercent(above)}%`;
  bar.append(fill, u);
  if (look !== 'none') {
    const mark = cautionMark();
    setCautionMark(mark, look);
    bar.append(mark);
    bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label', said);
  }
  frag.append(head, bar);
  if (minutes !== null) {
    const clock = make('div', 'fclock');
    clock.setAttribute('aria-label', `At its worst in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`);
    clock.append(iconEl('clock', 17), make('span', '', `${minutes} min`));
    frag.append(clock);
  }
  return frag;
}
