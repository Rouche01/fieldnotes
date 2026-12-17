export const SITE = {
	name: 'Field Notes',
	tagline: 'Working notes from building, breaking, and understanding systems.',
	description:
		'Working notes from building, breaking, and understanding systems — written while they’re still warm.',
	url: 'https://fieldnotes.theemate.com',
	locale: 'en',
	/** Default share card when a page has no cover (`public/og-default.jpg`). */
	defaultOgImage: '/og-default.jpg',
	links: {
		home: 'https://theemate.com/',
		github: 'https://github.com/Rouche01',
		linkedin: 'https://www.linkedin.com/in/emate-richard',
	},
} as const;

export function absoluteUrl(path: string): string {
	const base = SITE.url.replace(/\/$/, '');
	if (!path || path === '/') return `${base}/`;
	return path.startsWith('http') ? path : `${base}${path.startsWith('/') ? path : `/${path}`}`;
}
