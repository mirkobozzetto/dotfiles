#!/usr/bin/env node
// Read-only view of Claude Code sessions and the Herdr tabs they run in.
//   sessions.mjs list [--days 7] [--all]   open tabs, then recently closed sessions
//   sessions.mjs find <words>              best matches by name, title, folder, content
//   sessions.mjs show <id | t7>            what is needed to continue one session
// Prints short text only. Anything that looks like a secret is masked.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";

const HOME = process.env.SESSIONS_HOME || os.homedir();
const HC = process.env.SESSIONS_HC || "hc";
const DAY = 86_400_000;
const KB = 1024;
const SHOW_LIMIT = 11_000;

// ---------- text ----------

const SECRETS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\beyJ[\w-]{8,}\.[\w-]+(?:\.[\w-]+)?/g,
  /\b(?:sk|pk|rk|whsec)[-_][\w-]{12,}/g,
  /\b(?:gh[opusr]|github_pat|glpat|npm|hf|lin_api|lin_oauth|tskey|dop_v1|shpat|xox[a-z]|xapp|sntry[su]?|fc|re|dp\.\w+)[-_][\w-]{10,}/g,
  /\b(?:AKIA|ASIA)[A-Z0-9]{12,}/g,
  /\bAIza[\w-]{20,}/g,
  /\bya29\.[\w-]+/g,
];
// Keeps the label, masks the value.
const LABELLED = [
  /\b(bearer|basic)(\s+)[\w.~+/=-]{8,}/gi,
  /(\/\/[^\s/:@]*)(:)[^\s/@]+(?=@)/g,
  /((?:pass(?:word|wd|phrase)|[_-]pass|pwd|mot de passe|mdp|secret|token|api[ _-]?key|access[ _-]?key|private[ _-]?key|client[ _-]?secret|credential|cookie|clé(?: api)?)[\w-]*["'`]?)(\s*[:=]\s*["'`]?)[^\s"'`,;<>]{6,}/gi,
  // "the password is x7Kp..." only when the value has a digit: prose stays readable.
  /((?:password|mot de passe|mdp|secret|token|key|clé|code))(\s+(?:is|est)\s+["'`]?)(?=[^\s"'`]*\d)[^\s"'`,;<>]{6,}/gi,
];
// Long, mixed, random-looking runs. Plain slugs, UUIDs and git hashes stay.
const RANDOM = /[A-Za-z0-9_+=-]{28,}/g;

export function mask(text) {
  let out = String(text ?? "");
  for (const re of SECRETS) out = out.replace(re, "[masked]");
  for (const re of LABELLED) out = out.replace(re, "$1$2[masked]");
  return out.replace(RANDOM, (run) => {
    if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(run)) return run;
    const mixed = /[a-z]/.test(run) && /[A-Z]/.test(run) && /\d/.test(run);
    const hex = /^[0-9a-f]+$/i.test(run) && run.length !== 40;
    return mixed || hex ? "[masked]" : run;
  });
}

// Mask first, cut after: a cut key would no longer look like one.
export function clip(text, max, { oneLine = true } = {}) {
  let out = mask(text).replace(/<\/?[a-z_-]+(?: [^<>]*)?>/gi, " ");
  out = oneLine ? out.replace(/\*\*/g, "").replace(/\s+/g, " ").trim() : out.replace(/\n{2,}/g, "\n").trim();
  return out.length > max ? `${out.slice(0, max - 3).trimEnd()}...` : out;
}

const fold = (s) => String(s ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const tilde = (p) => (p && p.startsWith(HOME) ? `~${p.slice(HOME.length)}` : p || "?");

const STOP = new Set(
  ("reprends reprendre reprenons continue continuer continuons resume pick back session sessions onglet onglets tab tabs " +
    "conversation claude herdr celle celui cette the that this one with about from where which was were sur dans pour avec " +
    "les des une est qui que quoi mon mes notre nos my our and please stp hier yesterday last derniere dernier").split(" "),
);

export function terms(query) {
  const words = fold(query).split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w));
  return [...new Set(words.map((w) => (w.length > 5 ? w.replace(/(es|s|e)$/, "") : w)))].filter((w) => w.length > 2 || /\d/.test(w));
}

