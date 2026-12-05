// The two-critter screen mock (L1, UI1 to UI9). Two made-up critters, "Mo" and "Pip", in a strip of room, with the
// bar, the log, and three layouts for what each critter feels and thinks. Every number is fake and static.
//
// What to look for (the requirement ids are on the page too):
//  UI1  Tap a critter: it is selected until you tap the other. The tap also means "the next word is about you", once.
//  UI2  The selected critter has a ring at its feet and a solid name tag above it. No colour needed.
//  UI3  Pat and Scold show above the tapped critter for 6 seconds. The selection outlasts them.
//  UI4  The bar's Pat and Scold say who they are for ("Pat Mo").
//  UI5  Speech bubbles sit over the speaker, and every log line starts with who said it.
//  UI6  Three layouts: (a) one panel that follows the selection, (b) two columns, (c) a small card over each critter
//       plus the full panel for the selected one.
//  UI7  Affinity each way ("Mo -> Pip").
//  UI8  Each word list marks the words both know, and where each word came from.
//  UI9  "Add a critter" is off, and looks off, at two.

import { drawPuppet, type LookGenes, type PuppetState } from '../view/puppet.ts';
import { MO_LOOK, PIP_LOOK } from './genes.ts';

interface Ctx {
  painters: Set<(t: number) => void>;
  sizeCanvas: (canvas: HTMLCanvasElement, w: number, h: number) => CanvasRenderingContext2D;
  getTime: () => number;
  params: URLSearchParams;
}

type Feeling = 'hungry' | 'tired' | 'bored' | 'lonely' | 'upset' | 'sore' | 'scared';
const FEELINGS: Feeling[] = ['hungry', 'tired', 'bored', 'lonely', 'upset', 'sore', 'scared'];
/** The word for each feeling on the panel, as the game labels its drives. */
const FEELING_LABEL: Record<Feeling, string> = {
  hungry: 'hunger',
  tired: 'tiredness',
  bored: 'boredom',
  lonely: 'loneliness',
  upset: 'upset',
  sore: 'pain',
  scared: 'fear',
};

interface Word {
  w: string;
  /** Where it came from: the player, or the other critter's name. */
  from: string;
}

interface Mock {
  id: 'mo' | 'pip';
  name: string;
  look: LookGenes;
  x: number;
  facing: 1 | -1;
  feel: Record<Feeling, number>;
  doing: string;
  because: string;
  words: Word[];
  /** How much it likes the other one, 0 to 1. */
  affinity: number;
  said: { text: string; until: number } | null;
}

function makeMo(): Mock {
  return {
    id: 'mo',
    name: 'Mo',
    look: MO_LOOK,
    x: 0.3,
    facing: 1,
    feel: { hungry: 0.62, tired: 0.3, bored: 0.22, lonely: 0.1, upset: 0.08, sore: 0.04, scared: 0.14 },
    doing: 'looking at the ball',
    because: 'it is hungry and the ball is nearest',
    words: [
      { w: 'ball', from: 'you' },
      { w: 'candle', from: 'you' },
      { w: 'no', from: 'you' },
      { w: 'eat', from: 'you' },
      { w: 'pip', from: 'you' },
      { w: 'jump', from: 'Pip' },
    ],
    affinity: 0.42,
    said: null,
  };
}

function makePip(newborn = false): Mock {
  return {
    id: 'pip',
    name: 'Pip',
    look: PIP_LOOK,
    x: 0.7,
    facing: -1,
    feel: newborn
      ? { hungry: 0.35, tired: 0.2, bored: 0.2, lonely: 0.3, upset: 0.1, sore: 0.02, scared: 0.3 }
      : { hungry: 0.2, tired: 0.15, bored: 0.3, lonely: 0.41, upset: 0.12, sore: 0.08, scared: 0.48 },
    doing: newborn ? 'looking at Mo' : 'keeping away from the candle',
    because: newborn ? 'it has just arrived and knows no words' : 'it was scared by the candle a minute ago',
    words: newborn
      ? []
      : [
          { w: 'ball', from: 'Mo' },
          { w: 'candle', from: 'Mo' },
          { w: 'jump', from: 'you' },
          { w: 'mo', from: 'you' },
          { w: 'sleep', from: 'you' },
          { w: 'soup', from: 'you' },
        ],
    affinity: newborn ? 0.05 : 0.18,
    said: null,
  };
}

