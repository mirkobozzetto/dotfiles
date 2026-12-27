// Stdio MCP server for Pi Roam: relays to Exa with the API key kept in the macOS keychain.
import { execFileSync } from "node:child_process";
import { userInfo } from "node:os";
import { createInterface } from "node:readline";
import { createRelay } from "./relay.mjs";

const TOOLS = [
  "web_search_exa",
  "web_search_advanced_exa",
  "web_fetch_exa",
  "crawling_exa",
  "get_code_context_exa",
];

function readKey() {
  const query = ["find-generic-password", "-a", userInfo().username, "-s", "pi-exa-api-key", "-w"];
  try {
    return execFileSync("/usr/bin/security", query, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 10_000,
    }).trim();
  } catch {
    return "";
  }
}

const key = readKey();
if (key === "") {
  console.error('No Exa key: the keychain item "pi-exa-api-key" is missing or locked.');
  process.exit(1);
}

const relay = createRelay({
  url: `https://mcp.exa.ai/mcp?tools=${TOOLS.join(",")}`,
  key,
  write: (line) => process.stdout.write(`${line}\n`),
});
createInterface({ input: process.stdin }).on("line", (line) => {
  if (line.trim() !== "") void relay(line);
});
