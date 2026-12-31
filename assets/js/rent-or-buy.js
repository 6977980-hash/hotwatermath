/**
 * rent-or-buy.js: renting a water heater against buying the same kind of heater (page /water-heater-rental/).
 * Math: formulas.js rentVsBuy; purchase price: the shared cost model (cost-model.js estimateInstalled).
 * Data: <script id="hwm-cost-data"> (cost model) and <script id="hwm-rb-data"> (data/computed/water-heater-rental.json →
 * client). describe() is also used by scripts/build-data.mjs for the server-rendered default result and the tables.
 */
import { estimateInstalled } from './cost-model.js';
import { rentVsBuy } from './formulas.js';
import { readInputs, readState, writeState, renderResult, wireActions, track, debounce, formatCurrency, checkLimits, invalidResult } from './ui.js';

const usd = (v) => formatCurrency(v);
const pct = (v) => (v || 0) / 100;

/** "5 years 11 months" from a number of months. */
export function monthsText(n) {
	const y = Math.floor(n / 12);
	const m = n % 12;
	return [y ? `${y} year${y > 1 ? 's' : ''}` : '', m ? `${m} month${m > 1 ? 's' : ''}` : ''].filter(Boolean).join(' ');
}

/** Installed purchase price for a heater key such as 'gas_tank_50', permit and anything the state requires included. */
export function purchaseFor(key, state, cfg) {
	const i = key.lastIndexOf('_');
	const must = cfg.required[state];
	return estimateInstalled(cfg.model, { type: key.slice(0, i), size: key.slice(i + 1), state, extras: ['permit', ...(must ? [must.extra] : [])] });
}

/**
 * @param {object} v Form values: monthlyRent, years, heater, state, upfront, increase, salesTax, buyPrice.
 * @param {object} cfg { model, required, heaters, upkeep, life, closeShare, horizonYears, limits, defaults }
 */
