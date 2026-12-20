/**
 * Explicitly cross-post one published Field Note to DEV.to.
 * Does not run as part of publish:draft.
 *
 * Usage:
 *   DRY_RUN=1 npm run crosspost:devto -- <slug>
 *   npm run crosspost:devto -- <slug>
 *   npm run crosspost:devto -- <slug> --publish
 */

import { isDryRun } from './lib/directus-rest';
import { bootstrapEnvAndTls } from '../src/lib/tls';
import { REPO_ROOT } from './lib/publish-draft';
import { crosspostDevto } from './lib/crosspost-devto';

function usage(): never {
	console.error(
		'Usage: npm run crosspost:devto -- <slug> [--publish]\n' +
			'  DRY_RUN=1  print the DEV.to payload without writing\n' +
			'  --publish  publish the DEV.to article (default: save/update as a DEV draft unless it is already live)',
	);
	process.exit(1);
}

async function main(): Promise<void> {
	bootstrapEnvAndTls(REPO_ROOT);

	const args = process.argv.slice(2);
	const slug = args.find((a) => !a.startsWith('-'));
	if (!slug) usage();

	const dryRun = isDryRun();
	const publish = args.includes('--publish');
	const result = await crosspostDevto({ slug, dryRun, publish });

	console.log(`Cross-post Field Notes → DEV.to (dry_run=${result.dryRun})`);
	console.log(`Slug: ${result.slug}`);
	console.log(`Canonical: ${result.canonicalUrl}`);
	console.log(`Live Field Notes URL: ${result.live ? 'yes' : 'no'}`);
	console.log(`Action: ${result.action}`);
	if (result.existing) {
		console.log(
			`Existing DEV.to article: ${result.existing.id} ${result.existing.url} (published=${result.existing.published})`,
		);
	} else {
		console.log('Existing DEV.to article: none');
	}
	console.log(`DEV.to published after write: ${result.publishOnDevto}`);

	if (result.warnings.length) {
		console.log('\nWarnings:');
		for (const warning of result.warnings) console.log(`- ${warning}`);
	}

	if (result.dryRun) {
		console.log('\nPayload:\n');
		console.log(JSON.stringify(result.payload, null, 2));
		return;
	}

	console.log(
		`\n${result.action}d DEV.to article ${result.devto?.id} ${result.devto?.url}`,
	);
}

main().catch((err) => {
	console.error(err instanceof Error ? err.message : err);
	process.exit(1);
});
