# Tailscale CI + Cloudflare Pages deploy

## CMS URL for GitHub Actions

Directus is reached over the Tailnet via Caddy (`https://directus.hsv`), not raw `:8055`.

Defaults in [`.github/workflows/deploy.yml`](../../.github/workflows/deploy.yml):

- Ping / build: `https://directus.hsv`
- Tailscale ping target: `100.123.154.59`
- Hostname: workflow writes `directus.hsv` → Tailscale IP into `/etc/hosts`
- TLS: Caddy Local Authority → `curl -k` and `DIRECTUS_INSECURE_TLS=1` at build time (private Tailnet only)

Optional repo **variables**:

| Name | Example |
|------|---------|
| `CMS_TAILSCALE_IP` | `100.123.154.59` |
| `DIRECTUS_URL` | `https://directus.hsv` |
| `CF_PAGES_PROJECT` | `fieldnotes` |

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

- ThinkPad must carry **`tag:cms`**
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

1. Add secrets above on `Rouche01/fieldnotes`
2. Actions → **Build and deploy** → **Run workflow**
3. Expect: Tailscale → build → Pages deploy URL in the job log
