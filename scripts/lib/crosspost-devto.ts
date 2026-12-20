/**
 * Explicit Field Notes → DEV.to cross-post for one slug.
 * Never runs from publish_draft. Callers must pass a slug.
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { coverImageId, normalizeTags } from '../../src/lib/directus';
import { absoluteUrl, SITE } from '../../src/lib/site';
import { bootstrapEnvAndTls } from '../../src/lib/tls';
import type { FieldNoteRaw } from '../../src/lib/types';
import { normalizeSeries } from '../../src/lib/series';
import { assertSlug } from './drafts';
import {
	directusApi,
	directusFail,
	FIELDNOTES_COLLECTION,
} from './directus-rest';
import {
	createDevtoArticle,
	hasDevtoApiKey,
	isDevtoPublished,
	listMyDevtoArticles,
	listPublicDevtoArticles,
	updateDevtoArticle,
	type DevtoArticleSummary,
	type DevtoArticleWrite,
} from './devto-api';
import { REPO_ROOT } from './publish-draft';

export const CROSSPOST_ROOT = join(REPO_ROOT, '.crosspost');
export const DEVTO_MAP_PATH = join(CROSSPOST_ROOT, 'devto.json');

const NOTE_FIELDS = [
	'id',
	'title',
	'slug',
	'status',
	'published_at',
	'summary',
	'body',
	'tags',
	'canonical_url',
	'series.id',
	'series.name',
	'series.slug',
	'series.description',
	'series.kind',
	'series_part',
	'cover_image.id',
	'cover_image.filename_download',
	'cover_image.type',
].join(',');

type DevtoMapEntry = {
	id: number;
	url: string;
	canonical_url: string;
	updated_at: string;
};

type DevtoMap = Record<string, DevtoMapEntry>;

export type CrosspostDevtoResult = {
	slug: string;
	dryRun: boolean;
	canonicalUrl: string;
	live: boolean;
	action: 'create' | 'update';
	publishOnDevto: boolean;
	existing: {
		id: number;
		url: string;
		published: boolean;
	} | null;
	warnings: string[];
	payload: DevtoArticleWrite;
	devto?: {
		id: number;
		url: string;
		published: boolean;
	};
};

function asTrimmed(value: unknown): string {
	if (value === null || value === undefined) return '';
	return String(value).trim();
}

function normalizeCanonical(url: string | null | undefined): string {
	const raw = (url ?? '').trim();
	if (!raw) return '';
	try {
		const parsed = new URL(raw);
		parsed.hash = '';
		parsed.search = '';
		const path = parsed.pathname.replace(/\/+$/, '') || '/';
		return `${parsed.origin}${path}/`;
	} catch {
		return raw.replace(/\/+$/, '') + '/';
	}
}

function fieldNoteCanonical(slug: string): string {
	return absoluteUrl(`/${slug}/`);
}

function isPublishedNote(note: FieldNoteRaw): boolean {
	if (note.status !== 'published' || !note.published_at) return false;
	const t = Date.parse(note.published_at);
	return Number.isFinite(t) && t <= Date.now();
}

function extFromCover(note: FieldNoteRaw): string {
	const cover = note.cover_image;
	if (cover && typeof cover === 'object') {
		const name = cover.filename_download ?? '';
		const dot = name.lastIndexOf('.');
		if (dot >= 0) return name.slice(dot).toLowerCase();
		const mime = (cover.type ?? '').toLowerCase();
		if (mime.includes('png')) return '.png';
		if (mime.includes('webp')) return '.webp';
		if (mime.includes('gif')) return '.gif';
		if (mime.includes('svg')) return '.svg';
		if (mime.includes('avif')) return '.avif';
	}
	return '.jpg';
}

function coverPublicUrl(note: FieldNoteRaw): string | null {
	const cover = coverImageId(note.cover_image);
	if (!cover) return null;
	return absoluteUrl(`/media/${cover.id.toLowerCase()}${extFromCover(note)}`);
}

function absolutizeBody(markdown: string): string {
	const origin = SITE.url.replace(/\/$/, '');
	return markdown
		.replaceAll('](/media/', `](${origin}/media/`)
		.replaceAll('src="/media/', `src="${origin}/media/`)
		.replaceAll("src='/media/", `src='${origin}/media/`);
}

/** DEV tags: max 4, alphanumeric, ≤30 chars. Hyphens are stripped. */
export function tagsForDevto(tags: string[]): {
	tags: string[];
	warnings: string[];
} {
	const warnings: string[] = [];
	const out: string[] = [];
	const seen = new Set<string>();

	for (const raw of tags) {
		const stripped = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
		if (!stripped) {
			warnings.push(`Dropped tag "${raw}" — DEV.to tags must be letters or digits`);
			continue;
		}
		const clipped = stripped.slice(0, 30);
		if (clipped !== stripped) {
			warnings.push(`Clipped tag "${raw}" to 30 characters`);
		}
		if (clipped !== raw.toLowerCase()) {
			warnings.push(`Mapped tag "${raw}" → "${clipped}" for DEV.to`);
		}
		if (seen.has(clipped)) continue;
		seen.add(clipped);
		out.push(clipped);
	}

	if (out.length > 4) {
		warnings.push(
			`DEV.to allows 4 tags; using ${out.slice(0, 4).join(', ')} and dropping ${out.slice(4).join(', ')}`,
		);
	}

	return { tags: out.slice(0, 4), warnings };
}

