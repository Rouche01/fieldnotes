import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
	collectAssetIds,
	downloadAsset,
	ensureMockCover,
	rewriteAssetUrls,
} from './assets';
import { getDirectusConfig, useMock } from './config';
import { coverImageId, fetchPublishedFieldNotes, normalizeTags } from './directus';
import { normalizeSeries } from './series';
import type { FieldNote, FieldNoteRaw } from './types';
import { mockFieldNotes } from '../fixtures/fieldnotes';
import { bootstrapEnvAndTls } from './tls';

// process.cwd() — not import.meta.url — so Astro prerender bundles still resolve
// to the repo root (bundled chunks live under dist/, which breaks ../.. from URL).
const ROOT = process.cwd();
export const MEDIA_DIR = path.join(ROOT, 'public', 'media');
export const GENERATED_POSTS_PATH = path.join(ROOT, 'src', 'data', 'generated', 'posts.json');

async function materializeRawNotes(raw: FieldNoteRaw[]): Promise<FieldNote[]> {
	const { url, token } = getDirectusConfig();
	const idToLocal = new Map<string, string>();

	const needed = new Set<string>();
	for (const note of raw) {
		const cover = coverImageId(note.cover_image);
		if (cover) needed.add(cover.id.toLowerCase());
		for (const id of collectAssetIds(note.body)) needed.add(id);
		for (const id of collectAssetIds(note.summary)) needed.add(id);
	}

	for (const id of needed) {
		const rawNote = raw.find((n) => coverImageId(n.cover_image)?.id.toLowerCase() === id);
		const hint = rawNote ? coverImageId(rawNote.cover_image)?.filename : null;
		const local = await downloadAsset({
			baseUrl: url,
			token,
			fileId: id,
			mediaDir: MEDIA_DIR,
			filenameHint: hint,
		});
		idToLocal.set(id, local);
	}

	return raw.map((note) => {
		const cover = coverImageId(note.cover_image);
		const coverLocal = cover ? (idToLocal.get(cover.id.toLowerCase()) ?? null) : null;
		return {
			id: String(note.id),
			title: note.title,
			slug: note.slug,
			status: note.status,
			published_at: note.published_at,
			summary: note.summary ? rewriteAssetUrls(note.summary, idToLocal) : null,
			body: note.body ? rewriteAssetUrls(note.body, idToLocal) : null,
			tags: normalizeTags(note.tags),
			cover_image: coverLocal,
			canonical_url: note.canonical_url,
			series: normalizeSeries(note.series),
			series_part:
				typeof note.series_part === 'number' && Number.isFinite(note.series_part)
					? note.series_part
					: null,
		} satisfies FieldNote;
	});
}

export async function materializePosts(): Promise<FieldNote[]> {
	bootstrapEnvAndTls();
	await mkdir(path.dirname(GENERATED_POSTS_PATH), { recursive: true });
	await mkdir(MEDIA_DIR, { recursive: true });

	let posts: FieldNote[];

	if (useMock()) {
		console.log('[materialize] USE_MOCK=1 — using fixtures (not for CI)');
		await ensureMockCover(MEDIA_DIR);
		posts = mockFieldNotes;
	} else {
		console.log('[materialize] Fetching published fieldnotes from Directus…');
		const raw = await fetchPublishedFieldNotes();
		if (raw.length === 0) {
			console.warn('[materialize] Zero published notes — site will build empty listings');
		}
		posts = await materializeRawNotes(raw);
		console.log(
			`[materialize] ${posts.length} note(s), assets under public/media/`,
		);
	}

	// Belt-and-suspenders: never write drafts / future posts into the build input.
	const now = Date.now();
	posts = posts.filter((p) => {
		if (p.status !== 'published') return false;
		if (!p.published_at) return false;
		const t = Date.parse(p.published_at);
		return Number.isFinite(t) && t <= now;
	});

	await writeFile(GENERATED_POSTS_PATH, `${JSON.stringify(posts, null, 2)}\n`, 'utf8');
	return posts;
}
