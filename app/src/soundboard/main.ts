// Sound board (SN): try the game's sounds, compare versions, keep the ones Rob likes.
// Built from CATALOG, so a sound added to the engine shows up here by itself.

import {
  CATALOG,
  DEFAULT_KNOBS,
  FAMILIES,
  KNOB_NAMES,
  MOODS,
  VERSIONS,
  VOICES,
  createSound,
  knob,
} from '../sound/index.ts';
import type { Extras, Knobs, LoopHandle, Mood, Pick as SoundPick, Picks, SoundDef, Version, Where } from '../sound/index.ts';
import pictureData from './pictures.json';

const pics = pictureData as Record<string, string>;
const sound = createSound({ asMedia: true });

// ---------- small helpers ----------

type Child = Node | string | null | undefined;
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, string> = {},
  ...kids: Child[]
): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) n.setAttribute(k, v);
  for (const c of kids) if (c != null) n.append(c);
  return n;
}
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

const ICONS: Record<string, string> = {
  play: '<path d="M7 4.5v15l13-7.5z"/>',
  stop: '<rect x="5" y="5" width="14" height="14" rx="2"/>',
  check: '<path d="M4 12.5l5 5L20 6.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>',
  reset: '<path d="M12 5a7 7 0 1 1-6.6 4.7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M3 4.5l3.3 6 5.2-3.6z"/>',
};
/** A plain icon (fixed markup written here, never stored text). */
function icon(name: string, cls = ''): SVGSVGElement {
  const wrap = document.createElement('div');
  wrap.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"${cls ? ` class="${cls}"` : ''}>${ICONS[name] ?? ''}</svg>`;
  return wrap.firstElementChild as SVGSVGElement;
}
function setIcon(btn: HTMLElement, name: string): void {
  btn.replaceChildren(icon(name));
}

const FAMILY_TITLES: Record<string, string> = {
  critter: 'Critters',
  action: 'What things do',
  ambient: 'What things give off',
  impact: 'Things landing',
  alert: 'Alerts',
};
const KNOB_LABELS: Record<string, string> = { pitch: 'Pitch', length: 'Length', bright: 'Brightness', loud: 'Loudness' };
const MOOD_CAPTIONS: Record<Mood, string> = { content: 'content', sore: 'sore', scared: 'scared' };
const MOOD_PICS: Record<Mood, string> = { content: 'critter-content', sore: 'critter-pain', scared: 'critter-fear' };
const VOICE_SIZES = [40, 56, 72];

// ---------- state ----------

interface SoundState {
  version: Version;
  knobs: Knobs;
  note: string;
}
const S: Record<string, SoundState> = {};
for (const d of CATALOG) S[d.id] = { version: 'A', knobs: { ...DEFAULT_KNOBS }, note: '' };

const shared = { voice: 'mid' as (typeof VOICES)[number], mood: 'content' as Mood, word: 'babu', force: 0.5, ear: 0.5 };
let picks: Record<string, SoundPick> = {};
const touched = new Set<string>();

const LOCAL_KEY = 'critterverse.soundboard.v1';
const PICKS_KEY = 'critterverse.soundboard.picks.v1';

const isVersion = (v: unknown): v is Version => typeof v === 'string' && (VERSIONS as readonly string[]).includes(v);

function cleanKnobs(k: unknown): Knobs {
  const o = (k && typeof k === 'object' ? k : {}) as Record<string, unknown>;
  return { pitch: knob(o.pitch), length: knob(o.length), bright: knob(o.bright), loud: knob(o.loud) };
}
function cleanWord(w: unknown): string {
  const s = typeof w === 'string' ? w.replace(/[^A-Za-z]/g, '').slice(0, 12) : '';
  return s || 'babu';
}
function cleanPicks(raw: unknown): Record<string, SoundPick> {
  const out: Record<string, SoundPick> = {};
  const src = raw && typeof raw === 'object' ? ((raw as Record<string, unknown>).picks as unknown) : null;
  if (!src || typeof src !== 'object') return out;
  for (const d of CATALOG) {
    const p = (src as Record<string, unknown>)[d.id];
    if (!p || typeof p !== 'object') continue;
    const o = p as Record<string, unknown>;
    if (!isVersion(o.version)) continue;
    const pick: SoundPick = { version: o.version, knobs: cleanKnobs(o.knobs) };
    if (typeof o.note === 'string' && o.note.trim()) pick.note = o.note.slice(0, 200);
    out[d.id] = pick;
  }
  return out;
}

