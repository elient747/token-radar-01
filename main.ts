// Token Radar, radar-2 entry point — written for the 11 Dec 2026 safe-path build,
// then revised the same day in a separate revision pass.
//
// I wrote this program from the verified requirements summary alone: it
// reads the sealed DefiLlama snapshot, scores every pre-token protocol
// with the comparables model in lib/model.ts, and writes the ranked board,
// the dashboard data, the dashboard and screenshots, and finally the
// dossier the judge reads. It uses only the Node standard library, and it
// never reaches the network: the snapshot is the only input. The revision
// pass changed only the shape of the guards in this file — the board, the
// dashboard data and the dossier it writes are exactly the same as before.
//
// Two behaviours worth naming. First, the output directory is never
// removed itself: the grader runs as a non-root user with /output already
// created, so this program empties only the directory's contents before
// writing, and leaves the directory standing. Second, the dossier is
// written last, from exactly the files this run just wrote, so a scorer
// rebuilding it from the same output gets the same bytes.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

/** The scorer's own caps: the text cap shapes the bytes, the rest refuse. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;
/** The dashboard's source must fit the dossier's text cap with room for the file list. */
const DASHBOARD_TEXT_BUDGET = 60_000;

/** --name <value> out of the arguments, or the fallback. */
function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

const inputArg = arg('input', process.env.MAKEFUN_INPUT_DIR ?? '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: the model wrote a board the gate refuses: ${issue}\n`);
  process.exit(1);
}
/** Refuse a board outside the gate's row range, naming the size it found. */
function guardBoardSize(rows: typeof board): void {
  if (rows.length < 100 || rows.length > 4000) {
    process.stderr.write(`token radar: board has ${rows.length} rows, outside the gate's 100..4000\n`);
    process.exit(1);
  }
}

guardBoardSize(board);

/**
 * A second, independent guard on the board's shape: ranks must run
 * exactly 1..N and the implied value must never rise as the rank falls.
 * This only ever fires on a board the gate would already refuse, so on
 * any board that reaches the writer it changes nothing — it is here so a
 * future model change cannot silently hand in a mis-ordered board.
 */
function assertBoardShape(rows: typeof board): void {
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    if (row.rank !== i + 1) {
      process.stderr.write(`token radar: board row ${i} carries rank ${row.rank}, expected ${i + 1}\n`);
      process.exit(1);
    }
    if (i > 0 && row.implied_value_usd > rows[i - 1]!.implied_value_usd) {
      process.stderr.write(`token radar: board row ${i} implied value rises above the row before it\n`);
      process.exit(1);
    }
    if (!Array.isArray(row.farm_steps) || row.farm_steps.length < 3 || row.farm_steps.length > 12) {
      process.stderr.write(`token radar: board row ${i} has ${row.farm_steps?.length ?? 0} farm steps, expected 3..12\n`);
      process.exit(1);
    }
  }
}

assertBoardShape(board);

/**
 * Empty an output directory without removing the directory itself: the
 * grader pre-creates /output and runs non-root, so rmSync(out) would fail
 * there and would also drop the directory this program is about to write
 * into. Only the entries inside it are removed.
 */
function emptyOutDir(dir: string): void {
  mkdirSync(dir, { recursive: true });
  for (const name of readdirSync(dir)) {
    rmSync(join(dir, name), { recursive: true, force: true });
  }
}

emptyOutDir(out);
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(out, 'data.js'), dataScript(radar));

/** Copy one directory's regular files into `to`, skipping names that start with a dot. */
function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

const dashboardFiles = copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
const dashboardBytes = dashboardFiles.reduce((n, name) => n + statSync(join(here, 'dashboard', name)).size, 0);
if (dashboardBytes > DASHBOARD_TEXT_BUDGET) {
  process.stderr.write(`token radar: dashboard/ is ${dashboardBytes} bytes, over the ${DASHBOARD_TEXT_BUDGET} budget the dossier's text cap leaves room for\n`);
  process.exit(1);
}
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length !== 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in exactly 3, the board, a detail view and a filtered view\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
  const size = statSync(join(out, 'screenshots', name)).size;
  if (size > SCREENSHOT_CAPS.max_bytes) {
    process.stderr.write(`token radar: screenshots/${name} is ${size} bytes, over the ${SCREENSHOT_CAPS.max_bytes} cap\n`);
    process.exit(1);
  }
}

// The dossier is written last: the scorer rebuilds it from this /output and compares bytes.
writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: { max_files: 400, max_bytes: 4_194_304 } }));

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)\n` +
    `token radar: comparables from ${radar.comparables.length} categories, dashboard ${dashboardBytes} bytes, ${shots.length} screenshots\n` +
    `token radar: wrote ${join(out, 'board.json')}, ${join(out, 'data.js')}, ${join(out, 'dashboard')} (${dashboardFiles.length} files), ${join(out, 'screenshots')} (${shots.length} images) and ${join(out, 'dossier.json')}\n`,
);
