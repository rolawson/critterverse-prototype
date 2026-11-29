// The microphone: turns what the player says out loud into the same text they could have typed.
//
// It uses the speech recognition built into the browser (Chrome, Edge, Safari). Nothing here
// touches the simulation: the caller gets words and sends them as an ordinary "say".
// In Chrome the browser sends the audio to its maker's servers to be turned into text.

/** The parts of the browser's recogniser this file uses. Browsers don't agree on a type for it. */
interface Recogniser {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  /** Experimental (Chrome): words to listen out for. */
  phrases?: unknown[];
  onstart: (() => void) | null;
  onresult: ((e: RecogniserResultEvent) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

interface RecogniserResultEvent {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}

type RecogniserMaker = new () => Recogniser;

function findRecogniser(): RecogniserMaker | null {
  const w = window as unknown as { SpeechRecognition?: RecogniserMaker; webkitSpeechRecognition?: RecogniserMaker };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export interface VoiceHandlers {
  /** The player has started to speak. This is the moment the pet should pin the word on. */
  onSpeechStart(): void;
  /** A running guess at what is being said. */
  onHearing(text: string): void;
  /** What was said, once the browser has settled on it. `alternatives` holds every candidate
   *  transcript for the same utterance, best first (the first equals `text`). */
  onSaid(text: string, alternatives?: string[]): void;
  /** The mic was switched on or off, by the player or because something went wrong. */
  onState(on: boolean, problem: string | null): void;
  /** The words the pet has met, to nudge the recogniser towards them. Read each time a session starts. */
  getPhrases?(): string[];
}

export interface Voice {
  readonly supported: boolean;
  readonly on: boolean;
  toggle(): void;
}

/**
 * Whatever else wants to know when a microphone starts or stops listening, on any page (SN: the game's sounds are turned
 * down meanwhile, so the mic doesn't take a landing or the jambox for words). Returns how to stop being told.
 */
const micWatchers = new Set<(on: boolean) => void>();
export function onMicChange(fn: (on: boolean) => void): () => void {
  micWatchers.add(fn);
  return () => void micWatchers.delete(fn);
}
function tellMic(on: boolean): void {
  for (const fn of micWatchers) {
    try {
      fn(on);
    } catch {
      // One watcher failing doesn't stop the mic.
    }
  }
}

/** Stop restarting if the browser ends the session this many times in quick succession. */
const MAX_QUICK_RESTARTS = 5;
const QUICK_MS = 1000;
/** How many candidate transcripts to ask the browser for per utterance. */
const MAX_ALTERNATIVES = 4;

/** Tell browsers that support it which words to expect. Does nothing, quietly, where it isn't supported. */
function biasTowards(r: Recogniser, words: string[]): void {
  try {
    const Phrase = (window as unknown as { SpeechRecognitionPhrase?: new (text: string, boost: number) => unknown })
      .SpeechRecognitionPhrase;
    if (!Phrase || !('phrases' in r) || words.length === 0) return;
    r.phrases = [...new Set(words.map((w) => w.trim()).filter(Boolean))].slice(0, 500).map((w) => new Phrase(w, 5));
  } catch {
    // Not supported here: the mic works as before.
  }
}

export function createVoice(handlers: VoiceHandlers): Voice {
  let rec: Recogniser | null = null;
  let wanted = false;
  let speaking = false;
  let lastStartAt = 0;
  let quickRestarts = 0;

  function switchOff(problem: string | null): void {
    wanted = false;
    speaking = false;
    const old = rec;
    rec = null;
    if (old) {
      old.onend = null;
      try {
        old.stop();
      } catch {
        // Already stopped.
      }
    }
    handlers.onState(false, problem);
    tellMic(false);
  }

  function begin(): void {
    const Maker = findRecogniser();
    if (!Maker) return switchOff('This browser has no voice input. Try Chrome, Edge or Safari.');
    const r = new Maker();
    r.continuous = true;
    r.interimResults = true;
    r.lang = navigator.language || 'en-US';
    r.maxAlternatives = MAX_ALTERNATIVES;
    biasTowards(r, handlers.getPhrases?.() ?? []);
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i];
        const text = (result[0]?.transcript ?? '').trim();
        if (!text) continue;
        if (!speaking) {
          speaking = true;
          handlers.onSpeechStart();
        }
        if (result.isFinal) {
          speaking = false;
          const alternatives: string[] = [];
          for (let j = 0; j < result.length; j++) {
            const alt = (result[j]?.transcript ?? '').trim();
            if (alt) alternatives.push(alt);
          }
          handlers.onSaid(text, alternatives);
        } else handlers.onHearing(text);
      }
    };
    r.onerror = (e) => {
      const kind = e.error ?? '';
      // Silence and a cancelled session are normal; the session just ends and is started again.
      if (kind === 'no-speech' || kind === 'aborted') return;
      if (kind === 'not-allowed' || kind === 'service-not-allowed') {
        return switchOff('The browser blocked the microphone. Allow it for this page and try again.');
      }
      if (kind === 'audio-capture') return switchOff('No microphone was found.');
      switchOff("Voice input isn't working in this browser. Try Chrome, Edge or Safari.");
    };
    r.onend = () => {
      // Browsers end a session after a pause. Keep listening for as long as the mic is switched on.
      if (!wanted || rec !== r) return;
      const now = performance.now();
      quickRestarts = now - lastStartAt < QUICK_MS ? quickRestarts + 1 : 0;
      if (quickRestarts >= MAX_QUICK_RESTARTS) return switchOff('The microphone keeps cutting out.');
      speaking = false;
      begin();
    };
    rec = r;
    lastStartAt = performance.now();
    try {
      r.start();
    } catch {
      switchOff("The microphone couldn't be started.");
    }
  }

  return {
    get supported() {
      return findRecogniser() !== null;
    },
    get on() {
      return wanted;
    },
    toggle() {
      if (wanted) return switchOff(null);
      wanted = true;
      quickRestarts = 0;
      handlers.onState(true, null);
      tellMic(true);
      begin();
    },
  };
}
