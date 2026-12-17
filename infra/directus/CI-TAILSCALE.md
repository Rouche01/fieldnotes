# Tailscale CI + Cloudflare Pages deploy

## CMS URL for GitHub Actions

Directus is reached over the Tailnet via Caddy (`https://<cms-hostname>`), not raw `:8055`.

Required repo **variables** (no hardcoded defaults in the workflow):

| Name | Example shape |
|------|---------------|
| `CMS_TAILSCALE_IP` | `<cms-tailscale-ip>` |
| `DIRECTUS_URL` | `https://<cms-hostname>` |
| `CF_PAGES_PROJECT` | `fieldnotes` (optional; defaults in workflow) |
| `CLOUDFLARE_WEB_ANALYTICS_TOKEN` | public Web Analytics beacon (optional; not a secret) |

The workflow:

- Pings `CMS_TAILSCALE_IP` after joining the Tailnet
- Maps `<cms-hostname>` (parsed from `DIRECTUS_URL`) → that IP in `/etc/hosts` (private DNS often fails on GHA runners)
- Builds with `DIRECTUS_URL` + `DIRECTUS_TOKEN`
- TLS: Caddy Local Authority → `curl -k` and `DIRECTUS_INSECURE_TLS=1` at build time (private Tailnet only)

## Required secrets

| Name | From |
|------|------|
| `TS_OAUTH_CLIENT_ID` | Tailscale OAuth client (same as creatuuls-lp if shared) |
| `TS_OAUTH_SECRET` | Tailscale OAuth client secret |
| `DIRECTUS_TOKEN` | Directus `blog-build` static token — read `fieldnotes`, `series`, `directus_files` |
| `CLOUDFLARE_API_TOKEN` | Cloudflare API token with Pages edit |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account ID |

OAuth client must allow tag **`tag:ci`** and **Auth Keys: Write**.

## ACL reminder

- CMS host must carry **`tag:cms`**
- Grant: `tag:ci` → `tag:cms` port **443** (Caddy → Directus)

```json
{
  "action": "accept",
  "src": ["tag:ci"],
  "dst": ["tag:cms:443"]
}
```

## What the workflow does

1. Join Tailnet as `tag:ci`
2. `curl` Directus `/server/ping`
3. `npm ci` + `npm run build` with `DIRECTUS_URL` + `DIRECTUS_TOKEN`
4. Upload `dist` as artifact **`fieldnotes-site`**
5. `wrangler pages deploy dist` → Cloudflare Pages project **`fieldnotes`**

## Pages project

CI creates the **`fieldnotes`** Pages project on first run if missing (`wrangler pages project create`). You can also create it in the dashboard: **Workers & Pages → Create → Pages → Direct Upload**, name `fieldnotes`.

## Smoke test

1. Add secrets + variables above on `Rouche01/fieldnotes`
2. Actions → **Build and deploy** → **Run workflow**
3. Expect: Tailscale → build → Pages deploy URL in the job log