const esc = (s: string): string => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

function strongest(m: Mock): { f: Feeling; v: number } {
  let best: Feeling = 'hungry';
  for (const f of FEELINGS) if (m.feel[f] > m.feel[best]) best = f;
  return { f: best, v: m.feel[best] };
}

function stateOf(m: Mock): PuppetState {
  const s = strongest(m);
  return s.v < 0.3 ? 'content' : s.f;
}


export function mountScreen(root: HTMLElement, ctx: Ctx): void {
  let critters: Mock[] = [makeMo(), makePip()];
  let sel = 0;
  let layout: 'a' | 'b' | 'c' = (['a', 'b', 'c'].includes(ctx.params.get('layout') ?? '') ? ctx.params.get('layout') : 'c') as 'a' | 'b' | 'c';
  let about: { id: string; until: number } | null = null;
  let badge: { id: string; until: number } | null = null;
  const log: string[] = [];

  root.innerHTML = `
    <div id="scr" class="screen">
      <div class="toolbar">
        <div class="layoutsw" role="radiogroup" aria-label="Panel layout">
          <button type="button" data-layout="a" role="radio">a: one panel</button>
          <button type="button" data-layout="b" role="radio">b: two columns</button>
          <button type="button" data-layout="c" role="radio">c: cards over critters</button>
        </div>
        <button type="button" id="scr-add" class="add">Add a critter</button>
        <span id="scr-count" class="count"></span>
      </div>
      <p id="scr-layoutnote" class="note"></p>
      <div class="demo">
        <span class="muted">Mock room:</span>
        <label>starts with
          <select id="scr-start"><option value="2">two critters</option><option value="1">one critter</option></select>
        </label>
        <label>Mo feels <select id="scr-momood" class="moodsel"></select></label>
        <label>Pip feels <select id="scr-pipmood" class="moodsel"></select></label>
      </div>
      <div class="scrgrid">
        <div class="main">
          <div id="scr-room" class="room">
            <canvas id="scr-canvas" aria-label="A strip of room with two critters, Mo and Pip. Tap one to select it."></canvas>
          </div>
          <p id="scr-about" class="aboutchip" role="status" hidden></p>
          <form id="scr-talk" class="talkbar" autocomplete="off">
            <input id="scr-say" type="text" maxlength="40" placeholder="Type a word, press Enter" aria-label="Say something: type it and press Enter" autocapitalize="off" autocorrect="off" spellcheck="false" />
            <button type="button" id="scr-pat" class="pat"></button>
            <button type="button" id="scr-scold" class="scold"></button>
          </form>
          <ol id="scr-log" class="log" aria-label="What just happened"></ol>
        </div>
        <aside id="scr-panels" class="panels" aria-label="What each critter is feeling and thinking"></aside>
      </div>
    </div>`;

  const q = <T extends HTMLElement>(sel2: string): T => {
    const el = root.querySelector<T>(sel2);
    if (!el) throw new Error(`missing ${sel2}`);
    return el;
  };
  const scr = q('#scr');
  const room = q('#scr-room');
  const canvas = q<HTMLCanvasElement>('#scr-canvas');
  const panels = q('#scr-panels');
  const logEl = q('#scr-log');
  const aboutEl = q('#scr-about');
  const sayEl = q<HTMLInputElement>('#scr-say');
  const patBtn = q<HTMLButtonElement>('#scr-pat');
  const scoldBtn = q<HTMLButtonElement>('#scr-scold');
  const addBtn = q<HTMLButtonElement>('#scr-add');
  const countEl = q('#scr-count');

  // --- the room overlays, one set per critter ---
  interface Overlay {
    hit: HTMLButtonElement;
    ring: HTMLElement;
    tag: HTMLElement;
    badges: HTMLElement;
    bubble: HTMLElement;
    card: HTMLElement;
  }
  const overlays = new Map<string, Overlay>();

  function buildOverlays(): void {
    for (const o of overlays.values()) for (const el of Object.values(o)) (el as HTMLElement).remove();
    overlays.clear();
    for (const m of critters) {
      const hit = document.createElement('button');
      hit.type = 'button';
      hit.className = 'hit';
      hit.addEventListener('click', () => tap(m.id));
      const ring = document.createElement('span');
      ring.className = 'ring';
      ring.setAttribute('aria-hidden', 'true');
      const tag = document.createElement('span');
      tag.className = 'nametag';
      const badges = document.createElement('span');
      badges.className = 'badges';
      badges.hidden = true;
      const pat = document.createElement('button');
      pat.type = 'button';
      pat.className = 'pat';
      pat.textContent = 'Pat';
      pat.addEventListener('click', () => doPat(m.id));
      const scold = document.createElement('button');
      scold.type = 'button';
      scold.className = 'scold';
      scold.textContent = 'Scold';
      scold.addEventListener('click', () => doScold(m.id));
      badges.append(pat, scold);
      const bubble = document.createElement('span');
      bubble.className = 'bubble';
      bubble.hidden = true;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'minicard';
      card.addEventListener('click', () => tap(m.id));
      room.append(ring, hit, tag, badges, bubble, card);
      overlays.set(m.id, { hit, ring, tag, badges, bubble, card });
    }
  }

  // --- layout maths: where each critter and its overlays sit, in room pixels ---
  let roomW = 600;
  let ROOM_H = 420;
  let FLOOR_Y = 388;
  let scale = 0.9;
  let ctx2d: CanvasRenderingContext2D | null = null;

  function measure(): void {
    roomW = Math.max(280, Math.round(room.clientWidth || 600));
    scale = Math.max(0.7, Math.min(1.15, roomW / 470));
    ROOM_H = roomW < 520 ? 390 : 420;
    FLOOR_Y = ROOM_H - 32;
    room.style.height = `${ROOM_H}px`;
    ctx2d = ctx.sizeCanvas(canvas, roomW, ROOM_H);
    placeOverlays();
  }

  function headTop(m: Mock): number {
    return FLOOR_Y - (100 * m.look.roundness + 40) * m.look.size * scale;
  }

  function placeOverlays(): void {
    const useCards = layout === 'c';
    const now = performance.now();
    for (const m of critters) {
      const o = overlays.get(m.id);
      if (!o) continue;
      const cx = m.x * roomW;
      const isSel = critters[sel]?.id === m.id;
      const base = headTop(m) - 30 * scale;
      o.hit.style.left = `${cx - 58 * scale}px`;
      o.hit.style.top = `${headTop(m) - 14}px`;
      o.hit.style.width = `${116 * scale}px`;
      o.hit.style.height = `${FLOOR_Y - headTop(m) + 24}px`;
      o.hit.setAttribute('aria-label', `${m.name}${isSel ? ', selected' : ''}. Tap to select ${m.name}.`);
      o.hit.setAttribute('aria-pressed', String(isSel));
      o.ring.hidden = !isSel;
      o.ring.style.left = `${cx - 62 * scale * m.look.size}px`;
      o.ring.style.width = `${124 * scale * m.look.size}px`;
      o.ring.style.top = `${FLOOR_Y - 4}px`;
      // The name above the head. Selected: a solid tag. The other one: plain text. (In layout c the card carries it.)
      o.tag.hidden = useCards;
      o.tag.textContent = m.name;
      o.tag.className = isSel ? 'nametag sel' : 'nametag';
      o.tag.style.left = `${cx}px`;
      o.tag.style.top = `${base - 26}px`;
      const showBadges = badge !== null && badge.id === m.id && badge.until > now;
      o.badges.hidden = !showBadges;
      const stackTop = showBadges ? base - 26 - 46 : base - (useCards ? 0 : 26);
      o.badges.style.left = `${Math.min(roomW - 76, Math.max(76, cx))}px`;
      o.badges.style.top = `${base - 26 - 46}px`;
      const speaking = m.said !== null && m.said.until > now;
      o.bubble.hidden = !speaking;
      if (speaking && m.said) {
        o.bubble.textContent = m.said.text;
        o.bubble.style.left = `${Math.min(roomW - 70, Math.max(70, cx))}px`;
        o.bubble.style.top = `${stackTop - 46}px`;
      }
      // Layout c: a small card over each critter, at the top of the strip.
      o.card.hidden = !useCards;
      if (useCards) {
        const s = strongest(m);
        const other = critters.find((x) => x.id !== m.id);
        o.card.className = isSel ? 'minicard sel' : 'minicard';
        o.card.setAttribute('aria-pressed', String(isSel));
        o.card.innerHTML = `<b class="nm">${m.name}${isSel ? ' <span class="selmark">selected</span>' : ''}</b>
          <span class="feel">${s.v < 0.3 ? 'content' : s.f} <i class="num">${s.v.toFixed(2)}</i></span>
          <span class="mini"><i style="width:${Math.round(s.v * 100)}%"></i></span>
          ${other ? `<span class="aff">${m.name} → ${other.name} ${m.affinity.toFixed(2)}</span>` : '<span class="aff">alone</span>'}`;
        const w = Math.min(150, roomW * 0.4);
        o.card.style.width = `${w}px`;
        o.card.style.left = `${Math.min(roomW - w / 2 - 4, Math.max(w / 2 + 4, cx))}px`;
        o.card.style.top = '6px';
      }
    }
  }

  // --- painting the strip ---
  const painter = (t: number): void => {
    if (root.hidden || !ctx2d) return;
    const c = ctx2d;
    c.clearRect(0, 0, roomW, ROOM_H);
    c.fillStyle = '#f2e6d2';
    c.fillRect(0, 0, roomW, FLOOR_Y + 8);
    c.fillStyle = '#e0cba6';
    c.fillRect(0, FLOOR_Y + 8, roomW, ROOM_H - FLOOR_Y - 8);
    c.fillStyle = '#c9b38a';
    c.fillRect(0, FLOOR_Y + 6, roomW, 3);
    // A window, a rug, a ball and a candle: just enough room to stand in.
    c.fillStyle = '#d7e6f3';
    c.fillRect(roomW * 0.5 - 38, 92, 76, 84);
    c.strokeStyle = '#8f7d5e';
    c.lineWidth = 4;
    c.strokeRect(roomW * 0.5 - 38, 92, 76, 84);
    c.beginPath();
    c.moveTo(roomW * 0.5, 92);
    c.lineTo(roomW * 0.5, 176);
    c.moveTo(roomW * 0.5 - 38, 134);
    c.lineTo(roomW * 0.5 + 38, 134);
    c.stroke();
    c.fillStyle = 'rgba(120,100,70,0.18)';
    c.beginPath();
    c.ellipse(roomW * 0.5, FLOOR_Y + 22, roomW * 0.3, 11, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#ffffff';
    c.strokeStyle = '#3a2a22';
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(roomW * 0.5, FLOOR_Y - 12, 14, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.beginPath();
    c.arc(roomW * 0.5, FLOOR_Y - 12, 14, 0.3, 2.2);
    c.stroke();
    c.fillStyle = '#f2e6c9';
    c.fillRect(roomW * 0.92 - 5, FLOOR_Y - 30, 10, 30);
    c.strokeRect(roomW * 0.92 - 5, FLOOR_Y - 30, 10, 30);
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.moveTo(roomW * 0.92, FLOOR_Y - 52);
    c.quadraticCurveTo(roomW * 0.92 + 8, FLOOR_Y - 42, roomW * 0.92, FLOOR_Y - 33);
    c.quadraticCurveTo(roomW * 0.92 - 8, FLOOR_Y - 42, roomW * 0.92, FLOOR_Y - 52);
    c.fill();
    c.stroke();
    const now = performance.now();
    for (const m of critters) {
      const talking = m.said !== null && m.said.until > now;
      drawPuppet(c, m.look, { state: stateOf(m), time: t + (m.id === 'pip' ? 1.7 : 0), facing: m.facing, talking }, m.x * roomW, FLOOR_Y, scale);
    }
  };
  ctx.painters.add(painter);

  // --- timers: the about-chip and the Pat/Scold buttons wear off after 6 seconds; the selection stays ---
  setInterval(() => {
    const now = performance.now();
    let changed = false;
    if (about && about.until <= now) {
      about = null;
      changed = true;
    }
    if (badge && badge.until <= now) {
      badge = null;
      changed = true;
    }
    for (const m of critters) if (m.said && m.said.until <= now) {
      m.said = null;
      changed = true;
    }
    if (changed) refreshAll();
  }, 200);

  // --- actions ---
  function who(id: string): Mock | undefined {
    return critters.find((m) => m.id === id);
  }

  function tap(id: string): void {
    const i = critters.findIndex((m) => m.id === id);
    if (i < 0) return;
    sel = i;
    const until = performance.now() + 6000;
    about = { id, until };
    badge = { id, until };
    refreshAll();
  }

  function addLog(speaker: string, text: string, tag = ''): void {
    log.unshift(`<b>${esc(speaker)}:</b> ${esc(text)}${tag ? ` <span class="tagnote">${esc(tag)}</span>` : ''}`);
    if (log.length > 14) log.pop();
    renderLog();
  }
  function addEvent(text: string): void {
    log.unshift(`<b>You</b> ${esc(text)}`);
    if (log.length > 14) log.pop();
    renderLog();
  }

  const pop = (m: Mock, kind: 'pat' | 'scold'): void => {
    const o = overlays.get(m.id);
    if (!o) return;
    const el = document.createElement('span');
    el.className = `pop ${kind}`;
    el.textContent = kind === 'pat' ? '♥ ♥' : '╳';
    el.style.left = `${m.x * roomW}px`;
    el.style.top = `${headTop(m) - 20}px`;
    room.append(el);
    setTimeout(() => el.remove(), 1400);
  };

  function doPat(id: string): void {
    const m = who(id);
    if (!m) return;
    addEvent(`patted ${m.name}`);
    pop(m, 'pat');
  }
  function doScold(id: string): void {
    const m = who(id);
    if (!m) return;
    addEvent(`scolded ${m.name}`);
    pop(m, 'scold');
  }

  function say(m: Mock, text: string): void {
    m.said = { text, until: performance.now() + 2600 };
    addLog(m.name, text);
    refreshAll();
  }

  q<HTMLFormElement>('#scr-talk').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = sayEl.value.trim().toLowerCase();
    if (!text) return;
    sayEl.value = '';
    const target = critters[sel];
    if (!target) return;
    const aimed = about && about.until > performance.now() && about.id === target.id;
    addLog('You', text, aimed ? `about ${target.name}` : '');
    about = null;
    // The selected critter hears it and says it back; the word goes on its list as the player's.
    for (const word of text.split(/\s+/)) {
      if (!target.words.some((w) => w.w === word)) target.words.push({ w: word, from: 'you' });
    }
    setTimeout(() => say(target, text), 650);
    refreshAll();
  });

  patBtn.addEventListener('click', () => {
    const m = critters[sel];
    if (m) doPat(m.id);
  });
  scoldBtn.addEventListener('click', () => {
    const m = critters[sel];
    if (m) doScold(m.id);
  });

  addBtn.addEventListener('click', () => {
    if (critters.length >= 2) return;
    critters.push(makePip(true));
    buildOverlays();
    addEvent('added a critter, Pip: new, with no words yet');
    refreshAll();
  });

  // --- demo controls ---
  const start = q<HTMLSelectElement>('#scr-start');
  start.addEventListener('change', () => reset(Number(start.value)));
  function reset(count: number): void {
    critters = count === 1 ? [makeMo()] : [makeMo(), makePip()];
    if (count === 1) critters[0]!.x = 0.4;
    sel = 0;
    about = null;
    badge = null;
    log.length = 0;
    seedLog();
    buildOverlays();
    buildMoods();
    refreshAll();
  }
  function seedLog(): void {
    log.push('<b>You:</b> ball');
    if (critters.length > 1) log.push('<b>Pip:</b> ball');
    log.push('<b>Mo:</b> ball');
    log.push('<b>You:</b> candle');
    log.push('<b>Mo:</b> no candle');
    log.reverse();
  }

  function buildMoods(): void {
    for (const [id, m] of [
      ['#scr-momood', 'mo'],
      ['#scr-pipmood', 'pip'],
    ] as const) {
      const sel2 = q<HTMLSelectElement>(id);
      sel2.innerHTML = '';
      sel2.disabled = !who(m);
      for (const f of ['content', ...FEELINGS]) {
        const o = document.createElement('option');
        o.value = f;
        o.textContent = f;
        sel2.append(o);
      }
      const mock = who(m);
      if (mock) sel2.value = stateOf(mock);
      sel2.onchange = () => {
        const target = who(m);
        if (!target) return;
        for (const f of FEELINGS) target.feel[f] = 0.1 + (f.length % 3) * 0.02;
        if (sel2.value !== 'content') target.feel[sel2.value as Feeling] = 0.7;
        refreshAll();
      };
    }
  }

  // --- the panels ---
  function bars(m: Mock): string {
    const top = strongest(m).f;
    return FEELINGS.map((f) => {
      const v = m.feel[f];
      const is = f === top && v >= 0.3;
      return `<div class="bar-row${is ? ' top' : ''}">
        <span class="lab">${FEELING_LABEL[f]}</span>
        <span class="track" role="img" aria-label="${FEELING_LABEL[f]} ${v.toFixed(2)} of 1"><i style="width:${Math.round(v * 100)}%"></i></span>
        <span class="num">${v.toFixed(2)}</span>
        <span class="mark">${is ? '◀ strongest' : ''}</span>
      </div>`;
    }).join('');
  }

  function wordList(m: Mock): string {
    const other = critters.find((x) => x.id !== m.id);
    if (!m.words.length) return '<p class="muted">No words yet.</p>';
    return `<ul class="words">${m.words
      .map((w) => {
        const both = !!other && other.words.some((x) => x.w === w.w);
        return `<li class="word${both ? ' both' : ''}"><span class="w">${esc(w.w)}</span><span class="from">from ${esc(w.from)}</span>${both ? '<span class="bothtag">⇄ both know</span>' : ''}</li>`;
      })
      .join('')}</ul>`;
  }

  function affinity(m: Mock): string {
    const other = critters.find((x) => x.id !== m.id);
    if (!other) return '<p class="muted">Nobody else here yet.</p>';
    const row = (a: Mock, b: Mock, big: boolean): string =>
      `<div class="bar-row aff${big ? ' own' : ''}"><span class="lab">${a.name} → ${b.name}</span>
        <span class="track" role="img" aria-label="${a.name} to ${b.name} ${a.affinity.toFixed(2)} of 1"><i style="width:${Math.round(a.affinity * 100)}%"></i></span>
        <span class="num">${a.affinity.toFixed(2)}</span><span class="mark"></span></div>`;
    return row(m, other, true) + row(other, m, false);
  }

  function panelHTML(m: Mock, selected: boolean, showSelTag: boolean): string {
    const i = critters.indexOf(m);
    return `<section class="panel${selected ? ' sel' : ''}" data-id="${m.id}" aria-label="${m.name}">
      <header class="phead">
        <canvas class="portrait" data-i="${i}" width="64" height="64" aria-hidden="true"></canvas>
        <h3>${m.name}${showSelTag ? (selected ? ' <span class="selmark">selected</span>' : '') : ''}</h3>
        <span class="muted">${stateOf(m)}</span>
      </header>
      <div class="now"><div><span class="k">Doing</span> <strong>${esc(m.doing)}</strong></div><div><span class="k">Because</span> ${esc(m.because)}</div></div>
      <h4>Feelings</h4>${bars(m)}
      <h4>How much it likes the other</h4>${affinity(m)}
      <h4>Words <span class="muted">(${m.words.length})</span></h4>${wordList(m)}
    </section>`;
  }

  function renderPanels(): void {
    const selected = critters[sel];
    if (!selected) return;
    if (layout === 'b') panels.innerHTML = critters.map((m) => panelHTML(m, m === selected, true)).join('');
    else panels.innerHTML = panelHTML(selected, true, false);
    // Small portraits, so the two panels are told apart by shape too.
    for (const cv of panels.querySelectorAll<HTMLCanvasElement>('canvas.portrait')) {
      const m = critters[Number(cv.dataset.i)];
      if (!m) continue;
      const g = cv.getContext('2d');
      if (!g) continue;
      g.clearRect(0, 0, 64, 64);
      drawPuppet(g, m.look, { state: stateOf(m), time: 0.4, facing: m.facing }, 32, 60, 0.4);
    }
  }

  function renderLog(): void {
    logEl.innerHTML = log.map((l) => `<li>${l}</li>`).join('');
  }

  function renderBar(): void {
    const m = critters[sel];
    patBtn.textContent = `Pat ${m?.name ?? ''}`;
    scoldBtn.textContent = `Scold ${m?.name ?? ''}`;
    patBtn.title = `Reward ${m?.name ?? 'the selected critter'}: it will do more of what it just did.`;
    scoldBtn.title = `Punish ${m?.name ?? 'the selected critter'}: it will do less of what it just did.`;
    const now = performance.now();
    if (about && about.until > now) {
      const t = who(about.id);
      aboutEl.hidden = false;
      aboutEl.textContent = `The next word is about ${t?.name ?? 'it'}.`;
    } else aboutEl.hidden = true;
    const full = critters.length >= 2;
    addBtn.disabled = full;
    addBtn.classList.toggle('off', full);
    addBtn.setAttribute('aria-disabled', String(full));
    addBtn.title = full ? 'The room is full: two critters at most.' : 'Add a second critter. It arrives newborn, with no words.';
    countEl.textContent = full ? 'Room is full: 2 of 2' : `${critters.length} of 2`;
  }

  function refreshAll(): void {
    scr.className = `screen layout-${layout}`;
    for (const b of root.querySelectorAll<HTMLButtonElement>('.layoutsw button')) b.setAttribute('aria-checked', String(b.dataset.layout === layout));
    q('#scr-layoutnote').textContent =
      layout === 'a'
        ? 'One full panel that follows the selection: tap the other critter and it swaps. Least on screen; you only see one critter’s mind at a time.'
        : layout === 'b'
          ? 'Two columns side by side, the selected one marked. Everything visible at once, but wide. At phone width the two stack.'
          : 'A small card over each critter with its strongest feeling and how it likes the other, plus the full panel for the selected one.';
    renderBar();
    renderPanels();
    placeOverlays();
  }

  for (const b of root.querySelectorAll<HTMLButtonElement>('.layoutsw button')) {
    b.addEventListener('click', () => {
      layout = b.dataset.layout as 'a' | 'b' | 'c';
      refreshAll();
    });
  }

  // --- a little talk now and then, so the bubbles and the log have something to show ---
  const script: [string, string][] = [
    ['pip', 'ball'],
    ['mo', 'eat'],
    ['mo', 'no candle'],
    ['pip', 'mo'],
  ];
  let step = 0;
  setInterval(() => {
    if (root.hidden) return;
    for (let tries = 0; tries < script.length; tries++) {
      const [id, text] = script[step % script.length] as [string, string];
      step++;
      const m = who(id);
      if (m) {
        say(m, text);
        return;
      }
    }
  }, 7000);

  // --- start ---
  seedLog();
  buildOverlays();
  buildMoods();
  refreshAll();
  measure();
  window.addEventListener('resize', measure);
  document.addEventListener('lab-tab', (e) => {
    if ((e as CustomEvent).detail === 'screen') measure();
  });
  new ResizeObserver(() => measure()).observe(room);
  renderLog();
}
