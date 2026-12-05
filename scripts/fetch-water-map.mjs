/**
 * Writes the data behind /water-hardness-by-zip-code/ (the ZIP water map):
 *
 *   data/water-map.json   one record per county (50 states + DC):
 *                         - hardness: USGS measured hardness (NWIS parameter 00900, mg/L as CaCO3) of groundwater and
 *                           surface water sampled in the county since 2000, read from the Water Quality Portal
 *                           (USGS, EPA and the National Water Quality Monitoring Council). Median of site medians, so
 *                           one heavily sampled site cannot outweigh many sites sampled once.
 *                         - air: NOAA nClimDiv county average air temperature, 1991–2020 monthly normals (annual mean and
 *                           warmest minus coldest month), the inputs of the mains water temperature correlation that
 *                           formulas.mainsWaterTemp already uses for the state values.
 *   data/zip-county.json  every 2020 Census ZIP Code Tabulation Area (ZCTA) of the 50 states + DC, mapped to the county
 *                         that holds the largest share of its land area (Census 2020 ZCTA-to-county relationship file).
 *
 * Usage: npm run fetch:water-map   (behind a proxy: NODE_USE_ENV_PROXY=1). Raw downloads are cached in
 * $WATER_MAP_CACHE (default /tmp/hwm-water-map) so a rerun does not download 51 states again; delete it to refresh.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { STATES } from './lib/states.mjs';
import { summarize } from '../assets/js/formulas.js';
const median = (v) => summarize(v).typical;

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = process.env.WATER_MAP_CACHE || '/tmp/hwm-water-map';
mkdirSync(CACHE, { recursive: true });
const UA = 'HotWaterMath-data/1.0 (+https://hotwatermath.com/methodology/)';
const today = new Date().toISOString().slice(0, 10);
const START = '01-01-2000';
const NORMALS = [1991, 2020];

const CLIMDIV_DIR = 'https://www.ncei.noaa.gov/pub/data/cirs/climdiv/';
const ZCTA_REL = 'https://www2.census.gov/geo/docs/maps-data/data/rel2020/zcta520/tab20_zcta520_county20_natl.txt';
const WQP = 'https://www.waterqualitydata.us/data';

/* State FIPS codes (identifiers, not data values). NOAA nClimDiv numbers states alphabetically 01–48 for the contiguous
   states (the same number as the statewide series in scripts/lib/states.mjs), 49 Hawaii, 50 Alaska; DC has no series. */
const FIPS = { AL: '01', AK: '02', AZ: '04', AR: '05', CA: '06', CO: '08', CT: '09', DE: '10', DC: '11', FL: '12', GA: '13', HI: '15', ID: '16', IL: '17', IN: '18', IA: '19', KS: '20', KY: '21', LA: '22', ME: '23', MD: '24', MA: '25', MI: '26', MN: '27', MS: '28', MO: '29', MT: '30', NE: '31', NV: '32', NH: '33', NJ: '34', NM: '35', NY: '36', NC: '37', ND: '38', OH: '39', OK: '40', OR: '41', PA: '42', RI: '44', SC: '45', SD: '46', TN: '47', TX: '48', UT: '49', VT: '50', VA: '51', WA: '53', WV: '54', WI: '55', WY: '56' };
const BY_FIPS = Object.fromEntries(Object.entries(FIPS).map(([k, v]) => [v, k]));
const NCDC = Object.fromEntries(STATES.filter((s) => s.noaa.startsWith('statewide/')).map((s) => [s.noaa.split('/')[1].padStart(2, '0'), s.code]));
NCDC['49'] = 'HI';
NCDC['50'] = 'AK';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, file, binary = false) {
	const path = join(CACHE, file);
	if (existsSync(path)) return binary ? path : readFileSync(path, 'utf8');
	for (let i = 1; i <= 4; i++) {
		try {
			const res = await fetch(url, { headers: { 'User-Agent': UA } });
			if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
			const buf = Buffer.from(await res.arrayBuffer());
			writeFileSync(path, buf);
			return binary ? path : buf.toString('utf8');
		} catch (e) {
			if (i === 4) throw e;
			await sleep(2000 * i);
		}
	}
}
function parseCsv(text, sep = ',') {
	const rows = [];
	let row = [], cell = '', q = false;
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (q) {
			if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c;
		} else if (c === '"') q = true;
		else if (c === sep) { row.push(cell); cell = ''; }
		else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
		else cell += c;
	}
	if (cell || row.length) { row.push(cell); rows.push(row); }
	const [head, ...body] = rows;
	return body.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}
const r1 = (x) => Math.round(x * 10) / 10;

