// The thin browser layer: wires the page to the simulation and draws what it reports.

import { KINDS, MAX_CRITTERS, TICK_HZ, bodyCard, deserialize, living, meaningOf, selectedCritter, thingCard, wordsCard } from '../core/index.ts';
import type { KindName, PieceName } from '../core/index.ts';
import type { Critter, SimEvent, SimState, Thinking } from '../core/index.ts';
import { LocalSimClient } from './client.ts';
import { setEffectOverrides } from '../core/overrides.ts';
import { harmFrom, setHarmDial } from '../core/harm.ts';
// Rob's own effect numbers, saved from the dashboard's edit mode (/dashboard/ on the dev server). Vite reloads this tab when the file changes.
import effectNumbers from '../../effects.json';
import type { Frame } from './client.ts';
import { Panel, describeMeaning } from './panel.ts';
import { drawPuppet } from './puppet.ts';
import { createVoice } from './voice.ts';
import { typedOverHeard } from './heard.ts';
import { pickHeard } from './soundalike.ts';
import { startCloud } from './cloud.ts';
import type { Cloud, CloudStatus, KeptCopy } from './cloud.ts';
import { Lives, hashText, whereFrom } from './lives.ts';
import { badgeRules } from './render.ts';
import { STAGE_H, STAGE_W, STAGE_W_NARROW, canGoUp, stateOf, controlAt, draw, drawMinimap, hasControl, hitTest, nearPet, onFood, patBadgeAt, pxToRoom, roomToPx, snapshotPositions, surfaceAt, worldWidthPx } from './render.ts';
import type { Previous } from './render.ts';
import { badgeOptions, iceboxAt, iceboxItemAt, clunk } from './render.ts';
import { canGoInIcebox, inIcebox } from '../core/index.ts';

const SAVE_KEY = 'critters.save.v2';
/** Set by vite.config.ts: which code this page was built from. */
declare const __BUILD__: string;
/** The build, and a mark for Rob's tuned effect numbers: what each life's record says it was played on. */
const BUILD = `${__BUILD__} effects ${hashText(JSON.stringify(effectNumbers))}`;

function el<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

// --- Start: a seed from the address bar, a saved pet, or a newborn ---------------------------

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');

function loadSave(): string | null {
  if (seedParam !== null) return null; // an explicit seed always means a fresh pet
  try {
    return localStorage.getItem(SAVE_KEY);
  } catch {
    return null;
  }
}

function freshSeed(): number {
  return seedParam !== null ? Number(seedParam) | 0 : (Date.now() % 1_000_000) | 0;
}

/** A saved pet this build refused to load: kept under another key, and the page says so (see below). */
let saveRefused = false;
const REFUSED_KEY = 'critters.save.v2.refused';

function makeClient(): LocalSimClient {
  const save = loadSave();
  if (save) {
    try {
      return new LocalSimClient(save);
    } catch {
      // An old or broken save: start again, but keep the save where the autosave can't overwrite it.
      saveRefused = true;
      try {
        localStorage.setItem(REFUSED_KEY, save);
      } catch {
        // No room to keep it: the notice still says it could not be loaded.
      }
    }
  }
  return new LocalSimClient(freshSeed());
}

// (The game's own entry is the only place the overrides go in; the tests never call this.)
setEffectOverrides(effectNumbers as Record<string, number>);
setHarmDial(harmFrom(effectNumbers as Record<string, number>));

/** This browser has no save: a first visit, or it forgot (some apps do, see bringBack). */
const startedWithNone = seedParam === null && loadSave() === null;
const client = makeClient();
/** The player has done something to the room since the page opened (not just looked). */
let touched = false;
const sendToSim = client.send.bind(client);
client.send = (command) => {
  if (command.type !== 'seen' && command.type !== 'hand' && command.type !== 'listen' && command.type !== 'unpoint') touched = true;
  sendToSim(command);
};

// --- A notice that stays until it is closed: for things the player must not miss -------------

function showNotice(text: string): void {
  el('noticetext').textContent = text;
  el('notice').hidden = false;
}
el('noticeclose').addEventListener('click', () => {
  el('notice').hidden = true;
});
const addedThings = client.loadNotes?.addedThings ?? [];
if (saveRefused) {
  showNotice(
    "Your saved pet couldn't be loaded, so this is a newborn. The old save is kept (in this browser, under the key " +
      `"${REFUSED_KEY}"); it is not lost, but it won't come back by itself.`,
  );
} else if (client.loadNotes?.gaveEatingUrge) {
  // A pet saved before the 5th pass was born with no urge to eat when hungry, and would never feed itself.
  showNotice(
    'This pet was born before pets knew to eat by themselves, so it may never have fed itself. It has that urge now. ' +
      'If it still won\'t eat, drag the food to it, or press New pet for a fresh one.',
  );
} else if (addedThings.length > 0 || client.loadNotes?.respread || client.loadNotes?.lampOff || client.loadNotes?.house || (client.loadNotes?.removedThings.length ?? 0) > 0) {
  // A pet from an earlier build: its room has changed, and it has never seen the new things.
  const notes = client.loadNotes!;
  const names: Record<string, string> = {
    candle: 'a candle',
    jack: 'a jack-in-the-box',
    doll: 'a doll',
    lamp: 'a lava lamp',
    trampoline: 'a trampoline',
    hand: 'your hand (the pointer, while it is over the room; call its name and it comes to it)',
    platform: 'a floating platform (it can climb up, and fall off)',
    soup: 'a bowl of soup (the cauldron beside it fills it when it is empty)',
    jambox: 'a jambox on the high shelf, at the far right (tap it, then its button, to turn music on for a minute, and again to turn it off)',
    plant: 'a plant in a pot (it grows while the game is open, faster under a window and when watered; it flowers, then fruits, then starts again from the bud)',
    urn: 'a glass urn of water (it drinks from it; put it by the plant to water it; put it beside the fountain to refill it)',
    torch: 'a torch on the wall (tap it, then its button, to light it; a lit torch lights the candle and the cauldron near it, and it burns to touch)',
    cauldron: 'a cauldron on the floor (lit while the lit torch is close, and it fills the soup bowl beside it: hot soup when lit, cold when not)',
    breadbox: 'a bread box (press it, or tap it and then its button, and a loaf of bread comes out; only one loaf at a time)',
    fountain: 'a fountain in the lounge, by the bed (put the water urn beside it and it fills it with cold water in about 10 seconds; near it the critter sleeps more easily)',
    icebox: 'an ice box on the low shelf (drag a thing onto it to put it in; tap it for its switch and a button for each thing in it; switched on, it keeps fruit from spoiling and makes soup and water cold)',
    bread: 'more loaves for the bread box (one kept in the ice box lets it make another)',
    fan: 'a fan bot in the air (tap it, then its button: on, it cools the air below it; flying, it goes along the room and back; it blows out a candle or torch it comes over)',
    fruit: 'fruit on the plant once it has flowered (it falls ripe; left a few minutes it goes overripe, and an overripe one brings on a fever)',
  };
  const and = (xs: string[]): string => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0]);
  const parts: string[] = [];
  if (notes.respread) parts.push('The room is bigger now: scroll it sideways (drag the floor, or the strip under it). Things have new places.');
  // (H3.)
  if (notes.house) parts.push('The room is laid out like a house now: the bedroom at the left, then the lounge with the fountain (near it the critter sleeps more easily), the hearth, and the play area, with the lamp and the jambox up on the high shelf. The basket is an ice box now: tap it for its switch and a button for each thing in it; switched on, it keeps fruit from spoiling and makes soup and water cold.');
  if (notes.removedThings.includes('platform')) parts.push('The platform is gone; there is a trampoline instead.');
  // (H3: an H2b room had fruit already; the house relayout only adds more of it.)
  const fresh = addedThings.filter((k) => !(notes.removedThings.includes('platform') && k === 'trampoline') && !(notes.house && k === 'fruit'));
  if (fresh.length > 0) parts.push(`New in the room: ${and(fresh.map((k) => names[k] ?? k))}.`);
  if (notes.forgotWords.length > 0) parts.push(`It forgot ${and(notes.forgotWords.map((w) => `"${w}"`))}, which were about the platform.`);
  if (notes.breadForApple) parts.push('The apple is a loaf of bread now, and the bread box makes another once it is eaten.');
  if (notes.lampOff) parts.push('The lava lamp turns on and off now, and it is off: tap it, then its button, to switch it on. Its light makes rest and sleep near it poorer.');
  if (notes.eased) parts.push('One of its feelings was at its worst when it was saved. A feeling left at its worst too long can now kill it, so it has been eased a little: look after it soon.');
  parts.push('Otherwise it has its words and habits as before.');
  showNotice(parts.join(' '));
} else if (client.loadNotes?.eased) {
  showNotice('One of its feelings was at its worst when it was saved. A feeling left at its worst too long can now kill it, so it has been eased a little: look after it soon.');
}

// --- Who is who (C1a: up to two critters) -------------------------------------------------

/** Its own name, as the player spelled it, once it knows one. */
function ownName(c: Critter): string | null {
  const w = c.lang.words.find((x) => x.known && meaningOf(x)?.kind === 'who');
  return w ? (w.spelling ?? w.text) : null;
}

/** More than one critter is alive in the room (a dead one's record stays, and does not count). */
function twoAlive(s: SimState | null): boolean {
  return !!s && living(s).length > 1;
}

/**
 * What the page calls a critter: its name, once it has one. Until then "It" while it is alone in the room, and
 * "Critter 1" or "Critter 2" with two alive (the first, today's orange; the second, a different shape and a blue coat).
 * `ever` is for a critter that has just died: it was one of two, so it keeps its number.
 */
function nameOf(s: SimState, c: Critter, ever = false): string {
  return ownName(c) ?? (twoAlive(s) || (ever && s.critters.length > 1) ? `Critter ${c.id + 1}` : 'It');
}

/** Every critter's name, by id, for the drawing. */
function namesOf(s: SimState): Record<number, string> {
  return Object.fromEntries(s.critters.map((c) => [c.id, nameOf(s, c)]));
}

// --- Canvas ------------------------------------------------------------------------------

const canvas = el<HTMLCanvasElement>('stage');
const ctx = canvas.getContext('2d')!;

const minimap = el<HTMLCanvasElement>('minimap');
const mctx = minimap.getContext('2d')!;
/** How much of the room the window shows (stage pixels): less on a phone, so things stay big enough to tap. */
let viewW = STAGE_W;
/** The window's left edge, in room pixels. The room scrolls sideways. */
let camX = 0;
let camPlaced = false;
/** When the player last scrolled by hand; for a while after, the window stops following the pet. */
let userScrolledAt = -Infinity;
const FOLLOW_PAUSE_MS = 6000;

function fitCanvas(): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cssWidth = canvas.clientWidth || STAGE_W;
  viewW = cssWidth < 600 ? STAGE_W_NARROW : STAGE_W;
  const cssHeight = (cssWidth * STAGE_H) / viewW;
  canvas.style.height = `${cssHeight}px`;
  canvas.width = Math.round(cssWidth * dpr);
  canvas.height = Math.round(cssHeight * dpr);
  ctx.setTransform(canvas.width / viewW, 0, 0, canvas.height / STAGE_H, 0, 0);
  const mw = minimap.clientWidth || cssWidth;
  const mh = minimap.clientHeight || 24;
  minimap.width = Math.round(mw * dpr);
  minimap.height = Math.round(mh * dpr);
  mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  setCam(camX, false);
}

function maxCam(): number {
  return latest ? Math.max(0, worldWidthPx(latest) - viewW) : 0;
}

function setCam(x: number, byUser: boolean): void {
  camX = Math.min(maxCam(), Math.max(0, Number.isFinite(x) ? x : 0));
  if (byUser) userScrolledAt = performance.now();
}

/** Keep the selected critter in view: once it walks out of the middle half of the window, the window eases after it. */
function followPet(s: SimState): void {
  const px = roomToPx(selectedCritter(s).pet.x);
  if (!camPlaced) {
    camPlaced = true;
    setCam(px - viewW / 2, false);
    return;
  }
  if (performance.now() - userScrolledAt < FOLLOW_PAUSE_MS || press || panning) return;
  let target = camX;
  if (px < camX + viewW * 0.25) target = px - viewW * 0.25;
  else if (px > camX + viewW * 0.75) target = px - viewW * 0.75;
  setCam(camX + (target - camX) * 0.1, false);
}

