import { readEnv } from './config';

/**
 * Cloudflare Web Analytics (privacy-friendly, no cookies).
 * Beacon token is public (ships in HTML) — not an API credential.
 * Set at build time via CLOUDFLARE_WEB_ANALYTICS_TOKEN (local `.env` or
 * GitHub Actions *variable*, not a secret). Empty = no script.
 *
 * Path breakdown: Web Analytics → site → filter/dimension Path (e.g. `/slug/`).
 */
export function cloudflareWebAnalyticsToken(): string {
	return readEnv('CLOUDFLARE_WEB_ANALYTICS_TOKEN') ?? '';
}

export function analyticsEnabled(): boolean {
	return cloudflareWebAnalyticsToken().length > 0;
}
