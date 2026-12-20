/**
 * Render a local draft to a static HTML preview (same markdown pipeline as the live site).
 *
 *   npx tsx scripts/preview-draft.ts drafts/<slug>.md
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { readingMinutes } from '../src/lib/format';
import { renderMarkdown } from '../src/lib/markdown';
import { REPO_ROOT, splitDraftFile } from './lib/publish-draft';

const PREVIEW_CSS = await readFile(
	resolve(import.meta.dirname, 'preview-draft.css'),
	'utf8',
);

async function main(): Promise<void> {
	const arg = process.argv[2];
	if (!arg) {
		console.error('Usage: npx tsx scripts/preview-draft.ts drafts/<slug>.md');
		process.exit(1);
	}
	const draftPath = resolve(arg.startsWith('/') ? arg : resolve(REPO_ROOT, arg));
	const source = await readFile(draftPath, 'utf8');
	const { frontmatter: fm, body } = splitDraftFile(source);

	const title = String(fm.title ?? 'Untitled');
	const slug = String(fm.slug ?? basename(draftPath, '.md'));
	const summary = fm.summary ? String(fm.summary) : '';
	const tags = Array.isArray(fm.tags) ? fm.tags.map(String) : [];
	const series = fm.series ? String(fm.series) : null;
	const seriesPart =
		typeof fm.series_part === 'number'
			? fm.series_part
			: fm.series_part != null
				? Number(fm.series_part)
				: null;

	const htmlBody = await renderMarkdown(body);
	const mins = readingMinutes(body);
	const seriesLabel =
		series && seriesPart != null
			? `${series.replace(/-/g, ' ').toUpperCase()} · ${String(seriesPart).padStart(2, '0')}`
			: null;

	const tagHtml = tags
		.map(
			(t) =>
				`<span class="tag">${escapeHtml(t)}</span>`,
		)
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
  <style>${PREVIEW_CSS}</style>
</head>
<body>
  <div class="banner">Local preview — not published. Draft only.</div>
  <main class="layout">
    <aside class="aside">
      <p class="mono muted">FIELD NOTE<br />/ PREVIEW</p>
    </aside>
    <article class="article">
      <p class="mono muted small">${seriesLabel ? `${escapeHtml(seriesLabel)}<br />` : ''}DRAFT · ${mins} MIN READ</p>
      <h1>${escapeHtml(title)}</h1>
      ${summary ? `<p class="lede">${escapeHtml(summary)}</p>` : ''}
      ${tags.length ? `<div class="tags">${tagHtml}</div>` : ''}
      <div class="prose-fn">${htmlBody}</div>
    </article>
  </main>
</body>
</html>`;

	const outDir = resolve(REPO_ROOT, 'drafts/.preview');
	await mkdir(outDir, { recursive: true });
	const outPath = resolve(outDir, `${slug}.html`);
	await writeFile(outPath, page, 'utf8');
	console.log(outPath);
}

function escapeHtml(s: string): string {
	return s
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;');
}

main().catch((err) => {
	console.error(err instanceof Error ? err.message : err);
	process.exit(1);
});