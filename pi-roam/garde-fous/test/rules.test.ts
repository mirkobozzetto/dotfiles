// The deny and ask lists: every rule of the real settings.json has a call it catches, and near misses pass.
import assert from "node:assert/strict";
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { after, before, it } from "node:test";
import { matching, readRules } from "../rules.ts";
import { translate } from "../translate.ts";
import { type TestHome, testHome } from "./home.ts";

const rules = readRules(join(homedir(), ".claude/settings.json"));
const at = { cwd: "/tmp", home: homedir() };

let h: TestHome;
before(() => {
	h = testHome();
});
after(() => h.close());

function rule(list: readonly string[], name: string, args: Record<string, unknown>) {
	return matching(list, translate(name, args, at.cwd, at.home)!.call, at);
}
const bash = (command: string) => ({ command });

/** Calls a pattern can't spell by itself. */
const CAUGHT: Record<string, readonly [string, Record<string, unknown>][]> = {
	"Bash(rm -rf *)": [["bash", bash("rm -rf build")], ["bash", bash("cd x && rm -rf")]],
	"Bash(sudo *)": [["bash", bash("sudo -n true")]],
	"Bash(git push --force *)": [["bash", bash("git push --force origin x")], ["bash", bash("git push --force")]],
	"Bash(docker compose down:*)": [["bash", bash("docker compose down -v")], ["bash", bash("docker compose down")]],
};
/** What a rule names, read from the rule: this repository is public, the folders it protects are not named here. */
function caughtBy(own: string): readonly [string, Record<string, unknown>][] {
	const [, name, spec = ""] = /^(\w+)(?:\((.*)\))?$/.exec(own)!;
	if (name === "Bash") return [["bash", bash(spec.replace(/:\*$/, " x").replaceAll("*", "x"))]];
	const path = spec.replace(/^\/\//, "/").replace("**", "a.csv").replace("*", "-1.csv");
	if (name === "Read") return [["read", { path }], ["read", { path: path.toUpperCase() }]];
	return [["write", { path, content: "" }], ["edit", { path, edits: [] }]];
}
/** Tools of Claude Code that Pi has not. */
const ELSEWHERE = new Set(["Artifact", "ShareOnboardingGuide"]);

for (const list of [rules.deny, rules.ask])
	for (const own of list)
		it(`applies ${own}`, () => {
			if (ELSEWHERE.has(own)) return;
			for (const [name, args] of [...caughtBy(own), ...(CAUGHT[own] ?? [])]) assert.ok(rule([own], name, args), JSON.stringify(args));
		});

for (const command of [
	"ls -la",
	"git status",
	"npm test",
	"rm -f a.txt",
	"rm -rfoo",
	"git push --force-with-lease",
	"git reset --soft HEAD~1",
	"git commit -m 'no sudo, no rm -rf x'",
	"docker rmi x",
	"docker compose downgrade",
	"ddrescue x",
])
	it(`lets ${command} through`, () => {
		assert.equal(rule([...rules.deny, ...rules.ask], "bash", bash(command)), undefined);
	});

it("follows a link to a denied folder", () => {
	const secret = join(h.home, "secret");
	mkdirSync(secret);
	symlinkSync(secret, join(h.home, "link"));
	const call = translate("read", { path: "link/a.txt" }, h.home, h.home)!.call;
	assert.ok(matching([`Read(/${secret}/**)`], call, { cwd: h.home, home: h.home }));
});

it("matches an MCP tool by its server or its name", () => {
	const call = translate("mcp__exa__search", {}, at.cwd, at.home)!.call;
	for (const own of ["mcp__exa", "mcp__exa__*", "mcp__exa__search"]) assert.ok(matching([own], call, at), own);
	assert.equal(matching(["mcp__exa__other", "mcp__ex"], call, at), undefined);
});

it("throws on a settings file without its lists, or with a rule it can't read", () => {
	const path = join(h.home, "settings.json");
	for (const text of ["{", "{}", '{"permissions":{"deny":[]}}', '{"permissions":{"deny":["Bash(x"],"ask":[]}}']) {
		writeFileSync(path, text);
		assert.throws(() => readRules(path), Error, text);
	}
});
