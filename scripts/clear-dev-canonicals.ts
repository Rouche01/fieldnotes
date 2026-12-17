/**
 * Clear fieldnotes.canonical_url when it points at DEV.to so Seo self-canonicalizes.
 *
 * Usage (write token + Tailscale):
 *   DRY_RUN=1 DIRECTUS_INSECURE_TLS=1 npx tsx scripts/clear-dev-canonicals.ts
 *   DIRECTUS_INSECURE_TLS=1 npx tsx scripts/clear-dev-canonicals.ts
 */

import { bootstrapEnvAndTls } from '../src/lib/tls';

bootstrapEnvAndTls();

const COLLECTION = 'fieldnotes';
const DRY_RUN = process.env.DRY_RUN === '1' || process.env.DRY_RUN === 'true';

type Note = { id: string; slug: string; canonical_url: string | null };

function requireEnv(name: string): string {
	const value = process.env[name]?.trim();
	if (!value) throw new Error(`Missing required env var ${name}`);
	return value;
}

function baseUrl(): string {
	return requireEnv('DIRECTUS_URL').replace(/\/$/, '');
}

function isDevCanonical(url: string | null): boolean {
	if (!url?.trim()) return false;
	try {
		const host = new URL(url.trim()).hostname.toLowerCase();
		return host === 'dev.to' || host.endsWith('.dev.to');
	} catch {
		return /dev\.to/i.test(url);
	}
}

async function main(): Promise<void> {
	const token = requireEnv('DIRECTUS_TOKEN');
	const res = await fetch(
		`${baseUrl()}/items/${COLLECTION}?fields=id,slug,canonical_url&limit=-1`,
		{ headers: { Authorization: `Bearer ${token}` } },
	);
	const raw = await res.json();
	if (!res.ok) {
		throw new Error(`List failed (${res.status}): ${JSON.stringify(raw)}`);
	}
	const notes = (raw.data ?? []) as Note[];
	const targets = notes.filter((n) => isDevCanonical(n.canonical_url));

	console.log(
		`Found ${targets.length} DEV canonical(s) of ${notes.length} note(s) (dry_run=${DRY_RUN})`,
	);

	for (const note of targets) {
		console.log(`• ${note.slug} ← ${note.canonical_url}`);
		if (DRY_RUN) continue;
		const patch = await fetch(`${baseUrl()}/items/${COLLECTION}/${note.id}`, {
			method: 'PATCH',
			headers: {
				Authorization: `Bearer ${token}`,
				'Content-Type': 'application/json',
			},
			body: JSON.stringify({ canonical_url: null }),
		});
		const body = await patch.json();
		if (!patch.ok) {
			throw new Error(
				`PATCH ${note.slug} failed (${patch.status}): ${JSON.stringify(body)}`,
			);
		}
		console.log('  cleared');
	}

	if (DRY_RUN && targets.length) {
		console.log('\nRe-run without DRY_RUN=1 to clear.');
	}
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