// Sideways scrolling with a trackpad or a mouse wheel held with Shift. (Up and down still scroll the page.)
canvas.addEventListener(
  'wheel',
  (e) => {
    const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
    if (!sideways) return;
    e.preventDefault();
    setCam(camX + sideways * (viewW / canvas.clientWidth), true);
  },
  { passive: false },
);

// The strip under the room shows all of it; press or drag on it to move the window there.
function minimapTo(e: PointerEvent): void {
  if (!latest) return;
  const rect = minimap.getBoundingClientRect();
  const at = ((e.clientX - rect.left) / rect.width) * worldWidthPx(latest);
  setCam(at - viewW / 2, true);
}
minimap.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  minimap.setPointerCapture(e.pointerId);
  minimapTo(e);
});
minimap.addEventListener('pointermove', (e) => {
  if (minimap.hasPointerCapture(e.pointerId)) minimapTo(e);
});

// --- Player input ------------------------------------------------------------------------

const input = el<HTMLInputElement>('say');

// On a phone (Rob, 11/21): the keyboard comes up whenever the box gets the cursor (a tap on a thing puts it there), and
// the phone scrolls the box into view. The box sits just under the map strip there (style.css), so scroll the room back
// to the top of what is visible, with the box below it.
const narrowScreen = window.matchMedia('(max-width: 880px)');
const stageWrap = document.querySelector<HTMLElement>('.stage-wrap');
function keepRoomInView(): void {
  if (!narrowScreen.matches || !stageWrap) return;
  const top = stageWrap.getBoundingClientRect().top + window.scrollY - 6;
  window.scrollTo({ top: Math.max(0, top), behavior: 'auto' });
}
input.addEventListener('focus', () => {
  keepRoomInView();
  window.setTimeout(keepRoomInView, 350); // again once the keyboard is up and the phone has done its own scroll
});
// A tap on the box on a phone (Rob, 11/22): scroll the room to the top first, then give the box the cursor without
// letting Safari scroll to it. Left to itself, Safari puts the box in the middle of what the keyboard leaves, and inside
// a frame (the claude.ai page) it moves the whole page to do it, so the top of the room went under the clock.
let boxTouch: { x: number; y: number } | null = null;
input.addEventListener('touchstart', (e) => {
  const t = e.touches[0];
  boxTouch = document.activeElement !== input && t ? { x: t.clientX, y: t.clientY } : null;
});
input.addEventListener('touchend', (e) => {
  const t = e.changedTouches[0];
  const tapped = boxTouch && t && Math.hypot(t.clientX - boxTouch.x, t.clientY - boxTouch.y) < 10;
  boxTouch = null;
  if (!tapped || !narrowScreen.matches || voice.on) return;
  e.preventDefault();
  keepRoomInView();
  input.focus({ preventScroll: true });
});
window.visualViewport?.addEventListener('resize', () => {
  if (document.activeElement === input) keepRoomInView();
});

let typing = false;
let lastKeyAt = 0;
let playerSaid: { text: string; at: number } | null = null;
let latest: SimState | null = null;
/** Text the microphone put in the box (not typed). Cleared a moment after it has been sent. */
let heardTimer = 0;
let heardText = '';

function clearHeard(): void {
  window.clearTimeout(heardTimer);
  if (input.classList.contains('heard')) {
    input.classList.remove('heard');
    input.value = '';
  }
}

input.addEventListener('input', (e) => {
  if (e instanceof InputEvent) recentAt = -1; // a real keystroke ends stepping through what you said
  // Typing over what the microphone heard: the keystroke replaces it, it is the player's text now.
  window.clearTimeout(heardTimer);
  if (input.classList.contains('heard')) {
    input.classList.remove('heard');
    const typed = e instanceof InputEvent ? e.data : null;
    input.value = typedOverHeard(heardText, input.value, typed);
    input.setSelectionRange(input.value.length, input.value.length);
  }
  const hasText = input.value.trim().length > 0;
  // First keystroke: the pet notes what it is looking at and doing right now.
  if (hasText && !typing) client.send({ type: 'listen' });
  typing = hasText;
  lastKeyAt = performance.now();
  // Typing to the pet keeps your hand where you left it in the room.
  if (handX !== null && !overRoom) handLingers();
});

/** The pet hears this, however it got here: typed, spoken, or tapped again from what you said lately. */
function sayToPet(text: string, again = false): void {
  // (And it stays a while after: long enough for the pet to walk over when you call it.)
  if (handX !== null && !overRoom) handLingers();
  client.send({ type: 'say', text });
  playerSaid = { text, at: performance.now() };
  addLog(`You: ${text}`, 'you');
  if (!again) rememberSaid(text);
}

// Enter sends. (The box is the form's only field, so Enter submits it.)
el<HTMLFormElement>('talk').addEventListener('submit', (e) => {
  e.preventDefault();
  if (input.classList.contains('heard')) return clearHeard(); // already sent by the microphone
  const text = input.value.trim();
  if (!text) return;
  // If the word was typed ahead and held back for the right moment, that moment is now.
  if (performance.now() - lastKeyAt > 1200) client.send({ type: 'listen' });
  sayToPet(text);
  input.value = '';
  typing = false;
  recentAt = -1;
  input.focus();
});

// --- Say it again (Rob, 11/22: "I'm constantly retyping") ---------------------------------------------------------
// What you said lately, newest first, one tap each under the buttons; and Up and Down in the box step through them. A
// word said again from the row keeps its place, so the row doesn't shift under your finger; saying it by typing brings it
// to the front. Kept in this browser between visits.

const RECENT_KEY = 'critters.recent';
const RECENT_MAX = 6;
const recentRow = el('recent');
let recent: string[] = [];
/** Where Up and Down have got to in `recent` (-1: not stepping). */
let recentAt = -1;
try {
  const saved: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
  if (Array.isArray(saved)) recent = saved.filter((t): t is string => typeof t === 'string' && t.length > 0 && t.length <= 40).slice(0, RECENT_MAX);
} catch {
  // Storage is unavailable or the list unreadable: start with none.
}

function rememberSaid(text: string): void {
  recent = [text, ...recent.filter((t) => t.toLowerCase() !== text.toLowerCase())].slice(0, RECENT_MAX);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
  } catch {
    // Not remembered: fine.
  }
  drawRecent();
}

function drawRecent(): void {
  recentRow.hidden = recent.length === 0;
  const k = document.createElement('span');
  k.className = 'k';
  k.textContent = 'Say again:';
  const buttons = recent.map((text) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.title = `Say "${text}" again`;
    b.addEventListener('click', () => {
      // Said now, so the pet notes what it is looking at and doing now (as a typed word does at its first key).
      client.send({ type: 'listen' });
      sayToPet(text, true);
    });
    return b;
  });
  recentRow.replaceChildren(k, ...buttons);
}
drawRecent();

