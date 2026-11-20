// What is left in the text box when the player types over words the microphone put there.
// No DOM here, so it can be tested on its own.

/**
 * The box showed `heard` (from the microphone) and the player has just typed, so it now holds `value`.
 * Their keystroke replaces the heard words; it never adds to them ("it" then typing "eat" must give "eat", not "iteat").
 * `typed` is the text the keystroke inserted, when the browser says (InputEvent.data); null for a deletion.
 */
export function typedOverHeard(heard: string, value: string, typed: string | null): string {
  if (typed !== null && typed !== '') return typed;
  // No inserted text reported: whatever the keystroke added around the heard words, or nothing for a deletion.
  if (value.startsWith(heard)) return value.slice(heard.length);
  if (value.endsWith(heard)) return value.slice(0, value.length - heard.length);
  return value.length < heard.length ? '' : value;
}
