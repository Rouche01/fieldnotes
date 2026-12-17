# Field Notes drafts

WIP posts live here as Markdown with YAML frontmatter. They are **gitignored** (except this file and [`_template.md`](./_template.md)) so you can iterate in Cursor without committing unfinished writing.

## Quick start

1. Copy the template: `cp drafts/_template.md drafts/my-post.md`
2. Fill frontmatter and write the body.
3. Dry-run publish (once `npm run publish:draft` exists):
   ```sh
   DRY_RUN=1 npm run publish:draft -- drafts/my-post.md
   ```
4. Push to Directus (Tailscale on, **write/admin** `DIRECTUS_TOKEN` in `.env`):
   ```sh
   npm run publish:draft -- drafts/my-post.md
   ```
5. When ready for the live site, set `status: published` and `published_at` to an ISO8601 time, then publish again. The Directus rebuild Flow deploys static HTML to Cloudflare Pages.

Optional: after a successful publish, move the file to `drafts/.published/` (also gitignored) so you do not accidentally re-upsert an old draft.

## Frontmatter

| Field | Required | Notes |
| --- | --- | --- |
| `title` | yes | Display title |
| `slug` | yes | URL segment (`my-post` → `/my-post/`). Keep stable after publish. |
| `status` | yes | `draft` or `published` |
| `published_at` | if published | ISO8601; site only builds notes with `status: published` and `published_at` ≤ now |
| `summary` | recommended | Meta description, OG, RSS excerpt |
| `tags` | no | YAML array of strings |
| `canonical_url` | no | Absolute URL when cross-posting; omit to use [fieldnotes.theemate.com](https://fieldnotes.theemate.com) |
| `series` | no | `series` collection slug |
| `series_part` | no | 1-based order in the series |
| `cover_image` | no | Path under `drafts/assets/` or `https://` URL (uploaded on publish) |

## Assets

Put local images in `drafts/assets/` (gitignored). Reference them in frontmatter as `cover_image: assets/hero.png` or in the body after publish (prefer materialized `/media/` URLs on the live site).

## Tokens

- **Local publish:** admin or write token in `.env` — not the read-only `blog-build` token used in CI.
- **CI:** read-only; never run publish from GitHub Actions with a write token unless you add a dedicated, scoped role later.

## Optional: Directus MCP

In Cursor you can upsert the same payload via the Directus MCP `items` tool: read by `slug`, then `create` or `update` on `fieldnotes`. Prefer `npm run publish:draft` when both are available — it is versioned and supports `DRY_RUN`.