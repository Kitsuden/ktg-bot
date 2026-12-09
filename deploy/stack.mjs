#!/usr/bin/env node
/**
 * KTG Bot's whole stack (deploy/compose.yml): prepare it once, then start it with one command.
 *
 *   node deploy/stack.mjs prepare [--kitsuden <dir>] [--kons <dir>] [--ee <dir>]
 *       Writes deploy/.env (paths and ports), gathers kon-dc (and kon-dc-ee) into deploy/.kons,
 *       and adds them to the Kitsuden checkout's kitsuden.kons.json and pnpm-lock.yaml: the API
 *       image builds with --frozen-lockfile, so a kon missing from the lockfile stops the build.
 *   node deploy/stack.mjs up
 *       Builds and starts everything, then runs `setup`, then starts the gateway.
 *   node deploy/stack.mjs setup
 *       The first administrator (you type the password; it is never stored), kon-dc (and
 *       kon-dc-ee) switched on, and the gateway's agent key with only its four scopes, written
 *       to deploy/.env. Unattended: KTG_ADMIN_NAME, KTG_ADMIN_EMAIL and KTG_ADMIN_PASSWORD in the
 *       environment of this command (never in deploy/.env) answer the questions.
 *   node deploy/stack.mjs status | down | logs [service]
 *
 * The same script runs the stack from the published images, with nothing built. A release
 * ships it inside ktg-bot-<version>.tar.gz (made by `pack`), where it is `node stack.mjs`:
 *
 *   node deploy/stack.mjs pack <out-dir> --version <x.y.z>
 *       Writes <out-dir>/ktg-bot-<version>/: compose.yml (from compose.images.yml), ktg.yml,
 *       ktg.images.yml, this script, the KTG part of .env and release.json (from pins.json).
 *   node stack.mjs init [--instance ktg] [--api-port 3100] [--admin-port 3101] [--ktg-port 4420]
 *                       [--db-port 5442] [--valkey-port 6390]
 *       Runs `npm create kitsuden@<pins.kitsuden>` for Kitsuden's compose and its .env with fresh
 *       secrets, pointed at ghcr.io/kitsuden/ktg-bot/{api,admin}:<version> (Kitsuden with kon-dc
 *       inside), then adds KTG's settings to that .env. KTG_CREATE_KITSUDEN=<path to
 *       create-kitsuden's bin> uses a local copy instead of npm.
 *   node stack.mjs up | setup | status | logs | down     (as above; `up` pulls instead of building)
 *
 * No dependencies: Node 22 and Docker Compose 2.24 or later.
 */
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const DEPLOY = dirname(fileURLToPath(import.meta.url));
const KTG_DIR = resolve(DEPLOY, "..");
const ENV = join(DEPLOY, ".env");
const KONS = join(DEPLOY, ".kons");
const COMPOSE = ["compose", "-f", join(DEPLOY, "compose.yml")];
const slash = (p) => p.replaceAll("\\", "/");
// A release folder (pack wrote release.json): published images, nothing to build or prepare.
const RELEASE_FILE = join(DEPLOY, "release.json");
const IMAGES = existsSync(RELEASE_FILE);
const SELF = IMAGES ? "node stack.mjs" : "node deploy/stack.mjs";
const REGISTRY = "ghcr.io/kitsuden/ktg-bot";

// ── deploy/.env: read and update in place, keeping comments and order ──
function readEnv() {
  const out = {};
  if (!existsSync(ENV)) return out;
  for (const line of readFileSync(ENV, "utf8").split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line);
    if (m) out[m[1]] = m[2];
  }
  return out;
}
function writeEnv(values) {
  let text = existsSync(ENV) ? readFileSync(ENV, "utf8") : readFileSync(join(DEPLOY, ".env.example"), "utf8");
  for (const [k, v] of Object.entries(values)) {
    const re = new RegExp(`^${k}=.*$`, "m");
    text = re.test(text) ? text.replace(re, () => `${k}=${v}`) : `${text.trimEnd()}\n${k}=${v}\n`;
  }
  writeFileSync(ENV, text);
}

