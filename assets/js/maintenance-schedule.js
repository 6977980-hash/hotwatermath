/**
 * maintenance-schedule.js: when is each water heater maintenance job due? Type, install month and year, water and
 * (optional) the last service give the next date for each task in data/maintenance.json, plus the replacement
 * planning date from data/lifespans.json. Math is in formulas.js (maintenanceSchedule, addMonths).
 * Data: <script id="hwm-ms-data"> (data/computed/water-heater-maintenance-schedule.json → client).
 * describe() is also used by scripts/build-data.mjs for the server-rendered default result.
 */
import { maintenanceSchedule, hardnessClass, hardnessGpg } from './formulas.js';
import { lookupZip, isZip, placeLabel } from './zip-water.js';
import { readInputs, readState, writeState, renderResult, wireActions, track, debounce, checkLimits, invalidResult } from './ui.js';

const STATUS = { overdue: 'Overdue', soon: 'Due soon', ok: 'Scheduled' };
const month = (d) => d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', timeZone: 'UTC' });
const lc = (t) => t.charAt(0).toLowerCase() + t.slice(1);
const every = (m) => (m === null ? 'Once' : m % 12 === 0 ? (m === 12 ? 'Every year' : `Every ${m / 12} years`) : `Every ${m} months`);

/** Build the inputs maintenanceSchedule() needs from form values (months are 1–12; lastYear may be empty). */
export function toSchedule(v) {
	const installed = new Date(Date.UTC(v.installYear, (v.installMonth || 1) - 1, 15));
	const lastService = Number.isInteger(v.lastYear) ? new Date(Date.UTC(v.lastYear, (v.lastMonth || 1) - 1, 15)) : null;
	return { type: v.type, installed, water: v.water, lastService };
}

/**
 * @param {{type:string, installYear:number, installMonth:number, water:string, lastYear:number|null, lastMonth:number}} v
 * @param {object} cfg Client data (types, tasks, replacement, dueSoonDays, lifespans, limits, months).
 * @param {Date} asOf
 */
export function describe(v, cfg, asOf) {
	const bad = checkLimits({ installYear: v.installYear, lastYear: v.lastYear }, cfg.limits);
	if (!bad.length && Number.isInteger(v.installYear) && v.installYear > asOf.getUTCFullYear()) bad.push({ name: 'installYear', label: 'Year installed', message: 'Year installed is in the future.' });
	// Month and year together: nothing may lie after the current month, and a service cannot come before the install.
	// The form's month selects give text ("4"), so convert before adding.
	const ym = (y, m) => Number(y) * 12 + (Number(m) || 1) - 1;
	const now = ym(asOf.getUTCFullYear(), asOf.getUTCMonth() + 1);
	if (!bad.length && ym(v.installYear, v.installMonth) > now) bad.push({ name: 'installMonth', label: 'Month installed', message: 'The install month is in the future.' });
	if (!bad.length && Number.isInteger(v.lastYear) && ym(v.lastYear, v.lastMonth) > now) bad.push({ name: 'lastYear', label: 'Last service date', message: `The last service (${month(toSchedule(v).lastService)}) is in the future. Enter the last one already done, or leave the year blank.` });
	if (!bad.length && Number.isInteger(v.lastYear) && ym(v.lastYear, v.lastMonth) < ym(v.installYear, v.installMonth)) bad.push({ name: 'lastYear', label: 'Last service date', message: `The last service (${month(toSchedule(v).lastService)}) is before the install (${month(toSchedule(v).installed)}). Check the month and year, or leave the year blank if you are not sure.` });
	if (bad.length) return { ...invalidResult(bad), result: null };
	const s = toSchedule(v);
	const rows = maintenanceSchedule(s, cfg, asOf);
	const task = (id) => cfg.tasks.find((t) => t.id === id) || cfg.replacement;
	const overdue = rows.filter((r) => r.status === 'overdue');
	const next = rows.find((r) => r.status !== 'overdue') || rows[rows.length - 1];
	const typeLabel = cfg.types[v.type].label.toLowerCase();
	const table = {
		caption: `Maintenance schedule for a ${typeLabel} installed ${month(s.installed)}`,
		columns: [{ key: 'task', label: 'Task' }, { key: 'due', label: 'Next due' }, { key: 'every', label: 'How often' }, { key: 'status', label: 'Status' }],
		rows: rows.map((r) => ({ task: r.label, due: month(r.due), every: every(r.everyMonths), status: STATUS[r.status] })),
	};
	const hard = v.water === 'hard' && cfg.types[v.type].family === 'tank';
	const soft = v.water === 'softened' && cfg.types[v.type].family === 'tank';
	const notes = [
		hard ? 'On hard water A. O. Smith says to flush twice a year, so the flush comes every 6 months.' : '',
		soft ? task('anode').softenedNote : '',
		rows.some((r) => r.basis === 'service') ? 'Dates count from your last service (the 5-year professional valve check counts from install).' : 'With no last service date, each task counts from the install date; a task that was never done shows as overdue.',
	].filter(Boolean).join(' ');
	const headline = overdue.length
		? `${overdue.length} task${overdue.length > 1 ? 's are' : ' is'} overdue: ${overdue.map((r) => lc(r.label)).slice(0, 2).join(' and ')}${overdue.length > 2 ? ', and more' : ''}`
		: `Next: ${lc(next.label)} by ${month(next.due)}`;
	const explain = `${overdue.length ? `After that, the next job is ${lc(next.label)} by ${month(next.due)}. ` : ''}${notes} Every interval comes from the maker's manual; the table lists who should do each job.`;
	const formula = [
		`Installed ${month(s.installed)}${s.lastService ? `; last service ${month(s.lastService)}` : ''}; water: ${cfg.water[v.water]?.label || v.water}`,
		...rows.map((r) => {
			const t = task(r.id);
			if (r.id === cfg.replacement.id) return `${r.label}: install + ${cfg.lifespans[v.type][cfg.replacement.lifespanKey]} years (low end of the DOE lifespan range) = ${month(r.due)}`;
			const from = r.basis === 'service' ? `last service + ${r.everyMonths} months` : `install + ${t.firstMonths} months`;
			return `${r.label}: ${from} = ${month(r.due)} (${t.publisher || 'maker'}: every ${r.everyMonths} months)`;
		}),
	].join('\n');
	const status = overdue.length ? 'warn' : 'ok';
	return { status, statusLabel: overdue.length ? 'Overdue' : 'On schedule', headline, explain, formula, table, result: { rows, overdue: overdue.length } };
}

