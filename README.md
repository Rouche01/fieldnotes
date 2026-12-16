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
```

Role + read-only build token steps: [`infra/directus/README.md`](infra/directus/README.md).

## Commands

| Command | Action |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run materialize` | Fetch CMS + mirror assets → `public/media/` |
| `npm run build` | Materialize → static `dist/` → hostname check |
| `npm run build:mock` | Same with fixtures (`USE_MOCK=1`) |
| `npm run check:dist` | Fail if Directus/homelab hosts appear in `dist/` |
| `npm run preview` | Preview `dist/` locally |
| `npm run setup:directus` | Create `fieldnotes` collection (admin token) |
