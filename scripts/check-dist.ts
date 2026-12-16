/**
 * Fail the build if any homelab / Directus hostname remains in dist/.
 */
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootstrapEnvAndTls } from '../src/lib/tls';
import { forbiddenHostnames } from '../src/lib/config';

bootstrapEnvAndTls();

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');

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

async function main(): Promise<void> {
	try {
		await stat(DIST);
	} catch {
		throw new Error(`Missing dist/ at ${DIST} — run astro build first`);
	}

	const hosts = forbiddenHostnames().map((h) => h.toLowerCase());
	if (hosts.length === 0) {
		console.warn('[check-dist] No forbidden hostnames configured — skipping');
		return;
	}

	const files = await walk(DIST);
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

main().catch((err) => {
	console.error(err instanceof Error ? err.message : err);
	process.exit(1);
});
