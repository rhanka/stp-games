#!/usr/bin/env bash
set -euo pipefail

destination=${1:?tools directory required}
tests=$(cd "$(dirname "$0")" && pwd)
source_commit=48b9c9ec3fc697287e97d25d16aea940cfce3345
source=https://raw.githubusercontent.com/rhanka/sentropic-apps/$source_commit/apps/spa
mkdir -p "$destination"/publisher/{scripts,release-check,tests}

download() {
  local url=$1 output=$2 digest=$3
  curl -q --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
    --retry 2 --max-time 120 --output "$output" "$url"
  printf '%s  %s\n' "$digest" "$output" | sha256sum --check
}

download "$source/scripts/publish.mjs" "$destination/publisher/scripts/publish.mjs" \
  2894068ac1a25c91a79fb0e0797a3842b436ef43b01442ba920bdfd38374d560
download "$source/release-check/check.mjs" "$destination/publisher/release-check/check.mjs" \
  7986c3104b5ff0cdd896eba98cf0b4963bbc11e9345900e585e1af70d422f73d
download "$source/sites.json" "$destination/publisher/sites.json" \
  4381973c6428dfa93480300616355830f827f68fcdaeead4c490748179ee3832
cp -- "$tests/github-read-tests.mjs" "$destination/publisher/tests/github-read.test.mjs"

download https://github.com/sigstore/cosign/releases/download/v3.1.4/cosign-linux-amd64 "$destination/cosign" \
  424e2c97d0b45fd7a6b608a87f090f35633f4c23ece5f092d48bba11aaf4bbfa
chmod 0755 "$destination/cosign"