function lsGet(key: string): unknown {
  try {
    const t = localStorage.getItem(key);
    return t ? JSON.parse(t) : null;
  } catch {
    return null;
  }
}
function lsSet(key: string, v: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* no storage: the page still works */
  }
}

function saveLocal(): void {
  lsSet(LOCAL_KEY, { sounds: S, ...shared });
}
function loadLocal(): void {
  const o = lsGet(LOCAL_KEY) as Record<string, unknown> | null;
  if (!o || typeof o !== 'object') return;
  const sounds = (o.sounds && typeof o.sounds === 'object' ? o.sounds : {}) as Record<string, Record<string, unknown>>;
  for (const d of CATALOG) {
    const s = sounds[d.id];
    if (!s || typeof s !== 'object') continue;
    if (isVersion(s.version)) S[d.id].version = s.version;
    S[d.id].knobs = cleanKnobs(s.knobs);
    S[d.id].note = typeof s.note === 'string' ? s.note.slice(0, 200) : '';
  }
  if ((VOICES as readonly string[]).includes(o.voice as string)) shared.voice = o.voice as typeof shared.voice;
  if ((MOODS as readonly string[]).includes(o.mood as string)) shared.mood = o.mood as Mood;
  shared.word = cleanWord(o.word);
  shared.force = knob(o.force);
  shared.ear = knob(o.ear);
}

// ---------- saving picks ----------

const saveStateEl = document.getElementById('save-state') as HTMLElement;
let ref: { get(): Promise<{ exists: boolean; data(): unknown }>; set(v: unknown): Promise<unknown> } | null = null;
let saveTimer = 0;
let writing = false;
let dirty = false;

function showSave(text: string): void {
  saveStateEl.textContent = text;
}
function picksObject(): Picks {
  return { picks: picks, updated: new Date().toISOString() };
}
function changed(id: string): void {
  if (picks[id]) {
    touched.add(id);
    scheduleSave();
  }
}
function scheduleSave(): void {
  dirty = true;
  window.clearTimeout(saveTimer);
  if (ref) showSave('Saving');
  saveTimer = window.setTimeout(() => void flush(), 800);
}
async function flush(): Promise<void> {
  if (writing || !dirty) return;
  const obj = picksObject();
  lsSet(PICKS_KEY, obj);
  if (!ref) {
    dirty = false;
    showSave('Kept on this device only');
    return;
  }
  writing = true;
  dirty = false;
  try {
    await ref.set(JSON.parse(JSON.stringify(obj)));
    showSave(dirty ? 'Saving' : 'Saved');
  } catch {
    showSave('Kept on this device only');
  }
  writing = false;
  if (dirty) saveTimer = window.setTimeout(() => void flush(), 100);
}

// ---------- playing ----------

function extrasFor(def: SoundDef): Extras {
  const e: Extras = {};
  for (const u of def.uses) {
    if (u === 'voice') e.voice = shared.voice;
    else if (u === 'mood') e.mood = shared.mood;
    else if (u === 'word') e.word = shared.word;
    else if (u === 'force') e.force = shared.force;
  }
  return e;
}
const defOf = (id: string): SoundDef | undefined => CATALOG.find((d) => d.id === id);

const loops = new Map<string, LoopHandle>();

interface Row {
  refresh(): void;
  setPlaying(on: boolean): void;
}
const rows = new Map<string, Row>();

function stopLoop(id: string): void {
  const h = loops.get(id);
  if (h) {
    try {
      h.stop();
    } catch {
      /* already gone */
    }
  }
  loops.delete(id);
  rows.get(id)?.setPlaying(false);
}
function startLoop(def: SoundDef): void {
  stopLoop(def.id);
  const s = S[def.id];
  const h = sound.start(def.id, s.version, { ...s.knobs }, extrasFor(def));
  if (h) {
    loops.set(def.id, h);
    rows.get(def.id)?.setPlaying(true);
  }
}
function playOnce(def: SoundDef): void {
  const s = S[def.id];
  sound.play(def.id, s.version, { ...s.knobs }, extrasFor(def));
}

// ---------- rows ----------

