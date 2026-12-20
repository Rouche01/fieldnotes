import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import {
	addCover,
	createDraft,
	draftPathForSlug,
	listDrafts,
	readDraft,
	writeDraft,
} from '../../scripts/lib/drafts';
import { previewDraft } from '../../scripts/lib/preview-draft';
import type { DraftFrontmatter } from '../../scripts/lib/publish-draft';
import { runTool } from '../result';

const slugSchema = z
	.string()
	.min(1)
	.describe('Draft slug, lowercase kebab-case, e.g. my-post');

export function registerDraftTools(server: McpServer): void {
	server.registerTool(
		'list_drafts',
		{
			title: 'List drafts',
			description:
				'List local Field Notes drafts in the fieldnotes repo (slug, title, status, mtime).',
			inputSchema: z.object({}),
		},
		async () => runTool(() => listDrafts()),
	);

	server.registerTool(
		'read_draft',
		{
			title: 'Read draft',
			description: 'Read a local draft markdown file by slug.',
			inputSchema: z.object({ slug: slugSchema }),
		},
		async ({ slug }) => runTool(() => readDraft(slug)),
	);

	server.registerTool(
		'create_draft',
		{
			title: 'Create draft',
			description:
				'Create drafts/<slug>.md from the template. Defaults to status draft. Fails if the file already exists.',
			inputSchema: z.object({
				slug: slugSchema,
				title: z.string().optional().describe('Optional display title'),
			}),
		},
		async ({ slug, title }) => runTool(() => createDraft({ slug, title })),
	);

	server.registerTool(
		'write_draft',
		{
			title: 'Write draft',
			description:
				'Update a local draft. Pass full markdown `source`, or patch `frontmatter` and/or `body`. Slug stays stable.',
			inputSchema: z.object({
				slug: slugSchema,
				source: z
					.string()
					.optional()
					.describe('Full markdown file including YAML frontmatter'),
				frontmatter: z
					.record(z.string(), z.unknown())
					.optional()
					.describe('Frontmatter fields to merge'),
				body: z.string().optional().describe('Replacement markdown body'),
			}),
		},
		async ({ slug, source, frontmatter, body }) =>
			runTool(async () => {
				if (source === undefined && frontmatter === undefined && body === undefined) {
					throw new Error('write_draft needs source, frontmatter, or body');
				}
				return writeDraft({
					slug,
					source,
					frontmatter: frontmatter as DraftFrontmatter | undefined,
					body,
				});
			}),
	);

	server.registerTool(
		'add_cover',
		{
			title: 'Add cover',
			description:
				'Copy a local image into drafts/assets/ and set cover_image on the draft.',
			inputSchema: z.object({
				slug: slugSchema,
				source_path: z
					.string()
					.min(1)
					.describe('Absolute or cwd-relative path to a local image file'),
			}),
		},
		async ({ slug, source_path }) =>
			runTool(() => addCover({ slug, sourcePath: source_path })),
	);

	server.registerTool(
		'preview_draft',
		{
			title: 'Preview draft',
			description:
				'Render a local draft to drafts/.preview/<slug>.html using the live markdown pipeline. Returns the file path and file URL; does not return HTML or open a browser.',
			inputSchema: z.object({ slug: slugSchema }),
		},
		async ({ slug }) =>
			runTool(() => previewDraft({ draftPath: draftPathForSlug(slug) })),
	);
}
