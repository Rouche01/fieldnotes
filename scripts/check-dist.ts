/**
 * Fail the build if:
 * - any homelab / Directus hostname remains in dist/
 * - sitemap / dist post routes don't match published posts.json (soft-404 guard)
 */
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootstrapEnvAndTls } from '../src/lib/tls';
import { forbiddenHostnames } from '../src/lib/config';
import { SITE } from '../src/lib/site';

bootstrapEnvAndTls();

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const POSTS_JSON = path.join(ROOT, 'src', 'data', 'generated', 'posts.json');

/** Single-segment paths that are not field notes. */
const RESERVED_TOP = new Set(['about', 'tags', 'series']);

const TEXT_EXT = new Set([
	'.html',
	'.css',
	'.js',
	'.mjs',
	'.json',
	'.xml',
	'.txt',
	'.svg',
	'.map',
	'.webmanifest',
]);

type GeneratedPost = {
	slug: string;
	status: string;
	published_at: string | null;
};

async function walk(dir: string): Promise<string[]> {
	const out: string[] = [];
	const entries = await readdir(dir, { withFileTypes: true });
	for (const entry of entries) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) out.push(...(await walk(full)));
		else out.push(full);
	}
	return out;
}

function postSlugsFromSitemap(xml: string): string[] {
	const slugs: string[] = [];
	for (const match of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
		const loc = match[1]!;
		let pathname: string;
		try {
			pathname = new URL(loc).pathname;
		} catch {
			continue;
		}
		const parts = pathname.replace(/\/+$/, '').split('/').filter(Boolean);
		if (parts.length === 1 && !RESERVED_TOP.has(parts[0]!)) {
			slugs.push(parts[0]!);
		}
	}
	return slugs;
}

async function assertPublishedSitemap(): Promise<void> {
	let posts: GeneratedPost[];
	try {
		posts = JSON.parse(await readFile(POSTS_JSON, 'utf8')) as GeneratedPost[];
	} catch {
		throw new Error(
			`Missing ${path.relative(ROOT, POSTS_JSON)} — run materialize before check-dist`,
		);
	}

	const now = Date.now();
	const bad = posts.filter((p) => {
		if (p.status !== 'published') return true;
		if (!p.published_at) return true;
		const t = Date.parse(p.published_at);
		return !Number.isFinite(t) || t > now;
	});
	if (bad.length > 0) {
		throw new Error(
			`posts.json contains unpublished / future notes (soft-404 risk):\n${bad
				.map((p) => `  ${p.slug} status=${p.status} published_at=${p.published_at}`)
				.join('\n')}`,
		);
	}

	const published = new Set(posts.map((p) => p.slug));

	const sitemapPath = path.join(DIST, 'sitemap-0.xml');
	const xml = await readFile(sitemapPath, 'utf8');
	const sitemapSlugs = postSlugsFromSitemap(xml);

	const extra = sitemapSlugs.filter((s) => !published.has(s));
	if (extra.length > 0) {
		throw new Error(
			`Sitemap lists post URLs not in published posts.json:\n${extra
				.map((s) => `  ${SITE.url.replace(/\/$/, '')}/${s}/`)
				.join('\n')}`,
		);
	}

	const missingHtml: string[] = [];
	for (const slug of published) {
		try {
			await stat(path.join(DIST, slug, 'index.html'));
		} catch {
			missingHtml.push(slug);
		}
	}
	if (missingHtml.length > 0) {
		throw new Error(
			`Published posts missing dist HTML:\n${missingHtml.map((s) => `  ${s}/`).join('\n')}`,
		);
	}

	console.log(
		`[check-dist] sitemap OK — ${published.size} published post(s); no draft soft-404s`,
	);
}

async function main(): Promise<void> {
	try {
		await stat(DIST);
	} catch {
		throw new Error(`Missing dist/ at ${DIST} — run astro build first`);
	}

	const hosts = forbiddenHostnames().map((h) => h.toLowerCase());
	const files = await walk(DIST);

	if (hosts.length === 0) {
		console.warn('[check-dist] No forbidden hostnames configured — skipping host scan');
	} else {
		const hits: Array<{ file: string; host: string }> = [];

		for (const file of files) {
			const ext = path.extname(file).toLowerCase();
			if (!TEXT_EXT.has(ext)) continue;
			const text = await readFile(file, 'utf8');
			const lower = text.toLowerCase();
			for (const host of hosts) {
				if (lower.includes(host)) {
					hits.push({ file: path.relative(ROOT, file), host });
				}
			}
		}

		if (hits.length > 0) {
			const lines = hits
				.map((h) => `  ${h.file} contains "${h.host}"`)
				.join('\n');
			throw new Error(
				`Homelab/Directus hostname(s) found in dist/ — refusing deploy:\n${lines}`,
			);
		}

		console.log(
			`[check-dist] OK — scanned ${files.length} file(s); no ${hosts.join(', ')}`,
		);
	}

	await assertPublishedSitemap();
}

main().catch((err) => {
	console.error(err instanceof Error ? err.message : err);
	process.exit(1);
});