function buildRow(def: SoundDef): HTMLElement {
  const s = S[def.id];
  const id = def.id;
  const row = el('div', { class: 'row', 'data-sound': id });

  const img = el('img', { class: 'pic', alt: '', src: pics[def.pic] ?? '' });
  // (Its name is the row's heading, beside the picture: no caption under it as well.)
  const picBox = el('div', {}, img);

  const play = el('button', { type: 'button', id: `play-${id}`, class: 'btn icon-btn play', 'aria-pressed': 'false' });
  const keep = el('button', { type: 'button', id: `keep-${id}`, class: 'btn keep', 'aria-pressed': 'false' });
  const keepText = el('span', {}, 'Keep');
  keep.append(icon('check', 'check'), keepText);
  const name = el('div', { class: 'name' }, def.label);
  if (def.inGame) name.append(el('span', { class: 'tag' }, 'In the game now: A'));
  const actions = el('div', { class: 'actions' }, play, keep);
  const top = el('div', { class: 'top' }, picBox, el('div', {}, name, actions));

  const versions = el('div', { class: 'versions', role: 'group', 'aria-label': `Version of ${def.label}` });
  const verBtns = VERSIONS.map((v, i) => {
    const b = el('button', { type: 'button', id: `ver-${id}-${v}`, class: 'btn ver', 'aria-pressed': 'false' });
    b.append(el('b', {}, v), el('span', {}, def.versions[i]), el('span', { class: 'kmark' }));
    b.addEventListener('click', () => {
      s.version = v;
      afterChange();
      if (def.loop) startLoop(def);
      else playOnce(def);
    });
    return b;
  });
  versions.append(...verBtns);

  // Adjust
  const sliders = KNOB_NAMES.map((k) => {
    const inp = el('input', { type: 'range', id: `knob-${id}-${k}`, min: '0', max: '1', step: '0.01', value: '0.5' });
    const out = el('output', { for: inp.id });
    const label = el('label', { for: inp.id }, KNOB_LABELS[k] ?? k);
    inp.addEventListener('input', () => {
      s.knobs[k] = knob(Number(inp.value));
      out.textContent = String(Math.round(s.knobs[k] * 100));
      loops.get(id)?.set({ ...s.knobs });
      if (inRoom(id)) roomRefresh();
      afterChange(false);
    });
    inp.addEventListener('change', () => {
      if (!def.loop) playOnce(def);
    });
    return { k, inp, out, node: el('div', { class: 'slider' }, label, inp, out) };
  });
  const reset = el('button', { type: 'button', id: `reset-${id}`, class: 'btn', 'aria-label': `Reset ${def.label} sliders` });
  reset.append(icon('reset'), el('span', {}, 'Reset'));
  reset.addEventListener('click', () => {
    s.knobs = { ...DEFAULT_KNOBS };
    afterChange();
    loops.get(id)?.set({ ...s.knobs });
    if (inRoom(id)) roomRefresh();
    if (!def.loop) playOnce(def);
  });
  const noteIn = el('input', { type: 'text', id: `note-${id}`, class: 'text-in', maxlength: '200', placeholder: 'A note', 'aria-label': `Note on ${def.label}` });
  noteIn.addEventListener('input', () => {
    s.note = noteIn.value;
    syncPick();
    saveLocal();
  });
  const details = el('details', { class: 'adjust' }, el('summary', {}, 'Adjust'), el('div', { class: 'knobs' }, ...sliders.map((x) => x.node)), el('div', { class: 'tools' }, reset, noteIn));

  row.append(top, versions, details);

  function syncPick(): void {
    if (!picks[id]) return;
    const p: SoundPick = { version: s.version, knobs: { ...s.knobs } };
    if (s.note.trim()) p.note = s.note.trim().slice(0, 200);
    picks[id] = p;
    changed(id);
  }
  function afterChange(refresh = true): void {
    syncPick();
    saveLocal();
    if (refresh) api.refresh();
  }

  play.addEventListener('click', () => {
    if (def.loop) {
      if (loops.has(id)) stopLoop(id);
      else startLoop(def);
    } else playOnce(def);
  });
  keep.addEventListener('click', () => {
    if (picks[id]) delete picks[id];
    else picks[id] = { version: s.version, knobs: { ...s.knobs }, ...(s.note.trim() ? { note: s.note.trim().slice(0, 200) } : {}) };
    touched.add(id);
    scheduleSave();
    api.refresh();
  });

  const api: Row = {
    refresh() {
      const kept = !!picks[id];
      row.classList.toggle('is-kept', kept);
      keep.setAttribute('aria-pressed', String(kept));
      keepText.textContent = kept ? `Kept ${picks[id].version}` : 'Keep';
      keep.setAttribute('aria-label', kept ? `Kept version ${picks[id].version} of ${def.label}. Tap to un-keep` : `Keep this version of ${def.label}`);
      verBtns.forEach((b, i) => {
        const v = VERSIONS[i];
        b.setAttribute('aria-pressed', String(v === s.version));
        b.setAttribute('aria-label', `Version ${v}, ${def.versions[i]}${def.inGame && v === 'A' ? ', in the game now' : ''}${kept && picks[id].version === v ? ', kept' : ''}`);
        const mark = b.querySelector('.kmark');
        if (mark) mark.textContent = kept && picks[id].version === v ? '✓ Kept' : '';
      });
      for (const x of sliders) {
        x.inp.value = String(s.knobs[x.k]);
        x.out.textContent = String(Math.round(s.knobs[x.k] * 100));
      }
      if (document.activeElement !== noteIn) noteIn.value = s.note;
      api.setPlaying(loops.has(id));
    },
    setPlaying(on) {
      const isLoop = def.loop;
      setIcon(play, isLoop && on ? 'stop' : 'play');
      play.setAttribute('aria-pressed', String(isLoop && on));
      play.setAttribute('aria-label', isLoop ? (on ? `Stop ${def.label}` : `Play ${def.label}`) : `Play ${def.label}`);
    },
  };
  rows.set(id, api);
  api.refresh();
  return row;
}

