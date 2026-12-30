#!/usr/bin/env bash
set -euo pipefail

destination=${1:?tools directory required}
tool=${2:-cosign}
mkdir -p "$destination"

download() {
  local url=$1 output=$2 digest=$3
  curl -q --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
    --retry 2 --max-time 300 --output "$output" "$url"
  printf '%s  %s\n' "$digest" "$output" | sha256sum --check
}

if [[ "$tool" == all || "$tool" == cosign ]]; then
  download https://github.com/sigstore/cosign/releases/download/v3.1.4/cosign-linux-amd64 "$destination/cosign" \
    424e2c97d0b45fd7a6b608a87f090f35633f4c23ece5f092d48bba11aaf4bbfa
  chmod 0755 "$destination/cosign"
fi

if [[ "$tool" == all || "$tool" == kubectl ]]; then
  download https://dl.k8s.io/release/v1.35.3/bin/linux/amd64/kubectl "$destination/kubectl" \
    fd31c7d7129260e608f6faf92d5984c3267ad0b5ead3bced2fe125686e286ad6
  chmod 0755 "$destination/kubectl"
fi

# The Gradle of the Android workflow: 9.6.0, the minimum and default version AGP 9.5 asks for
# (its release notes). The digest is the one services.gradle.org publishes for the bin zip.
if [[ "$tool" == all || "$tool" == gradle ]]; then
  download https://services.gradle.org/distributions/gradle-9.6.0-bin.zip "$destination/gradle-9.6.0-bin.zip" \
    bbaeb2fef8710818cf0e261201dab964c572f92b942812df0c3620d62a529a01
  unzip -q "$destination/gradle-9.6.0-bin.zip" -d "$destination"
fi