/* ---------- 1. ZCTA → county (Census 2020) ---------- */
const rel = parseCsv(await get(ZCTA_REL, 'zcta-county.txt'), '|');
const countyNames = {};
const zctaBest = {};
for (const r of rel) {
	const z = r.GEOID_ZCTA5_20, c = r.GEOID_COUNTY_20;
	if (!z || !c || !BY_FIPS[c.slice(0, 2)]) continue;
	countyNames[c] = r.NAMELSAD_COUNTY_20;
	const land = Number(r.AREALAND_PART);
	if (!zctaBest[z] || land > zctaBest[z].land) zctaBest[z] = { county: c, land };
}
const zipByCounty = {};
for (const [z, v] of Object.entries(zctaBest).sort()) (zipByCounty[v.county] ||= []).push(z);
console.log('ZCTAs', Object.keys(zctaBest).length, 'counties', Object.keys(countyNames).length);

/* ---------- 2. NOAA nClimDiv county air temperature normals ---------- */
const listing = await (await fetch(CLIMDIV_DIR, { headers: { 'User-Agent': UA } })).text();
const climFile = [...new Set(listing.match(/climdiv-tmpccy-v[0-9.]+-\d{8}/g))].sort().pop();
const clim = await get(CLIMDIV_DIR + climFile, climFile);
const sums = {};
for (const line of clim.split('\n')) {
	if (line.length < 90) continue;
	const st = NCDC[line.slice(0, 2)];
	const year = Number(line.slice(7, 11));
	if (!st || line.slice(5, 7) !== '02' || year < NORMALS[0] || year > NORMALS[1]) continue;
	const fips = FIPS[st] + line.slice(2, 5);
	const vals = line.slice(11).trim().split(/\s+/).slice(0, 12).map(Number);
	const s = (sums[fips] ||= { n: Array(12).fill(0), sum: Array(12).fill(0) });
	vals.forEach((v, m) => { if (v > -99) { s.n[m]++; s.sum[m] += v; } });
}
const air = {};
for (const [fips, s] of Object.entries(sums)) {
	if (s.n.some((n) => n < 25)) continue; // need at least 25 of the 30 normal years in every month
	const monthly = s.sum.map((x, m) => x / s.n[m]);
	air[fips] = { annualAvgAirF: r1(monthly.reduce((a, b) => a + b, 0) / 12), maxMonthlyDiffF: r1(Math.max(...monthly) - Math.min(...monthly)) };
}
console.log('climdiv', climFile, 'counties with normals', Object.keys(air).length);

/* ---------- 3. USGS hardness (Water Quality Portal) ---------- */
const GW = (t) => (t === 'Well' || t.startsWith('Well: ') && !/Hyporheic|Test hole/.test(t)) || t === 'Spring';
// Canals are left out: some (the Harlem River) are tidal and brackish, which reads as very hard.
const SW = (t) => t === 'Stream' || t === 'Lake, Reservoir, Impoundment';
const siteMedians = {}; // county → [{ kind, med, n, first, last }]
let totalSamples = 0, totalSites = 0;
for (const st of STATES) {
	const sf = FIPS[st.code];
	const q = `statecode=US:${sf}&pCode=00900&startDateLo=${START}&mimeType=csv`;
	const stations = parseCsv(await get(`${WQP}/Station/search?${q}`, `st-${sf}.csv`));
	const zipPath = await get(`${WQP}/Result/search?${q}&dataProfile=narrowResult&zip=yes`, `res-${sf}.zip`, true);
	const results = parseCsv(execFileSync('unzip', ['-p', zipPath], { maxBuffer: 1 << 30 }).toString('utf8'));
	const site = Object.fromEntries(stations.map((s) => [s.MonitoringLocationIdentifier, s]));
	const bySite = {};
	for (const r of results) {
		const v = Number(r.ResultMeasureValue);
		if (!r.ResultMeasureValue || !Number.isFinite(v) || v < 0 || v > 5000) continue;
		if (!/mg\/l/i.test(r['ResultMeasure/MeasureUnitCode'] || '')) continue;
		if (/reject/i.test(r.ResultStatusIdentifier || '')) continue;
		(bySite[r.MonitoringLocationIdentifier] ||= []).push({ v, y: Number(r.ActivityStartDate.slice(0, 4)) });
	}
	let n = 0;
	for (const [id, vals] of Object.entries(bySite)) {
		const s = site[id];
		if (!s) continue;
		const t = s.MonitoringLocationTypeName;
		const kind = GW(t) ? 'gw' : SW(t) ? 'sw' : null;
		if (!kind || s.StateCode !== sf || !s.CountyCode) continue;
		const county = sf + s.CountyCode.padStart(3, '0');
		const years = vals.map((x) => x.y);
		(siteMedians[county] ||= []).push({ kind, med: median(vals.map((x) => x.v)), n: vals.length, first: Math.min(...years), last: Math.max(...years) });
		n++;
		totalSamples += vals.length;
	}
	totalSites += n;
	console.log(st.code, 'stations', stations.length, 'results', results.length, 'sites used', n);
}

