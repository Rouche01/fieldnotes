/**
 * Render a local draft to drafts/.preview/<slug>.html using the live markdown pipeline.
 * Local cover and body images are copied beside the HTML so file:// preview can load them.
 */

import { createHash } from 'node:crypto';
import { access, copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import {
	basename,
	dirname,
	extname,
	isAbsolute,
	join,
	relative,
	resolve,
} from 'node:path';
import { pathToFileURL } from 'node:url';
import { readingMinutes } from '../../src/lib/format';
import { renderMarkdown } from '../../src/lib/markdown';
import { DRAFTS_ROOT, REPO_ROOT, splitDraftFile } from './publish-draft';

export const PREVIEW_ROOT = join(DRAFTS_ROOT, '.preview');
const PREVIEW_ASSETS_ROOT = join(PREVIEW_ROOT, 'assets');
const PUBLIC_MEDIA_ROOT = join(REPO_ROOT, 'public', 'media');
const PREVIEW_CSS_PATH = resolve(import.meta.dirname, '../preview-draft.css');

const IMG_SRC_RE = /(<img\b[^>]*?\bsrc\s*=\s*)(["'])([^"']+)\2/gi;
const COVER_EXTS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.avif']);

export type PreviewDraftResult = {
	slug: string;
	title: string;
	draftPath: string;
	outPath: string;
	fileUrl: string;
	warnings: string[];
};

function escapeHtml(s: string): string {
	return s
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;');
}

function parseNullableString(value: unknown): string | null {
	if (value === null || value === undefined) return null;
	const s = String(value).trim();
	if (!s || s.toLowerCase() === 'null') return null;
	return s;
}

function isRemoteOrDataUrl(src: string): boolean {
	return /^(?:https?:|data:|blob:|mailto:)/i.test(src);
}

async function fileExists(path: string): Promise<boolean> {
	try {
		const info = await stat(path);
		return info.isFile();
	} catch {
		return false;
	}
}

async function resolveLocalImage(
	src: string,
	draftPath: string,
): Promise<string | null> {
	const decoded = decodeURIComponent(src.split('#')[0] ?? src).trim();
	if (!decoded) return null;

	const candidates: string[] = [];
	if (decoded.startsWith('/media/')) {
		candidates.push(join(PUBLIC_MEDIA_ROOT, decoded.slice('/media/'.length)));
	} else if (isAbsolute(decoded)) {
		candidates.push(decoded);
	} else {
		candidates.push(
			resolve(dirname(draftPath), decoded),
			resolve(DRAFTS_ROOT, decoded),
			resolve(DRAFTS_ROOT, 'assets', decoded),
			resolve(REPO_ROOT, decoded),
		);
	}

	for (const candidate of candidates) {
		if (await fileExists(candidate)) return candidate;
	}
	return null;
}

function previewAssetName(sourcePath: string): string {
	const ext = extname(sourcePath).toLowerCase();
	const safeExt = COVER_EXTS.has(ext) ? (ext === '.jpeg' ? '.jpg' : ext) : ext || '.bin';
	const hash = createHash('sha1').update(sourcePath).digest('hex').slice(0, 10);
	const stem = basename(sourcePath, extname(sourcePath))
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 40) || 'image';
	return `${stem}-${hash}${safeExt}`;
}

async function materializeLocalImage(
	src: string,
	draftPath: string,
	copied: Map<string, string>,
	warnings: string[],
): Promise<string> {
	if (isRemoteOrDataUrl(src)) return src;

	const existing = copied.get(src);
	if (existing) return existing;

	const sourcePath = await resolveLocalImage(src, draftPath);
	if (!sourcePath) {
		warnings.push(`Image not found for preview: ${src}`);
		return src;
	}

	const cached = copied.get(sourcePath);
	if (cached) {
		copied.set(src, cached);
		return cached;
	}

	await mkdir(PREVIEW_ASSETS_ROOT, { recursive: true });
	const filename = previewAssetName(sourcePath);
	const dest = join(PREVIEW_ASSETS_ROOT, filename);
	await copyFile(sourcePath, dest);
	const previewSrc = `assets/${filename}`;
	copied.set(src, previewSrc);
	copied.set(sourcePath, previewSrc);
	return previewSrc;
}

async function rewriteHtmlImages(
	html: string,
	draftPath: string,
	copied: Map<string, string>,
	warnings: string[],
): Promise<string> {
	const matches = [...html.matchAll(IMG_SRC_RE)];
	if (!matches.length) return html;

	let out = '';
	let last = 0;
	for (const match of matches) {
		const index = match.index ?? 0;
		const src = match[3] ?? '';
		const next = await materializeLocalImage(src, draftPath, copied, warnings);
		out += html.slice(last, index);
		out += `${match[1]}${match[2]}${next}${match[2]}`;
		last = index + match[0].length;
	}
	out += html.slice(last);
	return out;
}

export async function previewDraft(opts: {
	draftPath: string;
}): Promise<PreviewDraftResult> {
	const draftPath = resolve(opts.draftPath);
	try {
		await access(draftPath);
	} catch {
		throw new Error(`Draft not found: ${draftPath}`);
	}

	const source = await readFile(draftPath, 'utf8');
	const { frontmatter: fm, body } = splitDraftFile(source);

	const title = String(fm.title ?? 'Untitled').trim() || 'Untitled';
	const slug = String(fm.slug ?? basename(draftPath, '.md')).trim() || basename(draftPath, '.md');
	const summary = fm.summary ? String(fm.summary) : '';
	const tags = Array.isArray(fm.tags) ? fm.tags.map(String) : [];
	const series = fm.series ? String(fm.series) : null;
	const seriesPart =
		typeof fm.series_part === 'number'
			? fm.series_part
			: fm.series_part != null
				? Number(fm.series_part)
				: null;
	const coverRaw = parseNullableString(fm.cover_image);

	const warnings: string[] = [];
	const copied = new Map<string, string>();
	const htmlBody = await rewriteHtmlImages(
		await renderMarkdown(body),
		draftPath,
		copied,
		warnings,
	);
	const coverSrc = coverRaw
		? await materializeLocalImage(coverRaw, draftPath, copied, warnings)
		: null;
	const mins = readingMinutes(body);
	const seriesLabel =
		series && seriesPart != null && Number.isFinite(seriesPart)
			? `${series.replace(/-/g, ' ').toUpperCase()} · ${String(seriesPart).padStart(2, '0')}`
			: null;
	const previewCss = await readFile(PREVIEW_CSS_PATH, 'utf8');

	const tagHtml = tags
		.map((t) => `<span class="tag">${escapeHtml(t)}</span>`)
		.join('\n');

	const page = `<!DOCTYPE html>
<html lang="en" data-appearance="light">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)} · Preview</title>
  <meta name="description" content="${escapeHtml(summary)}" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&display=swap" rel="stylesheet" />
  <style>${previewCss}</style>
</head>
<body>
  <div class="banner" role="status">Local preview — not published. Draft only.</div>
  <main class="layout">
    <aside class="aside">
      <p class="mono muted">FIELD NOTE<br />/ PREVIEW</p>
    </aside>
    <article class="article">
      <p class="mono muted small">${seriesLabel ? `${escapeHtml(seriesLabel)}<br />` : ''}DRAFT · ${mins} MIN READ</p>
      <h1>${escapeHtml(title)}</h1>
      ${summary ? `<p class="lede">${escapeHtml(summary)}</p>` : ''}
      ${tags.length ? `<div class="tags">${tagHtml}</div>` : ''}
      ${
				coverSrc
					? `<figure class="cover"><img src="${escapeHtml(coverSrc)}" alt="" width="1000" height="420" /></figure>`
					: ''
			}
      <div class="prose-fn">${htmlBody}</div>
    </article>
  </main>
</body>
</html>`;

	await mkdir(PREVIEW_ROOT, { recursive: true });
	const outPath = join(PREVIEW_ROOT, `${basename(slug)}.html`);
	const rel = relative(PREVIEW_ROOT, outPath);
	if (!rel || rel.startsWith('..') || isAbsolute(rel) || rel.includes('/') || rel.includes('\\')) {
		throw new Error(`Invalid preview slug: ${slug}`);
	}
	await writeFile(outPath, page, 'utf8');

	return {
		slug,
		title,
		draftPath,
		outPath,
		fileUrl: pathToFileURL(outPath).href,
		warnings,
	};
}
