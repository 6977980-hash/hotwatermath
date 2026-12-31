/**
 * formulas.js: the ONLY place calculator math lives (CLAUDE.md §5).
 * Used in the browser by each calculator and in Node by scripts/build-data.mjs.
 * Pure functions. Data values come in as parameters, never as constants here.
 * The only constants allowed are physical ones and unit definitions (PHASES.md Phase 1, task 3).
 * Every function is documented on /methodology and unit-tested in tests/formulas.test.mjs.
 */

/** Physical constants and unit definitions (not data). */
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

/* ---------- shared helpers ---------- */

/**
 * Low / typical (median) / high of a list of numbers, e.g. prices or first hour ratings of a sample of models.
 * @param {number[]} values
 * @returns {{low:number, typical:number, high:number, n:number}|null} null for an empty list.
 */
export function summarize(values) {
	const v = values.filter(isNum).sort((a, b) => a - b);
	if (!v.length) return null;
	const mid = Math.floor(v.length / 2);
	const median = v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
	return { low: v[0], typical: median, high: v[v.length - 1], n: v.length };
}

/* ---------- 3.1 Age calculator + serial decoder ---------- */

/** Pick the century for a two-digit year: the latest year ending in yy that is not after referenceYear. */
function yearFromTwoDigits(yy, referenceYear) {
	const base = Math.floor(referenceYear / 100) * 100;
	const y = base + yy;
	return y <= referenceYear ? y : y - 100;
}

/** Approximate month (1–12) of a production week (1–53). */
export function monthFromWeek(week) {
	return Math.min(PHYSICS.monthsPerYear, Math.floor(((week - 1) * PHYSICS.monthsPerYear) / PHYSICS.weeksPerYear) + 1);
}

/** Reference date for the decoder: a Date (year, month and week checked) or a bare year (only the year checked). */
function referenceParts(ref) {
	if (ref instanceof Date) {
		const year = ref.getFullYear();
		const dayOfYear = Math.floor((Date.UTC(year, ref.getMonth(), ref.getDate()) - Date.UTC(year, 0, 1)) / 86400000) + 1;
		return { year, month: ref.getMonth() + 1, week: Math.ceil(dayOfYear / 7) };
	}
	return { year: ref, month: null, week: null };
}

/**
 * Decode a manufacture date from a serial number using one brand's patterns (data/serial-formats.json).
 * Patterns are tried in order; the first one whose regex matches and whose decoded date is valid wins.
 * Field types: "yy" (two-digit year), "mm" (two-digit month), "ww" (two-digit week),
 * "letterYear" (letter cycle: year = anchor + index of the letter, see cycleYears), "letterMonth" (letters list, Jan first).
 * A decoded date is rejected (the next pattern is tried) when it is after the reference date or before minYear,
 * so a future two-digit year such as "28" never turns into 1928 (serial-formats.json → plausibility).
 * @param {string} serial Serial number as printed on the rating plate.
 * @param {Array<object>} patterns Patterns for that brand.
 * @param {Date|number} today Today's date (or just the current year); no decoded date may be after it.
 * @param {number} [minYear] Oldest build year accepted (data: current year − plausibility.maxAgeYears).
 * @returns {{year:number, month:(number|null), week:(number|null), patternId:string, otherYears:number[]}|null}
 */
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
		// Not after today: a later month, or a later week, of the current year is a misread.
		const ahead = year === referenceYear && ref.month !== null && (week !== null ? week > ref.week : month !== null && month > ref.month);
		if (ahead) {
			// A letter cycle whose latest year is this year but whose month is still ahead: the previous cycle is meant.
			if (!otherYears.length) continue;
			[year, ...otherYears] = otherYears;
		}
		return { year, month, week, patternId: p.id, otherYears };
	}
	return null;
}

/**
 * Age in years (one decimal) between a manufacture date and a reference date.
 * An unknown month is treated as mid-year (July), which keeps the error under six months.
 * @param {{year:number, month:(number|null)}} made
 * @param {Date} today
 * @returns {number}
 */
export function ageYears(made, today) {
	const month = isNum(made.month) ? made.month : 7;
	const madeAt = made.year + (month - 1) / PHYSICS.monthsPerYear;
	const now = today.getFullYear() + today.getMonth() / PHYSICS.monthsPerYear;
	return Math.max(0, round(now - madeAt, 1));
}

/**
 * Expected life range shifted by the sum of the selected adjustments (years, from data/lifespans.json).
 * @param {{low:number, typical:number, high:number}} lifespan For the unit type.
 * @param {number[]} deltasYears Adjustments that apply, e.g. [-1] for hard water.
 * @param {number} minimumYears Floor so a life never drops below a sane value (from data).
 * @returns {{low:number, typical:number, high:number}}
 */
export function adjustedLifespan(lifespan, deltasYears, minimumYears) {
	const d = deltasYears.filter(isNum).reduce((a, b) => a + b, 0);
	const f = (v) => Math.max(minimumYears, v + d);
	return { low: f(lifespan.low), typical: f(lifespan.typical), high: f(lifespan.high) };
}

/**
 * Share of typical life used, remaining-life range and status band.
 * @param {number} age Years.
 * @param {{low:number, typical:number, high:number}} life
 * @param {{amberFrom:number, redFrom:number}} bands Fractions of typical life, from data.
 * @returns {{usedFraction:number, remaining:{min:number,max:number}, status:'ok'|'warn'|'bad'}}
 */
export function lifeStatus(age, life, bands) {
	const usedFraction = life.typical > 0 ? age / life.typical : 1;
	const remaining = { min: Math.max(0, round(life.low - age, 1)), max: Math.max(0, round(life.high - age, 1)) };
	const status = usedFraction >= bands.redFrom ? 'bad' : usedFraction >= bands.amberFrom ? 'warn' : 'ok';
	return { usedFraction: round(usedFraction, 3), remaining, status };
}

/**
 * Full age estimate for one unit: age, adjusted life and status (combines ageYears, adjustedLifespan, lifeStatus).
 * @param {{year:number, month:(number|null)}} made Build date.
 * @param {Date} today
 * @param {{low:number, typical:number, high:number}} lifespan For the unit type (data/lifespans.json).
 * @param {number[]} deltasYears Editorial adjustments that apply (data/lifespans.json → adjustments).
 * @param {number} minimumYears
 * @param {{amberFrom:number, redFrom:number}} bands
 * @returns {{age:number, life:{low:number,typical:number,high:number}, usedFraction:number, remaining:{min:number,max:number}, status:'ok'|'warn'|'bad'}}
 */
export function ageEstimate(made, today, lifespan, deltasYears, minimumYears, bands) {
	const age = ageYears(made, today);
	const life = adjustedLifespan(lifespan, deltasYears, minimumYears);
	return { age, life, ...lifeStatus(age, life, bands) };
}

