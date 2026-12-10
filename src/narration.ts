/**
 * Spoken prompts: the text, shared by the app and the voice script so the
 * words on screen always match the recording.
 *
 * Whole words only: a prompt never names a sound on its own (no "/ai/").
 * It points at the plant's example word instead ("the sound you hear in rain").
 */
import type { Plant } from "./data/types.ts";

export interface WordTiming {
  /** Seconds from the start of the clip. */
  start: number;
  end: number;
}

export interface PromptTimings {
  text: string;
  words: WordTiming[];
}

/** "ai as in rain" → "rain". */
export function exampleWord(plant: Plant): string {
  const m = /\bas in (\w+)\s*$/i.exec(plant.label);
  if (!m) throw new Error(`Plant ${plant.id} label "${plant.label}" has no "as in <word>"`);
  return m[1];
}

export function oddPromptText(plant: Plant): string {
  return `Two of these words have the sound you hear in ${exampleWord(plant)}. Which one doesn't?`;
}

/** Words as shown and highlighted: split on spaces, punctuation kept. */
export function promptWords(text: string): string[] {
  return text.split(" ");
}

export function promptUrl(baseUrl: string, voice: string, name: string): string {
  return `${baseUrl}audio/${voice}/prompts/${name}`;
}

/**
 * Turn per-character timings (as ElevenLabs returns them) into one timing
 * per word of promptWords(text).
 */
export function wordTimings(
  text: string,
  chars: string[],
  starts: number[],
  ends: number[],
): WordTiming[] {
  if (chars.join("") !== text) throw new Error("Timings do not match the prompt text");
  const out: WordTiming[] = [];
  let i = 0;
  for (const word of promptWords(text)) {
    out.push({ start: starts[i], end: ends[i + word.length - 1] });
    i += word.length + 1; // the space
  }
  return out;
}

/** Index of the word being spoken at time t, or -1 between and after words. */
export function wordAt(words: WordTiming[], t: number): number {
  for (let i = words.length - 1; i >= 0; i--) {
    if (t >= words[i].start) return t <= words[i].end + 0.15 ? i : (words[i + 1] ? i : -1);
  }
  return -1;
}

/** The "Which branch?" question for one word. */
export function sortPromptText(word: string): string {
  return `Where does ${word} belong? Drag the word to the right branch.`;
}

/** Word timings for every "Which branch?" question of one plant, by word. */
export type SortPromptTimings = Record<string, PromptTimings>;

export function sortPromptFile(word: string): string {
  return `where-${word.toLowerCase()}`;
}
