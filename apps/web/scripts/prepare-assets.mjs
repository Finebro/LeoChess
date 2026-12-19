// Copies generated and vendored assets into the app (all git-ignored):
//   public/engine/  — Stockfish 19 lite (wasm) and the asm.js fallback, run as workers
//   public/content/ — the compiled library (python3 scripts/build_data.py)
//   src/generated/  — classic piece pictures (python3 scripts/build.py makes build/pieces.css)
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = join(app, '..', '..');
const need = (p, how) => {
  if (!existsSync(p)) {
    process.stderr.write(`Missing ${p}\n  → run: ${how}\n`);
    process.exit(1);
  }
  return p;
};
const copy = (from, to) => {
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
};

const sf = join(root, 'vendor', 'stockfish');
copy(join(sf, 'stockfish-19-lite-single.js'), join(app, 'public', 'engine', 'stockfish-19.js'));
copy(join(sf, 'stockfish-19-lite-single.wasm'), join(app, 'public', 'engine', 'stockfish-19.wasm'));
copy(join(sf, 'stockfish-10.asm.js'), join(app, 'public', 'engine', 'stockfish-10.js'));
copy(join(sf, 'COPYING.txt'), join(app, 'public', 'engine', 'COPYING.txt'));
copy(
  need(join(root, 'build', 'data.json'), 'python3 scripts/build_data.py'),
  join(app, 'public', 'content', 'library.json'),
);
copy(
  need(join(root, 'build', 'pieces.css'), 'python3 scripts/build.py'),
  join(app, 'src', 'generated', 'pieces.css'),
);
process.stdout.write('assets ready\n');
