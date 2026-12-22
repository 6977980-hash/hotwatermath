export function parseNumber(raw) {
	const t = String(raw ?? '').replace(/[\s,$]/g, '');
	if (t === '') return null;
	return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : NaN;
}
export function checkLimits(values, limits, skip = []) {
	const bad = [];
	for (const [name, rule] of Object.entries(limits || {})) {
		if (skip.includes(name)) continue;
		const v = values[name];
		if (v === undefined) continue;
		const n = (x) => x.toLocaleString('en-US');
		const range = rule.unit === '$' ? `$${n(rule.min)} to $${n(rule.max)}` : `${n(rule.min)} to ${n(rule.max)}${rule.unit ? ` ${rule.unit}` : ''}`;
		let message = '';
		if (v === null || v === '') {
			if (!rule.optional) message = `Enter ${rule.label.toLowerCase()} (${range}).`;
		} else if (typeof v !== 'number' || Number.isNaN(v)) {
			message = `${rule.label}: type a number from ${range}.`;
		} else if (v < rule.min || v > rule.max) {
			message = `${rule.label} must be ${range}; you typed ${v}.${rule.note ? ` ${rule.note}` : ''}`;
		} else if (rule.integer && !Number.isInteger(v)) {
			message = `${rule.label}: use a whole number.`;
		}
		if (message) bad.push({ name, label: rule.label, message });
	}
	return bad;
}
export function invalidResult(bad) {
	return {
		status: 'bad',
		statusLabel: 'Check your inputs',
		headline: `Check your inputs: ${bad.map((b) => b.label.toLowerCase()).join(', ')}`,
		explain: bad.map((b) => b.message).join(' '),
		formula: '',
		invalid: bad,
	};
}
export function readInputs(form) {
	const out = {};
	for (const el of form.elements) {
		if (!el.name || el.disabled) continue;
		if (el.type === 'checkbox') {
			out[el.name] = el.checked;
		} else if (el.type === 'radio') {
			if (el.checked) out[el.name] = el.value;
		} else if ((el.type === 'number' || el.inputMode === 'decimal' || el.inputMode === 'numeric') && !('text' in el.dataset)) {
			out[el.name] = parseNumber(el.value);
		} else {
			out[el.name] = el.value;
		}
	}
	return out;
}
const usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const usd2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function formatCurrency(value, cents = false) {
	return Number.isFinite(value) ? (cents ? usd2 : usd0).format(value) : '–';
}
export function formatNumber(value, decimals = 0) {
	return Number.isFinite(value)
		? value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
		: '–';
}
export function formatUef(value) {
	return formatNumber(value, Math.abs(value * 100 - Math.round(value * 100)) < 1e-6 ? 2 : 3);
}
export function writeState(values) {
	const url = new URL(window.location.href);
	url.search = '';
	for (const [key, value] of Object.entries(values)) {
		if (value === null || value === '' || value === false || Number.isNaN(value)) continue;
		url.searchParams.set(key, value === true ? '1' : String(value));
	}
	window.history.replaceState(null, '', url);
	return url.toString();
}
export function readState(form) {
	const params = new URLSearchParams(window.location.search);
	for (const [key, value] of params) {
		const el = form.elements.namedItem(key);
		if (!el) continue;
		if (el instanceof RadioNodeList) {
			for (const r of el) r.checked = r.value === value;
		} else if (el.type === 'checkbox') {
			el.checked = value === '1' || value === 'true';
		} else {
			el.value = value;
		}
	}
	return params.size > 0;
}
export async function copyText(text) {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch {
		const area = document.createElement('textarea');
		area.value = text;
		area.setAttribute('readonly', '');
		area.style.position = 'absolute';
		area.style.left = '-9999px';
		document.body.appendChild(area);
		area.select();
		const ok = document.execCommand('copy');
		area.remove();
		return ok;
	}
}
export async function shareLink(title) {
	const url = window.location.href;
	if (navigator.share) {
		try {
			await navigator.share({ title, url });
			return 'shared';
		} catch {
		}
	}
	return (await copyText(url)) ? 'copied' : 'failed';
}
export function debounce(fn, ms = 150) {
	let timer;
	return (...args) => {
		clearTimeout(timer);
		timer = setTimeout(() => fn(...args), ms);
	};
}
export function flashLabel(button, text, ms = 1600) {
	const original = button.dataset.label || button.textContent;
	button.dataset.label = original;
	button.textContent = text;
	setTimeout(() => { button.textContent = original; }, ms);
}
export function renderResult(root, r) {
	const box = root.querySelector('[data-result]');
	if (!box) return;
	box.classList.remove('result--ok', 'result--warn', 'result--bad');
	if (r.status) box.classList.add(`result--${r.status}`);
	const set = (sel, value) => {
		const el = box.querySelector(sel);
		if (el && value !== undefined) el.textContent = value;
	};
	set('[data-result-status]', r.statusLabel);
	set('[data-result-headline]', r.headline);
	set('[data-result-explain]', r.explain);
	set('[data-result-formula]', r.formula);
	if (r.sourcesText !== undefined) {
		const src = box.querySelector('.result__sources-text');
		if (src) src.textContent = r.sourcesText;
		const line = box.querySelector('[data-result-sources]');
		if (line) line.hidden = !r.sourcesText;
	}
	const wrap = box.querySelector('[data-result-table]');
	if (r.table) renderTable(box, r.table);
	if (wrap) wrap.hidden = !r.table;
	markInvalid(root.querySelector('form'), r.invalid || []);
}
export function markInvalid(form, bad) {
	if (!form) return;
	const byName = Object.fromEntries(bad.map((b) => [b.name, b.message]));
	for (const el of form.elements) {
		if (!el.name || !el.id || el.type === 'checkbox' || el.type === 'radio') continue;
		const errId = `${el.id}-error`;
		let msg = document.getElementById(errId);
		const text = byName[el.name];
		if (text) {
			el.setAttribute('aria-invalid', 'true');
			if (!msg) {
				msg = document.createElement('span');
				msg.id = errId;
				msg.className = 'field__error';
				el.after(msg);
			}
			msg.textContent = text;
			const ids = new Set((el.getAttribute('aria-describedby') || '').split(' ').filter(Boolean));
			ids.add(errId);
			el.setAttribute('aria-describedby', [...ids].join(' '));
		} else if (el.hasAttribute('aria-invalid')) {
			el.removeAttribute('aria-invalid');
			msg?.remove();
			const ids = (el.getAttribute('aria-describedby') || '').split(' ').filter((x) => x && x !== errId);
			if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
			else el.removeAttribute('aria-describedby');
		}
	}
}
export function renderTable(box, t) {
	let wrap = box.querySelector('[data-result-table]');
	if (!wrap) {
		wrap = document.createElement('div');
		wrap.className = 'table-wrap result__table';
		wrap.setAttribute('data-result-table', '');
		box.querySelector('[data-result-explain]')?.after(wrap);
	}
	const table = document.createElement('table');
	if (t.caption) table.createCaption().textContent = t.caption;
	const head = table.createTHead().insertRow();
	for (const c of t.columns) {
		const th = document.createElement('th');
		th.scope = 'col';
		th.textContent = c.label;
		if (c.num) th.className = 'num';
		head.appendChild(th);
	}
	const addRow = (section, row, strong) => {
		const tr = section.insertRow();
		t.columns.forEach((c, i) => {
			const cell = document.createElement(i === 0 ? 'th' : 'td');
			if (i === 0) cell.scope = 'row';
			if (c.num) cell.className = 'num';
			cell.textContent = row[c.key] ?? '';
			if (strong) cell.style.fontWeight = '700';
			tr.appendChild(cell);
		});
	};
	const body = table.createTBody();
	for (const row of t.rows) addRow(body, row, false);
	if (t.total) addRow(table.createTFoot(), t.total, true);
	wrap.replaceChildren(table);
}
export function track(name, params = {}) {
	const tags = window.hwmTags || {};
	if (tags.ga4 && typeof window.gtag === 'function') window.gtag('event', name, params);
	if (tags.gtm && Array.isArray(window.dataLayer)) window.dataLayer.push({ event: name, ...params });
}
export function wireActions(root, resultText) {
	root.querySelector('[data-action="copy"]')?.addEventListener('click', async (e) => {
		flashLabel(e.currentTarget, (await copyText(resultText())) ? 'Copied' : 'Copy failed');
	});
	root.querySelector('[data-action="share"]')?.addEventListener('click', async (e) => {
		const outcome = await shareLink(document.title);
		if (outcome !== 'shared') flashLabel(e.currentTarget, outcome === 'copied' ? 'Link copied' : 'Copy failed');
	});
}
