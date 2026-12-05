/**
 * water-map.js: the ZIP water map (/water-hardness-by-zip-code/). A ZIP gives the county's USGS-measured water hardness
 * and its estimated incoming (mains) water temperature, then what both mean for a water heater: flush and anode
 * intervals, the tankless makers' hardness limit, and the tankless size for two showers at the coldest-month rise.
 * Math: formulas.js (pickHardness, hardnessGpg, hardnessAdvice, tanklessSizing). Lookup: zip-water.js.
 * Data: <script id="hwm-wm-data"> (data/computed/water-hardness-by-zip-code.json → client).
 * describe() is also used by scripts/build-data.mjs for the server-rendered default and the worked examples.
 */
import { pickHardness, hardnessGpg, hardnessAdvice, tanklessSizing } from './formulas.js';
import { readInputs, readState, writeState, renderResult, wireActions, track, debounce, formatNumber, checkLimits, invalidResult } from './ui.js';
import { lookupZip, isZip } from './zip-water.js';

const n0 = (v) => formatNumber(v, 0);
const n1 = (v) => formatNumber(v, 1);
const every = (m) => (m === 12 ? 'every year' : `every ${m} months`);

/** Tankless need for the calculator's default case (two showers at once) at a given incoming temperature. */
export function twoShowers(inletF, cfg) {
	const t = cfg.tankless;
	return tanklessSizing({
		fixtures: Object.entries(t.counts).map(([k, count]) => ({ count, gpm: t.fixtures[k].gpm, useTempF: t.fixtures[k].useTempF })),
		setpointF: t.setpointF, inletF, gasEfficiency: t.gasEfficiency, volts: t.volts, gasSizesBtuh: t.gasSizesBtuh, electricUnits: t.electricUnits,
	});
}

/** The hardness the user typed, in mg/L (null when empty). */
function userMgL(v, cfg) {
	if (typeof v.myHardness !== 'number' || Number.isNaN(v.myHardness)) return null;
	return v.myUnit === 'gpg' ? v.myHardness * cfg.mgLPerGpg : v.myHardness;
}

/**
 * @param {{zip:string, myHardness:number|null, myUnit:'mgL'|'gpg'}} v
 * @param {object} cfg Client data.
 * @param {object|null} hit lookupZip() result for v.zip (null when no ZIP was typed).
 */