/* ---------- 3.2 Tankless size ---------- */

/**
 * Total simultaneous flow: Σ(count × gpm).
 * @param {Array<{count:number, gpm:number}>} fixtures
 * @returns {number} GPM
 */
export function totalGpm(fixtures) {
	return round(fixtures.reduce((sum, f) => sum + (isNum(f.count) && isNum(f.gpm) ? f.count * f.gpm : 0), 0), 2);
}

/**
 * Temperature rise needed: setpoint − inlet (groundwater) temperature. Never negative.
 * @param {number} setpointF
 * @param {number} inletF
 * @returns {number} °F
 */
export function temperatureRise(setpointF, inletF) {
	return Math.max(0, setpointF - inletF);
}

/**
 * Heat output needed: GPM × 8.34 lb/gal × 60 min/h × ΔT.
 * @param {number} gpm
 * @param {number} riseF
 * @returns {number} BTU/h delivered to the water
 */
export function outputBtuh(gpm, riseF) {
	return gpm * PHYSICS.lbPerGallon * PHYSICS.minutesPerHour * riseF;
}

/**
 * Gas input rating needed: output ÷ efficiency.
 * @param {number} outputBtuhValue
 * @param {number} efficiency Decimal (e.g. a UEF value from data/uef-ranges.json).
 * @returns {number} BTU/h input
 */
export function gasInputBtuh(outputBtuhValue, efficiency) {
	return efficiency > 0 ? outputBtuhValue / efficiency : Infinity;
}

/**
 * Electric power needed: output ÷ 3412 BTU per kWh.
 * @param {number} outputBtuhValue
 * @returns {number} kW
 */
export function electricKw(outputBtuhValue) {
	return outputBtuhValue / PHYSICS.btuPerKwh;
}

/**
 * Current draw at a given voltage: kW × 1000 ÷ volts.
 * @param {number} kw
 * @param {number} volts From data/electrical.json.
 * @returns {number} amps
 */
export function electricAmps(kw, volts) {
	return volts > 0 ? (kw * PHYSICS.wattsPerKw) / volts : Infinity;
}

/**
 * Smallest manufacturer reference unit (data/electrical.json) with at least the required kW.
 * @param {number} kw Required power.
 * @param {Array<{model:string, kw:number, amps:number, breakers:string}>} units
 * @returns {object|null} null when even the largest unit is too small.
 */
export function referenceUnitFor(kw, units) {
	return [...units].sort((a, b) => a.kw - b.kw).find((u) => u.kw >= kw) || null;
}

/**
 * Heat output of an electric unit: kW × 3412 BTU per kWh.
 * @param {number} kw
 * @returns {number} BTU/h
 */
export function btuhFromKw(kw) {
	return kw * PHYSICS.btuPerKwh;
}

/**
 * Largest temperature rise a unit can hold at a given flow: output ÷ (GPM × 8.34 × 60).
 * @param {number} outputBtuhValue
 * @param {number} gpm
 * @returns {number} °F
 */
export function riseAtGpm(outputBtuhValue, gpm) {
	return gpm > 0 ? outputBtuhValue / (gpm * PHYSICS.lbPerGallon * PHYSICS.minutesPerHour) : Infinity;
}

/**
 * Size chart: maximum GPM a unit can deliver at each temperature rise.
 * @param {number} outputBtuhValue Unit output (input × efficiency) or kW × 3412.
 * @param {number[]} rises List of ΔT values (°F).
 * @returns {Array<{rise:number, gpm:number}>}
 */
export function maxGpmByRise(outputBtuhValue, rises) {
	return rises.map((rise) => ({ rise, gpm: rise > 0 ? round(outputBtuhValue / (PHYSICS.lbPerGallon * PHYSICS.minutesPerHour * rise), 2) : Infinity }));
}

/**
 * Smallest item in a list whose numeric field is at least the value (e.g. the smallest gas input size that covers the need).
 * @param {number} value
 * @param {Array<object>} items
 * @param {string} key Field to compare.
 * @returns {object|null} null when even the largest item is too small.
 */
export function smallestAtLeast(value, items, key) {
	return [...items].sort((a, b) => a[key] - b[key]).find((i) => i[key] >= value) || null;
}

/**
 * Number of identical units needed to cover a requirement (at least 1).
 * @param {number} required e.g. BTU/h input or kW needed.
 * @param {number} perUnit Capacity of one unit in the same unit.
 * @returns {number}
 */
export function unitsNeeded(required, perUnit) {
	if (!(perUnit > 0)) return Infinity;
	return Math.max(1, Math.ceil(round(required / perUnit, 6)));
}

/**
 * Hot (heater) flow of a set of fixtures: each fixture's mixed flow × its hot share at its use temperature
 * (hotShareOfMix(useTempF, setpoint, inlet)). A fixture without useTempF, or one used at or above the setpoint
 * (dishwasher, clothes washer), draws its whole flow from the heater. Rinnai sizes showers this way: "Tankless set
 * temperature of 120°F, mixed shower temperature of 105°F" (data/fixture-flow-rates.json → useTempF).
 * @param {Array<{count:number, gpm:number, useTempF?:number}>} fixtures
 * @param {number} setpointF
 * @param {number} inletF
 * @returns {{mixedGpm:number, hotGpm:number, rows:Array<{count:number, gpm:number, useTempF:number, share:number, hotGpm:number}>}}
 */
export function hotFlowGpm(fixtures, setpointF, inletF) {
	const rows = fixtures.filter((f) => isNum(f.count) && f.count > 0 && isNum(f.gpm)).map((f) => {
		const use = isNum(f.useTempF) && f.useTempF < setpointF ? f.useTempF : setpointF;
		const share = use >= setpointF ? 1 : hotShareOfMix(use, setpointF, inletF) ?? 1;
		return { count: f.count, gpm: f.gpm, useTempF: use, share, hotGpm: f.count * f.gpm * share };
	});
	return { mixedGpm: totalGpm(fixtures), hotGpm: round(rows.reduce((a, x) => a + x.hotGpm, 0), 2), rows: rows.map((x) => ({ ...x, hotGpm: round(x.hotGpm, 2) })) };
}

/**
 * Tankless sizing for one household: flow, rise, output, gas input, electric kW and amps, and the reference sizes that cover it.
 * gpm is the hot flow the heater makes at the setpoint (hotFlowGpm); mixedGpm is what the fixtures deliver.
 * @param {{fixtures:Array<{count:number,gpm:number,useTempF?:number}>, setpointF:number, inletF:number, gasEfficiency:number, volts:number,
 *   gasSizesBtuh:number[], electricUnits:Array<{model:string,kw:number,amps:number,breakers:string,wire:string}>}} i
 * @returns {object}
 */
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

