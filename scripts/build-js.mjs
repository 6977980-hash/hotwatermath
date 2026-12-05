/**
 * Writes the browser copies of assets/js/*.js to assets/jsmin/ without comment lines (scripts/lib/strip-js.mjs).
 * The theme serves assets/jsmin/ (inc/helpers.php hwm_js_dir), so visitors and embeds download about a quarter
 * less JavaScript; the readable, commented source in assets/js/ stays the one place where code is written.
 * tests/jsmin.test.mjs fails when a copy is stale. Run after every change in assets/js/: npm run build:js
 */
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { stripJs } from './lib/strip-js.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'assets/js');
const dst = join(root, 'assets/jsmin');
if (existsSync(dst)) rmSync(dst, { recursive: true });
mkdirSync(dst);
let before = 0;
let after = 0;
for (const f of readdirSync(src).filter((x) => x.endsWith('.js')).sort()) {
	const s = readFileSync(join(src, f), 'utf8');
	const m = stripJs(s, f);
	writeFileSync(join(dst, f), m);
	const a = gzipSync(s, { level: 9 }).length;
	const b = gzipSync(m, { level: 9 }).length;
	before += a;
	after += b;
	console.log(`${f.padEnd(26)} ${String(a).padStart(6)} → ${String(b).padStart(6)} bytes gzip`);
}
console.log(`total ${before} → ${after} bytes gzip`);
