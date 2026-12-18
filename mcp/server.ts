/**
 * Field Notes drafts MCP (in-repo stdio).
 *
 *   npm run mcp
 *
 * Cursor / other local clients should spawn this command. Secrets stay in the
 * fieldnotes .env; do not put DIRECTUS_TOKEN in mcp.json.
 */

import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { bootstrapEnvAndTls } from '../src/lib/tls';
import { REPO_ROOT } from '../scripts/lib/publish-draft';
import { createFieldnotesServer } from './create-server';

process.chdir(REPO_ROOT);
bootstrapEnvAndTls(REPO_ROOT);

function buildServer() {
	return createFieldnotesServer();
}

serveStdio(buildServer);
console.error('fieldnotes MCP server running on stdio');
