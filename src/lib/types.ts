export type DirectusFile = {
	id: string;
	filename_download?: string | null;
	type?: string | null;
	width?: number | null;
	height?: number | null;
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
};
