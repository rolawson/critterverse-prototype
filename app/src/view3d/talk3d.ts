// Parity (RR part 4): talking to it. The word box as the flat game has it: the microphone, the keyboard's own dictation,
// and the last six words (↻: a tap says the newest again, a hold offers the last six, Up and Down in the box step through
// them). Built from the flat game's own modules (src/view/), with its glue (view/main.ts, "Player input" to "Voice")
// carried over as it is. main.ts keeps only what you said over the picture and the picture's height under a phone's keyboard.

import './talk3d.css';
import { Again } from '../view/again.ts';
import { englishOn } from '../view/aa.ts';
import { DictationWatch, DICTATION_QUIET_MS } from '../view/dictation.ts';
import { typedOverHeard } from '../view/heard.ts';
import { micNote } from '../view/logmap.ts';
import { pickHeard } from '../view/soundalike.ts';
import { createVoice } from '../view/voice.ts';
import type { Shell } from './shell3d.ts';

export interface Talk {
  /** Say a word as typing it and pressing Enter does: the critter notes what it is looking at, hears it, and it is kept. */
  say(text: string): void;
}

const el = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const e = document.getElementById(id);
  if (!e) throw new Error(`#${id} is missing from 3d.html`);
  return e as T;
};

const RECENT_KEY = 'critters.recent'; // (the flat game's own list, so a word said in one can be said again in the other)
const RECENT_MAX = 6;
const TYPE_PROMPT = 'Type a word';
const MIC_PROMPT = 'Listening… just say the words';

