/// <reference types="astro/client" />

interface ImportMetaEnv {
	readonly DIRECTUS_URL?: string;
	readonly DIRECTUS_TOKEN?: string;
	readonly DIRECTUS_CA_FILE?: string;
	readonly DIRECTUS_INSECURE_TLS?: string;
	readonly USE_MOCK?: string;
}

interface ImportMeta {
	readonly env: ImportMetaEnv;
}
