/**
 * Shared Directus REST helpers for one-off scripts (import, publish draft).
 * Requires DIRECTUS_URL + DIRECTUS_TOKEN; call bootstrapEnvAndTls() before use.
 */

import { basename } from 'node:path';
import { readFile } from 'node:fs/promises';

export const FIELDNOTES_COLLECTION = 'fieldnotes';
export const SERIES_COLLECTION = 'series';

export type FieldNoteRef = {
	id: string;
	slug: string;
};

export function isDryRun(): boolean {
	return process.env.DRY_RUN === '1' || process.env.DRY_RUN === 'true';
}

export function requireEnv(name: string): string {
	const value = process.env[name]?.trim();
	if (!value) throw new Error(`Missing required env var ${name}`);
	return value;
}

export function directusBaseUrl(): string {
	return requireEnv('DIRECTUS_URL').replace(/\/$/, '');
}

function authHeaders(json = true): HeadersInit {
	const headers: Record<string, string> = {
		Authorization: `Bearer ${requireEnv('DIRECTUS_TOKEN')}`,
	};
	if (json) headers['Content-Type'] = 'application/json';
	return headers;
}

export async function directusApi<T = unknown>(
	method: string,
	path: string,
	body?: unknown,
): Promise<{ ok: boolean; status: number; data: T | null; raw: unknown }> {
	let res: Response;
	try {
		res = await fetch(`${directusBaseUrl()}${path}`, {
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

export function directusFail(action: string, status: number, raw: unknown): never {
	throw new Error(
		`${action} failed (${status}): ${typeof raw === 'string' ? raw : JSON.stringify(raw, null, 2)}`,
	);
}

export async function findFieldNoteBySlug(slug: string): Promise<FieldNoteRef | null> {
	const qs = new URLSearchParams({
		'filter[slug][_eq]': slug,
		fields: 'id,slug',
		limit: '1',
	});
	const res = await directusApi<FieldNoteRef[]>(
		'GET',
		`/items/${FIELDNOTES_COLLECTION}?${qs}`,
	);
	if (!res.ok) {
		directusFail(`GET fieldnotes by slug=${slug}`, res.status, res.raw);
	}
	return res.data?.[0] ?? null;
}

/** Import a remote file into directus_files. Returns file id or null on failure. */
export async function importFileFromUrl(
	url: string,
	title: string,
): Promise<string | null> {
	const res = await directusApi<{ id: string }>('POST', '/files/import', {
		url,
		data: {
			title: title.slice(0, 255),
		},
	});
	if (!res.ok) {
		console.warn(`  file import failed (${res.status}) — continuing without file`);
		return null;
	}
	return res.data?.id ?? null;
}

function mimeFromFilename(name: string): string {
	const ext = name.includes('.') ? name.slice(name.lastIndexOf('.')).toLowerCase() : '';
	switch (ext) {
		case '.jpg':
		case '.jpeg':
			return 'image/jpeg';
		case '.png':
			return 'image/png';
		case '.gif':
			return 'image/gif';
		case '.webp':
			return 'image/webp';
		case '.svg':
			return 'image/svg+xml';
		case '.avif':
			return 'image/avif';
		default:
			return 'application/octet-stream';
	}
}

/** Upload a local file into directus_files. Returns file id or null on failure. */
export async function uploadLocalFile(
	filePath: string,
	title: string,
): Promise<string | null> {
	const bytes = await readFile(filePath);
	const name = basename(filePath);
	const mime = mimeFromFilename(name);
	const form = new FormData();
	form.append('file', new File([bytes], name, { type: mime }));
	if (title.trim()) {
		form.append('title', title.slice(0, 255));
	}

	let res: Response;
	try {
		res = await fetch(`${directusBaseUrl()}/files`, {
			method: 'POST',
			headers: {
				Authorization: `Bearer ${requireEnv('DIRECTUS_TOKEN')}`,
			},
			body: form,
		});
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		throw new Error(`POST /files failed — ${message}`, { cause: err });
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
			? ((raw as { data: { id?: string } }).data ?? null)
			: null;

	if (!res.ok) {
		console.warn(
			`  local file upload failed (${res.status}) — continuing without file`,
		);
		return null;
	}
	return data?.id ?? null;
}

export async function findSeriesIdBySlug(slug: string): Promise<string | null> {
	const trimmed = slug.trim();
	if (!trimmed) return null;
	const qs = new URLSearchParams({
		'filter[slug][_eq]': trimmed,
		fields: 'id,slug',
		limit: '1',
	});
	const res = await directusApi<Array<{ id: string; slug: string }>>(
		'GET',
		`/items/${SERIES_COLLECTION}?${qs}`,
	);
	if (!res.ok) directusFail(`GET series by slug=${trimmed}`, res.status, res.raw);
	return res.data?.[0]?.id ?? null;
}

export async function upsertFieldNote(
	payload: Record<string, unknown>,
): Promise<'created' | 'updated'> {
	const slug = String(payload.slug ?? '').trim();
	if (!slug) throw new Error('upsertFieldNote: payload.slug is required');

	const existing = await findFieldNoteBySlug(slug);
	if (existing) {
		const res = await directusApi(
			'PATCH',
			`/items/${FIELDNOTES_COLLECTION}/${existing.id}`,
			payload,
		);
		if (!res.ok) {
			directusFail(`PATCH fieldnotes/${existing.id}`, res.status, res.raw);
		}
		return 'updated';
	}
	const res = await directusApi('POST', `/items/${FIELDNOTES_COLLECTION}`, payload);
	if (!res.ok) directusFail('POST fieldnotes', res.status, res.raw);
	return 'created';
}