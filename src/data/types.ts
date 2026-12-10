/**
 * The data model. One JSON file per plant in src/data/plants/.
 *
 * A plant is one vowel sound (phoneme). A branch is one way to spell it
 * (grapheme). A flower on a branch is one example word.
 *
 * Every word lists its segments by letter index, so the app never has to
 * guess how a word splits into sounds.
 */

export interface Segment {
  /** Letter indexes into `word`, ascending. Two or more non-adjacent indexes = split digraph. */
  idx: number[];
  /** Teacher board notation, e.g. "/ai/", "/k/". Not IPA. */
  phoneme: string;
  /** Exactly one segment per word is the target: the spelling this branch is about. */
  target?: true;
}

export interface Word {
  word: string;
  segments: Segment[];
}

export interface Branch {
  /** "ai", "ay", "a_e" (underscore marks a split digraph). */
  grapheme: string;
  words: Word[];
}

export type PlantStatus = "ready" | "growing";

export interface Plant {
  /** Also the file name: ai.json, oo-long.json. */
  id: string;
  phoneme: string;
  label: string;
  status: PlantStatus;
  branches: Branch[];
}

/** How a grapheme is shown to a child: "a_e" is written "a-e". */
export function displayGrapheme(grapheme: string): string {
  return grapheme.replace(/_/g, "-");
}

/**
 * Spell out the letters a segment covers, with "_" wherever the indexes
 * skip a letter. [1, 3] in "cake" gives "a_e"; [0, 1, 2, 3] in "eight" gives "eigh".
 */
export function segmentSpelling(word: string, idx: number[]): string {
  let out = "";
  idx.forEach((i, n) => {
    if (n > 0 && i !== idx[n - 1] + 1) out += "_";
    out += word[i] ?? "?";
  });
  return out.toLowerCase();
}
