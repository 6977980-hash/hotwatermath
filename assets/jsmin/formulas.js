export const PHYSICS = Object.freeze({
	lbPerGallon: 8.34, // weight of one US gallon of water, lb (1 BTU heats 1 lb of water by 1 °F)
	btuPerKwh: 3412, // energy in one kWh, BTU
	btuPerTherm: 100000, // energy in one therm, BTU (definition)
	cubicFeetPerMcf: 1000, // 1 Mcf = 1,000 cubic feet (definition)
	wattsPerKw: 1000, // definition
	centsPerDollar: 100,
	minutesPerHour: 60,
	daysPerYear: 365,
	monthsPerYear: 12,
	weeksPerYear: 52,
	litersPerGallon: 3.785, // one US gallon in liters (3.78541, rounded)
	fahrenheitPerCelsius: 1.8, // size of one °C step in °F
	freezingF: 32, // water freezes at 32 °F (definition of the Fahrenheit scale)
});
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const round = (v, d = 0) => {
	const f = 10 ** d;
	return Math.round(v * f) / f;
};
export function summarize(values) {
	const v = values.filter(isNum).sort((a, b) => a - b);
	if (!v.length) return null;
	const mid = Math.floor(v.length / 2);
	const median = v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
	return { low: v[0], typical: median, high: v[v.length - 1], n: v.length };
}
function yearFromTwoDigits(yy, referenceYear) {
	const base = Math.floor(referenceYear / 100) * 100;
	const y = base + yy;
	return y <= referenceYear ? y : y - 100;
}
export function monthFromWeek(week) {
	return Math.min(PHYSICS.monthsPerYear, Math.floor(((week - 1) * PHYSICS.monthsPerYear) / PHYSICS.weeksPerYear) + 1);
}
function referenceParts(ref) {
	if (ref instanceof Date) {
		const year = ref.getFullYear();
		const dayOfYear = Math.floor((Date.UTC(year, ref.getMonth(), ref.getDate()) - Date.UTC(year, 0, 1)) / 86400000) + 1;
		return { year, month: ref.getMonth() + 1, week: Math.ceil(dayOfYear / 7) };
	}
	return { year: ref, month: null, week: null };
}
export function decodeSerial(serial, patterns, today, minYear) {
	const s = String(serial || '').toUpperCase().replace(/[\s-]/g, '');
	if (!s) return null;
	const ref = referenceParts(today);
	const referenceYear = ref.year;
	const floor = isNum(minYear) ? minYear : -Infinity;
	for (const p of patterns) {
		const m = s.match(new RegExp(p.regex));
		if (!m) continue;
		let year = null;
		let month = null;
		let week = null;
		let otherYears = [];
		let ok = true;
		for (const [field, spec] of Object.entries(p.fields)) {
			const raw = m[spec.group];
			if (raw === undefined) { ok = false; break; }
			if (spec.type === 'yy') year = yearFromTwoDigits(parseInt(raw, 10), referenceYear);
			else if (spec.type === 'yyyy') { year = parseInt(raw, 10); if (year > referenceYear) ok = false; }
			else if (spec.type === 'mm') month = parseInt(raw, 10);
			else if (spec.type === 'ww') week = parseInt(raw, 10);
			else if (spec.type === 'letterMonth') {
				const i = spec.letters.indexOf(raw);
				if (i < 0) { ok = false; break; }
				month = i + 1;
			} else if (spec.type === 'letterYear') {
				const i = spec.letters.indexOf(raw);
				if (i < 0) { ok = false; break; }
				const years = spec.cycleStarts.map((start) => start + i).filter((y) => y <= referenceYear && y >= floor).sort((a, b) => b - a);
				if (!years.length) { ok = false; break; }
				[year, ...otherYears] = years;
			} else { ok = false; break; }
			if (field === 'month' && (month < 1 || month > 12)) ok = false;
			if (field === 'week' && (week < 1 || week > 53)) ok = false;
		}
		if (!ok || year === null) continue;
		if (year < floor || year > referenceYear) continue;
		if (isNum(p.validFromYear) && year < p.validFromYear) continue;
		if (isNum(p.validToYear) && year > p.validToYear) continue;
		if (week !== null && month === null) month = monthFromWeek(week);
		const ahead = year === referenceYear && ref.month !== null && (week !== null ? week > ref.week : month !== null && month > ref.month);
		if (ahead) {
			if (!otherYears.length) continue;
			[year, ...otherYears] = otherYears;
		}
		return { year, month, week, patternId: p.id, otherYears };
	}
	return null;
}
export function ageYears(made, today) {
	const month = isNum(made.month) ? made.month : 7;
	const madeAt = made.year + (month - 1) / PHYSICS.monthsPerYear;
	const now = today.getFullYear() + today.getMonth() / PHYSICS.monthsPerYear;
	return Math.max(0, round(now - madeAt, 1));
}
export function adjustedLifespan(lifespan, deltasYears, minimumYears) {
	const d = deltasYears.filter(isNum).reduce((a, b) => a + b, 0);
	const f = (v) => Math.max(minimumYears, v + d);
	return { low: f(lifespan.low), typical: f(lifespan.typical), high: f(lifespan.high) };
}
export function lifeStatus(age, life, bands) {
	const usedFraction = life.typical > 0 ? age / life.typical : 1;
	const remaining = { min: Math.max(0, round(life.low - age, 1)), max: Math.max(0, round(life.high - age, 1)) };
	const status = usedFraction >= bands.redFrom ? 'bad' : usedFraction >= bands.amberFrom ? 'warn' : 'ok';
	return { usedFraction: round(usedFraction, 3), remaining, status };
}
export function ageEstimate(made, today, lifespan, deltasYears, minimumYears, bands) {
	const age = ageYears(made, today);
	const life = adjustedLifespan(lifespan, deltasYears, minimumYears);
	return { age, life, ...lifeStatus(age, life, bands) };
}
export function totalGpm(fixtures) {
	return round(fixtures.reduce((sum, f) => sum + (isNum(f.count) && isNum(f.gpm) ? f.count * f.gpm : 0), 0), 2);
}
export function temperatureRise(setpointF, inletF) {
	return Math.max(0, setpointF - inletF);
}
export function outputBtuh(gpm, riseF) {
	return gpm * PHYSICS.lbPerGallon * PHYSICS.minutesPerHour * riseF;
}
export function gasInputBtuh(outputBtuhValue, efficiency) {
	return efficiency > 0 ? outputBtuhValue / efficiency : Infinity;
}
export function electricKw(outputBtuhValue) {
	return outputBtuhValue / PHYSICS.btuPerKwh;
}
export function electricAmps(kw, volts) {
	return volts > 0 ? (kw * PHYSICS.wattsPerKw) / volts : Infinity;
}
export function referenceUnitFor(kw, units) {
	return [...units].sort((a, b) => a.kw - b.kw).find((u) => u.kw >= kw) || null;
}
export function btuhFromKw(kw) {
	return kw * PHYSICS.btuPerKwh;
}
export function riseAtGpm(outputBtuhValue, gpm) {
	return gpm > 0 ? outputBtuhValue / (gpm * PHYSICS.lbPerGallon * PHYSICS.minutesPerHour) : Infinity;
}
export function maxGpmByRise(outputBtuhValue, rises) {
	return rises.map((rise) => ({ rise, gpm: rise > 0 ? round(outputBtuhValue / (PHYSICS.lbPerGallon * PHYSICS.minutesPerHour * rise), 2) : Infinity }));
}
export function smallestAtLeast(value, items, key) {
	return [...items].sort((a, b) => a[key] - b[key]).find((i) => i[key] >= value) || null;
}
export function unitsNeeded(required, perUnit) {
	if (!(perUnit > 0)) return Infinity;
	return Math.max(1, Math.ceil(round(required / perUnit, 6)));
}
export function hotFlowGpm(fixtures, setpointF, inletF) {
	const rows = fixtures.filter((f) => isNum(f.count) && f.count > 0 && isNum(f.gpm)).map((f) => {
		const use = isNum(f.useTempF) && f.useTempF < setpointF ? f.useTempF : setpointF;
		const share = use >= setpointF ? 1 : hotShareOfMix(use, setpointF, inletF) ?? 1;
		return { count: f.count, gpm: f.gpm, useTempF: use, share, hotGpm: f.count * f.gpm * share };
	});
	return { mixedGpm: totalGpm(fixtures), hotGpm: round(rows.reduce((a, x) => a + x.hotGpm, 0), 2), rows: rows.map((x) => ({ ...x, hotGpm: round(x.hotGpm, 2) })) };
}
export function tanklessSizing(i) {
	const flow = hotFlowGpm(i.fixtures, i.setpointF, i.inletF);
	const gpm = flow.hotGpm;
	const rise = temperatureRise(i.setpointF, i.inletF);
	const output = outputBtuh(gpm, rise);
	const gasInput = gasInputBtuh(output, i.gasEfficiency);
	const kw = electricKw(output);
	const amps = electricAmps(kw, i.volts);
	const largestGas = Math.max(...i.gasSizesBtuh);
	const gasSize = smallestAtLeast(gasInput, i.gasSizesBtuh.map((btuh) => ({ btuh })), 'btuh');
	const electricUnit = referenceUnitFor(kw, i.electricUnits);
	const largestKw = Math.max(...i.electricUnits.map((u) => u.kw));
	return {
		gpm,
		mixedGpm: flow.mixedGpm,
		flowRows: flow.rows,
		rise,
		outputBtuh: round(output),
		gasInputBtuh: round(gasInput),
		gasSizeBtuh: gasSize ? gasSize.btuh : null,
		gasUnitsAtLargest: unitsNeeded(gasInput, largestGas),
		largestGasBtuh: largestGas,
		kw: round(kw, 1),
		amps: round(amps),
		electricUnit,
		electricUnitsAtLargest: unitsNeeded(kw, largestKw),
		largestKw,
	};
}
export function pointOfUseSizing(i) {
	const rise = temperatureRise(i.useTempF, i.inletF);
	const output = outputBtuh(i.gpm, rise);
	const kw = electricKw(output);
	const unit = referenceUnitFor(round(kw, 2), i.units);
	return { rise, outputBtuh: round(output), kw: round(kw, 2), unit, largestKw: Math.max(...i.units.map((u) => u.kw)) };
}
export function mainsWaterTemp(annualAvgAirF, maxMonthlyDiffF, c) {
	const avg = annualAvgAirF + c.offsetF;
	const ratio = c.ratioBase + c.ratioSlope * (annualAvgAirF - c.refTempF);
	const swing = ratio * (maxMonthlyDiffF / 2);
	return { annualAvg: round(avg, 1), coldestMonth: round(avg - swing, 1), warmestMonth: round(avg + swing, 1) };
}
export const MID_MONTH_DAYS = Object.freeze([15, 46, 74, 105, 135, 166, 196, 227, 258, 288, 319, 349]);
export const MONTH_DAYS = Object.freeze([31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]);
export function monthlyMainsTemps(annualAvgAirF, maxMonthlyDiffF, c) {
	const avg = annualAvgAirF + c.offsetF;
	const ratio = c.ratioBase + c.ratioSlope * (annualAvgAirF - c.refTempF);
	const lag = c.lagBaseDays - c.lagSlopeDaysPerF * (annualAvgAirF - c.refTempF);
	const rad = Math.PI / 180;
	return MID_MONTH_DAYS.map((day) => round(avg + ratio * (maxMonthlyDiffF / 2) * Math.sin(rad * (c.degPerDay * (day - c.dayOffset - lag) - c.phaseDeg)), 1));
}
export function peakHourDemand(activities) {
	return round(activities.reduce((sum, a) => sum + (isNum(a.count) && isNum(a.gallons) ? a.count * a.gallons : 0), 0), 1);
}
export function tankForFhr(fhrGallons, fuel, table) {
	const rows = table.filter((r) => r.fuel === fuel).sort((a, b) => a.nominalGallons - b.nominalGallons);
	if (!rows.length) return null;
	const typical = rows.find((r) => r.fhrTypical >= fhrGallons);
	if (typical) return { nominalGallons: typical.nominalGallons, row: typical, fits: 'typical' };
	const some = rows.find((r) => r.fhrHigh >= fhrGallons);
	if (some) return { nominalGallons: some.nominalGallons, row: some, fits: 'some-models' };
	const largest = rows[rows.length - 1];
	return { nominalGallons: largest.nominalGallons, row: largest, fits: 'none' };
}
export function drawPatternForFhr(fhrGallons, patterns) {
	return patterns.find((p) => fhrGallons >= p.fhrFrom && (!isNum(p.fhrBelow) || fhrGallons < p.fhrBelow)) || null;
}
export function repairOrReplace(input, rules) {
	const share = input.replacementCost > 0 ? input.repairCost / input.replacementCost : 1;
	const lifeUsed = input.expectedLife > 0 ? input.ageYears / input.expectedLife : 1;
	const old = input.expectedLife > 0 && input.ageYears >= rules.ageShare * input.expectedLife;
	const signs = (input.signs || []).filter((x) => x.when === 'always' || (x.when === 'old' && old)).map((x) => x.id);
	const extra = { share: round(share, 3), lifeUsed: round(lifeUsed, 3), oldFromYears: round(rules.ageShare * input.expectedLife, 2), signs };
	const out = (verdict, reasons) => ({ verdict, reasons, ...extra });
	if (input.tankLeaking) return out('replace', ['tank-leak']);
	if (input.flooded) return out('replace', ['flooded']);
	if (isNum(input.lifeHigh) && input.lifeHigh > 0 && input.ageYears >= input.lifeHigh) return out('replace', ['past-life']);
	let verdict;
	let reasons;
	if (share > rules.repairShareAlways) [verdict, reasons] = ['replace', ['repair-over-always-share']];
	else if (old && share > rules.repairShareWhenOld) [verdict, reasons] = ['replace', ['old', 'repair-over-old-share']];
	else if (old) [verdict, reasons] = ['borderline', ['old', 'repair-cheap']];
	else if (share > rules.repairShareWhenOld) [verdict, reasons] = ['borderline', ['within-life', 'repair-over-old-share']];
	else [verdict, reasons] = ['repair', ['within-life', 'repair-cheap']];
	if (signs.length && verdict !== 'replace') {
		verdict = verdict === 'repair' ? 'borderline' : 'replace';
		reasons = [...reasons, 'replace-sign'];
	}
	return out(verdict, reasons);
}
export function yearlyEnergyCost(gallonsPerDay, riseF, fuel, uef, prices) {
	const use = annualEnergyUse(annualHeatBtu(gallonsPerDay, riseF), fuel, uef, prices.propaneBtuPerGallon);
	return { use, ...annualCost(use, prices) };
}
export function yearlySaving(current, next) {
	return round(current.year - next.year);
}
export function tankSizing(activities, marginShare, fhrToPhdRatio, table) {
	const phd = peakHourDemand(activities);
	const fhr = Math.ceil(round(phd * fhrToPhdRatio * (1 + (isNum(marginShare) ? marginShare : 0)), 6));
	return { phd, fhr, gas: tankForFhr(fhr, 'gas', table), electric: tankForFhr(fhr, 'electric', table), heatpump: tankForFhr(fhr, 'heatpump', table) };
}
export function installedCost(unit, labor, extras, regionalMultiplier) {
	const m = isNum(regionalMultiplier) ? regionalMultiplier : 1;
	const scale = (r) => ({ low: round(r.low * m), typical: round(r.typical * m), high: round(r.high * m) });
	const items = [
		{ id: 'unit', low: unit.low, typical: unit.typical, high: unit.high },
		{ id: 'labor', ...scale(labor) },
		...extras.map((e) => ({ id: e.id, ...scale(e) })),
	];
	const sum = (k) => items.reduce((a, i) => a + i[k], 0);
	return { low: sum('low'), typical: sum('typical'), high: sum('high'), items };
}
export function gasUsdPerTherm(usdPerMcf, btuPerCf) {
	const thermsPerMcf = (btuPerCf * PHYSICS.cubicFeetPerMcf) / PHYSICS.btuPerTherm;
	return thermsPerMcf > 0 ? usdPerMcf / thermsPerMcf : Infinity;
}
export function usdPerKwh(centsPerKwh) {
	return centsPerKwh / PHYSICS.centsPerDollar;
}
export function annualHeatBtu(gallonsPerDay, riseF) {
	return gallonsPerDay * PHYSICS.daysPerYear * PHYSICS.lbPerGallon * riseF;
}
export function annualEnergyUse(heatBtu, fuel, uef, btuPerGallonPropane) {
	if (fuel === 'propane') return uef > 0 && btuPerGallonPropane > 0 ? { gallons: round(heatBtu / btuPerGallonPropane / uef, 1) } : { gallons: Infinity };
	if (!(uef > 0)) return fuel === 'gas' ? { therms: Infinity } : { kwh: Infinity };
	return fuel === 'gas'
		? { therms: round(heatBtu / PHYSICS.btuPerTherm / uef, 1) }
		: { kwh: round(heatBtu / PHYSICS.btuPerKwh / uef, 0) };
}
export function annualCost(use, prices) {
	const year = (use.kwh || 0) * (prices.usdPerKwh || 0) + (use.therms || 0) * (prices.usdPerTherm || 0) + (use.gallons || 0) * (prices.usdPerGallonPropane || 0);
	return { year: round(year, 2), month: round(year / PHYSICS.monthsPerYear, 2) };
}
export function householdGallonsPerDay(people, perPersonGallons, fallbackGallons) {
	return isNum(people) && people > 0 ? round(people * perPersonGallons) : fallbackGallons;
}
function ownershipAt(option, years) {
	const life = option.lifeYears > 0 ? option.lifeYears : Infinity;
	const replacements = Number.isFinite(life) ? Math.floor((years - 1) / life) : 0;
	const age = years - replacements * life;
	const remainingYears = Number.isFinite(life) ? Math.max(0, life - age) : 0;
	const residual = Number.isFinite(life) ? (option.installed * remainingYears) / life : 0;
	const spent = option.installed - (option.credit || 0) + option.annualOperating * years + option.installed * replacements;
	return { total: round(spent - residual), spent: round(spent), residual: round(residual), replacements, remainingYears };
}
export function costOfOwnership(option, years) {
	const byYear = [];
	let cash = option.installed - (option.credit || 0);
	for (let y = 1; y <= years; y++) {
		cash += option.annualOperating;
		if (option.lifeYears > 0 && y % option.lifeYears === 0 && y < years) cash += option.installed;
		byYear.push(round(cash));
	}
	return { ...ownershipAt(option, years), byYear };
}
export function yearlyMaintenance(m, lifeYears) {
	if (!m) return 0;
	const consumables = (m.perTimeUsd || 0) * (m.timesPerYear || 0);
	const tool = lifeYears > 0 ? (m.onceUsd || 0) / lifeYears : 0;
	const part = m.everyYears > 0 ? (m.partUsd || 0) / m.everyYears : 0;
	return round(consumables + tool + part, 2);
}
export function breakEvenYear(byYearA, byYearB) {
	const n = Math.min(byYearA.length, byYearB.length);
	for (let i = 0; i < n; i++) if (byYearB[i] <= byYearA[i]) return i + 1;
	return null;
}
export function simplePaybackYears(extraCost, yearlySavingUsd) {
	if (!isNum(extraCost) || extraCost <= 0) return 0;
	if (!isNum(yearlySavingUsd) || yearlySavingUsd <= 0) return null;
	return round(extraCost / yearlySavingUsd, 1);
}
export function netSavingOver(yearlySavingUsd, years, extraCost) {
	return round(yearlySavingUsd * years - extraCost);
}
export function expansionFactor(tempF, table) {
	const rows = [{ tempF: table.startTempF, factor: 0 }, ...table.rows].sort((a, b) => a.tempF - b.tempF);
	if (!isNum(tempF) || tempF <= rows[0].tempF) return 0;
	const last = rows[rows.length - 1];
	if (tempF >= last.tempF) return last.factor;
	const i = rows.findIndex((r) => r.tempF >= tempF);
	const a = rows[i - 1];
	const b = rows[i];
	return round(a.factor + ((tempF - a.tempF) / (b.tempF - a.tempF)) * (b.factor - a.factor), 5);
}
export function designPressureFactor(maxPsi, supplyPsi, atmosphericPsi) {
	if (!isNum(maxPsi) || !isNum(supplyPsi) || maxPsi <= supplyPsi) return null;
	return round((maxPsi + atmosphericPsi) / (maxPsi - supplyPsi), 3);
}
export function expansionTankSizing(i, d) {
	const factor = expansionFactor(i.tempF, d.expansionFactors);
	const expanded = round(i.heaterGallons * factor, 3);
	const dpf = designPressureFactor(i.maxPsi, i.supplyPsi, d.atmosphericPsi);
	if (dpf === null) return { factor, expanded, dpf, required: null, tank: null, safer: null, tooBig: false };
	const required = round(expanded * dpf, 2);
	const tanks = [...d.tanks].sort((a, b) => a.totalGallons - b.totalGallons);
	const idx = tanks.findIndex((t) => t.totalGallons >= required && t.acceptanceGallons >= expanded);
	if (idx < 0) return { factor, expanded, dpf, required, tank: null, safer: null, tooBig: true };
	const tank = tanks[idx];
	const h = isNum(d.headroomShare) ? d.headroomShare : 0;
	const tight = required > tank.totalGallons * (1 - h) || expanded > tank.acceptanceGallons * (1 - h);
	const safer = tight && tanks[idx + 1] ? tanks[idx + 1] : null;
	return { factor, expanded, dpf, required, tank, safer, tooBig: false };
}
export function hotShareOfMix(mixF, hotF, coldF) {
	if (!isNum(mixF) || !isNum(hotF) || !isNum(coldF) || hotF <= coldF) return null;
	return round(Math.min(1, Math.max(0, (mixF - coldF) / (hotF - coldF))), 4);
}
export function hotGallonsDrawn(gpm, minutes, hotShare) {
	if (!isNum(gpm) || !isNum(minutes) || !isNum(hotShare)) return null;
	return round(gpm * minutes * hotShare, 2);
}
export function elementResistanceOhms(volts, watts) {
	if (!isNum(volts) || !isNum(watts) || volts <= 0 || watts <= 0) return null;
	return round((volts * volts) / watts, 2);
}
export function extraMixedWaterShare(baseShare, hotterShare) {
	if (!isNum(baseShare) || !isNum(hotterShare) || hotterShare <= 0) return null;
	return round(baseShare / hotterShare - 1, 4);
}
export function gasCfh(btuh, btuPerCf) {
	if (!isNum(btuh) || !isNum(btuPerCf) || btuh < 0 || btuPerCf <= 0) return null;
	return round(btuh / btuPerCf, 1);
}
export function gasPipeSize(cfh, lengthFt, rows, sizes) {
	const row = [...rows].sort((a, b) => a.lengthFt - b.lengthFt).find((r) => r.lengthFt >= lengthFt);
	if (!row || !isNum(cfh)) return { size: null, rowFt: null };
	const i = row.cfh.findIndex((c) => c >= cfh);
	return { size: i >= 0 ? sizes[i] : null, rowFt: row.lengthFt };
}
export function gasMaxLengthFt(cfh, rows, sizeIndex) {
	const ok = rows.filter((r) => r.cfh[sizeIndex] >= cfh).map((r) => r.lengthFt);
	return ok.length ? Math.max(...ok) : null;
}
export function powerAtVoltage(kw, ratedVolts, actualVolts) {
	if (!isNum(kw) || !isNum(ratedVolts) || !isNum(actualVolts) || ratedVolts <= 0) return null;
	return round(kw * (actualVolts / ratedVolts) ** 2, 3);
}
export function solarWaterHeating(i, c) {
	const loadThermsDay = (i.gallonsPerDay * c.btuPerGallonF * i.riseF) / 100000;
	const areaFt2 = (loadThermsDay / c.etaSolar / i.iMaxBtuFt2Day) * 100000;
	const solarThermsYear = (areaFt2 * i.iAveBtuFt2Day * c.etaSolar * 365 * c.utilization) / 100000;
	const loadThermsYear = loadThermsDay * 365;
	return { loadThermsYear, areaFt2, solarThermsYear, solarShare: solarThermsYear / loadThermsYear, pumpKwhYear: areaFt2 * c.pumpKwhPerFt2Day * 365 };
}
export function solarYearlySaving(s, fuel, uef, prices, upkeepUsd) {
	const fuelSaved = fuel === 'electric' ? ((s.solarThermsYear * 100000) / PHYSICS.btuPerKwh / uef) * prices.usdPerKwh : (s.solarThermsYear / uef) * prices.usdPerTherm;
	return fuelSaved - s.pumpKwhYear * prices.usdPerKwh - upkeepUsd;
}
export function decodeModel(model, patterns) {
	const s = String(model || '').toUpperCase().replace(/\s+/g, '');
	if (!s) return null;
	for (const p of patterns || []) {
		const m = s.match(new RegExp(p.regex));
		if (!m) continue;
		const raw = {};
		for (const [name, spec] of Object.entries(p.fields)) {
			if (m[spec.group] !== undefined) raw[name] = m[spec.group];
		}
		return { patternId: p.id, raw };
	}
	return null;
}
export function warrantyEnd(made, years, today) {
	const month = isNum(made.month) ? made.month : 7;
	const end = { year: made.year + years, month };
	const t = referenceParts(today);
	const nowMonths = t.year * 12 + (t.month ?? 7) - 1;
	const endMonths = end.year * 12 + month - 1;
	return { ...end, yearsLeft: round((endMonths - nowMonths) / 12, 1) };
}
export function heehrRebate(costUsd, shareOfCost, capUsd) {
	if (!isNum(costUsd) || costUsd <= 0 || !isNum(shareOfCost) || shareOfCost <= 0) return 0;
	return Math.min(capUsd, costUsd * shareOfCost);
}
export function quoteBand(quote, range, farAboveShare) {
	const vsTypical = quote / range.typical - 1;
	let band;
	if (quote < range.low) band = 'below';
	else if (quote <= range.typical) band = 'lowSide';
	else if (quote <= range.high) band = 'highSide';
	else if (quote <= range.high * (1 + farAboveShare)) band = 'above';
	else band = 'farAbove';
	return { band, vsTypical };
}
export function lineBand(amount, range) {
	if (amount < range.low) return 'low';
	if (amount > range.high) return 'high';
	return 'in';
}
export function normalizeCode(s) {
	return String(s ?? '').toUpperCase().replace(/[\s\-./_]/g, '');
}
export function serialInRecall(serial, rules) {
	const s = normalizeCode(serial);
	if (!s || !rules || !rules.length) return null;
	return rules.some((r) => {
		if (r.re) return new RegExp(r.re).test(s);
		const head = s.slice(0, r.from.length);
		return head.length === r.from.length && head >= r.from && head <= r.to;
	});
}
export function serialStatus(serial, recall) {
	const inside = serialInRecall(serial, recall.serialRules);
	if (inside === null) return null;
	if (inside) return 'in';
	const s = normalizeCode(serial);
	const f = recall.serialFormat;
	if (!f) return 'unknown';
	if (s.length < f.minLength) return 'short';
	return f.shapes.some((x) => new RegExp(x.re).test(s)) ? 'out' : 'unknown';
}
export function recallCheck(input, recalls) {
	const brand = String(input.brand || '');
	const model = normalizeCode(input.model);
	const hits = [];
	const brandOnly = [];
	let serialIssue = '';
	const read = (r) => {
		const st = serialStatus(input.serial, r);
		if (st === 'short' || (st === 'unknown' && !serialIssue)) serialIssue = st;
		return st;
	};
	for (const r of recalls) {
		const listed = (r.models || []).some((m) => normalizeCode(m) === model) || (model && (r.prefixes || []).some((p) => model.startsWith(normalizeCode(p))));
		const brandHit = brand && (r.brands || []).includes(brand);
		if (model && listed) {
			const s = read(r);
			const level = s === 'out' ? 'outside' : s === 'in' || !(r.serialRules || []).length ? 'match' : 'possible';
			const reason = s === 'short' ? 'Your model is listed, but the serial you typed is too short to check.' : s === 'unknown' ? 'Your model is listed, but we could not read the serial you typed.' : s === 'out' ? 'Your model is listed, but your serial is outside the recalled range.' : s === 'in' ? 'Your model is listed and your serial is inside the recalled range.' : (r.serialRules || []).length ? 'Your model is listed; add the serial number to check the recalled range.' : 'Your model is listed in this recall.';
			hits.push({ recall: r, level, reason, serial: s });
		} else if (brandHit && r.allModels) {
			hits.push({ recall: r, level: 'match', reason: 'This recall covers every model of your brand sold in the dates below.' });
		} else if (brandHit && (r.brandWide || r.component)) {
			const st = read(r);
			const s = st === 'in' ? true : st === 'out' ? false : null;
			const y = Number(input.year);
			const yearIn = Number.isInteger(y) && y > 0 && r.builtYears ? y >= r.builtYears[0] && y <= r.builtYears[1] : null;
			if (s === false || yearIn === false || (s === null && yearIn === null)) brandOnly.push(r);
			else hits.push({ recall: r, level: 'possible', reason: r.component ? 'Your heater\'s brand and build date fit this recall of a part; check the part named below.' : s === true ? 'Your serial is inside the range of this brand-wide recall.' : 'Your heater\'s brand and year made fit this brand-wide recall.' });
		} else if (brandHit) {
			brandOnly.push(r);
		}
	}
	const rank = { match: 0, possible: 1, outside: 2 };
	hits.sort((a, b) => rank[a.level] - rank[b.level] || b.recall.date.localeCompare(a.recall.date));
	brandOnly.sort((a, b) => b.date.localeCompare(a.date));
	return { hits, brandOnly, top: hits.length ? hits[0].level : 'none', serialIssue };
}
export function addMonths(date, months) {
	const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
	const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
	d.setUTCDate(Math.min(date.getUTCDate(), last));
	return d;
}
export function maintenanceSchedule(v, cfg, asOf) {
	const fam = cfg.types[v.type]?.family;
	if (!fam || !(v.installed instanceof Date) || Number.isNaN(v.installed.getTime())) return [];
	const soon = asOf.getTime() + cfg.dueSoonDays * 86400000;
	const status = (due) => (due.getTime() < asOf.getTime() ? 'overdue' : due.getTime() <= soon ? 'soon' : 'ok');
	const rows = [];
	for (const t of cfg.tasks.filter((x) => x.family === fam)) {
		const every = v.water === 'hard' && t.hardEveryMonths ? t.hardEveryMonths : t.everyMonths;
		let due = addMonths(v.installed, t.firstMonths);
		let basis = 'install';
		const done = v.lastService instanceof Date && !Number.isNaN(v.lastService.getTime()) && t.id !== 'tpPro' ? v.lastService : null;
		if (done && done.getTime() >= v.installed.getTime()) {
			due = addMonths(done, every);
			basis = 'service';
		}
		rows.push({ id: t.id, label: t.label, everyMonths: every, due, status: status(due), basis });
	}
	const life = cfg.lifespans[v.type];
	if (life) {
		const due = addMonths(v.installed, Math.round(life[cfg.replacement.lifespanKey] * 12));
		rows.push({ id: cfg.replacement.id, label: cfg.replacement.label, everyMonths: null, due, status: status(due), basis: 'install' });
	}
	return rows.sort((a, b) => a.due - b.due);
}
export function hardnessGpg(mgL, mgLPerGpg) {
	return isNum(mgL) && mgLPerGpg > 0 ? round(mgL / mgLPerGpg, 1) : null;
}
export function hardnessClass(mgL, classes) {
	if (!isNum(mgL) || mgL < 0) return null;
	const v = Math.round(mgL);
	const i = classes.findIndex((c) => !isNum(c.maxMgL) || v <= c.maxMgL);
	return i < 0 ? null : { id: classes[i].id, label: classes[i].label, index: i };
}
export function pickHardness(county, state, minSites, userMgL = null) {
	if (isNum(userMgL) && userMgL >= 0) return { mgL: userMgL, basis: 'yours', sites: 0 };
	if (county && isNum(county.medianMgL) && county.sites >= minSites) return { mgL: county.medianMgL, basis: 'county', sites: county.sites };
	if (state && isNum(state.medianMgL)) return { mgL: state.medianMgL, basis: 'state', sites: state.sites };
	return { mgL: null, basis: 'none', sites: 0 };
}
export function hardnessAdvice(mgL, cfg) {
	const cls = hardnessClass(mgL, cfg.classes);
	const from = cfg.classes.findIndex((c) => c.id === cfg.hardScheduleFrom);
	const hard = !!cls && from >= 0 && cls.index >= from;
	return {
		cls,
		hard,
		flushMonths: hard ? cfg.flush.hardEveryMonths : cfg.flush.everyMonths,
		anodeMonths: cfg.anodeEveryMonths,
		descaleMonths: cfg.descaleEveryMonths,
		overTanklessMax: isNum(mgL) && Math.round(mgL) > cfg.tanklessMaxMgL,
	};
}
export function nearestZip(zip, zips) {
	if (!/^\d{5}$/.test(zip)) return null;
	const n = Number(zip);
	let best = null;
	for (const z of zips) {
		if (z.slice(0, 3) !== zip.slice(0, 3)) continue;
		if (best === null || Math.abs(Number(z) - n) < Math.abs(Number(best) - n) || (Math.abs(Number(z) - n) === Math.abs(Number(best) - n) && z < best)) best = z;
	}
	return best;
}
export function diagnose(answers, rules) {
	if (!answers || !Array.isArray(rules)) return null;
	for (const rule of rules) {
		const ok = Object.entries(rule.when || {}).every(([k, want]) => {
			const got = answers[k];
			if (got === undefined || got === null || got === '') return false;
			return Array.isArray(want) ? want.includes(got) : got === want;
		});
		if (ok) return rule;
	}
	return null;
}
export function elementReading(r, limits) {
	const expected = elementResistanceOhms(r?.volts, r?.watts);
	if (expected === null || !limits) return null;
	const min = round(expected * (1 - limits.tolerance), 2);
	const max = round(expected * (1 + limits.tolerance), 2);
	const has = isNum(r.ohms) && r.ohms >= 0;
	const deviation = has ? round((r.ohms - expected) / expected, 4) : null;
	let verdict;
	if (r.ground === 'reading') verdict = 'grounded';
	else if (r.open) verdict = 'open';
	else if (!has) verdict = 'none';
	else if (r.ohms >= min && r.ohms <= max) verdict = 'good';
	else if (r.ohms < min) verdict = r.ohms < limits.low ? 'short' : 'low';
	else verdict = r.ohms > limits.high ? 'broken' : 'high';
	return { expected, min, max, deviation, verdict };
}
export function rentVsBuy(i, years, horizonYears) {
	const months = years * 12;
	const last = Math.max(months, horizonYears * 12);
	const lifeMonths = i.lifeYears * 12;
	let rent = i.upfront || 0;
	let buy = i.buyPrice;
	let breakEvenMonth = null;
	let rentTotal = 0;
	let buyTotal = 0;
	for (let m = 1; m <= last; m++) {
		rent += i.monthlyRent * (1 + (i.salesTax || 0)) * (1 + (i.yearlyIncrease || 0)) ** Math.floor((m - 1) / 12);
		buy += i.upkeepPerYear / 12;
		if (m > 1 && (m - 1) % lifeMonths === 0) buy += i.buyPrice;
		if (breakEvenMonth === null && rent > buy) breakEvenMonth = m;
		if (m === months) { rentTotal = rent; buyTotal = buy; }
	}
	const replacements = Math.floor((months - 1) / lifeMonths);
	return { rentTotal: round(rentTotal), buyTotal: round(buyTotal), breakEvenMonth, replacements, remainingYears: round((lifeMonths * (replacements + 1) - months) / 12, 1) };
}