/**
 * Point-of-use electric tankless sizing for one fixture: the unit heats the fixture's whole flow straight to the use
 * temperature (no mixing), so kW = GPM × 8.34 × 60 × (use − inlet) ÷ 3412 (Eemax sizing guide: kW = GPM × rise ÷ 6.83),
 * then the smallest listed unit with at least that power.
 * @param {{gpm:number, useTempF:number, inletF:number, units:Array<{model:string, kw:number, volts:number, amps:number}>}} i
 * @returns {{rise:number, outputBtuh:number, kw:number, unit:object|null, largestKw:number}}
 */
export function pointOfUseSizing(i) {
	const rise = temperatureRise(i.useTempF, i.inletF);
	const output = outputBtuh(i.gpm, rise);
	const kw = electricKw(output);
	const unit = referenceUnitFor(round(kw, 2), i.units);
	return { rise, outputBtuh: round(output), kw: round(kw, 2), unit, largestKw: Math.max(...i.units.map((u) => u.kw)) };
}

/**
 * Water mains (inlet) temperature from outdoor air temperature, using the Christensen–Burch correlation
 * (Hendron et al. 2004, as documented in the EnergyPlus Engineering Reference).
 * Tmains = (Tavg + offset) + ratio × (ΔTmax / 2) × sin(...), ratio = ratioBase + ratioSlope × (Tavg − refTemp).
 * The sine swings between −1 and +1 over the year, so the coldest month is (Tavg + offset) − ratio × ΔTmax / 2.
 * @param {number} annualAvgAirF Average annual outdoor air temperature, °F.
 * @param {number} maxMonthlyDiffF Warmest minus coldest monthly average air temperature, °F.
 * @param {{offsetF:number, ratioBase:number, ratioSlope:number, refTempF:number}} c Correlation coefficients (data).
 * @returns {{annualAvg:number, coldestMonth:number, warmestMonth:number}} °F, one decimal
 */
export function mainsWaterTemp(annualAvgAirF, maxMonthlyDiffF, c) {
	const avg = annualAvgAirF + c.offsetF;
	const ratio = c.ratioBase + c.ratioSlope * (annualAvgAirF - c.refTempF);
	const swing = ratio * (maxMonthlyDiffF / 2);
	return { annualAvg: round(avg, 1), coldestMonth: round(avg - swing, 1), warmestMonth: round(avg + swing, 1) };
}

/** Julian day in the middle of each month (non-leap year), used for monthly mains temperatures. */
export const MID_MONTH_DAYS = Object.freeze([15, 46, 74, 105, 135, 166, 196, 227, 258, 288, 319, 349]);
/** Days in each month of a non-leap year (the year has 365 days in annualHeatBtu as well). */
export const MONTH_DAYS = Object.freeze([31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]);

/**
 * Month-by-month water mains (inlet) temperature with the full Christensen–Burch correlation (EnergyPlus Engineering
 * Reference): Tmains = (Tavg + offset) + ratio × (ΔTmax / 2) × sin(degPerDay × (day − dayOffset − lag) − phase),
 * lag = lagBase − lagSlope × (Tavg − refTemp) days, angles in degrees. Mains water lags the air by about a month.
 * @param {number} annualAvgAirF Average annual outdoor air temperature, °F.
 * @param {number} maxMonthlyDiffF Warmest minus coldest monthly average air temperature, °F.
 * @param {{offsetF:number, ratioBase:number, ratioSlope:number, refTempF:number, lagBaseDays:number, lagSlopeDaysPerF:number, degPerDay:number, dayOffset:number, phaseDeg:number}} c
 * @returns {number[]} 12 values, January first, °F with one decimal
 */
export function monthlyMainsTemps(annualAvgAirF, maxMonthlyDiffF, c) {
	const avg = annualAvgAirF + c.offsetF;
	const ratio = c.ratioBase + c.ratioSlope * (annualAvgAirF - c.refTempF);
	const lag = c.lagBaseDays - c.lagSlopeDaysPerF * (annualAvgAirF - c.refTempF);
	const rad = Math.PI / 180;
	return MID_MONTH_DAYS.map((day) => round(avg + ratio * (maxMonthlyDiffF / 2) * Math.sin(rad * (c.degPerDay * (day - c.dayOffset - lag) - c.phaseDeg)), 1));
}

/* ---------- 3.3 Tank size ---------- */

/**
 * Peak-hour demand: Σ(count × gallonsPerUse).
 * @param {Array<{count:number, gallons:number}>} activities From data/peak-hour-demand.json.
 * @returns {number} gallons in the busiest hour
 */
export function peakHourDemand(activities) {
	return round(activities.reduce((sum, a) => sum + (isNum(a.count) && isNum(a.gallons) ? a.count * a.gallons : 0), 0), 1);
}

/**
 * Smallest nominal tank size whose typical first hour rating meets the required FHR, for one fuel.
 * @param {number} fhrGallons Required first hour rating (≥ peak-hour demand).
 * @param {string} fuel 'gas' | 'electric' | 'heatpump'
 * @param {Array<{fuel:string, nominalGallons:number, fhrLow:number, fhrTypical:number, fhrHigh:number}>} table
 *   Built from data/fhr-to-tank-size.json (see data/computed/fhr-table.json).
 * @returns {{nominalGallons:number, row:object, fits:'typical'|'some-models'|'none'}|null} null when the fuel has no rows.
 */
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

/**
 * DOE test draw pattern a unit is rated under, from its first hour rating (10 CFR 430 Subpart B, Appendix E, Table I).
 * @param {number} fhrGallons
 * @param {Array<{id:string, fhrFrom:number, fhrBelow:(number|undefined)}>} patterns From data/hot-water-use.json.
 * @returns {object|null}
 */
export function drawPatternForFhr(fhrGallons, patterns) {
	return patterns.find((p) => fhrGallons >= p.fhrFrom && (!isNum(p.fhrBelow) || fhrGallons < p.fhrBelow)) || null;
}

/* ---------- 3.4 Repair or replace ---------- */

/**
 * Repair / replace / borderline decision with reason codes (content turns codes into sentences).
 * Order: leak or flood → replace; age at or past the high end of the life range → replace ("past-life", whatever the
 * repair costs); share rules; then each replacement sign (signs whose rule applies: "always", or "old" once the unit
 * is old) moves the verdict one step toward replace (repair → borderline → replace).
 * @param {{ageYears:number, expectedLife:number, lifeHigh?:number, repairCost:number, replacementCost:number, tankLeaking:boolean,
 *   flooded?:boolean, signs?:Array<{id:string, when:'always'|'old'}>}} input
 * @param {{ageShare:number, repairShareWhenOld:number, repairShareAlways:number}} rules Thresholds from data/decision-rules.json.
 * @returns {{verdict:'repair'|'replace'|'borderline', reasons:string[], signs:string[], share:number, lifeUsed:number, oldFromYears:number}}
 *   share = repair ÷ replacement; lifeUsed = age ÷ expected life; oldFromYears = age at which the "old" rule starts.
 */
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

