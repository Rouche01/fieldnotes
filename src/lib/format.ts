import type { FieldNote } from './types';

export function formatDate(iso: string | null): string {
	if (!iso) return '';
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return iso;
	const y = d.getUTCFullYear();
	const m = String(d.getUTCMonth() + 1).padStart(2, '0');
	const day = String(d.getUTCDate()).padStart(2, '0');
	return `${y}-${m}-${day}`;
}

export function readingMinutes(body: string | null): number {
	const words = (body ?? '').trim().split(/\s+/).filter(Boolean).length;
	return Math.max(1, Math.round(words / 220));
}

/** Newest-first list → field-note numbers ascending with age (001 oldest). */
export function noteNumber(postsNewestFirst: FieldNote[], index: number): string {
	const n = postsNewestFirst.length - index;
	return String(n).padStart(3, '0');
}

export function noteNumberForSlug(postsNewestFirst: FieldNote[], slug: string): string {
	const index = postsNewestFirst.findIndex((p) => p.slug === slug);
	if (index < 0) return '000';
	return noteNumber(postsNewestFirst, index);
}
