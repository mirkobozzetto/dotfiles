// The verdict on a call given as text, through the real scripts. No command here is ever run.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { after, before, it } from "node:test";
import { askAboutScreens, askGuard, GUARDS, type Guard, readAnswer } from "../guards.ts";
import { judge, type Verdict } from "../judge.ts";
import { translate } from "../translate.ts";
import { type TestHome, testHome } from "./home.ts";

let h: TestHome;
before(() => {
	h = testHome();
});
after(() => h.close());

function verdict(name: string, args: Record<string, unknown>): Promise<Verdict> {
	const { call, cwd } = translate(name, args, h.repo, h.home)!;
	return judge(call, { ...h.place, cwd });
}
const bash = (command: string) => verdict("bash", { command });

function says(got: Verdict, kind: Verdict["kind"], why: RegExp) {
	assert.equal(got.kind, kind, JSON.stringify(got));
	assert.match(got.kind === "pass" ? "" : got.why, why);
}

/** The repository the Lovable guard watches, read from the guard: this one is public and does not name it. */
const PAGES = /const REPO = "([^"]+)"/.exec(readFileSync(join(homedir(), ".claude/hooks/lovable-prod-guard.cjs"), "utf8"))![1]!;

const REFUSED: readonly [guard: string, command: string, why: RegExp][] = [
	["official-db-guard", "bq query 'select 1'", /base officielle/],
	["official-db-guard", "psql postgres://u@db.supabase.co/x", /base officielle/],
	["official-db-guard", "npx supabase --version; supabase db push", /base officielle/],
	["secret-guard", "printenv", /secret hop/],
	["secret-guard", "echo $TEST_HOP_TOKEN", /secret hop/],
	["secret-guard", "cat ~/.config/hop/x.secrets", /secret hop/],
	["git-guardrail", "git push origin main", /Direct push to main refused/],
	["git-guardrail", "gh pr merge 40 --merge", /PR merge refused: no pass/],
	["lovable-prod-guard", `cd ${PAGES} && git push origin main`, /\.lovable\.app/],
	["lovable-prod-guard", `gh pr create -R x/${PAGES} --base main`, /\.lovable\.app/],
	["headless-chrome-keychain-guard", "/x/Chromium.app/Contents/MacOS/Chromium --headless", /--use-mock-keychain/],
	["rm-var-deny", 'rm -f "$DIR"/a', /variable that may be empty/],
	["command-validator", "rm -fr build", /rm -rf is forbidden/],
	["command-validator", "rm -r -f build", /rm -rf is forbidden/],
	["liste deny", "rm -rf build", /liste deny .* Bash\(rm -rf \*\)/],
	["liste deny", "sudo ls", /liste deny .* Bash\(sudo \*\)/],
	["liste deny", "git push --force origin x", /liste deny .* Bash\(git push --force \*\)/],
];
for (const [guard, command, why] of REFUSED)
	it(`${guard} refuses ${command}`, async () => says(await bash(command), "deny", why));

for (const [guard, command, why] of [
	["db-remote-guard", "DATABASE_URL=postgres://u@ep-x.neon.tech/db npx prisma db push", /Prisma write|base officielle/],
	["liste ask", "docker compose down -v", /Liste ask .* Bash\(docker compose down:\*\)/],
	["git-guardrail", "git commit -m x", /explicit user approval/],
	["command-validator", "fdisk /dev/x", /Potentially dangerous command: fdisk/],
] as const)
	it(`${guard} stops ${command} for a yes`, async () => {
		const got = await bash(command);
		assert.notEqual(got.kind, "pass");
		assert.match(got.kind === "pass" ? "" : got.why, why);
	});

it("db-remote-guard alone asks about a remote Prisma write", async () => {
	const guard = GUARDS.find(({ name }) => name === "db-remote-guard")!;
	const { call } = translate("bash", { command: "npx prisma migrate deploy" }, h.repo, h.home)!;
	assert.deepEqual((await askGuard(guard, call, h.place)).kind, "ask");
});