// ---------- sections ----------

function choiceButton(id: string, pic: string, caption: string, label: string, size: number): HTMLButtonElement {
  const b = el('button', { type: 'button', id, class: 'btn choice', 'aria-pressed': 'false', 'aria-label': label });
  b.append(el('img', { alt: '', src: pics[pic] ?? '', style: `height:${size}px` }), el('span', { class: 'cap' }, caption));
  return b;
}

function buildVoiceControls(): HTMLElement {
  const box = el('div', { class: 'shared' });

  const voiceSet = el('fieldset', {}, el('legend', {}, 'Voice'));
  const voiceRow = el('div', { class: 'choices' });
  const voiceBtns = VOICES.map((v, i) => {
    const b = choiceButton(`voice-${v}`, 'critter-content', v === 'mid' ? 'middle' : v, `Voice: ${v === 'mid' ? 'middle' : v} critter`, VOICE_SIZES[i]);
    b.addEventListener('click', () => {
      shared.voice = v;
      paint();
      saveLocal();
    });
    return b;
  });
  voiceRow.append(...voiceBtns);
  voiceSet.append(voiceRow);

  const moodSet = el('fieldset', {}, el('legend', {}, 'Mood'));
  const moodRow = el('div', { class: 'choices' });
  const moodBtns = MOODS.map((m) => {
    const b = choiceButton(`mood-${m}`, MOOD_PICS[m], MOOD_CAPTIONS[m], `Mood: ${MOOD_CAPTIONS[m]}`, 44);
    b.addEventListener('click', () => {
      shared.mood = m;
      paint();
      saveLocal();
    });
    return b;
  });
  moodRow.append(...moodBtns);
  moodSet.append(moodRow);

  const wordSet = el('fieldset', {}, el('legend', {}, 'Word'));
  const wordIn = el('input', {
    type: 'text', id: 'word', class: 'text-in', maxlength: '12', value: shared.word,
    autocapitalize: 'none', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Word the critter says',
  });
  wordIn.addEventListener('input', () => {
    const clean = wordIn.value.replace(/[^A-Za-z]/g, '').slice(0, 12);
    if (clean !== wordIn.value) wordIn.value = clean;
    shared.word = clean || 'babu';
    saveLocal();
  });
  wordIn.addEventListener('change', () => {
    wordIn.value = shared.word;
  });
  wordSet.append(wordIn);

  function paint(): void {
    VOICES.forEach((v, i) => voiceBtns[i].setAttribute('aria-pressed', String(v === shared.voice)));
    MOODS.forEach((m, i) => moodBtns[i].setAttribute('aria-pressed', String(m === shared.mood)));
  }
  paint();
  box.append(voiceSet, moodSet, wordSet);
  return box;
}

function buildForceControl(): HTMLElement {
  const inp = el('input', { type: 'range', id: 'force', min: '0', max: '1', step: '0.01', value: String(shared.force) });
  const out = el('output', { for: 'force' }, String(Math.round(shared.force * 100)));
  inp.addEventListener('input', () => {
    shared.force = knob(Number(inp.value));
    out.textContent = String(Math.round(shared.force * 100));
    saveLocal();
  });
  return el('div', { class: 'shared' }, el('div', { class: 'slider' }, el('label', { for: 'force' }, 'How hard'), inp, out));
}

