/**
 * Comment stripper for the browser copies of assets/js/*.js (npm run build:js → assets/jsmin/).
 * It removes only whole comment lines (a line that starts with // or a /* … *\/ block that starts a line) and
 * blank lines. Code, strings and indentation are never touched. A comment-looking line inside a multi-line
 * template literal would be part of a string, so the stripper refuses (throws) when it would remove a line
 * while an odd number of backticks has been seen in the code so far.
 */
export function stripJs(source, name = 'file') {
	const out = [];
	let inBlock = false;
	let ticks = 0;
	const lines = source.split('\n');
	lines.forEach((line, i) => {
		if (inBlock) {
			if (line.includes('*/')) {
				inBlock = false;
				const rest = line.slice(line.indexOf('*/') + 2).trim();
				if (rest) throw new Error(`${name}:${i + 1}: code after a comment block; keep comment blocks on their own lines`);
			}
			return;
		}
		const t = line.trim();
		const isComment = t.startsWith('//') || t.startsWith('/*');
		if (isComment || t === '') {
			if (ticks % 2) throw new Error(`${name}:${i + 1}: comment or blank line inside a template literal; cannot strip safely`);
			if (t.startsWith('/*')) {
				const end = t.indexOf('*/', 2);
				if (end < 0) inBlock = true;
				else if (t.slice(end + 2).trim()) { out.push(line); ticks += (line.match(/`/g) || []).length; }
			}
			return;
		}
		ticks += (line.replace(/\/\/.*$/, '').match(/`/g) || []).length;
		out.push(line);
	});
	return `${out.join('\n')}\n`;
}
