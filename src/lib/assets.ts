import { access, mkdir, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const EXT_BY_MIME: Record<string, string> = {
	'image/jpeg': '.jpg',
	'image/jpg': '.jpg',
	'image/png': '.png',
	'image/webp': '.webp',
	'image/gif': '.gif',
	'image/svg+xml': '.svg',
	'image/avif': '.avif',
};

const ASSET_ID_RE =
	/(?:https?:\/\/[^/\s"'()]+)?\/assets\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\?[^?\s"'()]*)?/gi;

export function collectAssetIds(text: string | null | undefined): Set<string> {
	const ids = new Set<string>();
	if (!text) return ids;
	for (const match of text.matchAll(ASSET_ID_RE)) {
		ids.add(match[1]!.toLowerCase());
	}
	return ids;
}

export function rewriteAssetUrls(
	text: string | null | undefined,
	idToLocalPath: Map<string, string>,
): string {
	if (!text) return '';
	return text.replace(ASSET_ID_RE, (_full, id: string) => {
		const local = idToLocalPath.get(id.toLowerCase());
		return local ?? _full;
	});
}

async function fileExists(filePath: string): Promise<boolean> {
	try {
		await access(filePath);
		return true;
	} catch {
		return false;
	}
}

function extFromContentType(contentType: string | null, fallbackName?: string): string {
	if (fallbackName) {
		const fromName = path.extname(fallbackName.split('?')[0] ?? '');
		if (fromName) return fromName.toLowerCase();
	}
	if (!contentType) return '.bin';
	const mime = contentType.split(';')[0]?.trim().toLowerCase() ?? '';
	return EXT_BY_MIME[mime] ?? '.bin';
}

async function findExistingMedia(mediaDir: string, id: string): Promise<string | null> {
	let names: string[];
	try {
		names = await readdir(mediaDir);
	} catch {
		return null;
	}
	const hit = names.find((n) => n === id || n.startsWith(`${id}.`));
	return hit ? `/media/${hit}` : null;
}

/**
 * Download a Directus `/assets/:id` file into `public/media/` and return the
 * public path (`/media/...`).
 */
export async function downloadAsset(opts: {
	baseUrl: string;
	token: string;
	fileId: string;
	mediaDir: string;
	filenameHint?: string | null;
}): Promise<string> {
	const id = opts.fileId.toLowerCase();
	await mkdir(opts.mediaDir, { recursive: true });

	const existing = await findExistingMedia(opts.mediaDir, id);
	if (existing) return existing;

	const assetUrl = `${opts.baseUrl.replace(/\/$/, '')}/assets/${opts.fileId}`;
	const res = await fetch(assetUrl, {
		headers: {
			Authorization: `Bearer ${opts.token}`,
			Accept: 'image/*,*/*',
		},
	});
	if (!res.ok) {
		throw new Error(`Failed to download asset ${opts.fileId}: HTTP ${res.status} ${assetUrl}`);
	}

	const ext = extFromContentType(
		res.headers.get('content-type'),
		opts.filenameHint ?? undefined,
	);
	const filename = `${id}${ext}`;
	const outPath = path.join(opts.mediaDir, filename);
	const buf = Buffer.from(await res.arrayBuffer());
	await writeFile(outPath, buf);
	return `/media/${filename}`;
}

export async function ensureMockCover(mediaDir: string): Promise<void> {
	await mkdir(mediaDir, { recursive: true });
	const out = path.join(mediaDir, 'mock-cover.svg');
	if (await fileExists(out)) return;
	await writeFile(
		out,
		`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#1a1a1a"/>
  <text x="600" y="320" fill="#f5f5f5" font-family="system-ui,sans-serif" font-size="64" text-anchor="middle">Field Notes</text>
</svg>
`,
		'utf8',
	);
}
