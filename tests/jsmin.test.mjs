/**
 * assets/jsmin/ holds the comment-free copies the theme serves (npm run build:js). These tests fail when a copy
 * is missing or stale, or when stripping changed what a module exports.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { stripJs } from '../scripts/lib/strip-js.mjs';

const dir = (d) => new URL(`../assets/${d}/`, import.meta.url);
const files = readdirSync(dir('js')).filter((f) => f.endsWith('.js'));

test('every assets/js file has an up-to-date copy in assets/jsmin (run npm run build:js)', () => {
	assert.deepEqual(readdirSync(dir('jsmin')).filter((f) => f.endsWith('.js')).sort(), [...files].sort());
	for (const f of files) assert.equal(readFileSync(new URL(f, dir('jsmin')), 'utf8'), stripJs(readFileSync(new URL(f, dir('js')), 'utf8'), f), `${f} is stale`);
});

test('the copies export the same names as the source', async () => {
	for (const f of files) {
		// A browser-only module (forms.js touches document on load) must fail the same way in both.
		const load = async (d) => import(new URL(f, dir(d))).then((m) => Object.keys(m).sort(), (e) => `throws ${e.name}`);
		assert.deepEqual(await load('jsmin'), await load('js'), f);
	}
});

test('stripJs keeps code and strings, drops comment lines, refuses inside a template literal', () => {
	assert.equal(stripJs('/**\n * doc\n */\nconst a = 1; // keep\n\n// gone\nconst b = "// not a comment";\n'), 'const a = 1; // keep\nconst b = "// not a comment";\n');
	assert.throws(() => stripJs('const t = `line\n// inside\n`;\n'));
});