input.addEventListener('keydown', (e) => {
  if ((e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || recent.length === 0) return;
  // Never throw away a word you are in the middle of typing.
  if (recentAt < 0 && input.value.trim() && e.key === 'ArrowUp') return;
  e.preventDefault();
  recentAt = e.key === 'ArrowUp' ? Math.min(recent.length - 1, recentAt + 1) : Math.max(-1, recentAt - 1);
  input.value = recentAt >= 0 ? recent[recentAt] : '';
  input.setSelectionRange(input.value.length, input.value.length);
  input.dispatchEvent(new Event('input')); // counts as typing it
});

// Pat, Scold, the things' buttons, the words to say again and a tap in the room don't take the cursor from the box, so
// on a phone the keyboard stays up and nothing on the page moves (Rob, 11/22: every Pat closed the keyboard and the page
// jumped). On an iPhone it is the mouse press Safari makes up after a tap that moves the cursor, so both are held back.
for (const area of [document.querySelector<HTMLElement>('.roomtools'), recentRow, canvas]) {
  for (const type of ['pointerdown', 'mousedown'] as const) {
    area?.addEventListener(type, (e) => {
      const onButton = area === canvas || (e.target instanceof Element && e.target.closest('button') !== null);
      if (document.activeElement === input && onButton) e.preventDefault();
    });
  }
}

// --- Voice: the same words, said out loud -----------------------------------------------------

const TYPE_PROMPT = 'Type a word, press Enter';
const MIC_PROMPT = 'Listening… just say the words';
const micButton = el<HTMLButtonElement>('mic');
let hearing = false;

/** Show what the microphone is hearing in the box, so a mishearing ("eat" heard as "it") can be seen. Never over typing. */
function showHeard(text: string): void {
  if (typing) return;
  window.clearTimeout(heardTimer);
  input.classList.add('heard');
  input.value = text;
  heardText = text;
}

/** Every word the pet has met, with how well it knows each. */
function metWords(): { text: string; known: boolean; timesHeard: number }[] {
  // (Both critters' words, with two: the microphone's spellings should match either one's.)
  const seen = new Set<string>();
  const out: { text: string; known: boolean; timesHeard: number }[] = [];
  for (const c of latest?.critters ?? []) {
    for (const w of c.lang.words) {
      if (seen.has(w.text)) continue;
      seen.add(w.text);
      out.push({ text: w.text, known: w.known, timesHeard: w.timesHeard });
    }
  }
  return out;
}

const voice = createVoice({
  getPhrases: () => metWords().map((w) => w.text),
  // The moment the player starts to speak is the moment the pet pins the word on,
  // exactly like the first keystroke when typing.
  onSpeechStart: () => {
    hearing = true;
    client.send({ type: 'listen' });
  },
  onHearing: (text) => showHeard(`${text.toLowerCase()}…`),
  onSaid: (text, alternatives) => {
    hearing = false;
    // The microphone spells one spoken word several ways ("rolly", "rollie") and offers several
    // guesses. Use the guess, and the spelling, that matches words the pet already knows.
    // Every word it has met counts, not only known ones: while "beddy" is being taught, "betty" must not become a second word.
    const known = metWords();
    // With nothing to correct, what the mic wrote is sent exactly as before.
    const wrote = text.toLowerCase();
    const picked = pickHeard(alternatives?.length ? alternatives : [text], known);
    const said = picked.changed && picked.text ? picked.text : wrote;
    if (said !== wrote) addLog(`The mic wrote "${wrote}". Taken as "${said}".`);
    // The words stay in the box for a moment after they are sent, so you can see what it heard.
    showHeard(said);
    sayToPet(said);
    heardTimer = window.setTimeout(clearHeard, 1800);
  },
  onState: (on, problem) => {
    hearing = false;
    micButton.setAttribute('aria-pressed', String(on));
    micButton.setAttribute('aria-label', on ? 'Microphone on: tap to turn it off' : 'Microphone');
    input.placeholder = on ? MIC_PROMPT : TYPE_PROMPT;
    if (!on) clearHeard();
    if (problem) addLog(problem, 'bad');
  },
});

if (!voice.supported) {
  micButton.disabled = true;
  micButton.title = 'Voice input needs Chrome, Edge or Safari';
}
micButton.addEventListener('click', () => voice.toggle());

// The bar's Pat and Scold go to the selected critter, and say which (C1a, UI4: "Pat Mo").
el('pat').addEventListener('click', () => client.send({ type: 'pat' }));

// --- Things in the room: light the candle, shut the jack-in-the-box --------------------------------

function thingOf(kind: string): SimState['objects'][number] | undefined {
  return latest?.objects.find((o) => o.kind === kind && o.present);
}
// One icon per thing you can do something to (twelfth pass: icons, with the words in the tooltip). The same as the
// thing's own button in the room.
for (const kind of ['candle', 'jack', 'doll', 'soup', 'jambox', 'urn', 'lamp', 'torch'] as const) {
  el(kind).addEventListener('click', () => {
    const o = thingOf(kind);
    // (H1: you light the candle with the torch, and the cauldron fills the bowl. The candle's light and the bowl's refill
    // are debugging tools now.)
    if (!debugOn() && ((kind === 'candle' && o?.state !== 'lit') || kind === 'soup')) return;
    if (o && latest && living(latest).length > 0) client.send({ type: 'toggle', id: o.id });
  });
}
/** Is the debug switch on (H1: the candle's light and the soup's refill are behind it)? */
function debugOn(): boolean {
  return (document.getElementById('debug') as HTMLInputElement | null)?.checked ?? false;
}
/** Set a button's tooltip and screen-reader label together. */
function label(button: HTMLElement, text: string): void {
  if (button.title !== text) button.title = text;
  if (button.getAttribute('aria-label') !== text) button.setAttribute('aria-label', text);
}
/** Set only a button's tooltip (for a toggle, whose aria-label never changes). */
function tip(button: HTMLElement, text: string): void {
  if (button.title !== text) button.title = text;
}
function updateRoomTools(s: SimState): void {
  const find = (kind: string): SimState['objects'][number] | undefined => s.objects.find((o) => o.kind === kind);
  const c = find('candle');
  const j = find('jack');
  const d = find('doll');
  const b = find('soup');
  const m = find('jambox');
  const u = find('urn');
  const l = find('lamp');
  const candle = el<HTMLButtonElement>('candle');
  const jack = el<HTMLButtonElement>('jack');
  const doll = el<HTMLButtonElement>('doll');
  const soup = el<HTMLButtonElement>('soup');
  const jam = el<HTMLButtonElement>('jambox');
  const urn = el<HTMLButtonElement>('urn');
  const lamp = el<HTMLButtonElement>('lamp');
  const torch = el<HTMLButtonElement>('torch');
  const t = find('torch');
  const debug = debugOn();
  badgeRules.debug = debug;
  torch.hidden = !t;
  const flaming = t?.state === 'lit';
  torch.setAttribute('aria-pressed', String(flaming));
  tip(torch, flaming ? 'Put the torch out' : 'Light the torch. A lit torch lights the candle and the cauldron near it, and burns to touch.');
  candle.hidden = !c;
  jack.hidden = !j;
  doll.hidden = !d;
  soup.hidden = !b || !debug;
  // (The icon buttons' own display outranks [hidden] in style.css, so say it here too.)
  soup.style.display = soup.hidden ? 'none' : '';
  jam.hidden = !m;
  urn.hidden = !u;
  lamp.hidden = !l;
  const glowing = l?.state === 'on';
  lamp.setAttribute('aria-pressed', String(glowing));
  tip(lamp, glowing ? 'Switch the lava lamp off (its light makes rest and sleep near it poorer)' : 'Switch the lava lamp on');
  // A toggle keeps one constant accessible name with aria-pressed for its state; the tooltip says what a press will do.
  const lit = c?.state === 'lit';
  tip(candle, lit ? 'Blow the candle out' : debug ? 'Light the candle (debug). A lit candle hurts to touch.' : 'Blow the candle out. (It is out: bring the lit torch close to it to light it.)');
  candle.setAttribute('aria-pressed', String(lit));
  candle.disabled = !lit && !debug;
  const shut = j?.state !== 'open';
  jack.disabled = shut;
  // A switched-off button says why, so a press that does nothing isn't a mystery.
  label(jack, shut ? "Shut the jack-in-the-box. It's shut now: it pops when your pet pushes, hits or picks it up." : 'Shut the jack-in-the-box: it popped!');
  const dollHeld = s.critters.some((c) => c.pet.holding === d?.id);
  doll.disabled = !d?.present || dollHeld;
  label(doll, dollHeld ? "Squeeze the doll (not while it's holding it)" : 'Squeeze the doll: it squeaks');
  soup.disabled = b?.state !== 'empty';
  label(soup, b?.state === 'empty' ? 'Refill the soup bowl (debug)' : 'Refill the soup bowl (debug; it is full)');
  const playing = m?.state === 'playing';
  jam.setAttribute('aria-pressed', String(playing));
  tip(jam, playing ? 'Turn the music off' : 'Play music for a minute');
  const full = !u || s.urn.drinks >= s.critters[0].genome.world.urnDrinks;
  urn.disabled = full;
  label(urn, full ? 'Refill the water urn (it is full)' : s.urn.drinks === 0 ? 'Refill the water urn (it is empty)' : 'Top up the water urn');
  updateWhoTools(s);
}

/**
 * The parts of the page that say which critter (C1a): the bar's "Pat Mo" and "Scold Mo" (UI4), the Add a critter button
 * (UI9: switched off, and looking it, at two), the panel's heading and the affinity line each way (UI7).
 */
function updateWhoTools(s: SimState): void {
  const two = living(s).length > 1;
  const sel = selectedCritter(s);
  const name = nameOf(s, sel);
  const pat = el<HTMLButtonElement>('pat');
  const scold = el<HTMLButtonElement>('scold');
  // The buttons are square now (Rob, 11/22), so they keep their one word; with two critters the name is in their label
  // (and the ring at the chosen one's feet shows who).
  if (pat.textContent !== 'Pat') pat.textContent = 'Pat';
  if (scold.textContent !== 'Scold') scold.textContent = 'Scold';
  pat.setAttribute('aria-label', two ? `Pat ${name}` : 'Pat');
  scold.setAttribute('aria-label', two ? `Scold ${name}` : 'Scold');
  const add = el<HTMLButtonElement>('addcritter');
  const alive = living(s).length;
  add.disabled = alive >= MAX_CRITTERS || alive === 0;
  label(add, alive >= MAX_CRITTERS ? 'Two critters: the most a room holds for now' : alive === 0 ? 'Start a new pet first' : 'Bring a second critter into the room: a newborn that knows no words');
  const heading = two ? `What ${name} is thinking` : "What it's thinking";
  const h = el('thinkingname');
  if (h.textContent !== heading) h.textContent = heading;
  // Each critter's liking for the other, each way, as an outlined bar and words (UI7). The selected one's is first.
  const rows: { label: string; value: number; words: string }[] = [];
  if (two) {
    const first = sel;
    const second = s.critters.find((x) => x !== sel && !x.pet.dead);
    for (const [a, b] of second ? [[first, second], [second, first]] : []) {
      rows.push({ label: `${nameOf(s, a)} → ${nameOf(s, b)}`, value: a.social.affinity, words: affinityWords(a.social.affinity) });
    }
  }
  panelAffinity(rows);
}

/** The panel is made after the functions above, so they reach it through this. */
function panelAffinity(rows: { label: string; value: number; words: string }[]): void {
  panel.setAffinity(rows);
}

/** How much it likes the other critter, in words. */
function affinityWords(a: number): string {
  return a < 0.2 ? 'a stranger to it' : a < 0.4 ? 'getting to know it' : a < 0.6 ? 'likes it' : a < 0.8 ? 'likes it a lot' : 'its best friend';
}
el('addcritter').addEventListener('click', () => client.send({ type: 'add' }));

/** The selected critter's small portrait at the head of its panel, with two in the room (C1b): its look and its face now. */
const portrait = el<HTMLCanvasElement>('portrait');
const pctx = portrait.getContext('2d')!;
function drawPortrait(s: SimState, time: number): void {
  const show = twoAlive(s);
  portrait.hidden = !show;
  if (!show) return;
  const me = selectedCritter(s);
  pctx.clearRect(0, 0, portrait.width, portrait.height);
  drawPuppet(pctx, me.genome.look, { state: stateOf(s, me), time, facing: 1 }, 32, 58, 0.36);
}

// --- Buttons in the room: a thing's button shows once you tap the thing (Rob, 11/20) ---------------------------------

/** The thing whose button is showing, and when it goes away by itself. */
let openBadge: { id: number; until: number } | null = null;
/** The Pat and Scold buttons over a critter, after you tap it (C1a, UI3): which one, and until when. */
let patBadge: { who: number; until: number } | null = null;
const BADGE_MS = 6000;
const TAP_HINT_KEY = 'critters.taphint';
let tapHintDone = false;
try {
  tapHintDone = localStorage.getItem(TAP_HINT_KEY) === '1';
} catch {
  // Storage is unavailable: the hint shows until the first tap.
}
el('taphint').hidden = tapHintDone;
function openBadgeFor(id: number): void {
  openBadge = latest && hasControl(latest, id) && !latest.critters.some((c) => c.pet.holding === id) ? { id, until: performance.now() + BADGE_MS } : null;
  patBadge = null;
  if (openBadge && !tapHintDone) {
    tapHintDone = true;
    el('taphint').hidden = true;
    try {
      localStorage.setItem(TAP_HINT_KEY, '1');
    } catch {
      // Not remembered: fine.
    }
  }
}
function closeBadges(): void {
  openBadge = null;
  patBadge = null;
}
el('scold').addEventListener('click', () => client.send({ type: 'scold' }));

/**
 * The critter whose Pat and Scold show over it right now: the one you tapped, for 6 s; otherwise the selected one while a
 * word is on its mind (waiting for a "yes", or trying things to work it out), so a pat can land on it the moment it does the thing (C1a: measured in
 * `npm run measure -- c1`). Null for none.
 */
function badgeNow(s: SimState, now: number): number | null {
  if (patBadge && now < patBadge.until && s.critters.some((c) => c.id === patBadge!.who && !c.pet.dead)) return patBadge.who;
  const sel = selectedCritter(s);
  const p = sel.lang.pending;
  return !sel.pet.dead && (p.texts.length > 0 || !!p.near) && s.tick <= p.until ? sel.id : null;
}

// --- Info cards: what each thing does, in numbers, behind a switch (off unless turned on) ------------------------

const NUMBERS_KEY = 'critters.numbers';
const numbersBox = el<HTMLInputElement>('numbers');
try {
  numbersBox.checked = localStorage.getItem(NUMBERS_KEY) === '1';
} catch {
  // Storage is unavailable: the switch starts off.
}
/** The thing whose card is showing: the last one clicked, or else whatever the pet is looking at. */
let cardKind: KindName | null = null;
let cardKey = '';
numbersBox.addEventListener('change', () => {
  try {
    localStorage.setItem(NUMBERS_KEY, numbersBox.checked ? '1' : '0');
  } catch {
    // Storage is unavailable: the switch just won't be remembered.
  }
  updateCard();
});
function updateCard(): void {
  const box = el('card');
  box.hidden = !numbersBox.checked || !latest;
  if (box.hidden || !latest) return;
  const sel = selectedCritter(latest);
  const looking = latest.objects.find((o) => o.cls === sel.pet.attention && o.present)?.kind ?? null;
  const kind = cardKind ?? looking ?? 'food';
  if (!(KINDS as readonly string[]).includes(kind)) return;
  const card = thingCard(sel.genome, kind);
  // (And the critter's own card, folded up under it: what its actions take out of it. Rob, 11/21.)
  const body = bodyCard(sel.genome);
  // (And how it learns words, pass 15.)
  const words = wordsCard(sel.genome);
  const key = `${card.title}|${card.lines.join('|')}|${body.lines.join('|')}|${words.lines.join('|')}`;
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

// --- The room: click a thing to point at it, tap the pet, drag the food to the pet ---------------

/** Where a pointer is, in room pixels (the window's left edge added). */
/**
 * Point or tap, then type. With a mouse, the cursor goes to the box so the word can follow straight away. With a finger
 * the keyboard is left as it was (Rob, 11/22): it no longer pops up over the page at every tap, and if you were typing it
 * stays up.
 */
function cursorAfterTap(e: PointerEvent): void {
  if (!voice.on && e.pointerType === 'mouse') input.focus();
}

/** Whether a press here lands on something the room handles (a thing, a critter, a piece, a button over one). */
function pressesSomething(p: { x: number; y: number }): boolean {
  if (!latest) return false;
  const badge = openBadge && performance.now() <= openBadge.until ? openBadge.id : undefined;
  if (controlAt(latest, p.x, p.y, badge) !== null || iceboxItemAt(latest, p.x, p.y, badge) !== null) return true;
  const badged = badgeNow(latest, performance.now());
  if (badged !== null && patBadgeAt(latest, badged, p.x, p.y)) return true;
  return hitTest(latest, p.x, p.y) !== null;
}

// A finger on the empty floor or wall can scroll the page up and down (Rob, 11/22: with the room half off the screen
// there was nowhere to swipe); sideways it still scrolls the room. A finger on a thing, a critter or a button holds the
// page still, so a drag works in any direction. (The canvas lets the browser have only up-and-down: style.css.)
canvas.addEventListener(
  'touchstart',
  (e) => {
    if (e.touches.length === 1 && pressesSomething(stagePoint(e.touches[0]))) e.preventDefault();
  },
  { passive: false },
);

function stagePoint(e: { clientX: number; clientY: number }): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  return { x: camX + ((e.clientX - rect.left) / rect.width) * viewW, y: ((e.clientY - rect.top) / rect.height) * STAGE_H };
}

/** Dragging the empty floor scrolls the room. */
let panning: { startClientX: number; startCam: number } | null = null;

/**
 * A thing, from the moment it is pressed until the pointer lets go. It only counts as a drag once it has moved. (R1: or a
 * piece of the room's structure, `piece`, which a drag moves about and a click leaves be.)
 */
let press: {
  startX: number;
  startY: number;
  cls: number;
  id: number;
  food: boolean;
  dragging: boolean;
  piece?: PieceName;
  /** For a piece pressed by touch: when, and where on the page (a quick swipe scrolls the room instead). */
  touchAt?: number;
  startClientX?: number;
} | null = null;
/** On a touch screen, hold a piece this long before dragging it; a quicker swipe over it scrolls the room (R1 review). */
const PIECE_HOLD_MS = 300;
let dragging: { id: number; x: number; y: number } | null = null;
const DRAG_PX = 14;

/** Where the pointer is over the room, for lighting up a control under it. Null when it is elsewhere. */
let hover: { x: number; y: number } | null = null;

// The player's hand is in the room while the pointer is over it (a mouse hovering, a finger touching), and for a few
// seconds after it leaves or lifts, longer while you type: to call the pet to your hand you have to type its name,
// and the box is outside the room. The pet can see the hand, walk to it and nuzzle it.
const HAND_STAYS_MS = 8000;
let overRoom = false;
/** Where the pointer last was over the room, in page pixels: the room may scroll under a pointer that keeps still. */
let lastPointer: { clientX: number; clientY: number } | null = null;
let handX: number | null = null;
let handSentAt = 0;
let handTimer: number | undefined;
function handAt(p: { x: number; y: number }): void {
  window.clearTimeout(handTimer);
  overRoom = true;
  const x = pxToRoom(p.x);
  // Only tell the pet when it has moved a little, or a moment has passed: a hand at rest needs no news.
  if (handX !== null && Math.abs(x - handX) < 0.5 && performance.now() - handSentAt < 250) return;
  handX = x;
  handSentAt = performance.now();
  client.send({ type: 'hand', x });
}
function handAway(): void {
  window.clearTimeout(handTimer);
  if (handX === null) return;
  handX = null;
  client.send({ type: 'hand', x: null });
}
function handLingers(): void {
  window.clearTimeout(handTimer);
  handTimer = window.setTimeout(handAway, HAND_STAYS_MS);
}
// A saved pet may have been saved with the hand in the room; the pointer is not there now.
client.send({ type: 'hand', x: null });
canvas.addEventListener('pointerleave', () => {
  hover = null;
  overRoom = false;
  lastPointer = null;
  if (handX !== null) handLingers();
});

canvas.addEventListener('pointerdown', (e) => {
  if (!latest) return;
  const p = stagePoint(e);
  e.preventDefault();
  hover = p;
  lastPointer = { clientX: e.clientX, clientY: e.clientY };
  handAt(p);
  // The button that is showing (on the thing you tapped) does its thing: light or blow out the candle, shut the jack,
  // squeeze the doll, refill the soup, press the jambox. The tap that opened it was about the button, not about naming
  // the thing, so its pointing is taken back. (Rob, 11/20: a thing's button shows only once you tap it.)
  if (openBadge && performance.now() > openBadge.until) openBadge = null;
  // (H3: a button for one of the things in the ice box takes that thing out, and the buttons stay up.)
  const kept = iceboxItemAt(latest, p.x, p.y, openBadge?.id);
  if (kept !== null && openBadge) {
    client.send({ type: 'icebox', id: kept, put: false });
    client.send({ type: 'unpoint' });
    openBadge = { id: openBadge.id, until: performance.now() + BADGE_MS };
    return;
  }
  const control = controlAt(latest, p.x, p.y, openBadge?.id);
  if (control !== null && !latest.critters.some((c) => c.pet.holding === control) && living(latest).length > 0) {
    client.send({ type: 'toggle', id: control });
    client.send({ type: 'unpoint' });
    openBadge = { id: control, until: performance.now() + BADGE_MS };
    return;
  }
  // The Pat or Scold over a critter goes to that critter (C1a, UI3).
  const badged = badgeNow(latest, performance.now());
  const button = badged !== null ? patBadgeAt(latest, badged, p.x, p.y) : null;
  if (badged !== null && button) {
    client.send({ type: button, who: badged });
    if (patBadge && patBadge.who === badged) patBadge.until = performance.now() + BADGE_MS;
    return;
  }
  const hit = hitTest(latest, p.x, p.y);
  // A piece of the room's structure (R1, RL4): drag it along the room. A click on it does nothing.
  if (hit?.kind === 'piece') {
    closeBadges();
    press = {
      startX: p.x,
      startY: p.y,
      cls: -1,
      id: -1,
      food: false,
      dragging: false,
      piece: hit.piece,
      touchAt: e.pointerType === 'mouse' ? undefined : performance.now(),
      startClientX: e.clientX,
    };
    canvas.setPointerCapture(e.pointerId);
    return;
  }
  if (!hit) {
    // The empty floor or wall: drag to scroll the room. (And any button showing goes away.)
    closeBadges();
    panning = { startClientX: e.clientX, startCam: camX };
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('panning');
    return;
  }
  const food = hit?.kind === 'object' && onFood(latest, p.x, p.y);
  if (hit?.kind === 'object' && (hit.square || food)) {
    // Maybe a click (point at it), maybe the start of a drag (move it, or feed the food to the pet). Decided when the
    // pointer moves or lets go.
    // (H2a: or the loaf.)
    const fruit = food ? latest.objects.find((o) => (o.kind === 'food' || o.kind === 'bread') && o.present) : undefined;
    press = { startX: p.x, startY: p.y, cls: fruit?.cls ?? hit.cls, id: fruit?.id ?? hit.id, food, dragging: false };
    // (H2a: a drag from the ice box takes out what is in it.)
    pressFromIcebox = !fruit && latest.objects.find((o) => o.id === hit.id)?.kind === 'icebox';
    canvas.setPointerCapture(e.pointerId);
    return;
  }
  if (!hit) return;
  if (hit.kind === 'pet') {
    // Tapping a critter selects it (C1a, UI1) and means "this is about you": its name until it has one, then its name or
    // how it feels. Pat and Scold show over it, for "tap the pet, say the word, press Pat".
    client.send({ type: 'select', who: hit.who });
    openBadge = null;
    patBadge = { who: hit.who, until: performance.now() + BADGE_MS };
  } else {
    client.send({ type: 'point', cls: hit.cls });
    cardKind = latest.objects.find((o) => o.id === hit.id)?.kind ?? cardKind;
    openBadgeFor(hit.id);
    hintForTapped(hit.id);
  }
  cursorAfterTap(e);
});

canvas.addEventListener('pointermove', (e) => {
  lastPointer = { clientX: e.clientX, clientY: e.clientY };
  if (panning) {
    const rect = canvas.getBoundingClientRect();
    setCam(panning.startCam - ((e.clientX - panning.startClientX) / rect.width) * viewW, true);
    return;
  }
  const p = stagePoint(e);
  hover = p;
  handAt(p);
  canvas.classList.toggle(
    'oncontrol',
    !press && !!latest && (controlAt(latest, p.x, p.y, openBadge?.id) !== null || iceboxItemAt(latest, p.x, p.y, openBadge?.id) !== null || onBadge(latest, p.x, p.y)),
  );
  // (A piece of the room's structure shows it can be dragged: R1.)
  canvas.classList.toggle('onpiece', !press && !!latest && hitTest(latest, p.x, p.y)?.kind === 'piece');
  if (!press) return;
  if (
    press.piece &&
    press.touchAt !== undefined &&
    !press.dragging &&
    Math.hypot(p.x - press.startX, p.y - press.startY) > DRAG_PX &&
    performance.now() - press.touchAt < PIECE_HOLD_MS
  ) {
    // A quick swipe over the stoop, a shelf or the ladder scrolls the room, as on the empty floor; hold first to move it.
    panning = { startClientX: press.startClientX ?? e.clientX, startCam: camX };
    press = null;
    canvas.classList.add('panning');
    return;
  }
  if (!press.dragging && Math.hypot(p.x - press.startX, p.y - press.startY) > DRAG_PX) {
    press.dragging = true;
    closeBadges();
    // (H2a: a drag that starts on the ice box takes out the last thing put in, into your hand; from an empty ice box you
    // drag the ice box.)
    const last = pressFromIcebox ? latest?.icebox?.at(-1) : undefined;
    pressFromIcebox = false;
    const taken = last !== undefined ? latest?.objects.find((o) => o.id === last) : undefined;
    if (taken) {
      client.send({ type: 'icebox', id: taken.id, put: false });
      press.id = taken.id;
      press.cls = taken.cls;
      press.food = taken.kind === 'food' || taken.kind === 'bread';
    }
  }
  if (press.dragging && press.piece) {
    // (The piece moves in the room as you drag it, and what is on it goes along: R1.)
    canvas.classList.add('dragging');
    pieceTo(press.piece, p.x, press.startX);
  } else if (press.dragging) {
    dragging = { id: press.id, x: p.x, y: p.y };
    canvas.classList.add('dragging');
    holdAt(press.id, p.x);
  }
});

/**
 * Drag a piece of the room's structure (R1): its middle follows the pointer, from where it was when the press began.
 * Only news is sent, as for a thing held up.
 */
let pieceFrom: { piece: PieceName; x: number } | null = null;
let pieceSent: { piece: PieceName; x: number; at: number } | null = null;
function pieceTo(piece: PieceName, px: number, startPx: number, final = false): void {
  if (!latest?.structure) return;
  if (!pieceFrom || pieceFrom.piece !== piece) pieceFrom = { piece, x: latest.structure[piece] };
  const x = pieceFrom.x + pxToRoom(px) - pxToRoom(startPx);
  const now = performance.now();
  if (!final && pieceSent && pieceSent.piece === piece && Math.abs(pieceSent.x - x) < 0.5 && now - pieceSent.at < 250) return;
  pieceSent = { piece, x, at: now };
  client.send({ type: 'piece', piece, x });
}

/** Is this point on the Pat or Scold showing over a critter? */
function onBadge(s: SimState, x: number, y: number): boolean {
  const who = badgeNow(s, performance.now());
  return who !== null && patBadgeAt(s, who, x, y) !== null;
}

// While you drag a thing it is in your hand in the room: it moves with the hand, so the pet sees it move, and holding it
// up in its sight shows it to the pet (twelfth pass). Only news is sent: a hand at rest needs none.
let heldSent: { id: number; x: number; at: number } | null = null;
function holdAt(id: number, px: number): void {
  const x = pxToRoom(px);
  const now = performance.now();
  if (heldSent && heldSent.id === id && Math.abs(heldSent.x - x) < 0.5 && now - heldSent.at < 250) return;
  heldSent = { id, x, at: now };
  client.send({ type: 'hold', id, x });
}

function endPress(e: PointerEvent, cancelled: boolean): void {
  // Whatever happens, a thing held up by hand is let go when the press ends, so a lost pointer-up can't leave it frozen.
  const wasHeld = heldSent !== null;
  if (e.pointerType !== 'mouse') {
    overRoom = false;
    lastPointer = null;
    handLingers();
  }
  if (panning) {
    panning = null;
    canvas.classList.remove('panning');
    return;
  }
  if (!press) {
    if (wasHeld) {
      heldSent = null;
      dragging = null;
      client.send({ type: 'hold', id: -1 });
    }
    return;
  }
  const done = press;
  press = null;
  dragging = null;
  heldSent = null;
  canvas.classList.remove('dragging');
  // A piece of the room's structure is put down where it was dragged to (R1). A click on one does nothing.
  if (done.piece) {
    if (done.dragging && !cancelled && latest) pieceTo(done.piece, stagePoint(e).x, done.startX, true);
    pieceFrom = null;
    pieceSent = null;
    return;
  }
  if (cancelled || !latest) {
    if (done.dragging || wasHeld) client.send({ type: 'hold', id: -1 });
    return;
  }
  const p = stagePoint(e);
  if (done.dragging) {
    // Food let go over the pet: it takes it from your hand. Anything else (food included) is put down where you let go.
    // Let go over the floating platform's top, it is put up there (anything but the furniture). Over a shelf, on the
    // shelf (R1).
    const kind = latest.objects.find((o) => o.id === done.id)?.kind ?? '';
    const onto = kind !== 'platform' && canGoUp(kind) ? surfaceAt(latest, p.x, p.y, kind) : null;
    // (Held out to a critter, it is that critter that takes it: C1a.)
    const fed = done.food ? nearPet(latest, p.x, p.y) : null;
    // (H2a: let go over the ice box, it goes in: a small thing, not a lit candle, while there is room.)
    const intoIcebox = fed === null && iceboxAt(latest, p.x, p.y) !== null && fitsIcebox(latest, done.id);
    if (fed !== null) client.send({ type: 'feed', who: fed });
    else if (intoIcebox) client.send({ type: 'icebox', id: done.id, put: true });
    else if (onto !== null) client.send({ type: 'move', id: done.id, x: pxToRoom(p.x), onto });
    else client.send({ type: 'move', id: done.id, x: pxToRoom(p.x) });
    return;
  }
  // A click on a thing: point at it, so the next word is its name, and show its button if it has one. (And its card,
  // if the numbers are on.)
  if (wasHeld) client.send({ type: 'hold', id: -1 });
  client.send({ type: 'point', cls: done.cls });
  cardKind = latest.objects.find((o) => o.id === done.id)?.kind ?? cardKind;
  openBadgeFor(done.id);
  // (An empty bowl or urn says where to take it: the warmth pass. Then the text box, as the phone controls decide.)
  hintForTapped(done.id);
  cursorAfterTap(e);
}
canvas.addEventListener('pointerup', (e) => endPress(e, false));
canvas.addEventListener('pointercancel', (e) => endPress(e, true));
// The page lost the pointer without a pointer-up (it left the window, the capture was taken away): the same as a
// cancelled press. After a normal pointer-up there is no press left, so this does nothing.
canvas.addEventListener('lostpointercapture', (e) => {
  if (press || panning) endPress(e, true);
});

let paused = false;
el('pause').addEventListener('click', () => {
  paused = !paused;
  client.setPaused(paused);
  el('pause').textContent = paused ? 'Resume' : 'Pause';
  syncTune();
});

const SPEEDS = [1, 2, 4];
let speedIndex = 0;
el('speed').addEventListener('click', () => {
  speedIndex = (speedIndex + 1) % SPEEDS.length;
  client.setSpeed(SPEEDS[speedIndex]);
  tellOdd();
  el('speed').textContent = `${SPEEDS[speedIndex]}×`;
});

function newPet(): void {
  client.reset((Date.now() % 1_000_000) | 0);
  lives?.roomGone('new pet');
  touched = true;
  // (A new pet was asked for: the kept ones are no longer offered.)
  offered = null;
  el('copyask').hidden = true;
  client.send({ type: 'seen', on: !document.hidden });
  previous = null;
  closeBadges();
  stopTune();
  el('death').hidden = true;
  el('log').textContent = '';
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Storage is unavailable: nothing to clear.
  }
}
el('newpet').addEventListener('click', () => {
  if (latest && living(latest).length > 0 && !confirm(`Start again with a newborn? ${twoAlive(latest) ? 'Both critters' : 'This pet'} and ${twoAlive(latest) ? 'their' : 'its'} words will be gone.`)) return;
  newPet();
});
// After it has died: a new pet when you are ready (it knows no words).
el('startagain').addEventListener('click', newPet);
const FEELING_WORDS: Record<string, string> = { hunger: 'hungry', tiredness: 'tired', boredom: 'bored', loneliness: 'lonely', distress: 'upset', pain: 'sore', fear: 'scared' };
/** Every critter has died (C1a: with two, the notice waits for the last). It says how the last one went. */
function showDeath(s: SimState): void {
  const last = s.critters.reduce((a, b) => (b.pet.diedAt > a.pet.diedAt ? b : a));
  const drive = last.pet.diedOf >= 0 ? s.layout.drives[last.pet.diedOf] : '';
  const who = ownName(last) ?? (s.critters.length > 1 ? `Critter ${last.id + 1}` : 'Your pet');
  const both = s.critters.length > 1 ? ' Both your critters are gone now.' : '';
  el('deathtext').textContent = `${who} has died. It was too ${FEELING_WORDS[drive] ?? 'unwell'} for too long.${both} Start a new pet when you're ready: it will know no words.`;
  el('death').hidden = false;
}