/* ---------- browser wiring ---------- */
if (typeof document !== 'undefined') {
	const root = document.querySelector('.calc[data-tool="water-heater-maintenance-schedule"]');
	const el = document.getElementById('hwm-ms-data');
	if (root && el) {
		const cfg = JSON.parse(el.textContent);
		const form = root.querySelector('form');
		let last = null;
		const run = (record) => {
			const values = readInputs(form);
			last = describe(values, cfg, new Date());
			renderResult(root, last);
			const signup = document.querySelector('[data-signup="health"]');
			if (signup) for (const k of ['type', 'installYear', 'installMonth', 'water']) { const f = signup.querySelector(`[name="${k}"]`); if (f && values[k] !== null && values[k] !== undefined) f.value = String(values[k]); }
			if (record) {
				writeState(values);
				if (last.result) track('calc_result', { tool: 'water-heater-maintenance-schedule', unit_type: values.type, water: values.water, overdue: last.result.overdue > 0 ? 'yes' : 'no' });
			}
		};
		const deferred = debounce(() => run(true), 400);
		form.addEventListener('input', deferred);
		form.addEventListener('change', deferred);
		/* ZIP → USGS hardness for the county (zip-water.js): hard or very hard → "hard", else "normal". A softener wins. */
		const zipEl = form.elements.namedItem('zip');
		const waterEl = form.elements.namedItem('water');
		const zipNote = root.querySelector('[data-zip-note]');
		const zipFiles = document.getElementById('hwm-zip-files');
		const zw = cfg.zipWater;
		const applyZip = async () => {
			const z = String(zipEl?.value || '').trim();
			if (!zipEl || !zipFiles || !zw || !isZip(z)) { if (zipNote) zipNote.textContent = ''; return false; }
			const hit = await lookupZip(z, JSON.parse(zipFiles.textContent));
			if (String(zipEl.value).trim() !== z) return false;
			if (hit.error || hit.county.h === null) {
				zipNote.textContent = hit.error === 'network' ? 'The ZIP data did not load; pick your water above.' : `No hardness data near ${z}; pick your water above.`;
				return false;
			}
			const cls = hardnessClass(hit.county.h, zw.classes);
			const hard = cls.index >= zw.classes.findIndex((k) => k.id === zw.hardScheduleFrom);
			const basis = hit.county.hb === 'county' ? `median of ${hit.county.hs} USGS sites in the county` : 'state median; few USGS sites in the county';
			if (waterEl && waterEl.value !== 'softened') waterEl.value = hard ? 'hard' : 'normal';
			zipNote.innerHTML = '';
			zipNote.append(`${placeLabel(hit)}: ${Math.round(hit.county.h)} mg/L (${hardnessGpg(hit.county.h, zw.mgLPerGpg)} gpg), ${cls.label.toLowerCase()} (${basis}). ${waterEl?.value === 'softened' ? 'Kept "softened".' : hard ? 'Set to hard water.' : 'Set to normal water.'} `);
			if (zw.pageUrl) {
				const a = document.createElement('a');
				a.href = `${zw.pageUrl}?zip=${z}`;
				a.textContent = 'Details';
				zipNote.append(a);
			}
			return true;
		};
		zipEl?.addEventListener('input', debounce(async () => { if (await applyZip()) run(true); }, 400));
		const fromUrl = readState(form);
		run(fromUrl);
		if (fromUrl && zipEl?.value) applyZip().then((ok) => { if (ok) run(true); });
		wireActions(root, () => (last ? `${last.headline}. ${last.explain} ${window.location.href}` : window.location.href));
		if (window.self !== window.top) track('embed_view', { tool: 'water-heater-maintenance-schedule', referrer: document.referrer });
	}
}