// ---------- files ----------

function readRange(file, start, end) {
  const fd = fs.openSync(file, "r");
  try {
    const buf = Buffer.alloc(Math.max(0, end - start));
    return buf.subarray(0, fs.readSync(fd, buf, 0, buf.length, start));
  } finally {
    fs.closeSync(fd);
  }
}

// Parses only the lines holding one of the markers, in file order.
function records(buf, markers) {
  const starts = new Set();
  for (const marker of markers) {
    for (let at = buf.indexOf(marker); at !== -1; ) {
      starts.add(buf.lastIndexOf(10, at) + 1);
      const end = buf.indexOf(10, at);
      at = end === -1 ? -1 : buf.indexOf(marker, end);
    }
  }
  const out = [];
  for (const start of [...starts].sort((a, b) => a - b)) {
    const end = buf.indexOf(10, start);
    try {
      out.push(JSON.parse(buf.toString("utf8", start, end === -1 ? buf.length : end)));
    } catch {} // a line cut by the range, or still being written
  }
  return out;
}

// One entry per session id, even when several accounts link to one folder.
function transcripts() {
  const roots = new Set();
  for (const name of fs.readdirSync(HOME)) {
    if (name !== ".claude" && !name.startsWith(".claude-")) continue;
    try {
      roots.add(fs.realpathSync(path.join(HOME, name, "projects")));
    } catch {}
  }
  const found = new Map();
  for (const root of roots) {
    for (const dir of fs.readdirSync(root, { withFileTypes: true })) {
      if (!dir.isDirectory()) continue;
      for (const name of fs.readdirSync(path.join(root, dir.name))) {
        if (!name.endsWith(".jsonl")) continue;
        const file = path.join(root, dir.name, name);
        const { mtimeMs, size } = fs.statSync(file);
        const id = name.slice(0, -6);
        if (size && !(found.get(id)?.mtimeMs >= mtimeMs)) found.set(id, { id, file, mtimeMs, size });
      }
    }
  }
  return found;
}

function textOf(message) {
  const content = message?.content;
  if (typeof content === "string") return content;
  return (content || []).filter((b) => b.type === "text").map((b) => b.text).join("\n");
}

// What a person, or another session, typed. Not tool results, hooks or commands.
function promptOf(r) {
  if (r.type !== "user" || r.isSidechain || r.isCompactSummary || r.toolUseResult) return null;
  const from = r.origin?.kind;
  if (from ? from !== "human" && from !== "peer" : r.isMeta) return null;
  const text = textOf(r.message).trim();
  if (!text || /^<(command-|local-command|system-reminder|task-notification)|^\[Request interrupted/.test(text)) return null;
  return { who: from === "peer" || /^<hc from=/.test(text) ? "other session" : "person", text };
}

const TALK = ['"type":"user"', '"type":"assistant"'];
const META = ['"type":"custom-title"', '"type":"agent-name"', '"type":"ai-title"', '"subtype":"away_summary"', '"type":"pr-link"', '"type":"derived-from"'];

// Reads the end of a transcript, wider until it holds the last answer.
function tail(session, { want = 1, most = 4096 * KB, first = 96 * KB } = {}) {
  let info;
  for (let span = first; ; span *= 6) {
    const start = Math.max(0, session.size - span);
    info = { talk: [], prs: new Set() };
    let prompts = 0;
    for (const r of records(readRange(session.file, start, session.size), [...META, ...TALK])) {
      if (r.type === "custom-title") info.name = r.customTitle;
      else if (r.type === "agent-name") info.name ??= r.agentName;
      else if (r.type === "ai-title") info.title = r.aiTitle;
      else if (r.type === "pr-link") info.prs.add(r.prUrl);
      else if (r.type === "derived-from") info.follows = r.sessions?.[0]?.id;
      else if (r.subtype === "away_summary") info.recap = { text: r.content, at: Date.parse(r.timestamp) };
      else if (r.type === "user" || r.type === "assistant") {
        if (r.isSidechain) continue;
        info.cwd = r.cwd || info.cwd;
        info.branch = r.gitBranch || info.branch;
        info.headless = r.entrypoint?.startsWith("sdk") ?? info.headless;
        const prompt = promptOf(r);
        const text = r.type === "assistant" ? textOf(r.message).trim() : "";
        // Reopening a session writes this filler: it is not activity.
        if (text === "No response requested." || (!prompt && r.type === "user")) continue;
        info.at = Date.parse(r.timestamp);
        if (prompt) prompts++;
        if (prompt || text) info.talk.push(prompt ? { ...prompt, at: info.at } : { who: "agent", text, at: info.at });
      }
    }
    const answered = info.talk.some((t) => t.who === "agent");
    if ((prompts >= want && answered) || start === 0 || span >= most) break;
  }
  return Object.assign(session, info, { at: info.at || session.at || session.mtimeMs });
}

// Where it stands, in one line: Claude's own recap when nothing came after it.
function standing(s) {
  if (s.before) return `cleared, nothing said since. Before (${s.before.id.slice(0, 8)}): ${standing(s.before)}`;
  const lastPrompt = s.talk.findLast((t) => t.who !== "agent");
  const answer = s.talk.findLast((t) => t.who === "agent");
  if (s.recap && !(lastPrompt?.at > s.recap.at)) return clip(s.recap.text.replace(/\((?:disable|turn off) recaps[^)]*\)/, ""), 230);
  const state = answer?.text.match(/^.*\b(?:État|Status|State) ?:.*$/m)?.[0];
  if (state) return clip(state, 230);
  if (answer && !(lastPrompt?.at > answer.at)) return clip(answer.text, 230);
  return lastPrompt ? `asked, no answer yet: ${clip(lastPrompt.text, 200)}` : "no exchange found";
}