// --- Log ---------------------------------------------------------------------------------

function addLog(text: string, cls = ''): void {
  const log = el('log');
  const li = document.createElement('li');
  li.textContent = text;
  if (cls) li.className = cls;
  log.prepend(li);
  while (log.children.length > 7) log.lastElementChild!.remove();
}

/** The last pull seen of each of its cry words, so the log says once when one has worn thin. */
const cryPull = new Map<string, number>();

/**
 * A log line about a critter, starting with its name (C1a, UI5): "It ..." becomes "Mo ...", and "the other critter" the
 * other's name. Alone and unnamed, it stays "It".
 */
function about(e: SimEvent, text: string, ever = false): string {
  const s = latest;
  const me = s && typeof e.who === 'number' ? s.critters.find((c) => c.id === e.who) : undefined;
  if (!s || !me) return text;
  const other = s.critters.find((c) => c !== me);
  let out = text.replace(/^It\b/, nameOf(s, me, ever));
  if (other) out = out.replace(/the other critter/g, nameOf(s, other));
  return out;
}

/** The critter an event happened to, if it says. */
function critterOf(e: SimEvent): Critter | undefined {
  return latest && typeof e.who === 'number' ? latest.critters.find((c) => c.id === e.who) : undefined;
}

function logEvents(events: SimEvent[]): void {
  // (A squeak every critter hears is one squeak: logged, and played, once.)
  let squeaked = false;
  for (const e of events) {
    switch (e.type) {
      case 'said': {
        // "Mo: no candle" (UI5). Alone and unnamed, as before.
        const me = critterOf(e);
        // (C2: said to the other critter, "Mo to Bo: no candle".)
        const to = latest && typeof e.to === 'number' ? latest.critters.find((c) => c.id === e.to) : undefined;
        if (me && latest && to) addLog(`${nameOf(latest, me)} to ${nameOf(latest, to)}: ${e.text}`, 'pet');
        else addLog(me && latest && (twoAlive(latest) || ownName(me)) ? `${nameOf(latest, me)}: ${e.text}` : `It said: ${e.text}`, 'pet');
        break;
      }
      case 'followed':
        addLog(about(e, e.how === 'warn' ? 'It did what the other critter said and left it alone.' : 'It came when the other critter called.'), 'learned');
        break;
      case 'arrived':
        addLog('A second critter has come into the room, a newborn. Tap it, say a name, then press Pat.', 'learned');
        break;
      case 'learned':
        if (e.kind === 'who') addLog(about(e, `It learned its name: "${e.shown}"`), 'learned');
        else if (e.kind === 'noun' && e.name === 'critter') addLog(about(e, `It learned "${e.shown}" is the other critter's name`), 'learned');
        else addLog(about(e, `It learned "${e.shown}" = ${describeMeaning(e.kind, e.name, true)}`), 'learned');
        break;
      case 'doubt':
        // Scolded right after it acted on a word it knew (pass 15): the word is in doubt now.
        addLog(
          about(
            e,
            e.known
              ? `It isn't so sure "${e.shown}" means ${describeMeaning(e.kind, e.name, true)} now.`
              : `It no longer thinks "${e.shown}" means ${describeMeaning(e.kind, e.name, true)}.`,
          ),
          'bad',
        );
        break;
      case 'tilt':
        addLog(about(e, `It tilted its head: it isn't sure what "${e.shown}" means.`), 'pet');
        break;
      case 'cryword': {
        // Its word for a cry ("good", "no"), heard: a little of the feeling, fading if you never back it with Pat or Scold.
        // Said once, the first time it has worn below half.
        const was = cryPull.get(e.word) ?? 1;
        cryPull.set(e.word, e.pull);
        if (e.pull < 0.5 && was >= 0.5) addLog(`"${e.shown}" means less to it now: back it up with ${e.kind === 'hurt' ? 'Scold' : 'Pat'} now and then.`);
        break;
      }
      case 'yelped':
        // (With a word for the cry, the "It said: ouch!" line already says it.)
        if (!e.word) addLog(about(e, e.kind === 'hurt' ? 'It yelped: that hurt.' : 'It squealed with delight.'), e.kind === 'hurt' ? 'bad' : 'learned');
        break;
      case 'effect':
        addLog(about(e, `It ${e.note}.`));
        break;
      case 'health':
        if (!e.ill) addLog(about(e, 'It is well again.'), 'learned');
        break;
      case 'low':
        if (e.on) addLog(about(e, `It has sunk into ${e.state}: it has been ${FEELING_WORDS[e.drive] ?? e.drive} too long.`), 'bad');
        else addLog(about(e, `It is over its ${e.state}.`), 'learned');
        break;
      case 'dying':
        addLog(about(e, `It can't take much more: it is as ${FEELING_WORDS[e.drive] ?? e.drive} as it can be.`), 'bad');
        break;
      case 'died':
        addLog(about(e, 'It has died.', true), 'bad');
        // (With two, the notice waits until the last has gone: C1a.)
        if (latest && living(latest).length === 0) {
          stopTune();
          showDeath(latest);
        }
        break;
      case 'sob':
        addLog(about(e, 'It sobbed.'), 'pet');
        break;
      case 'music':
        if (e.on) {
          addLog(e.by === 'you' ? 'You pressed the jambox: music!' : about(e, 'It pressed the jambox: music!'), e.by === 'you' ? 'you' : 'learned');
          if (!paused) playTune();
        } else {
          if (e.by === 'you') addLog('You turned the jambox off.', 'you');
          else if (e.by === 'it') addLog(about(e, 'It turned the jambox off.'), 'learned');
          else addLog('The music stopped.');
          stopTune();
        }
        break;
      case 'thrown':
        if (latest) thrownAt.set(latest.objects.find((o) => o.kind === e.kind)?.id ?? -1, performance.now());
        break;
      case 'selfcare':
        if (e.verb === 'eat') addLog(about(e, 'It was hungry and fed itself, without being told.'), 'learned');
        break;
      case 'sleep':
        if (e.asleep) addLog(about(e, 'It fell asleep.'), 'pet');
        else if (e.by === 'you') addLog(latest && twoAlive(latest) ? `You woke ${nameOf(latest, critterOf(e) ?? latest.critters[0])} up.` : 'You woke it up.', 'you');
        else if (e.by === 'other') addLog(about(e, 'It was woken by the other critter.'), 'bad');
        break;
      case 'handfed':
        addLog(latest && twoAlive(latest) ? `You held the food out and ${nameOf(latest, critterOf(e) ?? latest.critters[0])} took it from your hand.` : 'You held the food out and it took it from your hand.', 'you');
        break;
      case 'moved': {
        const name = thingWord(e.kind);
        const up = e.on;
        // (R1: or on a shelf.)
        addLog(up ? `You put the ${name} up on the platform.` : e.shelf ? `You put the ${name} on the ${e.shelf} shelf.` : e.wall ? `You put the ${name} in the ring on the wall.` : `You moved the ${name}.`, 'you');
        break;
      }
      case 'holding':
        // (Not when it is you who took it: "You moved the..." says so.)
        if (!e.held && !events.some((x) => x.type === 'moved' || x.type === 'toggled')) addLog(about(e, `It let go of the ${e.kind === 'jack' ? 'jack-in-the-box' : e.kind}.`));
        break;
      case 'toggled':
        if (e.kind === 'candle') addLog(e.state === 'lit' ? 'You lit the candle.' : 'You blew the candle out.', 'you');
        else if (e.kind === 'jack') addLog('You shut the jack-in-the-box.', 'you');
        else if (e.kind === 'soup') addLog('You filled the soup bowl.', 'you');
        else if (e.kind === 'urn') addLog('You filled the water urn.', 'you');
        else if (e.kind === 'torch') addLog(e.state === 'lit' ? 'You lit the torch.' : 'You put the torch out.', 'you');
        // (When it switches the lamp itself, its own line says so.)
        else if (e.kind === 'lamp' && e.by !== 'it') addLog(e.state === 'on' ? 'You switched the lava lamp on.' : 'You switched the lava lamp off.', 'you');
        // (H3.)
        else if (e.kind === 'icebox') addLog(e.state === 'on' ? 'You switched the ice box on: it cools what is in it.' : 'You switched the ice box off: it only keeps things now.', 'you');
        else if (e.kind === 'fan') addLog(e.state === 'on' ? 'You switched the fan bot on: it cools the air below it.' : e.state === 'flying' ? 'The fan bot is flying along the room.' : 'You switched the fan bot off.', 'you');
        break;
      case 'fire':
        // (H1: the lit torch lights the candle as it comes close, and keeps the cauldron lit while it stays.)
        if (e.kind === 'candle') addLog('The torch lit the candle.');
        else if (e.kind === 'cauldron') addLog(e.lit ? 'The cauldron is lit: the torch is close.' : 'The cauldron\'s fire went out: the lit torch is too far from it. The pot stays warm a while, then cools.');
        break;
      case 'filled':
        // (11/22: the soup is as warm as the pot: hot, tepid from a cooling pot, or cold.)
        addLog(e.hot ? 'The cauldron filled the soup bowl: hot soup.' : (e.temp ?? 0) >= (latest?.critters[0]?.genome.heat.bandLow ?? 1 / 3) ? 'The cauldron filled the soup bowl: tepid soup (the pot is cooling).' : 'The cauldron filled the soup bowl: cold soup (the pot is cold).');
        break;
      case 'grew':
        // (Cut back to a sprout, it ate the flower: the meal's own line says so.)
        if (e.stage === 'flower') addLog('The plant is in flower!', 'learned');
        // (H2b: its fruit, and the flower going.)
        else if (e.stage === 'one fruit') addLog('A fruit is growing on the plant.');
        else if (e.stage === 'two fruit') addLog('A second fruit is growing on the plant.');
        else if (e.stage === 'spent') addLog('The flower is over: the plant will bud again.');
        else if (e.stage === 'one fruit left') break;
        else if (e.stage !== 'sprout') addLog(`The plant grew: it is ${e.stage === 'leafy' ? 'leafy' : `a ${e.stage}`} now.`);
        break;
      case 'watered':
        addLog(e.by === 'you' ? 'You watered the plant.' : about(e, 'It watered the plant!'), e.by === 'you' ? 'you' : 'learned');
        break;
      case 'glimmer':
        // Two things that go together: the log says so once it was the critter's doing, or the plant under a window.
        if (e.pair === 'plant and window') addLog('The plant glimmers under the window: it grows faster there.');
        else if (e.pair === 'doll and bed' && e.by === 'it') addLog(about(e, 'It put the doll by the bed. They glimmer.'), 'learned');
        else if (e.pair === 'doll and bed') addLog('The doll and the bed glimmer: they go together.');
        break;
      case 'squeak':
        // (Every critter hears a squeak: once is enough in the log, the selected one's start, or the first's.)
        if (squeaked) break;
        squeaked = true;
        playSqueak();
        addLog(
          `${e.by === 'you' ? 'You squeezed the doll.' : 'The doll squeaked.'} ${e.fright >= 0.15 ? 'It jumped!' : e.fright >= 0.05 ? 'It flinched.' : 'It barely noticed.'}`,
          e.by === 'you' ? 'you' : undefined,
        );
        break;
      case 'fell':
        // (R1: or off the ladder or the high shelf, a small knock.)
        addLog(about(e, `It fell off the ${e.from ?? 'platform'}!`), 'bad');
        break;
      case 'unseen':
        // A tap on a thing it can't see from where it is: no pointing (thirteenth pass). Its button still works.
        // (With two, only the selected one's says so: the other may see it, or not.)
        if (latest && typeof e.who === 'number' && e.who !== latest.selected) break;
        unseenHintUntil = performance.now() + UNSEEN_HINT_MS;
        addLog(about(e, `It can't see the ${thingWord(e.kind)} from here.`));
        break;
      case 'reward':
        if (e.source === 'a pat') addLog(latest && twoAlive(latest) ? `You patted ${nameOf(latest, critterOf(e) ?? latest.critters[0])}.` : 'You patted it.');
        break;
      case 'punishment':
        if (e.source === 'a scolding') addLog(latest && twoAlive(latest) ? `You scolded ${nameOf(latest, critterOf(e) ?? latest.critters[0])}.` : 'You scolded it.', 'bad');
        break;
      // (H2a: the bread box, the fountain and the ice box.)
      case 'pressed':
        if (!e.gave) clunk.at = performance.now() / 1000;
        if (e.by === 'you') addLog(e.gave ? 'You pressed the bread box, and out came a loaf of bread.' : 'You pressed the bread box: clunk. A loaf is already out.', 'you');
        else addLog(e.gave ? 'It pressed the bread box, and out came a loaf of bread!' : 'It pressed the bread box: clunk, nothing came out.', e.gave ? 'learned' : undefined);
        break;
      case 'urnFilled':
        addLog('The fountain filled the water urn.');
        break;
      case 'icebox':
        addLog(e.put ? `You put the ${thingWord(e.kind)} in the ice box.` : `You took the ${thingWord(e.kind)} out of the ice box.`, 'you');
        break;
      // (H3: the fan bot blowing out a flame it came over.)
      case 'blownOut':
        addLog(`The fan bot blew out the ${e.kind === 'torch' ? 'torch' : 'candle'}.`);
        break;
      // (H2b: the fruit falling, going overripe and going; a fever coming on and passing.)
      case 'fruit':
        addLog(e.what === 'fell' ? 'A ripe fruit fell from the plant.' : e.what === 'overripe' ? 'A fruit has gone overripe: wrinkled, with flies over it.' : 'The overripe fruit is gone.');
        break;
      case 'sick':
        addLog(about(e, e.on ? 'It has a fever: it feels hot and achy. Rest, away from the fire, helps.' : 'Its fever is over.'), e.on ? 'bad' : undefined);
        break;
    }
  }
}

