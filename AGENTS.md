## Blog drafts

New posts are authored as Markdown with YAML frontmatter under [`drafts/`](drafts/). Only [`drafts/README.md`](drafts/README.md) and [`drafts/_template.md`](drafts/_template.md) are committed; other `drafts/**/*.md` files are gitignored.

When the user wants a new or updated post:

1. Copy or edit `drafts/<slug>.md` using [`drafts/_template.md`](drafts/_template.md) frontmatter fields (`title`, `slug`, `status`, `published_at`, `summary`, `tags`, `canonical_url`, optional `series` / `series_part` / `cover_image`).
2. Keep `slug` stable after the post is published on the site.
3. Prefer publishing through the script (not raw REST in chat unless the user asks):
   - `DRY_RUN=1 npm run publish:draft -- drafts/<file>.md` — validate and show payload
   - `npm run publish:draft -- drafts/<file>.md` — requires Tailscale and a **write/admin** `DIRECTUS_TOKEN` in `.env` (never the read-only `blog-build` CI token)
4. For `status: published`, `published_at` must be set (ISO8601). Site builds only include published notes with `published_at` ≤ now.
5. Do not commit draft bodies. Do not delete Directus `fieldnotes` items unless the user explicitly confirms.
6. Optional: Directus MCP `items` on `fieldnotes` may upsert the same payload; prefer `npm run publish:draft` when both are available.

## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)