export function describe(v, cfg, hit) {
	const zip = String(v.zip || '').trim();
	const bad = checkLimits({ myHardness: v.myUnit === 'gpg' && Number.isFinite(v.myHardness) ? v.myHardness * cfg.mgLPerGpg : v.myHardness }, cfg.limits);
	if (zip && !isZip(zip)) bad.unshift({ name: 'zip', label: 'ZIP code', message: 'Type a five-digit U.S. ZIP code, such as 85004.' });
	if (bad.length) return { ...invalidResult(bad), result: null };
	if (hit?.error === 'unknown') return { ...invalidResult([{ name: 'zip', label: 'ZIP code', message: `We have no ZIP area near ${zip} in the 50 states and DC. Check the number, or pick your state in the table below.` }]), result: null };
	if (hit?.error === 'network') return { status: 'bad', statusLabel: 'Could not load', headline: 'The ZIP data did not load', explain: 'Check your connection and type the ZIP again. The state table below works without it.', formula: '', result: null };

	const mine = userMgL(v, cfg);
	const nat = cfg.national;
	const c = hit?.county || null;
	const state = c ? cfg.states[c.st] : null;
	const pick = c
		? pickHardness(c.hb === 'county' ? { medianMgL: c.h, sites: c.hs } : null, { medianMgL: state?.h ?? c.h, sites: state?.hs ?? c.hs }, cfg.minSites, mine)
		: mine !== null ? pickHardness(null, null, cfg.minSites, mine) : { mgL: nat.medianMgL, basis: 'us', sites: nat.sites };
	const mgL = pick.mgL;
	const gpg = hardnessGpg(mgL, cfg.mgLPerGpg);
	const adv = hardnessAdvice(mgL, cfg.advice);
	const cls = adv.cls;
	const place = c ? `${c.n}, ${cfg.states[c.st]?.name || c.st}` : 'the U.S.';
	const inlet = c ? { avg: c.t[0], cold: c.t[1], warm: c.t[2], basis: c.tb } : { avg: cfg.usInlet.avg, cold: null, warm: null, basis: 'us' };
	const sizing = inlet.cold !== null ? twoShowers(inlet.cold, cfg) : null;

	const basisText = {
		yours: 'the hardness you typed',
		county: `the median of ${n0(pick.sites)} USGS sampling sites in ${c?.n || ''} (${c?.y?.[0]}–${c?.y?.[1]})`,
		state: c ? `the ${cfg.states[c.st]?.name} median of ${n0(pick.sites)} USGS sites, because USGS sampled fewer than ${cfg.minSites} sites in ${c.n}${c.cs ? ` (${c.cs} site${c.cs > 1 ? 's' : ''}, median ${n0(c.cm)} mg/L)` : ''}` : '',
		us: `the median of ${n0(nat.sites)} USGS sampling sites since ${cfg.startYear}`,
	}[pick.basis];
	const tempText = inlet.basis === 'county'
		? `NOAA ${cfg.normals[0]}–${cfg.normals[1]} air temperature for ${c.n} with the DOE mains water correlation`
		: inlet.basis === 'state' ? `the ${cfg.states[c.st]?.name} estimate (NOAA has no county series here)` : 'the DOE test value';

	const headline = c
		? `ZIP ${zip}: ${cls.label.toLowerCase()} water, about ${n0(mgL)} mg/L (${n1(gpg)} gpg); incoming water ${n0(inlet.cold)} °F in winter`
		: mine !== null
			? `${cls.label} water: ${n0(mgL)} mg/L (${n1(gpg)} gpg)`
			: `U.S. median: ${n0(mgL)} mg/L (${n1(gpg)} gpg), ${cls.label.toLowerCase()} water`;
	const tankText = `For a tank, flush ${every(adv.flushMonths)}${adv.hard ? ' (A. O. Smith: twice a year on hard water)' : ''} and check the anode ${every(adv.anodeMonths)}.`;
	const tanklessText = adv.overTanklessMax
		? `For a tankless unit this is above the ${n0(cfg.advice.tanklessMaxMgL)} mg/L maximum in Rinnai's and Rheem's manuals: plan a softener or scale treatment, and descale at least ${every(adv.descaleMonths)}.`
		: `A tankless unit is within the ${n0(cfg.advice.tanklessMaxMgL)} mg/L maximum in Rinnai's and Rheem's manuals; descale it at least ${every(adv.descaleMonths)}.`;
	const explain = c
		? `${hit.approx ? `ZIP ${zip} has no Census ZIP area, so this uses the nearest one, ${hit.matchedZip}. ` : ''}Hardness is ${basisText}; it is the source water, and city water can be softer after treatment. ${tankText} ${tanklessText}${sizing ? ` Two showers at once in winter need about ${n0(sizing.gasInputBtuh)} BTU/h of gas or ${n1(sizing.kw)} kW electric.` : ''}`
		: mine !== null
			? `${tankText} ${tanklessText} Add your ZIP for your incoming water temperature.`
			: `Across ${n0(nat.sites)} USGS sampling sites since ${cfg.startYear}, half measure above ${n0(nat.medianMgL)} mg/L. Wells run harder (${n0(nat.groundwaterMedianMgL)} mg/L) than rivers and lakes (${n0(nat.surfaceMedianMgL)} mg/L). Type your ZIP for your county and its incoming water temperature.`;

	const rows = [];
	rows.push({ what: 'Water hardness', value: `${n0(mgL)} mg/L = ${n1(gpg)} gpg (${cls.label.toLowerCase()})`, src: pick.basis === 'yours' ? 'You' : 'USGS samples (Water Quality Portal)' });
	if (c && pick.basis !== 'yours') {
		if (c.gw) rows.push({ what: 'Wells and springs (groundwater)', value: `${n0(c.gw[0])} mg/L, ${n0(c.gw[1])} site${c.gw[1] > 1 ? 's' : ''}`, src: 'USGS, county' });
		if (c.sw) rows.push({ what: 'Rivers, lakes and reservoirs', value: `${n0(c.sw[0])} mg/L, ${n0(c.sw[1])} site${c.sw[1] > 1 ? 's' : ''}`, src: 'USGS, county' });
	}
	if (c) {
		rows.push({ what: 'Incoming water, coldest month', value: `${n0(inlet.cold)} °F`, src: inlet.basis === 'county' ? 'NOAA county normals + DOE correlation' : 'NOAA state estimate + DOE correlation' });
		rows.push({ what: 'Incoming water, year average', value: `${n0(inlet.avg)} °F (warmest month ${n0(inlet.warm)} °F)`, src: 'Same' });
	}
	rows.push({ what: 'Tank: flush', value: every(adv.flushMonths), src: 'A. O. Smith' });
	rows.push({ what: 'Tank: check the anode rod', value: every(adv.anodeMonths), src: 'GE Appliances' });
	rows.push({ what: 'Tankless: descale', value: `at least ${every(adv.descaleMonths)}${adv.overTanklessMax ? '; treat the water' : ''}`, src: 'Rinnai; Rheem water quality chart' });
	if (sizing) rows.push({ what: 'Tankless for two showers in winter', value: `${n1(sizing.gpm)} GPM hot at a ${n0(sizing.rise)} °F rise: ${n0(sizing.gasInputBtuh)} BTU/h gas or ${n1(sizing.kw)} kW electric`, src: 'Our tankless formula' });

	const formula = [
		pick.basis === 'county' ? `Hardness = median of the ${n0(pick.sites)} site medians in ${c.n} = ${n0(mgL)} mg/L as CaCO3` : pick.basis === 'us' ? `Hardness = U.S. median of ${n0(pick.sites)} site medians = ${n0(mgL)} mg/L as CaCO3` : pick.basis === 'state' ? `Hardness = ${c ? cfg.states[c.st]?.name : 'U.S.'} median of ${n0(pick.sites)} site medians = ${n0(mgL)} mg/L (county has fewer than ${cfg.minSites} sites)` : `Hardness = ${n0(mgL)} mg/L${v.myUnit === 'gpg' ? ` (${n1(v.myHardness)} gpg × ${cfg.mgLPerGpg})` : ''}`,
		`Grains per gallon = ${n0(mgL)} ÷ ${cfg.mgLPerGpg} = ${n1(gpg)} gpg (NIST)`,
		`USGS class: ${cls.label} (${cfg.advice.classes.map((k, i) => `${k.label} ${i ? `${cfg.advice.classes[i - 1].maxMgL + 1}` : '0'}${Number.isFinite(k.maxMgL) ? `–${k.maxMgL}` : '+'}`).join(', ')} mg/L)`,
		`Tank flush: ${adv.hard ? `hard or very hard → every ${adv.flushMonths} months` : `every ${adv.flushMonths} months`}`,
		...(c ? [`Incoming water (${tempText}): year average ${n1(inlet.avg)} °F, coldest month ${n1(inlet.cold)} °F`] : []),
		...(sizing ? [`Tankless rise = ${cfg.tankless.setpointF} − ${n1(inlet.cold)} = ${n1(sizing.rise)} °F; two ${cfg.tankless.fixtures.shower.gpm} GPM showers at ${cfg.tankless.fixtures.shower.useTempF} °F = ${n1(sizing.gpm)} GPM hot; gas = ${n0(sizing.outputBtuh)} ÷ ${cfg.tankless.gasEfficiency} = ${n0(sizing.gasInputBtuh)} BTU/h; electric = ${n1(sizing.kw)} kW`] : []),
		...(hit?.approx ? [`ZIP ${zip} has no Census ZIP area; using the nearest one, ${hit.matchedZip}`] : []),
	].join('\n');

	const status = !cls ? 'ok' : cls.index >= cfg.advice.classes.findIndex((k) => k.id === cfg.advice.hardScheduleFrom) ? 'warn' : 'ok';
	return {
		status,
		statusLabel: cls ? cls.label : '',
		headline,
		explain,
		formula,
		table: { caption: c ? `Water and water heater facts for ZIP ${zip}` : 'U.S. overview', columns: [{ key: 'what', label: 'What' }, { key: 'value', label: 'Your area' }, { key: 'src', label: 'Source' }], rows },
		result: { mgL, gpg, cls: cls?.id, basis: pick.basis, inletCold: inlet.cold, county: c?.n || null, st: c?.st || null, hard: adv.hard },
	};
}

