import { describe, expect, it } from 'vitest';
import { parseAllowedWords, validatePlants, type PlantFile } from '../src/data/validate.ts';
import { segmentSpelling } from '../src/data/types.ts';
import allowedText from '../src/data/allowed-words.txt?raw';
import brokenAi from './fixtures/broken/ai.json';
import brokenEe from './fixtures/broken/ee.json';

const realFiles: PlantFile[] = Object.entries(
  import.meta.glob('../src/data/plants/*.json', { eager: true, import: 'default' }),
).map(([path, data]) => ({ file: path.split('/').pop()!, data }));

const allowed = parseAllowedWords(allowedText);
const clone = <T>(v: T): T => structuredClone(v);

/** The real /ai/ plant, deep-copied so a test can break one thing. */
function aiPlant() {
  const f = realFiles.find((f) => f.file === 'ai.json')!;
  return clone(f.data) as {
    branches: { grapheme: string; words: { word: string; segments: { idx: number[]; phoneme: string; target?: true }[] }[] }[];
  };
}
const rulesFor = (data: unknown, extra: Set<string> = allowed) =>
  validatePlants([{ file: 'ai.json', data }], extra).map((p) => p.rule);

describe('real data', () => {
  it('has the /ai/ plant and five growing stubs', () => {
    expect(realFiles.map((f) => f.file).sort()).toEqual([
      'ai.json', 'ee.json', 'igh.json', 'oa.json', 'oo-long.json', 'oo-short.json',
    ]);
  });

  it('passes every rule', () => {
    expect(validatePlants(realFiles, allowed)).toEqual([]);
  });

  it('has the 5 /ai/ branches with 4 to 8 words each', () => {
    const ai = aiPlant();
    expect(ai.branches.map((b) => b.grapheme)).toEqual(['ai', 'ay', 'a_e', 'eigh', 'ey']);
    for (const b of ai.branches) {
      expect(b.words.length).toBeGreaterThanOrEqual(4);
      expect(b.words.length).toBeLessThanOrEqual(8);
    }
  });
});

describe('segmentSpelling', () => {
  it('joins adjacent letters', () => expect(segmentSpelling('rain', [1, 2])).toBe('ai'));
  it('marks a split with _', () => expect(segmentSpelling('cake', [1, 3])).toBe('a_e'));
  it('handles a four-letter grapheme', () => expect(segmentSpelling('eight', [0, 1, 2, 3])).toBe('eigh'));
  it('lowercases', () => expect(segmentSpelling('May', [0])).toBe('m'));
});

describe('the deliberately broken fixture', () => {
  const problems = validatePlants(
    [
      { file: 'ai.json', data: brokenAi },
      { file: 'ee.json', data: brokenEe },
    ],
    allowed,
  );
  const rules = new Set(problems.map((p) => p.rule));

  it('fails', () => expect(problems.length).toBeGreaterThan(0));
  for (const rule of ['1', '2', '3', '4', '5']) {
    it(`breaks rule ${rule}`, () => expect(rules).toContain(rule));
  }
});

describe('each rule, one break at a time', () => {
  it('rule 1: a letter in no segment', () => {
    const ai = aiPlant();
    ai.branches[0].words[0].segments.pop(); // rain loses its "n"
    expect(rulesFor(ai)).toEqual(['1']);
  });

  it('rule 1: a letter in two segments', () => {
    const ai = aiPlant();
    ai.branches[0].words[0].segments[2].idx = [2, 3]; // "i" now in two segments
    expect(rulesFor(ai)).toEqual(['1']);
  });

  it('rule 1: an index past the end of the word', () => {
    const ai = aiPlant();
    ai.branches[0].words[0].segments[2].idx = [3, 4];
    expect(rulesFor(ai)).toEqual(['1']);
  });

  it('rule 2: no target', () => {
    const ai = aiPlant();
    delete ai.branches[0].words[0].segments[1].target;
    expect(rulesFor(ai)).toEqual(['2']);
  });

  it('rule 2: two targets', () => {
    const ai = aiPlant();
    ai.branches[0].words[0].segments[0].target = true;
    expect(rulesFor(ai)).toContain('2');
  });

  it('rule 2: split digraph indexed as adjacent letters', () => {
    const ai = aiPlant();
    const cake = ai.branches[2].words[0];
    cake.segments = [
      { idx: [0], phoneme: '/k/' },
      { idx: [1, 2], phoneme: '/ai/', target: true },
      { idx: [3], phoneme: '/k/' },
    ];
    expect(rulesFor(ai)).toEqual(['2']);
  });

  it('rule 2: target phoneme is not the plant phoneme', () => {
    const ai = aiPlant();
    ai.branches[0].words[0].segments[1].phoneme = '/ee/';
    expect(rulesFor(ai)).toEqual(['2']);
  });

  it('rule 3: the same word in two branches', () => {
    const ai = aiPlant();
    ai.branches[1].words.push(clone(ai.branches[0].words[0]));
    // "rain" in the ay branch also breaks rule 2; rule 3 must still be reported.
    expect(rulesFor(ai)).toContain('3');
  });

  it('rule 3: the same word in two plants, ignoring case', () => {
    const ai = aiPlant();
    const other = { id: 'ee', phoneme: '/ai/', label: 'x', status: 'ready', branches: [clone(ai.branches[1])] };
    other.branches[0].words[0].word = 'PLAY';
    const rules = validatePlants(
      [{ file: 'ai.json', data: ai }, { file: 'ee.json', data: other }],
      allowed,
    ).map((p) => p.rule);
    expect(rules).toContain('3');
  });

  it('rule 4: word not on the allowed list', () => {
    const ai = aiPlant();
    expect(rulesFor(ai, new Set([...allowed].filter((w) => w !== 'rain')))).toEqual(['4']);
  });

  it('rule 4: too short and too long', () => {
    const ai = aiPlant();
    const longAllowed = new Set([...allowed, 'ox', 'raindrops']);
    ai.branches[0].words[0].word = 'raindrops';
    ai.branches[0].words[0].segments = [
      { idx: [0], phoneme: '/r/' },
      { idx: [1, 2], phoneme: '/ai/', target: true },
      ...[3, 4, 5, 6, 7, 8].map((i) => ({ idx: [i], phoneme: '/x/' })),
    ];
    expect(rulesFor(ai, longAllowed)).toEqual(['4']);
  });

  it('rule 5: growing plant with no branches is fine', () => {
    expect(rulesFor({ id: 'ai', phoneme: '/ai/', label: 'x', status: 'growing', branches: [] })).toEqual([]);
  });

  it('rule 5: ready plant with no branches fails', () => {
    expect(rulesFor({ id: 'ai', phoneme: '/ai/', label: 'x', status: 'ready', branches: [] })).toEqual(['5']);
  });

  it('shape: file name must match id', () => {
    const rules = validatePlants([{ file: 'ee.json', data: aiPlant() }], allowed).map((p) => p.rule);
    expect(rules).toEqual(['shape']);
  });
});
