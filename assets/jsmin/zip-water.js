import { nearestZip } from './formulas.js';
const files = {};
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
export const isZip = (z) => /^\d{5}$/.test(String(z || '').trim());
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
export function placeLabel(hit) {
	if (!hit || hit.error) return '';
	return `${hit.county.n}, ${hit.county.st} (ZIP ${hit.zip}${hit.approx ? `, nearest mapped ZIP ${hit.matchedZip}` : ''})`;
}
