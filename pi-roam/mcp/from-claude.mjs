// Starts a stdio MCP server as ~/.claude.json declares it, so Claude Code stays the only place with its key.
// Usage: from-claude.mjs <name> [--git-only]
// --git-only: outside a Git repository, or when the repository is the home folder, serve no tool instead.
import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { createInterface } from "node:readline";

const [name, flag] = process.argv.slice(2);

if (flag === "--git-only" && !inRepository()) serveNothing();
else start();

function start() {
  let servers;
  try {
    servers = JSON.parse(readFileSync(join(homedir(), ".claude.json"), "utf8")).mcpServers;
  } catch {
    // Not the error's message: a parse error quotes the file.
    fail("~/.claude.json can't be read");
  }
  const entry = servers?.[name];
  if (typeof entry?.command !== "string") fail(`~/.claude.json has no MCP server "${name}" with a command`);
  // Pi may start without the shell's PATH: this Node's folder serves the servers written for Node.
  const path = [process.env.PATH, dirname(process.execPath)].filter(Boolean).join(delimiter);
  const env = { ...process.env, PATH: path, ...entry.env };
  // Replaces this process, so Pi's signals and pipes reach the server itself; env finds the command in PATH.
  process.execve("/usr/bin/env", ["env", entry.command, ...(entry.args ?? [])], env);
}

function fail(reason) {
  console.error(reason);
  process.exit(1);
}

function inRepository() {
  const git = spawnSync("/usr/bin/git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" });
  const root = git.status === 0 ? git.stdout.trim() : "";
  return root !== "" && root !== "/" && root !== realpathSync(homedir());
}

// An empty server rather than an exit: Pi would start the program again every minute.
function serveNothing() {
  createInterface({ input: process.stdin }).on("line", (line) => {
    const { id, method, params } = JSON.parse(line);
    if (id === undefined || method === undefined) return;
    const results = {
      initialize: {
        protocolVersion: params?.protocolVersion,
        capabilities: { tools: {} },
        serverInfo: { name, version: "1" },
        instructions: "Off here: this server only runs inside a Git repository.",
      },
      "tools/list": { tools: [] },
      ping: {},
    };
    const result = results[method];
    const answer = result ? { result } : { error: { code: -32601, message: `Method not found: ${method}` } };
    console.log(JSON.stringify({ jsonrpc: "2.0", id, ...answer }));
  });
}