/**
 * Yearly energy cost of one water heater type for a household: heat ÷ efficiency × price.
 * Composes annualHeatBtu, annualEnergyUse and annualCost.
 * @param {number} gallonsPerDay
 * @param {number} riseF
 * @param {'gas'|'electric'|'propane'} fuel
 * @param {number} uef
 * @param {{usdPerKwh?:number, usdPerTherm?:number, usdPerGallonPropane?:number, propaneBtuPerGallon?:number}} prices
 * @returns {{use:{kwh?:number, therms?:number, gallons?:number}, year:number, month:number}}
 */
export function yearlyEnergyCost(gallonsPerDay, riseF, fuel, uef, prices) {
	const use = annualEnergyUse(annualHeatBtu(gallonsPerDay, riseF), fuel, uef, prices.propaneBtuPerGallon);
	return { use, ...annualCost(use, prices) };
}

/**
 * Yearly saving of moving from one water heater to another (positive = the new one is cheaper to run).
 * @param {{year:number}} current From yearlyEnergyCost().
 * @param {{year:number}} next From yearlyEnergyCost().
 * @returns {number} USD per year, rounded to whole dollars
 */
export function yearlySaving(current, next) {
	return round(current.year - next.year);
}

/* ---------- 3.3 Tank size: recommendation for every fuel ---------- */

/**
 * Peak-hour demand, required first hour rating and the recommended tank for each fuel.
 * @param {Array<{count:number, gallons:number}>} activities
 * @param {number} marginShare 0 for none, e.g. 0.1 for +10% (optional margin).
 * @param {number} fhrToPhdRatio Minimum FHR ÷ peak-hour demand (1.0 per AHRI/PNNL).
 * @param {Array<object>} table Rows of data/computed/fhr-table.json.
 * @returns {{phd:number, fhr:number, gas:object|null, electric:object|null, heatpump:object|null}}
 */
export function tankSizing(activities, marginShare, fhrToPhdRatio, table) {
	const phd = peakHourDemand(activities);
	const fhr = Math.ceil(round(phd * fhrToPhdRatio * (1 + (isNum(marginShare) ? marginShare : 0)), 6));
	return { phd, fhr, gas: tankForFhr(fhr, 'gas', table), electric: tankForFhr(fhr, 'electric', table), heatpump: tankForFhr(fhr, 'heatpump', table) };
}

/* ---------- 3.5 Installed cost ---------- */

/**
 * Installed cost range: unit + (labor + extras) × regional multiplier.
 * The multiplier applies to labor and extras only, because equipment is priced nationally
 * (see docs/DECISIONS.md, 2026-11-12, Phase 1).
 * @param {{low:number,typical:number,high:number}} unit
 * @param {{low:number,typical:number,high:number}} labor
 * @param {Array<{id:string, low:number,typical:number,high:number}>} extras
 * @param {number} regionalMultiplier From data/regional-cost-index.json (1.00 = national).
 * @returns {{low:number,typical:number,high:number, items:Array<object>}}
 */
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

/* ---------- 3.7 Operating cost ---------- */

/**
 * Natural gas price per therm from EIA's price per thousand cubic feet and the gas heat content.
 * therms per Mcf = btuPerCf × 1,000 ÷ 100,000.
 * @param {number} usdPerMcf
 * @param {number} btuPerCf Heat content of delivered gas, BTU per cubic foot (EIA).
 * @returns {number} USD per therm
 */
export function gasUsdPerTherm(usdPerMcf, btuPerCf) {
	const thermsPerMcf = (btuPerCf * PHYSICS.cubicFeetPerMcf) / PHYSICS.btuPerTherm;
	return thermsPerMcf > 0 ? usdPerMcf / thermsPerMcf : Infinity;
}

/**
 * Electricity price per kWh from EIA's cents per kWh.
 * @param {number} centsPerKwh
 * @returns {number} USD per kWh
 */
export function usdPerKwh(centsPerKwh) {
	return centsPerKwh / PHYSICS.centsPerDollar;
}

/**
 * Yearly energy to heat water: gal/day × 365 × 8.34 × ΔT.
 * @param {number} gallonsPerDay
 * @param {number} riseF
 * @returns {number} BTU per year delivered to the water
 */
export function annualHeatBtu(gallonsPerDay, riseF) {
	return gallonsPerDay * PHYSICS.daysPerYear * PHYSICS.lbPerGallon * riseF;
}

/**
 * Energy bought per year for one water heater type: heat ÷ 3412 ÷ UEF (kWh), heat ÷ 100,000 ÷ UEF (therms), or
 * heat ÷ BTU per gallon ÷ UEF (propane gallons; EIA: 1 gallon of propane = 91,452 BTU, data/energy-prices.json).
 * @param {number} heatBtu From annualHeatBtu().
 * @param {'electric'|'gas'|'propane'} fuel
 * @param {number} uef Uniform Energy Factor for the type, from data/uef-ranges.json.
 * @param {number} [btuPerGallonPropane] Needed for propane.
 * @returns {{kwh?:number, therms?:number, gallons?:number}}
 */
export function annualEnergyUse(heatBtu, fuel, uef, btuPerGallonPropane) {
	if (fuel === 'propane') return uef > 0 && btuPerGallonPropane > 0 ? { gallons: round(heatBtu / btuPerGallonPropane / uef, 1) } : { gallons: Infinity };
	if (!(uef > 0)) return fuel === 'gas' ? { therms: Infinity } : { kwh: Infinity };
	return fuel === 'gas'
		? { therms: round(heatBtu / PHYSICS.btuPerTherm / uef, 1) }
		: { kwh: round(heatBtu / PHYSICS.btuPerKwh / uef, 0) };
}

/**
 * Yearly and monthly cost from energy use and price.
 * @param {{kwh?:number, therms?:number, gallons?:number}} use
 * @param {{usdPerKwh?:number, usdPerTherm?:number, usdPerGallonPropane?:number}} prices From data/computed/energy-prices.json or user input.
 * @returns {{year:number, month:number}}
 */
export function annualCost(use, prices) {
	const year = (use.kwh || 0) * (prices.usdPerKwh || 0) + (use.therms || 0) * (prices.usdPerTherm || 0) + (use.gallons || 0) * (prices.usdPerGallonPropane || 0);
	return { year: round(year, 2), month: round(year / PHYSICS.monthsPerYear, 2) };
}