/** What the log calls a thing. */
function thingWord(kind: string): string {
  return kind === 'jack' ? 'jack-in-the-box' : kind === 'lamp' ? 'lava lamp' : kind === 'food' ? 'apple' : kind === 'soup' ? 'soup bowl' : kind === 'urn' ? 'water urn' : kind === 'breadbox' ? 'bread box' : kind;
}

// --- H2a: the bread box's button, the urn's (debug only now), and the ice box ---------------------------------

/** A drag from the ice box takes out what is in it (set on the press, used when the drag begins). */
let pressFromIcebox = false;

/** Would this thing go in the ice box: small enough, not a lit candle, not in it already, and there is room? */
function fitsIcebox(s: SimState, id: number): boolean {
  const o = s.objects.find((t) => t.id === id);
  const holds = s.critters[0].genome.world.iceboxHolds;
  return !!o && canGoInIcebox(o.kind) && !(o.kind === 'candle' && o.state === 'lit') && !inIcebox(s, id) && (s.icebox?.length ?? 0) < holds;
}

el('breadbox').addEventListener('click', () => {
  const o = thingOf('breadbox');
  if (o && latest && living(latest).length > 0) client.send({ type: 'toggle', id: o.id });
});

/** The bread box's button, and the urn's: since H2a the fountain fills the urn, so its refill button is for debugging. */
function updateSourceTools(s: SimState): void {
  const debug = el<HTMLInputElement>('debug').checked;
  badgeOptions.debug = debug;
  const box = s.objects.find((o) => o.kind === 'breadbox');
  const button = el<HTMLButtonElement>('breadbox');
  button.hidden = !box;
  label(button, box?.state === 'given' ? 'Press the bread box (a loaf is out, so it will only clunk)' : 'Press the bread box: a loaf of bread comes out');
  if (s.objects.some((o) => o.kind === 'urn')) el<HTMLButtonElement>('urn').hidden = !debug;
}

