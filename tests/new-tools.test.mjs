/**
 * Tests for the model number lookup, rebate finder and quote checker (2026-11-20).
 * Hand-checked numbers are written out in the comments. Run: npm test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as F from '../assets/js/formulas.js';
import { describe as describeMl, readModel } from '../assets/js/model-lookup.js';
import { labelledValues } from '../assets/js/label-reader.js';
import { describe as describeRb } from '../assets/js/rebate-finder.js';
import { describe as describeQc } from '../assets/js/quote-checker.js';
import { describe as describeRent } from '../assets/js/rent-or-buy.js';

const json = (f) => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), 'utf8'));
const mf = json('model-formats').brands;
const ml = json('computed/water-heater-model-number-lookup').client;
const rb = json('computed/heat-pump-water-heater-rebates').client;
const qc = json('computed/water-heater-quote-checker').client;
const model = json('computed/water-heater-cost-calculator').client.model;
const asOf = new Date('2026-11-20T12:00:00Z');

test('decodeModel: Rheem XG50T06EC38U1 → G, 50, T, 06, 38', () => {
	const r = F.decodeModel('xg50t06ec38u1', mf.rheem.patterns);
	assert.deepEqual(r.raw, { fuel: 'G', gallons: '50', height: 'T', warrantyYears: '06', series: 'EC', input: '38' });
	assert.equal(F.decodeModel('MR50245', mf.rheem.patterns), null);
	assert.equal(F.decodeModel('', mf.rheem.patterns), null);
});

test('readModel: Rheem heat pump, Bradford White size class and propane, Whirlpool code, American years', () => {
	const hp = readModel('XE50T10H45U1', 'rheem', ml).facts;
	assert.equal(hp.type, 'heat_pump');
	assert.equal(hp.input, '4,500 W'); // 45 × 100 W
	assert.equal(hp.warrantyYears, 10);
	const plug = readModel('XE65T10HM00U0', 'rheem', ml).facts;
	assert.equal(plug.input, 'Not in the model number');
	const bw = readModel('RG250L10X', 'bradford-white', ml).facts;
	assert.equal(bw.gallons, 50);
	assert.equal(bw.sizeClass, true);
	assert.equal(bw.warrantyYears, 10);
	assert.equal(bw.fuel, 'Propane');
	const wp = readModel('40T12-40NG', 'whirlpool', ml).facts;
	assert.equal(wp.warrantyYears, 12);
	assert.equal(wp.labor, 3);
	assert.equal(readModel('G101-50T40', 'american', ml).facts.warrantyYears, 10);
	assert.equal(readModel('E6N-30L', 'american', ml).facts.warrantyYears, 6);
});

test('warrantyEnd: June 2021 + 6 years → June 2027, 0.6 years left on 2026-11-20', () => {
	// (2027×12+5) − (2026×12+10) = 7 months = 0.58 → 0.6
	assert.deepEqual(F.warrantyEnd({ year: 2021, month: 6 }, 6, asOf), { year: 2027, month: 6, yearsLeft: 0.6 });
	// Unknown month → July. 2015 + 6 = July 2021, ended.
	assert.ok(F.warrantyEnd({ year: 2015, month: null }, 6, asOf).yearsLeft < 0);
});

test('model lookup describe: default Rheem gives build date, age and an ended warranty', () => {
	const r = describeMl({ brand: 'rheem', model: 'XG50T06EC38U1', serial: 'Q431912345', type: 'auto' }, ml, asOf);
	assert.equal(r.made.year, 2019);
	assert.equal(r.facts.gallons, 50);
	assert.equal(r.status, 'warn');
	assert.match(r.headline, /tank warranty over/);
	const none = describeMl({ brand: 'rinnai', model: 'RE180IN', serial: '', type: 'auto' }, ml, asOf);
	assert.equal(none.status, undefined);
	assert.match(none.explain, /no sourced model number key/);
});

test('label photo text: finds model and serial after their labels (label-reader.js)', () => {
	const g = labelledValues(['RHEEM', 'MODEL NO. XG50T06EC38U1', 'SERIAL NO: Q431912345'].join('\n'));
	assert.deepEqual(g.model, ['XG50T06EC38U1']);
	assert.deepEqual(g.serial, ['Q431912345']);
});

test('heehrRebate: cap, half share, not eligible', () => {
	assert.equal(F.heehrRebate(4000, 1, 1750), 1750);
	assert.equal(F.heehrRebate(3000, 0.5, 1750), 1500);
	assert.equal(F.heehrRebate(3000, 0, 1750), 0);
	assert.equal(F.heehrRebate(null, 1, 1750), 0);
});

test('rebate finder: California reserved → $0; DC serves below 80% only; state with no program', () => {
	assert.equal(describeRb({ state: 'CA', income: 'below80', cost: 3000 }, rb).result.heehr, 0);
	assert.equal(describeRb({ state: 'DC', income: '80to150', cost: 3000 }, rb).result.heehr, 0);
	assert.equal(describeRb({ state: 'DC', income: 'below80', cost: 3000 }, rb).result.heehr, 1750);
	// 2027-01-01 recheck: paused, reserved and limited programs pay nothing now; New Hampshire is open.
	for (const state of ['MI', 'WI', 'GA', 'ME', 'MN']) assert.equal(describeRb({ state, income: 'below80', cost: 3000 }, rb).result.heehr, 0, state);
	const nh = describeRb({ state: 'NH', income: 'below80', cost: 3000 }, rb);
	assert.equal(nh.result.heehr, 1750);
	assert.match(nh.explain, /electric/);
	const tx = describeRb({ state: 'TX', income: 'below80', cost: 3000 }, rb);
	assert.equal(tx.result.heehr, 0);
	assert.equal(tx.result.bestUtility, 1000); // Austin Energy
	const bad = describeRb({ state: 'AZ', income: 'below80', cost: 50 }, rb);
	assert.equal(bad.status, 'bad');
});

test('quoteBand and lineBand', () => {
	const r = { low: 1000, typical: 1500, high: 2000 };
	assert.equal(F.quoteBand(900, r, 0.5).band, 'below');
	assert.equal(F.quoteBand(1500, r, 0.5).band, 'lowSide');
	assert.equal(F.quoteBand(1800, r, 0.5).band, 'highSide');
	assert.equal(F.quoteBand(2900, r, 0.5).band, 'above'); // ≤ 2000 × 1.5 = 3000
	assert.equal(F.quoteBand(3100, r, 0.5).band, 'farAbove');
	assert.equal(Math.round(F.quoteBand(1800, r, 0.5).vsTypical * 100), 20);
	assert.equal(F.lineBand(50, { low: 100, high: 200 }), 'low');
	assert.equal(F.lineBand(150, { low: 100, high: 200 }), 'in');
	assert.equal(F.lineBand(250, { low: 100, high: 200 }), 'high');
});

test('quote checker: no total waits; total gets a band that matches the cost model', () => {
	const cfg = { ...qc, model };
	const base = { type: 'gas_tank', size: '50', state: 'US', scenario: 'replace', permit: true };
	const wait = describeQc({ ...base, total: null }, cfg);
	assert.equal(wait.result.band, null);
	const r = describeQc({ ...base, total: 2500 }, cfg);
	// U.S. 50-gal gas with permit: 1,249 / 1,809 / 2,599 → 2,500 is fair, high side.
	assert.equal(r.result.band, 'highSide');
	assert.equal(describeQc({ ...base, total: 9000 }, cfg).result.band, 'farAbove');
	const lines = describeQc({ ...base, total: 2000, laborPrice: 2000 }, cfg);
	assert.match(lines.explain, /installation labor at \$2,000 is above our range/);
});

test('rentVsBuy: hand-checked break-even, replacement, tax and increase', () => {
	// $20 a month against $1,200 with no upkeep: month 60 is equal, month 61 is the first above.
	const a = F.rentVsBuy({ monthlyRent: 20, buyPrice: 1200, upkeepPerYear: 0, lifeYears: 13 }, 10, 30);
	assert.deepEqual([a.rentTotal, a.buyTotal, a.breakEvenMonth, a.replacements, a.remainingYears], [2400, 1200, 61, 0, 3]);
	// 13 years: no replacement yet, nothing left; 14 years: one replacement, 12 years left.
	const b = F.rentVsBuy({ monthlyRent: 5, buyPrice: 1200, upkeepPerYear: 0, lifeYears: 13 }, 13, 30);
	assert.deepEqual([b.buyTotal, b.replacements, b.remainingYears, b.breakEvenMonth], [1200, 0, 0, null]);
	const c = F.rentVsBuy({ monthlyRent: 5, buyPrice: 1200, upkeepPerYear: 0, lifeYears: 13 }, 14, 30);
	assert.deepEqual([c.buyTotal, c.replacements, c.remainingYears], [2400, 1, 12]);
	// $100 a month, 10% tax, 5% increase, $50 up front, 2 years: 50 + 1,320 + 1,386 = 2,756.
	assert.equal(F.rentVsBuy({ monthlyRent: 100, upfront: 50, salesTax: 0.1, yearlyIncrease: 0.05, buyPrice: 5000, upkeepPerYear: 0, lifeYears: 13 }, 2, 30).rentTotal, 2756);
});

test('rent or buy tool: default, own quote, bad input, California code items', () => {
	const rent = json('computed/water-heater-rental').client;
	const cfg = { ...rent, model, required: json('computed/water-heater-cost-calculator').client.required };
	const base = { monthlyRent: 26.5, years: 10, heater: 'gas_tank_50', state: 'US', upfront: null, increase: null, salesTax: null, buyPrice: null };
	const d = describeRent(base, cfg);
	assert.equal(d.result.rentTotal, 3180); // 26.50 × 120
	assert.equal(d.result.buyWins, true);
	assert.equal(describeRent({ ...base, buyPrice: 6000 }, cfg).result.buyWins, false);
	assert.equal(describeRent({ ...base, buyPrice: 3000 }, cfg).statusLabel, 'Close call'); // 3,087 vs 3,180
	assert.equal(describeRent({ ...base, monthlyRent: null }, cfg).status, 'bad');
	assert.match(describeRent({ ...base, state: 'CA' }, cfg).formula, /required code items/);
	assert.doesNotMatch(JSON.stringify(describeRent({ ...base, monthlyRent: 5, years: 30 }, cfg)), /NaN|undefined|null years/);
});
