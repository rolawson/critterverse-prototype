// The thin browser layer: wires the page to the simulation and draws what it reports.

import { KINDS, TICK_HZ, thingCard } from '../core/index.ts';
import type { KindName } from '../core/index.ts';
import type { SimEvent, SimState, Thinking } from '../core/index.ts';
import { LocalSimClient } from './client.ts';
import type { Frame } from './client.ts';
import { Panel, describeMeaning } from './panel.ts';
import { createVoice } from './voice.ts';
import { typedOverHeard } from './heard.ts';
import { pickHeard } from './soundalike.ts';
import { STAGE_H, STAGE_W, STAGE_W_NARROW, canGoUp, controlAt, draw, drawMinimap, hitTest, nearPet, onFood, onPet, platformAt, pxToRoom, roomToPx, snapshotPositions, worldWidthPx } from './render.ts';
import type { Previous } from './render.ts';

const SAVE_KEY = 'critters.save.v2';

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

function makeClient(): LocalSimClient {
  const save = loadSave();
  if (save) {
    try {
      return new LocalSimClient(save);
    } catch {
      // An old or broken save: start again.
    }
  }
  return new LocalSimClient(freshSeed());
}

const client = makeClient();

// --- A notice that stays until it is closed: for things the player must not miss -------------

function showNotice(text: string): void {
  el('noticetext').textContent = text;
  el('notice').hidden = false;
}
el('noticeclose').addEventListener('click', () => {
  el('notice').hidden = true;
});
const addedThings = client.loadNotes?.addedThings ?? [];
if (client.loadNotes?.gaveEatingUrge) {
  // A pet saved before the 5th pass was born with no urge to eat when hungry, and would never feed itself.
  showNotice(
    'This pet was born before pets knew to eat by themselves, so it may never have fed itself. It has that urge now. ' +
      'If it still won\'t eat, drag the food to it, or press New pet for a fresh one.',
  );
} else if (addedThings.length > 0 || client.loadNotes?.respread || (client.loadNotes?.removedThings.length ?? 0) > 0) {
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
    soup: 'a bowl of soup (press the button on the empty bowl to refill it)',
  };
  const and = (xs: string[]): string => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0]);
  const parts: string[] = [];
  if (notes.respread) parts.push('The room is bigger now: scroll it sideways (drag the floor, or the strip under it). Things have new places.');
  if (notes.removedThings.includes('platform')) parts.push('The platform is gone; there is a trampoline instead.');
  const fresh = addedThings.filter((k) => !(notes.removedThings.includes('platform') && k === 'trampoline'));
  if (fresh.length > 0) parts.push(`New in the room: ${and(fresh.map((k) => names[k] ?? k))}.`);
  if (notes.forgotWords.length > 0) parts.push(`It forgot ${and(notes.forgotWords.map((w) => `"${w}"`))}, which were about the platform.`);
  parts.push('Otherwise it has its words and habits as before.');
  showNotice(parts.join(' '));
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

/** Keep the pet in view: once it walks out of the middle half of the window, the window eases after it. */
function followPet(s: SimState): void {
  const px = roomToPx(s.pet.x);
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

/** The pet hears this, however it got here: typed or spoken. */
function sayToPet(text: string): void {
  // (And it stays a while after: long enough for the pet to walk over when you call it.)
  if (handX !== null && !overRoom) handLingers();
  client.send({ type: 'say', text });
  playerSaid = { text, at: performance.now() };
  addLog(`You: ${text}`, 'you');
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
  input.focus();
});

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

