#!/usr/bin/env node
/**
 * Checks deploy/pins.json and writes what the workflows check out to $GITHUB_OUTPUT:
 *
 *   kitsuden=v<version>        the Kitsuden release (its tag), for labels and messages
 *   kitsuden_commit=<sha>      the commit Kitsuden is checked out at
 *   kons=<sha>                 the kitsuden-kons commit
 *   list=dc,…                  the kons built into the API image
 *
 * Kitsuden is checked out by commit, not by tag: the release and image jobs run its code
 * (create-kitsuden, the Dockerfile) while they hold a token that writes the registry or the GitHub
 * release, and a tag can be moved. The tag must still point at that commit, or this fails: pins.json
 * cannot drift from the release it names.
 *
 *   node deploy/pins.mjs            check, and write $GITHUB_OUTPUT when it is set
 *   node deploy/pins.mjs --offline  check the file only (no git ls-remote)
 */
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
const SHA = /^[0-9a-f]{40}$/;
const KON = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function fail(message) {
  console.error(`pins: ${message}`);
  process.exit(1);
}

const p = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "pins.json"), "utf8"));
if (typeof p.kitsuden !== "string" || !SEMVER.test(p.kitsuden)) fail(`kitsuden is not a version: ${p.kitsuden}`);
if (typeof p.kitsudenCommit !== "string" || !SHA.test(p.kitsudenCommit)) fail("kitsudenCommit must be a full commit SHA");
if (typeof p.kons !== "string" || !SHA.test(p.kons)) fail("kons must be a full commit SHA");
if (!Array.isArray(p.konsList) || p.konsList.length === 0 || !p.konsList.every((k) => typeof k === "string" && KON.test(k))) fail("konsList");

const tag = `v${p.kitsuden}`;
if (!process.argv.includes("--offline")) {
  // An annotated tag lists itself and, with ^{}, the commit it points at; a lightweight one only itself.
  const refs = execFileSync("git", ["ls-remote", "https://github.com/Kitsuden/kitsuden", `refs/tags/${tag}`, `refs/tags/${tag}^{}`], {
    encoding: "utf8",
  })
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split("\t"));
  if (refs.length === 0) fail(`Kitsuden has no tag ${tag}`);
  const commit = (refs.find(([, ref]) => ref.endsWith("^{}")) ?? refs[0])[0];
  if (commit !== p.kitsudenCommit) fail(`Kitsuden's tag ${tag} is ${commit}; pins.json says ${p.kitsudenCommit}`);
}

const out = [`kitsuden=${tag}`, `kitsuden_commit=${p.kitsudenCommit}`, `kons=${p.kons}`, `list=${p.konsList.join(",")}`];
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, out.join("\n") + "\n");
console.log(`pins: Kitsuden ${tag} at ${p.kitsudenCommit}, kons ${p.konsList.join(",")} at ${p.kons}`);
