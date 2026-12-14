#!/usr/bin/env node
/**
 * KTG Bot's release folder: what `install.sh` downloads and what a server runs with `docker compose up -d`.
 *
 *   node deploy/release.mjs <kitsuden checkout> <out dir> --version 0.1.0
 *
 * <kitsuden checkout> is Kitsuden at the tag deploy/pins.json names (CI checks it out). The folder:
 *
 *   docker-compose.yml   ONE file: Kitsuden's docker-compose.yml for published images (create-kitsuden's
 *                        composeForImages), ktg.yml and ktg.images.yml, merged by `docker compose config`.
 *                        Images ghcr.io/kitsuden/ktg-bot/{api,admin} and ghcr.io/kitsuden/ktg-bot, at
 *                        this release's tag. No gateway container: Discord's gateway runs in the API.
 *   docker/              the files that compose mounts (Postgres' init and entrypoint, WAL archive,
 *                        SeaweedFS start, media backup), copied from the same Kitsuden checkout.
 *   .env.example         the few settings a person fills in. No secrets: the `kitsuden_secrets` service
 *                        generates them into a volume on the first start.
 *   install.sh           the one-line installer, also published on its own as a release asset.
 *   README.md, release.json
 *
 * Needs `docker compose` to merge (no Docker daemon). Writes nothing outside <out dir>.
 */

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const DEPLOY = dirname(fileURLToPath(import.meta.url));
const REGISTRY = "ghcr.io/kitsuden/ktg-bot";
/** What Kitsuden's docker-compose.yml mounts from ./docker (checked against the file below). */
const MOUNTED = ["init-extensions.sql", "postgres-entrypoint.sh", "wal-archive.sh", "seaweedfs-startup.sh", "media-backup.sh"];
const SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
const DIGEST = /^sha256:[0-9a-f]{64}$/;
/** The three images a release runs, by the name `--digest <name>=sha256:…` gives them. */
const IMAGES = { panel: REGISTRY, api: `${REGISTRY}/api`, admin: `${REGISTRY}/admin` };

function fail(message) {
  console.error(`release: ${message}`);
  process.exit(1);
}

/** Replaces every `from` in `text`, and fails when there is none: a silent no-op would ship the wrong image. */
function replaceAll(text, from, to, what) {
  if (!text.includes(from)) fail(`${what}: "${from}" not found in Kitsuden's docker-compose.yml`);
  return text.split(from).join(to);
}

