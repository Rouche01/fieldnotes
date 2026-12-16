export const SITE = {
	name: 'Field Notes',
	tagline: 'Working notes from building, breaking, and understanding systems.',
	description:
		'Experiments across AI agents, infrastructure, the web, and the odd research rabbit hole — written while they’re still warm.',
	url: 'https://fieldnotes.theemate.com',
	locale: 'en',
	links: {
		home: 'https://theemate.com/',
		github: 'https://github.com/Rouche01',
		/** Update to your profile URL when known */
		linkedin: 'https://www.linkedin.com/',
	},
} as const;

export function absoluteUrl(path: string): string {
	const base = SITE.url.replace(/\/$/, '');
	if (!path || path === '/') return `${base}/`;
	return path.startsWith('http') ? path : `${base}${path.startsWith('/') ? path : `/${path}`}`;
}
