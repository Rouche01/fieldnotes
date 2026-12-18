/**
 * Upsert a local draft markdown file into Directus `fieldnotes`.
 *
 * Usage (Tailscale + admin/write token):
 *   DRY_RUN=1 npm run publish:draft -- drafts/my-post.md
 *   npm run publish:draft -- drafts/my-post.md
 */

import { resolve } from 'node:path';
import { directusBaseUrl, isDryRun } from './lib/directus-rest';
import { publishDraft } from './lib/publish-draft';

function usage(): never {
	console.error('Usage: npm run publish:draft -- <path-to-draft.md>');
	process.exit(1);
}

async function main(): Promise<void> {
	const relOrAbs = process.argv.slice(2).find((a) => !a.startsWith('-'));
	if (!relOrAbs) usage();

	const dryRun = isDryRun();
	const draftPath = resolve(process.cwd(), relOrAbs);
	const result = await publishDraft({ draftPath, dryRun });

	console.log(`Publish draft → Directus (dry_run=${result.dryRun})`);
	console.log(`Directus: ${directusBaseUrl()}`);
	console.log(`File: ${draftPath}`);
	console.log(`Slug: ${result.slug}`);

	if (result.dryRun) {
		console.log('\nPayload (cover may be a placeholder in dry-run):\n');
		console.log(JSON.stringify(result.payload, null, 2));
		return;
	}

	console.log(`\n${result.action} fieldnotes item (slug=${result.slug})`);
}

main().catch((err) => {
	console.error(err instanceof Error ? err.message : err);
	process.exit(1);
});