it("merge-gate-guard refuses a merge its repository's gate refuses", async () => {
	const guard = GUARDS.find(({ name }) => name === "merge-gate-guard")!;
	mkdirSync(join(h.repo, "scripts"), { recursive: true });
	writeFileSync(join(h.repo, "scripts/merge-gate.sh"), 'echo "GATE: FAIL"; exit 1\n');
	const { call } = translate("bash", { command: "gh pr merge 40 --merge" }, h.repo, h.home)!;
	const answer = await askGuard(guard, call, h.place);
	assert.equal(answer.kind, "deny");
	assert.match(answer.kind === "deny" ? answer.why : "", /merge-gate\.sh --verify 40 failed/);
	rmSync(join(h.repo, "scripts"), { recursive: true });
});

for (const command of ["ls -la", "git status", "npm test", "git diff | head", "rm -f a.txt", "psql postgres://u@localhost/x"])
	it(`lets ${command} through`, async () => assert.deepEqual(await bash(command), { kind: "pass", notes: [] }));

it("lets a commit through while the git guard is off, as Claude Code does", async () => {
	const off = join(h.home, ".claude/.git-guard-off");
	writeFileSync(off, "");
	assert.equal((await bash("git commit -m x")).kind, "pass");
	unlinkSync(off);
});

it("uses up a one-time pass once, and never for a command the deny list refuses", async () => {
	const pass = join(h.home, ".claude/.db-once");
	writeFileSync(pass, "");
	says(await bash("bq query x && sudo ls"), "deny", /liste deny/);
	assert.ok(existsSync(pass));
	assert.equal((await bash("bq ls")).kind, "pass");
	assert.ok(!existsSync(pass));
	says(await bash("bq ls"), "deny", /base officielle/);
});

it("checks what goes into a terminal, files and Lovable's tools", async () => {
	says(await verdict("pi__terminals__tools__open", { command: "bq ls" }), "deny", /base officielle/);
	says(await verdict("pi__terminals__tools__send", { window: 1, keys: ["C-u", "sudo", "Space", "ls", "Enter"] }), "deny", /sudo/);
	says(await verdict("read", { path: "~/.config/hop/x.secrets" }), "deny", /secret hop/);
	const launch = "/x/chrome-headless-shell --headless";
	says(await verdict("write", { path: "a.sh", content: launch }), "deny", /--use-mock-keychain/);
	says(await verdict("edit", { path: "a.sh", edits: [{ oldText: "a", newText: launch }] }), "deny", /--use-mock-keychain/);
	says(await verdict("mcp__lovable__query_database", {}), "deny", /base officielle/);
	const project_id = "390209ff-23b0-4c1e-9956-b6f73b445731";
	says(await verdict("mcp__Lovable_dev__deploy_project", { project_id }), "deny", /lovable\.app/);
	assert.equal((await verdict("mcp__lovable__deploy_project", { project_id: "x" })).kind, "pass");
	assert.equal((await verdict("read", { path: "README.md" })).kind, "pass");
	assert.equal((await verdict("write", { path: "a.txt", content: "x" })).kind, "pass");
});

it("leaves the tools no guard looks at alone", () => {
	// The plugin switch among them: a guard that refuses everything can still be turned off by an agent.
	for (const name of ["codemode", "pi__docs__tools__read", "pi__terminals__tools__capture", "pi__control__plugins__switch"])
		assert.equal(translate(name, {}, "/", "/"), undefined);
	assert.equal(translate("pi__terminals__tools__open", {}, "/", "/"), undefined);
	assert.equal(translate("pi__terminals__tools__send", { keys: ["C-c", "Enter"] }, "/", "/"), undefined);
});

it("refuses a call it can't read", () => {
	for (const [name, args] of [["bash", {}], ["edit", { path: "a", edits: "x" }], ["read", {}]] as const)
		assert.throws(() => translate(name, args, "/", "/"), /illisible/);
});

