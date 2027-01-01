#!/bin/sh
# Runs install.sh the way a person does and checks what it leaves running: the stack healthy, the
# pages answering, the first administrator created with the link install.sh prints, kon-dc
# answering that administrator, and a second run that updates without touching .env or the data.
#
#   sh deploy/install-test.sh <install.sh>
#
# Where the release comes from:
#   KTG_TEST_RELEASE=<folder>   a folder with ktg-bot.tar.gz and ktg-bot.tar.gz.sha256 built from a
#                               checkout (CI, before anything is published): install.sh's downloads
#                               are served from it, and the images must already be in Docker
#   KTG_VERSION=<x.y.z>         a published release, downloaded and pulled for real (release.yml)
#
# It starts a whole KTG Bot on ports 4420 to 4422 and REMOVES it at the end, data included, so it
# refuses to run where a KTG Bot install already exists. Needs Docker and curl.
set -eu

installer=${1:?usage: sh deploy/install-test.sh <install.sh>}
origin="http://localhost:4420"
work=$(mktemp -d 2>/dev/null || mktemp -d -t ktg-install-test)
dir="$work/ktg-bot"
jar="$work/cookies"

say() { printf '\n== %s\n' "$*"; }
fail() {
  printf '\ninstall-test: %s\n' "$*" >&2
  if [ -f "$dir/docker-compose.yml" ]; then
    (cd "$dir" && docker compose ps -a && docker compose logs --no-color --tail 60 kitsuden_api ktg_bot) 2>&1 | sed 's/^/    /' >&2 || true
  fi
  exit 1
}

[ -f "$installer" ] || fail "$installer is not a file"
command -v docker >/dev/null 2>&1 || fail "Docker is needed"
curl_bin=$(command -v curl) || fail "curl is needed"
# The release's compose project is `ktg`: taking it down at the end would take a real install with it.
[ -z "$(docker ps -aq --filter label=com.docker.compose.project=ktg)" ] || fail "a KTG Bot install exists on this machine (compose project ktg): this test starts one and removes it, so it will not run here"