/**
 * Daily hot water use for a household: people × gallons per person, rounded to whole gallons.
 * @param {number} people Household size; anything not above 0 means "not given".
 * @param {number} perPersonGallons Gallons a day per person (data/hot-water-use.json).
 * @param {number} fallbackGallons Used when no household size is given (DOE typical day).
 * @returns {number} gallons per day
 */
export function householdGallonsPerDay(people, perPersonGallons, fallbackGallons) {
	return isNum(people) && people > 0 ? round(people * perPersonGallons) : fallbackGallons;
}

/* ---------- 3.6 Tankless vs tank, cost of ownership ---------- */

/**
 * Net cost of ownership if the horizon ends after `years`: installed cost − credit, plus operating cost (energy +
 * maintenance) every year, plus a full installed cost each time the unit reaches its life before the horizon ends,
 * minus the residual value of the unit still in service: installed × remaining life ÷ life (straight line).
 * Without the residual credit a replacement bought in the last years would count in full although most of its life
 * is still ahead (audit F-03).
 * @param {{installed:number, annualOperating:number, lifeYears:number, credit:number}} option
 * @param {number} years
 * @returns {{total:number, spent:number, residual:number, replacements:number, remainingYears:number}}
 */
function ownershipAt(option, years) {
	const life = option.lifeYears > 0 ? option.lifeYears : Infinity;
	const replacements = Number.isFinite(life) ? Math.floor((years - 1) / life) : 0;
	const age = years - replacements * life;
	const remainingYears = Number.isFinite(life) ? Math.max(0, life - age) : 0;
	const residual = Number.isFinite(life) ? (option.installed * remainingYears) / life : 0;
	const spent = option.installed - (option.credit || 0) + option.annualOperating * years + option.installed * replacements;
	return { total: round(spent - residual), spent: round(spent), residual: round(residual), replacements, remainingYears };
}

/**
 * Total cost of ownership over a horizon (see ownershipAt), plus the cash spent year by year.
 * @param {{installed:number, annualOperating:number, lifeYears:number, credit:number}} option
 * @param {number} years Horizon (default from data).
 * @returns {{total:number, spent:number, residual:number, remainingYears:number, byYear:number[], replacements:number}}
 *   total = net of the residual value; byYear[i] = cash spent by the end of year i + 1 (replacements when they are bought).
 */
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

/**
 * Yearly maintenance cost of a type from sourced inputs: consumables each time × times a year, plus a tool or part
 * bought once and spread over the unit's life, or a part replaced every N years.
 * @param {{perTimeUsd?:number, timesPerYear?:number, onceUsd?:number, everyYears?:number, partUsd?:number}} m
 * @param {number} lifeYears Spreads onceUsd.
 * @returns {number} USD a year, two decimals
 */
export function yearlyMaintenance(m, lifeYears) {
	if (!m) return 0;
	const consumables = (m.perTimeUsd || 0) * (m.timesPerYear || 0);
	const tool = lifeYears > 0 ? (m.onceUsd || 0) / lifeYears : 0;
	const part = m.everyYears > 0 ? (m.partUsd || 0) / m.everyYears : 0;
	return round(consumables + tool + part, 2);
}

/**
 * First year in which option B's cumulative cost is at or below option A's.
 * @param {number[]} byYearA
 * @param {number[]} byYearB
 * @returns {number|null} Year number (1-based), or null when B never breaks even within the horizon.
 */
export function breakEvenYear(byYearA, byYearB) {
	const n = Math.min(byYearA.length, byYearB.length);
	for (let i = 0; i < n; i++) if (byYearB[i] <= byYearA[i]) return i + 1;
	return null;
}

/* ---------- Phase 6: heat pump payback (STRATEGY §3.8) ---------- */

/**
 * Simple payback: years for a yearly saving to repay an extra up-front cost.
 * @param {number} extraCost USD more than the alternative (after any rebate). 0 or less → pays back at once.
 * @param {number} yearlySavingUsd USD saved a year (positive = the new option is cheaper to run).
 * @returns {number|null} Years (one decimal), 0 when there is no extra cost, null when it never pays back.
 */
export function simplePaybackYears(extraCost, yearlySavingUsd) {
	if (!isNum(extraCost) || extraCost <= 0) return 0;
	if (!isNum(yearlySavingUsd) || yearlySavingUsd <= 0) return null;
	return round(extraCost / yearlySavingUsd, 1);
}

/**
 * Net saving over a number of years: yearly saving × years − extra up-front cost (no discounting).
 * @param {number} yearlySavingUsd
 * @param {number} years
 * @param {number} extraCost
 * @returns {number} USD, rounded
 */
export function netSavingOver(yearlySavingUsd, years, extraCost) {
	return round(yearlySavingUsd * years - extraCost);
}

/* ---------- Phase 6: thermal expansion tank (STRATEGY §3.8, page 16) ---------- */

/**
 * Share of a tank's water volume that it gains when heated from the table's start temperature to tempF.
 * Linear interpolation between table rows; below the first row it interpolates from 0 at the start temperature,
 * above the last row it uses the last row (no extrapolation).
 * @param {number} tempF Tank setting, °F.
 * @param {{startTempF:number, rows:Array<{tempF:number, factor:number}>}} table data/expansion-tanks.json → expansionFactors
 * @returns {number} e.g. 0.01 for 1.0%
 */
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

/**
 * Design pressure factor (Boyle's law for a precharged tank): (Pmax + atm) ÷ (Pmax − Psupply), gauge pressures.
 * @param {number} maxPsi Highest pressure allowed (e.g. the relief valve setting), psig.
 * @param {number} supplyPsi Static supply pressure (= tank precharge), psig.
 * @param {number} atmosphericPsi Atmospheric pressure, psi (data).
 * @returns {number|null} null when the maximum is not above the supply pressure.
 */
export function designPressureFactor(maxPsi, supplyPsi, atmosphericPsi) {
	if (!isNum(maxPsi) || !isNum(supplyPsi) || maxPsi <= supplyPsi) return null;
	return round((maxPsi + atmosphericPsi) / (maxPsi - supplyPsi), 3);
}

/**
 * Thermal expansion tank size for a storage water heater.
 * expanded = heater gallons × expansion factor; required = expanded × DPF; the smallest tank whose total volume
 * ≥ required and whose acceptance volume ≥ expanded. When either figure is within headroomShare of that tank's
 * limit, the next tank is returned as a safer pick.
 * @param {{heaterGallons:number, tempF:number, supplyPsi:number, maxPsi:number}} i
 * @param {{expansionFactors:object, atmosphericPsi:number, tanks:Array<{id:string,totalGallons:number,acceptanceGallons:number}>, headroomShare:number}} d
 * @returns {{factor:number, expanded:number, dpf:number|null, required:number|null, tank:object|null, safer:object|null, tooBig:boolean}}
 */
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

