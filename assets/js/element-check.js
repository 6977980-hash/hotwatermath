/**
 * element-check.js: heating element ohm checker on /water-heater-element-replacement/ (2026-12-22).
 * The visitor (or their technician) enters the element's rating from the data plate and the meter readings taken with
 * the power off and the wires removed; formulas.elementReading compares them with volts² ÷ watts, Bradford White's
 * ±6% pass band, A. O. Smith's 5–25 ohm check, and the terminal-to-flange ground test.
 * Client data: <script type="application/json" id="hwm-element-data"> (data/computed/water-heater-element-replacement.json).
 * describe() is also used by scripts/build-data.mjs for the server-rendered default result.
 */
import { elementReading } from './formulas.js';
import { readInputs, readState, writeState, renderResult, wireActions, track, debounce, formatNumber, checkLimits, invalidResult } from './ui.js';

const o = (v) => formatNumber(v, 1);

/**
 * @param {object} v Form values: ec_watts, ec_volts, ec_ohms, ec_open (checkbox), ec_ground (none|reading|untested)
 * @param {object} cfg { limits, check: { tolerance, low, high }, tolerancePct }
 */
export function describe(v, cfg) {
	const bad = checkLimits(v, cfg.limits);
	if (bad.length) return invalidResult(bad);
	const volts = Number(v.ec_volts);
	const r = elementReading({ volts, watts: v.ec_watts, ohms: v.ec_ohms, open: Boolean(v.ec_open), ground: v.ec_ground }, cfg.check);
	if (!r) return invalidResult([{ name: 'ec_watts', label: 'Element wattage', message: 'Enter the wattage on the data plate.' }]);
	const c = cfg.check;
	const band = `${o(r.min)}–${o(r.max)} ohms`;
	const inAos = Number.isFinite(v.ec_ohms) && v.ec_ohms >= c.low && v.ec_ohms <= c.high;
	const aos = inAos ? `but inside A. O. Smith's wider ${c.low}–${c.high} ohm check` : `and outside A. O. Smith's ${c.low}–${c.high} ohm check, which suits full-size elements`;
	const dev = r.deviation === null ? '' : ` (${r.deviation >= 0 ? '+' : ''}${formatNumber(r.deviation * 100, 0)}% from ${o(r.expected)})`;
	const groundNote = v.ec_ground === 'untested' && !['open', 'none'].includes(r.verdict) ? ` You have not tested the element to ground. Bradford White says repeated reset-button trips are usually a grounded element, so test each terminal to the flange too.` : '';
	const T = {
		grounded: ['bad', 'Grounded', 'Grounded element: replace it', 'A reading between a terminal and the element\'s metal flange means current can leak to the tank. Bradford White\'s service manual says there should be no reading at all, and any reading means the element must be replaced. A grounded element is the usual cause of a reset button that keeps tripping.'],
		open: ['bad', 'Open', 'No reading across the terminals: the element is burned out', `An open element (the meter shows OL or does not move) cannot heat. Bradford White and A. O. Smith both say to replace an element outside its range. On a two-element tank, a dead lower element leaves some hot water that runs out fast; a dead upper element leaves none.`],
		none: ['warn', 'Add a reading', `A good ${formatNumber(v.ec_watts, 0)} W, ${volts} V element reads about ${o(r.expected)} ohms`, `Enter the meter reading across the two screw terminals, measured cold with the power off and the wires removed. Bradford White passes ${band} (±${cfg.tolerancePct}%).`],
		good: ['ok', 'Good', `Good element: ${o(v.ec_ohms)} ohms is inside ${band}`, `The reading is within Bradford White's ±${cfg.tolerancePct}% of volts² ÷ watts${dev}.${v.ec_ground === 'none' ? ' It also passed the ground test.' : ''} A. O. Smith says that if both elements test good, the thermostat is the next suspect.`],
		short: ['bad', 'Shorted', `Shorted element: ${o(v.ec_ohms)} ohms is far below ${o(r.expected)}`, `A reading near zero means the coil is shorted. It is below both Bradford White's band (${band}) and A. O. Smith's ${c.low}–${c.high} ohm check, so replace the element. A shorted element can overheat the tank, trip the reset button and make the relief valve release very hot water.`],
		low: ['warn', 'Borderline', `Low reading: ${o(v.ec_ohms)} ohms is below ${band}`, `Outside Bradford White's ±${cfg.tolerancePct}% band${dev}, which its manual treats as a bad element, ${aos}. First make sure the wires were off the terminals and that the wattage and voltage here match the element itself. If the reading holds, treat the element as bad.`],
		high: ['warn', 'Borderline', `High reading: ${o(v.ec_ohms)} ohms is above ${band}`, `Outside Bradford White's ±${cfg.tolerancePct}% band${dev}, which its manual treats as a bad element, ${aos}. Check the rating on the element and that the meter leads touch clean metal. If the reading holds, treat the element as bad.`],
		broken: ['bad', 'Failing', `Failing element: ${o(v.ec_ohms)} ohms is far above ${o(r.expected)}`, `Above both Bradford White's band (${band}) and A. O. Smith's ${c.low}–${c.high} ohm check. Check the rating you entered; if it is right, the element needs replacing.`],
	}[r.verdict];
	const formula = [
		`Expected resistance = volts² ÷ watts = ${volts}² ÷ ${formatNumber(v.ec_watts, 0)} = ${o(r.expected)} ohms`,
		`Bradford White pass band (±${cfg.tolerancePct}%) = ${band}`,
		`A. O. Smith element circuit check = ${c.low}–${c.high} ohms`,
		v.ec_open ? 'Your reading: open (OL)' : Number.isFinite(v.ec_ohms) ? `Your reading: ${o(v.ec_ohms)} ohms${dev}` : 'Your reading: not entered',
		`Ground test (terminal to flange): ${{ none: 'no reading (pass)', reading: 'a reading (grounded)', untested: 'not done' }[v.ec_ground] || 'not done'}`,
	].join('\n');
	return { status: T[0], statusLabel: T[1], headline: T[2], explain: T[3] + groundNote, formula, verdict: r.verdict };
}

/* ---------- browser wiring ---------- */
if (typeof document !== 'undefined') {
	const cfgEl = document.getElementById('hwm-element-data');
	const root = cfgEl?.closest('.calc');
	if (root) {
		const cfg = JSON.parse(cfgEl.textContent);
		const form = root.querySelector('form');
		let last = null;
		const run = (record) => {
			const values = readInputs(form);
			last = describe(values, cfg);
			renderResult(root, last);
			if (record) {
				writeState(values);
				if (last.verdict) track('calc_result', { tool: 'element-ohm-checker', verdict: last.verdict, rating: `${values.ec_watts}W-${values.ec_volts}V` });
			}
		};
		const deferred = debounce(() => run(true), 400);
		form.addEventListener('input', deferred);
		form.addEventListener('change', deferred);
		readState(form);
		run([...new URLSearchParams(window.location.search).keys()].some((k) => k.startsWith('ec_')));
		wireActions(root, () => (last ? `${last.headline}. ${last.explain} ${window.location.href}` : window.location.href));
	}
}
