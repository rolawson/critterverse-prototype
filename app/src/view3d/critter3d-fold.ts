// Parity (RR part 4): the critter's own fold, its words, how well it's taught, the hint, numbers for a thing, Aa.
// Built from the flat game's own modules (src/view/), which fill the same ids in 3d.html's #lane-critter as they do in
// index.html. The glue here is the flat game's (view/main.ts), cut to what the 3D page has: no critter card over the
// picture, no feeling popover (the 3D page draws no feeling mark to tap), no sounds (the 3D page has its own).

import './critter3d-fold.css';
import { KINDS, TICK_HZ, bodyCard, living, meaningOf, thingCard, wordsCard } from '../core/index.ts';
import type { Critter, KindName, SimEvent, SimState } from '../core/index.ts';
import type { Frame } from '../view/client.ts';
import { applyEnglish, englishOn, onEnglish } from '../view/aa.ts';
import { CritterUI, clock } from '../view/critterline.ts';
import { hint as buildHint, refillHint, unseenHint } from '../view/hints.ts';
import type { Hint } from '../view/hints.ts';
import { mapEvent, youSaid } from '../view/logmap.ts';
import type { LogCtx } from '../view/logmap.ts';
import { describeMeaning } from '../view/meaning.ts';
import { make, putItems } from '../view/parts.ts';
import { critterSig, lookOf } from '../view/pictures.ts';
import { selectedOf } from '../view/render/critter.ts';
import { WordsUI } from '../view/wordsui.ts';
import { critterFor, knownWordForKind, knownWordForVerb } from '../view/wordsfor.ts';
import type { Shell } from './shell3d.ts';

const el = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

// --- Who is who (flat main.ts, "Who is who") -----------------------------------------------------------------------

/** Its own name, as the player spelled it, once it knows one. */
function ownName(c: Critter): string | null {
  const w = c.lang.words.find((x) => x.known && meaningOf(x)?.kind === 'who');
  return w ? (w.spelling ?? w.text) : null;
}

function twoAlive(s: SimState | null): boolean {
  return !!s && living(s).length > 1;
}

/** "It" alone and unnamed, "Critter 1" or "Critter 2" with two alive, its own name once it has one. */
function nameOf(s: SimState, c: Critter, ever = false): string {
  return ownName(c) ?? (twoAlive(s) || (ever && s.critters.length > 1) ? `Critter ${c.id + 1}` : 'It');
}

// --- Switches remembered in this browser (the same keys as the flat game) -------------------------------------------

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

const NUMBERS_KEY = 'critters.numbers';
const DEBUG_KEY = 'critters.debug';

/** The panel is text and bars: five updates a second is plenty (as on the flat page). */
const PANEL_MS = 200;
/** A tap on a thing out of its sight: the hint says so for a few seconds. */
const UNSEEN_HINT_MS = 4000;
/** A tap on the empty soup bowl or urn: the hint says where to take it. */
const REFILL_HINT_MS = 7000;
/** Wide enough that the side panel is a column beside the game (three.css's own break). */
const narrowScreen = window.matchMedia('(max-width: 880px)');

