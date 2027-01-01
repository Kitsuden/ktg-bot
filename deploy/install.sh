#!/bin/sh
# KTG Bot's installer: downloads a release, writes .env, starts it and prints the link that creates
# the first administrator. Only Docker (with Compose v2) is needed on the server.
#
#   curl -fsSL https://github.com/Kitsuden/ktg-bot/releases/latest/download/install.sh | sh
#
# Run it again in the same folder to update: the release files are replaced, .env and the data stay.
#
# Settings, all optional, as environment variables:
#   KTG_DIR          folder to install into                    (./ktg-bot)
#   KTG_VERSION      a release, e.g. 0.1.0                     (the latest)
#   KTG_ORIGIN       where people open KTG Bot                 (http://localhost:4420)
#   DISCORD_APPLICATION_ID, DISCORD_PUBLIC_KEY, DISCORD_BOT_TOKEN
#                    skip the questions (or leave them empty and fill .env later)
#   KTG_NO_START=1   download and configure, but do not start
#   KTG_YES=1        ask nothing (also when there is no terminal)
set -eu

# Everything runs inside main, called on the last line: a download cut short defines a function and
# runs nothing, instead of running the first half of the script.
main() {

REPO="https://github.com/Kitsuden/ktg-bot"
DIR="${KTG_DIR:-ktg-bot}"
ASSET="ktg-bot.tar.gz"

say() { printf '%s\n' "$*"; }
step() { printf '\n\033[1m%s\033[0m\n' "$*"; }
die() { printf 'ktg-bot: %s\n' "$*" >&2; exit 1; }

# ── Docker ──
command -v docker >/dev/null 2>&1 || die "Docker is not installed: https://docs.docker.com/engine/install/"
docker compose version >/dev/null 2>&1 || die "Docker Compose v2 is missing (the 'docker compose' command): https://docs.docker.com/compose/install/"
docker info >/dev/null 2>&1 || die "Docker is installed but not running, or this user cannot use it (try with sudo, or add the user to the docker group)."
command -v curl >/dev/null 2>&1 || die "curl is needed to download the release."
command -v tar >/dev/null 2>&1 || die "tar is needed to unpack the release."

# ── Questions go to the terminal even when this script arrives through a pipe ──
ask_ok=0
if [ "${KTG_YES:-0}" != "1" ] && [ -r /dev/tty ] && [ -w /dev/tty ] && (: </dev/tty) 2>/dev/null; then ask_ok=1; fi
# ask <prompt> <default>: one line from the terminal, or the default without one.
ask() {
  if [ "$ask_ok" = 1 ]; then
    printf '%s' "$1" >/dev/tty
    IFS= read -r reply </dev/tty || reply=""
    [ -n "$reply" ] && { printf '%s' "$reply"; return; }
  fi
  printf '%s' "$2"
}
# ask_secret <prompt>: like ask, without echoing what is typed.
ask_secret() {
  if [ "$ask_ok" = 1 ]; then
    printf '%s' "$1" >/dev/tty
    stty -echo </dev/tty 2>/dev/null || true
    IFS= read -r reply </dev/tty || reply=""
    stty echo </dev/tty 2>/dev/null || true
    printf '\n' >/dev/tty
    printf '%s' "$reply"
  fi
}

# set_env <file> <KEY> <value>: replaces KEY=… (or appends it). The value is written as is: callers
# check it against a strict pattern first, so it never holds a newline, a quote or a space.
set_env() {
  tmp="$1.tmp.$$"
  awk -v k="$2" -v v="$3" 'BEGIN { done = 0 } index($0, k "=") == 1 { print k "=" v; done = 1; next } { print } END { if (!done) print k "=" v }' "$1" >"$tmp"
  cat "$tmp" >"$1" && rm -f "$tmp"
}
get_env() { awk -v k="$2" 'index($0, k "=") == 1 { sub(/^[^=]*=/, ""); v = $0 } END { print v }' "$1"; }

# ── Download ──
if [ -n "${KTG_VERSION:-}" ]; then
  case "$KTG_VERSION" in *[!0-9A-Za-z.-]*) die "KTG_VERSION=$KTG_VERSION is not a version" ;; esac
  BASE="$REPO/releases/download/v${KTG_VERSION#v}"
else
  BASE="$REPO/releases/latest/download"
