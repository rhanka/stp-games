#!/usr/bin/env bash
set -euo pipefail
umask 077
export PATH="${DEPLOY_TOOLS:+$DEPLOY_TOOLS:}$PATH"
if [[ -z "${GAMES_KUBE_CONFIG_DATA:-}" ]]; then
  echo "::error::run.sh needs a cluster account. Without GAMES_KUBE_CONFIG_DATA the workflow publishes content only." >&2
  exit 1
fi
kube_dir=$(mktemp -d "${RUNNER_TEMP:?}/games-server.XXXXXXXX")
trap 'rm -rf -- "$kube_dir"' EXIT
export KUBECONFIG="$kube_dir/config"
printf '%s' "$GAMES_KUBE_CONFIG_DATA" | base64 --decode > "$KUBECONFIG"
unset GAMES_KUBE_CONFIG_DATA
exec node scripts/deploy/server/release.mjs "$@"
