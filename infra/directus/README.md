# Directus — Field Notes collection

Field Notes uses the **same Directus instance as creatuuls-lp** (`https://<cms-hostname>` over Tailscale / Caddy). Content lives in a separate collection: **`fieldnotes`**. Do not modify the creatuuls `posts` collection.

## Collection schema

| Field | Type | Notes |
| --- | --- | --- |
| `id` | UUID (PK) | Auto |
| `title` | string, required | |
| `slug` | string, unique, required | URL `/<slug>/` |
| `status` | dropdown: `draft` \| `published` | Default `draft` |
| `published_at` | timestamp | Built when ≤ now and status is published |
| `summary` | text | Meta description, OG, RSS |
| `body` | Markdown (long text) | |
| `tags` | JSON / tags UI | Array of strings |
| `cover_image` | file (image) | Optional; mirrored at build. Target **1000×420** (DEV.to cover ratio) for a uniform post header |)
| `canonical_url` | string | Optional **external** preferred URL only; leave empty so the site self-canonicalizes to `fieldnotes.theemate.com/<slug>/` |
| `series` | M2O → `series` | Optional series membership |
| `series_part` | integer | 1-based order within the series |

### `series` collection

One collection for every arc — a **project**, **experiment**, or **concept** (optional `kind` label). Not separate types.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | UUID (PK) | Auto |
| `name` | string, required | Display name |
| `slug` | string, unique | URL `/series/<slug>/` |
| `description` | text | Optional series-page blurb |
| `kind` | `project` \| `experiment` \| `concept` | Optional |

```bash
DIRECTUS_INSECURE_TLS=1 npm run setup:series
DIRECTUS_INSECURE_TLS=1 npm run seed:voltmem-series   # example arc
```

Grant **`blog-build` read** on `series` as well as `fieldnotes`.

## 1. Run the setup script (once, idempotent)

Needs an **Administrator** static token (must be allowed to create collections/fields). A read-only build token will return **403** on `/collections` — that is expected.

On Tailscale:

```bash
cd /path/to/fieldnotes
cp .env.example .env
# DIRECTUS_URL=https://<cms-hostname>
# DIRECTUS_TOKEN=<admin-user-static-token>   # NOT the blog-build / CMS_TOKEN
```

How to get an admin token:

1. Directus Studio → **User Directory** → open an **Administrator** user
2. **Token** → Generate → **Save** the user (token only appears after save)
3. Paste into `.env` as `DIRECTUS_TOKEN`
4. Run `npm run setup:directus` (plus `DIRECTUS_CA_FILE=…` or `DIRECTUS_INSECURE_TLS=1` as needed)
5. After schema exists, create the `blog-build` role/token (below) and use **that** for `npm run build` / CI — keep the admin token out of GitHub Actions

Safe to re-run: existing collection/fields/relation are skipped. You do **not** create the collection in Studio first — the script creates it.

### TLS: trust Caddy (preferred) vs skip verify (fallback)

`https://<cms-hostname>` is terminated by Caddy with a **Caddy Local Authority** cert. macOS `curl` often trusts it via Keychain; **Node does not** unless you give it the CA.

**Preferred — verified TLS** (`NODE_EXTRA_CA_CERTS` via `DIRECTUS_CA_FILE`):

1. On the CMS host, copy the local root CA (path varies by Caddy install; common locations):

   ```bash
   # typical user/data dirs — pick the one that exists
   ls ~/.local/share/caddy/pki/authorities/local/root.crt
   ls /var/lib/caddy/.local/share/caddy/pki/authorities/local/root.crt
   ```

2. Copy that file to your Mac, e.g. `~/Projects/fieldnotes/certs/caddy-root.crt` (gitignored).

3. Run:

   ```bash
   DIRECTUS_CA_FILE=./certs/caddy-root.crt npm run setup:directus
   ```

   Or in `.env`:

   ```env
   DIRECTUS_CA_FILE=./certs/caddy-root.crt
   ```

