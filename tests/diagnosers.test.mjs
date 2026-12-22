/**
 * Tests for the relief valve leak diagnoser, the reset trip checker, the element ohm checker and the brand
 * "age by serial" tables (2026-12-22). Expected values are worked out by hand in the comments.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as F from '../assets/js/formulas.js';
import { describe as diag, answersFrom } from '../assets/js/diagnoser.js';
import { describe as element } from '../assets/js/element-check.js';

const json = (f) => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), 'utf8'));
const tools = json('computed/diagnosers').tools;
const rv = (a) => diag({ ...tools['relief-valve'].defaults, ...a }, tools['relief-valve'].client).rule;
const rt = (a) => diag({ ...tools['reset-trip'].defaults, ...a }, tools['reset-trip'].client).rule;
const ec = json('computed/water-heater-element-replacement');
const el = (a) => element({ ...ec.defaultInputs, ...a }, ec.client);

test('diagnose: first match wins, arrays match any value, unanswered never matches', () => {
	const rules = [{ id: 'a', when: { x: '1', y: ['2', '3'] } }, { id: 'b', when: { x: '1' } }];
	assert.equal(F.diagnose({ x: '1', y: '3' }, rules).id, 'a');
	assert.equal(F.diagnose({ x: '1' }, rules).id, 'b');
	assert.equal(F.diagnose({ y: '2' }, rules), null);
});

test('relief valve: danger first, then pressure, expansion, and the valve last', () => {
	assert.equal(rv({ flow: 'gush', fuel: 'electric', psi: 'over' }), 'gush-electric');
	assert.equal(rv({ flow: 'gush' }), 'gush');
	assert.equal(rv({ flow: 'none', psi: 'over' }), 'blocked');
	assert.equal(rv({ psi: 'over', exp: 'yes', when: 'test' }), 'over-80');
	assert.equal(rv({ when: 'night' }), 'night-unknown');
	assert.equal(rv({ psi: 'ok', exp: 'none' }), 'no-exp');
	assert.equal(rv({ psi: 'ok', exp: 'unchecked' }), 'exp-unchecked');
	assert.equal(rv({ psi: 'high', exp: 'yes' }), 'high-60-80');
	assert.equal(rv({ psi: 'ok', exp: 'yes' }), 'worn-valve');
});

test('every combination of answers matches a rule, and very hot water is never "ok"', () => {
	for (const t of Object.values(tools)) {
		const combos = t.client.questions.reduce((acc, q) => acc.flatMap((a) => q.options.map((o) => ({ ...a, [q.id]: o.value }))), [{}]);
		for (const a of combos) {
			const r = diag(a, t.client);
			assert.ok(!/[{}]/.test(r.headline + r.explain), 'unfilled token');
			assert.notEqual(r.rule, 'fallback', JSON.stringify(a));
			if (a.flow === 'gush') assert.equal(r.status, 'bad');
		}
	}
});

test('reset trip checker', () => {
	assert.equal(rt({ fuel: 'gas' }), 'gas');
	assert.equal(rt({ tp: 'yes', breaker: 'yes' }), 'tp-gush');
	assert.equal(rt({ breaker: 'yes' }), 'breaker');
	assert.equal(rt({ click: 'no' }), 'no-click');
	assert.equal(rt({ hot: 'yes' }), 'repeat-hot');
	assert.equal(rt({}), 'repeat');
	assert.equal(rt({ again: 'first' }), 'first');
	assert.deepEqual(answersFrom({ rt_hot: 'yes', other: 1 }, 'rt'), { hot: 'yes' });
});

test('element ohm checker: 240² ÷ 4500 = 12.8, ±6% = 12.03 to 13.57', () => {
	const r = F.elementReading({ volts: 240, watts: 4500, ohms: 12.6 }, ec.client.check);
	assert.deepEqual([r.expected, r.min, r.max, r.verdict], [12.8, 12.03, 13.57, 'good']);
	assert.equal(el({ ec_ohms: 0 }).verdict, 'short');
	assert.equal(el({ ec_ohms: 9 }).verdict, 'low');
	assert.equal(el({ ec_ohms: 14 }).verdict, 'high');
	assert.equal(el({ ec_ohms: 60 }).verdict, 'broken');
	assert.equal(el({ ec_open: true }).verdict, 'open');
	assert.equal(el({ ec_ohms: 12.8, ec_ground: 'reading' }).verdict, 'grounded');
	assert.equal(el({}).verdict, 'none');
	assert.equal(el({ ec_watts: null }).statusLabel, 'Check your inputs');
	// 1000 W at 240 V = 57.6 ohms: 57 is good, although it is above A. O. Smith's band for full-size elements.
	assert.equal(el({ ec_watts: 1000, ec_ohms: 57 }).verdict, 'good');
	assert.match(el({ ec_watts: 1000, ec_ohms: 40 }).explain, /outside A\. O\. Smith/);
});

test('age-by-serial tables: the year digits sit where the table says, per the decoder', () => {
	const at = { rheem: [3, 5], navien: [5, 7], american: [0, 2], whirlpool: [0, 2], 'ao-smith': [0, 2], state: [0, 2] };
	for (const [b, [s, e]] of Object.entries(at)) {
		const c = json(`computed/${b}-water-heater-age`);
		const x = c.examples.current;
		const row = c.tables.ageByYear.rows.find((y) => y.year === String(x.year));
		assert.equal(row.start, x.serial.slice(s, e), b);
	}
});
