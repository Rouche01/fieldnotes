import { accessSync, constants } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';

/**
 * Load `.env` if present and configure Node TLS for Caddy Local Authority.
 * `root` defaults to cwd so existing npm scripts keep working when run from the repo.
 */
export function bootstrapEnvAndTls(root = process.cwd()): void {
	const envPath = join(root, '.env');
	try {
		accessSync(envPath, constants.R_OK);
		process.loadEnvFile(envPath);
	} catch {
		/* CI injects env */
	}

	const caFile = process.env.DIRECTUS_CA_FILE?.trim();
	if (caFile) {
		process.env.NODE_EXTRA_CA_CERTS = isAbsolute(caFile)
			? caFile
			: resolve(root, caFile);
	} else if (
		process.env.DIRECTUS_INSECURE_TLS === '1' ||
		process.env.DIRECTUS_INSECURE_TLS === 'true'
	) {
		process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
	}
}
