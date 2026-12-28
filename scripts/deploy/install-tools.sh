#!/usr/bin/env bash
set -euo pipefail

destination=${1:?tools directory required}
mkdir -p "$destination"

download() {
  local url=$1 output=$2 digest=$3
  curl -q --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
    --retry 2 --max-time 120 --output "$output" "$url"
  printf '%s  %s\n' "$digest" "$output" | sha256sum --check
}

download https://github.com/sigstore/cosign/releases/download/v3.1.4/cosign-linux-amd64 "$destination/cosign" \
  424e2c97d0b45fd7a6b608a87f090f35633f4c23ece5f092d48bba11aaf4bbfa
chmod 0755 "$destination/cosign"