/* ---------- Phase 6b batch 2: hot water runs out fast ---------- */

/**
 * Share of hot water in a mix at the tap (energy balance, no losses): (mix − cold) ÷ (hot − cold), clamped to 0–1.
 * Example: 105 °F shower, 120 °F tank, 50 °F inlet → 55 ÷ 70 = 0.786 (79% hot).
 * @param {number} mixF Temperature at the tap, °F.
 * @param {number} hotF Tank (hot supply) temperature, °F.
 * @param {number} coldF Incoming cold water temperature, °F.
 * @returns {number|null} 0–1, or null when the hot supply is not above the cold.
 */
export function hotShareOfMix(mixF, hotF, coldF) {
	if (!isNum(mixF) || !isNum(hotF) || !isNum(coldF) || hotF <= coldF) return null;
	return round(Math.min(1, Math.max(0, (mixF - coldF) / (hotF - coldF))), 4);
}

/**
 * Gallons of tank (hot) water a fixture draws: mixed flow × minutes × hot share.
 * @param {number} gpm Mixed flow at the fixture, gallons per minute.
 * @param {number} minutes Length of use.
 * @param {number|null} hotShare From hotShareOfMix.
 * @returns {number|null}
 */
export function hotGallonsDrawn(gpm, minutes, hotShare) {
	if (!isNum(gpm) || !isNum(minutes) || !isNum(hotShare)) return null;
	return round(gpm * minutes * hotShare, 2);
}

/**
 * Cold resistance of a resistive heating element from its rating: R = V² ÷ W (Ohm's law, P = V² ÷ R).
 * A good element reads close to this; a reading near zero means a short, no reading means it is open (burned out).
 * @param {number} volts Rated voltage on the element and the heater's data plate.
 * @param {number} watts Rated wattage.
 * @returns {number|null} Ohms, or null for bad input.
 */
export function elementResistanceOhms(volts, watts) {
	if (!isNum(volts) || !isNum(watts) || volts <= 0 || watts <= 0) return null;
	return round((volts * volts) / watts, 2);
}

/**
 * How much more mixed water a tank delivers at a hotter setting, for the same mixed temperature:
 * the tank share falls, so each tank gallon stretches further. Extra = share(base) ÷ share(hotter) − 1.
 * @param {number|null} baseShare hotShareOfMix at the base setting.
 * @param {number|null} hotterShare hotShareOfMix at the hotter setting.
 * @returns {number|null} 0.25 = 25% more mixed water.
 */
export function extraMixedWaterShare(baseShare, hotterShare) {
	if (!isNum(baseShare) || !isNum(hotterShare) || hotterShare <= 0) return null;
	return round(baseShare / hotterShare - 1, 4);
}

/**
 * Gas flow an appliance needs, in cubic feet per hour: input BTU/h ÷ heating value (BTU per cubic foot).
 * Fuel gas code tables are in cubic feet per hour; Rinnai's table uses 1,000 BTU per cubic foot of natural gas.
 * @param {number} btuh Appliance input rating from its rating plate.
 * @param {number} btuPerCf Heating value of the gas.
 * @returns {number|null}
 */
export function gasCfh(btuh, btuPerCf) {
	if (!isNum(btuh) || !isNum(btuPerCf) || btuh < 0 || btuPerCf <= 0) return null;
	return round(btuh / btuPerCf, 1);
}

/**
 * Pipe-size lookup in a fuel gas code capacity table. Lengths are rounded UP to the next row (a run of 52 ft is read
 * in the 60 ft row, as in Rinnai TB-111), then the smallest size whose capacity covers the flow is chosen.
 * @param {number} cfh Flow needed (cubic feet per hour).
 * @param {number} lengthFt Equivalent length of the run from the meter.
 * @param {Array<{lengthFt:number, cfh:number[]}>} rows Capacity rows, one value per size.
 * @param {string[]} sizes Nominal size labels in the same order as cfh[].
 * @returns {{size:string|null, rowFt:number|null}} size null = larger than the sizes given; rowFt null = run longer than the table.
 */
export function gasPipeSize(cfh, lengthFt, rows, sizes) {
	const row = [...rows].sort((a, b) => a.lengthFt - b.lengthFt).find((r) => r.lengthFt >= lengthFt);
	if (!row || !isNum(cfh)) return { size: null, rowFt: null };
	const i = row.cfh.findIndex((c) => c >= cfh);
	return { size: i >= 0 ? sizes[i] : null, rowFt: row.lengthFt };
}

/**
 * Longest table length at which one pipe size still carries the flow (the reverse lookup that manufacturers
 * publish as "maximum equivalent length").
 * @param {number} cfh
 * @param {Array<{lengthFt:number, cfh:number[]}>} rows
 * @param {number} sizeIndex Column of the size in cfh[].
 * @returns {number|null} feet, or null when even the shortest row is too small.
 */
export function gasMaxLengthFt(cfh, rows, sizeIndex) {
	const ok = rows.filter((r) => r.cfh[sizeIndex] >= cfh).map((r) => r.lengthFt);
	return ok.length ? Math.max(...ok) : null;
}

/**
 * Power of a resistive heater on a lower voltage: P = P_rated × (V ÷ V_rated)², because resistance stays the same.
 * A 240 V tankless unit on 208 V gives about 75% of its power (Rheem: "25% reduced temperature output").
 * @param {number} kw Rated power.
 * @param {number} ratedVolts
 * @param {number} actualVolts
 * @returns {number|null}
 */
export function powerAtVoltage(kw, ratedVolts, actualVolts) {
	if (!isNum(kw) || !isNum(ratedVolts) || !isNum(actualVolts) || ratedVolts <= 0) return null;
	return round(kw * (actualVolts / ratedVolts) ** 2, 3);
}

/**
 * Solar water heater for one household, with the equations of DOE FEMP's solar hot water calculator
 * (Scenario 1: the collector covers the whole load on the sunniest day).
 * Load (therms/day) = gal/day × 8.33 × ΔT ÷ 100,000; area (ft²) = load ÷ η_solar ÷ I_max × 100,000;
 * solar heat (therms/yr) = area × I_ave × η_solar × 365 × utilization ÷ 100,000; pump (kWh/yr) = area × 0.001 × 365.
 * @param {{ gallonsPerDay:number, riseF:number, iMaxBtuFt2Day:number, iAveBtuFt2Day:number }} i
 * @param {{ etaSolar:number, utilization:number, btuPerGallonF:number, pumpKwhPerFt2Day:number }} c FEMP defaults
 * @returns {{ loadThermsYear:number, areaFt2:number, solarThermsYear:number, solarShare:number, pumpKwhYear:number }}
 */
