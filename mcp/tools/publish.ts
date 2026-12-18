import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { draftPathForSlug, readDraft } from '../../scripts/lib/drafts';
import { publishDraft } from '../../scripts/lib/publish-draft';
import { runTool } from '../result';

const slugSchema = z
	.string()
	.min(1)
	.describe('Draft slug, lowercase kebab-case, e.g. my-post');

export function registerPublishTools(server: McpServer): void {
	server.registerTool(
		'dry_run',
		{
			title: 'Dry-run publish',
			description:
				'Validate a local draft and return the Directus payload without writing.',
			inputSchema: z.object({ slug: slugSchema }),
		},
		async ({ slug }) =>
			runTool(() =>
				publishDraft({ draftPath: draftPathForSlug(slug), dryRun: true }),
			),
	);

	server.registerTool(
		'publish_draft',
		{
			title: 'Publish draft',
			description:
				'Upsert a local draft into Directus fieldnotes. Live status=published requires confirm=true and published_at <= now.',
			inputSchema: z.object({
				slug: slugSchema,
				confirm: z
					.boolean()
					.optional()
					.describe('Must be true to upsert a draft whose status is published'),
			}),
		},
		async ({ slug, confirm }) =>
			runTool(async () => {
				const draft = await readDraft(slug);
				const status = String(draft.frontmatter.status ?? 'draft').trim();
				if (status === 'published' && confirm !== true) {
					throw new Error(
						'publish_draft for status=published requires confirm=true',
					);
				}
				return publishDraft({
					draftPath: draftPathForSlug(slug),
					dryRun: false,
				});
			}),
	);
}
