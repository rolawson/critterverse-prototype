// The Sound fold's list of sounds heard lately (pass SQb; Rob, 11/28: "some of the sounds are annoying already. whats the
// best way to adjust them over time?", and "Shared, like the dial"). One row for each sound heard in the last five minutes,
// newest first, then any other sound that has a tweak: the thing's own picture, how many times it was heard, how quiet and
// how seldom it is now, and four buttons: quieter, less often, off, and back to as made. The rules are sound/tweaks.ts; where
// the set is kept is soundshare.ts. Both pages make the one call, `mountSoundTweaks`.
//
// Wordless unless Aa is on, as the tray: a picture, a count, a bar and a printed number, and drawings on the buttons. Off is
// shown by the tray's thick outline and a dot, and the row's picture dims too: never colour alone.

import './soundfold.css';
import type { SimState } from '../core/index.ts';
import type { KindName } from '../core/index.ts';
import { CATALOG, soundDef } from '../sound/catalog.ts';
import type { GameSound, Group, HeardSound, Switches } from '../sound/game.ts';
import { OBJECTS_ONLY, dropOf } from '../sound/game.ts';
import type { Tweak, Tweaks } from '../sound/tweaks.ts';
import { GAP_STEPS, LOUD_STEPS, lessOften, quieter, toggleOff } from '../sound/tweaks.ts';
import { englishOn, onEnglish } from './aa.ts';
import { iconSvg } from './icons.ts';
import { thingPicture } from './pictures.ts';
import type { SharedTweaks, SoundStore } from './soundshare.ts';
import { SOUND_WHERE, readLocalTweaks, saveLocalTweaks, startSharedTweaks } from './soundshare.ts';

/** What a button does to a sound. */
export type TweakAct = 'quieter' | 'lessOften' | 'off' | 'asMade';

/** The sounds heard in this window (seconds) are listed: five minutes. */
export const HEARD_SEC = 300;
/** While the fold is open the list is drawn again this often (ms). */
const REFRESH_MS = 2000;

/**
 * The player's next set after a tap on one sound. `base` is the set that plays now (the player's, or the game's own before
 * they ever chose), so the first set starts from the game's own and nothing else changes. `current` is how the sound plays
 * now (`GameSound.effective`). A sound that comes out as made is left out of the set. A loop has no "less often".
 */
export function nextSet(base: Tweaks, id: string, act: TweakAct, current: Tweak = base[id] ?? {}): Tweaks {
  const next: Tweaks = { ...base };
  if (act === 'asMade') {
    delete next[id];
    return next;
  }
  if (act === 'lessOften' && soundDef(id)?.loop) return next;
  const t = act === 'quieter' ? quieter(current) : act === 'lessOften' ? lessOften(current) : toggleOff(current);
  if (Object.keys(t).length === 0) delete next[id];
  else next[id] = t;
  return next;
}

/** Which switch a sound is under, by its family on the board (the same split as the cues in sound/game.ts). */
function groupOf(family: string): Group {
  return family === 'critter' ? 'voices' : family === 'ambient' ? 'room' : 'things';
}
/** Held off while objects only (sound/game.ts): the critters' voices and the alert. */
function heldOff(family: string): boolean {
  return OBJECTS_ONLY && (family === 'critter' || family === 'alert');
}

/** The picture for a sound: a kind of thing in a look. */
export interface SoundPic {
  kind: KindName;
  look: string;
}

/**
 * The thing each sound is of, in the look it has while the sound plays; the first of them in the room is drawn. The landings
 * (`drop-*`) are found by what things are made of instead (`dropOf`). A sound with none (down the slide) gets a speaker.
 */
const PICS: Record<string, SoundPic[]> = {
  'squeak': [{ kind: 'doll', look: '' }],
  'jack-pop': [{ kind: 'jack', look: 'open' }],
  'jack-shut': [{ kind: 'jack', look: 'shut' }],
  'lamp-switch': [{ kind: 'lamp', look: 'on' }],
  'bread-give': [{ kind: 'breadbox', look: 'given' }],
  'icebox-switch': [{ kind: 'icebox', look: 'on' }],
  'torch-light': [{ kind: 'torch', look: 'lit' }, { kind: 'cauldron', look: 'lit' }],
  'bounce': [{ kind: 'trampoline', look: '' }, { kind: 'jack', look: 'open' }],
  'drink': [{ kind: 'urn', look: 'full' }],
  'fountain': [{ kind: 'fountain', look: '' }],
  'tune': [{ kind: 'jambox', look: 'playing' }],
  'fire': [{ kind: 'torch', look: 'lit' }, { kind: 'cauldron', look: 'lit' }],
  'cauldron': [{ kind: 'cauldron', look: 'lit' }],
  'fan-hum': [{ kind: 'fan', look: 'on' }],
  'icebox-hum': [{ kind: 'icebox', look: 'on' }],
};

