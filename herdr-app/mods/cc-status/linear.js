import { exec, appHome, readTextFile } from "herdr";

// Linear is read with the read-only API key the linear mod uses; without one it goes through the claude.ai
// connector in a headless claude run, slow and a little costly. Either way on settings' schedule
// (linear.everyMin, linear.hours), or when asked (cc.linear.request).
export const LINEAR_TIMEOUT = 240_000;
export const LINEAR_READ = ["ToolSearch", "mcp__claude_ai_Linear__list_issues", "mcp__claude_ai_Linear__get_issue", "mcp__claude_ai_Linear__list_teams", "mcp__claude_ai_Linear__get_user", "mcp__claude_ai_Linear__whoami"];
export const LINEAR_WRITE = ["ToolSearch", "mcp__claude_ai_Linear__get_issue", "mcp__claude_ai_Linear__list_issue_statuses", "mcp__claude_ai_Linear__save_issue"];
export const LINEAR_SCHEMA = JSON.stringify({
  type: "object", required: ["issues", "error", "connected"],
  properties: {
    error: { type: "string" }, connected: { type: "boolean" },
    issues: { type: "array", items: { type: "object", required: ["identifier", "title", "state", "stateType", "url"], properties: {
      identifier: { type: "string" }, title: { type: "string" }, state: { type: "string" }, stateType: { type: "string" },
      priority: { type: "number" }, url: { type: "string" }, branchName: { type: "string" }, description: { type: "string" },
      cycle: { type: "string" }, project: { type: "string" } } } },
  },
});
export const LINEAR_PROMPT = `List every Linear issue assigned to me that is not completed or canceled. Load the Linear tools with ToolSearch first.
For each issue: identifier, title, state name, state type (backlog, unstarted, started or triage), priority number (0 none, 1 urgent, 2 high, 3 medium, 4 low), url, gitBranchName as branchName, the first 600 characters of the description, cycle name, project name.
Read only: never create, change or comment on anything.
connected: false when no Linear tools are available or they say I need to sign in; then return an empty list.
If the Linear tools are there but keep failing, return an empty list and one short reason in error; otherwise error is "".`;

const LINEAR_API = "https://api.linear.app/graphql";
const LINEAR_QUERY = `query { viewer { assignedIssues(first: 100, orderBy: updatedAt, filter: { state: { type: { nin: ["completed", "canceled"] } } }) {
  nodes { identifier title url branchName priority description state { name type } cycle { name number } project { name } } } } }`;

// LINEAR_API_KEY from the environment, else hop's keychain entry for custom.json's hop_account, as the
// linear mod does. The key stays in memory: never logged, published or written to a file.
export async function linearKey() {
  let account = "";
  try { account = JSON.parse(await readTextFile(`${appHome()}/custom.json`) ?? "{}").hop_account ?? ""; } catch { /* no account */ }
  const script = 'printf %s "${LINEAR_API_KEY:-$(security find-generic-password -a "$USER" -s "$1" -w 2>/dev/null)}"';
  const r = await exec("sh", ["-c", script, "sh", `hop:${account}:LINEAR_API_KEY`]).catch(() => null);
  return r?.code === 0 && r.stdout.trim() ? r.stdout.trim() : null;
}

// Same fields as LINEAR_SCHEMA, so the panels reading cc.linear see no difference.
export async function linearIssues(key) {
  const r = await fetch(LINEAR_API, { method: "POST", headers: { "Content-Type": "application/json", Authorization: key }, body: JSON.stringify({ query: LINEAR_QUERY }) });
  const body = await r.json().catch(() => ({}));
  const message = body?.errors?.[0]?.message;
  if (r.status === 401 || /authenticat/i.test(message ?? "")) throw new Error("Invalid Linear API key");
  if (!r.ok || message) throw new Error(message ?? `Linear answered ${r.status}`);
  return (body?.data?.viewer?.assignedIssues?.nodes ?? []).map((n) => ({
    identifier: n.identifier, title: n.title, state: n.state?.name ?? "", stateType: n.state?.type ?? "",
    priority: n.priority ?? 0, url: n.url, branchName: n.branchName ?? "", description: (n.description ?? "").slice(0, 600),
    cycle: n.cycle ? n.cycle.name || `Cycle ${n.cycle.number}` : "", project: n.project?.name ?? "",
  }));
}

