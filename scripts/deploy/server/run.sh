#!/usr/bin/env bash
set -euo pipefail
umask 077
export PATH="${DEPLOY_TOOLS:+$DEPLOY_TOOLS:}$PATH"
if [[ -z "${GAMES_KUBE_CONFIG_DATA:-}" ]]; then
  # No cluster account: release.mjs publishes this tier's content only,
  # leaves the server untouched, and writes the content-only proof.
  unset KUBECONFIG
  exec node scripts/deploy/server/release.mjs "$@"
fi
kube_dir=$(mktemp -d "${RUNNER_TEMP:?}/games-server.XXXXXXXX")
trap 'rm -rf -- "$kube_dir"' EXIT
export KUBECONFIG="$kube_dir/config"
printf '%s' "$GAMES_KUBE_CONFIG_DATA" | base64 --decode > "$KUBECONFIG"
unset GAMES_KUBE_CONFIG_DATA
node scripts/deploy/server/release.mjs "$@"