type Thing = Pick<SimState['objects'][number], 'kind' | 'present' | 'state'>;

/** The picture for a sound in a room with these things, or null (a speaker is drawn). */
export function soundPic(id: string, things: readonly Thing[]): SoundPic | null {
  if (id.startsWith('drop-')) {
    // A thing of that material in the room: one that is out first (not on the plant or in the ice box).
    const made = things.filter((o) => o.kind !== 'critter' && o.kind !== 'hand' && dropOf(o.kind) === id);
    const o = made.find((t) => t.present) ?? made[0];
    return o ? { kind: o.kind, look: o.state ?? '' } : null;
  }
  for (const p of PICS[id] ?? []) if (things.some((o) => o.kind === p.kind)) return p;
  return null;
}

/** One row of the list. */
export interface SoundRow {
  id: string;
  /** The board's name for it (shown only with Aa, and in the buttons' spoken labels). */
  label: string;
  loop: boolean;
  /** Started in the last five minutes. */
  count: number;
  /** A loop playing now. */
  playing: boolean;
  /** How it plays now ({} = as made). */
  tweak: Tweak;
  pic: SoundPic | null;
}

/**
 * The rows. With no `kept` order (the fold has just opened): the sounds heard lately, newest first, then any other sound with
 * a tweak in `set`, in the board's order. With one (the fold is open; HQ, 11/29): the rows keep their places, each with what
 * it has now (a sound that has dropped out of the window stays, heard 0 times), and a sound new since the fold opened joins
 * at the bottom. A sound whose switch is off, or that is held off (the voices, the alert), is not listed: nothing in the row
 * would be heard.
 */
export function soundRows(heard: readonly HeardSound[], set: Tweaks, on: Switches, things: readonly Thing[], kept: readonly string[] = []): SoundRow[] {
  const out: SoundRow[] = [];
  const seen = new Set<string>();
  const now = new Map(heard.map((h) => [h.id, h]));
  const add = (id: string): void => {
    const def = soundDef(id);
    if (!def || seen.has(id)) return;
    seen.add(id);
    if (heldOff(def.family) || !on[groupOf(def.family)]) return;
    const h = now.get(id);
    out.push({ id, label: def.label, loop: def.loop, count: h?.count ?? 0, playing: h?.playing ?? false, tweak: { ...(set[id] ?? {}) }, pic: soundPic(id, things) });
  };
  for (const id of kept) add(id);
  for (const h of [...heard].sort((a, b) => b.last - a.last)) add(h.id);
  for (const def of CATALOG) if (set[def.id]) add(def.id);
  return out;
}

// --- Drawings for the buttons (soft, no ink outlines round them: the stroke is the drawing) ---------------------------

const SPEAKER = '<path d="M3 9v6h4l5 4V5L7 9z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>';
function svg(body: string, px = 24): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${px}" height="${px}" aria-hidden="true" focusable="false">${body}</svg>`;
}
const DRAW: Record<TweakAct, string> = {
  quieter: svg(`${SPEAKER}<path d="M15 12h6.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>`),
  lessOften: iconSvg('clock', 24),
  off: svg(`${SPEAKER}<path d="M15.5 9l5.5 6M21 9l-5.5 6" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>`),
  asMade: svg('<path d="M6 13.5a6.5 6.5 0 1 0 1.9-6.1" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M7.5 3.5v4.4h4.4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
};
const WORD: Record<TweakAct, string> = { quieter: 'Quieter', lessOften: 'Less often', off: 'Off', asMade: 'As made' };
const SPOKEN: Record<TweakAct, (label: string) => string> = {
  quieter: (l) => `${l}: quieter`,
  lessOften: (l) => `${l}: less often`,
  off: (l) => `${l}: off`,
  asMade: (l) => `${l}: back to as made`,
};

/** A share as a whole percent ("70%"). */
function pct(share: number): string {
  return `${Math.round(share * 100)}%`;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text !== undefined) n.textContent = text;
  return n;
}