function buildApp(): void {
  const app = document.getElementById('app') as HTMLElement;
  for (const fam of FAMILIES) {
    const defs = CATALOG.filter((d) => d.family === fam);
    if (!defs.length) continue;
    const sec = el('section', { class: 'fam', 'aria-labelledby': `fam-${fam}` }, el('h2', { id: `fam-${fam}` }, FAMILY_TITLES[fam] ?? fam));
    if (fam === 'critter') sec.append(buildVoiceControls());
    if (fam === 'impact') sec.append(buildForceControl());
    for (const d of defs) sec.append(buildRow(d));
    app.append(sec);
  }
  app.append(buildRoom());
}

// ---------- the room together ----------

// (SN part 3: the fire, the cauldron, the fan bot and the ice box too. Every other one sits lower, so seven fit a phone.)
const ROOM_THINGS: [string, string, number, string][] = [
  ['fountain', 'fountain', 0.1, 'Fountain'],
  ['fire', 'torch-lit', 0.233, 'Fire'],
  ['cauldron', 'cauldron-lit', 0.367, 'Cauldron'],
  ['say', 'critter-content', 0.5, 'Critter'],
  ['fan-hum', 'fan-on', 0.633, 'Fan bot'],
  ['icebox-hum', 'icebox-on', 0.767, 'Ice box'],
  ['tune', 'jambox-playing', 0.9, 'Jambox'],
];
/** A loop the room together plays. */
function inRoom(id: string): boolean {
  return id !== 'say' && ROOM_THINGS.some((r) => r[0] === id);
}
const roomLoops = new Map<string, LoopHandle>();
let roomOn = false;
let roomTimer = 0;
let roomBtn: HTMLButtonElement;
let earMark: HTMLElement;

function whereFor(x: number): Where {
  const e = shared.ear;
  return { pan: clamp((x - e) * 2.2, -1, 1), dist: Math.min(1, Math.abs(x - e) * 1.25) };
}
function roomSay(): void {
  const def = defOf('say');
  if (!def) return;
  const s = S.say;
  sound.play('say', s.version, { ...s.knobs }, extrasFor(def), whereFor(0.5));
}
function roomStartLoop(id: string, x: number): void {
  const def = defOf(id);
  if (!def) return;
  const s = S[id];
  const h = sound.start(id, s.version, { ...s.knobs }, extrasFor(def), whereFor(x));
  if (h) roomLoops.set(id, h);
}
function roomRefresh(): void {
  if (!roomOn) return;
  for (const [id, , x] of ROOM_THINGS) {
    const h = roomLoops.get(id);
    if (h) h.set({ ...S[id].knobs }, whereFor(x));
  }
}
function roomRestart(id: string): void {
  if (!roomOn) return;
  const h = roomLoops.get(id);
  if (h) h.stop();
  roomLoops.delete(id);
  const t = ROOM_THINGS.find((r) => r[0] === id);
  if (t) roomStartLoop(id, t[2]);
}
function roomStop(): void {
  roomOn = false;
  window.clearInterval(roomTimer);
  for (const h of roomLoops.values()) h.stop();
  roomLoops.clear();
  paintRoomBtn();
}
function roomStart(): void {
  roomOn = true;
  for (const [id, , x] of ROOM_THINGS) if (id !== 'say') roomStartLoop(id, x);
  roomSay();
  window.clearInterval(roomTimer);
  roomTimer = window.setInterval(roomSay, 4000);
  paintRoomBtn();
}
function paintRoomBtn(): void {
  if (!roomBtn) return;
  setIcon(roomBtn, roomOn ? 'stop' : 'play');
  roomBtn.setAttribute('aria-pressed', String(roomOn));
  roomBtn.setAttribute('aria-label', roomOn ? 'Stop the room' : 'Play the room');
}

