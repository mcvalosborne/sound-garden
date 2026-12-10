import { describe, expect, it } from 'vitest';
import { layoutBeads } from '../src/beads.ts';
import { plants } from '../src/data/plants.ts';
import type { Word } from '../src/data/types.ts';

const ai = plants.find((p) => p.id === 'ai')!;
const find = (w: string): Word => ai.branches.flatMap((b) => b.words).find((x) => x.word === w)!;
const summary = (w: string) => layoutBeads(find(w)).beads.map((b) => [b.letters, b.col, b.span, b.target, b.split ?? null]);

describe('bead layout', () => {
  it('rain: r | ai | n, with ai the target', () => {
    expect(summary('rain')).toEqual([
      ['r', 1, 1, false, null],
      ['ai', 2, 2, true, null],
      ['n', 4, 1, false, null],
    ]);
    expect(layoutBeads(find('rain')).bridges).toEqual([]);
  });

  it('cake: a_e is one grapheme in two halves joined by a bridge over the k', () => {
    expect(summary('cake')).toEqual([
      ['c', 1, 1, false, null],
      ['a', 2, 1, true, 'start'],
      ['k', 3, 1, false, null],
      ['e', 4, 1, true, 'end'],
    ]);
    expect(layoutBeads(find('cake')).bridges).toEqual([{ from: 2, to: 4, target: true }]);
  });

  it('eight: eigh is one four-letter bead, then t', () => {
    expect(summary('eight')).toEqual([
      ['eigh', 1, 4, true, null],
      ['t', 5, 1, false, null],
    ]);
  });

  it('chain: ch is one bead', () => {
    expect(summary('chain')[0]).toEqual(['ch', 1, 2, false, null]);
  });

  it('every word: beads cover each column once and spell the word left to right', () => {
    for (const branch of ai.branches) {
      for (const word of branch.words) {
        const { columns, beads, bridges } = layoutBeads(word);
        expect(columns).toBe(word.word.length);
        expect(beads.map((b) => b.letters).join('')).toBe(word.word);
        let col = 1;
        for (const b of beads) {
          expect(b.col).toBe(col);
          col += b.span;
        }
        expect(beads.filter((b) => b.target).length).toBe(branch.grapheme.includes('_') ? 2 : 1);
        expect(bridges.length).toBe(branch.grapheme.includes('_') ? 1 : 0);
      }
    }
  });
});
