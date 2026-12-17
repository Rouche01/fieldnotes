/**
 * Import published DEV.to posts into Directus `fieldnotes`.
 *
 * - Username: rouche01 (override with DEVTO_USERNAME)
 * - canonical_url: left null so Field Notes self-canonicalizes
 *   (prefer publishing on FN first; set DEV’s canonical to FN when cross-posting)
 * - Idempotent: match on slug, create or update
 * - Cover images: imported into Directus files when present
 *
 * Usage (Tailscale + admin/write token):
 *   DRY_RUN=1 npm run import:devto
 *   DIRECTUS_INSECURE_TLS=1 npm run import:devto
 */

import {
	directusBaseUrl,
	importFileFromUrl,
	isDryRun,
	upsertFieldNote,
} from './lib/directus-rest';
import { bootstrapEnvAndTls } from '../src/lib/tls';

bootstrapEnvAndTls();

const DEVTO_USERNAME = (process.env.DEVTO_USERNAME ?? 'rouche01').trim();
const DRY_RUN = isDryRun();

type DevListArticle = {
	id: number;
	title: string;
	description: string;
	slug: string;
	url: string;
	cover_image: string | null;
	tag_list: string[];
	published_at: string;
};

type DevArticle = DevListArticle & {
	body_markdown: string;
	tags: string[];
};

async function fetchAllDevArticles(): Promise<DevListArticle[]> {
	const out: DevListArticle[] = [];
	let page = 1;
	for (;;) {
		const url = new URL('https://dev.to/api/articles');
		url.searchParams.set('username', DEVTO_USERNAME);
		url.searchParams.set('per_page', '100');
		url.searchParams.set('page', String(page));
		const res = await fetch(url);
		if (!res.ok) {
			throw new Error(`DEV.to list failed (${res.status}): ${await res.text()}`);
		}
		const batch = (await res.json()) as DevListArticle[];
		out.push(...batch);
		if (batch.length < 100) break;
		page += 1;
	}
	return out;
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchDevJson(url: string): Promise<DevArticle> {
	const maxAttempts = 6;
	for (let attempt = 1; attempt <= maxAttempts; attempt++) {
		const res = await fetch(url);
		if (res.status === 429) {
			const wait = Math.min(30_000, 1000 * 2 ** (attempt - 1));
			console.warn(`  DEV.to 429 — waiting ${wait}ms (attempt ${attempt}/${maxAttempts})`);
			await sleep(wait);
			continue;
		}
		if (!res.ok) {
			throw new Error(`DEV.to ${url} failed (${res.status}): ${await res.text()}`);
		}
		return (await res.json()) as DevArticle;
	}
	throw new Error(`DEV.to ${url} failed after ${maxAttempts} retries (rate limited)`);
}

async function fetchDevArticle(id: number): Promise<DevArticle> {
	return fetchDevJson(`https://dev.to/api/articles/${id}`);
}

/** DEV Liquid: {% embed https://dev.to/... %} or with `minimal`. */
const EMBED_RE =
	/\{%\s*embed\s+(https?:\/\/dev\.to\/[^\s%]+)\s*(?:minimal)?\s*%\}/gi;

/** True when Markdown is only DEV embed tag(s) — a cross-post stub, not a unique note. */
function isEmbedOnlyBody(markdown: string): boolean {
	const embeds = [...markdown.matchAll(EMBED_RE)];
	EMBED_RE.lastIndex = 0;
	if (embeds.length === 0) return false;
	const stripped = markdown.replace(EMBED_RE, '').replace(/\s+/g, '').trim();
	EMBED_RE.lastIndex = 0;
	return stripped.length === 0;
}

async function main(): Promise<void> {
	console.log(
		`DEV.to → Directus import (user=${DEVTO_USERNAME}, dry_run=${DRY_RUN})`,
	);
	console.log(`Directus: ${directusBaseUrl()}`);

	const list = await fetchAllDevArticles();
	console.log(`Found ${list.length} published article(s) on DEV.to`);

	let created = 0;
	let updated = 0;
	let skipped = 0;

	for (let i = 0; i < list.length; i++) {
		const item = list[i]!;
		if (i > 0) await sleep(1200);
		const full = await fetchDevArticle(item.id);

		const slug = full.slug;
		const tags = Array.isArray(full.tags)
			? full.tags
			: Array.isArray(full.tag_list)
				? full.tag_list
				: [];
		const summary = (full.description ?? '').trim();
		const body = (full.body_markdown ?? '').trim();
		// Self-canonical on Field Notes — do not point at DEV.
		const canonical_url = null;
		const published_at = full.published_at;
		const coverUrl = full.cover_image;

		console.log(`\n• ${slug}`);
		console.log(`  title: ${full.title}`);
		console.log(`  canonical: (self / Field Notes)`);

		if (isEmbedOnlyBody(body)) {
			console.log('  skip — embed-only cross-post (not a unique Field Note)');
			skipped += 1;
			continue;
		}

		if (DRY_RUN) {
			console.log(
				`  dry-run: would upsert (${body.length} chars body, tags=${tags.join(',') || '—'}, cover=${coverUrl ? 'yes' : 'no'})`,
			);
			skipped += 1;
			continue;
		}

		let coverId: string | null = null;
		if (coverUrl) {
			coverId = await importFileFromUrl(coverUrl, `devto-cover: ${full.title}`);
			if (coverId) console.log(`  cover → ${coverId}`);
		}

		const action = await upsertFieldNote({
			title: full.title,
			slug,
			status: 'published',
			published_at,
			summary,
			body,
			tags,
			canonical_url,
			cover_image: coverId,
		});
		if (action === 'created') created += 1;
		else updated += 1;
		console.log(`  ${action}`);
	}

	console.log(
		`\nDone. created=${created} updated=${updated} skipped=${skipped}`,
	);
}

main().catch((err) => {
	console.error(err instanceof Error ? err.message : err);
	process.exit(1);
});