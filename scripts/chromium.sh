#!/usr/bin/env bash
# Installs the browser of the tests on a runner of GitHub, and proves that it starts. Without `--with-deps`: the image already has every library, and
# apt only added fonts that no page needs, from a mirror that once took 17 minutes. Two tries of a minute each, then one of apt if the browser does not start.
set -uo pipefail
install() { timeout --kill-after=5 "${LIMIT:-60}" npx playwright install --only-shell chromium; }
starts() { node -e "import('@playwright/test').then(({ chromium }) => chromium.launch()).then((browser) => browser.close())"; }

install || { echo '::warning::Second try for the browser'; install; } || { echo '::error::The browser cannot be downloaded'; exit 1; }
starts && exit
echo '::warning::The image of the runner lacks something for the browser: asking apt'
timeout --kill-after=5 "${APT_LIMIT:-300}" npx playwright install-deps chromium && starts