fi
work=$(mktemp -d 2>/dev/null || mktemp -d -t ktg-bot)
# On exit, Ctrl-C included: the temporary folder goes, and the terminal echoes again if the bot token
# question was interrupted.
cleanup() {
  if [ "$ask_ok" = 1 ]; then stty echo </dev/tty 2>/dev/null || true; fi
  rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

step "Downloading KTG Bot${KTG_VERSION:+ $KTG_VERSION}"
curl -fsSL --proto '=https' --tlsv1.2 -o "$work/$ASSET" "$BASE/$ASSET" || die "could not download $BASE/$ASSET"
curl -fsSL --proto '=https' --tlsv1.2 -o "$work/$ASSET.sha256" "$BASE/$ASSET.sha256" || die "could not download the checksum"
expected=$(awk '{ print $1; exit }' "$work/$ASSET.sha256")
if command -v sha256sum >/dev/null 2>&1; then actual=$(sha256sum "$work/$ASSET" | awk '{ print $1 }')
elif command -v shasum >/dev/null 2>&1; then actual=$(shasum -a 256 "$work/$ASSET" | awk '{ print $1 }')
else die "neither sha256sum nor shasum is available to check the download"; fi
if [ -z "$expected" ] || [ "$expected" != "$actual" ]; then die "the download does not match its checksum: try again"; fi
mkdir -p "$work/release"
tar -xzf "$work/$ASSET" -C "$work/release"
[ -f "$work/release/ktg-bot/docker-compose.yml" ] || die "the release does not have the expected files"
version=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' "$work/release/ktg-bot/release.json" | head -n 1)

# ── Install or update ──
mkdir -p "$DIR"
DIR=$(cd "$DIR" && pwd)
updating=0
[ -f "$DIR/.env" ] && updating=1
# The release's own files are replaced; .env and the Docker volumes (the data) are not touched.
rm -rf "$DIR/docker"
cp -R "$work/release/ktg-bot/docker" "$DIR/docker"
for f in docker-compose.yml .env.example install.sh README.md release.json .gitignore; do
  cp "$work/release/ktg-bot/$f" "$DIR/$f"
done
cd "$DIR"

if [ "$updating" = 0 ]; then
  step "Configuring"
  # Every answer is checked before .env exists: a refused one leaves no half-written .env behind
  # (which the next run would take for an install to update, and ask nothing).
  origin="${KTG_ORIGIN:-}"
  [ -n "$origin" ] || origin=$(ask "Address people will open KTG Bot at [http://localhost:4420]: " "http://localhost:4420")
  case "$origin" in http://*|https://*) ;; *) die "the address must start with http:// or https://" ;; esac
  origin=${origin%/}
  case "$origin" in *[!A-Za-z0-9:/._-]*) die "the address has characters it cannot have: $origin" ;; esac

  app_id="${DISCORD_APPLICATION_ID:-}"
  public_key="${DISCORD_PUBLIC_KEY:-}"
  token="${DISCORD_BOT_TOKEN:-}"
  if [ "$ask_ok" = 1 ] && [ -z "$app_id$public_key$token" ]; then
    say ""
    say "Your Discord application (https://discord.com/developers/applications). Leave any of them"
    say "empty to fill .env later; the bot comes online once all three are set."
    app_id=$(ask "  Application ID: " "")
    public_key=$(ask "  Public Key: " "")
    token=$(ask_secret "  Bot token (not shown): ")
  fi
  case "$app_id" in *[!0-9]*) die "the Application ID is a number" ;; esac
  case "$public_key" in *[!0-9a-fA-F]*) die "the Public Key is hexadecimal" ;; esac
  case "$token" in *[!A-Za-z0-9._-]*) die "the bot token has characters a Discord token does not have" ;; esac
  # Written to a private file first, then put in place: .env holds the bot token.
  umask 077
  cp .env.example .env.new
  set_env .env.new KTG_ORIGIN "$origin"
  set_env .env.new DISCORD_APPLICATION_ID "$app_id"
  set_env .env.new DISCORD_PUBLIC_KEY "$public_key"
  set_env .env.new DISCORD_BOT_TOKEN "$token"
  token=""
  chmod 600 .env.new
  mv .env.new .env
else
  step "Updating to $version (.env and the data stay as they are)"
fi

if [ "${KTG_NO_START:-0}" = "1" ]; then
  step "Ready in $DIR"
  say "Start it with:  cd \"$DIR\" && docker compose up -d"
  exit 0
fi

# ── Start ──
step "Starting (the first time downloads the images: a few minutes)"
# The release files and .env are in place by now: a failed download is only a matter of running again.
docker compose pull --quiet || die "could not download the images (see Docker's message above). Run this again in the same folder once that is sorted out: .env and the data are untouched."
docker compose up -d

origin=$(get_env .env KTG_ORIGIN)
origin=${origin:-http://localhost:4420}
step "Waiting for Kitsuden to be ready"
state=""
i=0
while [ "$i" -lt 120 ]; do
  state=$(docker compose ps --format '{{.Health}}' kitsuden_api 2>/dev/null || true)
  [ "$state" = "healthy" ] && break
  i=$((i + 1))
  sleep 5
done
[ "$state" = "healthy" ] || die "the API did not become healthy in 10 minutes. Look at: docker compose logs kitsuden_api"

# Whether an administrator exists, asked of the API itself (inside its container: no port needed).
first_run=$(docker compose exec -T kitsuden_api bun -e 'fetch("http://127.0.0.1:3000/api/system/init-check").then((r) => r.json()).then((b) => console.log(b.initialized === false ? "yes" : "no")).catch(() => console.log("unknown"))' 2>/dev/null || echo unknown)
# While there is none, the API prints a one-time setup token; a restart prints a new one, so the last
# one in the log is the one that works. It is the line of 4 spaces and 40-odd URL-safe characters
# after "No administrator exists yet".
setup=""
if [ "$first_run" != "no" ]; then
  setup=$(docker compose logs --no-log-prefix kitsuden_api 2>/dev/null |
    awk '/No administrator exists yet/ { want = 1; next }
         want && /^    [A-Za-z0-9_-]+[[:space:]]*$/ { t = $0; gsub(/[[:space:]]/, "", t); if (length(t) >= 40) { last = t; want = 0 } }
         END { print last }')
fi

step "KTG Bot $version is running"
if [ -n "$setup" ]; then
  say "Open this link to create your administrator (the code in it works once, until the next restart):"
  say ""
  say "  $origin/login#setup-token=$setup"
else
  say "Open $origin and sign in."
fi
say ""
say "Folder: $DIR      Settings: .env      Logs: docker compose logs -f"
[ -n "$(get_env .env DISCORD_BOT_TOKEN)" ] || say "The bot stays offline until DISCORD_APPLICATION_ID, DISCORD_PUBLIC_KEY and DISCORD_BOT_TOKEN are in .env (then: docker compose up -d)."
}

main "$@"
