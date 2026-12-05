/**
 * Tests for the ZIP water map (2026-12-05): hardness formulas, the ZIP lookup files and the page's describe().
 * Hand-checked numbers are in the comments. Run: npm test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as F from '../assets/js/formulas.js';
import { describe, twoShowers } from '../assets/js/water-map.js';

const json = (f) => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), 'utf8'));
const wh = json('water-hardness');
const cfg = json('computed/water-hardness-by-zip-code').client;
const file = (d) => json(`computed/water-map/${d}`);
const hitFor = (zip) => {
	const f = file(zip[0]);
	const fips = Object.entries(f.zips).find(([, list]) => list.split(' ').includes(zip))?.[0];
	return fips ? { zip, matchedZip: zip, approx: false, fips, county: f.counties[fips] } : null;
};

test('hardnessGpg: 200 mg/L ÷ 17.11806 = 11.7 gpg; 171.2 mg/L = 10.0 gpg', () => {
	assert.equal(F.hardnessGpg(200, wh.mgLPerGpg.value), 11.7);
	assert.equal(F.hardnessGpg(171.2, wh.mgLPerGpg.value), 10);
	assert.equal(F.hardnessGpg(null, wh.mgLPerGpg.value), null);
});

test('hardnessClass: USGS bands 0–60 soft, 61–120 moderate, 121–180 hard, 181+ very hard', () => {
	for (const [v, id] of [[0, 'soft'], [60, 'soft'], [60.4, 'soft'], [61, 'moderate'], [120, 'moderate'], [121, 'hard'], [180, 'hard'], [181, 'veryHard'], [3000, 'veryHard']]) assert.equal(F.hardnessClass(v, wh.classes).id, id, `${v}`);
	assert.equal(F.hardnessClass(-1, wh.classes), null);
	assert.equal(F.hardnessClass(NaN, wh.classes), null);
});

test('pickHardness: yours > county with ≥ 3 sites > state', () => {
	assert.deepEqual(F.pickHardness({ medianMgL: 90, sites: 3 }, { medianMgL: 150, sites: 400 }, 3), { mgL: 90, basis: 'county', sites: 3 });
	assert.deepEqual(F.pickHardness({ medianMgL: 90, sites: 2 }, { medianMgL: 150, sites: 400 }, 3), { mgL: 150, basis: 'state', sites: 400 });
	assert.deepEqual(F.pickHardness(null, { medianMgL: 150, sites: 400 }, 3, 40), { mgL: 40, basis: 'yours', sites: 0 });
});

test('hardnessAdvice: hard → flush every 6 months; above 200 mg/L → tankless over the makers\' maximum', () => {
	const a = F.hardnessAdvice(218, cfg.advice);
	assert.equal(a.hard, true);
	assert.equal(a.flushMonths, 6);
	assert.equal(a.overTanklessMax, true);
	const b = F.hardnessAdvice(63, cfg.advice);
	assert.equal(b.hard, false);
	assert.equal(b.flushMonths, 12);
	assert.equal(b.overTanklessMax, false);
	assert.equal(F.hardnessAdvice(200, cfg.advice).overTanklessMax, false); // "up to 200 mg/L"
	assert.equal(F.hardnessAdvice(121, cfg.advice).hard, true);
	assert.equal(F.hardnessAdvice(120, cfg.advice).hard, false);
});

test('nearestZip: same first three digits only, ties to the lower ZIP', () => {
	const zips = ['85001', '85004', '85006', '85101'];
	assert.equal(F.nearestZip('85005', zips), '85004');
	assert.equal(F.nearestZip('85003', zips), '85004');
	assert.equal(F.nearestZip('85099', zips), '85006');
	assert.equal(F.nearestZip('86000', zips), null);
	assert.equal(F.nearestZip('8500', zips), null);
});

test('lookup files: every ZIP maps to one county record with a value and three temperatures', () => {
	let n = 0;
	for (let d = 0; d <= 9; d++) {
		const f = file(String(d));
		const seen = new Set();
		for (const [fips, list] of Object.entries(f.zips)) {
			const c = f.counties[fips];
			assert.ok(c, `county ${fips}`);
			assert.ok(Number.isFinite(c.h) && c.h >= 0, `hardness ${fips}`);
			assert.ok(['county', 'state'].includes(c.hb));
			assert.equal(c.t.length, 3);
			assert.ok(c.t[1] <= c.t[0] && c.t[0] <= c.t[2], `temps ordered ${fips}`);
			if (c.hb === 'county') assert.ok(c.hs >= cfg.minSites);
			for (const z of list.split(' ')) {
				assert.match(z, /^\d{5}$/);
				assert.equal(z[0], String(d));
				assert.ok(!seen.has(z), `duplicate ${z}`);
				seen.add(z);
				n++;
			}
		}
	}
	assert.ok(n > 33000, `${n} ZIPs`);
});

test('describe: Phoenix 85004 → Maricopa County, very hard, 6-month flush, over the tankless limit', () => {
	const hit = hitFor('85004');
	assert.equal(hit.county.n, 'Maricopa County');
	const r = describe({ zip: '85004', myHardness: '', myUnit: 'mgL' }, cfg, hit);
	assert.equal(r.status, 'warn');
	assert.equal(r.result.cls, 'veryHard');
	assert.equal(r.result.basis, 'county');
	assert.match(r.explain, /flush every 6 months/);
	assert.match(r.explain, /above the 200 mg\/L maximum/);
	// Rise = 120 − coldest month; two 2.5 GPM showers at 105 °F → hot share (105 − in) ÷ (120 − in).
	const s = twoShowers(hit.county.t[1], cfg);
	const share = (105 - hit.county.t[1]) / (120 - hit.county.t[1]);
	assert.ok(Math.abs(s.gpm - 2 * 2.5 * share) < 0.01);
});

test('describe: your own hardness in gpg wins (10 gpg = 171 mg/L, hard)', () => {
	const r = describe({ zip: '85004', myHardness: 10, myUnit: 'gpg' }, cfg, hitFor('85004'));
	assert.equal(r.result.basis, 'yours');
	assert.equal(Math.round(r.result.mgL), 171);
	assert.equal(r.result.cls, 'hard');
});

test('describe: bad ZIP and out-of-range hardness are flagged, not replaced', () => {
	assert.equal(describe({ zip: '8500', myHardness: '', myUnit: 'mgL' }, cfg, null).status, 'bad');
	assert.equal(describe({ zip: '', myHardness: 5000, myUnit: 'mgL' }, cfg, null).status, 'bad');
	assert.equal(describe({ zip: '99999', myHardness: '', myUnit: 'mgL' }, cfg, { zip: '99999', error: 'unknown' }).status, 'bad');
});

test('describe: a county with fewer than 3 USGS sites shows the state median (New York County → New York)', () => {
	const hit = hitFor('10007');
	assert.equal(hit.county.hb, 'state');
	const r = describe({ zip: '10007', myHardness: '', myUnit: 'mgL' }, cfg, hit);
	assert.equal(r.result.basis, 'state');
	assert.equal(r.result.mgL, cfg.states.NY.h);
});
