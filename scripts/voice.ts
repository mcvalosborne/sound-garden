/**
 * Dev-time only: make recorded word clips with ElevenLabs.
 * The app never calls ElevenLabs. It plays the MP3 files this writes to
 * public/audio/, and falls back to the browser's voice for any word without one.
 *
 *   npm run voice -- voices                  list British pre-made voices
 *   npm run voice -- samples [voiceId ...]   a few test words per voice, to compare
 *   npm run voice -- words [lily george]     every word, into public/audio/<voice>/
 *   npm run voice -- prompts [lily george]   spoken questions + word timings, into public/audio/<voice>/prompts/
 *
 * The key comes from .env (ELEVENLABS_API_KEY), loaded by `node --env-file`.
 * Whole words only: word clips must be words in the plant data, and prompts
 * come from src/narration.ts and may not contain a "/", so the script can
 * never make an isolated phoneme.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import type { Plant } from "../src/data/types.ts";
import {
  oddPromptText,
  sortPromptFile,
  sortPromptText,
  wordTimings,
  type PromptTimings,
  type SortPromptTimings,
} from "../src/narration.ts";

const root = resolve(import.meta.dirname, "..");
const MODEL = "eleven_v4";
// Steady, unexpressive delivery: the same word should sound the same every time.
const VOICE_SETTINGS = { stability: 0.8, similarityBoost: 0.75 };
// Matches public/audio/README.md: MP3, 44.1 kHz, 64 kbps.
const FORMAT = "mp3_44100_64";
const SAMPLE_WORDS = ["rain", "cake", "eight", "they", "obey"];
/** Voices the app ships, by folder name. The first is the default. */
const APP_VOICES: Record<string, string> = {
  lily: "pFZP5JQG7iQjIQuC4Bku",
  george: "JBFqnCBsd6RMkjVDRZzb",
};

interface PlantFile {
  branches: { words: { word: string }[] }[];
}

function allWords(): string[] {
  const dir = join(root, "src/data/plants");
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .flatMap(
      (f) =>
        (JSON.parse(readFileSync(join(dir, f), "utf8")) as PlantFile).branches,
    )
    .flatMap((b) => b.words.map((w) => w.word));
}

if (!process.env.ELEVENLABS_API_KEY) {
  console.error(
    "ELEVENLABS_API_KEY is not set. Run via `npm run voice`, which loads .env.",
  );
  process.exit(1);
}
const client = new ElevenLabsClient();
const known = new Set(allWords());

async function speakWord(voiceId: string, word: string, outFile: string) {
  if (!known.has(word))
    throw new Error(
      `"${word}" is not a word in the plant data. Whole words only.`,
    );
  // A full stop gives the word a natural, finished fall instead of a clipped one.
  const audio = await client.textToSpeech.convert(voiceId, {
    text: `${word}.`,
    modelId: MODEL,
    languageCode: "en",
    outputFormat: FORMAT,
    voiceSettings: VOICE_SETTINGS,
  });
  const bytes = Buffer.from(await new Response(audio).arrayBuffer());
  writeFileSync(outFile, bytes);
  return bytes.length;
}

async function britishVoices() {
  const { voices } = await client.voices.getAll();
  return voices
    .filter((v) => v.category === "premade")
    .filter((v) =>
      JSON.stringify(v.labels ?? {})
        .toLowerCase()
        .includes("brit"),
    )
    .map((v) => ({
      id: v.voiceId,
      name: v.name ?? v.voiceId,
      labels: v.labels ?? {},
    }));
}

const [command, ...args] = process.argv.slice(2);

