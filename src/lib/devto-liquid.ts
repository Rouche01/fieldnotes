import katex from 'katex';
import { marked } from 'marked';

type LiquidPart =
	| { kind: 'card'; body: string }
	| { kind: 'cta'; href: string; label: string }
	| { kind: 'katex'; tex: string; displayMode: boolean };

const PLACEHOLDER = (i: number) => `<!--FN_LIQUID:${i}-->`;

/**
 * DEV.to liquid tags that survive import (`{% card %}`, `{% katex %}`, `{% cta %}`, …).
 * Extract known paired tags to placeholders, strip leftovers so raw liquid never shows.
 */
export function extractDevtoLiquid(markdown: string): {
	markdown: string;
	parts: LiquidPart[];
} {
	const parts: LiquidPart[] = [];
	let out = markdown;

	// Block + inline KaTeX: {% katex %} / {% katex inline %}
	out = out.replace(
		/\{%\s*katex(\s+inline)?\s*%\}([\s\S]*?)\{%\s*endkatex\s*%\}/gi,
		(_, inlineFlag: string | undefined, tex: string) => {
			const i = parts.length;
			parts.push({
				kind: 'katex',
				tex: tex.trim(),
				displayMode: !inlineFlag,
			});
			return inlineFlag ? PLACEHOLDER(i) : `\n\n${PLACEHOLDER(i)}\n\n`;
		},
	);

	out = out.replace(/\{%\s*card\s*%\}([\s\S]*?)\{%\s*endcard\s*%\}/gi, (_, body: string) => {
		const i = parts.length;
		const normalized = body.trim().replace(/^(\*\*[^*\n]+\*\*)\n(?!\n)/, '$1\n\n');
		parts.push({ kind: 'card', body: normalized });
		return `\n\n${PLACEHOLDER(i)}\n\n`;
	});

	out = out.replace(
		/\{%\s*cta\s+(\S+)\s*%\}([\s\S]*?)\{%\s*endcta\s*%\}/gi,
		(_, href: string, body: string) => {
			const i = parts.length;
			parts.push({ kind: 'cta', href: href.trim(), label: body.trim() });
			return `\n\n${PLACEHOLDER(i)}\n\n`;
		},
	);

	// Drop any remaining liquid so unknown tags don't leak into the article.
	out = out.replace(/\{%[\s\S]*?%\}/g, '');

	return { markdown: out, parts };
}

function renderKatex(tex: string, displayMode: boolean): string {
	const math = katex.renderToString(tex, {
		displayMode,
		throwOnError: false,
		output: 'htmlAndMathml',
		strict: 'ignore',
	});
	if (displayMode) {
		return `<div class="fn-katex-display">${math}</div>`;
	}
	return `<span class="fn-katex-inline">${math}</span>`;
}

export async function fillDevtoLiquidPlaceholders(
	html: string,
	parts: LiquidPart[],
): Promise<string> {
	let out = html;

	for (let i = 0; i < parts.length; i++) {
		const part = parts[i]!;
		const token = PLACEHOLDER(i);
		let replacement = '';

		switch (part.kind) {
			case 'katex':
				replacement = renderKatex(part.tex, part.displayMode);
				break;
			case 'card': {
				const inner = await marked.parse(part.body, { async: true, breaks: true, gfm: true });
				const cardHtml = typeof inner === 'string' ? inner : String(inner);
				replacement = `<aside class="fn-card">${cardHtml.trim()}</aside>`;
				break;
			}
			case 'cta': {
				const safeHref = part.href.replace(/"/g, '&quot;');
				const label = await marked.parseInline(part.label);
				replacement = `<p class="fn-cta"><a href="${safeHref}" target="_blank" rel="noopener noreferrer">${label}</a></p>`;
				break;
			}
		}

		out = out.replaceAll(token, replacement);
	}

	return out;
}
