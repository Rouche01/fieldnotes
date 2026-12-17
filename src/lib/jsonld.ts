import { SITE, absoluteUrl } from './site';

const AUTHOR = {
	'@type': 'Person' as const,
	name: 'Richard Emate',
	url: SITE.links.home,
	sameAs: [SITE.links.github, SITE.links.linkedin],
};

const PUBLISHER = {
	'@type': 'Organization' as const,
	name: SITE.name,
	url: SITE.url,
};

export function websiteJsonLd() {
	return {
		'@context': 'https://schema.org',
		'@type': 'WebSite',
		name: SITE.name,
		description: SITE.description,
		url: absoluteUrl('/'),
		inLanguage: SITE.locale,
		publisher: PUBLISHER,
		author: AUTHOR,
	};
}

export function blogPostingJsonLd(input: {
	title: string;
	description: string;
	url: string;
	datePublished?: string | null;
	image?: string | null;
}) {
	const rawImage = input.image?.trim() || SITE.defaultOgImage;
	const image = rawImage.startsWith('http')
		? rawImage
		: absoluteUrl(rawImage);

	return {
		'@context': 'https://schema.org',
		'@type': 'BlogPosting',
		headline: input.title,
		description: input.description,
		url: input.url,
		mainEntityOfPage: {
			'@type': 'WebPage',
			'@id': input.url,
		},
		...(input.datePublished
			? { datePublished: input.datePublished }
			: {}),
		...(image ? { image: [image] } : {}),
		author: AUTHOR,
		publisher: PUBLISHER,
		inLanguage: SITE.locale,
		isPartOf: {
			'@type': 'Blog',
			name: SITE.name,
			url: absoluteUrl('/'),
		},
	};
}
