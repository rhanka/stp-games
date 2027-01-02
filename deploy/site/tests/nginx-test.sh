#!/usr/bin/env bash
# Runs only in GitHub CI: the pinned web image serves the rendered nginx
# fragments and a fixture site, and curl checks the public behaviour.
set -euo pipefail

image=$(grep -o 'ghcr.io/rhanka/base/web@sha256:[a-f0-9]*' deploy/site/base/deployment.yaml | head -1)
[[ -n "$image" ]] || { echo '::error::Pinned web image not found in deploy/site/base/deployment.yaml'; exit 1; }
host=games.sent-tech.ca
base=http://127.0.0.1:18080
work=$(mktemp -d)
name=games-nginx-test
cleanup() { docker rm -f "$name" >/dev/null 2>&1 || true; rm -rf "$work"; }
trap cleanup EXIT

mkdir -p "$work/site/current/files/assets" "$work/site/current/files/.well-known" "$work/site/former/files/.well-known" "$work/check" "$work/conf"
printf '<!doctype html><title>fixture</title>\n' > "$work/site/current/files/index.html"
printf 'former\n' > "$work/site/former/files/index.html"
printf '{"digest":"fixture"}\n' > "$work/site/current/files/.release.json"
printf '[{"relation":["delegate_permission/common.handle_all_urls"]}]\n' > "$work/site/current/files/.well-known/assetlinks.json"
printf 'former-assetlinks\n' > "$work/site/former/files/.well-known/assetlinks.json"
head -c 4000 /dev/zero | tr '\0' 'a' > "$work/site/current/files/assets/app.js"
printf '0123456789abcdef' > "$work/site/current/files/audio.mp3"
printf 'fLaCfixture' > "$work/site/current/files/audio.flac"
printf 'car-bytes' > "$work/site/current/files/audio.car"
cp deploy/site/nginx/00-main.conf deploy/site/nginx/spa.conf "$work/conf/"
printf 'server_name %s;\n' "$host" > "$work/conf/site.inc"
cp scripts/deploy/publisher/release-check/mime.types "$work/check/mime.types"

docker run -d --name "$name" --publish 127.0.0.1:18080:8080 \
  --mount "type=bind,src=$work/conf,dst=/etc/nginx/conf.d,readonly" \
  --mount "type=bind,src=$work/check,dst=/check,readonly" \
  --mount "type=bind,src=$work/site,dst=/site,readonly" \
  "$image"

fail() { echo "::error::$1"; exit 1; }
for _ in $(seq 1 30); do
  curl -s -o /dev/null -H 'Host: healthz.spa.internal' "$base/healthz" && break
  sleep 1
done

code() { curl -s -o "$work/body" -w '%{http_code}' -D "$work/headers" -H "Host: $host" "$@"; }
expect() { # expect <label> <got> <wanted>
  [[ "$2" == "$3" ]] || fail "$1: got $2, wanted $3"
}

expect 'home page status' "$(code "$base/")" 200
grep -q fixture "$work/body" || fail 'home page body is not the fixture index'

expect 'deep link status' "$(code "$base/some/deep/link")" 200
grep -q fixture "$work/body" || fail 'deep link does not serve the fixture index'

expect 'missing asset status' "$(code "$base/assets/missing.js")" 404

expect 'mp3 range status' "$(code -H 'Range: bytes=2-5' "$base/audio.mp3")" 206
grep -qi '^content-range: bytes 2-5/16' "$work/headers" || fail 'mp3 range has no expected Content-Range'
expect 'mp3 range body' "$(cat "$work/body")" 2345

curl -sI -H "Host: $host" "$base/audio.flac" > "$work/headers"
grep -qi '^content-type: audio/flac' "$work/headers" || fail '.flac is not served as audio/flac'
curl -sI -H "Host: $host" "$base/audio.car" > "$work/headers"
grep -qi '^content-type: application/octet-stream' "$work/headers" || fail '.car is not served as application/octet-stream'

curl -sI -H "Host: $host" "$base/" > "$work/headers"
grep -qi '^permissions-policy:.*magnetometer=()' "$work/headers" || fail 'Permissions-Policy lacks magnetometer=()'
grep -qi '^permissions-policy:.*payment=(self)' "$work/headers" || fail 'app shell cannot use same-origin Payment Request'
grep -qi '^strict-transport-security: max-age=31536000' "$work/headers" || fail 'missing Strict-Transport-Security'
grep -qi '^x-content-type-options: nosniff' "$work/headers" || fail 'missing X-Content-Type-Options'
grep -qi '^cache-control: no-cache' "$work/headers" || fail 'home page is not no-cache'
curl -sI -H "Host: $host" "$base/assets/app.js" > "$work/headers"
grep -qi '^cache-control: public, max-age=31536000, immutable' "$work/headers" || fail 'asset is not immutable'
grep -qi '^permissions-policy:.*payment=()' "$work/headers" || fail 'asset response allows Payment Request'

code -H 'Accept-Encoding: gzip' "$base/assets/app.js" >/dev/null
grep -qi '^content-encoding: gzip' "$work/headers" || fail 'text asset is not gzipped'
magic=$(head -c 2 "$work/body" | od -An -tx1 | tr -d ' \n')
expect 'gzip magic' "$magic" 1f8b

expect 'asset links status' "$(code "$base/.well-known/assetlinks.json")" 200
grep -q 'delegate_permission/common.handle_all_urls' "$work/body" || fail 'asset links does not serve the current release file'
curl -sI -H "Host: $host" "$base/.well-known/assetlinks.json" > "$work/headers"
grep -qi '^content-type: application/json' "$work/headers" || fail 'asset links is not served as application/json'
# The former release keeps a copy: once the current release loses the file, it must not be served.
rm "$work/site/current/files/.well-known/assetlinks.json"
expect 'asset links absent from the current release' "$(code "$base/.well-known/assetlinks.json")" 404

echo "Pinned web image $image serves the rendered site correctly."
