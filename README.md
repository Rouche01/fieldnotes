# Field Notes

Personal static blog at [fieldnotes.theemate.com](https://fieldnotes.theemate.com).

Posts come from a Directus `fieldnotes` collection at build time only. The live site is plain HTML on Cloudflare Pages — readers never hit the CMS.

## Stack

- Astro (static output) + TypeScript
- Directus CMS (build-time fetch over Tailscale)
- Cloudflare Pages via GitHub Actions + Wrangler

## Local setup

```sh
nvm use   # Node 26 LTS (.nvmrc)
cp .env.example .env
npm install
npm run dev
```

Requires Tailscale for live Directus.

```sh
# Offline scaffold (fixtures; never use in CI)
npm run build:mock

# Live CMS (Tailscale + DIRECTUS_* in .env)
npm run materialize
npm run build
```

`npm run build` always materializes assets into `public/media/`, builds static HTML, then fails if any Directus/homelab hostname remains in `dist/`.

### Directus collection (one-time)

Creates the `fieldnotes` collection on the shared creatuuls Directus (idempotent). Needs an **admin** token. Do not run from CI.

```sh
npm run setup:directus
npm run setup:series          # series collection + note fields
npm run seed:voltmem-series   # optional example arc
```

Role + read-only build token steps: [`infra/directus/README.md`](infra/directus/README.md).

### Writing posts (drafts → Directus)

Work in Cursor on gitignored files under [`drafts/`](drafts/) — copy [`drafts/_template.md`](drafts/_template.md) and see [`drafts/README.md`](drafts/README.md) for frontmatter fields.

From any local repo, Cursor can use the **fieldnotes** MCP (`create_draft`, `write_draft`, `preview_draft`, `dry_run`, `publish_draft`). Other MCP clients on this machine can spawn the same stdio server:

```sh
npm run mcp --silent --prefix /Users/richardemate/Projects/fieldnotes
```

Publish uses a **write/admin** `DIRECTUS_TOKEN` in `.env` (not the read-only CI token). Tailscale must reach Directus.

```sh
DRY_RUN=1 npm run publish:draft -- drafts/my-post.md
npm run publish:draft -- drafts/my-post.md
npm run preview:draft -- drafts/my-post.md
```

Set `status: published` and `published_at` (ISO8601, not in the future) when the note should appear on the site. The Directus rebuild Flow deploys static HTML to Cloudflare Pages.

Cross-posting to DEV.to is a separate, explicit step. `publish:draft` never copies a note to DEV.to. After the Field Notes URL is live:

```sh
DRY_RUN=1 npm run crosspost:devto -- my-post
npm run crosspost:devto -- my-post
npm run crosspost:devto -- my-post --publish
```

Needs `DEVTO_API_KEY` in `.env`. The first write saves a DEV.to draft with `canonical_url` set to the Field Notes URL. `--publish` makes that DEV.to article public. Re-running the same slug updates the existing DEV.to article.

## Commands

| Command | Action |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run materialize` | Fetch CMS + mirror assets → `public/media/` |
| `npm run build` | Materialize → static `dist/` → hostname check |
| `npm run build:mock` | Same with fixtures (`USE_MOCK=1`) |
| `npm run check:dist` | Fail if Directus/homelab hosts appear in `dist/` |
| `npm run preview` | Preview `dist/` locally |
| `npm run preview:draft` | Render a local draft to `drafts/.preview/<slug>.html` |
| `npm run setup:directus` | Create `fieldnotes` collection (admin token) |
| `npm run setup:series` | Create `series` + note membership fields |
| `npm run seed:voltmem-series` | Upsert VoltMem series parts |
| `npm run import:devto` | Import DEV.to posts into Directus |
| `npm run publish:draft` | Upsert a local `drafts/*.md` file into Directus (admin token; see `drafts/`) |
| `npm run crosspost:devto` | Explicitly create/update one DEV.to article from a live Field Note |
| `npm run mcp` | Stdio MCP for drafts from any local client (`--silent` when spawned by MCP hosts) |

## Deploy checklist (hand)

Do these once (or when rotating credentials). Details: [`infra/directus/CI-TAILSCALE.md`](infra/directus/CI-TAILSCALE.md), [`infra/directus/REBUILD-FLOW.md`](infra/directus/REBUILD-FLOW.md).

### 1. GitHub secrets & variables (`Rouche01/fieldnotes`)

| Secret | Purpose |
| --- | --- |
| `TS_OAUTH_CLIENT_ID` | Tailscale OAuth (reuse creatuuls if shared) |
| `TS_OAUTH_SECRET` | Tailscale OAuth secret |
| `DIRECTUS_TOKEN` | Directus `blog-build` read token |
| `CLOUDFLARE_API_TOKEN` | Pages deploy |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account |

| Variable | Required | Notes |
| --- | --- | --- |
| `CMS_TAILSCALE_IP` | yes | Tailscale IP of the CMS host |
| `DIRECTUS_URL` | yes | `https://<cms-hostname>` (Caddy on the Tailnet) |
| `CF_PAGES_PROJECT` | no | Defaults to `fieldnotes` |
| `CLOUDFLARE_WEB_ANALYTICS_TOKEN` | no | Public Web Analytics beacon token (not a secret) |

### 2. Directus `blog-build` role

Read-only on **`fieldnotes`**, **`series`**, and **`directus_files`**. See [`infra/directus/README.md`](infra/directus/README.md).

### 3. Cloudflare Pages

1. Create Pages project **`fieldnotes`** (direct upload / Wrangler; CI deploys `dist/`)
2. Custom domain: `fieldnotes.theemate.com` (canonical host — matches [`SITE.url`](src/lib/site.ts))
3. DNS (theemate.com zone): CNAME → the Pages hostname Cloudflare shows

### 3b. Cloudflare Web Analytics (per-path pageviews)

Beacon is injected at build time from `CLOUDFLARE_WEB_ANALYTICS_TOKEN` ([`src/lib/analytics.ts`](src/lib/analytics.ts)). Empty = no script. This is the public site token from Cloudflare’s snippet — **not** an API credential, so use a GitHub **variable**, not a secret.

1. Cloudflare dashboard → **Web Analytics** → **Add a site** for `fieldnotes.theemate.com` (or Pages → **fieldnotes** → **Metrics** → Enable Web Analytics)
2. Copy the site **token** from Manage site / the JS snippet
3. Local: set `CLOUDFLARE_WEB_ANALYTICS_TOKEN` in `.env`. CI: Settings → **Variables** → same name (optional)
4. Deploy, open a post, confirm `beacon.min.js` loads
5. Web Analytics → site → filter/dimension **Path** (e.g. `/your-slug/`) for per-page views

If Pages Metrics auto-inject works for your project, you can still keep the manual beacon for Direct Upload reliability, or leave the variable unset and rely on injection only — do not double-load both.

### 3c. Search Console (hand checklist)

Not required for crawling, but needed to submit the sitemap and watch coverage/indexing.

1. [Google Search Console](https://search.google.com/search-console) → add a property for `https://fieldnotes.theemate.com` (URL-prefix) or a domain property for `theemate.com`
2. Verify ownership (DNS TXT on `theemate.com`, HTML meta tag, or Cloudflare — pick one)
3. Sitemaps → submit `https://fieldnotes.theemate.com/sitemap-index.xml`
4. Optional: [Bing Webmaster Tools](https://www.bing.com/webmasters) → add the same site → import from Google or submit the same sitemap

Canonical host is apex `fieldnotes.theemate.com` ([`SITE.url`](src/lib/site.ts)). Prefer that property over `www`.

### 4. Directus → rebuild Flow

Create the Flow in Studio for collections `fieldnotes` + `series` with `event_type: directus-publish`. JSON body and env allow-list: [`infra/directus/REBUILD-FLOW.md`](infra/directus/REBUILD-FLOW.md).

### 5. Smoke

1. Actions → **Build and deploy** → Run workflow
2. Confirm Tailscale ping → build → Pages URL
3. Edit a note in Directus → Flow should start another run

### 6. Giscus comments (post pages)

Comments use GitHub Discussions via Giscus. Config lives in [`src/lib/giscus.ts`](src/lib/giscus.ts) (public IDs — not secrets).

Hand setup (once): enable Discussions on `Rouche01/fieldnotes`, install the [Giscus app](https://github.com/apps/giscus), create category **Blog Comments**, confirm IDs at [giscus.app](https://giscus.app).
