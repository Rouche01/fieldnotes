/**
 * Idempotent Directus setup for Field Notes series:
 * - `series` collection (name, slug, description, kind)
 * - `fieldnotes.series` (M2O) + `fieldnotes.series_part`
 *
 * Usage (admin token + Tailscale):
 *   DIRECTUS_INSECURE_TLS=1 npx tsx scripts/setup-series.ts
 */

import { bootstrapEnvAndTls } from '../src/lib/tls';

bootstrapEnvAndTls();

const NOTES = 'fieldnotes';
const SERIES = 'series';

type Json = Record<string, unknown>;
type FieldDef = {
	field: string;
	type: string;
	meta?: Json;
	schema?: Json | null;
};

function requireEnv(name: string): string {
	const value = process.env[name]?.trim();
	if (!value) throw new Error(`Missing required env var ${name}`);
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

async function api<T = unknown>(
	method: string,
	path: string,
	body?: unknown,
): Promise<{ ok: boolean; status: number; data: T | null; raw: unknown }> {
	const res = await fetch(`${baseUrl()}${path}`, {
		method,
		headers: authHeaders(),
		body: body === undefined ? undefined : JSON.stringify(body),
	});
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
	throw new Error(
		`${action} failed (${status}): ${typeof raw === 'string' ? raw : JSON.stringify(raw, null, 2)}`,
	);
}

async function collectionExists(name: string): Promise<boolean> {
	const list = await api<Array<{ collection: string }>>('GET', '/collections');
	if (list.ok && Array.isArray(list.data)) {
		return list.data.some((c) => c.collection === name);
	}
	const res = await api('GET', `/collections/${name}`);
	if (res.status === 404 || res.status === 403) return false;
	if (!res.ok) fail(`GET /collections/${name}`, res.status, res.raw);
	return true;
}

async function listFields(collection: string): Promise<Set<string>> {
	const res = await api<Array<{ field: string }>>('GET', `/fields/${collection}`);
	if (!res.ok) fail(`GET /fields/${collection}`, res.status, res.raw);
	return new Set((res.data ?? []).map((f) => f.field));
}

async function relationExists(collection: string, field: string): Promise<boolean> {
	const list = await api<Array<{ collection: string; field: string }>>('GET', '/relations');
	if (list.ok && Array.isArray(list.data)) {
		return list.data.some((r) => r.collection === collection && r.field === field);
	}
	const res = await api('GET', `/relations/${collection}/${field}`);
	if (res.status === 404 || res.status === 403) return false;
	if (!res.ok) fail(`GET /relations/${collection}/${field}`, res.status, res.raw);
	return true;
}

async function ensureFields(collection: string, fields: FieldDef[]): Promise<void> {
	const existing = await listFields(collection);
	for (const def of fields) {
		if (existing.has(def.field)) {
			console.log(`  [${collection}] field "${def.field}" exists — skip`);
			continue;
		}
		console.log(`  [${collection}] creating field "${def.field}"…`);
		const res = await api('POST', `/fields/${collection}`, def);
		if (!res.ok) fail(`POST /fields/${collection}/${def.field}`, res.status, res.raw);
		existing.add(def.field);
	}
}

const seriesIdField: FieldDef = {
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

const seriesFields: FieldDef[] = [
	{
		field: 'name',
		type: 'string',
		meta: {
			interface: 'input',
			required: true,
			width: 'full',
			options: { trim: true },
		},
		schema: { is_nullable: false },
	},
	{
		field: 'slug',
		type: 'string',
		meta: {
			interface: 'input',
			required: true,
			width: 'half',
			note: 'URL /series/<slug>/',
			options: { trim: true, slug: true },
		},
		schema: { is_nullable: false, is_unique: true },
	},
	{
		field: 'description',
		type: 'text',
		meta: {
			interface: 'input-multiline',
			width: 'full',
			note: 'Optional blurb on the series page',
		},
		schema: { is_nullable: true },
	},
	{
		field: 'kind',
		type: 'string',
		meta: {
			interface: 'select-dropdown',
			width: 'half',
			note: 'How these notes are connected — optional label only',
			options: {
				choices: [
					{ text: 'Project', value: 'project' },
					{ text: 'Experiment', value: 'experiment' },
					{ text: 'Concept', value: 'concept' },
				],
			},
		},
		schema: { is_nullable: true },
	},
];

const noteSeriesFields: FieldDef[] = [
	{
		field: 'series',
		type: 'uuid',
		meta: {
			interface: 'select-dropdown-m2o',
			special: ['m2o'],
			width: 'half',
			note: 'Optional series this note belongs to',
			options: {
				template: '{{name}}',
			},
		},
		schema: { is_nullable: true },
	},
	{
		field: 'series_part',
		type: 'integer',
		meta: {
			interface: 'input',
			width: 'half',
			note: '1-based order within the series',
		},
		schema: { is_nullable: true },
	},
];

async function ensureSeriesCollection(): Promise<void> {
	if (await collectionExists(SERIES)) {
		console.log(`Collection "${SERIES}" already exists — skipping create`);
		return;
	}
	console.log(`Creating collection "${SERIES}"…`);
	const res = await api('POST', '/collections', {
		collection: SERIES,
		meta: {
			icon: 'account_tree',
			note: 'Field Notes series arcs — projects, experiments, and concepts that group related notes.',
			display_template: '{{name}}',
			accountability: 'all',
		},
		schema: {},
		fields: [seriesIdField],
	});
	if (!res.ok) fail(`POST /collections (${SERIES})`, res.status, res.raw);
	console.log(`Created collection "${SERIES}"`);
}

async function ensureSeriesRelation(): Promise<void> {
	if (await relationExists(NOTES, 'series')) {
		console.log('  relation fieldnotes.series → series exists — skip');
		return;
	}
	console.log('  creating relation fieldnotes.series → series…');
	const res = await api('POST', '/relations', {
		collection: NOTES,
		field: 'series',
		related_collection: SERIES,
		meta: {
			one_field: null,
			sort_field: null,
			one_deselect_action: 'nullify',
		},
		schema: {
			on_delete: 'SET NULL',
		},
	});
	if (!res.ok) fail('POST /relations (fieldnotes.series)', res.status, res.raw);
}

async function main(): Promise<void> {
	console.log(`Directus series setup → ${baseUrl()}`);
	if (!(await collectionExists(NOTES))) {
		throw new Error(`Collection "${NOTES}" missing — run npm run setup:directus first`);
	}
	await ensureSeriesCollection();
	console.log('Ensuring series fields…');
	await ensureFields(SERIES, seriesFields);
	console.log('Ensuring fieldnotes series fields…');
	await ensureFields(NOTES, noteSeriesFields);
	await ensureSeriesRelation();
	console.log(
		'Done. Grant blog-build read on `series`, then seed with scripts/seed-voltmem-series.ts',
	);
}

main().catch((err) => {
	console.error(err instanceof Error ? err.message : err);
	process.exit(1);
});