async function fetchPublishedNote(slug: string): Promise<FieldNoteRaw> {
	const qs = new URLSearchParams({
		'filter[slug][_eq]': slug,
		fields: NOTE_FIELDS,
		limit: '1',
	});
	const res = await directusApi<FieldNoteRaw[]>(
		'GET',
		`/items/${FIELDNOTES_COLLECTION}?${qs}`,
	);
	if (!res.ok) {
		directusFail(`GET fieldnotes by slug=${slug}`, res.status, res.raw);
	}
	const note = res.data?.[0];
	if (!note) throw new Error(`No Directus fieldnotes item for slug=${slug}`);
	if (!isPublishedNote(note)) {
		throw new Error(
			`Field Note "${slug}" is not live in Directus (status=${note.status}, published_at=${note.published_at ?? 'null'}). Publish it there first.`,
		);
	}
	return note;
}

async function checkLiveCanonical(canonicalUrl: string): Promise<boolean> {
	try {
		const res = await fetch(canonicalUrl, { method: 'GET', redirect: 'follow' });
		return res.ok;
	} catch {
		return false;
	}
}

async function readMap(): Promise<DevtoMap> {
	try {
		const raw = await readFile(DEVTO_MAP_PATH, 'utf8');
		const parsed = JSON.parse(raw) as unknown;
		if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
		return parsed as DevtoMap;
	} catch {
		return {};
	}
}

async function writeMap(map: DevtoMap): Promise<void> {
	await mkdir(CROSSPOST_ROOT, { recursive: true });
	await writeFile(DEVTO_MAP_PATH, `${JSON.stringify(map, null, 2)}\n`, 'utf8');
}

function matchExisting(
	articles: DevtoArticleSummary[],
	opts: { slug: string; canonicalUrl: string; mappedId?: number },
): DevtoArticleSummary | null {
	if (opts.mappedId) {
		const byId = articles.find((a) => a.id === opts.mappedId);
		if (byId) return byId;
	}
	const want = normalizeCanonical(opts.canonicalUrl);
	const byCanonical = articles.find(
		(a) => normalizeCanonical(a.canonical_url) === want,
	);
	if (byCanonical) return byCanonical;
	return articles.find((a) => a.slug === opts.slug) ?? null;
}

function bodyWarnings(body: string): string[] {
	const warnings: string[] = [];
	if (/\/assets\/[0-9a-f-]{36}/i.test(body)) {
		warnings.push(
			'Body still contains Directus /assets/ URLs. Rewrite those to public /media/ URLs before cross-posting so DEV.to can fetch the images.',
		);
	}
	if (body.trimStart().startsWith('---')) {
		warnings.push(
			'Body starts with --- ; DEV.to may treat that as article front matter.',
		);
	}
	return warnings;
}

