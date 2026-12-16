/**
 * One-off (idempotent) Directus schema setup for Field Notes.
 *
 * Creates the `fieldnotes` collection and fields via the REST API.
 * Safe to re-run: skips the collection / fields that already exist.
 *
 * Usage (on Tailscale, admin token):
 *   cp .env.example .env   # set DIRECTUS_URL + DIRECTUS_TOKEN
 *   npm run setup:directus
 *
 * Do not run from CI. Do not commit tokens.
 */

import { accessSync, constants } from 'node:fs';

try {
	accessSync('.env', constants.R_OK);
	process.loadEnvFile('.env');
} catch {
	// Env may already be exported in the shell.
}

// Prefer trusting Caddy's Local Authority CA (secure):
//   DIRECTUS_CA_FILE=/path/to/caddy-root.crt
// That sets NODE_EXTRA_CA_CERTS so Node verifies TLS properly.
// Fallback for quick Tailnet-only runs (insecure): DIRECTUS_INSECURE_TLS=1
const caFile = process.env.DIRECTUS_CA_FILE?.trim();
if (caFile) {
	process.env.NODE_EXTRA_CA_CERTS = caFile;
} else if (
	process.env.DIRECTUS_INSECURE_TLS === '1' ||
	process.env.DIRECTUS_INSECURE_TLS === 'true'
) {
	process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
}

const COLLECTION = 'fieldnotes';

type Json = Record<string, unknown>;

type FieldDef = {
	field: string;
	type: string;
	meta?: Json;
	schema?: Json | null;
};

function requireEnv(name: string): string {
	const value = process.env[name]?.trim();
	if (!value) {
		throw new Error(`Missing required env var ${name}`);
	}
	return value;
}

function baseUrl(): string {
	return requireEnv('DIRECTUS_URL').replace(/\/$/, '');
}

function authHeaders(): HeadersInit {
	return {
		Authorization: `Bearer ${requireEnv('DIRECTUS_TOKEN')}`,
		'Content-Type': 'application/json',
	};
}

function formatFetchError(err: unknown): string {
	const cause =
		err && typeof err === 'object' && 'cause' in err
			? (err as { cause?: unknown }).cause
			: undefined;
	const causeErr = cause instanceof Error ? cause : null;
	const code = causeErr
		? (causeErr as NodeJS.ErrnoException).code
		: undefined;
	const top = err instanceof Error ? err.message : String(err);
	const detail = causeErr
		? `${top}: ${causeErr.message}${code ? ` [${code}]` : ''}`
		: top;

	if (
		detail.includes('UNABLE_TO_GET_ISSUER_CERT') ||
		detail.includes('unable to get local issuer certificate')
	) {
		return (
			`${detail}\n\n` +
			`Node does not trust Caddy's Local Authority (curl may still work via Keychain).\n` +
			`Preferred (verified TLS): point at the Caddy root CA, then re-run:\n` +
			`  DIRECTUS_CA_FILE=/path/to/caddy-root.crt npm run setup:directus\n` +
			`See infra/directus/README.md for where to copy the CA from the ThinkPad.\n` +
			`Fallback (skips verification): DIRECTUS_INSECURE_TLS=1 npm run setup:directus`
		);
	}
	return detail;
}

