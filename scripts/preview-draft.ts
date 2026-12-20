/**
 * Render a local draft to a static HTML preview (same markdown pipeline as the live site).
 *
 *   npm run preview:draft -- drafts/<slug>.md
 */

import { resolve } from 'node:path';
import { draftPathForSlug } from './lib/drafts';
import { previewDraft } from './lib/preview-draft';

function usage(): never {
	console.error('Usage: npm run preview:draft -- <slug-or-path-to-draft.md>');
	process.exit(1);
}

function resolveDraftArg(arg: string): string {
	if (arg.endsWith('.md') || arg.includes('/') || arg.includes('\\')) {
		return resolve(arg.startsWith('/') ? arg : resolve(process.cwd(), arg));
	}
	return draftPathForSlug(arg);
}

async function main(): Promise<void> {
	const arg = process.argv.slice(2).find((a) => !a.startsWith('-'));
	if (!arg) usage();

	const result = await previewDraft({ draftPath: resolveDraftArg(arg) });
	console.log(`Preview draft → ${result.outPath}`);
	console.log(`File URL: ${result.fileUrl}`);
	if (result.warnings.length) {
		console.error('\nWarnings:');
		for (const warning of result.warnings) console.error(`- ${warning}`);
	}
}

main().catch((err) => {
	console.error(err instanceof Error ? err.message : err);
	process.exit(1);
});