export function solarWaterHeating(i, c) {
	const loadThermsDay = (i.gallonsPerDay * c.btuPerGallonF * i.riseF) / 100000;
	const areaFt2 = (loadThermsDay / c.etaSolar / i.iMaxBtuFt2Day) * 100000;
	const solarThermsYear = (areaFt2 * i.iAveBtuFt2Day * c.etaSolar * 365 * c.utilization) / 100000;
	const loadThermsYear = loadThermsDay * 365;
	return { loadThermsYear, areaFt2, solarThermsYear, solarShare: solarThermsYear / loadThermsYear, pumpKwhYear: areaFt2 * c.pumpKwhPerFt2Day * 365 };
}

/**
 * Yearly saving of a solar system over its backup alone: the fuel the backup no longer burns
 * (solar heat ÷ backup UEF), minus the pump's electricity and FEMP's yearly upkeep share of the system cost.
 * @param {{ solarThermsYear:number, pumpKwhYear:number }} s Output of solarWaterHeating()
 * @param {'electric'|'gas'} fuel Backup fuel
 * @param {number} uef Backup efficiency
 * @param {{ usdPerKwh:number, usdPerTherm:number }} prices
 * @param {number} upkeepUsd Yearly upkeep (FEMP: 0.5% of the installed cost)
 */
export function solarYearlySaving(s, fuel, uef, prices, upkeepUsd) {
	const fuelSaved = fuel === 'electric' ? ((s.solarThermsYear * 100000) / PHYSICS.btuPerKwh / uef) * prices.usdPerKwh : (s.solarThermsYear / uef) * prices.usdPerTherm;
	return fuelSaved - s.pumpKwhYear * prices.usdPerKwh - upkeepUsd;
}

/* ---------- model number lookup, rebate finder, quote checker (2026-11-20) ---------- */

/**
 * Decode a water heater model number with one brand's patterns (data/model-formats.json). Only the segments a
 * pattern names are returned; the rest of the label is read by the visitor.
 * @param {string} model e.g. 'XG50T06EC38U1'
 * @param {Array<{id:string, regex:string, fields:object}>} patterns
 * @returns {null|{patternId:string, raw:Object<string,string>}} raw = the matched code of each field
 */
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

/**
 * The month a warranty of N years ends, counted from a build date (month unknown → mid-year, as ageYears does),
 * and the years left from today (negative once it has ended).
 * Worked example: built June 2021 + 6 years → June 2027; on 2026-11-20 that is 0.6 years left.
 * @param {{year:number, month:(number|null)}} made
 * @param {number} years
 * @param {Date} today
 * @returns {{year:number, month:number, yearsLeft:number}}
 */
export function warrantyEnd(made, years, today) {
	const month = isNum(made.month) ? made.month : 7;
	const end = { year: made.year + years, month };
	const t = referenceParts(today);
	const nowMonths = t.year * 12 + (t.month ?? 7) - 1;
	const endMonths = end.year * 12 + month - 1;
	return { ...end, yearsLeft: round((endMonths - nowMonths) / 12, 1) };
}

/**
 * HEEHR rebate for a heat pump water heater: the share of cost the income band allows, capped at the federal
 * maximum (ENERGY STAR: up to 100% of cost below 80% AMI, at most 50% for 80-150% AMI, $1,750 cap).
 * Worked example: $3,000 project, 80-150% AMI → min(1,750, 3,000 × 0.5) = $1,500.
 * @param {number} costUsd
 * @param {number} shareOfCost 1, 0.5 or 0
 * @param {number} capUsd
 * @returns {number}
 */
export function heehrRebate(costUsd, shareOfCost, capUsd) {
	if (!isNum(costUsd) || costUsd <= 0 || !isNum(shareOfCost) || shareOfCost <= 0) return 0;
	return Math.min(capUsd, costUsd * shareOfCost);
}

/**
 * Where a quote falls against a low / typical / high estimate.
 * below < low ≤ lowSide ≤ typical < highSide ≤ high < above ≤ high × (1 + farAboveShare) < farAbove.
 * vsTypical = quote ÷ typical − 1 (e.g. 0.12 = 12% above typical).
 * @param {number} quote
 * @param {{low:number, typical:number, high:number}} range
 * @param {number} farAboveShare
 * @returns {{band:string, vsTypical:number}}
 */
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

/**
 * One quote line against its low-high range: 'low', 'in' or 'high'.
 * @param {number} amount
 * @param {{low:number, high:number}} range
 */
export function lineBand(amount, range) {
	if (amount < range.low) return 'low';
	if (amount > range.high) return 'high';
	return 'in';
}

/* ---------- 2026-11-21: recall lookup, maintenance schedule ---------- */

/** Model or serial as compared: upper case, no spaces, dashes, dots or slashes ("fcg-75 300" → "FCG75300"). */
export function normalizeCode(s) {
	return String(s ?? '').toUpperCase().replace(/[\s\-./_]/g, '');
}

/**
 * Does a serial fall inside one recall's serial rules? Rules are { re } (a regular expression on the normalized
 * serial) or { from, to } (the serial's first from.length characters, compared as text, between from and to).
 * @returns {boolean|null} true = inside a rule, false = outside all, null = no rules or no serial (cannot tell).
 */
export function serialInRecall(serial, rules) {
	const s = normalizeCode(serial);
	if (!s || !rules || !rules.length) return null;
	return rules.some((r) => {
		if (r.re) return new RegExp(r.re).test(s);
		const head = s.slice(0, r.from.length);
		return head.length === r.from.length && head >= r.from && head <= r.to;
	});
}

/**
 * Read a serial for one recall: 'in' (inside a serial rule), 'out' (a readable serial of that maker, outside every
 * rule), 'short' (too short to hold the date code), 'unknown' (not a serial layout we know for that recall, or the
 * recall has no sourced layout) or null (no rules, or no serial typed). Only 'out' may be shown as outside the range.
 * @param {string} serial
 * @param {{serialRules?:Array, serialFormat?:{minLength:number, shapes:Array<{re:string}>}}} recall
 */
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

/**
 * Check a brand, model and serial against the recall list (data/recalls.json).
 * Each hit: { recall, level, reason } with level 'match' (model listed and serial inside the range or no range to
 * test), 'possible' (model listed but serial not given, incomplete or not recognized; or a brand-wide or component recall for the
 * brand) or 'outside' (model listed, serial outside every range). Recalls of the brand that do not list the model
 * come back in `brandOnly`. Nothing here says a heater is safe: no hit only means no match in this list.
 * allModels recalls match on the brand alone. Brand-wide and component recalls are 'possible' only when the serial is
 * inside their range or input.year (year made) is inside r.builtYears; otherwise they are listed in `brandOnly`. A
 * serial we cannot read counts as no serial there. serialIssue ('short' | 'unknown' | '') says a typed serial could
 * not be read for at least one recall that has serial ranges; each hit carries its own `serial` status.
 * @param {{brand?:string, model?:string, serial?:string, year?:number|null}} input
 * @param {Array<object>} recalls
 */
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
			// A recall that names no single model: flag it only on evidence (serial inside its range, or year made
			// inside its years); otherwise list it as a same-brand recall to check.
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