const voice = createVoice({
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
    const known = (latest?.lang.words ?? []).filter((w) => w.known).map((w) => w.text);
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

el('pat').addEventListener('click', () => client.send({ type: 'pat' }));

// --- Things in the room: light the candle, shut the jack-in-the-box --------------------------------

function thingOf(kind: string): SimState['objects'][number] | undefined {
  return latest?.objects.find((o) => o.kind === kind && o.present);
}
el('candle').addEventListener('click', () => {
  const c = thingOf('candle');
  if (c) client.send({ type: 'toggle', id: c.id });
});
el('jack').addEventListener('click', () => {
  const j = thingOf('jack');
  if (j) client.send({ type: 'toggle', id: j.id });
});
function updateRoomTools(s: SimState): void {
  const c = s.objects.find((o) => o.kind === 'candle');
  const j = s.objects.find((o) => o.kind === 'jack');
  const candleButton = el<HTMLButtonElement>('candle');
  const jackButton = el<HTMLButtonElement>('jack');
  candleButton.hidden = !c;
  jackButton.hidden = !j;
  const candleText = c?.state === 'lit' ? 'Blow out the candle' : 'Light the candle';
  if (candleButton.textContent !== candleText) candleButton.textContent = candleText;
  const shut = j?.state !== 'open';
  jackButton.disabled = shut;
  // A switched-off button says why, so a press that does nothing isn't a mystery.
  const note = shut ? "It's shut. It pops when your pet pushes, hits or grabs it." : 'It popped! Shut it here, or tap the clown in the room.';
  const jackNote = el('jacknote');
  jackNote.hidden = !j;
  if (jackNote.textContent !== note) jackNote.textContent = note;
}
el('scold').addEventListener('click', () => client.send({ type: 'scold' }));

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
  const looking = latest.objects.find((o) => o.cls === latest!.pet.attention && o.present)?.kind ?? null;
  const kind = cardKind ?? looking ?? 'food';
  if (!(KINDS as readonly string[]).includes(kind)) return;
  const card = thingCard(latest.genome, kind);
  const key = `${card.title}|${card.lines.join('|')}`;
  if (key === cardKey) return;
  cardKey = key;
  el('cardtitle').textContent = cardKind ? card.title : `${card.title} (what it is looking at)`;
  const list = el('cardlines');
  list.textContent = '';
  for (const line of card.lines) {
    const li = document.createElement('li');
    li.textContent = line;
    list.append(li);
  }
}

// --- The room: click a thing to point at it, tap the pet, drag the food to the pet ---------------

/** Where a pointer is, in room pixels (the window's left edge added). */
function stagePoint(e: { clientX: number; clientY: number }): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  return { x: camX + ((e.clientX - rect.left) / rect.width) * viewW, y: ((e.clientY - rect.top) / rect.height) * STAGE_H };
}

/** Dragging the empty floor scrolls the room. */
let panning: { startClientX: number; startCam: number } | null = null;

/** A thing, from the moment it is pressed until the pointer lets go. It only counts as a drag once it has moved. */
let press: { startX: number; startY: number; cls: number; id: number; food: boolean; dragging: boolean } | null = null;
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
  // The round control on the candle lights it or blows it out; the one on the open jack-in-the-box (or the clown)
  // shuts it. Anywhere else on a thing still points at it, for naming.
  const control = controlAt(latest, p.x, p.y);
  // (Not the candle in its mouth: its button is lifted to the pet's head, and a tap there is for the pet. The button
  // under the room still lights it.)
  // (Nor the doll's, where it overlaps the pet: a tap on the pet beside its doll is for the pet, not a squeeze.)
  const onTheDoll = control !== null && latest.objects.find((o) => o.id === control)?.kind === 'doll' && onPet(latest, p.x, p.y);
  if (control !== null && control !== latest.pet.holding && !onTheDoll) {
    client.send({ type: 'toggle', id: control });
    return;
  }
  const hit = hitTest(latest, p.x, p.y);
  if (!hit) {
    // The empty floor or wall: drag to scroll the room.
    panning = { startClientX: e.clientX, startCam: camX };
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('panning');
    return;
  }
  const food = hit?.kind === 'object' && onFood(latest, p.x, p.y);
  if (hit?.kind === 'object' && (hit.square || food)) {
    // Maybe a click (point at it), maybe the start of a drag (move it, or feed the food to the pet). Decided when the
    // pointer moves or lets go.
    const fruit = food ? latest.objects.find((o) => o.kind === 'food' && o.present) : undefined;
    press = { startX: p.x, startY: p.y, cls: fruit?.cls ?? hit.cls, id: fruit?.id ?? hit.id, food, dragging: false };
    canvas.setPointerCapture(e.pointerId);
    return;
  }
  if (!hit) return;
  if (hit.kind === 'pet') {
    // Tapping the pet means "this is about you": its name until it has one, then its name or how it feels.
    client.send({ type: 'select' });
  } else {
    client.send({ type: 'point', cls: hit.cls });
    cardKind = latest.objects.find((o) => o.id === hit.id)?.kind ?? cardKind;
  }
  // Point or tap, then type: put the cursor in the box so the word can follow straight away.
  if (!voice.on) input.focus();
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
  canvas.classList.toggle('oncontrol', !press && !!latest && controlAt(latest, p.x, p.y) !== null);
  if (!press) return;
  if (!press.dragging && Math.hypot(p.x - press.startX, p.y - press.startY) > DRAG_PX) press.dragging = true;
  if (press.dragging) {
    dragging = { id: press.id, x: p.x, y: p.y };
    canvas.classList.add('dragging');
  }
});

