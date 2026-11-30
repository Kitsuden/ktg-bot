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
│ Módulos     8/43 │  43 modules in 7 groups, each on with one switch, set up by form  │
│ Comandos propios │  your own commands as a circuit of steps (the KTG Studio editor)  │
│ Paneles          │  live messages the bot keeps up to date                           │
│ Tienda           │  the item catalog, by rarity                                      │
│ Miembros         │  balances per currency, adjust by hand, import levels             │
│ Actividad        │  messages and voice per day, top members, the bot's schedule      │
│ Ajustes          │  Discord connection, plan, commands in Discord, export / import   │
└──────────────────┴───────────────────────────────────────────────────────────────────┘
```

## What each section does

| Section | kon-dc routes | What the person does |
| --- | --- | --- |
| Inicio | `/status`, `/guilds/:g/activity`, `/guilds/:g/commands`, `/guilds/:g/schedules` | sees whether the bot is ready, a checklist until it is, the modules most servers start with |
| Agente | `/guilds/:g/assistant`, `/guilds/:g/channels`, `/guilds/:g/roles`, then the routes of each change | says what the server needs (with `#channel` and `@role` autocomplete); the agent asks what it must know with pickers, proposes module changes (settings before and after) and command drafts; the person picks what to apply, and each applied batch can be undone |
| Módulos | `/guilds/:g/modules` (GET, PUT `/:module`) | switches modules on; each one's settings are a form drawn from its own JSON Schema, with channel and role pickers and a Discord preview of its messages |
| Comandos propios | `/blueprints`, `/blueprints/:id`, `/templates`, `/blueprints/validate`, `/blueprints/generate` (with `base` to edit) | builds commands, buttons, forms and automations as numbered steps; asks the AI for a change to the open bot and reviews it on the circuit (new, changed and removed steps, each changed setting before and after) before keeping or discarding it, with one Undo; simulates a part and walks the run step by step (values each step set, messages up to that step); publishes and switches them on per server |
| Paneles | `/guilds/:g/panels` (GET, POST, `/refresh`) | posts a module's live panel in a channel and redraws them |
| Tienda | `/items` (GET, PUT, DELETE) | edits the item catalog (rarity, kind, price, stock, role, drop weight) |
| Miembros y economía | `/guilds/:g/economy`, `/guilds/:g/economy/:user`, `/guilds/:g/import/levels` | reads each currency's ranking, gives, takes or sets a balance, imports XP from a CSV |
| Actividad | `/guilds/:g/activity`, `/guilds/:g/schedules` | reads messages and voice per day and cancels scheduled work |
| Ajustes | `/status`, `/guilds/:g/plan`, `/guilds/:g/commands/sync`, `/export`, `/import` | checks the Discord connection, the plan, pushes the commands, exports or imports the whole bot |

Switching modules on or off changes the server's slash commands only after a sync: KTG Bot says
so in the top bar until the person presses "Actualizar comandos".

## Look