function buildRoom(): HTMLElement {
  const strip = el('div', { class: 'strip', role: 'img', 'aria-label': `A room, left to right: ${ROOM_THINGS.map((r) => r[3].toLowerCase()).join(', ')}` });
  ROOM_THINGS.forEach(([, pic, x, name], i) => {
    const t = el('div', { class: `thing${i % 2 ? ' low' : ''}`, style: `left:calc(14px + (100% - 28px) * ${x})` }, el('img', { alt: '', src: pics[pic] ?? '' }), el('span', { class: 'cap' }, name));
    strip.append(t);
  });
  earMark = el('div', { class: 'ear', 'aria-hidden': 'true' });
  strip.append(earMark);

  const ear = el('input', { type: 'range', id: 'ear', min: '0', max: '1', step: '0.01', value: String(shared.ear), 'aria-label': 'You: where you stand in the room' });
  const placeEar = (): void => {
    earMark.style.left = `calc(14px + (100% - 28px) * ${shared.ear})`;
  };
  placeEar();
  ear.addEventListener('input', () => {
    shared.ear = knob(Number(ear.value));
    placeEar();
    roomRefresh();
    saveLocal();
  });

  roomBtn = el('button', { type: 'button', id: 'room-play', class: 'btn icon-btn play', 'aria-pressed': 'false' });
  roomBtn.addEventListener('click', () => (roomOn ? roomStop() : roomStart()));
  paintRoomBtn();

  const sec = el('section', { class: 'fam', 'aria-labelledby': 'fam-room' }, el('h2', { id: 'fam-room' }, 'The room together'));
  const box = el('div', { class: 'room' }, strip, el('div', { class: 'earslider' }, ear), el('div', { class: 'room-row' }, roomBtn, el('p', { class: 'hint grow' }, 'Drag the You marker along the room. The things keep going; the critter speaks every 4 seconds.')));
  sec.append(box);
  return sec;
}

// ---------- header: meter, stop all, unlock ----------

function startHeader(): void {
  const stopBtn = document.getElementById('stop-all') as HTMLButtonElement;
  setIcon(stopBtn, 'stop');
  stopBtn.addEventListener('click', () => {
    sound.stopAll();
    for (const id of [...loops.keys()]) stopLoop(id);
    roomLoops.clear();
    roomStop();
  });
  const fill = document.getElementById('meter-fill') as HTMLElement;
  let last = -1;
  const tick = (): void => {
    const v = Math.round(clamp(sound.level(), 0, 1) * 100);
    if (v !== last) {
      fill.style.width = `${v}%`;
      last = v;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  document.addEventListener('pointerdown', () => sound.unlock(), { capture: true });
  document.addEventListener('keydown', () => sound.unlock(), { capture: true });
}

// ---------- the picks database ----------

function applyPicks(remote: Record<string, SoundPick>): void {
  // Anything changed on this page before the database answered stays as it is here.
  const merged: Record<string, SoundPick> = { ...remote };
  for (const id of touched) {
    if (picks[id]) merged[id] = picks[id];
    else delete merged[id];
  }
  picks = merged;
  for (const [id, p] of Object.entries(picks)) {
    if (!S[id] || touched.has(id)) continue;
    S[id].version = p.version;
    S[id].knobs = { ...p.knobs };
    S[id].note = p.note ?? '';
  }
  for (const r of rows.values()) r.refresh();
  saveLocal();
}

async function connectDb(): Promise<void> {
  try {
    const c = (window as unknown as { claude?: { use?: (n: string) => Promise<any> } }).claude;
    if (!c?.use) return;
    const db = await Promise.race([c.use('db'), new Promise<null>((r) => window.setTimeout(() => r(null), 10000))]);
    const doc = db?.doc?.('data/sound-picks');
    if (!doc) return;
    const snap = await doc.get();
    ref = doc;
    if (snap?.exists) applyPicks(cleanPicks(snap.data()));
    showSave(touched.size ? 'Saving' : 'Saved');
    if (touched.size) {
      dirty = true;
      void flush();
    }
  } catch {
    ref = null;
    showSave('Kept on this device only');
  }
}

// ---------- start ----------

function seeFilter(): void {
  const see = new URLSearchParams(location.search).get('see');
  if (see === 'gray') document.body.style.filter = 'grayscale(1)';
  else if (see === 'deutan') document.body.style.filter = 'url(#deutan)';
}

loadLocal();
picks = cleanPicks(lsGet(PICKS_KEY));
for (const [id, p] of Object.entries(picks)) {
  S[id].version = p.version;
  S[id].knobs = { ...p.knobs };
  S[id].note = p.note ?? '';
}
seeFilter();
buildApp();
startHeader();
showSave('Kept on this device only');
void connectDb();

// A version change on the room's own sounds restarts them in the room.
for (const id of ROOM_THINGS.map((r) => r[0]).filter(inRoom)) {
  document.querySelectorAll(`[id^="ver-${id}-"]`).forEach((b) => b.addEventListener('click', () => roomRestart(id)));
}