export function mountTalk(shell: Shell): Talk {
  const { client } = shell;
  const input = shell.sayBox;
  const narrow = window.matchMedia('(max-width: 880px)');
  const micButton = el<HTMLButtonElement>('mic');
  const note = el('talknote');

  let typing = false;
  let hearing = false;
  let lastKeyAt = 0;
  const listeningNow = (): void => shell.setListening(typing || hearing);

  // A line under the box for a few seconds: a blocked microphone (always), or what the microphone wrote (with Aa on), where
  // the flat game puts them in its log.
  let noteTimer = 0;
  function showNote(text: string, ms = 6000): void {
    window.clearTimeout(noteTimer);
    note.textContent = text;
    note.hidden = false;
    noteTimer = window.setTimeout(() => (note.hidden = true), ms);
  }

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

  // --- The last six words ------------------------------------------------------------------------------------------
  let recent: string[] = [];
  /** Where Up and Down have got to in `recent` (-1: not stepping). */
  let recentAt = -1;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    if (Array.isArray(saved)) recent = saved.filter((t): t is string => typeof t === 'string' && t.length > 0 && t.length <= 40).slice(0, RECENT_MAX);
  } catch {
    // Storage is unavailable or the list unreadable: start with none.
  }

  /** The critter hears this, however it got here: typed, spoken, or tapped again. */
  function sayToPet(text: string, again = false): void {
    shell.hear(text);
    if (!again) rememberSaid(text);
  }
  /** Said with one tap: said now, so the critter notes what it is looking at and doing now. */
  function sayAgain(text: string): void {
    client.send({ type: 'listen' });
    sayToPet(text, true);
  }
  const again = new Again({ button: el<HTMLButtonElement>('again'), word: el('againword'), picker: el('recent'), input, say: sayAgain });
  again.set(recent);
  function rememberSaid(text: string): void {
    recent = [text, ...recent.filter((t) => t.toLowerCase() !== text.toLowerCase())].slice(0, RECENT_MAX);
    if (!shell.keepsNothing) {
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
      } catch {
        // Not remembered: fine.
      }
    }
    again.set(recent);
  }

  // --- Typing and the keyboard's dictation ---------------------------------------------------------------------------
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
    // First keystroke: the critter notes what it is looking at and doing right now.
    if (hasText && !typing) client.send({ type: 'listen' });
    typing = hasText;
    lastKeyAt = performance.now();
    listeningNow();
  });

  /** What is in the box goes to the critter: Enter, or a dictated word left alone for a moment. */
  function submitSaid(): void {
    if (input.classList.contains('heard')) return clearHeard(); // already sent by the microphone
    const text = input.value.trim();
    if (!text) return;
    // If the word was typed ahead and held back for the right moment, that moment is now.
    if (performance.now() - lastKeyAt > 1200) client.send({ type: 'listen' });
    sayToPet(text);
    input.value = '';
    typing = false;
    listeningNow();
    recentAt = -1;
    dictation.reset();
    saidLength = input.value.length;
    window.clearTimeout(dictationTimer);
    // (A word sent by dictation leaves the keyboard as it was; Enter keeps the cursor in the box.)
    if (document.activeElement !== input && !narrow.matches) input.focus();
  }
  el<HTMLFormElement>('talk').addEventListener('submit', (e) => {
    e.preventDefault();
    submitSaid();
    if (narrow.matches ? document.activeElement === input : true) input.focus();
  });

  input.addEventListener('keydown', (e) => {
    if ((e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || recent.length === 0) return;
    // Never throw away a word you are in the middle of typing.
    if (recentAt < 0 && input.value.trim() && e.key === 'ArrowUp') return;
    e.preventDefault();
    recentAt = e.key === 'ArrowUp' ? Math.min(recent.length - 1, recentAt + 1) : Math.max(-1, recentAt - 1);
    input.value = recentAt >= 0 ? recent[recentAt]! : '';
    input.setSelectionRange(input.value.length, input.value.length);
    input.dispatchEvent(new Event('input')); // counts as typing it
  });

  // --- The microphone --------------------------------------------------------------------------------------------------
  /** Show what the microphone is hearing in the box, so a mishearing ("eat" heard as "it") can be seen. Never over typing. */
  function showHeard(text: string): void {
    if (typing) return;
    window.clearTimeout(heardTimer);
    input.classList.add('heard');
    input.value = text;
    heardText = text;
  }
  /** Every word the critters have met (both, with two), with how well each is known. */
  function metWords(): { text: string; known: boolean; timesHeard: number }[] {
    const seen = new Set<string>();
    const out: { text: string; known: boolean; timesHeard: number }[] = [];
    for (const c of shell.state()?.critters ?? []) {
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
    // The moment you start to speak is the moment the critter pins the word on, as the first keystroke does.
    onSpeechStart: () => {
      hearing = true;
      listeningNow();
      client.send({ type: 'listen' });
    },
    onHearing: (text) => showHeard(`${text.toLowerCase()}…`),
    onSaid: (text, alternatives) => {
      hearing = false;
      listeningNow();
      // The guess, and the spelling, that matches words the critters have met ("betty" while "beddy" is being taught).
      const wrote = text.toLowerCase();
      const picked = pickHeard(alternatives?.length ? alternatives : [text], metWords());
      const said = picked.changed && picked.text ? picked.text : wrote;
      if (said !== wrote && englishOn()) showNote(micNote(wrote, said).english, 3500);
      // The words stay in the box for a moment after they are sent, so you can see what it heard.
      showHeard(said);
      sayToPet(said);
      heardTimer = window.setTimeout(clearHeard, 1800);
    },
    onState: (on, problem) => {
      hearing = false;
      listeningNow();
      micButton.setAttribute('aria-pressed', String(on));
      micButton.setAttribute('aria-label', on ? 'Microphone on: tap to turn it off' : 'Microphone');
      input.placeholder = on ? MIC_PROMPT : TYPE_PROMPT;
      if (!on) clearHeard();
      if (problem) showNote(problem);
      // Blocked or missing (as inside the claude.ai frame): no mic to tap. It comes back with the next page load.
      if (problem && /blocked|No microphone/.test(problem)) micButton.hidden = true;
    },
  });
  if (!voice.supported) micButton.hidden = true;
  micButton.addEventListener('click', () => voice.toggle());
  // (The mic's press doesn't take the cursor from the box either.)
  for (const type of ['pointerdown', 'mousedown'] as const) {
    micButton.addEventListener(type, (e) => {
      if (document.activeElement === input) e.preventDefault();
    });
  }

  // --- The cursor stays in the box -------------------------------------------------------------------------------------
  // A tap on the box on a phone: the cursor goes in without the phone scrolling the page to it (not while the mic is on).
  let boxTouch: { x: number; y: number } | null = null;
  input.addEventListener('touchstart', (e) => {
    const p = e.touches[0];
    boxTouch = document.activeElement !== input && p ? { x: p.clientX, y: p.clientY } : null;
  });
  input.addEventListener('touchend', (e) => {
    const p = e.changedTouches[0];
    const tapped = boxTouch && p && Math.hypot(p.clientX - boxTouch.x, p.clientY - boxTouch.y) < 10;
    boxTouch = null;
    if (!tapped || !narrow.matches || voice.on) return;
    e.preventDefault();
    input.focus({ preventScroll: true });
  });
  // Pat, Scold, the buttons a tap opens over the picture and a tap in the picture don't take the cursor from the box, so on
  // a phone the keyboard stays up (flat glue, Rob 11/22; ↻ and its list do the same in again.ts). On an iPhone it is the
  // mouse press Safari makes up after a tap that moves the cursor, so both are held back.
  for (const id of ['stage3d', 'taps', 'pat', 'scold']) {
    const area = document.getElementById(id);
    for (const type of ['pointerdown', 'mousedown'] as const) {
      area?.addEventListener(type, (e) => {
        const onButton = area instanceof HTMLCanvasElement || (e.target instanceof Element && e.target.closest('button') !== null);
        if (document.activeElement === input && onButton) e.preventDefault();
      });
    }
  }

  return {
    say: (text) => {
      client.send({ type: 'listen' });
      sayToPet(text);
    },
  };
}
