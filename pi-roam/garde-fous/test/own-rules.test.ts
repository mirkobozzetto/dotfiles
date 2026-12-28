// One's own rules: which files hold where, what a rule stops, and who may change them.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { globSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { after, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { judge } from "../judge.ts";
import { globalFile } from "../own-rules.ts";
import { translate } from "../translate.ts";
import { type TestHome, testHome } from "./home.ts";

let h: TestHome;
let project: string;
const opened: TestHome[] = [];
beforeEach(() => {
	h = testHome();
	opened.push(h);
	project = join(h.home, "work/shop");
	mkdirSync(join(project, "api/src"), { recursive: true });
});
after(() => {
	for (const one of opened) one.close();
});

const rule = (pattern: string, more: object = {}) => ({ rule: pattern, why: `non : ${pattern}`, blocks: ["x"], passes: ["y"], ...more });
function put(path: string, rules: object | string) {
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, typeof rules === "string" ? rules : JSON.stringify(rules));
	return path;
}
const local = (rules: object | string) => put(join(project, ".pi/garde-fous.json"), rules);
/** No guard: only the lists are under test. */
const ask = (name: string, args: Record<string, unknown>, cwd = project) =>
	judge(translate(name, args, cwd, h.home)!.call, { ...h.place, cwd }, []);
const bash = async (command: string, cwd = project) => (await ask("bash", { command }, cwd)).kind;

it("lets everything through without a file", async () => {
	assert.equal(await bash("echo zeta"), "pass");
});

it("applies the global file everywhere, and says why and where", async () => {
	put(globalFile(h.home), { deny: [rule("Bash(echo zeta*)")] });
	const verdict = await ask("bash", { command: "echo zeta" }, h.home);
	assert.deepEqual(verdict, { kind: "deny", why: "Refusé : non : Bash(echo zeta*) (~/.config/pi/garde-fous.json)" });
	assert.equal(await bash("true && echo zeta"), "deny");
});

it("applies a project's file inside it only, on top of the global one", async () => {
	put(globalFile(h.home), { deny: [rule("Bash(echo zeta*)")] });
	local({ ask: [rule("Bash(echo yota*)")] });
	assert.equal(await bash("echo yota", join(project, "api/src")), "ask");
	assert.equal(await bash("echo zeta"), "deny");
	assert.equal(await bash("echo yota", h.home), "pass");
});

for (const command of [
	"cd ~/work/shop && echo yota",
	"cd ~/work && cd shop/api && echo yota",
	"git -C $HOME/work/shop status; echo yota",
	"cat ~/work/shop/a.txt; echo yota",
])
	it(`applies a project's file to a command that goes there: ${command}`, async () => {
		local({ deny: [rule("Bash(echo yota*)")] });
		assert.equal(await bash(command, h.home), "deny");
	});

it("holds a rule to its folder", async () => {
	local({ deny: [rule("Bash(echo yota*)", { in: "api" })] });
	assert.equal(await bash("echo yota"), "pass");
	assert.equal(await bash("echo yota", join(project, "api/src")), "deny");
	mkdirSync(join(project, "api-old"));
	assert.equal(await bash("echo yota", join(project, "api-old")), "pass");
});

it("matches a file of the project named from elsewhere, and an MCP tool by pattern", async () => {
	local({ deny: [rule("Edit(//**/shop/secret/**)"), rule("mcp__*wiki*__create*")] });
	assert.equal((await ask("write", { path: "~/work/shop/secret/a", content: "" }, h.home)).kind, "deny");
	assert.equal((await ask("mcp__team_wiki__createPage", {})).kind, "deny");
	assert.equal((await ask("mcp__team_wiki__getPage", {})).kind, "pass");
});

for (const [what, text] of [
	["not JSON", "{"],
	["a mistyped key", JSON.stringify({ denny: [] })],
	["a rule with no reason", JSON.stringify({ deny: [{ rule: "Bash(x)", blocks: ["x"], passes: ["y"] }] })],
	["a rule with no example", JSON.stringify({ deny: [{ rule: "Bash(x)", why: "z", blocks: [], passes: ["y"] }] })],
	["an attempt to allow", JSON.stringify({ allow: ["Bash(sudo *)"] })],
] as const)
	it(`refuses everything in the project while its file is broken (${what}), and can be repaired with a yes`, async () => {
		const path = local(text);
		assert.equal(await bash("echo hello"), "deny");
		assert.equal(await bash("echo hello", h.home), "pass");
		assert.equal((await ask("write", { path, content: "{}" })).kind, "ask");
	});

it("adds a rule without a question, asks before taking one away or changing it", async () => {
	const [one, two] = [rule("Bash(echo yota*)"), rule("Bash(echo zeta*)")];
	const path = local({ deny: [one] });
	const write = async (rules: object) => (await ask("write", { path, content: JSON.stringify(rules) })).kind;
	assert.equal(await write({ deny: [one, two] }), "pass");
	assert.equal(await write({ deny: [two] }), "ask");
	assert.equal(await write({ ask: [one] }), "ask");
	assert.equal(await write({ deny: [{ ...one, in: "api" }] }), "ask");
	const edit = { path, edits: [{ oldText: "echo yota*", newText: "echo yo*" }] };
	assert.equal((await ask("edit", edit)).kind, "ask");
});

for (const command of [
	"trash .pi/garde-fous.json",
	"echo '{}' > .pi/garde-fous.json",
	"echo '{}' >> \"$HOME/x/garde-fous.json\"",
	"cd .pi && sed -i '' 's/deny/ask/' garde-fous.json",
	"cat new | tee garde-fous.json",
	"python3 -c \"open('garde-fous.json', 'w')\"",
	"python3 - <<'E'\nopen('garde-fous.json', 'w')\nE",
])
	it(`asks before a command that writes the rules: ${command}`, async () => assert.equal(await bash(command), "ask"));

for (const command of [
	"cat .pi/garde-fous.json 2>&1",
	"git add -f .pi/garde-fous.json && git commit -m 'rules' -- .pi/garde-fous.json",
	"cd ~; echo \"- $(date +'%H h %M') · rules in .pi/garde-fous.json, tried.\" >> log.md; git commit -m 'log' -- log.md",
	"rm -f a.txt; echo 'see garde-fous.json'",
	"node ~/pi/garde-fous/check.ts . --try 'cat garde-fous.json'",
])
	it(`takes the rules file's name as text: ${command}`, async () => assert.equal(await bash(command), "pass"));

it("never lets a project undo Claude Code's list", async () => {
	local({ ask: [rule("Bash(sudo *)")] });
	assert.equal(await bash("sudo -n true"), "deny");
});

/** Every project of this Mac that has rules. */
const projects = globSync("code/*/.pi/garde-fous.json", { cwd: homedir() }).map((file) => dirname(dirname(file)));
for (const [at, folder] of ["", ...projects].entries())
	it(`keeps every real rule true to its examples (${at === 0 ? "global" : `project ${at}`})`, () => {
		const check = fileURLToPath(new URL("../check.ts", import.meta.url));
		const { status, stdout, stderr } = spawnSync(process.execPath, [check, join(homedir(), folder)], { encoding: "utf8" });
		assert.equal(status, 0, stdout + stderr);
	});