// ---------- what is open ----------

const run = (cmd, args, cwd) =>
  new Promise((resolve) => {
    const env = { ...process.env, GIT_OPTIONAL_LOCKS: "0" };
    execFile(cmd, args, { cwd, env, timeout: 5000, maxBuffer: 16 * KB * KB }, (err, out) => resolve(err ? null : out));
  });

// Claude Code keeps one <pid>.json per running session.
async function running() {
  const files = new Set();
  for (const name of fs.readdirSync(HOME)) {
    if (name !== ".claude" && !name.startsWith(".claude-")) continue;
    try {
      const dir = fs.realpathSync(path.join(HOME, name, "sessions"));
      for (const f of fs.readdirSync(dir)) if (/^\d+\.json$/.test(f)) files.add(path.join(dir, f));
    } catch {}
  }
  const entries = [];
  for (const file of files) {
    try {
      entries.push(JSON.parse(fs.readFileSync(file, "utf8")));
    } catch {}
  }
  if (!entries.length) return entries;
  // A file outlives a crash and its pid may be reused: ask what runs there.
  const ps = await run("ps", ["-o", "pid=,comm=", "-p", entries.map((e) => e.pid).join(",")]);
  const alive = new Map((ps || "").trim().split("\n").map((l) => l.trim().split(/\s+(.*)/)).map(([pid, comm]) => [Number(pid), comm || ""]));
  return entries.filter((e) => /claude|node|bun/.test(alive.get(e.pid) || ""));
}

async function herdr() {
  const raw = await run(HC, ["ls", "--json"]);
  if (!raw) return { tabs: [], shells: 0, notes: ["Herdr did not answer: tab names are missing, sessions still open are listed from Claude Code itself."] };
  const { terminals = [], machines = [] } = JSON.parse(raw);
  const agents = terminals.filter((t) => t.state === "live" && t.status);
  const tabs = await Promise.all(
    agents.map(async (t) => {
      let foreground = {};
      try {
        foreground = JSON.parse(await run(HC, ["get", t.address, "--json"])).foreground || {};
      } catch {}
      const argv = foreground.argv || [];
      return { ...t, pid: foreground.pid, resumed: argv[argv.indexOf("--resume") + 1 || argv.length] };
    }),
  );
  const down = machines.filter((m) => m.state !== "connected" && m.why).map((m) => m.name);
  const notes = down.length ? [`Herdr machine not reachable, its tabs are missing: ${down.join(", ")}.`] : [];
  return { tabs, shells: terminals.length - agents.length, notes };
}

