#!/usr/bin/env bash
set -euo pipefail
umask 077
kube_dir=$(mktemp -d "${RUNNER_TEMP:?}/games-server.XXXXXXXX")
trap 'rm -rf -- "$kube_dir"' EXIT
export PATH="${DEPLOY_TOOLS:+$DEPLOY_TOOLS:}$PATH"
export KUBECONFIG="$kube_dir/config"
printf '%s' "${GAMES_KUBE_CONFIG_DATA:?}" | base64 --decode > "$KUBECONFIG"
unset GAMES_KUBE_CONFIG_DATA
node scripts/deploy/server/release.mjs "$@"
