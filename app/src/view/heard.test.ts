import { describe, expect, it } from 'vitest';
import { typedOverHeard } from './heard.ts';

describe('typing over what the microphone heard', () => {
  it('the first keystroke replaces the heard words', () => {
    expect(typedOverHeard('it', 'ite', 'e')).toBe('e');
    expect(typedOverHeard('it', 'eit', 'e')).toBe('e');
  });
  it('a paste replaces them too', () => {
    expect(typedOverHeard('it', 'iteat', 'eat')).toBe('eat');
  });
  it('a deletion clears them', () => {
    expect(typedOverHeard('it', 'i', null)).toBe('');
    expect(typedOverHeard('hearing…', '', null)).toBe('');
  });
  it('with no inserted text reported, keeps only what was added', () => {
    expect(typedOverHeard('it', 'iteat', null)).toBe('eat');
  });
});