/* ---------- browser wiring ---------- */
if (typeof document !== 'undefined') {
	const root = document.querySelector('.calc[data-tool="water-hardness-by-zip-code"]');
	const el = document.getElementById('hwm-wm-data');
	if (root && el) {
		const cfg = JSON.parse(el.textContent);
		const form = root.querySelector('form');
		let last = null;
		let seq = 0;
		const run = async (record) => {
			const values = readInputs(form);
			const zip = String(values.zip || '').trim();
			const my = ++seq;
			const hit = isZip(zip) ? await lookupZip(zip, cfg.files) : null;
			if (my !== seq) return; // a newer keystroke won
			last = describe(values, cfg, hit);
			renderResult(root, last);
			const link = root.querySelector('[data-tankless-link]');
			if (link) link.href = `${cfg.tanklessUrl}${hit?.county ? `?zip=${zip}` : ''}`;
			if (record) {
				writeState(values);
				if (last.result) track('calc_result', { tool: 'water-hardness-by-zip-code', state: last.result.st || 'none', hardness_class: last.result.cls || 'none', basis: last.result.basis });
			}
		};
		const deferred = debounce(() => run(true), 400);
		form.addEventListener('input', deferred);
		form.addEventListener('change', deferred);
		const fromUrl = readState(form);
		run(fromUrl);
		wireActions(root, () => (last ? `${last.headline}. ${last.explain} ${window.location.href}` : window.location.href));
		if (window.self !== window.top) track('embed_view', { tool: 'water-hardness-by-zip-code', referrer: document.referrer });
	}
}
