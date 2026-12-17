export function readEnv(name: string): string | undefined {
	const fromImport =
		typeof import.meta !== 'undefined' && import.meta.env
			? (import.meta.env[name] as string | undefined)
			: undefined;
	const value = fromImport ?? process.env[name];
	if (typeof value === 'string' && value.trim()) return value.trim();
	return undefined;
}

export function useMock(): boolean {
	const v = (readEnv('USE_MOCK') ?? '').toLowerCase();
	return v === '1' || v === 'true';
}

export function getDirectusConfig(): { url: string; token: string } {
	const url = readEnv('DIRECTUS_URL')?.replace(/\/$/, '');
	const token = readEnv('DIRECTUS_TOKEN');
	if (!url || !token) {
		throw new Error(
			'DIRECTUS_URL and DIRECTUS_TOKEN are required (see .env.example). ' +
				'For offline builds set USE_MOCK=1. CI must never use mock mode.',
		);
	}
	return { url, token };
}

/** Hostnames that must never appear in dist/ (homelab / Directus). */
export function forbiddenHostnames(): string[] {
	const hosts = new Set<string>();
	const extra = readEnv('FORBIDDEN_HOSTNAMES');
	if (extra) {
		for (const part of extra.split(',')) {
			const host = part.trim().toLowerCase();
			if (host) hosts.add(host);
		}
	}
	try {
		const { url } = getDirectusConfig();
		const parsed = new URL(url);
		if (parsed.hostname) hosts.add(parsed.hostname.toLowerCase());
	} catch {
		/* mock / unset */
	}
	return [...hosts];
}
