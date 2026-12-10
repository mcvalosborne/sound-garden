/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/**
 * Writes dist/sw.js after the build: the service worker template with the
 * list of every built file (audio included) and a version made from their
 * contents, so each new build replaces the saved copy on devices.
 */
function serviceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'sound-garden-service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const files: string[] = [];
      const walk = (dir: string) => {
        for (const name of readdirSync(dir).sort()) {
          const path = join(dir, name);
          if (statSync(path).isDirectory()) walk(path);
          else files.push(relative(outDir, path).split('\\').join('/'));
        }
      };
      walk(outDir);
      const keep = files.filter((f) => f !== 'sw.js' && !f.endsWith('.md') && !f.endsWith('.txt'));
      const hash = createHash('sha256');
      for (const f of keep) hash.update(f).update(readFileSync(join(outDir, f)));
      const version = hash.digest('hex').slice(0, 12);
      const list = ['./', ...keep.map((f) => `./${f}`)];
      const template = readFileSync(resolve(import.meta.dirname, 'src/sw.template.js'), 'utf8');
      writeFileSync(
        join(outDir, 'sw.js'),
        template.replace('__VERSION__', version).replace('__FILES__', JSON.stringify(list, null, 2)),
      );
      console.log(`sw.js: ${list.length} files saved for offline use (version ${version})`);
    },
  };
}

// Relative base so the same build works on GitHub Pages (/sound-garden/)
// and from any folder.
export default defineConfig({
  base: './',
  build: { target: 'es2019' },
  plugins: [serviceWorker()],
  // Vitest runs unit tests only; Playwright runs tests/e2e.
  test: { include: ['tests/**/*.test.ts'] },
});
