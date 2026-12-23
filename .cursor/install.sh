#!/usr/bin/env bash
set -euo pipefail
[ ! -d '/agent/repos/JSPrismarine' ] || cd '/agent/repos/JSPrismarine' || exit $?

# The default image puts Node 22 ahead of `/usr/local/bin`. Prefer the Node 26
# that `base-install.sh` installs.
bash .cursor/start.sh
export PATH="/usr/local/bin:${PATH}"

pnpm install
