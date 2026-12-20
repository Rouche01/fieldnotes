import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { crosspostDevto } from '../../scripts/lib/crosspost-devto';
import { runTool } from '../result';

const slugSchema = z
	.string()
	.min(1)
	.describe('Published Field Notes slug, lowercase kebab-case');

export function registerCrosspostTools(server: McpServer): void {
	server.registerTool(
		'crosspost_devto',
		{
			title: 'Cross-post to DEV.to',
			description:
				'Explicitly create or update one DEV.to article from a published Field Note. Never runs as part of publish_draft. Default write is a DEV.to draft. publish=true requires confirm=true. Pass dry_run=true to preview.',
			inputSchema: z.object({
				slug: slugSchema,
				dry_run: z
					.boolean()
					.optional()
					.describe('If true, validate and return the payload without writing'),
				publish: z
					.boolean()
					.optional()
					.describe(
						'If true, publish the DEV.to article. Default false keeps a new copy as a draft. Already-live DEV.to articles stay published.',
					),
				confirm: z
					.boolean()
					.optional()
					.describe(
						'Must be true when the DEV.to article will be public after the write',
					),
			}),
		},
		async ({ slug, dry_run, publish, confirm }) =>
			runTool(async () => {
				const dryRun = dry_run === true;
				const preview = await crosspostDevto({
					slug,
					dryRun: true,
					publish: publish === true,
				});
				if (dryRun) return preview;
				if (preview.publishOnDevto && confirm !== true) {
					throw new Error(
						'crosspost_devto requires confirm=true when the DEV.to article will be public',
					);
				}
				return crosspostDevto({
					slug,
					dryRun: false,
					publish: publish === true,
				});
			}),
	);
}
