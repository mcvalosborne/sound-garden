/**
 * Bead layout: turns a word's segments into grid positions. Pure, so it can
 * be tested without a browser.
 *
 * Each letter gets one grid column (1-based). A segment whose letters are
 * adjacent becomes one bead spanning those columns. A split digraph (a_e in
 * "cake") becomes two bead halves joined by a bridge that arches over the
 * letters between them, so it reads as one grapheme, not two letters.
 */
import type { Word } from './data/types.ts';

export interface Bead {
  letters: string;
  /** First grid column, 1-based. */
  col: number;
  span: number;
  phoneme: string;
  target: boolean;
  /** Set on the two halves of a split digraph. */
  split?: 'start' | 'end';
}

export interface Bridge {
  /** Column of the first half and of the last half. */
  from: number;
  to: number;
  target: boolean;
}

export interface BeadLayout {
  columns: number;
  beads: Bead[];
  bridges: Bridge[];
}

/** Group ascending indexes into runs of adjacent letters: [1, 3] -> [[1], [3]]. */
function runs(idx: number[]): number[][] {
  const out: number[][] = [];
  for (const i of idx) {
    const last = out[out.length - 1];
    if (last && i === last[last.length - 1] + 1) last.push(i);
    else out.push([i]);
  }
  return out;
}

export function layoutBeads(word: Word): BeadLayout {
  const beads: Bead[] = [];
  const bridges: Bridge[] = [];

  for (const seg of word.segments) {
    const target = seg.target === true;
    const parts = runs(seg.idx);
    parts.forEach((run, n) => {
      beads.push({
        letters: run.map((i) => word.word[i]).join(''),
        col: run[0] + 1,
        span: run.length,
        phoneme: seg.phoneme,
        target,
        split: parts.length > 1 ? (n === 0 ? 'start' : 'end') : undefined,
      });
    });
    if (parts.length > 1) {
      bridges.push({ from: parts[0][0] + 1, to: parts[parts.length - 1][0] + 1, target });
    }
  }

  beads.sort((a, b) => a.col - b.col);
  return { columns: word.word.length, beads, bridges };
}