cleanup() {
  if [ -f "$dir/docker-compose.yml" ]; then
    (cd "$dir" && docker compose down -v --remove-orphans >/dev/null 2>&1) || true
  fi
  rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

# With KTG_TEST_RELEASE, a stand-in curl (first in PATH for install.sh only) serves the release
# files from that folder in place of GitHub's.
if [ -n "${KTG_TEST_RELEASE:-}" ]; then
  [ -f "$KTG_TEST_RELEASE/ktg-bot.tar.gz" ] || fail "$KTG_TEST_RELEASE has no ktg-bot.tar.gz"
  [ -f "$KTG_TEST_RELEASE/ktg-bot.tar.gz.sha256" ] || fail "$KTG_TEST_RELEASE has no ktg-bot.tar.gz.sha256"
  mkdir "$work/bin"
  cat >"$work/bin/curl" <<'EOF'
#!/bin/sh
for arg in "$@"; do url="$arg"; done
out=""
while [ $# -gt 1 ]; do
  [ "$1" = "-o" ] && out="$2"
  shift
done
case "$url" in
  https://github.com/Kitsuden/ktg-bot/releases/latest/download/* | https://github.com/Kitsuden/ktg-bot/releases/download/v*/*)
    cp "$KTG_SERVED/${url##*/}" "$out"
    ;;
  *)
    echo "install-test: install.sh asked for $url, which this test does not serve" >&2
    exit 22
    ;;
esac
EOF
  chmod +x "$work/bin/curl"
fi

# Nothing from the caller's shell answers install.sh's questions.
unset KTG_ORIGIN DISCORD_APPLICATION_ID DISCORD_PUBLIC_KEY DISCORD_BOT_TOKEN KTG_NO_START

run_installer() {
  if [ -n "${KTG_TEST_RELEASE:-}" ]; then
    KTG_SERVED="$KTG_TEST_RELEASE" PATH="$work/bin:$PATH" KTG_DIR="$dir" KTG_YES=1 sh "$installer"
  else
    KTG_DIR="$dir" KTG_YES=1 sh "$installer"
  fi
}

# status <curl arguments>: the HTTP status of one request (000 when nothing answered).
status() { "$curl_bin" -s -o /dev/null -w '%{http_code}' "$@" || true; }
# expect <what> <status> <curl arguments>
expect() {
  what=$1
  want=$2
  shift 2
  got=$(status "$@")
  [ "$got" = "$want" ] || fail "$what answered $got, not $want"
  echo "$what: $got"
}

# ── First run ──
say "install.sh, first run"
run_installer >"$work/first.log" 2>&1 || {
  cat "$work/first.log"
  fail "install.sh failed"
}
# The link's code is shown to the person who installs, not kept in a CI log.
sed 's/\(#setup-token=\).*/\1(hidden)/' "$work/first.log"
token=$(sed -n 's/.*#setup-token=\([A-Za-z0-9_-]\{20,\}\).*/\1/p' "$work/first.log" | tail -n 1)
[ -n "$token" ] || fail "install.sh printed no link to create the administrator"
if [ -n "${KTG_VERSION:-}" ]; then
  grep -q "KTG Bot ${KTG_VERSION#v} is running" "$work/first.log" || fail "install.sh did not install ${KTG_VERSION#v}"
fi
# .env will hold the bot token: nobody else on the server reads it.
[ -n "$(find "$dir/.env" -prune -perm 600)" ] || fail ".env is not private to its owner (mode 600)"

say "What is running"
(cd "$dir" && docker compose ps)
for service in kitsuden_db kitsuden_state kitsuden_api kitsuden_admin ktg_bot; do
  state=$(cd "$dir" && docker compose ps --format '{{.State}}' "$service" 2>/dev/null || true)
  [ "$state" = "running" ] || fail "$service is ${state:-not there}, not running"
done
i=0
until [ "$(cd "$dir" && docker compose ps --format '{{.Health}}' ktg_bot 2>/dev/null || true)" = "healthy" ]; do
  i=$((i + 1))
  [ "$i" -le 40 ] || fail "ktg_bot did not become healthy in 2 minutes"
  sleep 3
done

say "The pages"
expect "the sign-in page" 200 "$origin/login"
expect "the guide" 200 "$origin/docs/start"
expect "the terms" 200 "$origin/legal/terms"
expect "the privacy policy" 200 "$origin/legal/privacy"
expect "/ (no public home by default: the way in)" 307 "$origin/"

say "The first administrator"
"$curl_bin" -fsS "$origin/api/system/init-check" | grep -q '"initialized":[[:space:]]*false' || fail "a new install says an administrator already exists"
# A password for this run only; it never leaves this machine and goes with the stack.
password="Ktg-$(od -An -N12 -tx1 /dev/urandom | tr -d ' \n')"
printf '{"name":"Install Test","email":"admin@example.test","password":"%s","setupToken":"%s"}' "$password" "$token" >"$work/setup.json"
got=$(status -X POST -H "content-type: application/json" -H "origin: $origin" --data-binary "@$work/setup.json" "$origin/api/system/setup")
case "$got" in 200 | 201) echo "creating the administrator with the link's code: $got" ;; *) fail "creating the administrator answered $got" ;; esac
"$curl_bin" -fsS "$origin/api/system/init-check" | grep -q '"initialized":[[:space:]]*true' || fail "the administrator was created but the install still says there is none"
printf '{"email":"admin@example.test","password":"%s"}' "$password" >"$work/signin.json"
expect "signing in" 200 -c "$jar" -X POST -H "content-type: application/json" -H "origin: $origin" --data-binary "@$work/signin.json" "$origin/api/auth/sign-in/email"
expect "kon-dc, for that administrator" 200 -b "$jar" "$origin/api/dc/status"

# ── Second run: an update ──
say "install.sh, second run (an update)"
cp "$dir/.env" "$work/env.before"
run_installer >"$work/second.log" 2>&1 || {
  cat "$work/second.log"
  fail "install.sh failed on its second run"
}
cat "$work/second.log"
grep -q "Updating to" "$work/second.log" || fail "the second run did not take the folder for an install to update"
grep -q "Open $origin and sign in." "$work/second.log" || fail "the second run did not end by pointing at the sign-in"
cmp -s "$dir/.env" "$work/env.before" || fail "the update changed .env"
expect "the sign-in page, after the update" 200 "$origin/login"
expect "kon-dc, same session, after the update" 200 -b "$jar" "$origin/api/dc/status"

say "The one-line install works"