KTG's own identity, taken from its logo and banner. The night is indigo with a teal glow from
below (`#101121`, the banner's `#141923` and `#124446`). The brand gradient, violet `#9045E4` →
blue `#6189E8` → cyan `#3DC1EA`, is kept for the signature: KTG's mark, "Bot" in the wordmark, and
the rule under the top bar with the banner's notch in the middle. The banner's parallel lines are a
faint hatch behind page titles.

In the interface each colour keeps one job: cyan for what is on, selected or running; violet for
what the AI wrote and the brand's voice; yellow for what needs a look; mint for healthy. The faces
are the ones Kitsuden's `fonts.md` gives product panels opened to users: Inter Tight for headings and
readouts, Inter for text, JetBrains Mono for ids and code, all self-hosted (OFL 1.1). Panels have cut
corners. The motion is kept to two moments, both started by the person: a module's power-on sweep,
and the simulation pulse in the command editor. A light theme is included (the brand colours
darkened until text reads), and reduced motion is respected.

- Tokens: `src/lib/ktg/neon.css` (`--k-brand`, `--k-rule`, `--k-violet`, `--k-blue`, `--k-cyan`).
- The mark: `src/lib/ktg/Logo.svelte` paints the gradient under a mask made from KTG's logo
  (`ktg-mark.png`, white strokes on transparent); the favicons in `static/` are the same mark in the
  gradient.

## Sign-in, 3D and the paid tiers

- **Sign-in** (`src/lib/ktg/Login.svelte`): the form on the left, a WebGL scene on the right (its
  own night sky and fog, a giant outlined KTG and a halo behind it, drops of liquid glass, bloom). The
  robot is printed as a hologram from the feet up while the camera glides in; each key makes its
  light beat, a refusal turns it red with a shudder, a success surges and pushes the camera in
  before the panel opens. Kitsuden staff sign in with a username or an email (an @ picks the route;
  a username needs better-auth's username plugin in the core, otherwise KTG Bot says the core takes
  email only) and password (and the second factor when they have one); the session cookie lands on KTG Bot's origin through its own server. When
  kon-dc-ee is installed and licensed, "Sign in with Discord" leads server owners to its hosted sign-in.
  Every page shows the screen without a session; `/login` opens it on purpose.
- **The robot** (`src/lib/ktg/three/`): three.js, loaded only when a scene shows. It is painted in
  dark chrome with a rim in KTG's gradient, keeps the armour's surface detail (panel lines,
  occlusion, worn metal) and its lights glow cyan. It breathes, glances toward the pointer, stops
  drawing off screen and in hidden tabs, and draws one still frame with reduced motion.
- **The model is not in this repository.** `static/models/ktg-robot.glb` comes from a licensed 3D
  model that may be used inside the product but not redistributed as a file. Build it from your own
  copy (an FBX plus its UDIM texture tiles; see the header of `scripts/model.mjs`):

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
- **Paid tiers** (kon-dc-ee): Settings lists each Enterprise feature as included or locked with the
  tier it needs, from `GET /api/dc-ee/license`. Without kon-dc-ee nothing is locked: the free
  kon-dc is complete on its own. Locks are only shown; kon-dc-ee enforces them on the server.

## How it sits next to Kitsuden

- The browser calls `<base>/api/dc/*`, `<base>/api/dc-ee/*` and five of the core's sign-in routes
  (`/api/auth/sign-in/email`, `/sign-in/username`, `/two-factor/verify-totp`, `/get-session`,
  `/sign-out`) on KTG Bot's
  own origin. KTG Bot's server (`src/hooks.server.ts`) forwards **only** those to
  `KITSUDEN_API_URL`, with the person's cookie, and never adds a credential. Kitsuden decides every call as it does for its admin.
  Other paths, dot segments and encoded slashes are refused.
- Serve KTG Bot where Kitsuden's session cookie reaches it (another localhost port, a path
  behind one proxy with `KTG_BASE`, or a subdomain the cookie covers), and add its origin to
  Kitsuden's `ALLOWED_ORIGINS`.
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

`?lang=en` or `?lang=es` picks the language; otherwise `Accept-Language` does.

## Package it

```bash
cp .env.example .env
docker compose up -d --build   # joins the Kitsuden stack's network (KITSUDEN_NETWORK)
```

The image holds only `build/` on `node:22-alpine`. It runs as a non-root user with a read-only
filesystem and no capabilities, and is published on loopback.

## Layout of the code

| Path | What it is |
| --- | --- |
| `src/routes/` | `/` picks a server; `/[guild]/…` are the eight sections; `/[guild]/commands/[bot]` is the command editor |
| `src/lib/ktg/` | The app: state (`app.svelte.ts`), the shell, module groups and Spanish texts (`modules.ts`), schema dressing for forms (`schema.ts`), the Discord message preview, the theme |
| `src/lib/studio/` | The command editor (KTG Studio): circuit of steps, simulation, inspector, AI dock, publish |
| `src/lib/dc/` | The data layer: kon-dc's route types, the HTTP client and the demo (one `DcApi` interface), the blueprint model |
| `src/hooks.server.ts` | The `/api/dc/*` proxy and the language |

## Not done yet

- **The agent needs a builder agent in Kitsuden**: set `DISCORD_BUILDER_AGENT_ID` in its API (a
  core agent's id). Without it the Agente section says so and the composer is off. In the demo the
  agent follows simple rules (`src/lib/dc/demo-assistant.ts`), not a model.
- **Channel and role pickers** need kon-dc with `GET /guilds/:g/channels` and `/roles` and a bot
  token; without them the forms ask for ids.
- **Module settings are in English.** Their titles and descriptions come from each module's
  schema in kon-dc; the module names and descriptions are translated here.
- No tests of the screens yet.

## SvelteKit 3 notes

The config lives in `vite.config.ts` (no `svelte.config.js`); `#lib/...` imports (package.json
`imports`) replace `$lib`; environment variables are declared in `src/env.ts` and read from
`$app/env/private`; `goto(url, { replace: true })` replaces `replaceState`.
