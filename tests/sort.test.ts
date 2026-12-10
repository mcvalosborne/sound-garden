import { describe, expect, it } from 'vitest';
import { wordQueue } from '../src/sort.ts';
import { plants } from '../src/data/plants.ts';

const ai = plants.find((p) => p.id === 'ai')!;
const total = ai.branches.reduce((n, b) => n + b.words.length, 0);
const key = (i: { branch: number; word: number }) => `${i.branch}:${i.word}`;

/** Small seeded generator so the shuffles are repeatable. */
function seeded(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

describe('"Which branch?" word order', () => {
  it('shows every word once before any repeats', () => {
    const next = wordQueue(ai, seeded(7));
    const round = Array.from({ length: total }, () => key(next()));
    expect(new Set(round).size).toBe(total);
  });

  it('never shows the same word twice in a row, across many rounds', () => {
    for (let seed = 1; seed < 40; seed++) {
      const next = wordQueue(ai, seeded(seed));
      let prev = '';
      for (let i = 0; i < total * 5; i++) {
        const k = key(next());
        expect(k).not.toBe(prev);
        prev = k;
      }
    }
  });

  it('only gives words that exist', () => {
    const next = wordQueue(ai, seeded(3));
    for (let i = 0; i < total; i++) {
      const { branch, word } = next();
      expect(ai.branches[branch].words[word]).toBeDefined();
    }
  });
});
