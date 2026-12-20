import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';

/**
 * Writes `sw.js` (the offline cache) next to the built app: every file of the build except source maps and the
 * service worker itself, plus `./` for the page. The cache name is a hash of the files, so a new release replaces
 * the old cache once, and an unchanged release keeps it.
 */
export function offline(): Plugin {
  let config: ResolvedConfig;
  return {
    name: 'sevenchess-offline',
    apply: 'build',
    configResolved(c) {
      config = c;
    },
    writeBundle() {
      const out = config.build.outDir;
      const files: string[] = [];
      const walk = (dir: string) => {
        for (const name of readdirSync(dir).sort()) {
          const p = join(dir, name);
          if (statSync(p).isDirectory()) walk(p);
          else files.push(relative(out, p).split('\\').join('/'));
        }
      };
      walk(out);
      const keep = files.filter((f) => !f.endsWith('.map') && f !== 'sw.js' && f !== 'index.html');
      const hash = createHash('sha256');
      for (const f of keep.concat('index.html')) hash.update(f).update(readFileSync(join(out, f)));
      const version = hash.digest('hex').slice(0, 12);
      const template = readFileSync(join(config.root, 'src', 'pwa', 'sw-template.js'), 'utf8');
      const list = JSON.stringify(['./', ...keep.map((f) => `./${f}`)], null, 2);
      const sw = template.replace('__VERSION__', version).replace('__FILES__', list);
      writeFileSync(join(out, 'sw.js'), sw);
    },
  };
}
