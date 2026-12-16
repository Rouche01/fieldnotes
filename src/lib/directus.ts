import { createDirectus, readItems, rest, staticToken } from '@directus/sdk';
import { getDirectusConfig } from './config';
import type { FieldNoteRaw } from './types';

type Schema = {
	fieldnotes: FieldNoteRaw[];
};

const FIELDS = [
	'id',
	'title',
	'slug',
	'status',
	'published_at',
	'summary',
	'body',
	'tags',
	'cover_image.id',
	'cover_image.filename_download',
	'cover_image.type',
	'canonical_url',
	'series.id',
	'series.name',
	'series.slug',
	'series.description',
	'series.kind',
	'series_part',
] as const;

function client() {
	const { url, token } = getDirectusConfig();
	return createDirectus<Schema>(url).with(staticToken(token)).with(rest());
}

/** Published notes with published_at <= now, newest first. Fails loud on errors. */
export async function fetchPublishedFieldNotes(): Promise<FieldNoteRaw[]> {
	const now = new Date().toISOString();
	const directus = client();

	try {
		const rows = await directus.request(
			readItems('fieldnotes', {
				fields: [...FIELDS],
				filter: {
					_and: [
						{ status: { _eq: 'published' } },
						{ published_at: { _nnull: true } },
						{ published_at: { _lte: now } },
					],
				},
				sort: ['-published_at'],
				limit: -1,
			}),
		);
		return (rows ?? []).filter((p) => Boolean(p.slug));
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		throw new Error(
			`Directus unreachable or query failed — refusing empty deploy.\n${message}`,
			{ cause: err },
		);
	}
}

export function coverImageId(
	cover: FieldNoteRaw['cover_image'],
): { id: string; filename?: string | null } | null {
	if (!cover) return null;
	if (typeof cover === 'string') return { id: cover };
	if (cover.id) return { id: cover.id, filename: cover.filename_download };
	return null;
}

export function normalizeTags(tags: FieldNoteRaw['tags']): string[] {
	if (!tags) return [];
	if (Array.isArray(tags)) {
		return tags.map((t) => String(t).trim()).filter(Boolean);
	}
	if (typeof tags === 'string') {
		const trimmed = tags.trim();
		if (!trimmed) return [];
		try {
			const parsed = JSON.parse(trimmed) as unknown;
			if (Array.isArray(parsed)) {
				return parsed.map((t) => String(t).trim()).filter(Boolean);
			}
		} catch {
			/* CSV */
		}
		return trimmed
			.split(',')
			.map((t) => t.trim())
			.filter(Boolean);
	}
	return [];
}
