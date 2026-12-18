import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { bootstrapEnvAndTls } from '../../src/lib/tls';
import {
	directusApi,
	directusFail,
	FIELDNOTES_COLLECTION,
} from '../../scripts/lib/directus-rest';
import { assertSlug } from '../../scripts/lib/drafts';
import { REPO_ROOT } from '../../scripts/lib/publish-draft';
import { runTool } from '../result';

export function registerPostTools(server: McpServer): void {
	server.registerTool(
		'get_post',
		{
			title: 'Get Directus post',
			description:
				'Read a fieldnotes item from Directus by slug, including drafts. Does not write.',
			inputSchema: z.object({
				slug: z.string().min(1).describe('fieldnotes slug'),
			}),
		},
		async ({ slug }) =>
			runTool(async () => {
				bootstrapEnvAndTls(REPO_ROOT);
				const safe = assertSlug(slug);
				const qs = new URLSearchParams({
					'filter[slug][_eq]': safe,
					fields:
						'id,title,slug,status,published_at,summary,body,tags,canonical_url,series,series_part,cover_image',
					limit: '1',
				});
				const res = await directusApi<Record<string, unknown>[]>(
					'GET',
					`/items/${FIELDNOTES_COLLECTION}?${qs}`,
				);
				if (!res.ok) {
					directusFail(`GET fieldnotes by slug=${safe}`, res.status, res.raw);
				}
				const item = res.data?.[0] ?? null;
				if (!item) throw new Error(`No Directus fieldnotes item for slug=${safe}`);
				return item;
			}),
	);
}
