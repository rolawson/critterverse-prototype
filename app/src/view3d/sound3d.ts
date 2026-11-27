// Sound for the 3D room (pass 3D, slice 7; Rob, 11/27: "yes build sound").
//
// The flat game's own two sounds, made on the spot with no sound files: the jambox's tune, over and over while it plays,
// and the doll's squeak. The notes and the shapes of the sounds are the flat game's (view/main.ts), copied here so the
// flat page is left as it is while the 3D page is a test beside it. When 3D is merged, both pages should play from one
// file.
//
// Browsers (Safari on a phone most of all) only let a page make sound once the player has touched it, from inside that
// touch. So `unlock` is called at the first press anywhere on the page, and anything before that is silent.

/** The tune: each note's pitch (Hz) and length (seconds). */
const TUNE: [number, number][] = [
  [523.25, 0.3], [659.25, 0.3], [783.99, 0.3], [659.25, 0.3], [698.46, 0.45], [587.33, 0.3], [523.25, 0.6],
  [392.0, 0.3], [440.0, 0.3], [523.25, 0.3], [587.33, 0.3], [659.25, 0.6], [523.25, 0.6],
];
const PHRASE_MS = TUNE.reduce((a, [, len]) => a + len, 0) * 1000;

export interface Sound3D {
  /** Call from inside a press: switches sound on where the browser was holding it back. */
  unlock(): void;
  /** Keep the tune in step with the game: playing while `want`, silent otherwise. Call often; it only acts on a change. */
  tune(want: boolean): void;
  squeak(): void;
  /** Whether the browser is letting sound out yet. */
  ready(): boolean;
}

export function makeSound(): Sound3D {
  let audio: AudioContext | null = null;
  let timer = 0;
  /** The notes of the phrase now scheduled, and when (audio time) it ends. A new phrase never starts before that. */
  let notes: OscillatorNode[] = [];
  let phraseEnd = 0;
  const ready = (): boolean => !!audio && audio.state === 'running';

  function phrase(): void {
    if (!audio || !ready()) return;
    try {
      let t = Math.max(audio.currentTime + 0.05, phraseEnd);
      notes = notes.filter((o) => o.context.currentTime < phraseEnd);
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
        notes.push(osc);
        t += len;
      }
      phraseEnd = t;
    } catch {
      // No sound here: the notes over the jambox still show it playing.
    }
  }
  function stop(): void {
    window.clearInterval(timer);
    timer = 0;
    // Silence what is already scheduled too (turned off, or the page put away, mid-phrase).
    for (const osc of notes) {
      try {
        osc.stop();
      } catch {
        // Already over.
      }
    }
    notes = [];
    phraseEnd = 0;
  }

  return {
    ready,
    unlock(): void {
      try {
        audio ??= new AudioContext();
        if (audio.state === 'suspended') void audio.resume();
      } catch {
        // No sound in this browser.
      }
    },
    tune(want: boolean): void {
      if (!want) {
        if (timer) stop();
        return;
      }
      // (Already playing; or not yet allowed to: it starts at the first tick after the first touch.)
      if (timer || !ready()) return;
      phrase();
      timer = window.setInterval(phrase, PHRASE_MS);
    },
    squeak(): void {
      if (!audio || !ready()) return;
      try {
        // A short rising chirp.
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
        // No sound here: the picture still shows it squeezed.
      }
    },
  };
}
