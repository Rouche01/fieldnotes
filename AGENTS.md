## Blog drafts

New posts are authored as Markdown with YAML frontmatter under [`drafts/`](drafts/). Only [`drafts/README.md`](drafts/README.md) and [`drafts/_template.md`](drafts/_template.md) are committed; other `drafts/**/*.md` files are gitignored.

When the user wants a new or updated post:

1. Prefer the **fieldnotes** MCP (`create_draft`, `write_draft`, `add_cover`, `preview_draft`, `dry_run`, `publish_draft`, `get_post`). Drafts always live in this repo’s `drafts/`, even if another project is open.
2. Otherwise copy or edit `drafts/<slug>.md` using [`drafts/_template.md`](drafts/_template.md) frontmatter fields (`title`, `slug`, `status`, `published_at`, `summary`, `tags`, `canonical_url`, optional `series` / `series_part` / `cover_image`).
3. Keep `slug` stable after the post is published on the site.
4. Prefer previewing and publishing through the script or MCP (not raw REST in chat unless the user asks):
   - `preview_draft` / `npm run preview:draft -- drafts/<file>.md` — render `drafts/.preview/<slug>.html`
   - `dry_run` / `DRY_RUN=1 npm run publish:draft -- drafts/<file>.md` — validate and show payload
   - `publish_draft` / `npm run publish:draft -- drafts/<file>.md` — requires Tailscale and a **write/admin** `DIRECTUS_TOKEN` in `.env` (never the read-only `blog-build` CI token)
5. For `status: published`, `published_at` must be set (ISO8601) and ≤ now. MCP `publish_draft` also requires `confirm: true` to go live.
6. Do not commit draft bodies. Do not delete Directus `fieldnotes` items unless the user explicitly confirms.
7. Optional: Directus MCP `items` on `fieldnotes` may upsert the same payload; prefer fieldnotes MCP or `npm run publish:draft` when available.
8. DEV.to cross-post is opt-in per slug. Use `crosspost_devto` / `npm run crosspost:devto -- <slug>` only when the user asks. Never cross-post as part of `publish_draft`. Default write is a DEV.to draft; going public on DEV.to needs `--publish` or MCP `publish: true` and `confirm: true`.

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
