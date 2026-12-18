/**
 * Local Field Notes draft files under drafts/. Paths never follow the open workspace.
 */

import { copyFile, mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { basename, extname, isAbsolute, join, relative, resolve } from 'node:path';
import { stringify as stringifyYaml } from 'yaml';
import {
	DRAFTS_ROOT,
	splitDraftFile,
	type DraftFrontmatter,
} from './publish-draft';

export const DRAFTS_ASSETS_ROOT = join(DRAFTS_ROOT, 'assets');
export const DRAFT_TEMPLATE_PATH = join(DRAFTS_ROOT, '_template.md');

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const COVER_EXTS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.avif']);
const SKIP_LIST = new Set(['README.md', '_template.md']);

export type DraftSummary = {
	slug: string;
	title: string;
	status: string;
	mtime: string;
	path: string;
};

export type DraftRecord = {
	slug: string;
	path: string;
	frontmatter: DraftFrontmatter;
	body: string;
	source: string;
};

export function assertSlug(slug: string): string {
	const trimmed = slug.trim();
	if (!SLUG_RE.test(trimmed)) {
		throw new Error(
			`Invalid slug "${slug}". Use lowercase kebab-case, e.g. my-post`,
		);
	}
	return trimmed;
}

function assertInside(root: string, candidate: string): string {
	const resolved = resolve(candidate);
	const rel = relative(root, resolved);
	if (!rel || rel.startsWith('..') || isAbsolute(rel)) {
		throw new Error(`Path escapes drafts root: ${candidate}`);
	}
	return resolved;
}

export function draftPathForSlug(slug: string): string {
	const safe = assertSlug(slug);
	return assertInside(DRAFTS_ROOT, join(DRAFTS_ROOT, `${safe}.md`));
}

function serializeDraft(frontmatter: DraftFrontmatter, body: string): string {
	const yaml = stringifyYaml(frontmatter).trimEnd();
	const trimmedBody = body.replace(/^\uFEFF/, '').replace(/^\n+/, '');
	return `---\n${yaml}\n---\n\n${trimmedBody}${trimmedBody.endsWith('\n') ? '' : '\n'}`;
}

async function readDraftFile(path: string): Promise<DraftRecord> {
	const source = await readFile(path, 'utf8');
	const { frontmatter, body } = splitDraftFile(source);
	const slug = String(frontmatter.slug ?? '').trim() || basename(path, '.md');
	return { slug, path, frontmatter, body, source };
}

export async function listDrafts(): Promise<DraftSummary[]> {
	await mkdir(DRAFTS_ROOT, { recursive: true });
	const names = await readdir(DRAFTS_ROOT);
	const out: DraftSummary[] = [];

	for (const name of names) {
		if (!name.endsWith('.md') || SKIP_LIST.has(name)) continue;
		const slug = name.slice(0, -3);
		if (!SLUG_RE.test(slug)) continue;
		const path = draftPathForSlug(slug);
		const info = await stat(path);
		if (!info.isFile()) continue;
		let title = '';
		let status = 'draft';
		try {
			const record = await readDraftFile(path);
			title = String(record.frontmatter.title ?? '').trim();
			status = String(record.frontmatter.status ?? 'draft').trim() || 'draft';
		} catch {
			title = '(unreadable frontmatter)';
		}
		out.push({
			slug,
			title,
			status,
			mtime: info.mtime.toISOString(),
			path,
		});
	}

	return out.sort((a, b) => b.mtime.localeCompare(a.mtime));
}

export async function readDraft(slug: string): Promise<DraftRecord> {
	const path = draftPathForSlug(slug);
	try {
		return await readDraftFile(path);
	} catch (err) {
		const code =
			err && typeof err === 'object' && 'code' in err
				? (err as { code?: string }).code
				: undefined;
		if (code === 'ENOENT') {
			throw new Error(`Draft not found: ${slug}`);
		}
		throw err;
	}
}

export async function createDraft(opts: {
	slug: string;
	title?: string;
}): Promise<DraftRecord> {
	const slug = assertSlug(opts.slug);
	const path = draftPathForSlug(slug);
	try {
		await stat(path);
		throw new Error(`Draft already exists: ${slug}`);
	} catch (err) {
		if (err instanceof Error && err.message.startsWith('Draft already exists')) {
			throw err;
		}
		const code =
			err && typeof err === 'object' && 'code' in err
				? (err as { code?: string }).code
				: undefined;
		if (code !== 'ENOENT') throw err;
	}

	const template = await readFile(DRAFT_TEMPLATE_PATH, 'utf8');
	const { frontmatter, body } = splitDraftFile(template);
	frontmatter.slug = slug;
	frontmatter.title = (opts.title ?? '').trim();
	frontmatter.status = 'draft';
	frontmatter.published_at = null;

	await mkdir(DRAFTS_ROOT, { recursive: true });
	await writeFile(path, serializeDraft(frontmatter, body), 'utf8');
	return readDraft(slug);
}

export async function writeDraft(opts: {
	slug: string;
	source?: string;
	frontmatter?: DraftFrontmatter;
	body?: string;
}): Promise<DraftRecord> {
	const slug = assertSlug(opts.slug);
	const path = draftPathForSlug(slug);
	await readDraft(slug);

	if (opts.source !== undefined) {
		const parsed = splitDraftFile(opts.source);
		const sourceSlug = String(parsed.frontmatter.slug ?? '').trim();
		if (sourceSlug && sourceSlug !== slug) {
			throw new Error(
				`Frontmatter slug "${sourceSlug}" does not match draft slug "${slug}"`,
			);
		}
		parsed.frontmatter.slug = slug;
		await writeFile(path, serializeDraft(parsed.frontmatter, parsed.body), 'utf8');
		return readDraft(slug);
	}

	const current = await readDraft(slug);
	const frontmatter = { ...current.frontmatter, ...(opts.frontmatter ?? {}) };
	frontmatter.slug = slug;
	const body = opts.body !== undefined ? opts.body : current.body;
	await writeFile(path, serializeDraft(frontmatter, body), 'utf8');
	return readDraft(slug);
}

export async function addCover(opts: {
	slug: string;
	sourcePath: string;
}): Promise<DraftRecord> {
	const slug = assertSlug(opts.slug);
	await readDraft(slug);

	const sourcePath = resolve(opts.sourcePath);
	const info = await stat(sourcePath);
	if (!info.isFile()) {
		throw new Error(`Cover source is not a file: ${sourcePath}`);
	}

	const ext = extname(sourcePath).toLowerCase();
	if (!COVER_EXTS.has(ext)) {
		throw new Error(
			`Unsupported cover type "${ext || '(none)'}". Use ${[...COVER_EXTS].join(', ')}`,
		);
	}

	await mkdir(DRAFTS_ASSETS_ROOT, { recursive: true });
	const filename = `${slug}-cover${ext === '.jpeg' ? '.jpg' : ext}`;
	const dest = assertInside(DRAFTS_ASSETS_ROOT, join(DRAFTS_ASSETS_ROOT, filename));
	await copyFile(sourcePath, dest);

	return writeDraft({
		slug,
		frontmatter: { cover_image: `assets/${filename}` },
	});
}
