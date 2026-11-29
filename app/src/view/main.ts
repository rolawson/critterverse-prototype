// The thin browser layer: wires the page to the simulation and draws what it reports.

import { DRIVES, FEELINGS, KINDS, MAX_CRITTERS, TICK_HZ, bodyCard, deserialize, inSight, living, meaningOf, selectedCritter, thingCard, wordsCard } from '../core/index.ts';
import type { KindName, PieceName } from '../core/index.ts';
import type { Critter, SimEvent, SimState } from '../core/index.ts';
import { LocalSimClient } from './client.ts';
import { setEffectOverrides } from '../core/overrides.ts';
import { harmDial, harmFrom, setHarmDial } from '../core/harm.ts';
import { HARM_LOCAL_KEY, harmAtMax, harmAtMin, readHarmPct, stepHarmPct } from './harmlocal.ts';
import { HARM_WHERE, saveLocalDial, startSharedDial } from './harmshare.ts';
import type { SharedDial } from './harmshare.ts';
// Rob's own effect numbers, saved from the dashboard's edit mode (/dashboard/ on the dev server). Vite reloads this tab when the file changes.
import effectNumbers from '../../effects.json';
import type { Frame } from './client.ts';
import { describeMeaning } from './meaning.ts';
import { applyEnglish, englishOn, onEnglish } from './aa.ts';
import { crownY, markAt } from './feelhit.ts';
import { Again } from './again.ts';
import { CritterUI, clock } from './critterline.ts';
import { DictationWatch, DICTATION_QUIET_MS } from './dictation.ts';
import { cautionLook, cautionSaid } from './cautionmark.ts';
import { cautionNow } from '../core/index.ts';
import { Feelings, feelPopContent } from './feelings.ts';
import { mapEvent, micNote, noticeRow, youSaid } from './logmap.ts';
import type { LogCtx, LogRow, Tone } from './logmap.ts';
import { hint as buildHint, refillHint, unseenHint } from './hints.ts';
import type { Hint } from './hints.ts';
import { make, putItems } from './parts.ts';
import { critterSig, lookOf } from './pictures.ts';
import { SPEEDS, START_SPEED_INDEX, nextSpeedIndex, speedLabel, speedSpoken } from './speeds.ts';
import { Tray } from './tray.ts';
import { WordsUI } from './wordsui.ts';
import { critterFor, knownWordForKind, knownWordForVerb } from './wordsfor.ts';
import { createVoice } from './voice.ts';
import { typedOverHeard } from './heard.ts';
import { pickHeard } from './soundalike.ts';
import { startCloud } from './cloud.ts';
import type { Cloud, CloudStatus, KeptCopy } from './cloud.ts';
import { Lives, hashText, whereFrom } from './lives.ts';
import { badgeRules } from './render.ts';
import { STAGE_H, STAGE_W, STAGE_W_NARROW, badgeScale, canGoUp, controlAt, gestureAt, draw, drawMinimap, hasControl, hitTest, nearPet, onFood, patBadgeAt, pxToRoom, roomToPx, shownCards, snapshotPositions, surfaceAt, worldWidthPx } from './render.ts';
import type { Previous } from './render.ts';
import { badgeOptions, iceboxAt, iceboxItemAt, clunk } from './render.ts';
import { noteTap } from './render/reach.ts';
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
// The phone's own harm dial (pass GD), if it has one, over the shared one: it holds only in this browser.
const sharedHarmPct = Math.round(harmFrom(effectNumbers as Record<string, number>) * 100);
let localHarmPct: number | null = null;
try {
  localHarmPct = readHarmPct(localStorage.getItem(HARM_LOCAL_KEY));
} catch {
  // Storage is unavailable: the shared dial.
}
if (localHarmPct !== null) setHarmDial(localHarmPct / 100);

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
    soup: 'a bowl of soup (the cauldron fills it: put it beside it empty, or hold it over it)',
    jambox: 'a jambox on the high shelf, at the far right (tap it, then its button, to turn music on for a minute, and again to turn it off)',
    plant: 'a plant in a pot (it grows while the game is open, faster under a window and when watered; it flowers, then fruits, then starts again from the bud)',
    urn: 'a glass urn of water (it drinks from it; put it by the plant to water it; put it beside the fountain, or hold it there, to refill it)',
    torch: 'a torch on the wall (tap it, then its button, to light it; a lit torch lights the candle and the cauldron near it, and it burns to touch)',
    cauldron: 'a cauldron on the floor (lit while the lit torch is close, and it fills the soup bowl beside it or held over it: hot soup after the torch, tepid left alone, cold under the fan)',
    breadbox: 'a bread box (press it, or tap it and then its button, and a loaf of bread comes out; only one loaf at a time)',
    fountain: 'a fountain in the lounge, by the bed (put the water urn beside it and it fills it with cold water in about 10 seconds; near it the critter sleeps more easily)',
    icebox: 'an ice box on the low shelf (drag a thing onto it to put it in; tap it for its switch and a button for each thing in it; switched on, it keeps fruit from spoiling and makes soup and water cold)',
    bread: 'more loaves for the bread box (one kept in the ice box lets it make another)',
    fan: 'a fan bot in the air (tap it, then its button: on, it cools the air below it; flying, it goes along the room and back; it blows out a candle or torch it comes over)',
    leaf: 'leaves on the plant (tap it once it is leafy, then the leaf, to pull one off; put one down at the urn while its water is hot and it makes tea)',
    flower: 'the plant\'s flower can be picked (tap the plant in flower, then the flower)',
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
  return Object.fromEntries(s.critters.map((c) => [c.id, ownName(c) ?? `Critter ${c.id + 1}`]));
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