const fail = (msg) => {
  console.error(`\n✗ ${msg}`);
  process.exit(1);
};
const run = (cmd, args, opts = {}) => {
  // pnpm and npx are .cmd shims on Windows: only a shell finds them.
  const shim = process.platform === "win32" && (cmd === "pnpm" || cmd === "npx");
  const r = spawnSync(cmd, args, { stdio: "inherit", shell: shim, ...opts });
  if (r.status !== 0 && !opts.allowFail) fail(`${cmd} ${args.join(" ")} failed (${r.status ?? r.error?.message})`);
  return r;
};
const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};

/** A kon's folder inside a source: `<src>/kons/<id>`, `<src>/<id>` or `<src>` itself. */
function konDir(src, id) {
  for (const d of [join(src, "kons", id), join(src, id), src]) {
    try {
      if (JSON.parse(readFileSync(join(d, "kon.json"), "utf8")).id === id) return d;
    } catch {}
  }
  return null;
}

// ── prepare ──
function prepare() {
  const env = readEnv();
  const sibling = (name) => resolve(KTG_DIR, "..", name);
  const kitsuden = resolve(arg("kitsuden") ?? env.KITSUDEN_DIR ?? sibling("ktg-kitsuden"));
  const konsSrc = resolve(arg("kons") ?? env.KON_DC_SOURCE ?? sibling("kitsuden-kons"));
  const eeArg = arg("ee") ?? env.KON_DC_EE_SOURCE ?? (existsSync(sibling("kon-dc-ee")) ? sibling("kon-dc-ee") : "");
  const eeSrc = eeArg ? resolve(eeArg) : "";

  if (!existsSync(join(kitsuden, "docker-compose.yml"))) fail(`No Kitsuden checkout at ${kitsuden}. Pass --kitsuden <dir>.`);
  const dc = konDir(konsSrc, "kon-dc");
  if (!dc) fail(`No kon-dc in ${konsSrc}. Pass --kons <kitsuden-kons checkout>.`);
  const ee = eeSrc ? konDir(eeSrc, "kon-dc-ee") : null;
  if (eeSrc && !ee) fail(`No kon-dc-ee in ${eeSrc}.`);

  // The two kons in one folder: the API image's `kons` build context (sources only).
  rmSync(KONS, { recursive: true, force: true });
  // Never copied: build output, development links (kon-dc-ee's .kitsuden and .kons point at other
  // checkouts) and anything secret (keys, .env files) that must not end up in an image.
  const skip = new Set(["node_modules", "dist", ".git", "coverage", ".kons", ".kitsuden", ".svelte-kit", ".security"]);
  const secret = (name) => name.endsWith(".pem") || name === ".env" || name.startsWith(".env.") && name !== ".env.example";
  const copy = (from, id) =>
    cpSync(from, join(KONS, "kons", id), {
      recursive: true,
      filter: (p) => {
        const name = p.split(/[\\/]/).pop();
        return !skip.has(name) && !secret(name) && !lstatSync(p).isSymbolicLink();
      },
    });
  copy(dc, "kon-dc");
  if (ee) copy(ee, "kon-dc-ee");
  const kons = ee ? ["dc", "dc-ee"] : ["dc"];

  // Into the Kitsuden checkout's kitsuden.kons.json and lockfile (`kitsuden kon add`).
  if (!existsSync(join(kitsuden, "packages", "cli", "dist", "index.js")))
    fail(`Kitsuden's CLI is not built in ${kitsuden}: run \`pnpm install && pnpm build\` there first.`);
  console.log(`\n→ kitsuden kon add ${kons.join(" ")} (in ${kitsuden})`);
  run("pnpm", ["kitsuden", "kon", "add", ...kons, "--from", KONS, "--no-migrate"], { cwd: kitsuden });
  run("pnpm", ["install"], { cwd: kitsuden });

  writeEnv({
    KITSUDEN_DIR: slash(kitsuden),
    KTG_DIR: slash(KTG_DIR),
    KON_DC_SOURCE: slash(konsSrc),
    KON_DC_EE_SOURCE: ee ? slash(eeSrc) : "",
    KTG_KONS_CONTEXT: slash(KONS),
    KTG_KONS: kons.join(","),
  });
  // A deploy/.env from before these two existed: give the images this stack's own names.
  const instance = readEnv().KITSUDEN_INSTANCE || "ktg";
  for (const [k, name] of [["KITSUDEN_API_IMAGE", "kitsuden-api"], ["KITSUDEN_ADMIN_IMAGE", "kitsuden-admin"]])
    if (!readEnv()[k] || readEnv()[k].startsWith("ghcr.io/kitsuden/")) writeEnv({ [k]: `${instance}/${name}:local` });
  const now = readEnv();
  const missing = ["DISCORD_APPLICATION_ID", "DISCORD_PUBLIC_KEY", "DISCORD_BOT_TOKEN"].filter((k) => !now[k]);
  console.log(`\n✓ deploy/.env written (kons: ${kons.join(", ")}).`);
  if (missing.length) console.log(`  Fill ${missing.join(", ")} in deploy/.env, then: node deploy/stack.mjs up`);
  else console.log("  Next: node deploy/stack.mjs up");
}