async function survey() {
  const [live, { tabs, shells, notes }] = await Promise.all([running(), herdr()]);
  const files = transcripts();
  const open = new Map();
  for (const entry of live) open.set(entry.sessionId, { entry });
  const others = [];
  for (const tab of tabs) {
    const id = live.find((e) => e.pid === tab.pid)?.sessionId || (tab.agent === "claude" && tab.resumed);
    if (id) open.set(id, { ...open.get(id), tab });
    else others.push(tab);
  }
  for (const [id, state] of open) {
    if (!files.has(id)) others.push({ ...(state.tab || {}), cwd: state.entry?.cwd || state.tab?.cwd, name: state.entry?.name, fresh: true });
    else Object.assign(files.get(id), { open: true, tab: state.tab, entry: state.entry });
  }
  return { files, others, shells, notes };
}

const status = (s) => {
  if (!s.open) return "closed";
  const word = s.entry?.status || s.tab?.status || "?";
  return word === "idle" ? "open, stopped" : `open, ${word}`;
};
const nameOf = (s) => clip(s.tab?.where || s.entry?.name || s.name || s.title || path.basename(s.cwd || "?"), 80);

function when(at, now = Date.now()) {
  const d = new Date(at);
  const two = (n) => String(n).padStart(2, "0");
  const age = now - at;
  const ago = age < 3_600_000 ? `${Math.max(0, Math.round(age / 60_000))} min` : age < DAY ? `${Math.round(age / 3_600_000)} h` : `${Math.round(age / DAY)} d`;
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())} (${ago} ago)`;
}

function row(s, extra = "") {
  const label = nameOf(s);
  const own = clip(s.entry?.name || s.name || s.title || "", 60);
  const alias = own && !fold(label).includes(fold(own)) ? ` ("${own}")` : "";
  const branch = s.branch && s.branch !== "HEAD" ? ` @ ${s.branch}` : "";
  return `- ${label}${alias} | ${status(s)} | ${when(s.at)} | ${tilde(s.cwd)}${branch} | ${s.id.slice(0, 8)}${extra}${s.older ? ` | ${s.older} older under the same name` : ""}\n  ${standing(s)}`;
}

// The folder is left out for a given name: it drifts while a session works.
const sameTab = (s) => (s.name ? fold(s.name) : `${fold(s.title || path.basename(s.cwd || s.id))}|${s.cwd}`);

// A tab cleared many times leaves many files: keep the newest of each name.
function newestOfEach(sessions) {
  const groups = new Map();
  for (const s of sessions) {
    const key = s.open ? s.id : sameTab(s);
    const kept = groups.get(key);
    if (kept) kept.older = (kept.older || 0) + 1;
    else groups.set(key, s);
  }
  return [...groups.values()];
}

// ---------- commands ----------

async function list({ days, all }) {
  const { files, others, shells, notes } = await survey();
  const since = Date.now() - days * DAY;
  const recent = [...files.values()].filter((s) => s.open || s.mtimeMs >= since).map((s) => tail(s, { most: (s.open ? 40_000 : 4000) * KB }));
  recent.sort((a, b) => b.at - a.at);
  const open = recent.filter((s) => s.open);
  const names = new Set(open.map(sameTab));
  const closed = newestOfEach(
    recent.filter((s) => !s.open && !s.headless && s.at >= since && s.talk.length && !names.has(sameTab(s))),
  );
  const shown = all ? closed : closed.slice(0, 8);
  // A tab just cleared has nothing to say: speak for the session before it.
  for (const s of [...open, ...shown]) {
    const before = !s.talk.length && files.get(s.follows);
    if (before) Object.assign(s, { before: tail(before), at: before.at });
  }
  open.sort((a, b) => b.at - a.at);
  const lines = [`OPEN (${open.length + others.length})`, ...open.map((s) => row(s, s.tab ? ` | ${s.tab.address}` : " | not in Herdr"))];
  for (const t of others) {
    const what = t.fresh ? "Claude, nothing said yet" : `${t.agent}, not a Claude session`;
    lines.push(`- ${clip(t.where || t.name || "?", 80)} | open, ${t.status || "?"} | ${tilde(t.cwd)} | ${what}${t.address ? ` | ${t.address}` : ""}`);
  }
  lines.push("", `CLOSED in the last ${days} days (${shown.length} of ${closed.length})`, ...shown.map((s) => row(s)));
  if (shells) notes.push(`${shells} plain shell terminals not listed.`);
  return [...lines, "", ...notes].join("\n").trim();
}

// Words each session received from the person, from Claude Code's own history.
function history() {
  const said = new Map();
  let raw = "";
  try {
    raw = fs.readFileSync(path.join(HOME, ".claude/history.jsonl"), "utf8");
  } catch {}
  for (const line of raw.split("\n")) {
    try {
      const { sessionId, display, timestamp } = JSON.parse(line);
      if (!said.has(sessionId)) said.set(sessionId, { words: [], at: 0 });
      const entry = said.get(sessionId);
      entry.words.push(fold(display));
      if (!display.startsWith("/")) entry.at = Math.max(entry.at, timestamp);
    } catch {}
  }
  return said;
}

const namesOf = (s) => fold([s.tab?.where, s.entry?.name, s.name].join(" "));

export function score(s, words, typed, now = Date.now()) {
  const names = namesOf(s);
  const title = fold(s.title);
  const place = fold(`${s.cwd} ${s.branch}`);
  const recap = fold(s.recap?.text);
  let total = 0;
  let hits = 0;
  for (const w of words) {
    const count = typed.filter((p) => p.includes(w)).length + s.talk.filter((t) => fold(t.text).includes(w)).length;
    const named = names.includes(w);
    // How often a word was said separates nothing once the name matches.
    const said = (title.includes(w) ? 6 : 0) + (place.includes(w) ? 4 : 0) + (recap.includes(w) ? 3 : 0) + Math.min(6, 1.5 * Math.log2(1 + count));
    const points = named ? 12 + Math.min(2, said) : said;
    if (points) hits++;
    total += points;
  }
  if (!hits) return 0;
  const freshness = 1 / (1 + (now - s.at) / (14 * DAY));
  return total * (hits / words.length) * (0.4 + 0.6 * freshness) * (s.open ? 1.3 : 1);
}

async function find(query) {
  const words = terms(query);
  if (!words.length) return `No usable word in "${clip(query, 80)}". Use list, or a word from the name or the subject.`;
  const { files } = await survey();
  const said = history();
  // Reopening touches the file: the last prompt dates a session better.
  for (const s of files.values()) s.at = said.get(s.id)?.at || undefined;
  const ranked = [...files.values()].map((s) => tail(s, { want: 0, most: 96 * KB })).filter((s) => !s.headless);
  for (const s of ranked) s.score = score(s, words, said.get(s.id)?.words || []);
  let best = newestOfEach(ranked.filter((s) => s.score > 0).sort((a, b) => b.score - a.score));
  // The same tab before a /clear: the open one stands for it, unless it matches less.
  best = best.filter((s, i) => s.open || !best.slice(0, i).some((o) => o.open && sameTab(o) === sameTab(s))).slice(0, 5);
  if (!best.length) return `Nothing found for: ${words.join(", ")}.`;
  const kept = best.filter((s) => s.score >= best[0].score * 0.45);
  const named = kept.filter((s) => words.every((w) => namesOf(s).includes(w)));
  const clear = kept.length === 1 || (named[0] === kept[0] && (named.length === 1 || (named[0].open && named.filter((s) => s.open).length === 1))) || kept[1].score < kept[0].score * 0.6;
  const verdict = clear ? "CLEAR MATCH: the first one." : `SEVERAL CANDIDATES (${kept.length}): ask which one.`;
  for (const s of kept) tail(s);
  return [
    `${verdict} Words: ${words.join(", ")}`,
    ...kept.map((s) => row(s, ` | score ${s.score.toFixed(1)}`)),
  ].join("\n");
}

// Nearest trace ledger, up to the root of the repository. A submodule writes
// its ledger in the parent repository, so its own root does not stop the walk.
function lastSave(cwd, from, to) {
  for (let dir = cwd; dir && dir.startsWith(HOME) && dir !== HOME; dir = path.dirname(dir)) {
    const file = path.join(dir, ".claude/trace.md");
    let saves = [];
    try {
      saves = [...fs.readFileSync(file, "utf8").matchAll(/^### save (\S+) \| branch (.*?) \| status: (\w+)\s*\n((?:- .*\n?)*)/gm)];
    } catch {}
    if (saves.length) {
      const dated = saves.map(([, date, branch, state, body]) => ({ file, root: dir, date, branch, state, body, at: Date.parse(date) }));
      const during = dated.findLast((s) => s.at >= from && s.at <= to + 600_000);
      const newest = dated.at(-1);
      return during ? { ...during, link: "written during this session" } : { ...newest, link: newest.at < from ? "written before this session started" : "written after this session, maybe by another one" };
    }
    const git = path.join(dir, ".git");
    if (fs.existsSync(git) && (fs.statSync(git).isDirectory() || !fs.readFileSync(git, "utf8").includes("/modules/"))) return null;
  }
  return null;
}

// The sections of a compaction summary that help to continue, by number.
function summaryParts(text) {
  const parts = text.split(/^(?:#+ *)?(?:\*\*)?(?=[1-9]\. )/m).slice(1);
  const pick = (n, max) => parts.findLast((p) => p.startsWith(`${n}. `)) && clip(parts.findLast((p) => p.startsWith(`${n}. `)), max, { oneLine: false });
  const chosen = [pick(1, 1500), pick(7, 900), pick(8, 1100), pick(9, 500)].filter(Boolean);
  return chosen.length ? chosen : [clip(text, 900, { oneLine: false }), clip(text.slice(-2200), 2000, { oneLine: false })];
}

async function show(ref) {
  const { files } = await survey();
  const all = [...files.values()];
  const matches = all.filter((s) => s.tab?.address === ref || s.id === ref || (ref.length >= 6 && s.id.startsWith(ref)));
  if (matches.length !== 1) return `${matches.length} sessions for "${clip(ref, 40)}". Use an id from list or find.`;
  const s = tail(matches[0], { want: 4, first: 1024 * KB, most: 40_000 * KB });
  const buf = readRange(s.file, 0, s.size);
  const startedAt = Date.parse(buf.toString("utf8", 0, Math.min(buf.length, 400 * KB)).match(/"timestamp":"([^"]+)"/)?.[1]) || 0;
  const cwd = s.entry?.cwd || s.cwd;
  const here = cwd && fs.existsSync(cwd);

  const out = [
    `SESSION ${nameOf(s)}`,
    `id: ${s.id} | ${status(s)}${s.tab ? ` in Herdr tab ${s.tab.address}` : ""}`,
    `last activity: ${when(s.at)}`,
    `folder: ${tilde(cwd)}${here ? "" : " (no longer exists)"} | branch then: ${s.branch || "?"}`,
  ];
  if (here) {
    const git = await run("git", ["status", "--short", "--branch"], cwd);
    if (git) {
      const [head, ...changed] = git.trim().split("\n");
      out.push(`git now: ${head.replace("## ", "")}, ${changed.length} uncommitted`);
    }
  }
  if (s.open) out.push(`STILL OPEN: say so before continuing. ${s.entry?.status && s.entry.status !== "idle" ? "It is working right now." : "It is stopped, but could be used again."}`);
  const beside = all.filter((o) => o.open && o !== s && (o.entry?.cwd || o.tab?.cwd) === cwd);
  if (beside.length) out.push(`Also open in this folder: ${beside.map((o) => `${nameOf(o)} (${status(o)})`).join("; ")}`);

  if (s.follows && s.follows !== s.id) out.push(`Follows session ${s.follows.slice(0, 8)}${s.talk.length ? "" : ": nothing was said here since, show that one"}`);
  const first = buf.subarray(0, 3000 * KB);
  const goal = records(first, ['"type":"user"']).map(promptOf).find(Boolean);
  if (goal) out.push("", "FIRST REQUEST", clip(goal.text, 900));

  const save = lastSave(cwd, startedAt, s.at);
  if (save) {
    out.push("", `LAST TRACE SAVE ${save.date} | branch ${save.branch} | ${save.state} | ${save.link}`, `file: ${tilde(save.file)}`);
    for (const line of save.body.trim().split("\n")) out.push(clip(line, /^- (left|next)/.test(line) ? 2400 : 900));
  } else out.push("", "No trace save for this folder.");

  const compactAt = buf.lastIndexOf('"isCompactSummary":true');
  let after = 0;
  if (compactAt !== -1) {
    after = buf.lastIndexOf(10, compactAt) + 1;
    const [summary] = records(buf.subarray(after, buf.indexOf(10, compactAt) + 1), ['"isCompactSummary":true']);
    if (summary) out.push("", `LAST COMPACTION SUMMARY ${when(Date.parse(summary.timestamp))}`, ...summaryParts(textOf(summary.message)));
  }
  if (s.recap) out.push("", `RECAP ${when(s.recap.at)}`, clip(s.recap.text, 500));

  // The last asks, each with the final answer it got.
  const turns = [];
  for (const t of s.talk) {
    if (t.who !== "agent") turns.push({ ask: t });
    else if (turns.length) turns.at(-1).answer = t;
    else turns.push({ answer: t });
  }
  out.push("", "LAST EXCHANGES");
  for (const { ask, answer } of turns.slice(-5)) {
    if (ask) out.push(`${ask.who}: ${clip(ask.text, 380)}`);
    if (answer) out.push(`agent: ${clip(answer.text, 650)}`);
  }

  const edited = new Map();
  for (const r of records(buf.subarray(after), ['"name":"Edit"', '"name":"Write"', '"name":"MultiEdit"', '"name":"NotebookEdit"']))
    for (const b of Array.isArray(r.message?.content) ? r.message.content : []) {
      const file = b.type === "tool_use" && /^(Edit|Write|MultiEdit|NotebookEdit)$/.test(b.name) && (b.input?.file_path || b.input?.notebook_path);
      if (file) edited.delete(file), edited.set(file, true);
    }
  const spot = (f) => (cwd && f.startsWith(`${cwd}/`) ? f.slice(cwd.length + 1) : tilde(f));
  const recentFiles = [...edited.keys()].slice(-12);
  if (edited.size) out.push("", `FILES EDITED${after ? " SINCE THE COMPACTION" : ""} (last ${Math.min(12, edited.size)} of ${edited.size}; edits made by shell commands are not seen)`, ...recentFiles.map((f) => `- ${spot(f)}${fs.existsSync(f) ? "" : " (gone)"}`));
  // The work often happens in another repository than the session's folder.
  const repos = new Set();
  for (const f of recentFiles) if (fs.existsSync(path.dirname(f))) repos.add((await run("git", ["rev-parse", "--show-toplevel"], path.dirname(f)))?.trim());
  for (const repo of [...repos].filter((r) => r && r !== cwd).slice(0, 4)) out.push(`repository: ${tilde(repo)} | branch now: ${(await run("git", ["branch", "--show-current"], repo))?.trim() || "?"}`);
  if (s.prs.size) out.push("", "PULL REQUESTS", ...[...s.prs].slice(-5).map((u) => `- ${u}`));
  out.push("", `transcript: ${tilde(s.file)}`);
  const text = out.join("\n");
  return text.length > SHOW_LIMIT ? `${text.slice(0, SHOW_LIMIT)}\n[cut at ${SHOW_LIMIT} characters]\ntranscript: ${tilde(s.file)}` : text;
}

async function main([command = "list", ...rest]) {
  const at = rest.indexOf("--days");
  const days = at === -1 ? 7 : Number(rest[at + 1]);
  if (command === "list" && days > 0) return list({ days, all: rest.includes("--all") });
  if (command === "find" && rest.length) return find(rest.join(" "));
  if (command === "show" && rest.length === 1) return show(rest[0]);
  process.exitCode = 1;
  return "Usage: sessions.mjs list [--days 7] [--all] | find <words> | show <id or terminal>";
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(await main(process.argv.slice(2)));