// --- Hint: the one next thing to try ---------------------------------------------------------

/** A tap on a thing out of its sight: the hint says so for a few seconds (thirteenth pass). */
const UNSEEN_HINT = "It can't see that from here. Tap something nearer, or drag it closer. (Its button still works.)";
const UNSEEN_HINT_MS = 4000;
let unseenHintUntil = 0;

/**
 * A tap on the empty soup bowl or the empty urn (11/22, Rob couldn't find how to refill them): the hint says where to take
 * it, for a few seconds. Their refill buttons are for debugging.
 */
const REFILL_HINT_MS = 7000;
let refillHint = '';
let refillHintUntil = 0;
function hintForTapped(id: number): void {
  const o = latest?.objects.find((t) => t.id === id);
  const text =
    o?.kind === 'soup' && o.state === 'empty'
      ? 'Empty: drag it right next to the cauldron and it refills in a few seconds.'
      : o?.kind === 'urn' && o.state === 'empty'
        ? 'Empty: drag it next to the fountain, by the bed, to refill it.'
        : '';
  refillHint = text;
  refillHintUntil = text ? performance.now() + REFILL_HINT_MS : 0;
}

const DOING: Record<string, string> = {
  wait: 'waiting',
  come: 'coming over',
  leave: 'walking away',
  push: 'pushing',
  hit: 'hitting',
  eat: 'eating',
  rest: 'resting',
  jump: 'jumping',
  look: 'having a look',
  grab: 'picking something up',
  carry: 'carrying something',
  drop: 'putting something down',
  sleep: 'going to sleep',
  'wake up': 'waking up',
  climb: 'climbing up',
  descend: 'climbing down',
  throw: 'throwing something',
};

/** Things it threw, and when (for the arc they fly in). */
const thrownAt = new Map<number, number>();

/**
 * The jambox's tune: a short, soft melody made on the spot (no sound files), played over and over while it plays.
 * Like the squeak, silent until the first touch of the page.
 */
let tuneTimer = 0;
const TUNE: [number, number][] = [
  [523.25, 0.3], [659.25, 0.3], [783.99, 0.3], [659.25, 0.3], [698.46, 0.45], [587.33, 0.3], [523.25, 0.6],
  [392.0, 0.3], [440.0, 0.3], [523.25, 0.3], [587.33, 0.3], [659.25, 0.6], [523.25, 0.6],
];
/** The notes of the phrase now scheduled, and when (audio time) it ends. A new phrase never starts before that. */
let phraseNodes: OscillatorNode[] = [];
let phraseEnd = 0;
function playPhrase(): void {
  if (!audio || audio.state !== 'running') return;
  try {
    // Never on top of a phrase already scheduled: it starts when that one ends (or now, if it is over).
    let t = Math.max(audio.currentTime + 0.05, phraseEnd);
    phraseNodes = phraseNodes.filter((o) => o.context.currentTime < phraseEnd);
    for (const [freq, len] of TUNE) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.035, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + len * 0.9);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + len);
      phraseNodes.push(osc);
      t += len;
    }
    phraseEnd = t;
  } catch {
    // No sound here: the notes on the jambox still show it playing.
  }
}
function jamPlaying(): boolean {
  return !!latest && living(latest).length > 0 && latest.objects.find((o) => o.kind === 'jambox')?.state === 'playing';
}
function playTune(): void {
  stopTune();
  playPhrase();
  const phraseMs = TUNE.reduce((a, [, len]) => a + len, 0) * 1000;
  tuneTimer = window.setInterval(() => {
    if (!jamPlaying() || document.hidden || paused) return stopTune();
    playPhrase();
  }, phraseMs);
}
function stopTune(): void {
  window.clearInterval(tuneTimer);
  tuneTimer = 0;
  // Silence what is already scheduled too (paused, or turned off, mid-phrase).
  for (const osc of phraseNodes) {
    try {
      osc.stop();
    } catch {
      // Already over.
    }
  }
  phraseNodes = [];
  phraseEnd = 0;
}
/**
 * Keep the tune in step with the game: playing while the box plays, the game is running and in view; silent otherwise.
 * It also starts the tune for a box that was already playing when a save loaded, once the player has touched the page
 * (browsers allow sound only after that), and again after Resume.
 */
