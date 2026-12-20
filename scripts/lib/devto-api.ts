/**
 * Minimal DEV.to / Forem API client for explicit Field Notes cross-posts.
 * Requires DEVTO_API_KEY for authenticated reads and writes.
 */

import { requireEnv } from './directus-rest';

export const DEVTO_API_BASE = (
	process.env.DEVTO_API_BASE?.trim() || 'https://dev.to'
).replace(/\/$/, '');

export type DevtoArticleSummary = {
	id: number;
	title: string;
	slug: string;
	url: string;
	canonical_url: string | null;
	published_at: string | null;
};

export type DevtoArticleWrite = {
	title: string;
	body_markdown: string;
	published: boolean;
	tags: string[];
	canonical_url: string;
	description: string;
	series?: string | null;
	main_image?: string | null;
};

export type DevtoArticleResult = DevtoArticleSummary & {
	published?: boolean;
};

function apiKey(): string {
	return requireEnv('DEVTO_API_KEY');
}

function headers(json = false): HeadersInit {
	const out: Record<string, string> = {
		'api-key': apiKey(),
		Accept: 'application/vnd.forem.api-v1+json',
	};
	if (json) out['Content-Type'] = 'application/json';
	return out;
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

async function devtoFetch(path: string, init: RequestInit = {}): Promise<Response> {
	const maxAttempts = 6;
	for (let attempt = 1; attempt <= maxAttempts; attempt++) {
		const res = await fetch(`${DEVTO_API_BASE}${path}`, init);
		if (res.status === 429) {
			const wait = Math.min(30_000, 1000 * 2 ** (attempt - 1));
			console.warn(
				`DEV.to 429 on ${path} — waiting ${wait}ms (attempt ${attempt}/${maxAttempts})`,
			);
			await sleep(wait);
			continue;
		}
		return res;
	}
	throw new Error(`DEV.to ${path} failed after ${maxAttempts} retries (rate limited)`);
}

async function readJson<T>(res: Response, action: string): Promise<T> {
	const text = await res.text();
	let raw: unknown = null;
	if (text) {
		try {
			raw = JSON.parse(text);
		} catch {
			raw = text;
		}
	}
	if (!res.ok) {
		throw new Error(
			`${action} failed (${res.status}): ${typeof raw === 'string' ? raw : JSON.stringify(raw, null, 2)}`,
		);
	}
	return raw as T;
}

export function hasDevtoApiKey(): boolean {
	return Boolean(process.env.DEVTO_API_KEY?.trim());
}

export function isDevtoPublished(article: {
	published?: boolean;
	published_at?: string | null;
}): boolean {
	if (typeof article.published === 'boolean') return article.published;
	return Boolean(article.published_at);
}

export async function listMyDevtoArticles(): Promise<DevtoArticleSummary[]> {
	const out: DevtoArticleSummary[] = [];
	let page = 1;
	for (;;) {
		const qs = new URLSearchParams({
			page: String(page),
			per_page: '100',
		});
		const res = await devtoFetch(`/api/articles/me/all?${qs}`, {
			headers: headers(),
		});
		const batch = await readJson<DevtoArticleSummary[]>(
			res,
			'GET /api/articles/me/all',
		);
		out.push(...batch);
		if (batch.length < 100) break;
		page += 1;
	}
	return out;
}

/** Public published articles for dry-run matching when no API key is set. */
export async function listPublicDevtoArticles(
	username: string,
): Promise<DevtoArticleSummary[]> {
	const out: DevtoArticleSummary[] = [];
	let page = 1;
	for (;;) {
		const url = new URL(`${DEVTO_API_BASE}/api/articles`);
		url.searchParams.set('username', username);
		url.searchParams.set('per_page', '100');
		url.searchParams.set('page', String(page));
		const res = await fetch(url);
		const batch = await readJson<DevtoArticleSummary[]>(
			res,
			`GET /api/articles?username=${username}`,
		);
		out.push(...batch);
		if (batch.length < 100) break;
		page += 1;
	}
	return out;
}

export async function createDevtoArticle(
	article: DevtoArticleWrite,
): Promise<DevtoArticleResult> {
	const res = await devtoFetch('/api/articles', {
		method: 'POST',
		headers: headers(true),
		body: JSON.stringify({ article }),
	});
	return readJson<DevtoArticleResult>(res, 'POST /api/articles');
}

export async function updateDevtoArticle(
	id: number,
	article: DevtoArticleWrite,
): Promise<DevtoArticleResult> {
	const res = await devtoFetch(`/api/articles/${id}`, {
		method: 'PUT',
		headers: headers(true),
		body: JSON.stringify({ article }),
	});
	return readJson<DevtoArticleResult>(res, `PUT /api/articles/${id}`);
}
