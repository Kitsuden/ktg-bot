# KTG Bot

Your Discord bot, no code, on Kitsuden. This folder is a release: everything runs from published
images, and the server needs only Docker (with Compose v2).

## Start

```sh
cp .env.example .env        # install.sh did this for you
# fill DISCORD_APPLICATION_ID, DISCORD_PUBLIC_KEY and DISCORD_BOT_TOKEN in .env
docker compose up -d
```

The first start generates every password and key into a Docker volume (`.env` holds none) and
switches kon-dc on. Then open KTG Bot (`KTG_ORIGIN`, by default http://localhost:4420): it asks you to
create the administrator, using the one-time setup code from the API's log:

```sh
docker compose logs kitsuden_api | grep -A4 "No administrator"
```

`install.sh` prints the link with that code already in it.

## Discord

In the Developer Portal, set the **Interactions Endpoint URL** to `<KTG_ORIGIN>/api/dc/interactions`.
Discord needs it public over HTTPS: put a proxy (Caddy, Traefik, nginx) in front of port `KTG_PORT`,
or use a tunnel while testing. Behind a proxy, set `ADDRESS_HEADER` and `XFF_DEPTH` in `.env`.

The bot connects to Discord from inside the API: no separate gateway container and no keys to make.
Until `DISCORD_BOT_TOKEN` is set it stays offline.

## Legal pages and languages

Discord asks for terms of service and a privacy policy to verify a bot. KTG Bot serves both, at
`<KTG_ORIGIN>/legal/terms` and `<KTG_ORIGIN>/legal/privacy`, and links them at the foot of the
sign-in. Set `KTG_OPERATOR_NAME` and `KTG_CONTACT_EMAIL` in `.env` so they name who runs this
deployment, and read both before you give Discord their addresses: they are a starting text, not
legal advice. To link pages of your own instead, set `KTG_TERMS_URL` and `KTG_PRIVACY_URL`.

The guide is at `<KTG_ORIGIN>/docs`. The panel, the guide and the legal pages come in English,
Spanish and Portuguese.

## Every day

| | |
|---|---|
| `docker compose ps` | what is running |
| `docker compose logs -f kitsuden_api` | what the API is doing |
| `docker compose down` | stop (the data stays in Docker volumes) |
| `sh install.sh` | update to the latest release in this folder (`.env` and the data stay) |

Kitsuden's own panel (AI models, users, backups) is on `ADMIN_URL` (http://localhost:4422).
Postgres and Valkey have no port on the host: `docker compose exec kitsuden_db psql -U kitsuden kitsuden_prod`.

## What runs

| Service | Image |
|---|---|
| `ktg_bot` | `ghcr.io/kitsuden/ktg-bot` (the panel people use) |
| `kitsuden_api`, `kitsuden_secrets` | `ghcr.io/kitsuden/ktg-bot/api` (Kitsuden with kon-dc inside) |
| `kitsuden_admin` | `ghcr.io/kitsuden/ktg-bot/admin` (Kitsuden's panel) |
| `kitsuden_db`, `kitsuden_state`, `kitsuden_seaweedfs`, `kitsuden_backup` | Postgres + pgvector, Valkey, SeaweedFS, backups |

`release.json` says which Kitsuden and which kons this release carries.
