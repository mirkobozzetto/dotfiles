// Made-up sessions in a temporary home: nothing real is read or stored here.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { clip, mask, terms } from "../scripts/sessions.mjs";

const SCRIPT = fileURLToPath(new URL("../scripts/sessions.mjs", import.meta.url));
const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "sessions-test-")));
after(() => fs.rmSync(home, { recursive: true }));

// Built from pieces, so no scanner mistakes this file for a leak.
const KEY = ["sk", "ant", "Ab3dEf6hIj9kLm2nOp5q"].join("-");
const id = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const ago = (hours) => new Date(Date.now() - hours * 3_600_000).toISOString();
const put = (file, text, mode) => {
  fs.mkdirSync(path.dirname(path.join(home, file)), { recursive: true });
  fs.writeFileSync(path.join(home, file), text, { mode });
};

const shop = path.join(home, "code/shop");
const person = (text, at, cwd) => ({ type: "user", origin: { kind: "human" }, message: { role: "user", content: text }, timestamp: at, cwd, gitBranch: "feat/cart" });
const agent = (text, at, cwd, more = []) => ({ type: "assistant", message: { role: "assistant", content: [{ type: "text", text }, ...more] }, timestamp: at, cwd, gitBranch: "feat/cart" });
const title = (customTitle) => ({ type: "custom-title", customTitle });
const session = (n, lines) => put(`.claude/projects/p${n}/${id(n)}.jsonl`, lines.map((l) => JSON.stringify(l)).join("\n") + "\n");

session(1, [
  person("Build the cart page", ago(30), shop),
  agent("Started.", ago(29), shop),
  { type: "user", isCompactSummary: true, message: { content: "Summary:\n1. Primary Request and Intent:\n   A cart page.\n3. Files and Code Sections:\n   LONG CODE\n7. Pending Tasks:\n   - totals\n8. Current Work:\n   Rounding.\n9. Optional Next Step:\n   Test the totals.\n" }, timestamp: ago(20), cwd: shop },
  person(`Use this key ${KEY} for the totals`, ago(3), shop),
  { type: "user", toolUseResult: {}, message: { content: [{ type: "tool_result", content: "TOOL NOISE" }] }, timestamp: ago(2.5), cwd: shop },
  agent("Totals are rounded. Left: the tax line.", ago(2), shop, [{ type: "tool_use", name: "Edit", input: { file_path: `${shop}/src/cart.ts` } }]),
  title("SHOP main"),
  agent("No response requested.", ago(0), shop),
]);
session(2, [person("Draft the survey intro", ago(50), shop), agent("Survey intro drafted.", ago(49), shop), title("SHOP survey-intro")]);
session(3, [person("Survey colours", ago(60), shop), agent("Survey colours picked.", ago(59), shop), title("SHOP survey-colours")]);
session(4, [title("SHOP docs"), { type: "derived-from", sessions: [{ id: id(3), via: "clear" }] }]);
fs.symlinkSync(path.join(home, ".claude"), path.join(home, ".claude-work"));
// This very process stands for a running Claude: its pid is alive.
put(`.claude/sessions/${process.pid}.json`, JSON.stringify({ pid: process.pid, sessionId: id(1), cwd: shop, name: "SHOP main", status: "busy" }));
const dead = spawnSync("true").pid;
put(`.claude/sessions/${dead}.json`, JSON.stringify({ pid: dead, sessionId: id(2), cwd: shop, name: "gone", status: "idle" }));
put(".claude/history.jsonl", JSON.stringify({ display: "make the invoice blue", timestamp: Date.now() - 5e6, sessionId: id(2) }) + "\n");
put("code/shop/.claude/trace.md", `### save ${ago(2.2)} | branch feat/cart | status: open\n- done: totals\n- left: tax line\n- next: write the tax test\n- [chat] x\n`);
put("hc", `#!/bin/sh
[ "$1" = get ] && echo '{"foreground":{"pid":${process.pid},"argv":["claude"]}}' && exit
echo '{"terminals":[{"address":"t1","agent":"claude","state":"live","status":"working","where":"SHOP / shop principal","cwd":"${shop}"},{"address":"t2","agent":"zsh","state":"live"}],"machines":[{"name":"box","state":"unreachable","why":"timeout"}]}'
`, 0o755);

