/**
 * label-reader.js: read a water heater rating plate from a photo, in the visitor's browser.
 * Shared by the age calculator (and the brand age pages) and the model number lookup. It is loaded with a
 * dynamic import() after the page, only when the page has the photo control (never in /embed/), and the text recognition engine (Tesseract.js,
 * self-hosted in assets/vendor/tesseract-7.0.0/, about data/label-reader.json → client.downloadMb MB) loads only
 * after the visitor picks a photo. The photo never leaves the device: it is drawn on a canvas and read in a Web Worker.
 *
 * parseLabelText() is pure (no DOM), so tests/label-reader.test.mjs runs it in Node.
 * Data: data/label-reader.json → client (brand names, confusable characters), printed by parts/label-photo.php.
 */

import { decodeModel, decodeSerial } from './formulas.js';
import { track } from './ui.js';

const SIMD_TEST = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);

/* ---------- pure text parsing ---------- */

const flat = (s) => ` ${String(s).toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim()} `;

/** Levenshtein distance, stopped early once it passes max. */
function distance(a, b, max) {
	if (Math.abs(a.length - b.length) > max) return max + 1;
	let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i++) {
		const cur = [i];
		let best = i;
		for (let j = 1; j <= b.length; j++) {
			cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
			best = Math.min(best, cur[j]);
		}
		if (best > max) return max + 1;
		prev = cur;
	}
	return prev[b.length];
}

/**
 * Find the brand name printed on the label. Exact matches first; names of 6+ letters also match with one
 * misread character (OCR often reads RHEEM as RHEFM). The brand named most often wins; a tie goes to the
 * name printed first, which on a rating plate is the header.
 * @returns {{brand:object, at:number, fuzzy:boolean}|null}
 */
export function findBrand(text, brands) {
	const words = flat(text).trim().split(' ');
	const joined = ` ${words.join(' ')} `;
	let best = null;
	for (const b of brands) {
		let hits = 0;
		let first = Infinity;
		let fuzzy = false;
		for (const name of b.text) {
			const n = flat(name).trim();
			let i = joined.indexOf(` ${n} `);
			while (i >= 0) {
				hits++;
				first = Math.min(first, i);
				i = joined.indexOf(` ${n} `, i + 1);
			}
			const compact = n.replace(/ /g, '');
			if (hits || compact.length < 6) continue;
			// OCR also splits or joins words ("BRADE ORD WHITE"), so compare without spaces over one word more or less.
			const k = n.split(' ').length;
			for (let w = 0; w < words.length; w++) {
				for (let span = Math.max(1, k - 1); span <= k + 1 && w + span <= words.length; span++) {
					if (distance(words.slice(w, w + span).join(''), compact, 1) <= 1) {
						hits++;
						fuzzy = true;
						first = Math.min(first, words.slice(0, w).join(' ').length);
						break;
					}
				}
			}
		}
		if (hits && (!best || hits > best.hits || (hits === best.hits && first < best.at))) best = { brand: b, hits, at: first, fuzzy };
	}
	return best ? { brand: best.brand, at: best.at, fuzzy: best.fuzzy } : null;
}

