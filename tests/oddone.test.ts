import { describe, expect, it } from 'vitest';
import { plants } from '../src/data/plants.ts';
import type { Plant } from '../src/data/types.ts';
import { oddCandidates, oddRounds } from '../src/oddone.ts';

const ai = plants.find((p) => p.id === 'ai')!;
const ee = plants.find((p) => p.id === 'ee')!;
const wordOf = (it: { plant: Plant; branch: number; word: number }) =>
  it.plant.branches[it.branch].words[it.word];

/** Repeatable random numbers for tests. */
function seq(seed = 1) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

describe('odd one out rounds', () => {
  it('always has two words with the sound and one without', () => {
    for (const [target, other] of [[ai, ee], [ee, ai]] as const) {
      const next = oddRounds(target, [other], seq(7));
      for (let i = 0; i < 200; i++) {
        const r = next();
        expect(r.items).toHaveLength(3);
        r.items.forEach((it, j) => {
          const has = wordOf(it).segments.some((s) => s.phoneme === target.phoneme);
          expect(has).toBe(j !== r.odd);
          expect(it.plant.id).toBe(j === r.odd ? other.id : target.id);
        });
      }
    }
  });

  it('the two same-sound words use different spellings', () => {
    const next = oddRounds(ai, [ee], seq(3));
    for (let i = 0; i < 200; i++) {
      const r = next();
      const same = r.items.filter((_, j) => j !== r.odd);
      expect(same[0].branch).not.toBe(same[1].branch);
    }
  });

  it('the odd word moves between all three positions', () => {
    const next = oddRounds(ai, [ee], seq(11));
    const seen = new Set(Array.from({ length: 60 }, () => next().odd));
    expect([...seen].sort()).toEqual([0, 1, 2]);
  });

  it('every odd word is used once before any repeats', () => {
    const next = oddRounds(ai, [ee], seq(5));
    const pool = oddCandidates(ai, [ee]).length;
    const words = Array.from({ length: pool }, () => {
      const r = next();
      return wordOf(r.items[r.odd]).word;
    });
    expect(new Set(words).size).toBe(pool);
  });

  it('never takes the odd word from a growing plant or the same plant', () => {
    const stubs = plants.filter((p) => p.status !== 'ready');
    expect(oddCandidates(ai, [ai, ...stubs])).toHaveLength(0);
    expect(() => oddRounds(ai, stubs)).toThrow();
  });

  it('skips other-plant words that also contain the target sound', () => {
    const tricky: Plant = {
      ...ee,
      id: 'tricky',
      branches: [{ grapheme: 'ee', words: [{
        word: 'daisy',
        segments: [
          { idx: [0], phoneme: '/d/' },
          { idx: [1, 2], phoneme: '/ai/' },
          { idx: [3], phoneme: '/z/' },
          { idx: [4], phoneme: '/ee/', target: true },
        ],
      }] }],
    };
    expect(oddCandidates(ai, [tricky])).toHaveLength(0);
  });
});
