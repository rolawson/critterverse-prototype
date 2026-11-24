import { describe, expect, it } from 'vitest';
import { DICTATION_QUIET_MS, DictationWatch, isDictatedInsert } from './dictation.ts';

describe('SC: keyboard dictation', () => {
  it('a multi-character insert that is not a paste is dictation', () => {
    expect(isDictatedInsert('insertText', 'boba', 4)).toBe(true);
    expect(isDictatedInsert('insertFromDictation', 'eat ball', 8)).toBe(true);
  });

  it('never fires on a typed single character, a paste, a delete or nothing', () => {
    expect(isDictatedInsert('insertText', 'b', 1)).toBe(false);
    expect(isDictatedInsert('insertText', ' ', 1)).toBe(false);
    expect(isDictatedInsert('insertFromPaste', 'boba', 4)).toBe(false);
    expect(isDictatedInsert('insertFromDrop', 'boba', 4)).toBe(false);
    expect(isDictatedInsert('deleteContentBackward', null, 0)).toBe(false);
    expect(isDictatedInsert('insertText', null, 0)).toBe(false);
    expect(isDictatedInsert('insertLineBreak', null, 0)).toBe(false);
    // (A word the keyboard swapped for another is not one either.)
    expect(isDictatedInsert('insertReplacementText', 'boba', 2)).toBe(false);
  });

  it('never fires on an Android keyboard, which reports the whole word so far with every letter', () => {
    const w = new DictationWatch();
    for (let i = 1; i <= 4; i++) w.input('insertCompositionText', 'boba'.slice(0, i), 1, i * 100);
    expect(w.waiting).toBe(false);
    expect(w.due(60000, 'boba')).toBe(false);
  });

  it('sends once, after the box has been quiet for 1.5 s', () => {
    const w = new DictationWatch();
    w.input('insertText', 'boba', 4, 1000);
    expect(w.due(1000 + DICTATION_QUIET_MS - 1, 'boba')).toBe(false);
    expect(w.due(1000 + DICTATION_QUIET_MS, 'boba')).toBe(true);
    expect(w.due(1000 + DICTATION_QUIET_MS + 50, 'boba')).toBe(false);
  });

  it('waits again when more arrives', () => {
    const w = new DictationWatch();
    w.input('insertText', 'eat', 3, 0);
    w.input('insertText', ' ball', 5, 1000);
    expect(w.due(1000 + DICTATION_QUIET_MS - 1, 'eat ball')).toBe(false);
    expect(w.due(1000 + DICTATION_QUIET_MS, 'eat ball')).toBe(true);
  });

  it('typing one letter after a dictated word takes it back: nothing is sent', () => {
    const w = new DictationWatch();
    w.input('insertText', 'boba', 4, 0);
    w.input('insertText', 's', 1, 500);
    expect(w.due(5000, 'bobas')).toBe(false);
  });

  it('typed letters alone are never sent, however long the box is left', () => {
    const w = new DictationWatch();
    for (const [i, c] of [...'boba'].entries()) w.input('insertText', c, 1, i * 100);
    expect(w.due(60000, 'boba')).toBe(false);
  });

  it('an empty box, or one that was sent or cleared, sends nothing', () => {
    const w = new DictationWatch();
    w.input('insertText', 'boba', 4, 0);
    expect(w.due(5000, '  ')).toBe(false);
    w.input('insertText', 'boba', 4, 6000);
    w.reset();
    expect(w.due(9000, 'boba')).toBe(false);
  });
});
