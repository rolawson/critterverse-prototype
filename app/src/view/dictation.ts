// Keyboard dictation (SC): on a phone the keyboard's own microphone drops what you said into the box as one multi-letter
// insert, and nothing follows. If that is all that has arrived, and nothing more comes for a moment, it is sent, as if
// Enter had been pressed. Typing is never sent this way: one letter at a time is not dictation, and typing after a dictated
// insert takes the word back into the player's hands.

/** How long the box must stay quiet after a dictated insert before it is sent. */
export const DICTATION_QUIET_MS = 1500;

/** The kinds of input the browser reports that are text going in (not deleting, a paste, or a word swapped for another). */
const INSERTS = new Set(['insertText', 'insertFromDictation', 'insertCompositionText']);

/**
 * Is this input a dictated one: text of more than one character put in at once, by something other than a paste or a drop?
 * A letter typed is not. `grew` is how many characters longer the box is for it: an Android keyboard reports the whole word
 * so far with every letter, and only the one letter is new.
 */
export function isDictatedInsert(inputType: string, data: string | null, grew: number): boolean {
  if (!INSERTS.has(inputType)) return false;
  if (typeof data !== 'string') return false;
  return [...data.trim()].length > 1 && grew > 1;
}

/**
 * Watches the box. `input` says what each input event was and when; `due` says whether the box has been left alone long
 * enough to send what was dictated. It sends once, and starts again at the next input.
 */
export class DictationWatch {
  private lastAt = -Infinity;
  private armed = false;

  input(inputType: string, data: string | null, grew: number, now: number): void {
    if (isDictatedInsert(inputType, data, grew)) {
      this.armed = true;
      this.lastAt = now;
      return;
    }
    // Anything else (a letter typed, a delete, a paste) puts the box in the player's hands.
    this.armed = false;
    this.lastAt = now;
  }

  /** The box was emptied or sent by Enter: nothing is waiting. */
  reset(): void {
    this.armed = false;
  }

  /** Is it time to send? True once, when something dictated has been left alone for the quiet time. */
  due(now: number, text: string): boolean {
    if (!this.armed || !text.trim()) return false;
    if (now - this.lastAt < DICTATION_QUIET_MS) return false;
    this.armed = false;
    return true;
  }

  get waiting(): boolean {
    return this.armed;
  }
}
