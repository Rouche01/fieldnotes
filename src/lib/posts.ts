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
 * All published notes (newest first). Prefers `src/data/generated/posts.json`
 * from `npm run materialize`. In mock mode, falls back to fixtures.
 */
export async function getAllPosts(): Promise<FieldNote[]> {
	const generated = await readGenerated();
	if (generated) return generated;

	if (useMock()) return mockFieldNotes;

	// Dev convenience: materialize on first read if the pre-step was skipped.
	if (import.meta.env.DEV) {
		return materializePosts();
	}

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
