import { accessSync, constants } from 'node:fs';

/** Load `.env` if present and configure Node TLS for Caddy Local Authority. */
export function bootstrapEnvAndTls(): void {
	try {
		accessSync('.env', constants.R_OK);
		process.loadEnvFile('.env');
	} catch {
		/* CI injects env */
	}

	const caFile = process.env.DIRECTUS_CA_FILE?.trim();
	if (caFile) {
		process.env.NODE_EXTRA_CA_CERTS = caFile;
	} else if (
		process.env.DIRECTUS_INSECURE_TLS === '1' ||
		process.env.DIRECTUS_INSECURE_TLS === 'true'
	) {
		process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
	}
}
