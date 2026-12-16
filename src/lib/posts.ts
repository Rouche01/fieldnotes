import { readFile } from 'node:fs/promises';
import { GENERATED_POSTS_PATH, materializePosts } from './materialize';
import { useMock } from './config';
import { mockFieldNotes } from '../fixtures/fieldnotes';
import type { FieldNote } from './types';

async function readGenerated(): Promise<FieldNote[] | null> {
	try {
		const raw = await readFile(GENERATED_POSTS_PATH, 'utf8');
		return JSON.parse(raw) as FieldNote[];
	} catch {
		return null;
	}
}

/**
 * All published notes (newest first).
 *
 * - `astro dev`: refresh from Directus on each load (CMS edits show up after refresh).
 *   Falls back to `posts.json` if Directus is unreachable.
 * - `astro build`: uses `src/data/generated/posts.json` from `npm run materialize`.
 */
export async function getAllPosts(): Promise<FieldNote[]> {
	if (useMock()) {
		return mockFieldNotes;
	}

	if (import.meta.env.DEV) {
		try {
			return await materializePosts();
		} catch (err) {
			const cached = await readGenerated();
			if (cached) {
				console.warn(
					'[posts] Directus refresh failed — using cached posts.json.',
					err instanceof Error ? err.message : err,
				);
				return cached;
			}
			throw err;
		}
	}

	const generated = await readGenerated();
	if (generated) return generated;

	throw new Error(
		`Missing ${GENERATED_POSTS_PATH}. Run \`npm run materialize\` before \`astro build\`.`,
	);
}

export async function getPostBySlug(slug: string): Promise<FieldNote | null> {
	const posts = await getAllPosts();
	return posts.find((p) => p.slug === slug) ?? null;
}

export async function getAllTags(): Promise<string[]> {
	const posts = await getAllPosts();
	const tags = new Set<string>();
	for (const post of posts) {
		for (const tag of post.tags) tags.add(tag);
	}
	return [...tags].sort((a, b) => a.localeCompare(b));
}

export async function getPostsByTag(tag: string): Promise<FieldNote[]> {
	const posts = await getAllPosts();
	return posts.filter((p) => p.tags.includes(tag));
}

export type { FieldNote };