/** Keyboard dictation: a multi-letter insert nothing follows for a moment is sent (dictation.ts). */
const dictation = new DictationWatch();
let dictationTimer = 0;
/** How long what is in the box was at the last input, so an input can be told by how much it added. */
let saidLength = 0;
function checkDictation(): void {
  if (!dictation.due(performance.now(), input.value)) {
    if (dictation.waiting) dictationTimer = window.setTimeout(checkDictation, 250);
    return;
  }
  submitSaid();
}

input.addEventListener('input', (e) => {
  if (e instanceof InputEvent) {
    recentAt = -1; // a real keystroke ends stepping through what you said
    dictation.input(e.inputType, e.data, input.value.length - saidLength, performance.now());
    saidLength = input.value.length;
    window.clearTimeout(dictationTimer);
    if (dictation.waiting) dictationTimer = window.setTimeout(checkDictation, DICTATION_QUIET_MS);
  }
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
  addRow(youSaid(text));
  if (!again) rememberSaid(text);
}

/** What is in the box goes to the pet: Enter, or a dictated word left alone for a moment. */
function submitSaid(): void {
  if (input.classList.contains('heard')) return clearHeard(); // already sent by the microphone
  const text = input.value.trim();
  if (!text) return;
  // If the word was typed ahead and held back for the right moment, that moment is now.
  if (performance.now() - lastKeyAt > 1200) client.send({ type: 'listen' });
  sayToPet(text);
  input.value = '';
  typing = false;
  recentAt = -1;
  dictation.reset();
  saidLength = input.value.length;
  window.clearTimeout(dictationTimer);
  // (A word sent by dictation leaves the keyboard as it was; Enter keeps the cursor in the box.)
  if (document.activeElement !== input && !narrowScreen.matches) input.focus();
}
// Enter sends. (The box is the form's only field, so Enter submits it.)
el<HTMLFormElement>('talk').addEventListener('submit', (e) => {
  e.preventDefault();
  submitSaid();
  if (narrowScreen.matches ? document.activeElement === input : true) input.focus();
});

// --- Say it again (Rob, 11/22: "I'm constantly retyping"; SC: the last word sits in the text box) -------------------------
// What you said lately, newest first, kept in this browser. The box's ↻ says the newest again (tap) or offers the last six
// (hold): again.ts. Up and Down in the box step through them. A word said again keeps its place; saying it by typing brings
// it to the front.

const RECENT_KEY = 'critters.recent';
const RECENT_MAX = 6;
let recent: string[] = [];
/** Where Up and Down have got to in `recent` (-1: not stepping). */
let recentAt = -1;
try {
  const saved: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
  if (Array.isArray(saved)) recent = saved.filter((t): t is string => typeof t === 'string' && t.length > 0 && t.length <= 40).slice(0, RECENT_MAX);
} catch {
  // Storage is unavailable or the list unreadable: start with none.
}

/** Say a word with one tap (the box's ↻, or a hint's button). */
function sayAgain(text: string): void {
  // Said now, so the pet notes what it is looking at and doing now (as a typed word does at its first key).
  client.send({ type: 'listen' });
  sayToPet(text, true);
}
const again = new Again({
  button: el<HTMLButtonElement>('again'),
  word: el('againword'),
  picker: el('recent'),
  input,
  say: sayAgain,
});
again.set(recent);

function rememberSaid(text: string): void {
  recent = [text, ...recent.filter((t) => t.toLowerCase() !== text.toLowerCase())].slice(0, RECENT_MAX);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
  } catch {
    // Not remembered: fine.
  }
  again.set(recent);
}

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

