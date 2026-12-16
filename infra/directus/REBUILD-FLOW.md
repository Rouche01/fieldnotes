# Directus → GitHub rebuild Flow (Field Notes)

When a `fieldnotes` or `series` item is **created** or **updated**, Directus should call GitHub `repository_dispatch` so Actions rebuilds the site.

Workflow: [`.github/workflows/deploy.yml`](../../.github/workflows/deploy.yml) (`types: [directus-publish]`).

You can reuse the same ThinkPad Directus env vars as creatuuls-lp if you add a **second** Flow (or a second webhook operation) aimed at this repo. Prefer a dedicated dispatch token scoped to `Rouche01/fieldnotes` when practical.

## 1. GitHub token (once)

Fine-grained PAT (or classic `repo`) that can dispatch workflows on `Rouche01/fieldnotes`.

On the ThinkPad Directus host `.env` (do not commit):

```env
# Existing creatuuls vars may already set FLOWS_ENV_ALLOW_LIST — extend it.
GITHUB_REPO_DISPATCH_TOKEN=ghp_...
GITHUB_FIELDNOTES_OWNER=Rouche01
GITHUB_FIELDNOTES_NAME=fieldnotes
FLOWS_ENV_ALLOW_LIST=...,GITHUB_REPO_DISPATCH_TOKEN,GITHUB_FIELDNOTES_OWNER,GITHUB_FIELDNOTES_NAME
```

Restart Directus after changing `FLOWS_ENV_ALLOW_LIST`.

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
| Headers | `Authorization` → `Bearer {{$env.GITHUB_REPO_DISPATCH_TOKEN}}` |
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
