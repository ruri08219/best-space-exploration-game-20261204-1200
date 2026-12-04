// DUSTFALL — survey rover game, make.fun entry "Make the best space exploration game".
// Node 22, standard library only. Copies the static game/ and screenshots/ folders
// beside this file into the output dir and writes /output/dossier.json, the summary
// the judge reads, using the vendored make.fun library. Outside the grader's
// container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes;
// the others refuse an entry the scorer would refuse (more than 4 screenshots or one
// over 256 KiB; more than 993 files in game/ or 48 MiB of game files, in all, or a path
// under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

function isDirectory(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

// Pre-flight: fail loudly before copying anything, so a broken hand-in never
// reaches the grader half-built.
const gameIndex = join(here, 'game', 'index.html');
if (!existsSync(gameIndex)) fail('game/index.html is missing — nothing to hand in');
const shotsDir = join(here, 'screenshots');
if (!isDirectory(shotsDir)) fail('screenshots/ is missing or not a directory');
const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
if (shots.length < 3 || shots.length > 4) {
  fail(`screenshots/ holds ${shots.length} files — expected 3 or 4`);
}
for (const name of shots) {
  const bytes = statSync(join(shotsDir, name)).size;
  if (bytes > 262144) fail(`screenshots/${name} is ${bytes} bytes — over the 262144-byte cap`);
}

/** Every file under `dir`, recursively, as paths relative to `dir`. */
function walkFiles(dir: string): string[] {
  const found: string[] = [];
  const stack: string[] = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    const abs = rel === '' ? dir : join(dir, rel);
    for (const entry of readdirSync(abs, { withFileTypes: true })) {
      const child = rel === '' ? entry.name : `${rel}/${entry.name}`;
      if (entry.isDirectory()) stack.push(child);
      else if (entry.isFile()) found.push(child);
    }
  }
  return found.sort();
}

/** A short, human-readable list of the ways buildDossier would refuse this entry. */
function refusalReport(outDir: string, caps: DossierCaps, err: Error): string {
  const lines: string[] = [];
  const fmt = (v: number): string => v.toLocaleString('en-US');
  const gameDir = join(outDir, 'game');
  if (!isDirectory(gameDir)) {
    lines.push('dossier: game/ is missing or not a directory');
  } else {
    const files = walkFiles(gameDir);
    if (files.length > caps.game_max_files) {
      lines.push(`dossier cap: game/ has ${fmt(files.length)} files (max ${fmt(caps.game_max_files)})`);
    }
    const total = files.reduce((sum, f) => sum + statSync(join(gameDir, f)).size, 0);
    if (total > caps.game_max_bytes) {
      lines.push(`dossier cap: game/ files come to ${fmt(total)} bytes (max ${fmt(caps.game_max_bytes)})`);
    }
    const index = files.find((f) => f === 'index.html');
    if (index === undefined) lines.push('dossier: game/index.html is missing');
    for (const f of files) {
      if (Buffer.byteLength(f) > caps.game_path_max_bytes) {
        lines.push(`dossier cap: game/${f} is a path of ${fmt(Buffer.byteLength(f))} bytes (max ${fmt(caps.game_path_max_bytes)})`);
      }
    }
  }
  const outShotsDir = join(outDir, 'screenshots');
  const maxShots = caps.screenshots?.max ?? 4;
  const maxShotBytes = caps.screenshots?.max_bytes ?? 262144;
  if (!isDirectory(outShotsDir)) {
    lines.push('dossier: screenshots/ is missing or not a directory');
  } else {
    const outShots = readdirSync(outShotsDir).filter((name) => !name.startsWith('.')).sort();
    if (outShots.length === 0) lines.push('dossier: screenshots/ holds no image');
    if (outShots.length > maxShots) {
      lines.push(`dossier cap: screenshots/ has ${fmt(outShots.length)} files (max ${fmt(maxShots)}): ${outShots.join(', ')}`);
    }
    for (const name of outShots) {
      const bytes = statSync(join(outShotsDir, name)).size;
      if (bytes > maxShotBytes) {
        lines.push(`dossier cap: screenshots/${name} is ${fmt(bytes)} bytes (max ${fmt(maxShotBytes)})`);
      }
    }
  }
  if (lines.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${lines.length === 1 ? '1 reason' : `${lines.length} reasons`}):`,
    ...lines.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}

// The grader's /output parent is read-only: never remove the output dir itself,
// only copy into it.
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(shotsDir, join(out, 'screenshots'), { recursive: true });

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
  process.exit(1);
}

console.log(`main.ts: DUSTFALL handed in — game/, screenshots/ (${shots.length} images) and dossier.json written to ${out}`);
