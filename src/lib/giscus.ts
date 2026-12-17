/**
 * Giscus embed config (GitHub Discussions).
 * IDs come from https://giscus.app — public, safe to commit.
 */
export const GISCUS = {
	repo: 'Rouche01/fieldnotes',
	repoId: 'R_kgDOWWNp9w',
	category: 'Blog Comments',
	categoryId: 'DIC_kwDOWWNp984DNtta',
	mapping: 'pathname',
	strict: '0',
	reactionsEnabled: '1',
	emitMetadata: '0',
	inputPosition: 'bottom',
	lang: 'en',
	loading: 'lazy',
	/** Giscus theme names keyed by site `data-appearance`. */
	themes: {
		light: 'noborder_light',
		dark: 'transparent_dark',
	},
} as const;

export function giscusEnabled(): boolean {
	return Boolean(
		GISCUS.repo &&
			GISCUS.repoId &&
			GISCUS.category &&
			GISCUS.categoryId,
	);
}
