import GithubSlugger from 'github-slugger';
import { marked, type Tokens } from 'marked';
import { codeToHtml } from 'shiki';

const slugger = new GithubSlugger();

export async function renderMarkdown(markdown: string): Promise<string> {
	slugger.reset();

	const renderer = new marked.Renderer();

	renderer.heading = ({ text, depth }: Tokens.Heading) => {
		const plain = text.replace(/<[^>]+>/g, '');
		const id = slugger.slug(plain);
		const tag = `h${depth}`;
		if (depth === 2 || depth === 3) {
			return `<${tag} id="${id}">${text}<a class="heading-anchor" href="#${id}" aria-label="Link to this section">#</a></${tag}>\n`;
		}
		return `<${tag} id="${id}">${text}</${tag}>\n`;
	};

	renderer.code = ({ text, lang }: Tokens.Code) => {
		const language = lang?.trim() || 'text';
		return `<!--CODE:${encodeURIComponent(language)}:${encodeURIComponent(text)}-->`;
	};

	const raw = await marked.parse(markdown, { renderer, async: true });

	return replaceCodePlaceholders(typeof raw === 'string' ? raw : String(raw));
}

async function replaceCodePlaceholders(html: string): Promise<string> {
	const re = /<!--CODE:([^:]+):([^>]+)-->/g;
	const parts: string[] = [];
	let last = 0;
	let match: RegExpExecArray | null;
	while ((match = re.exec(html))) {
		parts.push(html.slice(last, match.index));
		const lang = decodeURIComponent(match[1]!);
		const code = decodeURIComponent(match[2]!);
		parts.push(
			await codeToHtml(code, {
				lang: lang || 'text',
				themes: {
					light: 'github-light',
					dark: 'github-dark',
				},
				defaultColor: false,
			}),
		);
		last = match.index + match[0].length;
	}
	parts.push(html.slice(last));
	return parts.join('');
}