function endPress(e: PointerEvent, cancelled: boolean): void {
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
  if (!press) return;
  const done = press;
  press = null;
  dragging = null;
  canvas.classList.remove('dragging');
  if (cancelled || !latest) return;
  const p = stagePoint(e);
  if (done.dragging) {
    // Food let go over the pet: it takes it from your hand. Anything else (food included) is put down where you let go.
    // Let go over the floating platform's top, it is put up there (anything but the furniture).
    const kind = latest.objects.find((o) => o.id === done.id)?.kind ?? '';
    const onto = kind !== 'platform' && canGoUp(kind) ? platformAt(latest, p.x, p.y) : null;
    if (done.food && nearPet(latest, p.x, p.y)) client.send({ type: 'feed' });
    else if (onto !== null) client.send({ type: 'move', id: done.id, x: pxToRoom(p.x), onto });
    else client.send({ type: 'move', id: done.id, x: pxToRoom(p.x) });
    return;
  }
  // A click on a thing: point at it, so the next word is its name. (And show its card, if the numbers are on.)
  client.send({ type: 'point', cls: done.cls });
  cardKind = latest.objects.find((o) => o.id === done.id)?.kind ?? cardKind;
  if (!voice.on) input.focus();
}
canvas.addEventListener('pointerup', (e) => endPress(e, false));
canvas.addEventListener('pointercancel', (e) => endPress(e, true));

let paused = false;
el('pause').addEventListener('click', () => {
  paused = !paused;
  client.setPaused(paused);
  el('pause').textContent = paused ? 'Resume' : 'Pause';
});

const SPEEDS = [1, 2, 4];
let speedIndex = 0;
el('speed').addEventListener('click', () => {
  speedIndex = (speedIndex + 1) % SPEEDS.length;
  client.setSpeed(SPEEDS[speedIndex]);
  el('speed').textContent = `${SPEEDS[speedIndex]}×`;
});

el('newpet').addEventListener('click', () => {
  if (!confirm('Start again with a newborn? This pet and its words will be gone.')) return;
  client.reset((Date.now() % 1_000_000) | 0);
  previous = null;
  el('log').textContent = '';
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Storage is unavailable: nothing to clear.
  }
});

// --- Log ---------------------------------------------------------------------------------

function addLog(text: string, cls = ''): void {
  const log = el('log');
  const li = document.createElement('li');
  li.textContent = text;
  if (cls) li.className = cls;
  log.prepend(li);
  while (log.children.length > 7) log.lastElementChild!.remove();
}

function logEvents(events: SimEvent[]): void {
  for (const e of events) {
    switch (e.type) {
      case 'said':
        addLog(`It said: ${e.text}`, 'pet');
        break;
      case 'learned':
        if (e.kind === 'who') addLog(`It learned its name: "${e.shown}"`, 'learned');
        else addLog(`It learned "${e.shown}" = ${describeMeaning(e.kind, e.name, true)}`, 'learned');
        break;
      case 'yelped':
        // (With a word for the cry, the "It said: ouch!" line already says it.)
        if (!e.word) addLog(e.kind === 'hurt' ? 'It yelped: that hurt.' : 'It squealed with delight.', e.kind === 'hurt' ? 'bad' : 'learned');
        break;
      case 'effect':
        addLog(`It ${e.note}.`);
        break;
      case 'health':
        if (e.ill) addLog('It has fallen ill: it went too long without what it needs.', 'bad');
        else addLog('It is well again.', 'learned');
        break;
      case 'selfcare':
        if (e.verb === 'eat') addLog('It was hungry and fed itself, without being told.', 'learned');
        break;
      case 'sleep':
        if (e.asleep) addLog('It fell asleep.', 'pet');
        else if (e.by === 'you') addLog('You woke it up.', 'you');
        break;
      case 'handfed':
        addLog('You held the food out and it took it from your hand.', 'you');
        break;
      case 'moved': {
        const name = e.kind === 'jack' ? 'jack-in-the-box' : e.kind === 'lamp' ? 'lava lamp' : e.kind === 'food' ? 'apple' : e.kind === 'soup' ? 'soup bowl' : e.kind;
        const up = latest?.objects.some((o) => o.kind === e.kind && o.on >= 0);
        addLog(up ? `You put the ${name} up on the platform.` : `You moved the ${name}.`, 'you');
        break;
      }
      case 'holding':
        // (Not when it is you who took it: "You moved the..." says so.)
        if (!e.held && !events.some((x) => x.type === 'moved' || x.type === 'toggled')) addLog(`It let go of the ${e.kind === 'jack' ? 'jack-in-the-box' : e.kind}.`);
        break;
      case 'toggled':
        if (e.kind === 'candle') addLog(e.state === 'lit' ? 'You lit the candle.' : 'You blew the candle out.', 'you');
        else if (e.kind === 'jack') addLog('You shut the jack-in-the-box.', 'you');
        else if (e.kind === 'soup') addLog('You filled the soup bowl.', 'you');
        break;
      case 'squeak':
        playSqueak();
        addLog(
          `${e.by === 'you' ? 'You squeezed the doll.' : 'The doll squeaked.'} ${e.fright >= 0.15 ? 'It jumped!' : e.fright >= 0.05 ? 'It flinched.' : 'It barely noticed.'}`,
          e.by === 'you' ? 'you' : undefined,
        );
        break;
      case 'fell':
        addLog('It fell off the platform!', 'bad');
        break;
      case 'reward':
        if (e.source === 'a pat') addLog('You patted it.');
        break;
      case 'punishment':
        if (e.source === 'a scolding') addLog('You scolded it.', 'bad');
        break;
    }
  }
}

