/**
 * Cloudflare Web Analytics (privacy-friendly, no cookies).
 * Token is public (ships in HTML). Paste from:
 * Cloudflare dashboard → Web Analytics → Manage site → JS snippet
 * Or Pages → fieldnotes → Metrics → Enable (then copy token if using manual beacon).
 *
 * Path breakdown: Web Analytics → site → filter/dimension Path (e.g. `/slug/`).
 */
export const ANALYTICS = {
	/** Empty = beacon not injected. Public — safe to commit (same as the HTML snippet). */
	cloudflareWebAnalyticsToken: 'f882efb3def744779a1115302209ded7',
} as const;

export function analyticsEnabled(): boolean {
	return ANALYTICS.cloudflareWebAnalyticsToken.trim().length > 0;
}
