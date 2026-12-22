import { diagnose } from './formulas.js';
import { readInputs, readState, writeState, renderResult, wireActions, track, debounce } from './ui.js';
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
export function answersFrom(values, prefix) {
	const out = {};
	for (const [k, v] of Object.entries(values)) if (k.startsWith(`${prefix}_`)) out[k.slice(prefix.length + 1)] = v;
	return out;
}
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
		run([...new URLSearchParams(window.location.search).keys()].some((k) => k.startsWith(`${cfg.prefix}_`)));
		wireActions(root, () => (last ? `${last.headline}. ${last.explain} ${window.location.href}` : window.location.href));
	}
}
