import { describe, expect, it } from 'vitest';
import { distance, FLOWER_HIT, flowerLabel, layoutPlant, TAG_H, TAG_W, type Point } from '../src/draw/layout.ts';
import { plants } from '../src/data/plants.ts';

const boxesOverlap = (a: Point, b: Point, w: number, h: number) =>
  Math.abs(a.x - b.x) < w && Math.abs(a.y - b.y) < h;

describe('plant layout', () => {
  it('lays out the /ai/ plant: 5 branches, left to right', () => {
    const l = layoutPlant([8, 7, 8, 4, 4]);
    expect(l.branches).toHaveLength(5);
    const xs = l.branches.map((b) => b.tip.x);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
  });

  // Plants 2 to 6 will have up to 7 branches of up to 8 words.
  for (let branches = 1; branches <= 7; branches++) {
    it(`${branches} branch(es): spelling tags never overlap`, () => {
      const l = layoutPlant(Array(branches).fill(8));
      for (let i = 0; i < l.branches.length; i++)
        for (let j = i + 1; j < l.branches.length; j++)
          expect(boxesOverlap(l.branches[i].tag, l.branches[j].tag, TAG_W, TAG_H)).toBe(false);
    });
  }

  for (let flowers = 1; flowers <= 8; flowers++) {
    it(`${flowers} flower(s): flowers keep a full touch target apart, and clear of the tag`, () => {
      const l = layoutPlant([flowers, flowers, flowers, flowers, flowers]);
      for (const b of l.branches) {
        for (let i = 0; i < b.flowers.length; i++) {
          for (let j = i + 1; j < b.flowers.length; j++)
            expect(distance(b.flowers[i], b.flowers[j])).toBeGreaterThanOrEqual(FLOWER_HIT * 1.2);
          // The open branch's own tag must stay tappable (it closes the branch).
          expect(boxesOverlap(b.flowers[i], b.tag, (FLOWER_HIT + TAG_W) / 2, (FLOWER_HIT + TAG_H) / 2)).toBe(false);
        }
      }
    });
  }
});

type Box = { left: number; top: number; right: number; bottom: number };
const overlap = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const flowerBox = (p: Point): Box => ({
  left: p.x - FLOWER_HIT / 2, right: p.x + FLOWER_HIT / 2, top: p.y - FLOWER_HIT / 2, bottom: p.y + FLOWER_HIT / 2,
});

describe('flower labels', () => {
  const longest = 'weights'; // a 7-letter stand-in for the longest likely word

  for (let flowers = 1; flowers <= 8; flowers++) {
    it(`${flowers} flower(s): no label touches a flower or another label`, () => {
      const l = layoutPlant(Array(5).fill(flowers));
      for (const b of l.branches) {
        const labels = b.flowers.map((p) => flowerLabel(b.tip, p, longest).box);
        labels.forEach((box, i) => {
          b.flowers.forEach((p) => expect(overlap(box, flowerBox(p))).toBe(false));
          labels.forEach((other, j) => j !== i && expect(overlap(box, other)).toBe(false));
        });
      }
    });
  }

  it('the real /ai/ words: no label touches a flower or another label', () => {
    const ai = plants.find((p) => p.id === 'ai')!;
    const l = layoutPlant(ai.branches.map((b) => b.words.length));
    l.branches.forEach((b, bi) => {
      const labels = b.flowers.map((p, n) => flowerLabel(b.tip, p, ai.branches[bi].words[n].word).box);
      labels.forEach((box, i) => {
        b.flowers.forEach((p) => expect(overlap(box, flowerBox(p))).toBe(false));
        labels.forEach((other, j) => j !== i && expect(overlap(box, other)).toBe(false));
      });
    });
  });
});

describe('open framing', () => {
  it('contains every flower, label and the tag', async () => {
    const { openBounds } = await import('../src/draw/layout.ts');
    const ai = plants.find((p) => p.id === 'ai')!;
    const l = layoutPlant(ai.branches.map((b) => b.words.length));
    l.branches.forEach((b, i) => {
      const words = ai.branches[i].words.map((w) => w.word);
      const f = openBounds(b, words);
      const inside = (box: Box) => box.left >= f.left && box.right <= f.right && box.top >= f.top && box.bottom <= f.bottom;
      b.flowers.forEach((p, n) => {
        expect(inside(flowerBox(p))).toBe(true);
        expect(inside(flowerLabel(b.tip, p, words[n]).box)).toBe(true);
      });
      expect(f.left <= b.tag.x - TAG_W / 2 && f.right >= b.tag.x + TAG_W / 2).toBe(true);
    });
  });
});
