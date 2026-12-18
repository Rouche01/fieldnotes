/**
 * Parse a local draft markdown file and upsert it into Directus `fieldnotes`.
 * Callers (CLI, MCP) share this module so stdout stays free for protocols.
 */

import { access, readFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import { bootstrapEnvAndTls } from '../../src/lib/tls';
import {
	findSeriesIdBySlug,
	importFileFromUrl,
	uploadLocalFile,
	upsertFieldNote,
} from './directus-rest';

export const REPO_ROOT = resolve(import.meta.dirname, '../..');
export const DRAFTS_ROOT = join(REPO_ROOT, 'drafts');

export type DraftFrontmatter = {
	title?: unknown;
	slug?: unknown;
	status?: unknown;
	published_at?: unknown;
	summary?: unknown;
	tags?: unknown;
	canonical_url?: unknown;
	series?: unknown;
	series_part?: unknown;
	cover_image?: unknown;
};

export type PublishDraftResult = {
	slug: string;
	dryRun: boolean;
	payload: Record<string, unknown>;
	action?: 'created' | 'updated';
};

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

function asTrimmedString(value: unknown): string {
	if (value === null || value === undefined) return '';
	if (typeof value === 'string') return value.trim();
	return String(value).trim();
}

function parseTags(value: unknown): string[] {
	if (!value) return [];
	if (Array.isArray(value)) {
		return value.map((t) => String(t).trim()).filter(Boolean);
	}
	if (typeof value === 'string') {
		return value
			.split(',')
			.map((t) => t.trim())
			.filter(Boolean);
	}
	throw new Error('tags must be a YAML array or comma-separated string');
}

function parseNullableString(value: unknown): string | null {
	if (value === null || value === undefined) return null;
	const s = asTrimmedString(value);
	if (!s || s.toLowerCase() === 'null') return null;
	return s;
}

function parseStatus(value: unknown): 'draft' | 'published' {
	const status = asTrimmedString(value) || 'draft';
	if (status === 'draft' || status === 'published') return status;
	throw new Error(`status must be "draft" or "published" (got "${status}")`);
}

function parseSeriesPart(value: unknown): number | null {
	if (value === null || value === undefined) return null;
	if (typeof value === 'number' && Number.isInteger(value)) return value;
	const n = Number(asTrimmedString(value));
	if (!Number.isInteger(n) || n < 1) {
		throw new Error('series_part must be a positive integer');
	}
	return n;
}

function assertPublishableTimestamp(
	status: 'draft' | 'published',
	published_at: string | null,
): void {
	if (status !== 'published') return;
	if (!published_at) {
		throw new Error('published_at is required when status is "published"');
	}
	const t = Date.parse(published_at);
	if (!Number.isFinite(t)) {
		throw new Error(`published_at must be a valid ISO8601 timestamp (got "${published_at}")`);
	}
	if (t > Date.now()) {
		throw new Error(
			`published_at is in the future (${published_at}); site builds only include published notes with published_at <= now`,
		);
	}
}

export function splitDraftFile(source: string): {
	frontmatter: DraftFrontmatter;
	body: string;
} {
	const match = source.match(FRONTMATTER_RE);
	if (!match) {
		throw new Error('Draft must start with YAML frontmatter (--- ... ---)');
	}
	const frontmatter = parseYaml(match[1]!) as DraftFrontmatter;
	if (!frontmatter || typeof frontmatter !== 'object') {
		throw new Error('Frontmatter must be a YAML object');
	}
	return { frontmatter, body: match[2] ?? '' };
}

async function resolveCoverPath(
	cover: string,
	draftPath: string,
): Promise<string> {
	if (/^https?:\/\//i.test(cover)) {
		throw new Error('resolveCoverPath expected a local path, not a URL');
	}
	const candidates = isAbsolute(cover)
		? [cover]
		: [
				resolve(dirname(draftPath), cover),
				resolve(DRAFTS_ROOT, cover),
				resolve(DRAFTS_ROOT, 'assets', cover),
				resolve(REPO_ROOT, cover),
			];
	for (const candidate of candidates) {
		try {
			await access(candidate);
			return candidate;
		} catch {
			// try next
		}
	}
	throw new Error(
		`cover_image not found: "${cover}" (tried ${candidates.join(', ')})`,
	);
}

async function resolveCoverId(
	coverRaw: string | null,
	title: string,
	draftPath: string,
): Promise<string | null> {
	if (!coverRaw) return null;
	if (/^https?:\/\//i.test(coverRaw)) {
		return importFileFromUrl(coverRaw, `cover: ${title}`);
	}
	const filePath = await resolveCoverPath(coverRaw, draftPath);
	return uploadLocalFile(filePath, `cover: ${title}`);
}

export async function buildPayloadFromDraft(
	draftPath: string,
	source: string,
	options: { resolveCover: boolean },
): Promise<Record<string, unknown>> {
	const { frontmatter, body } = splitDraftFile(source);

	const title = asTrimmedString(frontmatter.title);
	const slug = asTrimmedString(frontmatter.slug);
	const status = parseStatus(frontmatter.status);
	const summary = asTrimmedString(frontmatter.summary);
	const tags = parseTags(frontmatter.tags);
	const canonical_url = parseNullableString(frontmatter.canonical_url);
	const seriesSlug = parseNullableString(frontmatter.series);
	const series_part = parseSeriesPart(frontmatter.series_part);
	const coverRaw = parseNullableString(frontmatter.cover_image);

	if (!title) throw new Error('title is required');
	if (!slug) throw new Error('slug is required');

	let published_at = parseNullableString(frontmatter.published_at);
	if (status === 'draft') {
		published_at = published_at ?? null;
	}
	assertPublishableTimestamp(status, published_at);

	const payload: Record<string, unknown> = {
		title,
		slug,
		status,
		summary,
		body: body.trim(),
		tags,
		published_at,
	};
	if (canonical_url) payload.canonical_url = canonical_url;

	if (seriesSlug) {
		const seriesId = await findSeriesIdBySlug(seriesSlug);
		if (!seriesId) {
			throw new Error(
				`series slug not found in Directus: "${seriesSlug}" (run setup:series / create the series first)`,
			);
		}
		payload.series = seriesId;
		if (series_part !== null) payload.series_part = series_part;
	}

	if (options.resolveCover && coverRaw) {
		const coverId = await resolveCoverId(coverRaw, title, draftPath);
		if (coverId) payload.cover_image = coverId;
	} else if (coverRaw && !options.resolveCover) {
		payload.cover_image = coverRaw.startsWith('http')
			? `(import url: ${coverRaw})`
			: `(local file: ${coverRaw})`;
	}

	return payload;
}

export async function publishDraft(opts: {
	draftPath: string;
	dryRun: boolean;
}): Promise<PublishDraftResult> {
	bootstrapEnvAndTls(REPO_ROOT);

	const draftPath = resolve(opts.draftPath);
	const source = await readFile(draftPath, 'utf8');
	const payload = await buildPayloadFromDraft(draftPath, source, {
		resolveCover: !opts.dryRun,
	});
	const slug = String(payload.slug);

	if (opts.dryRun) {
		return { slug, dryRun: true, payload };
	}

	const action = await upsertFieldNote(payload);
	return { slug, dryRun: false, payload, action };
}
