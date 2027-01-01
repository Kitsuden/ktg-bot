# KTG Bot

The Discord bot builder on top of [Kitsuden](https://github.com/Kitsuden) and its kon **kon-dc**.
It is what the person building a bot sees: pick a server, switch on what it needs, see it in
Discord before it goes live, and build your own commands from steps, with no code. It is a typed
SvelteKit 3 app built with [tallao](https://github.com/tallao-ui/tallao).

KTG Bot is its own project. Kitsuden and kon-dc do not depend on it: it talks to kon-dc's REST
routes and holds no key of its own.

```
┌ top: mark · server ▾ · online             "commands changed: update" · demo · theme ┐
├ nav ─────────────┬ main ───────────────────────────────────────────────────────────┤
│ Inicio           │  the server: what the bot does here, setup steps, starters        │
│ Agente           │  say what the server needs; approve the agent's proposal; undo    │
│ Módulos    12/70 │  70 modules in 7 groups, each on with one switch, set up by form  │
│ Comandos propios │  your own commands as a circuit of steps (the KTG Studio editor)  │
│ Paneles          │  live messages the bot keeps up to date                           │
│ Emojis           │  the server's custom emojis: upload and crop, copy, delete        │
│ Tienda           │  the item catalog, by rarity                                      │
│ Miembros         │  balances per currency, adjust by hand, import levels             │
│ Actividad        │  messages and voice per day, top members, the bot's schedule      │
│ Ajustes          │  Discord connection, plan, commands in Discord, export / import   │
└──────────────────┴───────────────────────────────────────────────────────────────────┘
```

## What each section does

| Section | kon-dc routes | What the person does |
| --- | --- | --- |
| Inicio | `/status`, `/guilds/:g/activity`, `/guilds/:g/commands`, `/guilds/:g/schedules` | sees whether the bot is ready, a checklist until it is, the modules most servers start with; asks the agent from one bar (the question opens Agente and is sent); reads up to three recommendations (connect, sync, a first command, starter modules, the next task) |
| Agente | `/guilds/:g/assistant`, `/guilds/:g/channels`, `/guilds/:g/roles`, then the routes of each change | says what the server needs (with `#channel` and `@role` autocomplete); the agent asks what it must know with pickers, proposes module changes (settings before and after) and command drafts; the person picks what to apply, and each applied batch can be undone |
| Módulos | `/guilds/:g/modules` (GET, PUT `/:module`) | switches modules on; each one's settings are a form drawn from its own JSON Schema, with channel and role pickers and a Discord preview of its messages |
| Comandos propios | `/blueprints`, `/blueprints/:id`, `/templates`, `/blueprints/validate`, `/blueprints/generate` (with `base` to edit) | builds commands, buttons, forms and automations as numbered steps; asks the AI for a change to the open bot and reviews it on the circuit (new, changed and removed steps, each changed setting before and after) before keeping or discarding it, with one Undo; simulates a part and walks the run step by step (values each step set, messages up to that step); publishes and switches them on per server |
| Paneles | `/guilds/:g/panels` (GET, POST, `/refresh`) | posts a module's live panel in a channel and redraws them |
| Emojis | `/guilds/:g/emojis` (GET, POST), `/guilds/:g/emojis/:id` (DELETE) | uploads a picture and crops it to Discord's 128 px square (GIFs go up as they are, to keep moving), or copies an emoji seen in another server by pasting `<:name:id>`; copies an emoji's code and deletes one after confirming |
| Tienda | `/items` (GET, PUT, DELETE) | edits the item catalog (rarity, kind, price, stock, role, drop weight) |
| Miembros y economía | `/guilds/:g/economy`, `/guilds/:g/economy/:user`, `/guilds/:g/import/levels` | reads each currency's ranking, gives, takes or sets a balance, imports XP from a CSV |
| Actividad | `/guilds/:g/activity`, `/guilds/:g/schedules` | reads messages and voice per day and cancels scheduled work |
| Ajustes | `/status`, `/guilds/:g/plan`, `/guilds/:g/commands/sync`, `/export`, `/import` | checks the Discord connection, the plan, pushes the commands, exports or imports the whole bot |
| Tu cuenta | the core's `/api/auth/get-session`, `/list-accounts`, `/update-user`, `/change-password`, `/list-sessions`, `/revoke-session`, `/revoke-other-sessions`, `/sign-out` | opened from the avatar at the top right (which also signs out): sees who they are and how they sign in, changes their name and password (signing out the other devices if they want), sees whether the second factor is on, and lists the devices with a session open (browser, system, address, last activity) to close one or all the others |

Switching modules on or off changes the server's slash commands only after a sync: KTG Bot says
so in the top bar until the person presses "Actualizar comandos".

## Look

KTG's own identity, taken from its logo and banner, as a control room: panels of dark glass with
rounded corners over a near-black room (`#07080E`) where the sign-in's liquid chrome shows through,
still and dimmed (`src/lib/ktg/backdrops/ribbons.webp`, rendered from `three/ribbon.ts`). The place
you are on is a pill of cyan light, in the side nav (which folds to icons and remembers it) and in
the phone's floating pill at the bottom (the five places used most, the agent raised in the middle).
The brand gradient, violet `#9045E4` →
blue `#6189E8` → cyan `#3DC1EA`, is kept for the signature: KTG's mark, "Bot" in the wordmark, and
the rule under the top bar with the banner's notch in the middle. The banner's parallel lines are a
faint hatch behind page titles.

In the interface each colour keeps one job: cyan for what is on, selected or running; violet for
what the AI wrote and the brand's voice; yellow for what needs a look; mint for healthy. The faces
are the ones Kitsuden's `fonts.md` gives product panels opened to users: Inter Tight for headings and
readouts, Inter for text, JetBrains Mono for ids and code, all self-hosted (OFL 1.1). The motion is kept to two moments, both started by the person: a module's power-on sweep,
and the simulation pulse in the command editor. A light theme is included (the brand colours
darkened until text reads), and reduced motion is respected.

- Tokens: `src/lib/ktg/neon.css` (`--k-brand`, `--k-rule`, `--k-violet`, `--k-blue`, `--k-cyan`).
- The mark: `src/lib/ktg/Logo.svelte` paints the gradient under a mask made from KTG's logo
  (`ktg-mark.png`, white strokes on transparent); the favicons in `static/` are the same mark in the
  gradient.

## Sign-in, 3D and the paid tiers

- **Sign-in** (`src/lib/ktg/Login.svelte`): the whole page is the 3D scene (the robot from the hips
  up on near black, ribbons of iridescent liquid chrome drifting behind it, `three/ribbon.ts`) and
  the form is the largest thing on screen, on one pane of liquid glass (tallao's `GlassPanel`): the
  full height and about half the width of a wide screen, with the mark at its top, and on a tall
  one the lower three quarters, edge to edge, under a band where the robot's head and shoulders
  show. It is dark in either theme, with labels and fields at body size. The
  robot is printed as a hologram from the hips up while the camera glides in; each key makes its
  light beat, a refusal turns it red with a shudder, a success surges and pushes the camera in
  before the panel opens. Kitsuden staff sign in with a username or an email (an @ picks the route;
  a username needs better-auth's username plugin in the core, otherwise KTG Bot says the core takes
  email only) and password, and the second factor when they have one: the authenticator's code, or
  one of their backup codes when the phone is not at hand. The session cookie lands on KTG Bot's
  origin through its own server. When kon-dc-ee is installed and licensed, "Sign in with Discord"
  leads server owners to its hosted sign-in.
- **The session**: no page draws until KTG Bot knows who is signed in (`/get-session`); without a
  session every address shows the sign-in and opens itself once signed in. If the session ends
  while working (it ran out, or was closed from another device), the first refused call brings the
  sign-in over the page, which stays as it was: signing back in as the same person goes on where
  they were, as someone else reloads. Signing out closes the session on the server (and kon-dc-ee's
  Discord one), forgets what the browser kept about the account (the agent's undo history), and
  reloads on `/login`. Refusals never say whether an account exists, and too many attempts get
  their own message. The password leaves memory once the first step is done. In the demo any name
  and password get in, and the account is kept in the browser until it signs out.
- **The robot** (`src/lib/ktg/three/`): three.js, loaded only when a scene shows. It is painted in
  dark chrome with a rim in KTG's gradient, keeps the armour's surface detail (panel lines,
  occlusion, worn metal) and its lights glow cyan. It breathes, glances toward the pointer, stops
  drawing off screen and in hidden tabs, and draws one still frame with reduced motion.
- **The model** (`static/models/ktg-robot.glb`) is KTG's own, made for KTG Bot. It is rebuilt from
  its source FBX and UDIM texture tiles with `scripts/model.mjs` (see its header):

  ```bash
  node scripts/model.mjs build <file.fbx> static/models/ktg-robot.glb --textures <tiles-dir>
  ```

  Without it, the scenes show KTG's mark instead of the 3D.
- **Light by default where 3D costs too much**: on a narrow screen, with data saving on, on a slow
  network, on a modest device, on a low battery or with reduced motion, the scenes show a still
  image of themselves (`static/posters/`, 60–90 KB) with the same labels, and a "View in 3D" button
  that loads the scene and remembers the choice.
- **Home** is a monitor: readouts that count up, the robot with live labels on its body (the AI
  agent, Discord, modules, commands, the next task; each a link), its light flashing at the server's
  pace, and a calendar of messages per day.
- **Paid plans, KTG VIP** (kon-dc-ee: Plus and Pro per server): Settings lists each paid feature as included or locked with the
  tier it needs, from `GET /api/dc-ee/license`. Without kon-dc-ee nothing is locked: the free
  kon-dc is complete on its own. Locks are only shown; kon-dc-ee enforces them on the server.

## How it sits next to Kitsuden

- The browser calls `<base>/api/dc/*`, `<base>/api/dc-ee/*` and a fixed list of the core's account
  routes (`AUTH_ROUTES` in `src/hooks.server.ts`: signing in and out, the second factor, the session,
  and the account page's name, password and devices, each with its one method) and its two first-run
  routes (`SYSTEM_ROUTES`: `GET /api/system/init-check` and `POST /api/system/setup`, which the core
  guards with the one-time setup token and refuses once an administrator exists) on KTG Bot's own
  origin. KTG Bot's server forwards **only** those to `KITSUDEN_API_URL`, with the person's cookie,
  and never adds a credential. Kitsuden decides every call as it does for its admin. Other paths,
  other methods, dot segments and encoded slashes are refused.
- **The visitor's address** goes to Kitsuden as `X-Forwarded-For`, replacing whatever the browser
  sent, so Kitsuden's sign-in limit (3 tries every 10 s per address) and its rate limit count each
  visitor, not KTG Bot's container. When a proxy sits in front of KTG Bot, set `ADDRESS_HEADER` and
  `XFF_DEPTH` (`.env.example`) so the address is the visitor's and not the proxy's.
- **Writes from another site** (by `Origin` or `Sec-Fetch-Site`) are refused before they are
  forwarded. `ORIGIN` must be the address people open, or every write is refused.
- **Every answer** carries `frame-ancestors 'none'` and `X-Frame-Options: DENY` (the sign-in cannot
  be framed), `nosniff`, a strict referrer policy, `Cross-Origin-Opener-Policy` and a
  `Permissions-Policy` that turns off camera, microphone and location. Account answers are never
  cached. Set `Strict-Transport-Security` on the TLS proxy.
- Serve KTG Bot where Kitsuden's session cookie reaches it (another localhost port, a path
  behind one proxy with `KTG_BASE`, or a subdomain the cookie covers), and add its origin to
  Kitsuden's `ALLOWED_ORIGINS`.
- KTG Bot serves its own terms and privacy policy at `/legal/terms` and `/legal/privacy` (Discord
  asks for both to verify a bot), linked at the foot of the sign-in. Set `KTG_OPERATOR_NAME` and
  `KTG_CONTACT_EMAIL` so they name who runs the deployment, and read them before you rely on
  them: they are a starting text, not legal advice. `KTG_TERMS_URL` and `KTG_PRIVACY_URL` link
  pages of your own instead.
- The docs are at `/docs`. `KTG_SITE=on` also serves a public home at `/` and the plans at
  `/pricing`, for a hosted service; without it `/` goes to the sign-in.
- The panel, the docs and the legal pages come in English, Spanish and Portuguese: by the
  browser's language, or the one picked in the account menu or the foot of a public page.
- With `KITSUDEN_API_URL` unset it runs as an in-memory **demo**. The demo uses kon-dc's real step
  catalog and module catalog (`src/lib/dc/demo-steps.json`, `src/lib/dc/demo-modules.json`, both
  dumped from kon-dc).

## Run it

```bash
pnpm install
pnpm dev                                         # demo, http://localhost:4410
KITSUDEN_API_URL=http://localhost:3000 pnpm dev  # against a Kitsuden on :3000
pnpm check                                       # svelte-check, 0 errors expected
pnpm build && node build                         # the production server (adapter-node)
```

`?lang=en`, `?lang=es` or `?lang=pt` picks the language (and is remembered); otherwise
`Accept-Language` does.

## Install it

On a server with Docker (Compose v2) and nothing else:

```bash
curl -fsSL https://github.com/Kitsuden/ktg-bot/releases/latest/download/install.sh | sh
```

It downloads the latest release into `./ktg-bot` (checking its SHA-256), asks for the address people
will open and the three Discord values (Application ID, Public Key, bot token; any of them can wait),
starts everything and prints a link that creates the first administrator in the browser. By hand it
is the same three steps:

```bash
curl -fsSLO https://github.com/Kitsuden/ktg-bot/releases/latest/download/ktg-bot.tar.gz
tar xzf ktg-bot.tar.gz && cd ktg-bot && cp .env.example .env   # fill the three DISCORD_* values
docker compose up -d
```

- **No secrets to write.** The first start generates the database, Valkey, auth and encryption
  secrets into a Docker volume (`kitsuden_secrets`); `.env` holds only settings and the bot token.
- **kon-dc is on from the first start** (`KITSUDEN_ENABLE_KONS`), and **Discord's gateway runs inside
  the API** (`DISCORD_GATEWAY=worker`): no agent key to create and no extra container. Until
  `DISCORD_BOT_TOKEN` is set it stays offline.
- **The first administrator** is created on KTG Bot's own sign-in screen, which shows "Crea tu
  administrador" while there is none. It needs the one-time setup code the API prints in its log
  (`install.sh` puts it in the link's fragment, which never reaches a server or a log).
- **Updating**: run `install.sh` again in the same folder. It replaces the release files and keeps
  `.env` and the data (Docker volumes).
- KTG Bot listens on 127.0.0.1:4420, Kitsuden's panel on :4422 and the API on :4421; Postgres and
  Valkey have no port on the host. Put a TLS proxy in front (Discord needs
  `<KTG_ORIGIN>/api/dc/interactions` over public HTTPS) or set `BIND_ADDRESS`, which opens KTG
  Bot's port only: Kitsuden's API and panel follow `API_BIND_ADDRESS` and `ADMIN_BIND_ADDRESS`.
- Options for `install.sh`: `KTG_DIR`, `KTG_VERSION`, `KTG_ORIGIN`, `DISCORD_*`, `KTG_NO_START=1`,
  `KTG_YES=1` (see the top of `deploy/install.sh`).

| Image | What |
|---|---|
| `ghcr.io/kitsuden/ktg-bot:<version>` | KTG Bot |
| `ghcr.io/kitsuden/ktg-bot/api:<version>` | Kitsuden's API with kon-dc inside |
| `ghcr.io/kitsuden/ktg-bot/admin:<version>` | Kitsuden's panel |

How a release is made: `deploy/pins.json` names the Kitsuden release (its `v<x>` tag and the commit
it points at, which `deploy/pins.mjs` checks) and the kitsuden-kons commit kon-dc comes from; both
are checked out by commit. On a `v*` tag, `.github/workflows/release.yml` builds the three images,
then `deploy/release.mjs` merges Kitsuden's `docker-compose.yml` (for images), `deploy/ktg.yml` and
`deploy/ktg.images.yml` into the release's single `docker-compose.yml`, naming each image by its
digest (`…:<version>@sha256:…`, so a moved tag never reaches a server). The GitHub release carries
`ktg-bot.tar.gz`, its `.sha256` and `install.sh`, with a provenance attestation:
`gh attestation verify ktg-bot.tar.gz -R Kitsuden/ktg-bot` (and the same for `install.sh`) proves
they came from this repository's release workflow. Only the free edition is published: kon-dc-ee
(KTG VIP) is private and kons ship as TypeScript, so it never goes in a public image. The published
panel is built for the root of its host (`KTG_BASE` needs a build).

The install is tested before and after it is published, by the same script
(`deploy/install-test.sh`: it runs `install.sh`, waits for the stack, creates the first administrator
with the link `install.sh` prints, asks kon-dc something as that administrator, and runs
`install.sh` again as an update):

- **On every pull request**, CI builds the three images without pushing them, on amd64 and on arm64,
  makes the release folder for them and runs the script against it.
- **On a `v*` tag**, that CI runs first. Kitsuden's two images are then built once per architecture
  on a runner of that architecture (its build hangs under arm64 emulation) and joined under the
  release's tags. Before the GitHub release is created, the workflow checks that the three images
  pull with no account: a new GHCR package starts private, so the first time an image is published
  that step fails and names the package to make public (then re-run the job). Last, the script runs
  against what was published, on both architectures.

To publish: set `version` in `package.json` (CI refuses a tag that is not that version), merge, then
`git tag v<version> && git push origin v<version>`.

## Build it from checkouts

For working on KTG Bot, Kitsuden or the kons, and for KTG VIP (kon-dc-ee's branded bots need the Go
gateway worker, which this stack runs instead of the in-API one).

Everything built from checkouts (`deploy/`): Kitsuden's API, panel, Postgres, Valkey and
backups, kon-dc (and kon-dc-ee for KTG VIP) built into the API image, the Discord gateway, and KTG
Bot.

```bash
node deploy/stack.mjs prepare --kitsuden ../ktg-kitsuden --kons ../kitsuden-kons [--ee ../kon-dc-ee]
# fill DISCORD_APPLICATION_ID, DISCORD_PUBLIC_KEY and DISCORD_BOT_TOKEN in deploy/.env
node deploy/stack.mjs up        # builds, starts, creates the administrator and the gateway's key
docker compose -f deploy/compose.yml up -d     # every day after that
docker compose -f deploy/compose.yml down
```

- `prepare` needs a Kitsuden checkout of its own for this stack, with its CLI built
  (`pnpm install && pnpm build`): it adds kon-dc (and kon-dc-ee) to that checkout's
  `kitsuden.kons.json` and `pnpm-lock.yaml`, because the API image builds with
  `--frozen-lockfile`. It also gathers both kons into `deploy/.kons` (the image's `kons` context)
  and writes `deploy/.env` with absolute paths.
- The first `up` asks for the first administrator's name, email and password (typed by you, never
  stored; or `KTG_ADMIN_NAME`, `KTG_ADMIN_EMAIL` and `KTG_ADMIN_PASSWORD` in its environment),
  switches the kons on and creates the gateway's agent key with only its four scopes in
  `deploy/.env`. The gateway starts once `DISCORD_BOT_TOKEN` is set too (`up` again); later runs of
  `up` ask for nothing.
- The images are called `ktg/*:local` (`KITSUDEN_API_IMAGE`, `KITSUDEN_ADMIN_IMAGE`), never
  Kitsuden's published `ghcr.io/kitsuden/...:latest` tags, which another Kitsuden on the machine
  may run: `up` refuses to build over them.
- KTG VIP needs `DC_EE_LICENSE_KEY` and, unless kon-dc-ee bundles it, the public key that checks it
  in `DC_EE_PUBLIC_KEY`.
- Everything is named `ktg_*` (`KITSUDEN_INSTANCE`) and listens on 127.0.0.1: API 3100, Kitsuden's
  panel 3101, KTG Bot 4420, Postgres 5442, Valkey 6390. It shares nothing with another Kitsuden
  on the same machine.
- Discord must reach `<BETTER_AUTH_URL>/api/dc/interactions` over public HTTPS (a domain behind a
  TLS proxy, or a tunnel while testing): set it as the application's Interactions Endpoint URL.
- The first build needs disk: the images take about 1.8 GB (API 1.37 GB, KTG Bot 260 MB, panel
  118 MB, gateway 10 MB) and the build about 5 GB more of cache (`docker builder prune` after).

**KTG Bot alone**, next to a Kitsuden you already run:

```bash
cp .env.example .env
docker compose up -d --build   # joins the Kitsuden stack's network (KITSUDEN_NETWORK)
```

The image holds only `build/` on `node:22-alpine`. It runs as a non-root user with a read-only
filesystem and no capabilities, and is published on loopback.

## Layout of the code

| Path | What it is |
| --- | --- |
| `src/routes/` | `/` picks a server; `/[guild]/…` are the sections and `/[guild]/account` the person's account; `/[guild]/commands/[bot]` is the command editor; `/login` is where signing out lands |
| `src/lib/ktg/` | The app: state (`app.svelte.ts`), the shell, module groups and Spanish texts (`modules.ts`), schema dressing for forms (`schema.ts`), the Discord message preview, the theme |
| `src/lib/studio/` | The command editor (KTG Studio): circuit of steps, simulation, inspector, AI dock, publish |
| `src/lib/dc/` | The data layer: kon-dc's route types, the HTTP client and the demo (one `DcApi` interface), the account (`auth.ts`, one `AuthApi` for Kitsuden and the demo), the blueprint model |
| `src/hooks.server.ts` | The proxy to kon-dc, kon-dc-ee, the core's account routes and its two first-run routes, the security headers, and the language |

## Not done yet

- **The stack has not talked to Discord yet**: it was built and run end to end (2026-12-04, with
  kon-dc 0.6.0, kon-dc-ee and a test license), but without a Discord application the gateway, the
  interactions endpoint and the channel and role pickers were not exercised.
- **The agent needs a builder agent in Kitsuden**: set `DISCORD_BUILDER_AGENT_ID` in its API (a
  core agent's id). Without it the Agente section says so and the composer is off. In the demo the
  agent follows simple rules (`src/lib/dc/demo-assistant.ts`), not a model.
- **Channel and role pickers** need kon-dc with `GET /guilds/:g/channels` and `/roles` and a bot
  token; without them the forms ask for ids.
- **Module settings are in English.** Their titles and descriptions come from each module's
  schema in kon-dc; the module names and descriptions are translated here.
- **Turning the second factor on** is done in Kitsuden's own panel: KTG Bot's account page says
  whether it is on and signs in with it, but does not enrol it (that needs a QR code and the
  backup codes shown once).
- **Changing the email** is left to a Kitsuden administrator.
- No tests of the screens yet.

## SvelteKit 3 notes

The config lives in `vite.config.ts` (no `svelte.config.js`); `#lib/...` imports (package.json
`imports`) replace `$lib`; environment variables are declared in `src/env.ts` and read from
`$app/env/private`; `goto(url, { replace: true })` replaces `replaceState`.