// "MODEL NO.", "MODEL NUMBER:", "M/N", "MOD. NO" (with O/0 and L/1/I misreads); same for the serial.
const LABEL_RE = {
	model: /(?:^|[^A-Z0-9])(?:M[O0]DE[L1I]|M\s?\/\s?N|M[O0]D\.)\s*(?:N[O0]\.?|NUMBER|NUM\.?|#)?\s*[:.\-]?\s*/g,
	serial: /(?:^|[^A-Z0-9])(?:SER[I1L]A[L1I]|S\s?\/\s?N|SER\.)\s*(?:N[O0]\.?|NUMBER|NUM\.?|#)?\s*[:.\-]?\s*/g,
};
const LABEL_ANY = new RegExp(`${LABEL_RE.model.source}|${LABEL_RE.serial.source}`);
const CODE_RE = /[A-Z0-9][A-Z0-9\-/]{3,}/g;
const isCode = (t) => /\d/.test(t) && t.length >= 4 && t.length <= 30;
const cleanCode = (t) => t.replace(/^[-/]+|[-/]+$/g, '');

/** Code-like tokens (letters and digits, at least one digit) in a piece of text, in order. */
function codes(s) {
	return (s.match(CODE_RE) || []).map(cleanCode).filter(isCode);
}

/**
 * Every value printed after a "Model" or "Serial" label. Handles "MODEL NO. X SERIAL NO. Y" on one line,
 * and a header line "MODEL NO.   SERIAL NO." with the values on the next line.
 * @returns {{model:string[], serial:string[], labels:{model:boolean, serial:boolean}}}
 */
export function labelledValues(text) {
	const lines = String(text).toUpperCase().split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
	const out = { model: [], serial: [], labels: { model: false, serial: false } };
	for (let li = 0; li < lines.length; li++) {
		const line = lines[li];
		const marks = [];
		for (const field of ['model', 'serial']) {
			for (const m of line.matchAll(LABEL_RE[field])) marks.push({ field, start: m.index, end: m.index + m[0].length });
		}
		if (!marks.length) continue;
		marks.sort((a, b) => a.start - b.start);
		const pending = [];
		marks.forEach((m, i) => {
			out.labels[m.field] = true;
			const seg = line.slice(m.end, i + 1 < marks.length ? marks[i + 1].start : line.length);
			let c = codes(seg)[0];
			// A. O. Smith style "GCR-50 300": a three-digit block right after the model belongs to it.
			if (c && m.field === 'model') {
				const after = seg.slice(seg.indexOf(c) + c.length).match(/^\s+(\d{3})\b/);
				if (after && /-\d{2}$/.test(c)) c = `${c} ${after[1]}`;
			}
			if (c) out[m.field].push(c);
			else pending.push(m.field);
		});
		if (pending.length) {
			// Values on the following line(s), in the same left-to-right order as the labels.
			for (let nj = li + 1; nj < Math.min(lines.length, li + 3); nj++) {
				if (LABEL_ANY.test(lines[nj])) break;
				const c = codes(lines[nj]);
				if (!c.length) continue;
				pending.forEach((field, k) => { if (c[k]) out[field].push(c[k]); });
				break;
			}
		}
	}
	return out;
}

/**
 * Try the OCR mix-ups (O/0, I/1, S/5, B/8 ...) until test() accepts the value: no change, then one change,
 * then two changes among the first 8 characters (the date and size codes sit at the start).
 * @returns {{value:string, changes:Array<{at:number, from:string, to:string}>}|null}
 */
export function repairCode(value, test, confusables) {
	const v = String(value || '');
	if (!v) return null;
	if (test(v)) return { value: v, changes: [] };
	const swap = (s, i) => (confusables[s[i]] ? s.slice(0, i) + confusables[s[i]] + s.slice(i + 1) : null);
	const n1 = Math.min(v.length, 12);
	for (let i = 0; i < n1; i++) {
		const s = swap(v, i);
		if (s && test(s)) return { value: s, changes: [{ at: i + 1, from: v[i], to: s[i] }] };
	}
	const n2 = Math.min(v.length, 8);
	for (let i = 0; i < n2; i++) {
		const a = swap(v, i);
		if (!a) continue;
		for (let j = i + 1; j < n2; j++) {
			const s = swap(a, j);
			if (s && test(s)) return { value: s, changes: [{ at: i + 1, from: v[i], to: s[i] }, { at: j + 1, from: v[j], to: s[j] }] };
		}
	}
	return null;
}

/** Size, input, wattage, voltage and fuel words that most rating plates print. */
export function labelExtras(text) {
	const t = String(text).toUpperCase();
	const x = {};
	const gal = t.match(/(\d{2,3}(?:\.\d)?)\s*(?:U\.?\s?S\.?\s*)?(?:GAL\b|GALS\b|GALLONS?\b)/);
	if (gal && Number(gal[1]) >= 2 && Number(gal[1]) <= 120) x.gallons = Number(gal[1]);
	const btu = [...t.matchAll(/(\d{1,3}[,.]\d{3}|\d{4,6})\s*BTU/g)].map((m) => Number(m[1].replace(/[,.]/g, ''))).filter((n) => n >= 5000 && n <= 400000);
	if (btu.length) x.btu = Math.max(...btu);
	const watts = [...t.matchAll(/(\d{3,5})\s*(?:W\b|WATTS?\b)/g)].map((m) => Number(m[1])).filter((n) => n >= 500 && n <= 36000);
	if (watts.length) x.watts = Math.max(...watts);
	const volts = t.match(/\b(120|208|220|230|240|277)\s*(?:V\b|VOLTS?\b|VAC\b)/);
	if (volts) x.volts = Number(volts[1]);
	// Newer plates (Rheem since about 2016, for example) print the build date itself: "Manufacture Date 06/03/2017".
	const mfd = t.match(/(?:MANUFACTURE\s*DATE|MFG\.?\s*DATE|DATE\s*OF\s*MANUFACTURE|MFD)\W{0,4}(\d{1,2})[/.-](?:(\d{1,2})[/.-])?((?:19|20)\d{2})\b/);
	if (mfd && Number(mfd[1]) >= 1 && Number(mfd[1]) <= 12) { x.madeMonth = Number(mfd[1]); x.madeYear = Number(mfd[3]); }
	if (/\bHEAT\s*PUMP\b|\bHYBRID\b/.test(t)) x.type = 'heat_pump';
	else if (/\bTANKLESS\b/.test(t)) x.type = 'tankless';
	else if (x.btu || /\bNATURAL\s*GAS\b|\bPROPANE\b|\bL\.?P\.?\s*GAS\b/.test(t)) x.type = 'gas_tank';
	else if (x.watts) x.type = 'electric_tank';
	if (/\bPROPANE\b|\bL\.?P\.?\s*GAS\b/.test(t)) x.fuel = 'Propane';
	else if (/\bNATURAL\s*GAS\b/.test(t)) x.fuel = 'Natural gas';
	else if (x.btu) x.fuel = 'Gas';
	else if (x.watts) x.fuel = 'Electric';
	return x;
}

/**
 * Everything we can read from the OCR text of a rating plate.
 * @param {string} text OCR text, one line per printed line.
 * @param {{brands:object[], confusables:object}} cfg data/label-reader.json → client.
 * @param {{serial?:(value:string, option:string)=>boolean, model?:(value:string, option:string)=>boolean}} [check]
 *   Validators from the host tool: does the serial decode with the brand's date code, does the model match its rule.
 * @param {string} [fallbackOption] The brand option already selected in the tool, used when no brand name is found.
 * @param {string} [brandText] Extra OCR text searched for the brand name only (a sparse-text pass that catches big header letters).
 * @returns {{brand:object|null, option:string, model:string, serial:string, serialFix:object[], modelFix:object[], serialChecked:boolean, modelChecked:boolean, serialUnlabelled:boolean, labels:object, extras:object}}
 */
export function parseLabelText(text, cfg, check = {}, fallbackOption = '', brandText = '') {
	const found = findBrand(brandText ? `${text}\n${brandText}` : text, cfg.brands);
	const option = found ? found.brand.option : fallbackOption;
	const lv = labelledValues(text);
	const pick = (list, test) => {
		const uniq = [...new Set(list)];
		if (!test) return uniq.length ? { value: uniq[0], changes: [], checked: false } : null;
		for (const v of uniq) if (test(v)) return { value: v, changes: [], checked: true };
		for (const v of uniq) {
			const r = repairCode(v, test, cfg.confusables);
			if (r) return { ...r, checked: true };
		}
		return uniq.length ? { value: uniq[0], changes: [], checked: false } : null;
	};
	const modelCheck = check.model || (cfg.modelRules ? (v, id) => {
		const key = cfg.modelRules.brandMap[id];
		const b = key ? cfg.modelRules.brands[key] : null;
		return Boolean(b && decodeModel(v, b.patterns));
	} : null);
	const sTest = check.serial && option ? (v) => check.serial(v, option) : null;
	const mTest = modelCheck && option && (!cfg.modelRules || cfg.modelRules.brandMap[option]) ? (v) => modelCheck(v, option) : null;
	let serial = pick(lv.serial, sTest);
	let unlabelled = false;
	if (!serial && sTest) {
		// No "Serial" label read: accept a lone code anywhere on the plate that decodes with the brand's date code.
		const model = lv.model[0];
		const hits = [...new Set(codes(String(text).toUpperCase()).filter((c) => c.length >= 8 && c !== model && sTest(c)))];
		if (hits.length === 1) { serial = { value: hits[0], changes: [], checked: true }; unlabelled = true; }
	}
	const model = pick(lv.model.filter((m) => !serial || m !== serial.value), mTest);
	return {
		brand: found ? found.brand : null,
		option,
		model: model ? model.value : '',
		modelFix: model ? model.changes : [],
		modelChecked: Boolean(model && model.checked),
		modelRuleKnown: Boolean(mTest),
		serial: serial ? serial.value : '',
		serialFix: serial ? serial.changes : [],
		serialChecked: Boolean(serial && serial.checked),
		serialUnlabelled: unlabelled,
		labels: lv.labels,
		extras: labelExtras(text),
	};
}

/* ---------- browser: engine, image, UI ---------- */

let enginePromise = null;
let onEngineLog = null;

/** Start (once) the Tesseract worker from our own server. Resolves to the worker. */
function loadEngine() {
	if (!enginePromise) {
		enginePromise = (async () => {
			const base = new URL('../vendor/tesseract-7.0.0/', import.meta.url);
			const mod = await import(new URL('tesseract.esm.min.js', base).href);
			const T = mod.default || mod;
			const simd = typeof WebAssembly === 'object' && WebAssembly.validate(SIMD_TEST);
			return T.createWorker('eng', 1, {
				workerPath: new URL('worker.min.js', base).href,
				corePath: new URL(simd ? 'tesseract-core-simd-lstm.wasm.js' : 'tesseract-core-lstm.wasm.js', base).href,
				langPath: new URL('lang', base).href.replace(/\/$/, ''),
				logger: (m) => { if (onEngineLog) onEngineLog(m); },
			});
		})();
		enginePromise.catch(() => { enginePromise = null; });
	}
	return enginePromise;
}

/** Draw the photo (upright per its EXIF tag) on a canvas: scaled, grey, contrast stretched. */
export async function prepareImage(file, maxSide, turn = 0) {
	let src;
	try {
		src = await createImageBitmap(file, { imageOrientation: 'from-image' });
	} catch {
		src = await new Promise((resolve, reject) => {
			const img = new Image();
			const url = URL.createObjectURL(file);
			img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
			img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image')); };
			img.src = url;
		});
	}
	const w0 = src.width;
	const h0 = src.height;
	const long = Math.max(w0, h0);
	const scale = long > maxSide ? maxSide / long : long < 1000 ? Math.min(2, 1000 / long) : 1;
	const w = Math.round(w0 * scale);
	const h = Math.round(h0 * scale);
	const canvas = document.createElement('canvas');
	const side = turn % 180 !== 0;
	canvas.width = side ? h : w;
	canvas.height = side ? w : h;
	const ctx = canvas.getContext('2d', { willReadFrequently: true });
	ctx.translate(canvas.width / 2, canvas.height / 2);
	ctx.rotate((turn * Math.PI) / 180);
	ctx.drawImage(src, -w / 2, -h / 2, w, h);
	const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
	const px = data.data;
	const hist = new Uint32Array(256);
	for (let i = 0; i < px.length; i += 4) {
		const y = Math.round(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]);
		px[i] = y;
		hist[y]++;
	}
	const total = px.length / 4;
	let lo = 0;
	let hi = 255;
	for (let c = 0; lo < 255 && (c += hist[lo]) < total * 0.01; lo++);
	for (let c = 0; hi > 0 && (c += hist[hi]) < total * 0.01; hi--);
	const span = Math.max(1, hi - lo);
	for (let i = 0; i < px.length; i += 4) {
		const y = Math.max(0, Math.min(255, ((px[i] - lo) * 255) / span));
		px[i] = y; px[i + 1] = y; px[i + 2] = y;
	}
	ctx.putImageData(data, 0, 0);
	return canvas;
}

/**
 * Validators from a tool's client data: a serial "fits" when the brand's date code decodes it to a plausible date
 * (age calculator: cfg.brands; model lookup: cfg.serialBrands); a model fits the brand's model rule (lookup only;
 * elsewhere parseLabelText uses the rules printed with the photo control).
 */
export function toolChecks(toolCfg) {
	const serialBrands = toolCfg.brands || toolCfg.serialBrands || {};
	const check = {
		serial: (v, id) => {
			const o = (toolCfg.brandOptions || []).find((x) => x.id === id);
			const code = o && o.decodeAs ? serialBrands[o.decodeAs] : null;
			const now = new Date();
			return Boolean(code && decodeSerial(v, code.patterns, now, now.getFullYear() - toolCfg.maxAgeYears));
		},
	};
	if (toolCfg.models && toolCfg.modelMap) check.model = (v, id) => Boolean(toolCfg.modelMap[id] && decodeModel(v, toolCfg.models[toolCfg.modelMap[id]].patterns));
	return check;
}

/**
 * Wire one photo control (parts/label-photo.php) to a calculator form.
 * @param {{root:HTMLElement, form:HTMLFormElement, toolCfg:object}} opts toolCfg = the tool's client data.
 */
export function attachLabelReader({ root, form, toolCfg }) {
	const check = toolChecks(toolCfg);
	const box = root.querySelector('[data-lr]');
	const cfgEl = document.getElementById('hwm-lr-data');
	if (!box || !cfgEl || box.dataset.lrReady) return;
	box.dataset.lrReady = '1';
	const cfg = JSON.parse(cfgEl.textContent);
	const $ = (s) => box.querySelector(s);
	const file = $('[data-lr-file]');
	const status = $('[data-lr-status]');
	const bar = $('[data-lr-progress]');
	const review = $('[data-lr-review]');
	const img = $('[data-lr-img]');
	const brandSel = $('[data-lr-brand]');
	const modelIn = $('[data-lr-model]');
	const serialIn = $('[data-lr-serial]');
	const notes = $('[data-lr-notes]');
	const extrasEl = $('[data-lr-extras]');
	const recall = $('[data-lr-recall]');
	const other = $('[data-lr-other]');
	const tool = root.dataset.tool;
	let parsed = null;
	let busy = false;

	// Keep the review fields out of the calculator's own input handling (they have no name, but events bubble).
	for (const ev of ['input', 'change']) box.addEventListener(ev, (e) => { if (e.target !== file) e.stopPropagation(); });

	const say = (msg, pct) => {
		status.textContent = msg;
		if (bar) {
			if (pct === undefined) bar.hidden = true;
			else { bar.hidden = false; bar.value = pct; }
		}
	};
	const recallOf = () => {
		const id = brandSel.value;
		if (parsed && parsed.brand && parsed.brand.option === id) return parsed.brand.recall;
		return id;
	};
	const updateLinks = () => {
		const set = (a, params) => {
			if (!a) return;
			const u = new URL(a.href, window.location.href);
			u.search = '';
			for (const [k, v] of Object.entries(params)) if (v) u.searchParams.set(k, v);
			a.href = u.toString();
		};
		set(recall, { brand: recallOf(), model: modelIn.value.trim().toUpperCase(), serial: serialIn.value.trim().toUpperCase() });
		set(other, { brand: brandSel.value, model: modelIn.value.trim().toUpperCase(), serial: serialIn.value.trim().toUpperCase() });
	};
	for (const el of [brandSel, modelIn, serialIn]) el.addEventListener('input', updateLinks);
	brandSel.addEventListener('change', updateLinks);

	const fixText = (what, fix) => `We changed ${fix.map((f) => `character ${f.at} from ${f.from} to ${f.to}`).join(' and ')} in the ${what} so it fits the brand's code. Check this against the label.`;

	const show = (p) => {
		parsed = p;
		const opts = [...brandSel.options].map((o) => o.value);
		brandSel.value = p.option && opts.includes(p.option) ? p.option : brandSel.value;
		modelIn.value = p.model;
		serialIn.value = p.serial;
		const n = [];
		if (p.brand) n.push(`Brand: we read "${p.brand.label}" on the label.`);
		else n.push('We could not read a brand name. Pick the brand.');
		if (!p.serial) n.push(p.labels.serial ? 'We found the word "Serial" but could not read the number after it. Type it from the label.' : 'We could not find the serial number. Type it from the label.');
		else if (p.serialFix.length) n.push(fixText('serial number', p.serialFix));
		else if (p.serialUnlabelled) n.push('The word "Serial" was not readable, so we used the one code on the label that fits the brand\'s date code. Check it.');
		else if (!p.serialChecked && p.option) n.push('This serial number does not fit the brand\'s date code as read. Check each character (O and 0, I and 1, S and 5, B and 8).');
		if (!p.model) n.push('We could not read the model number. Type it if you need it.');
		else if (p.modelFix.length) n.push(fixText('model number', p.modelFix));
		else if (p.modelRuleKnown && !p.modelChecked) n.push('This model number does not fit the brand\'s model pattern as read. Check it against the label.');
		notes.replaceChildren(...n.map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
		const x = p.extras;
		const bits = [];
		if (x.gallons) bits.push(`${x.gallons} gallons`);
		if (x.btu) bits.push(`${x.btu.toLocaleString('en-US')} BTU/h input`);
		if (x.watts) bits.push(`${x.watts.toLocaleString('en-US')} watts`);
		if (x.volts) bits.push(`${x.volts} volts`);
		if (x.fuel) bits.push(x.fuel.toLowerCase());
		if (x.madeYear) bits.push(`manufacture date ${x.madeMonth}/${x.madeYear}`);
		extrasEl.textContent = bits.length ? `Also on the label: ${bits.join(', ')}.` : '';
		extrasEl.hidden = !bits.length;
		review.hidden = false;
		updateLinks();
	};

	file.addEventListener('change', async () => {
		const f = file.files && file.files[0];
		if (!f || busy) return;
		busy = true;
		review.hidden = true;
		if (img.dataset.url) URL.revokeObjectURL(img.dataset.url);
		img.dataset.url = URL.createObjectURL(f);
		img.src = img.dataset.url;
		say('Loading the text reader. The first time this downloads about ' + cfg.downloadMb + ' MB; your photo stays on this device.', 0);
		onEngineLog = (m) => {
			if (m.status === 'recognizing text') say(`Reading the label… ${Math.round(m.progress * 100)}%`, Math.round(m.progress * 100));
			else if (/load|initializ/i.test(m.status || '')) say('Loading the text reader…', Math.round((m.progress || 0) * 100));
		};
		const started = Date.now();
		try {
			const [worker, canvas] = await Promise.all([loadEngine(), prepareImage(f, cfg.maxSide)]);
			const fallback = form.elements.namedItem('brand')?.value || '';
			// A fixed DPI stops Tesseract guessing it (and logging that to the console) for phone photos.
			const read = async (src, psm) => {
				await worker.setParameters({ tessedit_pageseg_mode: psm, user_defined_dpi: '300' });
				return (await worker.recognize(src)).data.text;
			};
			// Pass 1: automatic page layout. Pass 2 (only when the brand or serial is missing): one text block,
			// which copes better with tilted labels. Pass 3 (brand still missing): sparse text, which finds big header letters.
			let text = await read(canvas, '3');
			let p = parseLabelText(text, cfg, check, fallback);
			if (!p.brand || !p.serial) {
				say('Reading the label a second way…', 0);
				text = `${text}\n${await read(canvas, '6')}`;
				p = parseLabelText(text, cfg, check, fallback);
			}
			if (!p.brand) {
				say('Looking for the brand name…', 0);
				p = parseLabelText(text, cfg, check, fallback, await read(canvas, '11'));
			}
			// Nothing recognisable: the photo may be sideways. Try a quarter turn each way.
			for (const turn of [90, 270]) {
				if (p.brand || p.labels.model || p.labels.serial) break;
				say('Trying the photo turned sideways…', 0);
				const t2 = await read(await prepareImage(f, cfg.maxSide, turn), '3');
				const p2 = parseLabelText(t2, cfg, check, fallback);
				if (p2.brand || p2.labels.model || p2.labels.serial) { text = t2; p = p2; }
			}
			const any = p.brand || p.model || p.serial;
			say(any ? 'Check what we read against the label, fix anything that is wrong, then press "Use these values".' : 'We could not read the label in this photo. Try a closer, sharper photo without glare, or type the numbers into the calculator.');
			show(p);
			track('label_read', { tool, brand_found: p.brand ? 'yes' : 'no', model_found: p.model ? 'yes' : 'no', serial_found: p.serial ? (p.serialChecked ? 'decoded' : 'yes') : 'no', fixed: p.serialFix.length || p.modelFix.length ? 'yes' : 'no', seconds: Math.round((Date.now() - started) / 1000) });
		} catch (e) {
			const unsupported = e && e.message === 'image';
			say(unsupported ? 'Your browser cannot open this image format. Take a screenshot of the photo, or save it as JPEG, and try again.' : 'The text reader could not start on this device. Read the model and serial numbers from your photo and type them into the calculator.');
			track('label_read', { tool, error: unsupported ? 'image' : 'engine' });
		} finally {
			busy = false;
			file.value = '';
		}
	});

	$('[data-lr-apply]').addEventListener('click', () => {
		const set = (name, value) => {
			const el = form.elements.namedItem(name);
			if (!el || value === undefined) return null;
			el.value = value;
			return el;
		};
		const brandEl = set('brand', brandSel.value);
		// The brand change handler preselects tankless for tankless-only brands; the label's own type wins after it.
		brandEl?.dispatchEvent(new Event('change', { bubbles: true }));
		set('model', modelIn.value.trim().toUpperCase());
		set('serial', serialIn.value.trim().toUpperCase());
		// A printed manufacture date fills the year fields (the age calculator uses them when the serial does not decode).
		if (parsed && parsed.extras.madeYear && form.elements.namedItem('madeYear')) {
			set('madeYear', String(parsed.extras.madeYear));
			set('madeMonth', String(parsed.extras.madeMonth));
		}
		const typeEl = form.elements.namedItem('type');
		const t = parsed && parsed.extras.type;
		if (typeEl && t && [...typeEl.options].some((o) => o.value === t) && typeEl.value !== 'auto') typeEl.value = t;
		form.dispatchEvent(new Event('change', { bubbles: true }));
		say('Values copied into the calculator.');
		review.hidden = true;
		const out = root.querySelector('[data-result]');
		if (out) out.scrollIntoView({ behavior: 'smooth', block: 'start' });
	});
	$('[data-lr-cancel]').addEventListener('click', () => {
		review.hidden = true;
		say('');
		file.focus();
	});
}