const run = (...args) => execFileSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8", env: { ...process.env, SESSIONS_HOME: home, SESSIONS_HC: path.join(home, "hc") } });

test("masks keys and keeps ordinary text", () => {
  const jwt = ["eyJhbGciOiJIUzI1NiJ9", "eyJzdWIiOiIxMjM0NTY3ODkwIn0", "abcDEF123"].join(".");
  for (const secret of [KEY, jwt, "hunter2hunter2", "Zx9Qw8Er7Ty6Ui5Op4As3Df2Gh1"]) {
    const text = `PASSWORD=${secret} and Authorization: Bearer ${secret} and postgres://bob:${secret}@db`;
    assert.ok(!mask(text).includes(secret), secret);
  }
  assert.ok(!mask(`le mot de passe est ${"x7Kp"}92bQ`).includes("x7Kp92bQ"));
  const plain = "The password is required, see feat/some-long-branch-name-for-the-cart-page, 11111111-0000-4000-8000-000000000000";
  assert.equal(mask(plain), plain);
  assert.ok(!clip(`${"a ".repeat(20)}${KEY}`, 50).includes("sk-"), "a key cut by the limit is masked first");
});

test("list: one line per session, tab name, state, what is missing", () => {
  const out = run("list");
  assert.equal(out.split("11111111").length, 2, "linked accounts are counted once");
  assert.match(out, /SHOP \/ shop principal \("SHOP main"\) \| open, busy .*feat\/cart.*t1/);
  assert.match(out, /Totals are rounded/);
  assert.match(out, /survey-intro \| closed/, "a dead pid is not an open session");
  assert.doesNotMatch(out, /No response requested|TOOL NOISE/);
  assert.match(out, /not reachable.*box/);
  assert.match(out, /1 plain shell/);
});

test("find: free words, ordinary words ignored, content counts", () => {
  assert.deepEqual(terms("Reprends la session principale"), ["principal"]);
  assert.match(run("find", "reprends la session principale"), /^CLEAR MATCH.*\n- SHOP \/ shop principal/);
  assert.match(run("find", "the survey one"), /^SEVERAL CANDIDATES \(2\)/);
  assert.match(run("find", "invoice"), /^CLEAR MATCH.*\n- SHOP survey-intro/);
  assert.match(run("find", "zebra"), /^Nothing found/);
});

test("show: what is needed to continue, never the whole file", () => {
  const out = run("show", "t1");
  assert.match(out, /STILL OPEN.*working right now/);
  assert.match(out, /LAST TRACE SAVE .* open \| written during this session/);
  assert.match(out, /next: write the tax test/);
  assert.match(out, /FIRST REQUEST\nBuild the cart page/);
  assert.match(out, /7\. Pending Tasks:\s+- totals/);
  assert.match(out, /- src\/cart\.ts/);
  assert.match(out, /person: Use this key \[masked\] for the totals\nagent: Totals are rounded/);
  assert.doesNotMatch(out, /LONG CODE|TOOL NOISE/);
  assert.match(run("show", id(4)), /Follows session 33333333: nothing was said here since/);
  assert.match(run("show", "nope"), /^0 sessions/);
});

test("changes nothing in the home it reads", () => {
  const snapshot = () =>
    fs.readdirSync(home, { recursive: true }).map((f) => [f, fs.lstatSync(path.join(home, f)).mtimeMs, fs.lstatSync(path.join(home, f)).size]);
  const before = snapshot();
  run("list"), run("find", "survey"), run("show", "11111111");
  assert.deepEqual(snapshot(), before);
});