export function mountCritterFold(shell: Shell): void {
  const writeFlag = (key: string, on: boolean): void => {
    if (shell.keepsNothing) return;
    try {
      localStorage.setItem(key, on ? '1' : '0');
    } catch {
      // Not remembered: fine.
    }
  };

  const critterUI = new CritterUI();
  const wordsUI = new WordsUI();
  const debugBox = el<HTMLInputElement>('debug');
  debugBox.checked = readFlag(DEBUG_KEY);
  debugBox.addEventListener('change', () => writeFlag(DEBUG_KEY, debugBox.checked));

  // The critter's fold starts open on a wide window, folded on a phone (as on the flat page).
  el<HTMLDetailsElement>('critter').open = !narrowScreen.matches;

  // --- The log -------------------------------------------------------------------------------------------------------

  const cryPull = new Map<string, number>();
  let lastTick = -1;

  function logCtx(s: SimState, youActed: boolean, squeaked: boolean, worn: boolean): LogCtx {
    const byId = (id: number | undefined): Critter | undefined => (typeof id === 'number' ? s.critters.find((c) => c.id === id) : undefined);
    return {
      two: twoAlive(s),
      selected: s.selected,
      nameOf: (id, ever) => {
        const c = byId(id);
        return c ? nameOf(s, c, ever) : 'It';
      },
      thingLook: (kind) => {
        const o = s.objects.find((x) => x.kind === kind);
        return o ? lookOf(o) : '';
      },
      wordForThing: (id, kind) => knownWordForKind(critterFor(s, id), kind),
      wordForVerb: (id, verb) => knownWordForVerb(critterFor(s, id), verb),
      sigOf: (id) => {
        const c = byId(id);
        return c ? critterSig(c) : '';
      },
      otherOf: (id) => s.critters.find((c) => c.id !== id && !c.pet.dead)?.id ?? null,
      meaning: describeMeaning,
      cryWornNow: () => worn,
      youActed,
      squeaked,
      tepidFrom: s.critters[0]?.genome.heat.bandLow ?? 1 / 3,
    };
  }

  function logEvents(s: SimState, events: SimEvent[], now: number): void {
    let squeaked = false;
    const youActed = events.some((x) => x.type === 'moved' || x.type === 'toggled');
    for (const e of events) {
      let worn = false;
      if (e.type === 'cryword') {
        const was = cryPull.get(e.word) ?? 1;
        cryPull.set(e.word, e.pull);
        worn = e.pull < 0.5 && was >= 0.5;
      } else if (e.type === 'unseen' && (typeof e.who !== 'number' || e.who === s.selected)) {
        unseenHintUntil = now + UNSEEN_HINT_MS;
        unseenKind = e.kind;
      }
      const row = mapEvent(e, logCtx(s, youActed, squeaked, worn));
      if (e.type === 'squeak') squeaked = true;
      if (row) critterUI.add(row, e.tick / TICK_HZ, s.selected, now);
    }
  }

  // What the player said goes in the log as "You: ...". The 3D page shows it in #yousaid (its talk part sets the text
  // each time), so the log watches that rather than reach into the talk part.
  const yousaid = document.getElementById('yousaid');
  if (yousaid) {
    new MutationObserver(() => {
      const text = (yousaid.textContent ?? '').replace(/^You:\s*/, '').trim();
      const s = shell.state();
      if (text && s) critterUI.add(youSaid(text), s.tick / TICK_HZ, s.selected, performance.now());
    }).observe(yousaid, { childList: true, characterData: true, subtree: true });
  }

  // --- The hint ------------------------------------------------------------------------------------------------------

  let unseenHintUntil = 0;
  let unseenKind: KindName = 'food';
  let refillNow: Hint | null = null;
  let refillHintUntil = 0;
  let lastHintKey = '';

  function hintForTapped(s: SimState, id: number): void {
    const o = s.objects.find((t) => t.id === id);
    refillNow = o?.kind === 'soup' && o.state === 'empty' ? refillHint('soup') : o?.kind === 'urn' && o.state === 'empty' ? refillHint('urn') : null;
    refillHintUntil = refillNow ? performance.now() + REFILL_HINT_MS : 0;
  }

  function showHint(h: Hint | null, s: SimState): void {
    const box = el('hint');
    const withText = !!h && (h.always || englishOn());
    if (h && h.seq.length === 0 && !withText) h = null;
    const key = h ? `${JSON.stringify(h.seq)}|${withText}|${withText ? h.text : ''}` : '';
    if (key === lastHintKey) return;
    lastHintKey = key;
    box.textContent = '';
    box.hidden = !h;
    if (!h) return;
    putItems(box, s, h.seq, {
      icon: 28,
      pic: 36,
      wordClass: 'hw',
      labelClass: 'hl',
      onSay: (text) => shell.say(text),
      onPress: (what) => {
        const now = shell.state();
        if (now?.critters.length) shell.client.send({ type: what, who: selectedOf(now).id });
      },
    });
    if (withText) {
      const text = make('span', 'htext');
      h.text.split('*').forEach((part, i) => {
        if (!part) return;
        if (i % 2 === 1) text.append(make('b', '', part));
        else text.append(part);
      });
      box.append(text);
    }
  }

  // --- Numbers for a thing -------------------------------------------------------------------------------------------

  const numbersButton = el<HTMLButtonElement>('numbers');
  let numbersOn = readFlag(NUMBERS_KEY);
  numbersButton.setAttribute('aria-pressed', String(numbersOn));
  /** The thing whose card is showing: the last one tapped, or else whatever the selected critter is looking at. */
  let cardKind: KindName | null = null;
  let cardKey = '';
  numbersButton.addEventListener('click', () => {
    numbersOn = !numbersOn;
    numbersButton.setAttribute('aria-pressed', String(numbersOn));
    cardKey = '';
    writeFlag(NUMBERS_KEY, numbersOn);
    updateCard(shell.state());
  });

  function updateCard(s: SimState | null): void {
    const box = el('card');
    box.hidden = !numbersOn || !s || s.critters.length === 0;
    if (box.hidden || !s) return;
    el('cardtime').textContent = `Game time ${clock(s.tick / TICK_HZ)}`;
    const sel = selectedOf(s);
    const looking = s.objects.find((o) => o.cls === sel.pet.attention && o.present)?.kind ?? null;
    const kind = cardKind ?? looking ?? 'food';
    if (!(KINDS as readonly string[]).includes(kind)) return;
    const card = thingCard(sel.genome, kind);
    const body = bodyCard(sel.genome);
    const words = wordsCard(sel.genome);
    const key = `${cardKind === null}|${card.title}|${card.lines.join('|')}|${body.lines.join('|')}|${words.lines.join('|')}`;
    if (key === cardKey) return;
    cardKey = key;
    el('cardtitle').textContent = cardKind ? card.title : `${card.title} (what it is looking at)`;
    const fill = (id: string, lines: string[]): void => {
      const list = el(id);
      list.textContent = '';
      for (const line of lines) {
        const li = document.createElement('li');
        li.textContent = line;
        list.append(li);
      }
    };
    fill('cardlines', card.lines);
    el('bodytitle').textContent = body.title;
    fill('bodylines', body.lines);
    el('wordstitle').textContent = words.title;
    fill('wordslines', words.lines);
  }

  shell.onTap((hit) => {
    if (hit.kind !== 'thing') return;
    const s = shell.state();
    if (!s) return;
    cardKind = s.objects.find((o) => o.id === hit.id)?.kind ?? cardKind;
    hintForTapped(s, hit.id);
    lastPanelAt = 0;
  });

  // --- Aa ------------------------------------------------------------------------------------------------------------

  applyEnglish();
  onEnglish(() => {
    critterUI.refresh();
    lastHintKey = '';
    lastPanelAt = 0;
  });

  // --- Frames --------------------------------------------------------------------------------------------------------

  let lastPanelAt = 0;
  let lastCount: number | null | undefined;

  shell.onFrame((frame: Frame) => {
    const s = frame.state;
    const now = performance.now();
    // A new game (Start over, a copy brought back to an earlier time): the old game's rows go.
    if (s.tick < lastTick) {
      critterUI.clearRows();
      cryPull.clear();
      cardKind = null;
    }
    lastTick = s.tick;
    logEvents(s, frame.events, now);
    if (now - lastPanelAt <= PANEL_MS || s.critters.length === 0) return;
    lastPanelAt = now;
    const me = selectedOf(s);
    const other = s.critters.find((c) => c !== me && !c.pet.dead);
    const pairs = other ? [{ a: me, b: other, value: me.social.affinity }, { a: other, b: me, value: other.social.affinity }] : [];
    critterUI.update(s, frame.thinking, me, ownName(me) ?? `Critter ${me.id + 1}`, now, pairs);
    wordsUI.update(s, frame.thinking, me, other, debugBox.checked, (word) => shell.client.send({ type: 'forget', word }));
    // The words it is sure of, on the More button (as the Words fold's count, without the unsure ones).
    const known = frame.thinking.words.filter((w) => w.known && !w.inDoubt && !!w.meaning).length;
    const count = known > 0 ? known : null;
    if (count !== lastCount) {
      lastCount = count;
      shell.setMoreCount(count);
    }
    updateCard(s);
    const hint =
      now < refillHintUntil && refillNow
        ? refillNow
        : now < unseenHintUntil
          ? unseenHint(unseenKind, s.objects.find((o) => o.kind === unseenKind)?.state ?? '')
          : buildHint(frame.thinking, { me: me.id, sig: critterSig(me) });
    showHint(hint, s);
  });
}