// ── pack: the release folder (run from the checkout, by CI) ──
function pack() {
  if (IMAGES) fail("pack runs from a KTG Bot checkout (deploy/stack.mjs), not from a release folder.");
  const out = process.argv[3];
  const version = arg("version");
  if (!out || out.startsWith("--")) fail("usage: node deploy/stack.mjs pack <out-dir> --version <x.y.z>");
  if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version ?? "")) fail(`--version must be x.y.z (got ${version}).`);
  const pins = JSON.parse(readFileSync(join(DEPLOY, "pins.json"), "utf8"));
  const dir = join(resolve(out), `ktg-bot-${version}`);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (const [from, to] of [
    ["compose.images.yml", "compose.yml"],
    ["ktg.yml", "ktg.yml"],
    ["ktg.images.yml", "ktg.images.yml"],
    ["stack.mjs", "stack.mjs"],
    [".env.images.example", ".env.ktg.example"],
  ])
    cpSync(join(DEPLOY, from), join(dir, to));
  const release = { version, kitsuden: pins.kitsuden, kons: pins.kons, konsList: pins.konsList, registry: REGISTRY };
  writeFileSync(join(dir, "release.json"), `${JSON.stringify(release, null, 2)}\n`);
  writeFileSync(join(dir, ".gitignore"), ".env\n");
  writeFileSync(
    join(dir, "README.md"),
    `# KTG Bot ${version}

Everything runs from published images; nothing is built here. Needs Docker Compose 2.24+ and Node 22.

\`\`\`sh
node stack.mjs init     # Kitsuden ${pins.kitsuden}'s compose and .env (fresh secrets), then KTG's settings
# fill DISCORD_APPLICATION_ID, DISCORD_PUBLIC_KEY and DISCORD_BOT_TOKEN in .env
node stack.mjs up       # pulls, starts, creates the first administrator and the gateway's key
\`\`\`

Then \`docker compose up -d\` and \`docker compose down\`. The data stays in Docker volumes.

| Image | What |
|---|---|
| ${REGISTRY}/api:${version} | Kitsuden ${pins.kitsuden} with ${pins.konsList.map((k) => `kon-${k}`).join(", ")} inside |
| ${REGISTRY}/admin:${version} | Kitsuden's panel |
| ${REGISTRY}/gateway:${version} | The Discord gateway worker |
| ${REGISTRY}:${version} | KTG Bot |

\`.env\` holds the database password and every secret: keep a copy, never commit it.
`,
  );
  console.log(`✓ ${dir}`);
}

