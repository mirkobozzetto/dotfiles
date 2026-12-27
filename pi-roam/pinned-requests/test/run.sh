#!/bin/bash
# Runs the plugin's checks with the Node and the Pi Roam of the installed app: nothing to install, nothing written
# outside test/.tmp and the system's temporary folder. `unit` (default): the rules alone. `e2e`: a real throwaway Pi
# Roam server with a page in a headless Chromium; screenshots go to docs/. `check`: TypeScript, `pi-roam plugin check`.
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
runtime=${PI_ROAM_RUNTIME:-$(ls -td "$HOME/Library/Application Support/Pi/runtime/"*/ | head -1)}
node="${runtime%/}/node/bin/node"
modules="${runtime%/}/pi-roam/node_modules"
work="$here/test/.tmp/work"
export NODE_NO_WARNINGS=1

# A copy with Pi Roam's packages beside it: the plugin's own folder stays as it is installed.
[[ -d $work ]] && rm -r "${work:?}"
mkdir -p "$work/test"
cp "$here"/*.ts "$here"/*.tsx "$here"/*.css "$here"/*.json "$here"/README.md "$work/"
cp "$here"/test/*.ts "$work/test/"
ln -s "$modules" "$work/node_modules"
cd "$work"

case ${1:-unit} in
	unit) exec "$node" --test --test-timeout=60000 "test/*.test.ts" ;;
	e2e)
		export PI_ROAM_BROWSER_TESTS=1 PINNED_REQUESTS_DIR="$here"
		shift
		exec "$node" --import @earendil-works/pi-roam/v1/testing/register --test --test-force-exit --test-timeout=180000 "$@" "test/*.e2e.ts"
		;;
	check) tsc -p . && "$node" "$modules/@earendil-works/pi-roam/dist/pi-roam.js" plugin check . ;;
	*) echo "usage: run.sh [unit|e2e|check]" >&2 && exit 64 ;;
esac
