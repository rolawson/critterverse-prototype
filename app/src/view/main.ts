// The thin browser layer: wires the page to the simulation and draws what it reports.

import { TICK_HZ } from '../core/index.ts';
import type { SimEvent, SimState, Thinking } from '../core/index.ts';
import { LocalSimClient } from './client.ts';
import type { Frame, SimClient } from './client.ts';
import { Panel, describeMeaning } from './panel.ts';
import { createVoice } from './voice.ts';
import { STAGE_H, STAGE_W, draw, hitTest, snapshotPositions } from './render.ts';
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

function makeClient(): SimClient {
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

// --- Canvas ------------------------------------------------------------------------------

const canvas = el<HTMLCanvasElement>('stage');
const ctx = canvas.getContext('2d')!;

function fitCanvas(): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cssWidth = canvas.clientWidth || STAGE_W;
  canvas.width = Math.round(cssWidth * dpr);
  canvas.height = Math.round(((cssWidth * STAGE_H) / STAGE_W) * dpr);
  ctx.setTransform(canvas.width / STAGE_W, 0, 0, canvas.height / STAGE_H, 0, 0);
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

// --- Player input ------------------------------------------------------------------------

const input = el<HTMLInputElement>('say');
let typing = false;
let lastKeyAt = 0;
let playerSaid: { text: string; at: number } | null = null;
let latest: SimState | null = null;

input.addEventListener('input', () => {
  const hasText = input.value.trim().length > 0;
  // First keystroke: the pet notes what it is looking at and doing right now.
  if (hasText && !typing) client.send({ type: 'listen' });
  typing = hasText;
  lastKeyAt = performance.now();
});

/** The pet hears this, however it got here: typed or spoken. */
function sayToPet(text: string): void {
  client.send({ type: 'say', text });
  playerSaid = { text, at: performance.now() };
  addLog(`You: ${text}`, 'you');
}

el<HTMLFormElement>('talk').addEventListener('submit', (e) => {
  e.preventDefault();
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

const TYPE_PROMPT = 'Type a word or two…';
const micButton = el<HTMLButtonElement>('mic');
let hearing = false;

const voice = createVoice({
  // The moment the player starts to speak is the moment the pet pins the word on,
  // exactly like the first keystroke when typing.
  onSpeechStart: () => {
    hearing = true;
    client.send({ type: 'listen' });
  },
  onHearing: (text) => {
    input.placeholder = `Hearing: ${text}…`;
  },
  onSaid: (text) => {
    hearing = false;
    input.placeholder = 'Listening… just say the words';
    sayToPet(text.toLowerCase());
  },
  onState: (on, problem) => {
    hearing = false;
    micButton.setAttribute('aria-pressed', String(on));
    micButton.textContent = on ? 'Mic on' : 'Mic';
    input.placeholder = on ? 'Listening… just say the words' : TYPE_PROMPT;
    if (problem) addLog(problem, 'bad');
  },
});

if (!voice.supported) {
  micButton.disabled = true;
  micButton.title = 'Voice input needs Chrome, Edge or Safari';
}
micButton.addEventListener('click', () => voice.toggle());

el('pat').addEventListener('click', () => client.send({ type: 'pat' }));
el('scold').addEventListener('click', () => client.send({ type: 'scold' }));
el('call').addEventListener('click', () => {
  client.send({ type: 'call' });
  // Then the name: put the cursor in the box so it can follow straight away (unless they are speaking).
  if (!voice.on) input.focus();
});

canvas.addEventListener('pointerdown', (e) => {
  if (!latest) return;
  const rect = canvas.getBoundingClientRect();
  const px = ((e.clientX - rect.left) / rect.width) * STAGE_W;
  const py = ((e.clientY - rect.top) / rect.height) * STAGE_H;
  const hit = hitTest(latest, px, py);
  if (!hit) return;
  if (hit.kind === 'pet') {
    // Tapping the pet means "this is about you": the next word is its name or how it feels. (Pat has its own button.)
    client.send({ type: 'select' });
    e.preventDefault();
    if (!voice.on) input.focus();
  } else {
    client.send({ type: 'point', cls: hit.cls });
    // Point, then type: put the cursor in the box so the name can follow straight away.
    e.preventDefault();
    if (!voice.on) input.focus();
  }
});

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
        if (e.kind === 'who') addLog(`It learned its name: "${e.word}"`, 'learned');
        else addLog(`It learned "${e.word}" = ${describeMeaning(e.kind, e.name, true)}`, 'learned');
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
};

/** The hint as plain text. Parts wrapped in *stars* are shown bold. */
function hintFor(t: Thinking): string {
  const known = t.words.filter((w) => w.known);
  const nouns = known.filter((w) => w.meaning?.kind === 'noun');
  const verbs = known.filter((w) => w.meaning?.kind === 'verb');
  const name = known.find((w) => w.meaning?.kind === 'who');
  const wordFor = (kind: 'noun' | 'verb', what: string): string | null =>
    known.find((w) => w.meaning?.kind === kind && w.meaning.name === what)?.text ?? null;
  const level = (drive: string): number => t.drives.find((d) => d.name === drive)?.level ?? 0;
  if (t.guessing) {
    return `It's trying things to work out "${t.guessing}". *Press Pat the moment it does what you meant.* Scold means "no, not that".`;
  }
  if (t.unsureOf) {
    return `It's unsure about "${t.unsureOf}". *Press Pat* to say "yes, that". Or click the thing and say it once more.`;
  }
  // Tapped: the next word is about its inside.
  if (t.selected) {
    return t.feeling
      ? `You tapped it, and it is feeling ${t.feeling.adjective}. Say a word for that, then press *Pat*.`
      : 'You tapped it: the next word is about the pet itself. Say its name, then press *Pat*.';
  }
  const anyFeelingWord = known.some((w) => w.meaning?.kind === 'feel');
  // "Plainly" is the pet's own level for treating a word as being about the feeling.
  const plainFeeling = t.feeling && t.feeling.plain && !t.feeling.wordKnown && !anyFeelingWord ? t.feeling : null;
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
    if (eat) return `${state} It knows "${eat}" but not what to eat. *Click the food*, say a name for it and pat. Then say *${eat}* and the name.`;
    return `${state} To teach it a word for eating: *the moment it bites something*, say *eat* (nothing clicked) and *pat it*.`;
  }
  if (level('tiredness') >= (t.ill ? 0.5 : 0.75) && !(t.doing === 'rest')) {
    const rest = wordFor('verb', 'rest');
    const bed = wordFor('noun', 'bed');
    if (rest) {
      const more = plainFeeling?.drive === 'tiredness' ? ` Or teach it to say so: ${teachFeeling}.` : '';
      return `It's worn out. Tell it: *${rest}${bed ? ` ${bed}` : ''}*.${more}`;
    }
    return "It's worn out. Teach it a word for sleeping: say *sleep* with nothing clicked, and *pat it the moment it lies down*.";
  }
  // It just cried out and has no word for that cry: a word said now, and a pat, becomes its word for it.
  if (t.yelp && !t.yelp.wordKnown && t.yelp.recent && known.length > 0 && !t.ill) {
    const hurt = t.yelp.name === 'hurt';
    return `It just ${hurt ? 'yelped' : 'squealed'}. *Say a word for that right now* (like *${hurt ? 'ouch' : 'yay'}*), then *pat it*.`;
  }
  if (t.ill) {
    return "It's ill, but it has what it needs now. Give it a minute and it will be well again.";
  }
  if (known.length === 0) {
    return 'It knows no words. *Click the ball* so it looks at it, then say *ball*: type it and press Enter, or turn the *Mic* on and say it out loud. Then press *Pat* to say "yes".';
  }
  if (verbs.length === 0) {
    return `It knows "${known[0].text}". Now an action: *don't click anything*, just say a word like *push* or *sleep*. It will start trying things (right now it is ${DOING[t.doing] ?? t.doing}). *Pat it the moment it does what you meant.*`;
  }
  if (!name) {
    return 'Give it a name: press *Name it* so it looks at you, say the name, then *pat it*.';
  }
  if (plainFeeling) {
    return `It's feeling ${plainFeeling.adjective}. To teach it a word for that: ${teachFeeling}.`;
  }
  if (nouns.length > 0) {
    return `Try *${name.text} ${verbs[0].text} ${nouns[0].text}*. Two words can be one: try teaching *lie down* or *wake up*. Scold it when it does something you don't want.`;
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
  draw(ctx, frame.state, {
    time: now / 1000,
    alpha: frame.alpha,
    previous: previous ?? current,
    listening:
      typing ||
      hearing ||
      (frame.state.lang.listening.tick >= 0 && frame.state.tick - frame.state.lang.listening.tick < TICK_HZ),
    playerSaid: playerSaid ? { text: playerSaid.text, age: (now - playerSaid.at) / 1000 } : null,
  });

  // The panel is text and bars: five updates a second is plenty.
  if (now - lastPanelAt > 200) {
    lastPanelAt = now;
    panel.update(frame.thinking);
    // Naming is a one-off: once it has a name, saying the name does what the button did.
    el('call').hidden = frame.thinking.words.some((w) => w.known && w.meaning?.kind === 'who');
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
