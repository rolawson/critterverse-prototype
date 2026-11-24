// The "say it again" button inside the text box (SC): at its right, a ↻ and the last word said. A tap says it again; holding
// for about half a second opens the last six to pick from. Neither may move the keyboard: the same trick as Pat and Scold,
// the press is not allowed to take the cursor away from the box (and never gives it to it).

export const HOLD_MS = 500;

export interface AgainDeps {
  button: HTMLButtonElement;
  word: HTMLElement;
  picker: HTMLElement;
  input: HTMLInputElement;
  /** Say this word to the pet (a word said again). */
  say: (text: string) => void;
}

export class Again {
  private recent: string[] = [];
  private timer = 0;
  private held = false;
  private readonly d: AgainDeps;

  constructor(d: AgainDeps) {
    this.d = d;
    const { button, picker, input } = d;
    // A press on the button or the picker leaves the cursor where it is (and so the keyboard up, or down).
    for (const area of [button, picker]) {
      for (const type of ['pointerdown', 'mousedown'] as const) {
        area.addEventListener(type, (e) => {
          if (document.activeElement === input && e.target instanceof Element && e.target.closest('button') !== null) e.preventDefault();
        });
      }
      area.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    button.addEventListener('pointerdown', () => {
      this.held = false;
      window.clearTimeout(this.timer);
      this.timer = window.setTimeout(() => {
        this.held = true;
        this.openPicker();
      }, HOLD_MS);
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) button.addEventListener(type, () => window.clearTimeout(this.timer));
    button.addEventListener('click', () => {
      if (this.held) {
        this.held = false;
        return;
      }
      this.closePicker();
      if (this.recent[0]) d.say(this.recent[0]);
    });
    // Anything else pressed closes the picker.
    document.addEventListener('pointerdown', (e) => {
      if (!picker.hidden && e.target instanceof Node && !picker.contains(e.target) && !button.contains(e.target)) this.closePicker();
    });
    button.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        this.openPicker();
      }
    });
  }

  /** The words said lately, newest first. */
  set(recent: string[]): void {
    this.recent = recent;
    const { button, word } = this.d;
    button.hidden = recent.length === 0;
    word.textContent = recent[0] ?? '';
    button.setAttribute('aria-label', recent[0] ? `Say ${recent[0]} again. Hold for the last ${Math.min(6, recent.length)}.` : 'Say it again');
    if (!this.d.picker.hidden) this.fill();
  }

  private fill(): void {
    const { picker } = this.d;
    picker.textContent = '';
    for (const text of this.recent.slice(0, 6)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.setAttribute('role', 'option');
      b.addEventListener('click', () => {
        this.closePicker();
        this.d.say(text);
      });
      picker.append(b);
    }
  }

  openPicker(): void {
    if (this.recent.length === 0) return;
    this.fill();
    this.d.picker.hidden = false;
  }

  closePicker(): void {
    this.d.picker.hidden = true;
  }
}
