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

import { bootstrapEnvAndTls } from '../src/lib/tls';

bootstrapEnvAndTls();

const COLLECTION = 'fieldnotes';
const DEVTO_USERNAME = (process.env.DEVTO_USERNAME ?? 'rouche01').trim();
const DRY_RUN =
	process.env.DRY_RUN === '1' || process.env.DRY_RUN === 'true';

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

type FieldNoteItem = {
	id: string;
	slug: string;
};

function requireEnv(name: string): string {
	const value = process.env[name]?.trim();
	if (!value) throw new Error(`Missing required env var ${name}`);
	return value;
}

function baseUrl(): string {
	return requireEnv('DIRECTUS_URL').replace(/\/$/, '');
}

function authHeaders(json = true): HeadersInit {
	const headers: Record<string, string> = {
		Authorization: `Bearer ${requireEnv('DIRECTUS_TOKEN')}`,
	};
	if (json) headers['Content-Type'] = 'application/json';
	return headers;
}

async function api<T = unknown>(
	method: string,
	path: string,
	body?: unknown,
): Promise<{ ok: boolean; status: number; data: T | null; raw: unknown }> {
	let res: Response;
	try {
		res = await fetch(`${baseUrl()}${path}`, {
			method,
			headers: authHeaders(body !== undefined),
			body: body === undefined ? undefined : JSON.stringify(body),
		});
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		throw new Error(`Request ${method} ${path} failed — ${message}`, {
			cause: err,
		});
	}

	const text = await res.text();
	let raw: unknown = null;
	if (text) {
		try {
			raw = JSON.parse(text);
		} catch {
			raw = text;
		}
	}
	const data =
		raw && typeof raw === 'object' && raw !== null && 'data' in raw
			? ((raw as { data: T }).data ?? null)
			: null;
	return { ok: res.ok, status: res.status, data, raw };
}

function fail(action: string, status: number, raw: unknown): never {
	throw new Error(
		`${action} failed (${status}): ${typeof raw === 'string' ? raw : JSON.stringify(raw, null, 2)}`,
	);
}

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

async function findBySlug(slug: string): Promise<FieldNoteItem | null> {
	const qs = new URLSearchParams({
		'filter[slug][_eq]': slug,
		fields: 'id,slug',
		limit: '1',
	});
	const res = await api<FieldNoteItem[]>('GET', `/items/${COLLECTION}?${qs}`);
	if (!res.ok) fail(`GET fieldnotes by slug=${slug}`, res.status, res.raw);
	return res.data?.[0] ?? null;
}

async function importCover(url: string, title: string): Promise<string | null> {
	const res = await api<{ id: string }>('POST', '/files/import', {
		url,
		data: {
			title: `devto-cover: ${title}`.slice(0, 255),
		},
	});
	if (!res.ok) {
		console.warn(`  cover import failed (${res.status}) — continuing without cover`);
		return null;
	}
	return res.data?.id ?? null;
}

async function upsertNote(payload: {
	title: string;
	slug: string;
	status: 'published';
	published_at: string;
	summary: string;
	body: string;
	tags: string[];
	canonical_url: string | null;
	cover_image: string | null;
}): Promise<'created' | 'updated'> {
	const existing = await findBySlug(payload.slug);
	if (existing) {
		const res = await api('PATCH', `/items/${COLLECTION}/${existing.id}`, payload);
		if (!res.ok) fail(`PATCH fieldnotes/${existing.id}`, res.status, res.raw);
		return 'updated';
	}
	const res = await api('POST', `/items/${COLLECTION}`, payload);
	if (!res.ok) fail(`POST fieldnotes`, res.status, res.raw);
	return 'created';
}

async function main(): Promise<void> {
	console.log(
		`DEV.to → Directus import (user=${DEVTO_USERNAME}, dry_run=${DRY_RUN})`,
	);
	console.log(`Directus: ${baseUrl()}`);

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
			coverId = await importCover(coverUrl, full.title);
			if (coverId) console.log(`  cover → ${coverId}`);
		}

		const action = await upsertNote({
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
