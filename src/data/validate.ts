/**
 * Data validator. Pure: takes parsed JSON and the allowed word list,
 * returns a list of problems. The CLI wrapper (scripts/validate-data.ts)
 * reads the files; the tests call this directly.
 *
 * Rules (from BRIEF.md):
 *  1. Every letter index of the word appears in exactly one segment.
 *  2. Each word has exactly one target segment, and its letters (in index
 *     order, with "_" for a split) equal the branch grapheme.
 *  3. No word appears in two branches or two plants.
 *  4. Every word is 3 to 8 letters and on the allowed word list.
 *  5. Plants with status "growing" may have no branches.
 *
 * Plus structural checks that keep the rules meaningful: valid shape,
 * unique plant ids matching file names, target phoneme equals the plant's
 * phoneme, ready plants have at least one branch.
 */

import { segmentSpelling } from "./types.ts";

export interface PlantFile {
  /** File name, e.g. "ai.json". Used in messages and to check the id. */
  file: string;
  data: unknown;
}

export interface Problem {
  rule: string;
  where: string;
  message: string;
}

const MIN_LETTERS = 3;
const MAX_LETTERS = 8;
const NOTATION = /^\/[a-z]+\/$|^schwa$/;

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function parseAllowedWords(text: string): Set<string> {
  const words = new Set<string>();
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) continue;
    words.add(line.toLowerCase());
  }
  return words;
}

export function validatePlants(
  files: PlantFile[],
  allowed: Set<string>,
): Problem[] {
  const problems: Problem[] = [];
  const add = (rule: string, where: string, message: string) =>
    problems.push({ rule, where, message });

  const seenIds = new Map<string, string>();
  // word (lowercase) -> where it was first seen
  const seenWords = new Map<string, string>();

  for (const { file, data } of files) {
    if (!isObject(data)) {
      add("shape", file, "file is not a JSON object");
      continue;
    }
    const { id, phoneme, label, status, branches } = data;

    if (typeof id !== "string" || id === "") {
      add("shape", file, '"id" must be a non-empty string');
      continue;
    }
    if (file !== `${id}.json`)
      add("shape", file, `id "${id}" does not match file name`);
    if (seenIds.has(id))
      add("shape", file, `id "${id}" also used in ${seenIds.get(id)}`);
    seenIds.set(id, file);

    if (typeof phoneme !== "string" || !NOTATION.test(phoneme))
      add("shape", file, '"phoneme" must be board notation like "/ai/"');
    if (typeof label !== "string" || label === "")
      add("shape", file, '"label" must be a non-empty string');
    if (status !== "ready" && status !== "growing")
      add("shape", file, '"status" must be "ready" or "growing"');
    if (!Array.isArray(branches)) {
      add("shape", file, '"branches" must be an array');
      continue;
    }

    // Rule 5: growing plants may be empty; ready plants may not.
    if (status === "ready" && branches.length === 0)
      add("5", file, 'a "ready" plant needs at least one branch');

    const seenGraphemes = new Set<string>();

    branches.forEach((branch, b) => {
      const bWhere = `${file} › branch ${b}`;
      if (
        !isObject(branch) ||
        typeof branch.grapheme !== "string" ||
        !Array.isArray(branch.words)
      ) {
        add(
          "shape",
          bWhere,
          'branch needs "grapheme" (string) and "words" (array)',
        );
        return;
      }
      const grapheme = branch.grapheme;
      if (!/^[a-z]+(_[a-z]+)?$/.test(grapheme))
        add(
          "shape",
          bWhere,
          `grapheme "${grapheme}" must be lowercase letters, with at most one "_"`,
        );
      if (seenGraphemes.has(grapheme))
        add("shape", bWhere, `grapheme "${grapheme}" appears twice`);
      seenGraphemes.add(grapheme);
      if (branch.words.length === 0)
        add("shape", bWhere, `branch "${grapheme}" has no words`);

      branch.words.forEach((entry, w) => {
        const where = `${file} › ${grapheme} › word ${w}`;
        if (
          !isObject(entry) ||
          typeof entry.word !== "string" ||
          !Array.isArray(entry.segments)
        ) {
          add(
            "shape",
            where,
            'word needs "word" (string) and "segments" (array)',
          );
          return;
        }
        const word = entry.word;
        const wWhere = `${file} › ${grapheme} › "${word}"`;
        const lower = word.toLowerCase();

        // Rule 4: length and allowed list.
        if (!/^[A-Za-z]+$/.test(word))
          add("4", wWhere, "word must be letters only");
        if (word.length < MIN_LETTERS || word.length > MAX_LETTERS)
          add(
            "4",
            wWhere,
            `word has ${word.length} letters; must be ${MIN_LETTERS} to ${MAX_LETTERS}`,
          );
        if (!allowed.has(lower))
          add("4", wWhere, "word is not in allowed-words.txt");

        // Rule 3: unique across all branches and plants.
        const prior = seenWords.get(lower);
        if (prior) add("3", wWhere, `word already appears at ${prior}`);
        else seenWords.set(lower, `${file} › ${grapheme}`);

        // Rule 1: every letter index covered exactly once.
        const counts = new Array<number>(word.length).fill(0);
        let targets = 0;

        entry.segments.forEach((seg, s) => {
          const sWhere = `${wWhere} › segment ${s}`;
          if (
            !isObject(seg) ||
            !Array.isArray(seg.idx) ||
            seg.idx.length === 0 ||
            !seg.idx.every((i) => Number.isInteger(i)) ||
            typeof seg.phoneme !== "string"
          ) {
            add(
              "shape",
              sWhere,
              'segment needs "idx" (non-empty integer array) and "phoneme" (string)',
            );
            return;
          }
          const idx = seg.idx as number[];
          if (!NOTATION.test(seg.phoneme))
            add(
              "shape",
              sWhere,
              `phoneme "${seg.phoneme}" must be board notation like "/k/"`,
            );
          for (let n = 1; n < idx.length; n++) {
            if (idx[n] <= idx[n - 1])
              add(
                "1",
                sWhere,
                `indexes ${JSON.stringify(idx)} must be ascending`,
              );
          }
          for (const i of idx) {
            if (i < 0 || i >= word.length)
              add("1", sWhere, `index ${i} is outside the word`);
            else counts[i]++;
          }

          if (seg.target !== undefined && seg.target !== true)
            add("shape", sWhere, '"target" must be true or left out');
          if (seg.target === true) {
            targets++;
            // Rule 2: target letters spell the branch grapheme.
            const spelled = segmentSpelling(word, idx);
            if (spelled !== grapheme)
              add(
                "2",
                sWhere,
                `target letters spell "${spelled}", but the branch is "${grapheme}"`,
              );
            if (typeof phoneme === "string" && seg.phoneme !== phoneme)
              add(
                "2",
                sWhere,
                `target phoneme "${seg.phoneme}" is not the plant's "${phoneme}"`,
              );
          }
        });

        counts.forEach((c, i) => {
          if (c === 0)
            add("1", wWhere, `letter ${i} ("${word[i]}") is in no segment`);
          if (c > 1)
            add("1", wWhere, `letter ${i} ("${word[i]}") is in ${c} segments`);
        });

        if (targets !== 1)
          add("2", wWhere, `has ${targets} target segments; needs exactly 1`);
      });
    });
  }

  return problems;
}
