#!/bin/bash
# Runs the plugin's checks with the Node and the Pi Roam of the installed app: nothing to install, nothing written
# outside test/.tmp. `unit` (default): rules and scripts, commands given as text. `e2e`: a real throwaway Pi Roam server
# in this process, with harmless `echo` commands. `check`: TypeScript and `pi-roam plugin check`.
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
runtime=${PI_ROAM_RUNTIME:-$(ls -td "$HOME/Library/Application Support/Pi/runtime/"*/ | head -1)}
node="${runtime%/}/node/bin/node"
modules="${runtime%/}/pi-roam/node_modules"
work="$here/test/.tmp/work"
export NODE_NO_WARNINGS=1

# A copy with Pi Roam's packages beside it: the plugin's own folder stays as it is installed.
copy() {
	[[ -d $work ]] && rm -r "${work:?}"
	mkdir -p "$work/test"
	cp "$here"/*.ts "$here"/*.tsx "$here"/*.json "$here"/README.md "$work/"
	cp "$here"/test/*.ts "$work/test/"
	ln -s "$modules" "$work/node_modules"
}

case ${1:-unit} in
	unit) cd "$here" && exec "$node" --test --test-timeout=120000 "test/*.test.ts" ;;
	e2e)
		copy
		cd "$work" && GARDE_FOUS_DIR="$here" exec "$node" --import @earendil-works/pi-roam/v1/testing/register --test --test-timeout=120000 "test/*.e2e.ts"
		;;
	check)
		copy
		cd "$work" && tsc -p . && "$node" "$modules/@earendil-works/pi-roam/dist/pi-roam.js" plugin check .
		;;
	*) echo "usage: run.sh [unit|e2e|check]" >&2 && exit 64 ;;
esac
