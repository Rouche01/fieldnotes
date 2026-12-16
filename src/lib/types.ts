export type DirectusFile = {
	id: string;
	filename_download?: string | null;
	type?: string | null;
	width?: number | null;
	height?: number | null;
};

/** How notes in a series are connected — soft label, not separate collections. */
export type SeriesKind = 'project' | 'experiment' | 'concept';

export type SeriesRef = {
	id: string;
	name: string;
	slug: string;
	description: string | null;
	kind: SeriesKind | null;
};

export type FieldNote = {
	id: string;
	title: string;
	slug: string;
	status: 'draft' | 'published' | string;
	published_at: string | null;
	summary: string | null;
	body: string | null;
	tags: string[];
	/** Local site path after materialize, e.g. `/media/abc.jpg`, or null */
	cover_image: string | null;
	canonical_url: string | null;
	series: SeriesRef | null;
	/** 1-based order within series */
	series_part: number | null;
};

/** Raw shape from Directus before asset rewriting */
export type FieldNoteRaw = {
	id: string;
	title: string;
	slug: string;
	status: string;
	published_at: string | null;
	summary: string | null;
	body: string | null;
	tags: string[] | string | null;
	cover_image: string | DirectusFile | null;
	canonical_url: string | null;
	series: SeriesRef | string | null;
	series_part: number | null;
};