// Pat, Scold, the things' pictures and a tap in the room (and the box's own ↻, in again.ts) don't take the cursor from the box, so
// on a phone the keyboard stays up and nothing on the page moves (Rob, 11/22: every Pat closed the keyboard and the page
// jumped). On an iPhone it is the mouse press Safari makes up after a tap that moves the cursor, so both are held back.
for (const area of [el('tray'), el('hint'), canvas]) {
  for (const type of ['pointerdown', 'mousedown'] as const) {
    area?.addEventListener(type, (e) => {
      const onButton = area === canvas || (e.target instanceof Element && e.target.closest('button') !== null);
      if (document.activeElement === input && onButton) e.preventDefault();
    });
  }
}

// --- Voice: the same words, said out loud -----------------------------------------------------

const TYPE_PROMPT = 'Type a word';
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
    if (said !== wrote) addRow(micNote(wrote, said));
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
    // Blocked or missing: no mic to tap (SC). It comes back with the next page load, if it was allowed meanwhile.
    if (problem && /blocked|No microphone/.test(problem)) micButton.hidden = true;
  },
});

if (!voice.supported) micButton.hidden = true;
micButton.addEventListener('click', () => voice.toggle());

// The bar's Pat and Scold go to the selected critter, and say which (C1a, UI4: "Pat Mo").
el('pat').addEventListener('click', () => client.send({ type: 'pat' }));

// --- The actions tray: a picture for each thing in the room that has a button (SC) -----------------------------------