/* ---------- 4. Assemble ---------- */
const summarizeSites = (list) => {
	if (!list.length) return null;
	return { medianMgL: Math.round(median(list.map((s) => s.med))), sites: list.length, samples: list.reduce((a, s) => a + s.n, 0), firstYear: Math.min(...list.map((s) => s.first)), lastYear: Math.max(...list.map((s) => s.last)) };
};
// Groundwater and surface water summaries; a part with no sites is left out (validate-data allows no nulls).
const withParts = (all, list) => {
	const gw = summarizeSites(list.filter((s) => s.kind === 'gw'));
	const sw = summarizeSites(list.filter((s) => s.kind === 'sw'));
	return { ...all, ...(gw ? { groundwater: gw } : {}), ...(sw ? { surface: sw } : {}) };
};
const counties = {};
for (const fips of Object.keys(countyNames).sort()) {
	const list = siteMedians[fips] || [];
	const all = summarizeSites(list);
	counties[fips] = {
		name: countyNames[fips],
		st: BY_FIPS[fips.slice(0, 2)],
		...(all ? { hardness: withParts(all, list) } : {}),
		...(air[fips] ? { air: air[fips] } : {}),
		zips: zipByCounty[fips]?.length || 0,
	};
}
const states = {};
for (const st of STATES) {
	const list = Object.entries(siteMedians).filter(([f]) => f.startsWith(FIPS[st.code])).flatMap(([, l]) => l);
	const all = summarizeSites(list);
	states[st.code] = { name: st.name, fips: FIPS[st.code], hardness: withParts(all, list) };
}
const nat = Object.values(siteMedians).flat();

const out = {
	meta: {
		source: 'U.S. Geological Survey (USGS) water-quality samples, parameter 00900 (hardness, mg/L as CaCO3), via the Water Quality Portal (USGS, EPA, National Water Quality Monitoring Council); NOAA NCEI nClimDiv county average temperature, 1991–2020; U.S. Census Bureau 2020 ZCTA-to-county relationship file',
		sourceUrl: 'https://www.waterqualitydata.us/',
		sourceDate: today,
		notes: `Hardness = median of site medians of USGS samples taken since ${START.slice(-4)} at wells and springs (groundwater) and streams, canals, lakes and reservoirs (surface water) in each county; ${totalSites} sites and ${totalSamples} samples. This is the hardness of the source water, not of any utility's treated tap water: a utility may soften it or blend sources. Air temperature normals feed the same mains water correlation (formulas.mainsWaterTemp) as data/groundwater-temp-by-state.json. A county with no NOAA county series (Hawaii in part, Alaska boroughs redrawn after 2019, DC) falls back to its state value. Generated by scripts/fetch-water-map.mjs; do not edit by hand.`,
		references: {
			wqp: { title: 'Water Quality Portal: Result and Station services, USGS parameter code 00900', url: 'https://www.waterqualitydata.us/', exampleQuery: `${WQP}/Result/search?statecode=US:55&pCode=00900&startDateLo=${START}&mimeType=csv`, checked: today },
			climdiv: { title: `NOAA NCEI nClimDiv county temperature file ${climFile}`, url: CLIMDIV_DIR + climFile, readme: CLIMDIV_DIR + 'county-readme.txt', checked: today },
			zcta: { title: 'Census 2020 ZCTA to County relationship file', url: ZCTA_REL, checked: today },
		},
	},
	startYear: Number(START.slice(-4)),
	minSites: 3,
	normals: NORMALS,
	national: { sites: totalSites, samples: totalSamples, medianMgL: Math.round(median(nat.map((s) => s.med))), groundwaterMedianMgL: Math.round(median(nat.filter((s) => s.kind === 'gw').map((s) => s.med))), surfaceMedianMgL: Math.round(median(nat.filter((s) => s.kind === 'sw').map((s) => s.med))) },
	states,
	counties,
};
writeFileSync(join(root, 'data/water-map.json'), JSON.stringify(out, null, 1) + '\n');
const zipOut = {
	meta: {
		source: 'U.S. Census Bureau, 2020 ZCTA5 to County relationship file',
		sourceUrl: ZCTA_REL,
		sourceDate: today,
		notes: 'Every 2020 ZIP Code Tabulation Area of the 50 states and DC, listed under the county that holds the largest share of its land area (a ZCTA that crosses a county line gets one county). ZCTAs approximate USPS ZIP codes; PO-box-only ZIP codes have no ZCTA. Generated by scripts/fetch-water-map.mjs; do not edit by hand.',
	},
	byCounty: Object.fromEntries(Object.entries(zipByCounty).map(([c, zs]) => [c, zs.join(' ')])),
};
writeFileSync(join(root, 'data/zip-county.json'), JSON.stringify(zipOut, null, 1) + '\n');
console.log('national', out.national, 'counties with hardness', Object.values(counties).filter((c) => c.hardness).length, 'with air', Object.values(counties).filter((c) => c.air).length, 'of', Object.keys(counties).length);
