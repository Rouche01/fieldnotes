import type { FieldNote } from '../lib/types';

/** Sample posts for USE_MOCK=1 — never used in CI. */
export const mockFieldNotes: FieldNote[] = [
	{
		id: 'mock-1',
		title: 'Welcome to Field Notes',
		slug: 'welcome',
		status: 'published',
		published_at: '2026-12-01T10:00:00.000Z',
		summary: 'A short note about this static blog and how it ships from Directus.',
		body: `## Hello

This is a **mock** post used when \`USE_MOCK=1\`.

\`\`\`ts
const site = 'fieldnotes.theemate.com';
console.log(site);
\`\`\`

### Why mock?

So the site can build without Tailscale or Directus during local scaffolding.
`,
		tags: ['meta', 'astro'],
		cover_image: '/media/mock-cover.svg',
		canonical_url: null,
		series: null,
		series_part: null,
	},
	{
		id: 'mock-2',
		title: 'Homelab-backed, reader-safe',
		slug: 'homelab-backed',
		status: 'published',
		published_at: '2026-12-08T14:30:00.000Z',
		summary: 'Posts are fetched only at build time; readers never hit the Tailnet.',
		body: `Content is mirrored into static HTML on Cloudflare Pages.

If the homelab is offline, the last good deploy keeps serving.

![Diagram placeholder](/media/mock-cover.svg)
`,
		tags: ['homelab', 'cloudflare'],
		cover_image: null,
		canonical_url: null,
		series: null,
		series_part: null,
	},
	{
		id: 'mock-3',
		title: 'Tags and RSS',
		slug: 'tags-and-rss',
		status: 'published',
		published_at: '2026-12-15T09:15:00.000Z',
		summary: 'Tag archives and an RSS feed with summaries for syndication.',
		body: `Expect \`/tags/astro/\` style routes and \`/rss.xml\` once pages land.

> Summaries power meta descriptions and the feed.
`,
		tags: ['astro', 'rss'],
		cover_image: null,
		canonical_url: 'https://fieldnotes.theemate.com/tags-and-rss/',
		series: null,
		series_part: null,
	},
];