// ── init: Kitsuden's compose and .env, then KTG's settings (in a release folder) ──
function init() {
  if (!IMAGES) fail("init runs in a release folder (ktg-bot-<version>/stack.mjs). From a checkout: node deploy/stack.mjs prepare");
  if (existsSync(join(DEPLOY, "kitsuden.yml")) || existsSync(ENV))
    fail("Already initialized: kitsuden.yml or .env is here. Use `node stack.mjs up`.");
  const release = JSON.parse(readFileSync(RELEASE_FILE, "utf8"));
  const port = (name, d) => {
    const v = arg(name) ?? String(d);
    if (!/^\d+$/.test(v) || +v < 1 || +v > 65535) fail(`--${name}: not a port (${v})`);
    return v;
  };
  const ports = {
    api: port("api-port", 3100),
    admin: port("admin-port", 3101),
    db: port("db-port", 5442),
    valkey: port("valkey-port", 6390),
    ktg: port("ktg-port", 4420),
  };
  const instance = arg("instance") ?? "ktg";
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(instance)) fail(`--instance: lowercase letters, digits, - and _ (got ${instance})`);

  // create-kitsuden refuses a folder that is not empty: scaffold beside, then move the files in.
  const tmp = join(DEPLOY, ".kitsuden-scaffold");
  rmSync(tmp, { recursive: true, force: true });
  const options = [
    "--registry", release.registry,
    "--image-tag", release.version,
    "--instance", instance,
    "--api-port", ports.api,
    "--admin-port", ports.admin,
    "--db-port", ports.db,
    "--valkey-port", ports.valkey,
    "--yes",
  ];
  const local = process.env.KTG_CREATE_KITSUDEN;
  console.log(`→ create-kitsuden ${local ? `(${local})` : `@${release.kitsuden}`}`);
  if (local) run(process.execPath, [local, tmp, ...options]);
  else run("npx", ["--yes", `create-kitsuden@${release.kitsuden}`, tmp, ...options]);
  if (!existsSync(join(tmp, "docker-compose.yml")) || !existsSync(join(tmp, ".env")))
    fail("create-kitsuden wrote no docker-compose.yml or .env.");
  // Kitsuden's compose as kitsuden.yml: compose.yml (which includes it) is then the only file
  // `docker compose` finds here.
  for (const name of readdirSync(tmp))
    if (name !== ".gitignore") renameSync(join(tmp, name), join(DEPLOY, name === "docker-compose.yml" ? "kitsuden.yml" : name));
  rmSync(tmp, { recursive: true, force: true });

  // KTG's part after Kitsuden's, then the values that depend on this machine.
  writeFileSync(ENV, readFileSync(ENV, "utf8").trimEnd() + "\n" + readFileSync(join(DEPLOY, ".env.ktg.example"), "utf8"));
  const ktgOrigin = `http://localhost:${ports.ktg}`;
  const origins = new Set((readEnv().ALLOWED_ORIGINS || "").split(",").filter(Boolean));
  origins.add(ktgOrigin);
  writeEnv({
    KTG_IMAGE_TAG: release.version,
    KTG_KONS: release.konsList.join(","),
    KTG_PORT: ports.ktg,
    KTG_ORIGIN: ktgOrigin,
    ALLOWED_ORIGINS: [...origins].join(","),
  });
  console.log(`\n✓ .env written (instance ${instance}; KTG Bot on ${ktgOrigin}). It holds every secret: keep a copy.`);
  console.log("  Fill DISCORD_APPLICATION_ID, DISCORD_PUBLIC_KEY and DISCORD_BOT_TOKEN in .env, then: node stack.mjs up");
}

