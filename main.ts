// Merapi Ridge Rush — entrypoint, Node 22, standard library only.
// Copies this entry's game/ and screenshots/ into the output directory and
// writes the dossier.json the judge reads. Local trial:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Away from the grader, MAKEFUN_OUTPUT_DIR plays the role of /output.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own limits, taken from the competition's gate. The text cap
// shapes how many bytes the dossier may hold; the rest refuse an entry the
// scorer would refuse — at most 4 screenshots, each at most 256 KiB;
// game/ at most 993 files and 48 MiB; no path under game/ over 1000 bytes.
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Plain-English reasons the entry cannot be handed in, found by looking at
// the output directory (the library's own error names the first of these).
function diagnose(dir) {
  const problems = [];
  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(join(dir, 'game', 'index.html'))) problems.push('game/index.html is missing');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing');
    return problems;
  }
  const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
  if (shots.length === 0) problems.push('screenshots/ holds no image (the first by name is the cover)');
  if (shots.length > caps.screenshots.max) problems.push(`screenshots/ holds ${shots.length} images, at most ${caps.screenshots.max}`);
  for (const name of shots) {
    const bytes = statSync(join(shotsDir, name)).size;
    if (bytes > caps.screenshots.max_bytes) problems.push(`screenshots/${name} is ${bytes} bytes, over the ${caps.screenshots.max_bytes} allowed`);
  }
  return problems;
}

mkdirSync(outDir, { recursive: true });
cpSync(join(root, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(root, 'screenshots'))) cpSync(join(root, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const problems = diagnose(outDir);
  console.error('main.ts: no dossier.json written: buildDossier refuses this entry:');
  for (const line of problems) console.error(`  ${line}`);
  console.error(`  (buildDossier stopped at: ${err.message})`);
  process.exitCode = 1;
}
