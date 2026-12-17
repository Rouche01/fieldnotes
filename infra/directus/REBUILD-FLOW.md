# Directus → GitHub rebuild Flow (Field Notes)

When a `fieldnotes` or `series` item is **created** or **updated**, Directus should call GitHub `repository_dispatch` so Actions rebuilds the site.

Workflow: [`.github/workflows/deploy.yml`](../../.github/workflows/deploy.yml) (`types: [directus-publish]`).

Use a **dedicated** PAT for Field Notes — do not reuse creatuuls `GITHUB_REPO_DISPATCH_TOKEN`.

## 1. GitHub token (once)

Fine-grained PAT (or classic `repo`) that can dispatch workflows on `Rouche01/fieldnotes` only.

On the Directus host `.env` (do not commit):

```env
# Field Notes only (separate from creatuuls GITHUB_REPO_DISPATCH_TOKEN)
GITHUB_FIELDNOTES_DISPATCH_TOKEN=github_pat_...
GITHUB_FIELDNOTES_OWNER=Rouche01
GITHUB_FIELDNOTES_NAME=fieldnotes
FLOWS_ENV_ALLOW_LIST=...,GITHUB_FIELDNOTES_DISPATCH_TOKEN,GITHUB_FIELDNOTES_OWNER,GITHUB_FIELDNOTES_NAME
```

Those vars must also be **passed into the container** via `docker-compose.yml` `environment:` (not only present in `.env`). Allow-list alone is not enough — if `GITHUB_FIELDNOTES_*` are missing inside the container, the webhook URL becomes `…/repos///dispatches` and GitHub never gets a valid dispatch.

After changing compose or `.env`:

```bash
cd /path/to/directus   # your Directus compose project on the CMS host
docker compose up -d
docker compose exec directus env | grep GITHUB_FIELDNOTES
```

## 2. Create the Flow in Directus Studio

**Settings → Flows → Create Flow**

| Setting | Value |
|---------|--------|
| Name | `Rebuild Field Notes on content change` |
| Status | Active |
| Trigger | **Event Hook** |
| Type | **Action (Non-Blocking)** |
| Scope | `items.create`, `items.update` |
| Collections | `fieldnotes`, `series` |

Add operation **Webhook / Request URL**:

| Setting | Value |
|---------|--------|
| Key | `github_dispatch_fieldnotes` |
| Method | `POST` |
| URL | `https://api.github.com/repos/{{$env.GITHUB_FIELDNOTES_OWNER}}/{{$env.GITHUB_FIELDNOTES_NAME}}/dispatches` |
| Headers | `Authorization` → `Bearer {{$env.GITHUB_FIELDNOTES_DISPATCH_TOKEN}}` |
| | `Accept` → `application/vnd.github+json` |
| | `X-GitHub-Api-Version` → `2022-11-28` |

**Request body** (valid JSON):

```json
{
  "event_type": "directus-publish",
  "client_payload": {
    "collection": "{{$trigger.collection}}",
    "event": "{{$trigger.event}}",
    "source": "directus-flow"
  }
}
```

Expect **204** from GitHub and a new Actions run.

## 3. Smoke test

1. Edit a published `fieldnotes` item (or its summary) in Studio
2. Confirm Actions → **Build and deploy** starts with `repository_dispatch` / `directus-publish`
3. Site updates after the Pages deploy finishes