if (command === "voices") {
  for (const v of await britishVoices())
    console.log(`${v.id}  ${v.name}  ${JSON.stringify(v.labels)}`);
} else if (command === "samples") {
  const voices = args.length
    ? (await britishVoices()).filter((v) => args.includes(v.id))
    : (await britishVoices()).slice(0, 4);
  const outDir = join(root, "audio-samples");
  mkdirSync(outDir, { recursive: true });
  const rows: string[] = [];
  for (const v of voices) {
    const slug = v.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    mkdirSync(join(outDir, slug), { recursive: true });
    const cells: string[] = [];
    for (const word of SAMPLE_WORDS) {
      const size = await speakWord(
        v.id,
        word,
        join(outDir, slug, `${word}.mp3`),
      );
      console.log(`${v.name}: ${word} (${Math.round(size / 1024)} KB)`);
      cells.push(
        `<td><div>${word}</div><audio controls preload="none" src="${slug}/${word}.mp3"></audio></td>`,
      );
    }
    rows.push(
      `<tr><th>${v.name}<br><small>${v.id}</small><br><small>${Object.values(v.labels).join(", ")}</small></th>${cells.join("")}</tr>`,
    );
  }
  writeFileSync(
    join(outDir, "index.html"),
    `<!DOCTYPE html><meta charset="utf-8"><title>Voice samples</title>
<style>body{font:18px Georgia,serif;margin:32px;background:#f3eee2;color:#2e3427}td,th{padding:10px 14px;border-bottom:1px solid #ccc;text-align:left;vertical-align:top}small{color:#666}audio{width:180px}</style>
<h1>Voice samples</h1><p>Same words, same settings (${MODEL}, stability ${VOICE_SETTINGS.stability}). Listen for the vowel in each word.</p>
<table>${rows.join("\n")}</table>`,
  );
  console.log(`\nOpen ${join(outDir, "index.html")} to compare.`);
} else if (command === "prompts") {
  const force = args.includes("--force");
  const named = args.filter((a) => a !== "--force");
  const names = named.length ? named : Object.keys(APP_VOICES);
  const dir = join(root, "src/data/plants");
  const ready = readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")) as Plant)
    .filter((p) => p.status === "ready");
  for (const name of names) {
    const voiceId = APP_VOICES[name];
    if (!voiceId) throw new Error(`Unknown voice "${name}". Known: ${Object.keys(APP_VOICES).join(", ")}`);
    const outDir = join(root, "public/audio", name, "prompts");
    mkdirSync(outDir, { recursive: true });
    // One spoken prompt with word timings.
    async function record(text: string, base: string) {
      if (text.includes("/")) throw new Error(`Prompt names a sound on its own: ${text}`);
      const res = await client.textToSpeech.convertWithTimestamps(voiceId, {
        text,
        modelId: MODEL,
        languageCode: "en",
        outputFormat: FORMAT,
        voiceSettings: VOICE_SETTINGS,
      });
      const a = res.alignment;
      if (!a) throw new Error("No timings returned");
      const timings: PromptTimings = {
        text,
        words: wordTimings(text, a.characters, a.characterStartTimesSeconds, a.characterEndTimesSeconds),
      };
      writeFileSync(`${base}.mp3`, Buffer.from(res.audioBase64, "base64"));
      return timings;
    }
    // "Which branch?": one question per word; all timings for a plant in one file.
    for (const plant of ready) {
      const file = join(outDir, `where-${plant.id}.json`);
      const all: SortPromptTimings = existsSync(file) && !force ? JSON.parse(readFileSync(file, "utf8")) : {};
      for (const branch of plant.branches) {
        for (const { word } of branch.words) {
          const base = join(outDir, sortPromptFile(word));
          const text = sortPromptText(word);
          if (!force && all[word]?.text === text && existsSync(`${base}.mp3`)) continue;
          all[word] = await record(text, base);
          console.log(`${name}: ${sortPromptFile(word)} "${text}"`);
        }
      }
      writeFileSync(file, JSON.stringify(all) + "\n");
    }
    for (const plant of ready) {
      const base = join(outDir, `odd-${plant.id}`);
      if (!force && existsSync(`${base}.mp3`) && existsSync(`${base}.json`)) continue;
      const text = oddPromptText(plant);
      if (text.includes("/")) throw new Error(`Prompt names a sound on its own: ${text}`);
      const res = await client.textToSpeech.convertWithTimestamps(voiceId, {
        text,
        modelId: MODEL,
        languageCode: "en",
        outputFormat: FORMAT,
        voiceSettings: VOICE_SETTINGS,
      });
      const a = res.alignment;
      if (!a) throw new Error("No timings returned");
      const timings: PromptTimings = {
        text,
        words: wordTimings(text, a.characters, a.characterStartTimesSeconds, a.characterEndTimesSeconds),
      };
      const bytes = Buffer.from(res.audioBase64, "base64");
      writeFileSync(`${base}.mp3`, bytes);
      writeFileSync(`${base}.json`, JSON.stringify(timings, null, 2) + "\n");
      console.log(`${name}: odd-${plant.id} (${Math.round(bytes.length / 1024)} KB) "${text}"`);
    }
  }
} else if (command === "words") {
  // Named voices the app can use: one folder each under public/audio/.
  // Keep in step with VOICES in src/audio.ts.
  // Existing clips are kept (they may have passed the listening check);
  // pass --force to remake them.
  const force = args.includes("--force");
  const named = args.filter((a) => a !== "--force");
  const names = named.length ? named : Object.keys(APP_VOICES);
  const review: string[] = [];
  for (const name of names) {
    const voiceId = APP_VOICES[name];
    if (!voiceId) throw new Error(`Unknown voice "${name}". Known: ${Object.keys(APP_VOICES).join(", ")}`);
    const outDir = join(root, "public/audio", name);
    mkdirSync(outDir, { recursive: true });
    let total = 0;
    for (const word of known) {
      const file = join(outDir, `${word.toLowerCase()}.mp3`);
      if (!force && existsSync(file)) continue;
      const size = await speakWord(voiceId, word, join(outDir, `${word.toLowerCase()}.mp3`));
      total += size;
      console.log(`${name}: ${word} (${Math.round(size / 1024)} KB)`);
    }
    console.log(`${name}: new clips ${Math.round(total / 1024)} KB\n`);
  }
  // A page for the listening check: every word, every voice, side by side.
  for (const word of known) {
    const cells = Object.keys(APP_VOICES)
      .map((n) => `<td><audio controls preload="none" src="../public/audio/${n}/${word.toLowerCase()}.mp3"></audio></td>`)
      .join("");
    review.push(`<tr><th>${word}</th>${cells}<td><input type="checkbox" aria-label="${word} checked"></td></tr>`);
  }
  mkdirSync(join(root, "audio-samples"), { recursive: true });
  writeFileSync(
    join(root, "audio-samples/review.html"),
    `<!DOCTYPE html><meta charset="utf-8"><title>Clip review</title>
<style>body{font:18px Georgia,serif;margin:32px;background:#f3eee2;color:#2e3427}td,th{padding:6px 12px;border-bottom:1px solid #ccc;text-align:left}audio{width:200px}</style>
<h1>Clip review</h1><p>Listen to every clip. If one sounds wrong, delete its file: the app falls back to the browser's voice for that word.</p>
<table><tr><th>Word</th>${Object.keys(APP_VOICES).map((n) => `<th>${n}</th>`).join("")}<th>OK</th></tr>${review.join("\n")}</table>`,
  );
  console.log(`Listen to every clip: ${join(root, "audio-samples/review.html")}`);
} else {
  console.log(
    "Usage: npm run voice -- voices | samples [voiceId ...] | words [lily george]",
  );
}
