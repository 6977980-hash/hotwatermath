/**
 * zip-water.js: shared ZIP → county water lookup for the ZIP water map, the tankless size calculator and the
 * maintenance schedule. Data: data/computed/water-map/<first digit of the ZIP>.json (built by npm run build:data from
 * data/water-map.json, data/zip-county.json and data/water-hardness.json), fetched only when a ZIP is typed.
 *
 * Each file: { zips: { "<county FIPS>": "<zip> <zip> ..." }, counties: { "<FIPS>": record } }, record:
 *   n name, st state, h hardness shown (mg/L), hb basis ('county'|'state'), hs sites behind h, cm/cs/cn the county's own
 *   median, sites and samples, y [first, last] sample year, gw/sw [median, sites] groundwater/surface, t [year average,
 *   coldest month, warmest month] incoming water °F, tb temperature basis ('county'|'state').
 */
import { nearestZip } from './formulas.js';

const files = {};

/** Load (once) the file for one leading ZIP digit. urls: { "0": url, ... } from the page's client data. */
function load(digit, urls) {
	if (!files[digit]) {
		files[digit] = fetch(urls[digit], { credentials: 'omit' })
			.then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
			.then((j) => {
				const byZip = {};
				for (const [fips, list] of Object.entries(j.zips)) for (const z of list.split(' ')) byZip[z] = fips;
				return { byZip, all: Object.keys(byZip).sort(), counties: j.counties };
			})
			.catch((e) => {
				delete files[digit];
				throw e;
			});
	}
	return files[digit];
}

/** True for a five-digit ZIP string. */
export const isZip = (z) => /^\d{5}$/.test(String(z || '').trim());

/**
 * Look up a ZIP. Resolves to { zip, matchedZip, approx, fips, county } or { zip, error: 'invalid'|'unknown'|'network' }.
 * A ZIP with no Census ZCTA (PO-box-only, new) uses the nearest ZCTA with the same first three digits (approx: true).
 */
export async function lookupZip(zip, urls) {
	const z = String(zip || '').trim();
	if (!isZip(z)) return { zip: z, error: 'invalid' };
	let f;
	try {
		f = await load(z[0], urls);
	} catch {
		return { zip: z, error: 'network' };
	}
	let matched = f.byZip[z] ? z : nearestZip(z, f.all);
	if (!matched) return { zip: z, error: 'unknown' };
	const fips = f.byZip[matched];
	return { zip: z, matchedZip: matched, approx: matched !== z, fips, county: f.counties[fips] };
}

/** One line for the other tools: "Hennepin County, MN (ZIP 55401)". */
export function placeLabel(hit) {
	if (!hit || hit.error) return '';
	return `${hit.county.n}, ${hit.county.st} (ZIP ${hit.zip}${hit.approx ? `, nearest mapped ZIP ${hit.matchedZip}` : ''})`;
}
