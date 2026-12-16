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

Requires Tailscale for live Directus. Mock/fixture mode and the rest of the pipeline land in the next plan steps.

## Commands

| Command | Action |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` | Production build → `dist/` |
| `npm run preview` | Preview `dist/` locally |