export function describe(v, cfg) {
	const bad = checkLimits(v, cfg.limits);
	if (bad.length) return { ...invalidResult(bad), result: null };
	const key = cfg.heaters.some((h) => h.id === v.heater) ? v.heater : cfg.defaults.heater;
	const est = purchaseFor(key, v.state, cfg);
	const own = Number.isFinite(v.buyPrice);
	const price = own ? v.buyPrice : est.typical;
	const r = rentVsBuy({ monthlyRent: v.monthlyRent, upfront: v.upfront || 0, yearlyIncrease: pct(v.increase), salesTax: pct(v.salesTax), buyPrice: price, upkeepPerYear: cfg.upkeep, lifeYears: cfg.life }, v.years, cfg.horizonYears);
	const diff = Math.abs(r.rentTotal - r.buyTotal);
	const buyWins = r.buyTotal <= r.rentTotal;
	const close = diff <= Math.min(r.rentTotal, r.buyTotal) * cfg.closeShare;
	const label = cfg.heaters.find((h) => h.id === key).label.replace(/ \(.*\)$/, '').toLowerCase();
	const where = v.state && cfg.model.states[v.state] ? `in ${cfg.model.states[v.state].name}` : 'at U.S. average prices';
	const span = `${v.years} year${v.years > 1 ? 's' : ''}`;
	const headline = close ? `About the same over ${span}: ${usd(r.rentTotal)} rent, ${usd(r.buyTotal)} to buy` : `${buyWins ? 'Buying' : 'Renting'} costs ${usd(diff)} less over ${span}`;
	const be = r.breakEvenMonth;
	const explain = [
		`Rent adds up to ${usd(r.rentTotal)}. Buying a ${label} ${own ? 'at your quote' : where} adds up to ${usd(r.buyTotal)}, basic upkeep included.`,
		be ? `The rent you have paid passes the cost of buying after ${monthsText(be)}.` : `Within ${cfg.horizonYears} years, the rent never passes the cost of buying.`,
		r.replacements ? `That counts ${r.replacements} replacement${r.replacements > 1 ? 's' : ''} at ${cfg.life} years, a tank's typical life.` : '',
		buyWins && !close ? `Buying stays cheaper unless repairs you would pay for pass ${usd(diff)}.` : '',
		buyWins ? '' : 'Check what the rent covers and how the contract ends before you sign.',
	].filter(Boolean).join(' ');
	const money = (x) => formatCurrency(x, true);
	const formula = [
		`Rent = ${v.upfront ? `${usd(v.upfront)} up front + ` : ''}${money(v.monthlyRent)} a month${v.salesTax ? ` × (1 + ${v.salesTax}% tax)` : ''} × ${v.years * 12} months${v.increase ? `, rising ${v.increase}% each year` : ''} = ${usd(r.rentTotal)}`,
		own ? `Purchase price = your quote ${usd(price)}` : `Purchase price = unit ${usd(est.unit.typical)} + labor, permit${cfg.required[v.state] ? ' and required code items' : ''} at the state price factor = ${usd(price)} typical (${usd(est.low)} to ${usd(est.high)})`,
		`Buy = ${usd(price)} × ${r.replacements + 1} heater${r.replacements ? 's' : ''} + ${money(cfg.upkeep)} upkeep a year × ${v.years} = ${usd(r.buyTotal)}`,
		`Break-even = first month in which rent paid so far is more than the cost of buying so far${be ? ` = month ${be}` : ''}`,
		'Not counted: energy (same heater, same bill), repairs you pay for as an owner, interest',
	].join('\n');
	const row = (item, rent, buy) => ({ item, rent, buy });
	const table = {
		caption: `Rent or buy over ${span}`,
		columns: [{ key: 'item', label: 'Cost' }, { key: 'rent', label: 'Rent', num: true }, { key: 'buy', label: 'Buy', num: true }],
		rows: [
			row('To get started', usd(v.upfront || 0), usd(price)),
			row(`Total after ${span}`, usd(r.rentTotal), usd(r.buyTotal)),
			row('What you own then', 'Nothing', r.remainingYears > 0 ? `A heater with about ${r.remainingYears} year${r.remainingYears > 1 ? 's' : ''} of typical life left` : 'A heater at the end of its typical life'),
		],
	};
	return { status: 'ok', statusLabel: close ? 'Close call' : buyWins ? 'Buying is cheaper' : 'Renting is cheaper', headline, explain, formula, table, result: { ...r, price, diff, buyWins, close } };
}

/* ---------- browser wiring ---------- */
if (typeof document !== 'undefined') {
	const root = document.querySelector('.calc[data-tool="water-heater-rental"]');
	const rbEl = document.getElementById('hwm-rb-data');
	const costEl = document.getElementById('hwm-cost-data');
	if (root && rbEl && costEl) {
		const cost = JSON.parse(costEl.textContent);
		const cfg = { ...JSON.parse(rbEl.textContent), model: cost.model, required: cost.required || {} };
		const form = root.querySelector('form');
		let last = null;
		const run = (record) => {
			const values = readInputs(form);
			last = describe(values, cfg);
			renderResult(root, last);
			if (record) {
				writeState(values);
				if (!last.result) return;
				const m = values.monthlyRent;
				track('calc_result', { tool: 'water-heater-rental', heater: values.heater, state: values.state, rent_bucket: m < 15 ? '<15' : m < 25 ? '15-25' : m < 40 ? '25-40' : '40+', verdict: last.result.close ? 'close' : last.result.buyWins ? 'buy' : 'rent' });
			}
		};
		const deferred = debounce(() => run(true), 400);
		form.addEventListener('input', deferred);
		form.addEventListener('change', deferred);
		run(readState(form));
		wireActions(root, () => (last ? `${last.headline}. ${last.explain} ${window.location.href}` : window.location.href));
		if (window.self !== window.top) track('embed_view', { tool: 'water-heater-rental', referrer: document.referrer });
	}
}
