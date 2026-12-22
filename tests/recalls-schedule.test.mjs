/**
 * Recall lookup and maintenance schedule (2026-11-21). Hand-checked against the CPSC notice text and the makers'
 * manuals quoted in data/maintenance.json. Run: npm test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as F from '../assets/js/formulas.js';
import { describe as describeRl } from '../assets/js/recall-lookup.js';
import { describe as describeMs } from '../assets/js/maintenance-schedule.js';

const json = (f) => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), 'utf8'));
const recalls = json('recalls').recalls;
const rl = json('computed/water-heater-recall-lookup').client;
const ms = json('computed/water-heater-maintenance-schedule').client;
const top = (v) => F.recallCheck(v, recalls).top;

test('normalizeCode strips spaces, dashes and dots', () => {
	assert.equal(F.normalizeCode(' fcg-75 300 '), 'FCG75300');
	assert.equal(F.normalizeCode('G6-UT3030NV'), 'G6UT3030NV');
});

test('Rheem 16177: 2014 serial is a match, 2017 serial is outside the range', () => {
	assert.equal(top({ brand: 'rheem', model: 'XE50T12EC55U0', serial: 'Q2314A12345' }), 'match');
	assert.equal(top({ brand: 'rheem', model: 'xe50t12ec55u0', serial: 'Q2517A12345' }), 'outside');
	assert.equal(top({ brand: 'rheem', model: 'XE50T12EC55U0', serial: 'A1215X' }), 'match'); // A1015 to A1615 range
});

test('A. O. Smith 19030: first four digits 1805 to 1809', () => {
	assert.equal(top({ brand: 'ao-smith', model: 'G6-UT3030NV', serial: '1807A1' }), 'match');
	assert.equal(top({ brand: 'ao-smith', model: 'G6-UT3030NV', serial: '1810A1' }), 'outside');
});

test('Model prefix (American Standard GN/GSN) and model with no serial rule', () => {
	assert.equal(top({ brand: 'american-standard', model: 'GSN-40', serial: '' }), 'match');
	assert.equal(top({ brand: 'aquastar', model: 'AQ38B NG', serial: '' }), 'match');
});

test('Navien 19057 needs the serial for a match; possible without it', () => {
	assert.equal(top({ brand: 'navien', model: 'NPE-180A', serial: '' }), 'possible');
	assert.equal(top({ brand: 'navien', model: 'NPE-180A', serial: '7410X18815ABCD' }), 'match');
	assert.equal(top({ brand: 'navien', model: 'NPE-180A', serial: '7410X19815ABCD' }), 'outside');
});

test('Brand-wide and part recalls: only on evidence', () => {
	// Ultra-Low NOx (19029): A. O. Smith serial 1420 is in 1115–1631 → possible; 1701 is not → same-brand list only.
	assert.equal(top({ brand: 'ao-smith', model: 'GCR-50', serial: '1420A00000' }), 'possible');
	const r = F.recallCheck({ brand: 'ao-smith', model: 'GCR-50', serial: '1701A00000' }, recalls);
	assert.equal(r.top, 'none');
	assert.ok(r.brandOnly.some((x) => x.id === '19029'));
	// Robertshaw R110 (05274): Rheem made 2005 → possible; made 2015 → not flagged.
	assert.equal(F.recallCheck({ brand: 'rheem', model: 'XG50T06EC38U1', serial: '', year: 2005 }, recalls).hits[0].recall.id, '05274');
	assert.equal(top({ brand: 'rheem', model: 'XG50T06EC38U1', serial: '', year: 2015 }), 'none');
	// Coaire covers all models.
	assert.equal(top({ brand: 'coaire', model: 'anything', serial: '' }), 'match');
});

test('recall describe(): no match never says safe; bad year is flagged', () => {
	const r = describeRl({ brand: 'rinnai', model: 'RU199iN', serial: '', madeYear: null }, rl);
	assert.equal(r.status, 'ok');
	assert.match(r.headline, /^No match in the \d+ U\.S\. CPSC/);
	assert.match(r.explain, /not proof of safety/);
	assert.equal(describeRl({ brand: 'rheem', model: 'X', serial: '', madeYear: 1900 }, rl).status, 'bad');
});

test('maintenance: gas tank installed Jan 2020 → first flush Jul 2020, valve test Jan 2021, plan replacement Jan 2030', () => {
	const rows = F.maintenanceSchedule({ type: 'gas_tank', installed: new Date(Date.UTC(2020, 0, 15)), water: 'normal' }, ms, new Date(Date.UTC(2020, 1, 1)));
	const due = (id) => rows.find((x) => x.id === id).due.toISOString().slice(0, 7);
	assert.equal(due('flush'), '2020-07');
	assert.equal(due('anode'), '2020-07');
	assert.equal(due('tp'), '2021-01');
	assert.equal(due('tpPro'), '2025-01');
	assert.equal(due('replace'), '2030-01'); // DOE low end, 10 years
});

test('maintenance: hard water halves the flush interval; last service moves the dates', () => {
	const asOf = new Date(Date.UTC(2026, 10, 21));
	const rows = F.maintenanceSchedule({ type: 'electric_tank', installed: new Date(Date.UTC(2022, 5, 15)), water: 'hard', lastService: new Date(Date.UTC(2025, 8, 15)) }, ms, asOf);
	const r = (id) => rows.find((x) => x.id === id);
	assert.equal(r('flush').everyMonths, 6);
	assert.equal(r('flush').due.toISOString().slice(0, 7), '2026-03');
	assert.equal(r('flush').status, 'overdue');
	assert.equal(r('tpPro').due.toISOString().slice(0, 7), '2027-06'); // counts from install
});

test('maintenance: tankless gets descale + inlet filter, no anode', () => {
	const rows = F.maintenanceSchedule({ type: 'gas_tankless', installed: new Date(Date.UTC(2024, 0, 15)), water: 'normal' }, ms, new Date(Date.UTC(2024, 1, 1)));
	assert.deepEqual(rows.map((x) => x.id).sort(), ['descale', 'inletFilter', 'replace']);
});

test('maintenance describe(): future install year and last service before install are flagged', () => {
	const asOf = new Date(Date.UTC(2026, 10, 21));
	assert.equal(describeMs({ type: 'gas_tank', installYear: 2027, installMonth: 1, water: 'normal', lastYear: null, lastMonth: 1 }, ms, asOf).status, 'bad');
	assert.equal(describeMs({ type: 'gas_tank', installYear: 2022, installMonth: 1, water: 'normal', lastYear: 2020, lastMonth: 1 }, ms, asOf).status, 'bad');
	const ok = describeMs({ type: 'gas_tank', installYear: 2024, installMonth: 1, water: 'normal', lastYear: 2026, lastMonth: 10 }, ms, asOf);
	assert.equal(ok.status, 'ok');
	assert.match(ok.headline, /^Next: /);
});

/* ---------- 2026-12-22: unreadable serials, month-level dates, ownership wording ---------- */

