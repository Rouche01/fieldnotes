import { McpServer } from '@modelcontextprotocol/server';
import { registerCrosspostTools } from './tools/crosspost';
import { registerDraftTools } from './tools/drafts';
import { registerPostTools } from './tools/posts';
import { registerPublishTools } from './tools/publish';

export function createFieldnotesServer(): McpServer {
	const server = new McpServer(
		{
			name: 'fieldnotes',
			version: '0.1.0',
		},
		{
			instructions: [
				'Author Field Notes posts as local markdown drafts in the fieldnotes repo, then upsert to Directus.',
				'Flow: create_draft → write_draft / add_cover → preview_draft → dry_run → publish_draft.',
				'Default to status draft. Going live requires status published, published_at <= now, and publish_draft confirm=true.',
				'Keep slug stable after publish. Prefer these tools over raw Directus items writes.',
				'DEV.to cross-post is explicit: call crosspost_devto for one slug after the Field Notes URL is live. Never cross-post as a side effect of publish_draft.',
				'Never delete Directus items unless the user explicitly confirms. This server has no delete tool.',
			].join(' '),
			logger: {
				debug: (...args: unknown[]) => console.error('[fieldnotes-mcp]', ...args),
				warn: (...args: unknown[]) => console.error('[fieldnotes-mcp]', ...args),
			},
		},
	);

	registerDraftTools(server);
	registerPublishTools(server);
	registerPostTools(server);
	registerCrosspostTools(server);
	return server;
}
