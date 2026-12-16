import type { FieldNote, SeriesKind, SeriesRef } from './types';

const KIND_LABEL: Record<SeriesKind, string> = {
	project: 'Project',
	experiment: 'Experiment',
	concept: 'Concept',
};

export function seriesKindLabel(kind: SeriesKind | null | undefined): string | null {
	if (!kind) return null;
	return KIND_LABEL[kind] ?? null;
}

export function normalizeSeries(raw: unknown): SeriesRef | null {
	if (!raw || typeof raw === 'string') return null;
	if (typeof raw !== 'object') return null;
	const s = raw as {
		id?: string;
		name?: string;
		slug?: string;
		description?: string | null;
		kind?: string | null;
	};
	if (!s.id || !s.slug || !s.name) return null;
	const kind = s.kind;
	return {
		id: String(s.id),
		name: s.name,
		slug: s.slug,
		description: s.description ?? null,
		kind:
			kind === 'project' || kind === 'experiment' || kind === 'concept' ? kind : null,
	};
}

/** Notes in a series, ascending by series_part then published_at. */
export function getSeriesParts(posts: FieldNote[], seriesSlug: string): FieldNote[] {
	return posts
		.filter((p) => p.series?.slug === seriesSlug && p.series_part != null)
		.sort((a, b) => {
			const pa = a.series_part ?? 0;
			const pb = b.series_part ?? 0;
			if (pa !== pb) return pa - pb;
			return (a.published_at ?? '').localeCompare(b.published_at ?? '');
		});
}

export function getAllSeries(posts: FieldNote[]): SeriesRef[] {
	const map = new Map<string, SeriesRef>();
	for (const post of posts) {
		if (post.series) map.set(post.series.slug, post.series);
	}
	return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

const SERIES_STRIP_MAX = 4;

/**
 * Capped strip around the current part (max 4).
 * Full list lives on /series/<slug>/.
 */
export function seriesNeighborStrip(
	parts: FieldNote[],
	currentSlug: string,
	max = SERIES_STRIP_MAX,
): FieldNote[] {
	const i = parts.findIndex((p) => p.slug === currentSlug);
	if (i < 0) return [];
	if (parts.length <= max) return parts;
	const start = Math.max(
		0,
		Math.min(i - Math.floor((max - 1) / 2), parts.length - max),
	);
	return parts.slice(start, start + max);
}

export function seriesPrevNext(
	parts: FieldNote[],
	currentSlug: string,
): { prev: FieldNote | null; next: FieldNote | null } {
	const i = parts.findIndex((p) => p.slug === currentSlug);
	if (i < 0) return { prev: null, next: null };
	return {
		prev: parts[i - 1] ?? null,
		next: parts[i + 1] ?? null,
	};
}

export function formatSeriesPart(n: number | null | undefined): string {
	if (n == null || Number.isNaN(n)) return '';
	return String(Math.trunc(n)).padStart(2, '0');
}
