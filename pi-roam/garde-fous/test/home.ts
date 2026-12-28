// A throwaway home for the tests: the real scripts and the real settings.json, linked, but none of the passes a person
// left in ~/.claude (`.pr-merge-once`, `.db-once`), which a script would use up. `gh` is a fake; nothing goes out.

import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Place } from "../guards.ts";

const TMP = fileURLToPath(new URL("./.tmp/", import.meta.url));

export type TestHome = {
	readonly home: string;
	/** A git repository whose origin has a `staging` branch. */
	readonly repo: string;
	readonly place: Place;
	close(): void;
};

/** `linked: false`: the hooks folder is an empty one of the test's own. */
export function testHome({ linked = true } = {}): TestHome {
	mkdirSync(TMP, { recursive: true });
	const home = mkdtempSync(join(TMP, "home-"));
	const real = homedir();
	for (const folder of [".claude/scripts", ".local/bin", ".bun/bin", "bin", "hop"]) mkdirSync(join(home, folder), { recursive: true });
	symlinkSync(join(real, ".local/bin/node"), join(home, ".local/bin/node"));
	symlinkSync(join(real, ".bun/bin/bun"), join(home, ".bun/bin/bun"));
	symlinkSync(join(real, ".claude/settings.json"), join(home, ".claude/settings.json"));
	if (linked) symlinkSync(join(real, ".claude/hooks"), join(home, ".claude/hooks"));
	else mkdirSync(join(home, ".claude/hooks"));
	// Copied, not linked: it logs beside itself.
	cpSync(join(real, ".claude/scripts/command-validator/src"), join(home, ".claude/scripts/command-validator/src"), {
		recursive: true,
	});
	writeFileSync(join(home, "hop/test.gitconfig"), "[env]\n\tvar = TEST_HOP_TOKEN\n");

	const gh = join(home, "bin/gh");
	writeFileSync(gh, '#!/bin/bash\ncase "$*" in *"pr view"*) echo "main 40" ;; *) echo "HTTP 502" >&2; exit 1 ;; esac\n');
	chmodSync(gh, 0o755);

	const repo = join(home, "repo");
	const git = (...args: string[]) => {
		const { status, stderr } = spawnSync("git", args, { encoding: "utf8", env: { ...process.env, HOME: home } });
		if (status !== 0) throw new Error(stderr);
	};
	git("init", "-q", "--bare", join(home, "origin.git"));
	git("init", "-q", "-b", "main", repo);
	git("-C", repo, "remote", "add", "origin", join(home, "origin.git"));
	git("-C", repo, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "-m", "start");
	git("-C", repo, "push", "-q", "origin", "main:staging");

	const env = { ...process.env, PATH: `${join(home, "bin")}:${process.env.PATH}`, GUARD_GH: gh, HOP_PROFILES: join(home, "hop") };
	return {
		home,
		repo,
		place: { home, cwd: repo, session: "test", env },
		close: () => rmSync(home, { recursive: true }),
	};
}
