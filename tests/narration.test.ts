import { describe, expect, it } from 'vitest';
import { plants } from '../src/data/plants.ts';
import { exampleWord, oddPromptText, promptWords, wordAt, wordTimings } from '../src/narration.ts';

const ready = plants.filter((p) => p.status === 'ready');

describe('spoken prompts', () => {
  it('use the example word from the label', () => {
    expect(ready.map(exampleWord)).toEqual(['rain', 'tree']);
    expect(oddPromptText(ready[0])).toBe("Two of these words have the sound you hear in rain. Which one doesn't?");
  });

  it('every plant label gives an example word', () => {
    for (const p of plants) expect(exampleWord(p)).toMatch(/^[a-z]+$/);
  });

  it('never name a sound on its own', () => {
    for (const p of ready) expect(oddPromptText(p)).not.toMatch(/\//);
  });

  it('turn character timings into word timings', () => {
    const text = 'Hear in rain.';
    const chars = text.split('');
    const starts = chars.map((_, i) => i * 0.1);
    const ends = chars.map((_, i) => i * 0.1 + 0.08);
    const w = wordTimings(text, chars, starts, ends);
    expect(promptWords(text)).toEqual(['Hear', 'in', 'rain.']);
    expect(w.map((x) => [x.start, +x.end.toFixed(2)])).toEqual([[0, 0.38], [0.5, 0.68], [0.8, 1.28]]);
    expect(() => wordTimings('other', chars, starts, ends)).toThrow();
  });

  it('find the word being spoken', () => {
    const w = [{ start: 0.1, end: 0.4 }, { start: 0.5, end: 0.9 }];
    expect(wordAt(w, 0)).toBe(-1);
    expect(wordAt(w, 0.2)).toBe(0);
    expect(wordAt(w, 0.45)).toBe(0);
    expect(wordAt(w, 0.6)).toBe(1);
    expect(wordAt(w, 2)).toBe(-1);
  });
});