function syncTune(): void {
  const want = jamPlaying() && !paused && !document.hidden;
  if (!want) {
    if (tuneTimer) stopTune();
    return;
  }
  if (tuneTimer || !audio || audio.state !== 'running') return;
  playTune();
}

/**
 * The doll's squeak: a short rising chirp, made on the spot (no sound files). Browsers (Safari on a phone most of all)
 * only let a page make sound once the player has touched it, from inside that touch: so the sound is switched on at
 * the first press anywhere on the page, and a squeak before that is silent.
 */
let audio: AudioContext | null = null;
function unlockAudio(): void {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
  } catch {
    // No sound in this browser.
  }
}
document.addEventListener('pointerdown', unlockAudio, { capture: true });
function playSqueak(): void {
  if (!audio || audio.state !== 'running') return;
  try {
    const t = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(900, t);
    osc.frequency.exponentialRampToValueAtTime(1700, t + 0.08);
    osc.frequency.exponentialRampToValueAtTime(1200, t + 0.16);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + 0.22);
  } catch {
    // No sound here (an old browser, or sound blocked): the log and the picture still say it squeaked.
  }
}

/** The hint as plain text. Parts wrapped in *stars* are shown bold. */
function hintFor(t: Thinking): string {
  const known = t.words.filter((w) => w.known);
  const nouns = known.filter((w) => w.meaning?.kind === 'noun');
  const verbs = known.filter((w) => w.meaning?.kind === 'verb');
  const name = known.find((w) => w.meaning?.kind === 'who');
  const wordFor = (kind: 'noun' | 'verb', what: string): string | null =>
    known.find((w) => w.meaning?.kind === kind && w.meaning.name === what)?.shown ?? null;
  const level = (drive: string): number => t.drives.find((d) => d.name === drive)?.level ?? 0;
  // Gone, or close to it: nothing else matters.
  if (t.dead) return `It has died: it was too ${t.dead.feeling} for too long. Press *Start a new pet* when you're ready.`;
  if (t.dying) {
    return `It is as ${t.dying.feeling} as it can be, and can't take much more (about ${Math.max(1, Math.ceil(t.dying.secondsLeft))} s while you watch). ${remedy(t, t.dying.drive, wordFor('verb', 'sleep'))}`;
  }
  if (t.guessing) {
    const feedTip = level('hunger') >= 0.6 && !wordFor('verb', 'eat') ? ' If you meant eating, *drag the food to it*.' : '';
    return `It's trying things to work out "${t.guessing}". *Press Pat the moment it does what you meant.* Scold means "no, not that".${feedTip}`;
  }
  if (t.unsureOf) {
    return `It's unsure about "${t.unsureOf}". *Press Pat* to say "yes, that". Or click the thing and say it once more.`;
  }
  // Asleep: a word or a pat stirs it, and it may get up. That is how "wake up" gets a meaning.
  if (t.asleepFor !== null) {
    const wake = wordFor('verb', 'wake up');
    const left = Math.max(1, Math.round(t.asleepFor));
    if (wake) return `It's asleep (it wakes by itself in about ${left} s). Say *${wake}* to wake it.`;
    return `It's asleep (it wakes by itself in about ${left} s). To teach *wake up*: say *wake up*. Talking stirs it; if it gets up, press *Pat*. If it sleeps on, say it again.`;
  }
  // Tapped: the next word is about the pet itself. Until it has a name, that is its name, whatever it feels.
  if (t.selected) {
    if (!name) return 'You tapped it: the next word is *its name*. Say the name, then press *Pat*.';
    return t.feeling
      ? `You tapped it, and it is feeling ${t.feeling.adjective}. Say a word for that, then press *Pat*.`
      : 'You tapped it: the next word is about the pet itself. Say it, then press *Pat*.';
  }
  const anyFeelingWord = known.some((w) => w.meaning?.kind === 'feel');
  // "Plainly" is the pet's own level for treating a word as being about the feeling. A tap means its name until it has one.
  const plainFeeling = name && t.feeling && t.feeling.plain && !t.feeling.wordKnown && !anyFeelingWord ? t.feeling : null;
  const teachFeeling = plainFeeling
    ? `*tap the pet*, say *${plainFeeling.adjective}*, then press *Pat*`
    : '';
  // A need comes before the next lesson.
  // An ill pet only mends once its needs are well down, so the hints start sooner for it.
  if (level('hunger') >= (t.ill ? 0.5 : 0.6) && !(t.doing === 'eat' && t.lookingAt === 'food')) {
    const eat = wordFor('verb', 'eat');
    const food = wordFor('noun', 'food');
    const state = t.lows.some((l) => l.drive === 'hunger') ? "It's in a stupor because it has gone hungry too long." : "It's hungry. It will bite things to find out what is food.";
    if (eat && food) {
      const more = plainFeeling?.drive === 'hunger' ? ` Or teach it to say so: ${teachFeeling}.` : '';
      return `${state} Tell it: *${eat} ${food}*.${more}`;
    }
    if (eat) return `${state} Tell it: *${eat}*. Or *drag the food to it*.`;
    return `${state} *Drag the food to it* and it will eat from your hand. While it chews, say *eat* and press *Pat*.`;
  }
  if (level('tiredness') >= (t.ill ? 0.5 : 0.75) && !(t.doing === 'rest' || t.doing === 'sleep')) {
    const sleep = wordFor('verb', 'sleep') ?? wordFor('verb', 'rest');
    const bed = wordFor('noun', 'bed');
    // (Rob, 11/20: by itself it only goes to sleep somewhere dark and quiet. Say what is keeping it off the bed.)
    if (t.bedKeptAwakeBy) {
      const [reason, fix] = keptAwake(t.bedKeptAwakeBy);
      const tell = sleep ? `tell it *${sleep}${bed ? ` ${bed}` : ''}*` : 'teach it a word for sleeping';
      return `It's worn out, and it won't go to sleep on the bed by itself while ${reason}. ${capFirst(fix ? `${fix}, or ${tell}` : tell)}.`;
    }
    if (sleep) {
      const more = plainFeeling?.drive === 'tiredness' ? ` Or teach it to say so: ${teachFeeling}.` : '';
      return `It's worn out. Tell it: *${sleep}${bed ? ` ${bed}` : ''}*.${more}`;
    }
    return "It's worn out. Teach it a word for sleeping: say *sleep* with nothing clicked, and *pat it the moment it curls up to sleep*.";
  }
  // In a low state (other than from hunger or tiredness, which have their own hints above): what helps.
  const low = t.lows.find((l) => l.drive !== 'hunger' && l.drive !== 'tiredness' && level(l.drive) > 0.6);
  if (low) return `It's in ${low.state}: it has been ${low.feeling} too long. ${remedy(t, low.drive, wordFor('verb', 'sleep'))}`;
  // It just cried out and has no word for that cry: a word said now, and a pat, becomes its word for it.
  if (t.yelp && !t.yelp.wordKnown && t.yelp.recent && known.length > 0 && !t.ill) {
    const hurt = t.yelp.name === 'hurt';
    // (Pass 15: no pat needed. Said straight after the cry a few times, the word becomes its word for it, and then saying
    // it works a little like the button. A word it doesn't know yet, since one it uses has to lose its meaning first.)
    return `It just ${hurt ? 'yelped' : 'squealed'}. *Say a word it doesn't know right now* (like *${hurt ? 'no' : 'good'}*). Do it each time it ${hurt ? 'yelps' : 'squeals'}: after about three, saying it works a little like *${hurt ? 'Scold' : 'Pat'}*.`;
  }
  if (level('loneliness') >= 0.6 && name && !t.ill && t.lookingAt !== 'hand') {
    return `It's lonely. Hold your pointer over the room (on a phone, touch the floor) and say *${name.shown}*: it comes to your hand. A pat helps too.`;
  }
  if (t.ill) {
    const names = [...new Set(t.lows.map((l) => l.state))].join(' and ');
    return `It's still in ${names}, but it has what it needs now. Give it a little while (soup helps it get over it faster).`;
  }
  if (known.length === 0) {
    return 'It knows no words yet. Give it a name: *tap the pet*, say a name (type it and press Enter, or use the mic), then press *Pat*.';
  }
  if (!name) {
    return 'Give it a name: *tap the pet*, say the name, then press *Pat*.';
  }
  if (nouns.length === 0) {
    return `It knows its name, "${name.shown}". Now a thing: *click the ball*, say *ball*, then press *Pat*.`;
  }
  if (verbs.length === 0) {
    return `It knows "${known[0].shown}". Now an action: *don't click anything*, just say a word like *push* or *sleep*. It will start trying things (right now it is ${DOING[t.doing] ?? t.doing}). *Pat it the moment it does what you meant.*`;
  }
  if (plainFeeling) {
    return `It's feeling ${plainFeeling.adjective}. To teach it a word for that: ${teachFeeling}.`;
  }
  if (nouns.length > 0) {
    return `Try *${name.shown} ${verbs[0].shown} ${nouns[0].shown}*. Two words can be one: try teaching *lie down* or *wake up*. Scold it when it does something you don't want.`;
  }
  return 'Click a thing and say its name. Say a word with no click to teach an action, then pat when it gets it right.';
}

/** What helps each feeling, for the hints. */
const REMEDY: Record<string, string> = {
  hunger: '*Drag the apple to it*, or give it soup.',
  tiredness: 'Let it sleep: the bed is best. A *Pat* helps a little.',
  boredom: 'Give it something to do: the ball, *switch the lava lamp on*, or *press the jambox*.',
  loneliness: '*Pat it*, hold your pointer by it, or *squeeze the doll*.',
  distress: 'Soup calms it, and so do a squeak of the doll, the trampoline and music.',
  pain: 'Soup is the best thing for it. Resting on the bed helps slowly.',
  fear: '*Pat it*, or hold your pointer by it. Cuddling the doll, sleep and soup help too.',
};

/**
 * What to do about a feeling. For tiredness, when something keeps it from going to sleep on the bed by itself (Rob,
 * 11/20: it only sleeps by itself somewhere dark and quiet), name it and say how to fix it.
 */
function remedy(t: Thinking, drive: string, sleepWord: string | null): string {
  if (drive !== 'tiredness' || !t.bedKeptAwakeBy) return REMEDY[drive] ?? '';
  const [reason, fix] = keptAwake(t.bedKeptAwakeBy);
  const tell = sleepWord ? `say *${sleepWord}*` : 'teach it a word for sleep';
  return `It won't go to sleep on the bed by itself while ${reason}: ${fix ? `${fix}, or ${tell}` : tell}. By itself it only sleeps somewhere dark and quiet.`;
}

/**
 * What keeps it from going to sleep on the bed by itself, in words, and what the player can do about it. (A thing's
 * light or sound does it, from its `senses`: a new thing that gives off either gets the plain words below until it has
 * its own here.)
 */
const KEPT_AWAKE_BY: Partial<Record<NonNullable<Thinking['bedKeptAwakeBy']>, [string, string | null]>> = {
  lamp: ["the lava lamp's light is on the bed", '*switch the lava lamp off*'],
  candle: ["the candle's light reaches the bed", '*blow the candle out*'],
  jambox: ['the music is playing near the bed', '*turn the jambox off*'],
  window: ['the bed is by a window', null],
};
const keptAwake = (by: NonNullable<Thinking['bedKeptAwakeBy']>): [string, string | null] =>
  KEPT_AWAKE_BY[by] ?? [`the ${by} is too near the bed`, `*move the ${by} away*`];

/** "*switch it off*" → "*Switch it off*". */
const capFirst = (text: string): string => text.replace(/^(\*?)(.)/, (_, star: string, c: string) => star + c.toUpperCase());

