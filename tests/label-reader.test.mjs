/**
 * Label photo reader: the pure text parser in assets/js/label-reader.js (the OCR engine itself runs only in the
 * browser). Each test text is shaped like real Tesseract output from a rating plate, misreads included.
 * Run: npm test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseLabelText, findBrand, labelledValues, repairCode, labelExtras } from '../assets/js/label-reader.js';
import { decodeSerial, decodeModel } from '../assets/js/formulas.js';

const data = (f) => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url), 'utf8'));
const cfg = data('label-reader').client;
const sf = data('serial-formats');
const mf = data('model-formats');
const today = new Date(2026, 11, 5);
const option = (id) => sf.brandOptions.options.find((o) => o.id === id);
const check = {
	serial: (v, id) => {
		const o = option(id);
		return Boolean(o && o.decodeAs && decodeSerial(v, sf.brands[o.decodeAs].patterns, today, today.getFullYear() - 80));
	},
	model: (v, id) => {
		const key = mf.brandMap ? mf.brandMap[id] : id;
		const b = key ? mf.brands[key] : null;
		return Boolean(b && decodeModel(v, b.patterns));
	},
};

test('every brand in the reader maps to a real age-calculator option and recall-lookup brand', () => {
	const recallIds = new Set(data('computed/water-heater-recall-lookup').client.brandOptions.map((o) => o.id));
	for (const b of cfg.brands) {
		assert.ok(option(b.option), `${b.label}: option ${b.option}`);
		assert.ok(recallIds.has(b.recall), `${b.label}: recall ${b.recall}`);
	}
});

test('Rheem plate on one line: brand, model and serial; serial decodes', () => {
	const text = 'RHEEM\nGAS WATER HEATER\nMODEL NO. XG50T06EC38U1 SERIAL NO. Q431912345\n40,000 BTU/HR NATURAL GAS 50 U.S. GAL';
	const p = parseLabelText(text, cfg, check);
	assert.equal(p.option, 'rheem');
	assert.equal(p.model, 'XG50T06EC38U1');
	assert.equal(p.serial, 'Q431912345');
	assert.ok(p.serialChecked);
	assert.deepEqual(p.serialFix, []);
	assert.equal(p.extras.gallons, 50);
	assert.equal(p.extras.btu, 40000);
	assert.equal(p.extras.type, 'gas_tank');
	assert.equal(p.extras.fuel, 'Natural gas');
});

test('header line with values on the next line, in the same order', () => {
	const text = 'BRADFORD WHITE CORPORATION\nMODEL NUMBER        SERIAL NUMBER\nRG250T6N            NJ1234567\n4500 WATTS 240 V';
	const lv = labelledValues(text);
	assert.deepEqual(lv.model, ['RG250T6N']);
	assert.deepEqual(lv.serial, ['NJ1234567']);
	const p = parseLabelText(text, cfg, check);
	assert.equal(p.option, 'bradford-white');
	assert.ok(p.serialChecked);
});

test('OCR misreads: O for 0 in the serial is repaired against the date code and reported', () => {
	// Rheem Q431912345 read as Q43I9I2345 (1 → I twice).
	const p = parseLabelText('RHEEM MANUFACTURING\nM0DEL N0: XG50T06EC38U1\nSERIAL N0: Q43I9I2345', cfg, check);
	assert.equal(p.model, 'XG50T06EC38U1');
	assert.equal(p.serial.slice(0, 5), 'Q4319');
	assert.ok(p.serialFix.length >= 1);
	assert.ok(p.serialChecked);
});

test('repairCode: no change when the value already passes; null when nothing fits', () => {
	const t = (v) => /^\d{4}/.test(v);
	assert.deepEqual(repairCode('1234AB', t, cfg.confusables), { value: '1234AB', changes: [] });
	assert.deepEqual(repairCode('12O4AB', t, cfg.confusables).changes, [{ at: 3, from: 'O', to: '0' }]);
	assert.equal(repairCode('XXXXXX', t, cfg.confusables), null);
});

test('brand: one misread letter still matches a long name; short names need an exact match', () => {
	assert.equal(findBrand('BRADF0RD WHITE CORP', cfg.brands).brand.option, 'bradford-white');
	assert.equal(findBrand('A.O. SMITH CORPORATION', cfg.brands).brand.option, 'ao-smith');
	assert.equal(findBrand('A. O. Smith Water Products', cfg.brands).brand.option, 'ao-smith');
	assert.equal(findBrand('RUUD\nRheem Manufacturing Company', cfg.brands).brand.recall, 'ruud');
	assert.equal(findBrand('UNITED STATES OF AMERICA', cfg.brands), null);
	assert.equal(findBrand('RUDD', cfg.brands), null);
});

test('no brand on the label: the tool\'s selected brand is used for checking', () => {
	const p = parseLabelText('MODEL XE50T10H45U0\nSERIAL Q431912345', cfg, check, 'rheem');
	assert.equal(p.brand, null);
	assert.equal(p.option, 'rheem');
	assert.ok(p.serialChecked);
});

test('serial without a readable "Serial" word: a lone code that fits the date code is used and flagged', () => {
	const p = parseLabelText('A. O. SMITH\nMODEL GCR-50 300\n1915A012345\nLISTED', cfg, check);
	assert.equal(p.option, 'ao-smith');
	assert.equal(p.serial, '1915A012345');
	assert.ok(p.serialUnlabelled);
});

test('electric and heat pump extras', () => {
	assert.equal(labelExtras('4500/4500 WATTS 240 VOLTS 50 GAL').type, 'electric_tank');
	assert.equal(labelExtras('4500 W 240V').watts, 4500);
	assert.equal(labelExtras('HYBRID ELECTRIC HEAT PUMP WATER HEATER 65 GAL').type, 'heat_pump');
	assert.equal(labelExtras('TANKLESS 199,000 BTU').type, 'tankless');
	assert.equal(labelExtras('LP GAS 38,000 BTU/HR').fuel, 'Propane');
});

test('nothing on the label: empty result, no throw', () => {
	const p = parseLabelText('', cfg, check);
	assert.equal(p.model, '');
	assert.equal(p.serial, '');
	assert.equal(p.brand, null);
});

test('A. O. Smith model with a space ("GCR-50 300") is kept whole', () => {
	assert.deepEqual(labelledValues('MODEL NO.: GCR-50 300\nSERIAL NO.: 1915A012345').model, ['GCR-50 300']);
});

test('brand found only by the sparse-text pass; model rules printed by the page fix O/0 in the model', () => {
	const modelRules = { brandMap: mf.brandMap, brands: mf.brands };
	const p = parseLabelText('GAS WATER HEATER\nMODEL NO. XG50TO6EC38U1 SERIAL NO. Q431912345', { ...cfg, modelRules }, { serial: check.serial }, 'other', 'RHEEM\nGAS WATER HEATER');
	assert.equal(p.option, 'rheem');
	assert.equal(p.model, 'XG50T06EC38U1');
	assert.deepEqual(p.modelFix, [{ at: 6, from: 'O', to: '0' }]);
});

test('a printed manufacture date is read (month and year)', () => {
	const x = labelExtras('Serial No. M491714811\nManufacture Date: 06/03/2017\nVolts AC 240');
	assert.equal(x.madeYear, 2017);
	assert.equal(x.madeMonth, 6);
	assert.equal(labelExtras('MFG DATE 13/2017').madeYear, undefined);
});
