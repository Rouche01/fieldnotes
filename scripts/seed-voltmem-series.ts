/**
 * Upsert the VoltMem series and assign part numbers to existing notes.
 *
 *   DIRECTUS_INSECURE_TLS=1 npx tsx scripts/seed-voltmem-series.ts
 */

import { bootstrapEnvAndTls } from '../src/lib/tls';

bootstrapEnvAndTls();

const SERIES = 'series';
const NOTES = 'fieldnotes';

const VOLTMEM = {
	name: 'VoltMem',
	slug: 'voltmem',
	kind: 'project' as const,
	description:
		'Domain-aware agent memory — from volatility priors to maintenance windows and leftover surprise.',
};

/** Chronological / narrative order within the series */
const PARTS: { slug: string; part: number }[] = [
	{ slug: 'i-built-a-memory-layer-for-llm-agents-that-knows-which-facts-go-stale-1mg5', part: 1 },
	{ slug: 'the-maintenance-window-i-didnt-know-i-was-running-51kk', part: 2 },
	{ slug: 'how-a-theory-of-leftover-surprise-changed-a-memory-layer-of3', part: 3 },
];

/** Notes that must not stay in this series (cleared on re-seed). */
const CLEAR_SLUGS = ['a-psychological-state-is-a-coefficient-vector-2jm0'];

function requireEnv(name: string): string {
	const value = process.env[name]?.trim();
	if (!value) throw new Error(`Missing required env var ${name}`);
	return value;
}

function baseUrl(): string {
	return requireEnv('DIRECTUS_URL').replace(/\/$/, '');
}

async function api<T = unknown>(
	method: string,
	path: string,
	body?: unknown,
): Promise<{ ok: boolean; status: number; data: T | null; raw: unknown }> {
	const res = await fetch(`${baseUrl()}${path}`, {
		method,
		headers: {
			Authorization: `Bearer ${requireEnv('DIRECTUS_TOKEN')}`,
			'Content-Type': 'application/json',
		},
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	const raw = (await res.json().catch(() => null)) as { data?: T } | null;
	return { ok: res.ok, status: res.status, data: raw?.data ?? null, raw };
}

async function main(): Promise<void> {
	const qs = new URLSearchParams({
		'filter[slug][_eq]': VOLTMEM.slug,
		fields: 'id,slug',
		limit: '1',
	});
	const found = await api<{ id: string }[]>('GET', `/items/${SERIES}?${qs}`);
	if (!found.ok) {
		throw new Error(`GET series failed (${found.status}): ${JSON.stringify(found.raw)}`);
	}

	let seriesId = found.data?.[0]?.id;
	if (seriesId) {
		const patch = await api('PATCH', `/items/${SERIES}/${seriesId}`, VOLTMEM);
		if (!patch.ok) throw new Error(`PATCH series failed: ${JSON.stringify(patch.raw)}`);
		console.log(`updated series ${VOLTMEM.slug} (${seriesId})`);
	} else {
		const created = await api<{ id: string }>('POST', `/items/${SERIES}`, VOLTMEM);
		if (!created.ok || !created.data?.id) {
			throw new Error(`POST series failed: ${JSON.stringify(created.raw)}`);
		}
		seriesId = created.data.id;
		console.log(`created series ${VOLTMEM.slug} (${seriesId})`);
	}

	for (const slug of CLEAR_SLUGS) {
		const noteQs = new URLSearchParams({
			'filter[slug][_eq]': slug,
			fields: 'id,slug,title',
			limit: '1',
		});
		const note = await api<{ id: string; title: string }[]>(
			'GET',
			`/items/${NOTES}?${noteQs}`,
		);
		const item = note.data?.[0];
		if (!note.ok || !item) continue;
		const patch = await api('PATCH', `/items/${NOTES}/${item.id}`, {
			series: null,
			series_part: null,
		});
		if (!patch.ok) {
			console.error(`FAILED clear ${slug}`, JSON.stringify(patch.raw).slice(0, 200));
			continue;
		}
		console.log(`  cleared: ${item.title}`);
	}

	for (const { slug, part } of PARTS) {
		const noteQs = new URLSearchParams({
			'filter[slug][_eq]': slug,
			fields: 'id,slug,title',
			limit: '1',
		});
		const note = await api<{ id: string; title: string }[]>(
			'GET',
			`/items/${NOTES}?${noteQs}`,
		);
		const item = note.data?.[0];
		if (!note.ok || !item) {
			console.warn(`skip missing note ${slug}`);
			continue;
		}
		const patch = await api('PATCH', `/items/${NOTES}/${item.id}`, {
			series: seriesId,
			series_part: part,
		});
		if (!patch.ok) {
			console.error(`FAILED part ${part}`, slug, JSON.stringify(patch.raw).slice(0, 200));
			continue;
		}
		console.log(`  part ${part}: ${item.title}`);
	}
}

main().catch((err) => {
	console.error(err instanceof Error ? err.message : err);
	process.exit(1);
});