function thingOf(kind: string): SimState['objects'][number] | undefined {
  return latest?.objects.find((o) => o.kind === kind && o.present);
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
/** A tile in the tray is pressed: the same as the thing's own button in the room. */
function pressTile(kind: KindName): void {
  const o = thingOf(kind);
  // (H1: you light the candle with the torch, and the cauldron fills the bowl. The candle's light and the bowl's refill
  // are debugging tools now.)
  if (!debugOn() && ((kind === 'candle' && o?.state !== 'lit') || kind === 'soup')) return;
  if (o && latest && living(latest).length > 0) client.send({ type: 'toggle', id: o.id });
}
const tray = new Tray(el('tray'), el('tiles'), el<HTMLImageElement>('trayportrait'), pressTile);

const TRAY_KEY = 'critters.tray';
const actionsButton = el<HTMLButtonElement>('actions');
function setTray(open: boolean, remember = true): void {
  tray.show(open);
  actionsButton.setAttribute('aria-expanded', String(open));
  actionsButton.textContent = open ? 'Actions ▴' : 'Actions ▾';
  if (open && latest) tray.update(latest, debugOn());
  if (!remember) return;
  try {
    localStorage.setItem(TRAY_KEY, open ? '1' : '0');
  } catch {
    // The Claude app forgets storage: the tray just starts shut next time.
  }
}
actionsButton.addEventListener('click', () => setTray(!tray.open));
{
  let remembered = false;
  try {
    remembered = localStorage.getItem(TRAY_KEY) === '1';
  } catch {
    // Storage is unavailable: shut.
  }
  setTray(remembered, false);
}

function updateRoomTools(s: SimState): void {
  const debug = debugOn();
  badgeRules.debug = debug;
  badgeOptions.debug = debug;
  tray.update(s, debug);
  updateWhoTools(s);
}

/**
 * The parts of the page that say which critter (C1a): Pat and Scold's labels (UI4), and the + Critter button (UI9: switched off,
 * and looking it, at two).
 */
function updateWhoTools(s: SimState): void {
  const two = living(s).length > 1;
  const name = nameOf(s, selectedCritter(s));
  el('pat').setAttribute('aria-label', two ? `Pat ${name}` : 'Pat');
  el('scold').setAttribute('aria-label', two ? `Scold ${name}` : 'Scold');
  const add = el<HTMLButtonElement>('addcritter');
  const alive = living(s).length;
  add.disabled = alive >= MAX_CRITTERS;
  label(add, alive >= MAX_CRITTERS ? 'Two critters: the most a room holds for now' : alive === 0 ? 'Start a newborn' : 'Bring a second critter into the room: a newborn that knows no words');
}
el('addcritter').addEventListener('click', () => {
  if (!latest) return;
  if (living(latest).length === 0) newPet();
  else client.send({ type: 'add' });
});

// --- Buttons in the room: a thing's button shows once you tap the thing (Rob, 11/20) ---------------------------------

/** The thing whose button is showing, and when it goes away by itself. */
let openBadge: { id: number; until: number } | null = null;
/** The Pat and Scold buttons over a critter, after you tap it (C1a, UI3): which one, and until when. */
let patBadge: { who: number; until: number } | null = null;
/** The thing whose Snap and Wag show under it, after you tap it (TU): which one, and until when. */
let gestureBadge: { id: number; until: number } | null = null;
const BADGE_MS = 6000;
/**
 * The card over a critter (its name and how it feels) shows for a moment: when you tap it, when it falls ill, and when it
 * can't take much more (Rob, 11/23: "too much permanent text"). Until when, by critter.
 */
const cardUntil = new Map<number, number>();
const CARD_MS = 4000;
function showCardOf(who: number): void {
  cardUntil.set(who, performance.now() + CARD_MS);
}
function cardsNow(now: number): Set<number> {
  return new Set([...cardUntil].filter(([, until]) => now < until).map(([who]) => who));
}
function openBadgeFor(id: number): void {
  noteTap(id);
  openBadge = latest && hasControl(latest, id) && !latest.critters.some((c) => c.pet.holding === id) ? { id, until: performance.now() + BADGE_MS } : null;
  patBadge = null;
  gestureBadge = canGesture(id) ? { id, until: performance.now() + BADGE_MS } : null;
}
/** Snap and Wag are for the critter you are tuned to, about a thing it can see and that no critter holds (TU). */
function canGesture(id: number): boolean {
  const o = latest?.objects.find((t) => t.id === id);
  if (!latest || !o || !o.present || o.kind === 'hand' || latest.critters.some((c) => c.pet.holding === id)) return false;
  const me = selectedCritter(latest);
  // (Nor while it sleeps, its eyes shut: TP.)
  return !me.pet.dead && !me.pet.asleep && inSight(latest, me, o);
}
function gestureNow(now: number): number | null {
  return gestureBadge && now < gestureBadge.until ? gestureBadge.id : null;
}
function closeBadges(): void {
  openBadge = null;
  patBadge = null;
  gestureBadge = null;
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
const numbersButton = el<HTMLButtonElement>('numbers');
let numbersOn = false;
try {
  numbersOn = localStorage.getItem(NUMBERS_KEY) === '1';
} catch {
  // Storage is unavailable: the switch starts off.
}
numbersButton.setAttribute('aria-pressed', String(numbersOn));
/** The thing whose card is showing: the last one clicked, or else whatever the pet is looking at. */
let cardKind: KindName | null = null;
let cardKey = '';
numbersButton.addEventListener('click', () => {
  numbersOn = !numbersOn;
  numbersButton.setAttribute('aria-pressed', String(numbersOn));
  cardKey = '';
  try {
    localStorage.setItem(NUMBERS_KEY, numbersOn ? '1' : '0');
  } catch {
    // Storage is unavailable: the switch just won't be remembered.
  }
  updateCard();
});
function updateCard(): void {
  const box = el('card');
  box.hidden = !numbersOn || !latest;
  if (box.hidden || !latest) return;
  // (Game time shows here, in the numbers: SC.)
  el('cardtime').textContent = `Game time ${clock(latest.tick / TICK_HZ)}`;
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
  if (gestureAt(latest, gestureNow(performance.now()), p.x, p.y)) return true;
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
  /** For a thing: when it was pressed. Held this long, it is a grab, not a tap (TP). */
  at?: number;
  /** Pressed beside the thing, not on it: a tap still finds it, but it can't be dragged from there. */
  beside?: boolean;
} | null = null;
/** A press this long on a thing is a grab (Rob, 11/24: "tap and hold"): let go without moving it, nothing was tapped. */
const GRAB_MS = 400;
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
    // (TE: the plant's buttons pull a leaf or the flower off it.)
    if (latest.objects.find((o) => o.id === openBadge!.id)?.kind === 'plant') client.send({ type: 'pull', id: kept });
    else client.send({ type: 'icebox', id: kept, put: false });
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
  // Snap or Wag under the thing you tapped (TU): for the critter you are tuned to, about that thing.
  const gesturing = gestureNow(performance.now());
  const gesture = gestureAt(latest, gesturing, p.x, p.y);
  const about = gesture && latest.objects.find((o) => o.id === gesturing);
  if (gesture && about) {
    client.send({ type: gesture, cls: about.cls });
    gestureBadge = { id: about.id, until: performance.now() + BADGE_MS };
    return;
  }
  // The mark or the card over a critter (SC): its feeling, in a popover. Tapping it again, or anywhere else, puts it away.
  const under = hitTest(latest, p.x, p.y);
  const marked = markAt(latest, p.x, p.y, shownCards.list, under?.kind === 'object');
  if (marked) {
    const same = feelPop && feelPop.who === marked.who && feelPop.drive === marked.drive;
    if (same) hideFeelPop();
    else {
      feelPop = { who: marked.who, drive: marked.drive, until: performance.now() + FEELPOP_MS };
      refreshFeelPop(latest);
    }
    return;
  }
  hideFeelPop();
  const hit = under;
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
    press = { startX: p.x, startY: p.y, cls: fruit?.cls ?? hit.cls, id: fruit?.id ?? hit.id, food, dragging: false, at: performance.now() };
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
    gestureBadge = null;
    patBadge = { who: hit.who, until: performance.now() + BADGE_MS };
    showCardOf(hit.who);
  } else {
    // (TP: a tap once the finger lifts, as on the thing itself. Until then it may be a grab that missed.)
    press = { startX: p.x, startY: p.y, cls: hit.cls, id: hit.id, food: false, dragging: false, at: performance.now(), beside: true };
    canvas.setPointerCapture(e.pointerId);
    return;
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
  if (press.beside) {
    // (Moved off it, it is no tap: nothing is picked up, and nothing is pointed at.)
    if (Math.hypot(p.x - press.startX, p.y - press.startY) > DRAG_PX) press = null;
    return;
  }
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

// While you drag a thing it is in your hand in the room, and it moves with the hand. No critter's eye follows it (TP, Rob);
// a word said while you hold it up in its sight is about it. Only news is sent: a hand at rest needs none.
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
  // (TP: your hand doesn't stay where it set the thing down, to be looked at. A mouse brings it back when it moves.)
  if (done.dragging) handAway();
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
  // (TP, Rob: held, it was a grab, and a grab tells no critter anything.)
  if (done.at !== undefined && performance.now() - done.at >= GRAB_MS) {
    closeBadges();
    return;
  }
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
const PAUSE_ICON = iconSvgPause();
const PLAY_ICON = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 2l10 6-10 6z" fill="currentColor"></path></svg>';
function iconSvgPause(): string {
  return '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="2" width="3.5" height="12" fill="currentColor"></rect><rect x="9.5" y="2" width="3.5" height="12" fill="currentColor"></rect></svg>';
}
function showPaused(): void {
  const b = el('pause');
  b.innerHTML = paused ? PLAY_ICON : PAUSE_ICON;
  b.setAttribute('aria-label', paused ? 'Resume' : 'Pause');
}
showPaused();
el('pause').addEventListener('click', () => {
  paused = !paused;
  client.setPaused(paused);
  showPaused();
  syncTune();
});

// Speed cycles .5×, 1×, 2×, 4× and starts at 1× (speeds.ts).
let speedIndex = START_SPEED_INDEX;
function showSpeed(): void {
  const b = el('speed');
  b.textContent = speedLabel(SPEEDS[speedIndex]);
  b.setAttribute('aria-label', speedSpoken(SPEEDS[speedIndex]));
}
showSpeed();
el('speed').addEventListener('click', () => {
  speedIndex = nextSpeedIndex(speedIndex);
  client.setSpeed(SPEEDS[speedIndex]);
  tellOdd();
  showSpeed();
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
  critterUI.clearRows();
  cardUntil.clear();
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

// --- Log: picture rows (SC) ----------------------------------------------------------------

/** The critter section: its line, and the log inside it (critterline.ts). */
const critterUI = new CritterUI();

/** A row of the log: the game seconds it happened at, and what happened. */
function addRow(row: LogRow, at = latest ? latest.tick / TICK_HZ : 0): void {
  critterUI.add(row, at, latest?.selected ?? 0, performance.now());
}

/** A line the page itself has to say, in words: a notice (a blocked microphone, a pet that could not be loaded). */
function addLog(text: string, cls = ''): void {
  addRow(noticeRow(text, (cls === 'bad' || cls === 'you' || cls === 'learned' || cls === 'pet' ? cls : '') as Tone));
}

/** The last pull seen of each of its cry words, so the log says once when one has worn thin. */
const cryPull = new Map<string, number>();

function logEvents(events: SimEvent[]): void {
  const s = latest;
  if (!s) return;
  let squeaked = false;
  const youActed = events.some((x) => x.type === 'moved' || x.type === 'toggled');
  const now = performance.now();
  for (const e of events) {
    let worn = false;
    // What an event does besides being told: sounds, the death notice, the hints.
    switch (e.type) {
      case 'cryword': {
        const was = cryPull.get(e.word) ?? 1;
        cryPull.set(e.word, e.pull);
        worn = e.pull < 0.5 && was >= 0.5;
        break;
      }
      case 'died':
        // (With two, the notice waits until the last has gone: C1a.)
        if (living(s).length === 0) {
          stopTune();
          showDeath(s);
        }
        break;
      case 'low':
      case 'sick':
        if (e.on) showCardOf(typeof e.who === 'number' ? e.who : s.selected);
        break;
      case 'dying':
        showCardOf(typeof e.who === 'number' ? e.who : s.selected);
        break;
      case 'music':
        if (e.on) {
          if (!paused) playTune();
        } else stopTune();
        break;
      case 'thrown':
        thrownAt.set(s.objects.find((o) => o.kind === e.kind)?.id ?? -1, now);
        break;
      case 'unseen':
        // A tap on a thing it can't see from where it is: no pointing (thirteenth pass). Its button still works. (With two,
        // only the selected one's says so: the other may see it, or not.)
        if (typeof e.who !== 'number' || e.who === s.selected) {
          unseenHintUntil = now + UNSEEN_HINT_MS;
          unseenKind = e.kind;
        }
        break;
      case 'pressed':
        if (!e.gave) clunk.at = now / 1000;
        break;
      case 'squeak':
        // (Every critter hears a squeak: once is enough.)
        if (!squeaked) playSqueak();
        break;
    }
    const row = mapEvent(e, logCtx(s, youActed, squeaked, worn));
    if (e.type === 'squeak') squeaked = true;
    if (row) critterUI.add(row, e.tick / TICK_HZ, s.selected, now);
  }
}

/** What the log mapper needs to know about the room now (logmap.ts). */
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

// --- H2a: the bread box's button, the urn's (debug only now), and the ice box ---------------------------------

/** A drag from the ice box takes out what is in it (set on the press, used when the drag begins). */
let pressFromIcebox = false;

/** Would this thing go in the ice box: small enough, not a lit candle, not in it already, and there is room? */
function fitsIcebox(s: SimState, id: number): boolean {
  const o = s.objects.find((t) => t.id === id);
  const holds = s.critters[0].genome.world.iceboxHolds;
  return !!o && canGoInIcebox(o.kind) && !(o.kind === 'candle' && o.state === 'lit') && !inIcebox(s, id) && (s.icebox?.length ?? 0) < holds;
}

// --- Hint: the one next thing to try, as icons and pictures (hints.ts) ------------------------------------------

/** A tap on a thing out of its sight: the hint says so for a few seconds (thirteenth pass): a crossed eye and the thing. */
const UNSEEN_HINT_MS = 4000;
let unseenHintUntil = 0;
let unseenKind: KindName = 'food';

/**
 * A tap on the empty soup bowl or the empty urn (11/22, Rob couldn't find how to refill them): the hint says where to take
 * it, for a few seconds, as picture, arrow, picture. Their refill buttons are for debugging.
 */
const REFILL_HINT_MS = 7000;
let refillNow: Hint | null = null;
let refillHintUntil = 0;
function hintForTapped(id: number): void {
  const o = latest?.objects.find((t) => t.id === id);
  refillNow = o?.kind === 'soup' && o.state === 'empty' ? refillHint('soup') : o?.kind === 'urn' && o.state === 'empty' ? refillHint('urn') : null;
  refillHintUntil = refillNow ? performance.now() + REFILL_HINT_MS : 0;
}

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


/**
 * Show a hint: icons and pictures, and the sentence only while Aa is on (or for a warning or a death, which stay words).
 * *Starred* parts of the sentence are bold, and player text is never treated as markup.
 */
let lastHintKey = '';
function showHint(h: Hint | null, s: SimState): void {
  const box = el('hint');
  const withText = !!h && (h.always || englishOn());
  // (Nothing to show: all is well, and only Aa has a sentence for that.)
  if (h && h.seq.length === 0 && !withText) h = null;
  const key = h ? `${JSON.stringify(h.seq)}|${withText}|${withText ? h.text : ''}` : '';
  if (key === lastHintKey) return;
  lastHintKey = key;
  box.textContent = '';
  box.hidden = !h;
  if (!h) return;
  putItems(box, s, h.seq, { icon: 28, pic: 36, wordClass: 'hw', labelClass: 'hl', onSay: sayAgain, onPress: (what) => client.send({ type: what }) });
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

// --- The feeling over a critter, tapped (SC) --------------------------------------------------------------------

/** The popover for a feeling: whose, which, and until when. */
let feelPop: { who: number; drive: number; until: number } | null = null;
const FEELPOP_MS = 8000;
const popBox = el('feelpop');
function hideFeelPop(): void {
  feelPop = null;
  popBox.hidden = true;
}
/** Fill and place the popover (called every panel update, so its number and its minutes are live). */
function refreshFeelPop(s: SimState): void {
  if (!feelPop || performance.now() > feelPop.until) return hideFeelPop();
  const me = s.critters.find((c) => c.id === feelPop!.who && !c.pet.dead);
  if (!me) return hideFeelPop();
  const d = feelPop.drive;
  popBox.replaceChildren(feelPopContent(FEELINGS[DRIVES[d]], me.chem.drives[d], me.genome.low.above, (me.pet.low?.[d] ?? 0) > 0, feelings.minutes(me, d), cautionLook(cautionNow(me), DRIVES[d]), cautionSaid(cautionNow(me))));
  popBox.hidden = false;
  const cw = canvas.clientWidth;
  const x = ((roomToPx(me.pet.x) - camX) / viewW) * cw;
  const y = (crownY(me) / STAGE_H) * canvas.clientHeight;
  popBox.style.left = `${Math.round(Math.min(cw - popBox.offsetWidth - 4, Math.max(4, x - popBox.offsetWidth / 2)))}px`;
  popBox.style.top = `${Math.round(Math.max(4, y - 88 - popBox.offsetHeight))}px`;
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
const feelings = new Feelings(el('feelings'));
const wordsUI = new WordsUI();
let previous: Previous | null = null;
let current: Previous | null = null;
let lastPanelAt = 0;
let lastSaveAt = 0;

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

// --- The harm dial in the game (pass GD): − and + change it at once, in this browser only --------------------------

function showHarm(): void {
  const pct = Math.round(harmDial() * 100);
  el('harmval').textContent = pct + '%';
  el('harmgame').textContent = String(sharedHarmPct);
  el('harmcount').textContent = pct === sharedHarmPct ? '' : pct + '%';
  el<HTMLButtonElement>('harmdown').disabled = harmAtMin(pct);
  el<HTMLButtonElement>('harmup').disabled = harmAtMax(pct);
  el<HTMLButtonElement>('harmreset').disabled = pct === sharedHarmPct;
  lives?.setHarm(pct);
}
function setHarm(pct: number): void {
  setHarmDial(pct / 100);
  const at = Date.now();
  try {
    saveLocalDial(localStorage, pct, sharedHarmPct, at);
  } catch {
    // Not remembered: it holds until the page reloads.
  }
  sharedDial?.changed({ pct, at });
  showHarm();
}
// On the claude.ai copy, the dial is also shared through the artifact's database (pass ST, harmshare.ts): newest wins.
let sharedDial: SharedDial | null = null;
void startSharedDial({
  gamePct: sharedHarmPct,
  store: { getItem: (k) => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v), removeItem: (k) => localStorage.removeItem(k) },
  apply: (pct) => {
    setHarmDial(pct / 100);
    showHarm();
  },
  onKind: (kind) => {
    el('harmwhere').textContent = HARM_WHERE[kind];
  },
}).then((d) => {
  sharedDial = d;
});
el('harmdown').addEventListener('click', () => setHarm(stepHarmPct(Math.round(harmDial() * 100), -1)));
el('harmup').addEventListener('click', () => setHarm(stepHarmPct(Math.round(harmDial() * 100), 1)));
el('harmreset').addEventListener('click', () => setHarm(sharedHarmPct));
showHarm();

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
  badgeScale.k = canvas.clientWidth > 0 ? canvas.clientWidth / viewW : 1;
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
    gesture: gestureNow(now),
    names: namesOf(frame.state),
    cards: cardsNow(now),
    thrown: thrownSeconds(now),
    english: englishOn(),
  });
  drawMinimap(mctx, frame.state, camX, viewW, minimap.clientWidth, minimap.clientHeight);

  // The panel is text and bars: five updates a second is plenty.
  if (now - lastPanelAt > 200) {
    lastPanelAt = now;
    const s = frame.state;
    const me = selectedCritter(s);
    const other = s.critters.find((c) => c !== me && !c.pet.dead);
    feelings.track(s);
    feelings.update(me, frame.thinking);
    const pairs = other ? [{ a: me, b: other, value: me.social.affinity }, { a: other, b: me, value: other.social.affinity }] : [];
    // (Alone and unnamed it is "It" in a sentence, and Critter 1 on its own line.)
    critterUI.update(s, frame.thinking, me, ownName(me) ?? `Critter ${me.id + 1}`, now, pairs);
    wordsUI.update(s, frame.thinking, me, other, debugBox.checked, (word) => client.send({ type: 'forget', word }));
    updateRoomTools(s);
    syncTune();
    updateCard();
    refreshFeelPop(s);
    const sig = critterSig(me);
    const hint =
      now < refillHintUntil && refillNow ? refillNow : now < unseenHintUntil ? unseenHint(unseenKind, s.objects.find((o) => o.kind === unseenKind)?.state ?? '') : buildHint(frame.thinking, { me: me.id, sig });
    showHint(hint, s);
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
  const tools = document.getElementById('pagefoot');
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

// --- Aa, and where the log lives (SC) ----------------------------------------------------------------------------

applyEnglish();
onEnglish(() => {
  critterUI.refresh();
  lastHintKey = '';
});

// On a phone the log is inside the critter section; on a wide screen it sits under the room, on the left.
const logBox = el('log');
const critterBody = document.querySelector<HTMLElement>('#critter .foldbody')!;
function placeLog(): void {
  const home = narrowScreen.matches ? critterBody : el('logdock');
  if (logBox.parentElement !== home) home.append(logBox);
  logBox.classList.add('logrows');
  // (The critter section starts open on a wide screen, where there is room for it, and folded on a phone.)
}
placeLog();
narrowScreen.addEventListener('change', placeLog);
el<HTMLDetailsElement>('critter').open = !narrowScreen.matches;
