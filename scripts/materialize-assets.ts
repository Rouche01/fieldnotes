/**
 * Fetch published fieldnotes (or fixtures), download Directus assets into
 * public/media/, rewrite body/summary URLs, write src/data/generated/posts.json.
 *
 * Must run before `astro build` so public/ is copied into dist/.
 */
import { bootstrapEnvAndTls } from '../src/lib/tls';
import { materializePosts } from '../src/lib/materialize';

bootstrapEnvAndTls();

materializePosts()
	.then((posts) => {
		console.log(`[materialize] wrote ${posts.length} post(s)`);
	})
	.catch((err) => {
		console.error(err instanceof Error ? err.message : err);
		process.exit(1);
	});