// ── HTTP against the API, with an admin session ──
const env = () => readEnv();
const apiBase = () => `http://127.0.0.1:${env().API_PORT || 3100}`;
const origin = () => new URL(env().BETTER_AUTH_URL || `http://localhost:${env().API_PORT || 3100}`).origin;
let cookie = "";
async function api(method, path, body) {
  const res = await fetch(apiBase() + path, {
    method,
    headers: { accept: "application/json", origin: origin(), ...(body ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const set = res.headers.getSetCookie?.() ?? [];
  if (set.length) cookie = set.map((c) => c.split(";")[0]).join("; ");
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {}
  return { status: res.status, ok: res.ok, data };
}
async function waitForApi(seconds = 300) {
  process.stdout.write("→ waiting for the API");
  for (let i = 0; i < seconds / 3; i++) {
    try {
      const r = await api("GET", "/api/system/init-check");
      if (r.ok) return void console.log(" ready");
    } catch {}
    process.stdout.write(".");
    await new Promise((r) => setTimeout(r, 3000));
  }
  fail(`The API did not answer. Look at: ${SELF} logs kitsuden_api`);
}

// ── prompts (the password is typed by the person and never echoed or stored) ──
function ask(question, { hidden = false } = {}) {
  // No terminal (CI, a pipe): nobody can answer, so say what to set instead of hanging.
  if (!stdin.isTTY) fail(`No terminal to ask "${question.trim()}": set KTG_ADMIN_EMAIL and KTG_ADMIN_PASSWORD (and KTG_ADMIN_NAME the first time).`);
  return new Promise((done) => {
    const rl = createInterface({ input: stdin, output: stdout, terminal: true });
    if (hidden) rl._writeToOutput = (s) => rl.output.write(s.startsWith(question) ? s : "");
    rl.question(question, (a) => {
      rl.close();
      if (hidden) stdout.write("\n");
      done(a.trim());
    });
  });
}

function setupTokenFromLogs() {
  const instance = env().KITSUDEN_INSTANCE || "ktg";
  const r = spawnSync("docker", ["logs", `${instance}_api_prod`], { encoding: "utf8" });
  const text = `${r.stdout ?? ""}\n${r.stderr ?? ""}`;
  const i = text.lastIndexOf("No administrator exists yet");
  if (i < 0) return null;
  return /^\s{4}([A-Za-z0-9_-]{40,})\s*$/m.exec(text.slice(i))?.[1] ?? null;
}

const GATEWAY_SCOPES = ["kon:dc:gateway-config", "kon:dc:ingest-gateway-events", "kon:dc:report-gateway-state"];

async function setup() {
  await waitForApi();
  const init = await api("GET", "/api/system/init-check");
  if (!init.data?.initialized) {
    console.log("\nNo administrator yet: create the first one.");
    const token = setupTokenFromLogs();
    if (!token) fail("The setup token is not in the API's log. Restart the API and try again.");
    const name = process.env.KTG_ADMIN_NAME || (await ask("  Name: "));
    const email = process.env.KTG_ADMIN_EMAIL || (await ask("  Email: "));
    const password = process.env.KTG_ADMIN_PASSWORD || (await ask("  Password (12+ characters): ", { hidden: true }));
    const r = await api("POST", "/api/system/setup", { name, email, password, setupToken: token });
    if (!r.ok) fail(`Setup refused (${r.status}): ${JSON.stringify(r.data?.error ?? r.data)}`);
    const s = await api("POST", "/api/auth/sign-in/email", { email, password });
    if (!s.ok) fail(`Sign-in refused (${s.status}).`);
  } else {
    console.log("\nSign in as an administrator:");
    const email = process.env.KTG_ADMIN_EMAIL || (await ask("  Email: "));
    const password = process.env.KTG_ADMIN_PASSWORD || (await ask("  Password: ", { hidden: true }));
    const s = await api("POST", "/api/auth/sign-in/email", { email, password });
    if (!s.ok) fail(`Sign-in refused (${s.status}).`);
    if (s.data?.twoFactorRedirect) fail("This account has a second factor: create the gateway key in the panel (Agents) and put it in DISCORD_GATEWAY_AGENT_KEY.");
  }

  const kons = (env().KTG_KONS || "dc").split(",").map((k) => `kon-${k.trim()}`);
  for (const k of kons) {
    const r = await api("PATCH", `/api/modules/${k}`, { enabled: true });
    console.log(r.ok ? `✓ ${k} on` : `✗ ${k} (${r.status}): ${JSON.stringify(r.data?.error ?? r.data)}`);
  }

  if (env().DISCORD_GATEWAY_AGENT_KEY) {
    console.log("✓ the gateway already has its key");
  } else {
    const scopes = kons.includes("kon-dc-ee") ? [...GATEWAY_SCOPES, "kon:dc-ee:gateway-bots"] : GATEWAY_SCOPES;
    const a = await api("POST", "/api/v1/agents", { name: "KTG gateway", description: "The Discord gateway worker of KTG Bot's stack", scopes });
    if (!a.ok) fail(`Could not create the gateway's agent (${a.status}): ${JSON.stringify(a.data?.error ?? a.data)}`);
    const id = a.data.agent.id;
    // A key that does not expire (the first one lasts 90 days), then the first one revoked.
    const k = await api("POST", `/api/v1/agents/${id}/keys`, { name: "gateway", expiresInDays: null });
    if (!k.ok) fail(`Could not create the gateway's key (${k.status}).`);
    const list = await api("GET", `/api/v1/agents/${id}/keys`);
    for (const old of list.data?.keys ?? []) if (old.id !== k.data.key.id && !old.revokedAt) await api("POST", `/api/v1/agents/${id}/keys/${old.id}/revoke`);
    writeEnv({ DISCORD_GATEWAY_AGENT_KEY: k.data.apiKey });
    console.log(`✓ the gateway's key is in ${IMAGES ? "" : "deploy/"}.env`);
  }
}

function summary() {
  const e = env();
  console.log(`
KTG Bot:        ${e.KTG_ORIGIN || "http://localhost:4420"}
Kitsuden panel: http://localhost:${e.ADMIN_PORT || 3101}
API:            ${e.BETTER_AUTH_URL || "http://localhost:3100"}
Discord's Interactions Endpoint URL: ${e.BETTER_AUTH_URL || "http://localhost:3100"}/api/dc/interactions (public HTTPS)`);
}

/** The gateway's profile is on only with both its key and the bot token: without the token it restarts forever. */
function gatewayProfile() {
  const e = env();
  const profiles = new Set((e.COMPOSE_PROFILES || "").split(",").filter(Boolean));
  const on = Boolean(e.DISCORD_BOT_TOKEN && e.DISCORD_GATEWAY_AGENT_KEY);
  if (on) profiles.add("gateway");
  else profiles.delete("gateway");
  writeEnv({ COMPOSE_PROFILES: [...profiles].join(",") });
  return on;
}

const cmd = process.argv[2];
const dockerCompose = (...a) => run("docker", [...COMPOSE, ...a]);
const needEnv = () => existsSync(ENV) || fail(IMAGES ? "No .env yet: node stack.mjs init" : "No deploy/.env yet: node deploy/stack.mjs prepare");
// The images this stack builds must carry names of their own: Kitsuden's compose defaults to the
// published ghcr.io/kitsuden tags, which another Kitsuden on this machine may run.
const ownImages = () => {
  if (IMAGES) return; // the release's own published images, by design
  const e = env();
  for (const k of ["KITSUDEN_API_IMAGE", "KITSUDEN_ADMIN_IMAGE"])
    if (!e[k] || e[k].startsWith("ghcr.io/kitsuden/"))
      fail(`${k} in deploy/.env must name this stack's own image (e.g. ktg/kitsuden-api:local), not Kitsuden's published tag.`);
};

switch (cmd) {
  case "prepare":
    if (IMAGES) fail("This is a release folder: nothing to prepare. Use node stack.mjs init");
    prepare();
    break;
  case "pack":
    pack();
    break;
  case "init":
    init();
    break;
  case "up": {
    needEnv();
    ownImages();
    gatewayProfile();
    // A release pulls its images; a checkout builds them.
    const start = () => (IMAGES ? (dockerCompose("pull", "--ignore-buildable"), dockerCompose("up", "-d")) : dockerCompose("up", "-d", "--build"));
    start();
    // Once: the administrator, the kons and the gateway's key. A later `up` asks for nothing.
    if (!env().DISCORD_GATEWAY_AGENT_KEY) await setup();
    if (gatewayProfile()) start();
    else {
      // Its profile is off: stop a gateway left running from before (without a token it only restarts).
      run("docker", [...COMPOSE, "--profile", "gateway", "stop", "dc_gateway"], { allowFail: true, stdio: "ignore" });
      console.log(`\nDISCORD_BOT_TOKEN is empty: the gateway stays off. Set it in ${IMAGES ? "" : "deploy/"}.env, then \`${SELF} up\` again.`);
    }
    summary();
    break;
  }
  case "setup":
    needEnv();
    await setup();
    break;
  case "status":
    needEnv();
    dockerCompose("ps");
    break;
  case "logs":
    needEnv();
    dockerCompose("logs", "--tail", "200", ...(process.argv[3] ? [process.argv[3]] : []));
    break;
  case "down":
    needEnv();
    dockerCompose("down");
    break;
  default:
    console.log(
      IMAGES
        ? "usage: node stack.mjs init | up | setup | status | logs [service] | down"
        : "usage: node deploy/stack.mjs prepare | pack <out-dir> --version <x.y.z> | up | setup | status | logs [service] | down",
    );
}