// --- Hint: the one next thing to try ---------------------------------------------------------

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
};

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
    const state = t.ill ? "It's ill because it has gone hungry too long." : "It's hungry. It will bite things to find out what is food.";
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
    if (sleep) {
      const more = plainFeeling?.drive === 'tiredness' ? ` Or teach it to say so: ${teachFeeling}.` : '';
      return `It's worn out. Tell it: *${sleep}${bed ? ` ${bed}` : ''}*.${more}`;
    }
    return "It's worn out. Teach it a word for sleeping: say *sleep* with nothing clicked, and *pat it the moment it curls up to sleep*.";
  }
  // It just cried out and has no word for that cry: a word said now, and a pat, becomes its word for it.
  if (t.yelp && !t.yelp.wordKnown && t.yelp.recent && known.length > 0 && !t.ill) {
    const hurt = t.yelp.name === 'hurt';
    return `It just ${hurt ? 'yelped' : 'squealed'}. *Say a word for that right now* (like *${hurt ? 'ouch' : 'yay'}*), then *pat it*.`;
  }
  if (level('loneliness') >= 0.6 && name && !t.ill && t.lookingAt !== 'hand') {
    return `It's lonely. Hold your pointer over the room (on a phone, touch the floor) and say *${name.shown}*: it comes to your hand. A pat helps too.`;
  }
  if (t.ill) {
    return "It's ill, but it has what it needs now. Give it a minute and it will be well again.";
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

const panel = new Panel((word) => client.send({ type: 'forget', word }));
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
}

fitCanvas();
window.addEventListener('resize', fitCanvas);

client.start(onFrame, (error) => {
  console.error('Critters: the simulation stopped, starting a new pet.', error);
  previous = null;
  current = null;
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Storage is unavailable: nothing to clear.
  }
  addLog('Something went wrong with the saved pet, so this is a new one.', 'bad');
});

function onFrame(frame: Frame): void {
  latest = frame.state;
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
      (frame.state.lang.listening.tick >= 0 && frame.state.tick - frame.state.lang.listening.tick < TICK_HZ),
    playerSaid: playerSaid ? { text: playerSaid.text, age: (now - playerSaid.at) / 1000 } : null,
    dragging,
    hover,
    camX,
    viewW,
  });
  drawMinimap(mctx, frame.state, camX, viewW, minimap.clientWidth, minimap.clientHeight);

  // The panel is text and bars: five updates a second is plenty.
  if (now - lastPanelAt > 200) {
    lastPanelAt = now;
    panel.update(frame.thinking);
    updateRoomTools(frame.state);
    updateCard();
    const hint = hintFor(frame.thinking);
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
  if (document.hidden && seedParam === null) save();
});

// While developing only: lets the browser console read the pet's state. Read-only by convention.
if (import.meta.env.DEV) {
  Object.defineProperty(window, '__critters', { value: { state: () => latest }, configurable: true });
}
