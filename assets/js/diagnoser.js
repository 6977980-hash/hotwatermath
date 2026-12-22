/**
 * diagnoser.js: symptom diagnosers on article pages (2026-12-22): the relief valve leak diagnoser and the reset trip
 * checker. Questions and rules are data (data/diagnosers.json → data/computed/diagnosers.json, numbers filled in from
 * data/safety.json); formulas.diagnose picks the first matching rule. Each tool prints its client data as
 * <script type="application/json" id="hwm-diag-<id>"> inside its own calculator box, so one module serves both.
 * describe() is also used by scripts/build-data.mjs for the server-rendered default result.
 * Radio names are "<prefix>_<question>" so they never clash with another calculator on the same page.
 */
import { diagnose } from './formulas.js';
import { readInputs, readState, writeState, renderResult, wireActions, track, debounce } from './ui.js';

/**
 * @param {object} answers { questionId: value } (question ids without the prefix)
 * @param {object} cfg Client data for one diagnoser: { id, questions, rules, fallback }
 * @returns {{status:string, statusLabel:string, headline:string, explain:string, formula:string, sourcesText:string, rule:string}}
 */
export function describe(answers, cfg) {
	const rule = diagnose(answers, cfg.rules) || { id: 'fallback', ...cfg.fallback };
	const said = cfg.questions
		.filter((q) => answers[q.id] !== undefined && answers[q.id] !== '')
		.map((q) => `${q.label} ${(q.options.find((o) => o.value === answers[q.id]) || {}).label || answers[q.id]}`);
	const formula = [
		'Your answers:',
		...said.map((s) => `- ${s}`),
		`Matched rule: ${rule.id} (rules are checked in order of danger; the first one that fits all your answers wins)`,
	].join('\n');
	return { status: rule.status, statusLabel: rule.statusLabel, headline: rule.headline, explain: rule.explain, formula, sourcesText: `Source: ${rule.source}.`, rule: rule.id };
}

/** Form values → answers without the radio-name prefix. */
export function answersFrom(values, prefix) {
	const out = {};
	for (const [k, v] of Object.entries(values)) if (k.startsWith(`${prefix}_`)) out[k.slice(prefix.length + 1)] = v;
	return out;
}

/* ---------- browser wiring ---------- */
if (typeof document !== 'undefined') {
	for (const cfgEl of document.querySelectorAll('script[id^="hwm-diag-"]')) {
		const root = cfgEl.closest('.calc');
		if (!root) continue;
		const cfg = JSON.parse(cfgEl.textContent);
		const form = root.querySelector('form');
		let last = null;
		const run = (record) => {
			const answers = answersFrom(readInputs(form), cfg.prefix);
			last = describe(answers, cfg);
			renderResult(root, last);
			if (record) {
				writeState(Object.fromEntries(Object.entries(answers).map(([k, v]) => [`${cfg.prefix}_${k}`, v])));
				track('calc_result', { tool: cfg.tool, rule: last.rule });
			}
		};
		const deferred = debounce(() => run(true), 250);
		form.addEventListener('change', deferred);
		readState(form);
		// Record (rewrite the URL) only when the link carried this diagnoser's own answers, so another calculator's link survives.
		run([...new URLSearchParams(window.location.search).keys()].some((k) => k.startsWith(`${cfg.prefix}_`)));
		wireActions(root, () => (last ? `${last.headline}. ${last.explain} ${window.location.href}` : window.location.href));
	}
}
