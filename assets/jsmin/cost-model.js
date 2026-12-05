import { installedCost, temperatureRise, yearlyEnergyCost, costOfOwnership, simplePaybackYears, householdGallonsPerDay } from './formulas.js';
export function unitKeyFor(m, type, size) {
	const t = m.types[type];
	if (!t) return null;
	const want = `${type}_${size}`;
	return m.units[want] ? want : `${type}_${t.defaultSize}`;
}
export function placeFor(m, state) {
	return m.states[state] || m.us;
}
export function defaultExtras(m, scenario, type) {
	const s = m.scenarios[scenario] || m.scenarios.replace;
	return (s.defaultExtras[type] || []).slice();
}
export function estimateInstalled(m, job) {
	const key = unitKeyFor(m, job.type, job.size);
	const unit = m.units[key];
	const place = placeFor(m, job.state);
	const extras = (job.extras || []).filter((id) => m.extras[id]).map((id) => ({ id, ...m.extras[id] }));
	const r = installedCost(unit, m.labor[job.type], extras, place.multiplier);
	const label = (id) => (id === 'unit' ? unit.label : id === 'labor' ? 'Installation labor' : m.extras[id].label);
	return { key, unit, multiplier: place.multiplier, ...r, items: r.items.map((i) => ({ ...i, label: label(i.id) })) };
}
export function gallonsFor(m, household) {
	return householdGallonsPerDay(Number(household), m.perPersonGallons, m.typicalGallons);
}
export function operatingCosts(m, h) {
	const rise = temperatureRise(h.setpointF, h.inletF);
	const propane = h.gasFuel === 'propane';
	const prices = { ...h.prices, propaneBtuPerGallon: m.propane.btuPerGallon };
	const rows = m.typeOrder.map((id) => {
		const t = m.types[id];
		const uef = h.uefs && h.uefs[id] > 0 ? h.uefs[id] : t.uef;
		const fuel = propane && t.fuel === 'gas' ? 'propane' : t.fuel;
		const label = fuel === 'propane' ? t.label.replace(/^Gas/, 'Propane') : t.label;
		return { id, label, fuel, uef, maintenance: t.maintenance || 0, ...yearlyEnergyCost(h.gallonsPerDay, rise, fuel, uef, prices) };
	});
	return { rise, rows };
}
export function ownershipCompare(options, years) {
	const res = options.map((o) => ({ ...o, ...costOfOwnership(o, years) }));
	const base = res[0];
	return res.map((o, i) => {
		if (i === 0) return { ...o, payback: null, breakEven: null };
		const payback = simplePaybackYears(o.installed - (o.credit || 0) - (base.installed - (base.credit || 0)), base.annualOperating - o.annualOperating);
		return { ...o, payback, breakEven: payback !== null && payback <= years ? Math.max(1, Math.ceil(payback)) : null };
	});
}