export async function buildRelease({ kitsuden, out, version, digests = {} }) {
  if (!SEMVER.test(version)) fail(`--version ${version} is not a version (x.y.z)`);
  const pins = JSON.parse(readFileSync(join(DEPLOY, "pins.json"), "utf8"));
  const checkout = resolve(kitsuden);
  const kitsudenVersion = JSON.parse(readFileSync(join(checkout, "package.json"), "utf8")).version;
  if (kitsudenVersion !== pins.kitsuden) fail(`the Kitsuden checkout is ${kitsudenVersion}; deploy/pins.json pins ${pins.kitsuden}`);

  const { composeForImages } = await import(pathToFileURL(join(checkout, "packages/create-kitsuden/src/index.mjs")).href);
  const source = readFileSync(join(checkout, "docker-compose.yml"), "utf8");
  const mounted = [...new Set([...source.matchAll(/\.\/docker\/([A-Za-z0-9_.-]+)/g)].map((m) => m[1]))].sort();
  if (mounted.join() !== [...MOUNTED].sort().join()) fail(`Kitsuden's compose mounts ${mounted.join(", ")}; release.mjs copies ${MOUNTED.join(", ")}: update MOUNTED`);

  // Kitsuden's images become KTG Bot's (the same build with kon-dc inside), at this release's tag.
  let kitsudenYml = composeForImages(source, pins.kitsuden);
  for (const image of ["api", "admin"]) {
    kitsudenYml = replaceAll(kitsudenYml, `ghcr.io/kitsuden/kitsuden/${image}:${pins.kitsuden}`, `${REGISTRY}/${image}:${version}`, image);
  }
  kitsudenYml = replaceAll(kitsudenYml, "${KITSUDEN_INSTANCE:-kitsuden}", "${KITSUDEN_INSTANCE:-ktg}", "instance");

  const work = mkdtempSync(join(tmpdir(), "ktg-release-"));
  let merged;
  try {
    writeFileSync(join(work, "kitsuden.yml"), kitsudenYml);
    copyFileSync(join(DEPLOY, "ktg.yml"), join(work, "ktg.yml"));
    writeFileSync(join(work, "ktg.images.yml"), readFileSync(join(DEPLOY, "ktg.images.yml"), "utf8").replaceAll("__KTG_VERSION__", version));
    // No interpolation (the ${…} stay for .env) and no path resolution (./docker stays relative).
    merged = execFileSync(
      "docker",
      ["compose", "-p", "ktg", "--project-directory", work, "-f", "kitsuden.yml", "-f", "ktg.yml", "-f", "ktg.images.yml", "config", "--no-interpolate", "--no-path-resolution"],
      { cwd: work, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, COMPOSE_PROFILES: "", COMPOSE_FILE: "" } },
    );
  } finally {
    rmSync(work, { recursive: true, force: true });
  }

  // What the release must not carry: a gateway container, a build, a Kitsuden image, a host path.
  for (const [bad, why] of [
    [/^ {2}dc_gateway:/m, "the Go gateway container"],
    [/^ {4}build:/m, "a build section"],
    [/ghcr\.io\/kitsuden\/kitsuden\//, "an image outside ghcr.io/kitsuden/ktg-bot"],
    [/__KTG_VERSION__/, "an unreplaced version"],
  ]) {
    if (bad.test(merged)) fail(`the merged compose has ${why}`);
  }
  for (const path of [work, checkout, DEPLOY]) {
    if (merged.includes(path) || merged.includes(path.replaceAll("\\", "/"))) fail(`the merged compose has a path from the machine that built it (${path})`);
  }
  for (const needed of ["DISCORD_GATEWAY=worker", "KITSUDEN_ENABLE_KONS=${KTG_KONS:-dc}", `${REGISTRY}:${version}`, `${REGISTRY}/api:${version}`]) {
    if (!merged.includes(needed)) fail(`the merged compose lacks ${needed}`);
  }

  // With the digests CI pushed, each image is named `<image>:<version>@sha256:…`: Docker pulls that
  // exact image, so a tag moved after the release does not reach the servers that install it.
  const named = Object.keys(digests);
  if (named.length > 0) {
    for (const name of named) {
      if (!(name in IMAGES)) fail(`--digest ${name}: the images are ${Object.keys(IMAGES).join(", ")}`);
      if (!DIGEST.test(digests[name])) fail(`--digest ${name}=${digests[name]} is not sha256:<64 hex>`);
    }
    for (const [name, image] of Object.entries(IMAGES)) {
      if (!digests[name]) fail(`--digest ${name}=… is missing: give all of ${Object.keys(IMAGES).join(", ")}, or none`);
      const ref = `${image}:${version}`;
      // `image: <ref>`, or Kitsuden's `image: ${KITSUDEN_API_IMAGE:-<ref>}` (the default an operator can override).
      const line = new RegExp(`^(\\s*image:\\s*["']?(?:\\$\\{[A-Z_]+:-)?)${ref.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\}?["']?\\s*)$`, "gm");
      if (!merged.match(line)) fail(`the merged compose has no "image: ${ref}"`);
      merged = merged.replace(line, `$1${ref}@${digests[name]}$2`);
    }
  }

  const header = [
    `# KTG Bot ${version}: Kitsuden ${pins.kitsuden} with kon-dc, and KTG Bot's panel. Generated by deploy/release.mjs`,
    "# from Kitsuden's docker-compose.yml and KTG Bot's deploy/ktg.yml + ktg.images.yml: do not edit, a new",
    "# release brings a new one. Settings go in .env (see .env.example); secrets are generated on the first start.",
    "#",
    "#   docker compose up -d       start (the first time also downloads the images)",
    "#   docker compose logs -f     what it is doing",
    "",
  ].join("\n");

  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, "docker"), { recursive: true });
  writeFileSync(join(out, "docker-compose.yml"), header + merged);
  for (const file of MOUNTED) copyFileSync(join(checkout, "docker", file), join(out, "docker", file));
  copyFileSync(join(DEPLOY, ".env.release.example"), join(out, ".env.example"));
  copyFileSync(join(DEPLOY, "install.sh"), join(out, "install.sh"));
  copyFileSync(join(DEPLOY, "RELEASE.md"), join(out, "README.md"));
  writeFileSync(join(out, ".gitignore"), ".env\n");
  writeFileSync(join(out, "release.json"), JSON.stringify({ version, kitsuden: pins.kitsuden, kons: pins.kons, konsList: pins.konsList }, null, 2) + "\n");
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const positional = [];
  const digests = {};
  let version;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--version") version = args[++i];
    else if (args[i] === "--digest") {
      const [name, digest] = (args[++i] ?? "").split("=");
      if (!name || !digest) fail("--digest takes <image>=sha256:<hex>");
      digests[name] = digest;
    } else positional.push(args[i]);
  }
  const [kitsuden, out] = positional;
  if (!kitsuden || !out || !version || positional.length > 2) {
    fail("usage: node deploy/release.mjs <kitsuden checkout> <out dir> --version <x.y.z> [--digest panel|api|admin=sha256:<hex>]...");
  }
  if (!existsSync(join(kitsuden, "docker-compose.yml"))) fail(`${kitsuden} is not a Kitsuden checkout`);
  console.log(`release: ${await buildRelease({ kitsuden, out, version, digests })}`);
}
