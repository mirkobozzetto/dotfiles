// The GitHub account a guard asks as: the one of the folder the command acts in. `gh` and the remote are fakes that
// know a repository only as its own account, as GitHub does with a private one.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { accountFile, githubFolders } from "../account.ts";
import { judge, type Verdict } from "../judge.ts";
import { translate } from "../translate.ts";
import { type TestHome, testHome } from "./home.ts";

let h: TestHome;
let work: string;
let pass: string;

const GH = `#!/bin/bash
if [[ "$1 $2" == "auth token" ]]; then
	[[ "$*" == "auth token -h github.com -u worker" ]] && echo token-of-worker && exit
	echo "no oauth token found, secret-detail" >&2; exit 1
fi
case "$GH_TOKEN:$PWD/" in
	token-of-worker:*/clients/work/*|token-of-me:*/repo/*) ;;
	*) echo "Could not resolve to a Repository" >&2; exit 1 ;;
esac
case "$*" in *"pr view"*) echo "main 40" ;; *"pr checks"*) echo lint ;; *) exit 1 ;; esac
`;

const git = (...args: string[]) => {
	const { status, stderr } = spawnSync("git", args, { encoding: "utf8", env: { ...process.env, HOME: h.home } });
	if (status !== 0) throw new Error(stderr);
};

beforeEach(() => {
	h = testHome();
	work = join(h.home, "clients/work");
	pass = join(h.home, ".claude/.pr-merge-once");
	writeFileSync(join(h.home, "bin/gh"), GH);
	writeFileSync(
		join(h.home, "hop/office.gitconfig"),
		`[github]\n\tuser = worker\n[url "${h.home}/"]\n\tinsteadOf = "private:"\n`,
	);
	git("clone", "-q", "-b", "staging", join(h.home, "origin.git"), work);
	git("-C", work, "remote", "set-url", "origin", "private:origin.git");
	writeFileSync(join(h.home, "clients/.hop"), "office\n");
	writeFileSync(pass, "");
});
afterEach(() => h.close());

function bash(command: string, cwd = h.repo): Promise<Verdict> {
	const { call } = translate("bash", { command }, cwd, h.home)!;
	return judge(call, { ...h.place, cwd, env: { ...h.place.env, GH_TOKEN: "token-of-me", HOP_GH_ACCOUNT: "me" } });
}
function says(got: Verdict, why: RegExp) {
	assert.equal(got.kind, "deny", JSON.stringify(got));
	assert.match(got.kind === "deny" ? got.why : "", why);
	assert.doesNotMatch(JSON.stringify(got), /token-of|secret-detail/);
}

it("reads a pull request as the account of the call's folder", async () => {
	says(await bash("gh pr merge 40 --merge", work), /checks not green \(lint\)/);
});

it("reads it as the account of the folder the command moves to", async () => {
	says(await bash(`cd ${work} && gh pr merge 40 --merge`), /checks not green \(lint\)/);
});

it("keeps the account at hand where no .hop is", async () => {
	says(await bash("gh pr merge 40 --merge"), /checks not green \(lint\)/);
	says(await bash(`cd ${h.repo} && gh pr merge 40 --merge`, work), /checks not green \(lint\)/);
});

it("reaches the remote as that account too, and sees its staging branch", async () => {
	says(await bash("git push origin main", work), /Direct push to main refused/);
});

it("refuses, and keeps the pass, when the account can't be found", async () => {
	writeFileSync(join(h.home, "clients/.hop"), "nobody\n");
	says(await bash("gh pr merge 40 --merge", work), /compte GitHub « nobody » introuvable.*clients\/\.hop/);
	writeFileSync(join(h.home, "hop/nobody.gitconfig"), "[github]\n\tuser = stranger\n");
	says(await bash("git push origin main", work), /pas de jeton.*« nobody »/);
	assert.ok(existsSync(pass));
	assert.equal((await bash("git status", work)).kind, "pass");
});

it("refuses one command for two accounts", async () => {
	says(await bash(`gh pr merge 40 && cd ${work} && gh pr merge 41`), /plusieurs comptes GitHub/);
	writeFileSync(join(h.home, "clients/.hop"), "me\n");
	writeFileSync(join(h.home, "hop/me.gitconfig"), "[github]\n\tuser = worker\n");
	const got = await bash(`git push origin x && cd ${work} && git push origin x`);
	assert.doesNotMatch(JSON.stringify(got), /plusieurs comptes/);
});

it("finds the nearest .hop, from a worktree kept elsewhere too", () => {
	assert.equal(accountFile(join(work, "src/deep")), join(h.home, "clients/.hop"));
	const tree = join(h.home, "trees/fix");
	git("-C", work, "worktree", "add", "-q", tree);
	assert.equal(accountFile(join(tree, "src")), join(h.home, "clients/.hop"));
	mkdirSync(join(work, "src"));
	writeFileSync(join(work, "src/.hop"), "other\n");
	assert.equal(accountFile(join(work, "src/deep")), join(work, "src/.hop"));
	rmSync(join(h.home, "clients/.hop"));
	assert.equal(accountFile(work), undefined);
});

for (const [command, folders] of [
	["ls && git status && gh pr view 4", []],
	["gh pr merge 4", ["/at"]],
	["cd a && cd b && gh pr create", ["/at/a/b"]],
	["cd ~/x; gh api -X PUT repos/o/r/pulls/4/merge", ["/home/x"]],
	['D="$HOME/a b"; cd "$D" && npx eas build', ["/home/a b"]],
	["git -C /r push origin main; git push", ["/r", "/at"]],
	["bash -c 'cd /r && timeout 5 gh pr merge 4'", ["/r"]],
	["cd $(mktemp -d) && git push", ["/at"]],
	["git commit -m 'cd /r && git push'", []],
	["cat <<'E' > a.md\ncd /r && gh pr merge 4\nE", []],
] as const)
	it(`${JSON.stringify(command)} asks GitHub from ${folders.join(", ") || "nowhere"}`, () =>
		assert.deepEqual(githubFolders(command, { cwd: "/at", home: "/home" }), folders));
