// The Aa switch (SC): English for things and actions, off at the start and remembered. Nothing may depend on storage (the
// Claude app forgets it), so a failed read or write only means it starts off again.

const AA_KEY = 'critters.aa';

let on = false;
const listeners: ((on: boolean) => void)[] = [];

try {
  on = localStorage.getItem(AA_KEY) === '1';
} catch {
  // Storage is unavailable: off.
}

export function englishOn(): boolean {
  return on;
}

export function setEnglish(next: boolean): void {
  on = next;
  document.body.classList.toggle('aa', on);
  try {
    localStorage.setItem(AA_KEY, on ? '1' : '0');
  } catch {
    // Not remembered: fine.
  }
  for (const f of listeners) f(on);
}

/** Called when Aa changes (not at the first reading: the page reads `englishOn()` for that). */
export function onEnglish(f: (on: boolean) => void): void {
  listeners.push(f);
}

/** Put the saved choice on the page; call once the body exists. */
export function applyEnglish(): void {
  document.body.classList.toggle('aa', on);
  const box = document.getElementById('aa') as HTMLInputElement | null;
  if (!box) return;
  box.checked = on;
  box.addEventListener('change', () => setEnglish(box.checked));
}