Use the same CA file for `npm run build` / `npm run dev` later so Astro’s Node fetch verifies TLS too. For GitHub Actions, store the PEM as a secret/variable, write it to a file in the job, and set `DIRECTUS_CA_FILE` (or `NODE_EXTRA_CA_CERTS`) — avoid `NODE_TLS_REJECT_UNAUTHORIZED=0` when you can.

**Fallback — skip verification** (Tailnet-only, same as current creatuuls CI):

```bash
DIRECTUS_INSECURE_TLS=1 npm run setup:directus
```

## 2. Create a read-only `blog-build` role

Prefer a dedicated role so CI cannot write CMS data.

### In Directus Studio

1. **Settings → Access Control → Roles & Permissions → Create Role**
2. Name: `blog-build`
3. App Access: **off** (API-only is enough)
4. Admin Access: **off**

### Permissions for `blog-build`

| Collection | Create | Read | Update | Delete | Notes |
| --- | --- | --- | --- | --- | --- |
| `fieldnotes` | none | **All** (or All items) | none | none | Build reads published posts; filtering by status happens in Astro |
| `series` | none | **All** | none | none | Nested on notes + `/series/<slug>/` pages |
| `directus_files` | none | **All** | none | none | Cover images + any `/assets/` files referenced in bodies |

Leave all other collections at **No access**.

Exact UI labels vary slightly by Directus version; the rule is: **read-only on `fieldnotes` + `series` + `directus_files`**.

## 3. Create a static token for builds

1. **User Directory → Invite / create user** (or reuse a dedicated machine user)
2. Assign role **`blog-build`**
3. Open the user → **Token** → Generate → **Save** the user
4. Copy the token into:
   - Local `.env` as `DIRECTUS_TOKEN` (never commit)
   - GitHub Actions secret `DIRECTUS_TOKEN` on `Rouche01/fieldnotes`

If you already have a creatuuls build token (`CMS_TOKEN`), you can instead **add** read permission on `fieldnotes` to that role — still prefer a dedicated `blog-build` role when practical.

## 4. Smoke-check from your Mac (Tailscale)

```bash
curl -fsSk "$DIRECTUS_URL/server/ping"
curl -fsSk -H "Authorization: Bearer $DIRECTUS_TOKEN" \
  "$DIRECTUS_URL/items/fieldnotes?limit=1"
```

Expect `pong` / JSON. A 401/403 means the token or permissions are wrong.

## Canonicals (Field Notes first)

Leave `canonical_url` empty for normal posts. Seo then emits `https://fieldnotes.theemate.com/<slug>/`.

When cross-posting **to** DEV.to, set the **DEV article’s** canonical URL field to the Field Notes URL (done on DEV, not in Directus). Prefer the explicit command `npm run crosspost:devto -- <slug>` or MCP `crosspost_devto`; `publish:draft` does not copy posts to DEV.to.

Clear leftover DEV imports that still store a `dev.to` canonical:

```bash
DRY_RUN=1 DIRECTUS_INSECURE_TLS=1 npm run clear:dev-canonicals
DIRECTUS_INSECURE_TLS=1 npm run clear:dev-canonicals
```

## Import from DEV.to (legacy)

One-off (idempotent) import from [dev.to/rouche01](https://dev.to/rouche01). Leaves `canonical_url` null (self-canonical on Field Notes). Re-run updates existing rows matched by `slug`.

```bash
# Preview only
DRY_RUN=1 DIRECTUS_INSECURE_TLS=1 npm run import:devto

# Write to Directus (admin / create+update token)
DIRECTUS_INSECURE_TLS=1 npm run import:devto
```

Optional: `DEVTO_USERNAME=rouche01` (default).

Cover images are imported into Directus files when present.

Posts whose Markdown is only a `{% embed https://dev.to/... %}` Liquid tag (cross-post stubs) are **skipped** so Field Notes does not duplicate the embedded article.

Inline images that still point at DEV/CDN hosts are left as-is in Markdown (readers load them from DEV); only Directus `/assets/` URLs are mirrored at build time.

## Related

- Site build never calls Directus from the browser — only at `astro build` time.
- Publish → rebuild Flow is documented later (CI plan step) and mirrors creatuuls `REBUILD-FLOW.md` with `event_type: directus-publish` on collection `fieldnotes`.
