import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const LAUNCHER = fileURLToPath(new URL("./from-claude.mjs", import.meta.url));
const SECRET = "secret-value";
const PRINT = "console.log(JSON.stringify([process.env.TOKEN, process.argv.slice(1), process.cwd()]))";
const REQUESTS = [
  { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } },
  { jsonrpc: "2.0", method: "notifications/initialized" },
  { jsonrpc: "2.0", id: 2, method: "tools/list" },
  { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "grep" } },
];
let home;
let repo;
let plain;

before(() => {
  home = realpathSync(mkdtempSync(join(tmpdir(), "from-claude-")));
  repo = join(home, "repo", "deep");
  plain = join(home, "plain");
  mkdirSync(repo, { recursive: true });
  mkdirSync(plain);
  execFileSync("git", ["init", "-q", join(home, "repo")]);
  const print = { command: "node", args: ["-e", PRINT, "one", "two words"], env: { TOKEN: SECRET } };
  const servers = { print, remote: { type: "http", url: "https://example.com", headers: { a: SECRET } } };
  writeFileSync(join(home, ".claude.json"), JSON.stringify({ mcpServers: servers }));
});

after(() => rmSync(home, { recursive: true }));

function launch(args, cwd, userHome = home) {
  const input = REQUESTS.map((request) => `${JSON.stringify(request)}\n`).join("");
  return spawnSync(process.execPath, [LAUNCHER, ...args], {
    cwd,
    input,
    encoding: "utf8",
    env: { HOME: userHome, PATH: "/usr/bin:/bin" },
  });
}

function assertOff({ status, stdout }) {
  assert.equal(status, 0);
  const [initialized, listed, called] = stdout.trim().split("\n").map((line) => JSON.parse(line));
  assert.equal(initialized.result.protocolVersion, "2025-06-18");
  assert.deepEqual(listed, { jsonrpc: "2.0", id: 2, result: { tools: [] } });
  assert.equal(called.error.code, -32601);
}

test("runs the entry's command with its arguments and environment, in the same folder", () => {
  const { stdout } = launch(["print"], plain);
  assert.deepEqual(JSON.parse(stdout), [SECRET, ["one", "two words"], plain]);
});

for (const name of ["absent", "remote"]) {
  test(`fails in one line, without values, for the entry "${name}"`, () => {
    const { status, stdout, stderr } = launch([name], plain);
    assert.equal(status, 1);
    assert.equal(stdout, "");
    assert.match(stderr, new RegExp(`^[^\\n]*"${name}"[^\\n]*\\n$`));
    assert.ok(!stderr.includes(SECRET));
  });
}

test("fails in one line, without content, when the file is not JSON", () => {
  const broken = join(home, "broken");
  mkdirSync(broken);
  writeFileSync(join(broken, ".claude.json"), `{ ${SECRET}`);
  const { status, stderr } = launch(["print"], plain, broken);
  assert.equal(status, 1);
  assert.match(stderr, /^[^\n]+\n$/);
  assert.ok(!stderr.includes(SECRET));
});

test("--git-only runs the command inside a repository", () => {
  const { stdout } = launch(["print", "--git-only"], repo);
  assert.equal(JSON.parse(stdout)[2], repo);
});

test("--git-only offers no tool outside a repository", () => {
  assertOff(launch(["print", "--git-only"], plain));
});

test("--git-only offers no tool when the repository is the home folder", () => {
  assertOff(launch(["print", "--git-only"], repo, join(home, "repo")));
});
