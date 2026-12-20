# Field Notes drafts

WIP posts live here as Markdown with YAML frontmatter. They are **gitignored** (except this file and [`_template.md`](./_template.md)) so you can iterate in Cursor without committing unfinished writing.

## Quick start

1. Copy the template: `cp drafts/_template.md drafts/my-post.md`
2. Fill frontmatter and write the body.
3. Preview the draft locally:
   ```sh
   npm run preview:draft -- drafts/my-post.md
   ```
   Opens nothing by itself; load the printed `drafts/.preview/<slug>.html` file. Local `cover_image` and body images from `drafts/assets/` are copied into the preview folder.
4. Dry-run publish:
   ```sh
   DRY_RUN=1 npm run publish:draft -- drafts/my-post.md
   ```
5. Push to Directus (Tailscale on, **write/admin** `DIRECTUS_TOKEN` in `.env`):
   ```sh
   npm run publish:draft -- drafts/my-post.md
   ```
6. When ready for the live site, set `status: published` and `published_at` to an ISO8601 time that is not in the future, then publish again. The Directus rebuild Flow deploys static HTML to Cloudflare Pages.
7. Optional: after `https://fieldnotes.theemate.com/<slug>/` is live, cross-post that slug to DEV.to with `npm run crosspost:devto -- <slug>` or MCP `crosspost_devto`. Publishing a draft never copies it to DEV.to.

## MCP (any local client)

The fieldnotes MCP always reads and writes **this** `drafts/` folder, even when another repo is open.

Typical flow: `create_draft` → `write_draft` / `add_cover` → `preview_draft` → `dry_run` → `publish_draft`.

| Tool | Action |
| --- | --- |
| `list_drafts` | Local draft slug, title, status, mtime |
| `read_draft` | Frontmatter + body |
| `create_draft` | New `drafts/<slug>.md` from the template (`status: draft`) |
| `write_draft` | Replace or patch a draft; slug stays stable |
| `add_cover` | Copy a local image into `drafts/assets/` |
| `preview_draft` | Render `drafts/.preview/<slug>.html`; returns path + `file://` URL, not HTML |
| `dry_run` | Validate and show the Directus payload |
| `publish_draft` | Upsert Directus; `status: published` needs `confirm: true` |
| `get_post` | Read the Directus row by slug |
| `crosspost_devto` | Explicitly create/update one DEV.to article from a live Field Note |

Cursor: personal MCP config starts `npm run mcp --silent --prefix /Users/richardemate/Projects/fieldnotes`. Other clients should use that same stdio command. Do not put `DIRECTUS_TOKEN` in MCP config; the server loads this repo’s `.env`.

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
- **DEV.to cross-post:** `DEVTO_API_KEY` in `.env` (personal key from DEV.to Settings → Extensions). Local / MCP only.
- **CI:** read-only; never run publish from GitHub Actions with a write token unless you add a dedicated, scoped role later.

## Optional: Directus MCP

Directus MCP `items` can upsert `fieldnotes` directly. Prefer the fieldnotes MCP or `npm run publish:draft` so drafts, `DRY_RUN`, cover upload, and `published_at` checks stay in one path.