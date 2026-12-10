/**
 * npm run validate
 *
 * Checks every plant file in src/data/plants/ (or the folder given as the
 * first argument) against the data rules in BRIEF.md. Exits 1 on any problem,
 * so CI blocks the deploy.
 *
 * Runs on Node's built-in TypeScript support (Node 22.18+), no build step.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseAllowedWords, validatePlants, type PlantFile } from '../src/data/validate.ts';

const root = resolve(import.meta.dirname, '..');
const plantsDir = resolve(process.argv[2] ?? join(root, 'src/data/plants'));
const allowedPath = resolve(process.argv[3] ?? join(root, 'src/data/allowed-words.txt'));

const files: PlantFile[] = readdirSync(plantsDir)
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((file) => {
    const text = readFileSync(join(plantsDir, file), 'utf8');
    try {
      return { file, data: JSON.parse(text) as unknown };
    } catch (err) {
      return { file, data: `unparseable: ${(err as Error).message}` };
    }
  });

const allowed = parseAllowedWords(readFileSync(allowedPath, 'utf8'));
const problems = validatePlants(files, allowed);

if (problems.length === 0) {
  let words = 0;
  for (const { data } of files) {
    const plant = data as { branches: { words: unknown[] }[] };
    for (const b of plant.branches) words += b.words.length;
  }
  console.log(`✓ ${files.length} plant files, ${words} words: all rules pass.`);
  process.exit(0);
}

console.error(`✗ ${problems.length} problem(s) in ${plantsDir}:\n`);
for (const p of problems) console.error(`  [rule ${p.rule}] ${p.where}: ${p.message}`);
process.exit(1);