test('recall: only a readable serial can be outside the range; short and unknown ones stay possible', () => {
	const rheem = (serial) => describeRl({ brand: 'rheem', model: 'XE50T12EC55U0', serial, madeYear: null }, rl);
	for (const s of ['Q231412345', 'A051512345']) assert.equal(rheem(s).statusLabel, 'Recall match', s);
	for (const s of ['Q231612345', 'Q2517A12345', 'Q531512345']) assert.equal(rheem(s).statusLabel, 'Outside the recalled range', s);
	for (const s of ['Q', 'Q23', 'Q-231', 'abc']) assert.equal(rheem(s).statusLabel, 'Serial incomplete', s);
	for (const s of ['INVALID', '12345', 'Q9914', 'Q5314123', 'Q0014123', '0231612345']) assert.equal(rheem(s).statusLabel, 'Serial not recognized', s);
	assert.equal(rheem('').statusLabel, 'Possible match');
	assert.equal(rheem('INVALID').status, 'warn');
	assert.match(rheem('INVALID').headline, /^Check the serial: your model is in a recall/);
});

test('recall: every other serial-limited recall treats INVALID as unreadable, never as outside', () => {
	for (const r of recalls.filter((x) => x.serialRules.length)) {
		assert.notEqual(F.serialStatus('INVALID', r), 'out', r.id);
		assert.equal(F.serialStatus('', r), null, r.id);
		for (const x of r.serialRules.filter((y) => y.from)) assert.equal(F.serialStatus(`${x.from}A12345`, r), 'in', r.id);
		if (r.serialFormat) for (const x of r.serialFormat.shapes) assert.ok(new RegExp(x.re), r.id);
	}
	const st = (id, s) => F.serialStatus(s, recalls.find((x) => x.id === id));
	assert.equal(st('19030', '1810A123456'), 'out');
	assert.equal(st('19030', '1810123456789'), 'out');
	assert.equal(st('19030', '1860A123456'), 'unknown'); // week 60
	assert.equal(st('08241', 'L06A071460'), 'out');
	assert.equal(st('08241', 'ML07A071460'), 'unknown'); // reads November 2007 behind a factory letter
	assert.equal(st('06002', 'MG04A123456'), 'unknown'); // reads July 2004, inside the build span
	assert.equal(st('06002', '0427123456'), 'unknown'); // reads 2004, inside the build span
	assert.equal(st('06002', 'H06A123456'), 'out');
	assert.equal(st('03156', '0304507826'), 'out');
	assert.equal(st('03156', '030450'), 'short');
	assert.equal(st('02553', 'ZA1234567'), 'out');
	assert.equal(st('15107', 'B712345'), 'unknown'); // no sourced Giant layout: never outside
});