export async function crosspostDevto(opts: {
	slug: string;
	dryRun: boolean;
	publish: boolean;
}): Promise<CrosspostDevtoResult> {
	bootstrapEnvAndTls(REPO_ROOT);

	const slug = assertSlug(opts.slug);
	const note = await fetchPublishedNote(slug);
	const canonicalUrl = fieldNoteCanonical(slug);
	const live = await checkLiveCanonical(canonicalUrl);
	const warnings: string[] = [];

	if (!live) {
		warnings.push(
			`Live URL is not reachable yet: ${canonicalUrl}. Wait for the Pages deploy before writing to DEV.to.`,
		);
	}

	const mappedTags = tagsForDevto(normalizeTags(note.tags));
	warnings.push(...mappedTags.warnings);

	const body = absolutizeBody(asTrimmed(note.body));
	if (!body) throw new Error(`Field Note "${slug}" has an empty body`);
	warnings.push(...bodyWarnings(body));

	const series = normalizeSeries(note.series);
	const mainImage = coverPublicUrl(note);
	if (mainImage) {
		const coverLive = await checkLiveCanonical(mainImage);
		if (!coverLive) {
			warnings.push(`Cover URL is not reachable yet: ${mainImage}`);
		}
	}

	let existing: DevtoArticleSummary | null = null;
	const username = (process.env.DEVTO_USERNAME ?? 'rouche01').trim();
	if (hasDevtoApiKey()) {
		const map = await readMap();
		const articles = await listMyDevtoArticles();
		existing = matchExisting(articles, {
			slug,
			canonicalUrl,
			mappedId: map[slug]?.id,
		});
	} else if (!opts.dryRun) {
		throw new Error('Missing required env var DEVTO_API_KEY');
	} else {
		const articles = await listPublicDevtoArticles(username);
		existing = matchExisting(articles, { slug, canonicalUrl });
		warnings.push(
			'DEVTO_API_KEY is unset — dry-run matched public DEV.to articles only (drafts are hidden).',
		);
	}

	const existingPublished = existing ? isDevtoPublished(existing) : false;
	const publishOnDevto = existingPublished || opts.publish;
	const action: 'create' | 'update' = existing ? 'update' : 'create';

	const payload: DevtoArticleWrite = {
		title: asTrimmed(note.title),
		body_markdown: body,
		published: publishOnDevto,
		tags: mappedTags.tags,
		canonical_url: canonicalUrl,
		description: asTrimmed(note.summary),
		series: series?.name ?? null,
		main_image: mainImage,
	};

	const result: CrosspostDevtoResult = {
		slug,
		dryRun: opts.dryRun,
		canonicalUrl,
		live,
		action,
		publishOnDevto,
		existing: existing
			? {
					id: existing.id,
					url: existing.url,
					published: existingPublished,
				}
			: null,
		warnings,
		payload,
	};

	if (opts.dryRun) return result;

	if (!live) {
		throw new Error(
			`Refusing to cross-post "${slug}" until ${canonicalUrl} returns HTTP 200.`,
		);
	}
	if (mainImage && warnings.some((w) => w.startsWith('Cover URL is not reachable'))) {
		throw new Error(
			`Refusing to cross-post "${slug}" until the cover is live at ${mainImage}.`,
		);
	}

	const written = existing
		? await updateDevtoArticle(existing.id, payload)
		: await createDevtoArticle(payload);

	const map = await readMap();
	map[slug] = {
		id: written.id,
		url: written.url,
		canonical_url: canonicalUrl,
		updated_at: new Date().toISOString(),
	};
	await writeMap(map);

	result.devto = {
		id: written.id,
		url: written.url,
		published: isDevtoPublished(written) || publishOnDevto,
	};
	return result;
}
