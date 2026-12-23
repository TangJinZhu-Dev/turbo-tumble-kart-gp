// Turbo Tumble Kart GP (霓虹漂移卡丁大奖赛) — make.fun entry packager (Node 22, stdlib only).
//
// An original pseudo-3D arcade kart racing game built with zero external assets or network
// requests: 3 themed circuits (Sunset Coast GP, Neon Metro Circuit, Alpine Pine Peak), 8 racers
// on a starting grid, multi-tier drift mini-turbos, 6 position-weighted items, procedural
// WebAudio engine/SFX/music synthesis, and full 1280x720 Canvas 2D rendering.
//
// Local play:   node serve.ts  (opens at http://localhost:8080)
// Local bundle: MAKEFUN_OUTPUT_DIR=out node main.ts

import {
  closeSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const ENTRY_ROOT = fileURLToPath(new URL('.', import.meta.url));
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const GATE_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function stageEntryFiles(srcRoot: string, destRoot: string): void {
  mkdirSync(destRoot, { recursive: true });
  cpSync(join(srcRoot, 'game'), join(destRoot, 'game'), { recursive: true });

  const destShots = join(destRoot, 'screenshots');
  mkdirSync(destShots, { recursive: true });
  const srcShots = join(srcRoot, 'screenshots');
  if (existsSync(srcShots)) {
    cpSync(srcShots, destShots, { recursive: true });
  }
}

function collectDiagnostics(dir: string, caps: DossierCaps): string[] {
  const issues: string[] = [];
  const fmt = (v: number): string => v.toLocaleString('en-US');

  const gameDir = join(dir, 'game');
  const maxEntries = caps.game_max_files ?? Infinity;
  const maxBytes = caps.game_max_bytes ?? Infinity;
  const maxPath = caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES;

  let gameIsDir = false;
  try {
    gameIsDir = lstatSync(gameDir).isDirectory();
  } catch {
    gameIsDir = false;
  }

  if (!gameIsDir) {
    issues.push('dossier: game/ directory is missing or not a directory');
  } else {
    let entryCount = 0;
    let totalSize = 0;
    let indexBytes: number | null = null;
    const queue = [''];

    while (queue.length > 0) {
      const rel = queue.pop()!;
      const abs = rel === '' ? gameDir : join(gameDir, rel);
      for (const item of readdirSync(abs, { withFileTypes: true })) {
        const path = rel === '' ? item.name : `${rel}/${item.name}`;
        const pathLen = Buffer.byteLength(path, 'utf8');
        if (pathLen > maxPath) {
          issues.push(`dossier cap: game/${path} path is ${fmt(pathLen)} bytes (max ${fmt(maxPath)})`);
        }
        entryCount++;
        const st = lstatSync(join(gameDir, path));
        if (st.isDirectory()) {
          queue.push(path);
        } else if (st.isFile()) {
          totalSize += st.size;
          if (path === 'index.html') indexBytes = st.size;
        } else {
          issues.push(`dossier: game/${path} is a symlink or special file`);
        }
      }
    }

    if (entryCount > maxEntries) {
      issues.push(`dossier cap: game/ has ${fmt(entryCount)} entries (max ${fmt(maxEntries)})`);
    }
    if (totalSize > maxBytes) {
      issues.push(`dossier cap: game/ totals ${fmt(totalSize)} bytes (max ${fmt(maxBytes)})`);
    }
    if (indexBytes === null) {
      issues.push('dossier: game/index.html is missing');
    } else if (indexBytes > INDEX_HTML_MAX_BYTES) {
      issues.push(`dossier cap: game/index.html is ${fmt(indexBytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
    }
  }

  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  if (!existsSync(shotsDir) || !lstatSync(shotsDir).isDirectory()) {
    issues.push('dossier: screenshots/ directory is missing');
  } else {
    const names = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (names.length === 0) {
      issues.push('dossier: screenshots/ contains no PNG or JPEG image');
    }
    if (names.length > maxShots) {
      issues.push(`dossier cap: screenshots/ has ${fmt(names.length)} images (max ${fmt(maxShots)})`);
    }
    for (const name of names) {
      const full = join(shotsDir, name);
      const size = lstatSync(full).size;
      if (size > maxShotBytes) {
        issues.push(`dossier cap: screenshots/${name} is ${fmt(size)} bytes (max ${fmt(maxShotBytes)})`);
      }
      const header = Buffer.alloc(8);
      const fd = openSync(full, 'r');
      try {
        readSync(fd, header, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      const isPng = header.equals(pngSig);
      const isJpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
      if (!isPng && !isJpeg) {
        issues.push(`dossier: screenshots/${name} is neither PNG nor JPEG`);
      }
    }
  }
  return issues;
}

stageEntryFiles(ENTRY_ROOT, OUTPUT_DIR);

try {
  const dossierBytes = buildDossier(OUTPUT_DIR, GATE_CAPS);
  writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossierBytes);
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  const problems = collectDiagnostics(OUTPUT_DIR, GATE_CAPS);
  if (problems.length > 0) {
    console.error(`main.ts: buildDossier refused entry (${problems.length} issue${problems.length === 1 ? '' : 's'}):`);
    for (const line of problems) console.error(`  - ${line}`);
  }
  console.error(`(buildDossier message: ${error.message})`);
  process.exitCode = 1;
}
