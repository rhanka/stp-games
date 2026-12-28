#!/usr/bin/env bash
set -euo pipefail

destination=${1:?tools directory required}
patches=$(cd "$(dirname "$0")" && pwd)
source_commit=0ac2d54f2a2546c2acac2f5cceb31a478f5b01dc
source=https://raw.githubusercontent.com/rhanka/sentropic-apps/$source_commit/apps/spa
mkdir -p "$destination"/publisher/{scripts,release-check,tests}

download() {
  local url=$1 output=$2 digest=$3
  curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
    --retry 2 --max-time 120 --output "$output" "$url"
  printf '%s  %s\n' "$digest" "$output" | sha256sum --check
}

download "$source/scripts/publish.mjs" "$destination/publisher/scripts/publish.mjs" \
  561a97cfcfb7cda5a6f522d50ede8ec174d35c4988b23f138f4712c845e1d99f
download "$source/release-check/check.mjs" "$destination/publisher/release-check/check.mjs" \
  7986c3104b5ff0cdd896eba98cf0b4963bbc11e9345900e585e1af70d422f73d
download "$source/sites.json" "$destination/publisher/sites.json" \
  39a692140c95c7433dd71400a56253049629f6295bbc4f125b8c840ac53d1dce
rm -f -- "$destination/publisher/tests/github-read.test.mjs"
for proposal in github-read-token publication-guards; do
  patch --directory "$destination/publisher" --strip=1 --batch --forward --fuzz=0 < "$patches/$proposal.patch"
done
printf '%s  %s\n' d1188b846e87a0b72bdfddeac86590be6479248a4c57707a88b93371c875c5f0 \
  "$destination/publisher/scripts/publish.mjs" | sha256sum --check

download https://github.com/sigstore/cosign/releases/download/v3.1.4/cosign-linux-amd64 "$destination/cosign" \
  424e2c97d0b45fd7a6b608a87f090f35633f4c23ece5f092d48bba11aaf4bbfa
chmod 0755 "$destination/cosign"