/** localStorage, or nothing: in the Claude app even reaching it can throw. */
const safeStore: SoundStore = {
  getItem(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Not remembered: it holds until the page reloads.
    }
  },
  removeItem(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Nothing to do.
    }
  },
};

export interface SoundTweaksOptions {
  /** An empty element in the fold, after its switches. */
  host: HTMLElement;
  /** The fold: the list is drawn only while it is open. */
  fold: HTMLDetailsElement;
  sound: GameSound;
  /** The game now (for the pictures), or null before the first frame. */
  state: () => SimState | null;
}

/** The list of sounds heard lately, with its buttons, kept and shared (soundshare.ts). Call once per page. */
export function mountSoundTweaks(opts: SoundTweaksOptions): void {
  const { host, fold, sound, state } = opts;
  const store = safeStore;
  host.classList.add('sqfold');
  const list = el('ul', 'sqlist');
  const empty = el('p', 'sqempty');
  const where = el('p', 'sqwhere', SOUND_WHERE.none);
  host.append(list, empty, where);

  let shared: SharedTweaks | null = null;
  let drawn = '';

  /** The rows' places while the fold is open (empty: worked out afresh, newest first, at the next drawing). */
  let order: string[] = [];
  /** Each row drawn, and what it was drawn from, so a row is made again only when it changes, in its place. */
  const rowsDrawn = new Map<string, { li: HTMLLIElement; key: string }>();

  const render = (): void => {
    if (!fold.open) return;
    const s = state();
    const set = sound.chosen() ?? sound.baked();
    const rows = soundRows(sound.heard(HEARD_SEC), set, sound.switches(), s?.objects ?? [], order);
    for (const r of rows) if (!order.includes(r.id)) order.push(r.id);
    const words = englishOn();
    const kinds = s ? s.objects.map((o) => o.kind).join() : '';
    const key = JSON.stringify([rows, words, kinds]);
    if (key === drawn) return;
    drawn = key;
    // Keep the focus on the button it was on, across the redraw.
    const had = document.activeElement instanceof HTMLElement && list.contains(document.activeElement) ? document.activeElement : null;
    const focusId = had?.closest('li')?.dataset.id;
    const focusAct = had?.dataset.act;
    const wanted = new Set(rows.map((r) => r.id));
    for (const [id, d] of rowsDrawn) {
      if (wanted.has(id)) continue;
      d.li.remove();
      rowsDrawn.delete(id);
    }
    rows.forEach((r, i) => {
      const rowKey = JSON.stringify([r, words, kinds]);
      let d = rowsDrawn.get(r.id);
      if (!d || d.key !== rowKey) {
        const li = rowEl(r, s, words);
        if (d) d.li.replaceWith(li);
        d = { li, key: rowKey };
        rowsDrawn.set(r.id, d);
      }
      if (list.children[i] !== d.li) list.insertBefore(d.li, list.children[i] ?? null);
    });
    empty.replaceChildren();
    empty.removeAttribute('aria-label');
    empty.removeAttribute('role');
    empty.hidden = rows.length > 0;
    if (rows.length === 0) {
      if (words) empty.textContent = 'Nothing heard yet';
      else {
        empty.innerHTML = iconSvg('sound', 28);
        empty.setAttribute('role', 'img');
        empty.setAttribute('aria-label', 'Nothing heard yet');
      }
    }
    if (focusId && focusAct && !(document.activeElement instanceof HTMLElement && list.contains(document.activeElement))) {
      // (As made takes its own button away: the focus goes to the row's first button instead.)
      const row = list.querySelector<HTMLElement>(`li[data-id="${CSS.escape(focusId)}"]`);
      // (And a row that is gone, its switch turned off: the fold's own heading, not some other row.)
      (row?.querySelector<HTMLElement>(`button[data-act="${focusAct}"]`) ?? row?.querySelector<HTMLElement>('button') ?? fold.querySelector('summary'))?.focus();
    }
  };

  const tap = (id: string, act: TweakAct): void => {
    const base = sound.chosen() ?? sound.baked();
    const next = nextSet(base, id, act, sound.effective(id));
    const set = { tweaks: next, at: Date.now() };
    saveLocalTweaks(store, set);
    sound.setChosen(next);
    shared?.changed(set);
    drawn = '';
    render();
  };

  list.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]');
    const id = b?.closest('li')?.dataset.id;
    if (!b || !id || b.getAttribute('aria-disabled') === 'true') return;
    tap(id, b.dataset.act as TweakAct);
  });

  // Start: this browser's own set, then the shared one if it is newer (its `apply` runs only then).
  sound.setChosen(readLocalTweaks(store)?.tweaks ?? null);
  void startSharedTweaks({
    store,
    apply: (set) => {
      sound.setChosen(set.tweaks);
      drawn = '';
      render();
    },
    onKind: (kind) => {
      where.textContent = SOUND_WHERE[kind];
    },
  }).then((s) => {
    shared = s;
  });

  let timer = 0;
  const watch = (): void => {
    window.clearInterval(timer);
    timer = 0;
    // (Closed: the next opening lists them newest first again.)
    order = [];
    drawn = '';
    if (!fold.open) return;
    render();
    timer = window.setInterval(render, REFRESH_MS);
  };
  fold.addEventListener('toggle', watch);
  onEnglish(() => {
    drawn = '';
    render();
  });
  watch();
}