/** Add whole months to a date (UTC), keeping the day where the month has it. */
export function addMonths(date, months) {
	const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
	const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
	d.setUTCDate(Math.min(date.getUTCDate(), last));
	return d;
}

/**
 * Maintenance schedule from data/maintenance.json: for each task of the heater's family, the first date it is due
 * on or after the last time it was done (or the install date). Interval: hardEveryMonths on hard water, else
 * everyMonths; the first service comes firstMonths after install. A task whose due date is before asOf is overdue;
 * within dueSoonDays it is due soon. The replacement note is due when age reaches lifespans[type][lifespanKey].
 * @param {{type:string, installed:Date, water?:string, lastService?:Date|null}} v
 * @param {{types:object, tasks:Array, replacement:object, dueSoonDays:number, lifespans:object}} cfg
 * @param {Date} asOf
 * @returns {Array<{id:string, label:string, everyMonths:number|null, due:Date, status:'overdue'|'soon'|'ok', basis:'install'|'service'}>}
 */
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

/* ---------- 2026-12-05: ZIP water map (water hardness + incoming water temperature) ---------- */

/**
 * Hardness in grains per US gallon from mg/L as CaCO3 (NIST SP 811: 1 gr/gal = 17.118 06 mg/L).
 * @param {number} mgL
 * @param {number} mgLPerGpg From data/water-hardness.json.
 * @returns {number|null} gpg with one decimal
 */
export function hardnessGpg(mgL, mgLPerGpg) {
	return isNum(mgL) && mgLPerGpg > 0 ? round(mgL / mgLPerGpg, 1) : null;
}

/**
 * USGS hardness class: the first class whose maxMgL is at least the value (the last class has no maxMgL = no limit).
 * USGS bands are whole numbers (0–60, 61–120 ...), so a value is compared after rounding to a whole mg/L.
 * @param {number} mgL
 * @param {Array<{id:string, label:string, maxMgL?:number}>} classes
 * @returns {{id:string, label:string, index:number}|null}
 */
export function hardnessClass(mgL, classes) {
	if (!isNum(mgL) || mgL < 0) return null;
	const v = Math.round(mgL);
	const i = classes.findIndex((c) => !isNum(c.maxMgL) || v <= c.maxMgL);
	return i < 0 ? null : { id: classes[i].id, label: classes[i].label, index: i };
}

/**
 * Pick the hardness to show for a county: its own median of site medians when at least minSites USGS sites were
 * sampled there, else the state's median (basis 'state'). A value the user typed always wins (basis 'yours').
 * @param {{medianMgL:number, sites:number}|null} county
 * @param {{medianMgL:number, sites:number}|null} state
 * @param {number} minSites
 * @param {number|null} [userMgL]
 * @returns {{mgL:number|null, basis:'yours'|'county'|'state'|'none', sites:number}}
 */
export function pickHardness(county, state, minSites, userMgL = null) {
	if (isNum(userMgL) && userMgL >= 0) return { mgL: userMgL, basis: 'yours', sites: 0 };
	if (county && isNum(county.medianMgL) && county.sites >= minSites) return { mgL: county.medianMgL, basis: 'county', sites: county.sites };
	if (state && isNum(state.medianMgL)) return { mgL: state.medianMgL, basis: 'state', sites: state.sites };
	return { mgL: null, basis: 'none', sites: 0 };
}

/**
 * What hardness means for the water heater: tank flush interval (hard-water interval from the hardScheduleFrom class
 * up), anode check interval, tankless descale interval, and whether the hardness is above the tankless makers'
 * maximum (Rinnai and Rheem: up to 200 mg/L).
 * @param {number} mgL
 * @param {{classes:Array, hardScheduleFrom:string, tanklessMaxMgL:number, flush:{everyMonths:number, hardEveryMonths:number}, anodeEveryMonths:number, descaleEveryMonths:number}} cfg
 * @returns {{cls:object|null, hard:boolean, flushMonths:number, anodeMonths:number, descaleMonths:number, overTanklessMax:boolean}}
 */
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

/**
 * Nearest ZIP code in a sorted list that shares the first three digits (the USPS sectional center), for a ZIP with no
 * Census ZIP Code Tabulation Area (PO-box-only and new ZIPs). Ties go to the lower ZIP.
 * @param {string} zip Five digits.
 * @param {string[]} zips Known five-digit ZIPs.
 * @returns {string|null}
 */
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

/**
 * Symptom diagnoser (relief valve leak diagnoser, reset trip checker, 2026-12-22): the first rule whose every
 * condition matches wins. rule.when = { questionId: value | [values] }; a question left unanswered never matches.
 * Rules are data (data/diagnosers.json); this only picks one, so the order in the data file is the priority.
 * @param {object} answers { questionId: value }
 * @param {Array<{id:string, when?:object}>} rules
 * @returns {object|null} the matching rule
 */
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

/**
 * Heating element meter reading (element ohm checker, 2026-12-22). Expected cold resistance = volts² ÷ watts
 * (elementResistanceOhms). Bradford White's service manual passes a reading within ± tolerance of that value
 * (6%); A. O. Smith's manual checks a wider 5–25 ohm band. A reading between the two is "borderline".
 * @param {{volts:number, watts:number, ohms:(number|null), open?:boolean, ground?:('none'|'reading'|'untested')}} r
 * @param {{tolerance:number, low:number, high:number}} limits
 * @returns {{expected:number, min:number, max:number, deviation:(number|null), verdict:string}|null}
 *   verdict: grounded | open | short | low | good | high | broken | none (no reading entered)
 */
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

/* ---------- 2026-12-31: rent or buy a water heater ---------- */

/**
 * Cash paid month by month for a rented and a bought water heater, and the first month in which the rent paid so far
 * is more than the purchase has cost so far. Rent month n = monthlyRent × (1 + salesTax) × (1 + yearlyIncrease)^(whole
 * years passed). Buying = price up front + upkeep every month + the price again each time the heater reaches its
 * typical life (the last month never buys a new one). No discounting; energy use is the same either way.
 * @param {{monthlyRent:number, upfront?:number, yearlyIncrease?:number, salesTax?:number, buyPrice:number, upkeepPerYear:number, lifeYears:number}} i shares as fractions
 * @param {number} years How long you need the heater.
 * @param {number} horizonYears How far to look for the break-even month.
 * @returns {{rentTotal:number, buyTotal:number, breakEvenMonth:number|null, replacements:number, remainingYears:number}}
 */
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
