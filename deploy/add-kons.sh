#!/bin/sh
# Puts the pinned kons in a Kitsuden checkout, as `kitsuden kon add` leaves them: each kon copied
# into packages/kons, and Kitsuden's lockfile brought up to date with them.
#
#   sh deploy/add-kons.sh <kitsuden checkout> <kitsuden-kons checkout> dc[,…]
#
# Kitsuden's image installs with --frozen-lockfile, and its Dockerfile copies the kons in before
# that install for EVERY target (api and admin share the stage): a build with KITSUDEN_KONS set
# and a lockfile that does not know the kons fails. So this runs before any image is built, and
# CI's install test (ci.yml) and the release (release.yml) both call it: what is tested is what
# is published. No package script runs.
set -eu

[ $# -eq 3 ] || { echo "usage: sh deploy/add-kons.sh <kitsuden checkout> <kitsuden-kons checkout> dc[,…]" >&2; exit 1; }
[ -f "$1/pnpm-lock.yaml" ] || { echo "add-kons: $1 is not a Kitsuden checkout" >&2; exit 1; }
[ -d "$2/kons" ] || { echo "add-kons: $2 is not a kitsuden-kons checkout" >&2; exit 1; }
kons=$(cd "$2" && pwd)
cd "$1"

corepack enable
mkdir -p packages/kons
printf '%s\n' "$3" | tr ',' '\n' | while IFS= read -r k; do
  case "$k" in "" | *[!a-z0-9-]*) echo "add-kons: '$k' is not a kon" >&2; exit 1 ;; esac
  [ -f "$kons/kons/kon-$k/package.json" ] || { echo "add-kons: kitsuden-kons has no kon-$k" >&2; exit 1; }
  rm -rf "packages/kons/kon-$k"
  cp -R "$kons/kons/kon-$k" "packages/kons/kon-$k"
  rm -rf "packages/kons/kon-$k/node_modules"
  echo "add-kons: kon-$k"
done
pnpm install --lockfile-only --ignore-scripts