/** One row: picture, (name), count, state, buttons. */
function rowEl(r: SoundRow, s: SimState | null, words: boolean): HTMLLIElement {
  const li = el('li', 'sqrow');
  li.dataset.id = r.id;
  const off = r.tweak.off === true;
  li.classList.toggle('off', off);

  const pic = el('span', 'sqpic');
  const src = s && r.pic ? thingPicture(s, r.pic.kind, r.pic.look) : null;
  if (src) {
    const img = el('img');
    img.src = src;
    img.alt = '';
    pic.append(img);
  } else pic.innerHTML = iconSvg('sound', 26);
  li.append(pic);
  if (words) li.append(el('span', 'sqname', r.label));

  const count = el('span', 'sqcount');
  // (A loop has no count: it plays on, so how many times it started says nothing. HQ, 11/29.)
  if (r.loop) {
    if (r.playing) {
      count.innerHTML = iconSvg('music', 16);
      count.setAttribute('aria-label', 'playing now');
      count.setAttribute('role', 'img');
    }
  } else {
    count.textContent = `×${r.count}`;
    count.setAttribute('aria-label', `heard ${r.count} times in five minutes`);
  }
  // (The count over how quiet and how seldom, in one narrow column, so the four buttons fit beside it on a phone.)
  const info = el('span', 'sqinfo');
  const top = el('span', 'sqtop');
  top.append(count);
  info.append(top);

  const state = el('span', 'sqstate');
  const loud = r.tweak.loud ?? 1;
  if (loud < 1) {
    const bar = el('span', 'sqbar');
    const fill = el('span', 'sqfill');
    fill.style.width = `${loud * 100}%`;
    bar.append(fill);
    state.append(bar, el('span', 'sqpct', pct(loud)));
    state.setAttribute('aria-label', `${pct(loud)} as loud`);
  }
  if (r.tweak.gap) {
    const gap = el('span', 'sqgap', `${r.tweak.gap} s`);
    gap.setAttribute('aria-label', `at most once in ${r.tweak.gap} seconds`);
    top.append(gap);
  }
  if (state.childElementCount > 0) info.append(state);
  li.append(info);

  const btns = el('span', 'sqbtns');
  const acts: TweakAct[] = ['quieter'];
  if (!r.loop) acts.push('lessOften');
  acts.push('off');
  if (Object.keys(r.tweak).length > 0) acts.push('asMade');
  for (const act of acts) {
    const b = el('button', 'sqb');
    b.type = 'button';
    b.dataset.act = act;
    b.setAttribute('aria-label', SPOKEN[act](r.label));
    b.innerHTML = DRAW[act];
    if (words) b.append(el('span', 'sqword', WORD[act]));
    if (act === 'off') {
      b.setAttribute('aria-pressed', String(off));
      b.classList.toggle('on', off);
      const dot = el('i');
      dot.hidden = !off;
      b.append(dot);
    }
    // (At the quietest, or the longest gap, the button does nothing more: lighter, and said so.)
    const atEnd = (act === 'quieter' && loud <= LOUD_STEPS[LOUD_STEPS.length - 1]) || (act === 'lessOften' && (r.tweak.gap ?? 0) >= GAP_STEPS[GAP_STEPS.length - 1]);
    if (atEnd) b.setAttribute('aria-disabled', 'true');
    btns.append(b);
  }
  li.append(btns);
  return li;
}
