/**
 * Writes public/audio/ding.wav: a soft, short bell for a right answer in
 * "Which branch?". Made from sine waves here, so there is no sound file of
 * unknown origin and no new package. Run: node scripts/make-ding.ts
 */
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const RATE = 22050;
const SECONDS = 0.9;
// A glass-bell chord: fundamental (C6) plus quiet, slightly inharmonic partials.
const PARTIALS: [freq: number, gain: number, decay: number][] = [
  [1046.5, 1.0, 0.32],
  [2093.0, 0.28, 0.18],
  [2637.0, 0.12, 0.12],
  [3951.0, 0.05, 0.07],
];
const VOLUME = 0.32; // well below full scale: a ding, not an alarm

const n = Math.round(RATE * SECONDS);
const samples = new Int16Array(n);
for (let i = 0; i < n; i++) {
  const t = i / RATE;
  const attack = Math.min(1, t / 0.004);
  let v = 0;
  for (const [f, g, d] of PARTIALS) v += g * Math.exp(-t / d) * Math.sin(2 * Math.PI * f * t);
  samples[i] = Math.round(Math.max(-1, Math.min(1, v * attack * VOLUME)) * 32767);
}

const data = Buffer.from(samples.buffer);
const header = Buffer.alloc(44);
header.write("RIFF", 0);
header.writeUInt32LE(36 + data.length, 4);
header.write("WAVE", 8);
header.write("fmt ", 12);
header.writeUInt32LE(16, 16);
header.writeUInt16LE(1, 20); // PCM
header.writeUInt16LE(1, 22); // mono
header.writeUInt32LE(RATE, 24);
header.writeUInt32LE(RATE * 2, 28);
header.writeUInt16LE(2, 32);
header.writeUInt16LE(16, 34);
header.write("data", 36);
header.writeUInt32LE(data.length, 40);
const out = join(resolve(import.meta.dirname, ".."), "public/audio/ding.wav");
writeFileSync(out, Buffer.concat([header, data]));
console.log(`${out} (${Math.round((44 + data.length) / 1024)} KB)`);