async function api<T = unknown>(
	method: string,
	path: string,
	body?: unknown,
): Promise<{ ok: boolean; status: number; data: T | null; raw: unknown }> {
	let res: Response;
	try {
		res = await fetch(`${baseUrl()}${path}`, {
			method,
			headers: authHeaders(),
			body: body === undefined ? undefined : JSON.stringify(body),
		});
	} catch (err) {
		throw new Error(`Request ${method} ${path} failed — ${formatFetchError(err)}`);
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

function fail(action: string, status: number, raw: unknown): never {
	const detail =
		typeof raw === 'string' ? raw : JSON.stringify(raw, null, 2);
	if (status === 401 || status === 403) {
		throw new Error(
			`${action} failed (${status}): ${detail}\n\n` +
				`Schema setup needs an Administrator token (create collections/fields).\n` +
				`A read-only build token (blog-build / creatuuls CMS_TOKEN) will get 403 here.\n` +
				`In Directus: User Directory → your admin user → Token → Generate → Save,\n` +
				`then put that value in DIRECTUS_TOKEN in .env and re-run.\n` +
				`After setup, switch .env back to the read-only blog-build token for builds.`,
		);
	}
	throw new Error(`${action} failed (${status}): ${detail}`);
}

async function collectionExists(): Promise<boolean> {
	// Prefer listing: GET /collections/<missing> often returns 403 (not 404) in Directus,
	// which looks like a permission error even for Administrators.
	const list = await api<Array<{ collection: string }>>('GET', '/collections');
	if (list.ok && Array.isArray(list.data)) {
		return list.data.some((c) => c.collection === COLLECTION);
	}

	const res = await api('GET', `/collections/${COLLECTION}`);
	if (res.status === 404 || res.status === 403) return false;
	if (!res.ok) fail(`GET /collections/${COLLECTION}`, res.status, res.raw);
	return true;
}

async function listExistingFields(): Promise<Set<string>> {
	const res = await api<Array<{ field: string }>>(
		'GET',
		`/fields/${COLLECTION}`,
	);
	if (!res.ok) fail(`GET /fields/${COLLECTION}`, res.status, res.raw);
	return new Set((res.data ?? []).map((f) => f.field));
}

async function relationExists(field: string): Promise<boolean> {
	// Same as collections: missing relations often 403 instead of 404.
	const list = await api<Array<{ collection: string; field: string }>>(
		'GET',
		'/relations',
	);
	if (list.ok && Array.isArray(list.data)) {
		return list.data.some(
			(r) => r.collection === COLLECTION && r.field === field,
		);
	}

	const res = await api('GET', `/relations/${COLLECTION}/${field}`);
	if (res.status === 404 || res.status === 403) return false;
	if (!res.ok) fail(`GET /relations/${COLLECTION}/${field}`, res.status, res.raw);
	return true;
}

const idField: FieldDef = {
	field: 'id',
	type: 'uuid',
	meta: {
		hidden: true,
		readonly: true,
		interface: 'input',
		special: ['uuid'],
	},
	schema: {
		is_primary_key: true,
		length: 36,
		has_auto_increment: false,
	},
};

const contentFields: FieldDef[] = [
	{
		field: 'title',
		type: 'string',
		meta: {
			interface: 'input',
			required: true,
			width: 'full',
			options: { trim: true },
		},
		schema: {
			is_nullable: false,
		},
	},
	{
		field: 'slug',
		type: 'string',
		meta: {
			interface: 'input',
			required: true,
			width: 'half',
			note: 'URL path segment, e.g. my-first-note',
			options: { trim: true, slug: true },
		},
		schema: {
			is_nullable: false,
			is_unique: true,
		},
	},
	{
		field: 'status',
		type: 'string',
		meta: {
			interface: 'select-dropdown',
			required: true,
			width: 'half',
			options: {
				choices: [
					{ text: 'Draft', value: 'draft' },
					{ text: 'Published', value: 'published' },
				],
			},
		},
		schema: {
			is_nullable: false,
			default_value: 'draft',
		},
	},
	{
		field: 'published_at',
		type: 'timestamp',
		meta: {
			interface: 'datetime',
			width: 'half',
			note: 'Only items with status=published and published_at <= now are built',
		},
		schema: {
			is_nullable: true,
		},
	},
	{
		field: 'summary',
		type: 'text',
		meta: {
			interface: 'input-multiline',
			width: 'full',
			note: 'Meta description, OG, and RSS excerpt',
		},
		schema: {
			is_nullable: true,
		},
	},
	{
		field: 'body',
		type: 'text',
		meta: {
			interface: 'input-rich-text-md',
			width: 'full',
		},
		schema: {
			is_nullable: true,
		},
	},
	{
		field: 'tags',
		type: 'json',
		meta: {
			interface: 'tags',
			special: ['cast-json'],
			width: 'full',
			note: 'JSON array of strings',
		},
		schema: {
			is_nullable: true,
		},
	},
	{
		field: 'cover_image',
		type: 'uuid',
		meta: {
			interface: 'file-image',
			special: ['file'],
			width: 'half',
		},
		schema: {
			is_nullable: true,
		},
	},
	{
		field: 'canonical_url',
		type: 'string',
		meta: {
			interface: 'input',
			width: 'half',
			note: 'Optional absolute URL; otherwise the site page URL is used',
			options: { trim: true },
		},
		schema: {
			is_nullable: true,
		},
	},
];

async function ensureCollection(): Promise<void> {
	if (await collectionExists()) {
		console.log(`Collection "${COLLECTION}" already exists — skipping create`);
		return;
	}

	console.log(`Creating collection "${COLLECTION}"…`);
	const res = await api('POST', '/collections', {
		collection: COLLECTION,
		meta: {
			icon: 'edit_note',
			display_template: '{{title}}',
			archive_field: 'status',
			archive_value: 'draft',
			unarchive_value: 'published',
			sort_field: null,
			accountability: 'all',
		},
		schema: {},
		fields: [idField],
	});

	if (!res.ok) fail(`POST /collections (${COLLECTION})`, res.status, res.raw);
	console.log(`Created collection "${COLLECTION}"`);
}

async function ensureFields(): Promise<void> {
	const existing = await listExistingFields();

	for (const def of contentFields) {
		if (existing.has(def.field)) {
			console.log(`  field "${def.field}" exists — skip`);
			continue;
		}

		console.log(`  creating field "${def.field}"…`);
		const res = await api('POST', `/fields/${COLLECTION}`, def);
		if (!res.ok) {
			fail(`POST /fields/${COLLECTION}/${def.field}`, res.status, res.raw);
		}
		existing.add(def.field);
	}
}

async function ensureCoverImageRelation(): Promise<void> {
	if (await relationExists('cover_image')) {
		console.log('  relation cover_image → directus_files exists — skip');
		return;
	}

	console.log('  creating relation cover_image → directus_files…');
	const res = await api('POST', '/relations', {
		collection: COLLECTION,
		field: 'cover_image',
		related_collection: 'directus_files',
		meta: {
			one_field: null,
			sort_field: null,
			one_deselect_action: 'nullify',
		},
		schema: {
			on_delete: 'SET NULL',
		},
	});

	if (!res.ok) fail('POST /relations (cover_image)', res.status, res.raw);
}

async function main(): Promise<void> {
	console.log(`Directus setup → ${baseUrl()} / collection "${COLLECTION}"`);
	await ensureCollection();
	console.log('Ensuring fields…');
	await ensureFields();
	await ensureCoverImageRelation();
	console.log('Done. See infra/directus/README.md for the blog-build role + token.');
}

main().catch((err) => {
	console.error(err instanceof Error ? err.message : err);
	process.exit(1);
});