/** Show a hint, turning *starred* parts bold without ever treating player text as HTML. */
function showHint(text: string): void {
  const box = el('hint');
  box.textContent = '';
  text.split('*').forEach((part, i) => {
    if (!part) return;
    if (i % 2 === 1) {
      const b = document.createElement('b');
      b.textContent = part;
      box.append(b);
    } else box.append(part);
  });
}

// --- Frames ------------------------------------------------------------------------------

// The forget × is a debugging tool behind its own switch (pass 15: a wrong word is fixed with pat and scold now).
const DEBUG_KEY = 'critters.debug';
const debugBox = el<HTMLInputElement>('debug');
try {
  debugBox.checked = localStorage.getItem(DEBUG_KEY) === '1';
} catch {
  // Storage is unavailable: the switch starts off.
}
debugBox.addEventListener('change', () => {
  tellOdd();
  try {
    localStorage.setItem(DEBUG_KEY, debugBox.checked ? '1' : '0');
  } catch {
    // Not remembered: fine.
  }
});
const panel = new Panel((word) => client.send({ type: 'forget', word }), () => debugBox.checked);
let previous: Previous | null = null;
let current: Previous | null = null;
let lastPanelAt = 0;
let lastSaveAt = 0;
let lastHint = '';

function save(): void {
  try {
    localStorage.setItem(SAVE_KEY, client.save());
  } catch {
    // Private window or storage full: the pet just won't be remembered.
  }
  lives?.save();
}

// --- Play reports (11/23): one record for each critter's life (lives.ts), and where they can go (cloud.ts) -----------

const LIVES_KEY = 'critters.lives.v1';
const REPORTS_KEY = 'critters.reports';
const WHERE = whereFrom(navigator.userAgent, navigator.maxTouchPoints);
/** Not on a seeded page: it isn't a pet of yours, and nothing of it is saved. */
const lives = seedParam === null ? new Lives({ get: () => localStorage.getItem(LIVES_KEY), set: (t) => localStorage.setItem(LIVES_KEY, t) }, { build: BUILD, where: WHERE }) : null;
let cloud: Cloud | null = null;
/** What the player chose, kept in this browser: null until they have. */
let reportsChoice: boolean | null = null;
try {
  const kept = localStorage.getItem(REPORTS_KEY);
  reportsChoice = kept === 'yes' ? true : kept === 'no' ? false : null;
} catch {
  // Storage is unavailable: it asks again next time.
}

function tellOdd(): void {
  lives?.setOdd(SPEEDS[speedIndex] !== 1 || debugBox.checked);
}
tellOdd();

const REPORT_STATUS: Record<CloudStatus, string> = {
  none: 'This page can\'t send them by itself. Copy one below and paste it to whoever gave you the game.',
  ask: 'Nothing is sent unless you turn this on.',
  off: 'Off: nothing is sent.',
  on: 'On: sent about once a minute while you play.',
  refused: 'This page isn\'t allowed to send them from here. Copy one below and paste it to whoever gave you the game.',
};

function onReportStatus(status: CloudStatus, owner: boolean): void {
  el('reportstatus').textContent = REPORT_STATUS[status];
  el('reportown').hidden = !owner;
  const canSend = status === 'ask' || status === 'off' || status === 'on';
  el('reportsendrow').hidden = !canSend;
  el<HTMLInputElement>('reportsend').checked = status === 'on';
  el('reportask').hidden = status !== 'ask' || askPutOff;
}
let askPutOff = false;

function chooseReports(on: boolean): void {
  reportsChoice = on;
  try {
    localStorage.setItem(REPORTS_KEY, on ? 'yes' : 'no');
  } catch {
    // Not remembered: it asks again next time.
  }
  cloud?.chosen();
}
el<HTMLInputElement>('reportsend').addEventListener('change', () => chooseReports(el<HTMLInputElement>('reportsend').checked));
el('reportyes').addEventListener('click', () => chooseReports(true));
el('reportno').addEventListener('click', () => {
  askPutOff = true;
  chooseReports(false);
});

// --- Critters this browser forgot (11/23): Claude's iPhone app keeps nothing between openings. The owner's page finds the
// newest copy from the same kind of place (cloud.ts). Untouched, the newborn makes way at once; otherwise it asks.

let offered: KeptCopy | null = null;
let broughtBack = false;

function copyTime(copy: KeptCopy): string {
  return new Date(copy.updatedAt).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });
}

function bringBack(copy: KeptCopy): boolean {
  let tick: number;
  try {
    const s = deserialize(copy.text);
    // (Nobody left alive in it: nothing to bring back.)
    if (living(s).length === 0) return false;
    tick = s.tick;
    client.load(copy.text);
  } catch {
    return false;
  }
  lives?.rejoin({ browser: copy.browser, room: copy.room, open: copy.open, records: copy.records, tick });
  broughtBack = true;
  client.send({ type: 'seen', on: !document.hidden });
  previous = null;
  closeBadges();
  stopTune();
  el('death').hidden = true;
  el('log').textContent = '';
  save();
  return true;
}

function onCopy(copy: KeptCopy): void {
  if (touched) {
    try {
      if (living(deserialize(copy.text)).length === 0) return;
    } catch {
      return;
    }
    offered = copy;
    el('copytext').textContent = `This app forgot your critters. A copy from ${copyTime(copy)} was kept. Bring them back in place of this newborn?`;
    el('copyask').hidden = false;
  } else if (bringBack(copy)) showNotice(`This app forgot your critters, so they were brought back from the copy kept ${copyTime(copy)}.`);
}
el('copyyes').addEventListener('click', () => {
  if (offered) bringBack(offered);
  offered = null;
  el('copyask').hidden = true;
});
el('copyno').addEventListener('click', () => {
  offered = null;
  el('copyask').hidden = true;
});

/** Put the newest reports on the clipboard, or (where the page may not) show them selected, ready to copy by hand. */
async function copyReports(button: HTMLElement): Promise<void> {
  if (!lives) return;
  const text = lives.reportText();
  const label = button.dataset.label ?? (button.dataset.label = button.textContent ?? '');
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied';
    setTimeout(() => {
      button.textContent = label;
    }, 2500);
  } catch {
    const box = el<HTMLTextAreaElement>('reporttext');
    el<HTMLDetailsElement>('playreports').open = true;
    box.hidden = false;
    box.value = text;
    box.scrollIntoView({ block: 'center' });
    box.focus();
    box.select();
    el('reportstatus').textContent = 'Copying isn\'t allowed here: the report is in the box below, selected. Copy it from there.';
  }
}
for (const id of ['reportcopy', 'deathcopy']) el(id).addEventListener('click', () => void copyReports(el(id)));
el('playreports').hidden = lives === null;
el('deathcopy').hidden = lives === null;

fitCanvas();
window.addEventListener('resize', fitCanvas);
// The death clock counts only while the game is in view (Rob, 11/20). (And while the tab is hidden the browser stops
// the page's frames altogether, so the simulation doesn't run then: see "Twelfth pass" in NOTES.md.)
client.send({ type: 'seen', on: !document.hidden });

// (Where the page has a database, the published phone copy, the records go there: see cloud.ts. Anywhere else this does
// nothing. Not for a seeded page.)
if (lives) {
  void startCloud({
    state: () => latest,
    saveText: () => client.save(),
    nameOf: (s, id) => nameOf(s, s.critters.find((c) => c.id === id) ?? s.critters[0], true),
    lives,
    build: BUILD,
    where: WHERE,
    choice: () => reportsChoice,
    onStatus: onReportStatus,
    forgot: startedWithNone,
    onCopy,
    worthKeeping: () => !startedWithNone || broughtBack || touched || (latest?.tick ?? 0) > 180 * TICK_HZ,
  })
    .then((c) => {
      cloud = c;
    })
    .catch(() => undefined);
}

client.start(onFrame, (error) => {
  console.error('Critters: the simulation stopped, starting a new pet.', error);
  lives?.roomGone('crash');
  previous = null;
  current = null;
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Storage is unavailable: nothing to clear.
  }
  addLog('Something went wrong with the saved pet, so this is a new one.', 'bad');
});

function thrownSeconds(now: number): Map<number, number> {
  const out = new Map<number, number>();
  for (const [id, at] of thrownAt) {
    const age = (now - at) / 1000;
    if (age > 1) thrownAt.delete(id);
    else out.set(id, age);
  }
  return out;
}

function onFrame(frame: Frame): void {
  latest = frame.state;
  if (frame.ticked) {
    lives?.frame(frame.state, frame.events);
    // A death is written and sent at once: the page is often closed right after.
    if (frame.events.some((e) => e.type === 'died')) {
      lives?.save();
      cloud?.flush();
    }
  }
  // It has died (now, or before the page was closed): the notice, with a new pet when you are ready.
  if (living(frame.state).length === 0 && el('death').hidden) showDeath(frame.state);
  if (frame.ticked || !current) {
    previous = current ?? snapshotPositions(frame.state);
    current = snapshotPositions(frame.state);
  }
  logEvents(frame.events);

  const now = performance.now();
  // The room may have scrolled under a pointer that kept still: the hand, and a thing being dragged, stay under it.
  if (lastPointer && (overRoom || dragging)) {
    const p = stagePoint(lastPointer);
    hover = p;
    if (overRoom) handAt(p);
    if (dragging) dragging = { ...dragging, x: p.x, y: p.y };
  }
  // Dragging a thing to the edge of the window scrolls the room that way.
  if (dragging && hover) {
    const edge = viewW * 0.08;
    if (hover.x < camX + edge) setCam(camX - 12, true);
    else if (hover.x > camX + viewW - edge) setCam(camX + 12, true);
  }
  followPet(frame.state);
  draw(ctx, frame.state, {
    time: now / 1000,
    alpha: frame.alpha,
    previous: previous ?? current,
    listening:
      typing ||
      hearing ||
      (selectedCritter(frame.state).lang.listening.tick >= 0 && frame.state.tick - selectedCritter(frame.state).lang.listening.tick < TICK_HZ),
    playerSaid: playerSaid ? { text: playerSaid.text, age: (now - playerSaid.at) / 1000 } : null,
    dragging,
    hover,
    camX,
    viewW,
    openBadge: openBadge && now < openBadge.until ? openBadge.id : null,
    patBadge: badgeNow(frame.state, now),
    names: namesOf(frame.state),
    thrown: thrownSeconds(now),
  });
  drawMinimap(mctx, frame.state, camX, viewW, minimap.clientWidth, minimap.clientHeight);
  drawPortrait(frame.state, now / 1000);

  // The panel is text and bars: five updates a second is plenty.
  if (now - lastPanelAt > 200) {
    lastPanelAt = now;
    panel.update(frame.thinking, (id) => nameOf(frame.state, frame.state.critters.find((c) => c.id === id) ?? frame.state.critters[0]));
    updateRoomTools(frame.state);
    updateSourceTools(frame.state);
    syncTune();
    updateCard();
    const hint = now < refillHintUntil ? refillHint : now < unseenHintUntil ? UNSEEN_HINT : hintFor(frame.thinking);
    if (hint !== lastHint) {
      lastHint = hint;
      showHint(hint);
    }
  }
  if (now - lastSaveAt > 5000 && seedParam === null) {
    lastSaveAt = now;
    save();
  }
}

document.addEventListener('visibilitychange', () => {
  client.send({ type: 'seen', on: !document.hidden });
  if (document.hidden && seedParam === null) save();
  syncTune();
});

// While developing only: lets the browser console read the pet's state. Read-only by convention.
if (import.meta.env.DEV) {
  Object.defineProperty(window, '__critters', { value: { state: () => latest }, configurable: true });
}

// A small link to the dashboard's things tab (where the numbers can be edited) while the dev server is running (nothing of it in a built copy).
if (import.meta.env.DEV) {
  const tools = document.querySelector('.top .tools');
  if (tools) {
    const a = document.createElement('a');
    a.href = '/dashboard/#things';
    a.target = '_blank';
    a.textContent = 'Effects';
    a.title = 'Change what each thing does to its feelings, in the dashboard (dev server only)';
    a.className = 'devlink';
    tools.appendChild(a);
  }
}