// A broken guard, one way after the other: each refuses, and says which guard and why.
const BROKEN: readonly [what: string, script: string | undefined, why: RegExp][] = [
	["is missing", undefined, /probe est en panne \(script absent/],
	["crashes", "console.error('boom'); process.exit(1)", /sortie 1 : boom/],
	["throws", "throw new Error('boom')", /probe est en panne \(sortie 1/],
	["is killed", "process.kill(process.pid, 'SIGKILL')", /sortie forcée/],
	["never answers", "setInterval(() => {}, 1000)", /pas de réponse en 0\.5 s/],
	["prints no JSON", "console.log('hello')", /réponse illisible/],
	["prints an unknown decision", `console.log('{"hookSpecificOutput":{"permissionDecision":"maybe"}}')`, /décision inconnue/],
	["rewrites the command", `console.log('{"hookSpecificOutput":{"updatedInput":{}}}')`, /réponse inconnue \(updatedInput\)/],
];
for (const [what, script, why] of BROKEN)
	it(`refuses when a guard ${what}`, async () => {
		const own = testHome({ linked: false });
		try {
			if (script !== undefined) writeFileSync(join(own.home, ".claude/hooks/probe.cjs"), script);
			const probe: Guard = {
				name: "probe",
				run: [".local/bin/node", ".claude/hooks/probe.cjs"],
				tools: /^Bash$/,
				timeoutMs: what === "never answers" ? 500 : 15_000,
			};
			const { call } = translate("bash", { command: "ls" }, own.repo, own.home)!;
			says(await judge(call, own.place, [probe]), "deny", why);
		} finally {
			own.close();
		}
	});

it("refuses when a shell guard misses jq, instead of reading an empty command", async () => {
	const guard = GUARDS.find(({ name }) => name === "db-remote-guard")!;
	assert.equal(
		readAnswer(guard, { code: 0, out: "{}", err: "line 6: jq: command not found\n" }).kind,
		"deny",
	);
});

it("refuses when node, or settings.json, is missing", async () => {
	const own = testHome();
	try {
		const { call } = translate("bash", { command: "ls" }, own.repo, own.home)!;
		unlinkSync(join(own.home, ".local/bin/node"));
		says(await judge(call, own.place), "deny", /official-db-guard est en panne .*ENOENT/);
		unlinkSync(join(own.home, ".claude/settings.json"));
		says(await judge(call, own.place), "deny", /règles de .* non appliquées/);
	} finally {
		own.close();
	}
});

it("works with the short PATH of an app started from the Dock", async () => {
	const { PATH: _path, ...env } = h.place.env;
	const { call } = translate("bash", { command: "git push origin main" }, h.repo, h.home)!;
	says(await judge(call, { ...h.place, env: { ...env, PATH: "/usr/bin:/bin" } }), "deny", /Direct push to main/);
});

it("stops with the call", async () => {
	const own = testHome({ linked: false });
	try {
		writeFileSync(join(own.home, ".claude/hooks/probe.cjs"), "setInterval(() => {}, 1000)");
		const probe: Guard = { name: "probe", run: [".local/bin/node", ".claude/hooks/probe.cjs"], tools: /./, timeoutMs: 15_000 };
		const { call } = translate("bash", { command: "ls" }, own.repo, own.home)!;
		await assert.rejects(judge(call, { ...own.place, signal: AbortSignal.timeout(300) }, [probe]));
	} finally {
		own.close();
	}
});

it("finds every script where it says it is", () => {
	for (const { name, run } of GUARDS) assert.ok(existsSync(join(homedir(), run[1])), name);
});

it("asks about a screen when Mirko's yes is all that is missing, for one merge of one commit", () => {
	const lock = (why: string) =>
		({ kind: "deny", why: `Fusion refusée : la PR 7 de gratiago-app change un écran (a.tsx, b.json et 3 autres) et ${why}. Montre à Mirko le nouvel écran.` }) as const;
	const merge = `gh pr merge 7 -R Gratiago/gratiago-app --merge --match-head-commit ${"0123456789".repeat(4)}`;
	const none = lock("aucun oui de Mirko n'est enregistré");
	const asked = askAboutScreens(none, merge);
	assert.equal(asked.kind, "ask");
	assert.match(asked.kind === "ask" ? asked.why : "", /^La PR 7 de gratiago-app change un écran .* Ces écrans te vont \?/);
	for (const command of ["gh pr merge 7 --merge", `${merge} && gh pr merge 8`, `${merge}; gh api -X PUT repos/a/b/pulls/8/merge`, merge.slice(0, -1)])
		assert.equal(askAboutScreens(none, command).kind, "deny");
	const others = [lock("a.tsx a changé depuis son oui"), lock("la PR 6 qu'elle contient n'a pas de oui enregistré"), { kind: "deny", why: "GATE: FAIL" }, { kind: "pass" }] as const;
	for (const other of others) assert.deepEqual(askAboutScreens(other, merge), other);
});
