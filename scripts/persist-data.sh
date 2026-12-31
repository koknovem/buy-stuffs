#!/usr/bin/env bash
# Keep trip/user data in the named Docker volume across Jenkins checkouts.
set -euo pipefail

VOLUME=buy-stuffs-data
RESCUE="$(mktemp -d)"
trap 'rm -rf "$RESCUE"' EXIT

image="$(docker compose images -q api | head -n 1)"
if [[ -z "$image" ]]; then
  image="$(docker inspect -f '{{.Image}}' buy-stuffs-api 2>/dev/null || true)"
fi
if [[ -z "$image" ]]; then
  echo "No API image available to seed $VOLUME" >&2
  exit 1
fi

if docker inspect buy-stuffs-api >/dev/null 2>&1; then
  docker cp buy-stuffs-api:/app/data/. "$RESCUE/" || true
fi

if [[ -d data ]]; then
  cp -a data/. "$RESCUE/" || true
fi

docker volume create "$VOLUME" >/dev/null

volume_trips="$(
  docker run --rm -v "$VOLUME":/data --entrypoint node "$image" -e '
    const fs = require("fs");
    const dir = "/data/trips";
    const n = fs.existsSync(dir)
      ? fs.readdirSync(dir).filter((f) => f.endsWith(".json")).length
      : 0;
    process.stdout.write(String(n));
  '
)"

rescue_trips=0
if [[ -d "$RESCUE/trips" ]]; then
  rescue_trips="$(find "$RESCUE/trips" -maxdepth 1 -name '*.json' | wc -l | tr -d ' ')"
fi

if [[ "$volume_trips" == "0" && "$rescue_trips" != "0" ]]; then
  echo "Seeding $VOLUME from rescued trip data ($rescue_trips trips)"
  docker run --rm -v "$VOLUME":/data -v "$RESCUE":/src:ro --entrypoint node "$image" -e '
    const fs = require("fs");
    const path = require("path");
    function copyDir(src, dest) {
      fs.mkdirSync(dest, { recursive: true });
      for (const name of fs.readdirSync(src)) {
        const from = path.join(src, name);
        const to = path.join(dest, name);
        if (fs.statSync(from).isDirectory()) copyDir(from, to);
        else fs.copyFileSync(from, to);
      }
    }
    copyDir("/src", "/data");
  '
else
  echo "Keeping existing $VOLUME data ($volume_trips trips)"
fi