test('recall: an unreadable serial does not hide a brand-wide recall that fits the year made', () => {
	const v = { brand: 'ao-smith', model: 'GCR-50', madeYear: 2014 };
	assert.equal(describeRl({ ...v, serial: 'INVALID' }, rl).statusLabel, 'Possible match');
	assert.equal(describeRl({ ...v, serial: '1701A00000' }, rl).statusLabel, 'No match');
	const n = describeRl({ ...v, madeYear: null, serial: 'INVALID' }, rl);
	assert.equal(n.status, 'warn');
	assert.match(n.explain, /were not ruled out/);
	assert.equal(describeRl({ ...v, madeYear: null, serial: '' }, rl).status, 'ok');
});

test('maintenance: dates are checked by month and year', () => {
	const asOf = new Date(Date.UTC(2026, 11, 22));
	const ms1 = (iy, im, ly, lm) => describeMs({ type: 'gas_tank', installYear: iy, installMonth: im, water: 'normal', lastYear: ly, lastMonth: lm }, ms, asOf);
	assert.match(ms1(2023, 4, 2027, 3).explain, /March 2027\) is in the future/);
	assert.match(ms1(2026, 12, 2026, 3).explain, /March 2026\) is before the install \(December 2026\)/);
	assert.equal(describeMs({ type: 'gas_tank', installYear: 2026, installMonth: 11, water: 'normal', lastYear: null, lastMonth: 1 }, ms, new Date(Date.UTC(2026, 9, 5))).status, 'bad');
	// The browser passes the month selects as text; both forms must work.
	for (const v of [[2026, 3, 2026, 3], [2023, 4, 2026, 12], [2026, 12, null, 1], [2023, '4', 2026, '3'], [2026, '12', null, '1'], [2025, '10', 2025, '11']]) assert.notEqual(ms1(...v).result, null, String(v));
	assert.equal(ms1(2023, '4', 2027, '3').result, null);
	assert.equal(ms1(2025, '10', 2025, '9').result, null);
});

test('maintenance: the formula names the date each task was counted from', () => {
	const r = describeMs({ type: 'gas_tank', installYear: 2023, installMonth: 4, water: 'normal', lastYear: 2026, lastMonth: 3 }, ms, new Date(Date.UTC(2026, 11, 22)));
	const line = (id) => r.formula.split('\n').find((l) => l.startsWith(`${ms.tasks.find((t) => t.id === id).label}:`));
	assert.match(line('flush'), /last service \+ 12 months = March 2027/);
	assert.match(line('tpPro'), /install \+ 60 months = April 2028/);
	const rows = F.maintenanceSchedule({ type: 'gas_tank', installed: new Date(Date.UTC(2026, 11, 15)), lastService: new Date(Date.UTC(2026, 2, 15)) }, ms, new Date(Date.UTC(2026, 11, 22)));
	assert.ok(rows.every((x) => x.basis === 'install'));
});
