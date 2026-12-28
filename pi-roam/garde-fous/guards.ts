// The safety scripts of Claude Code, run where they are and as they are. This file only knows how to start one, how
// long to wait, and how to read its answer: exit 2, a JSON deny, a JSON ask. Anything else a script does wrong (absent,
// crashed, too slow, an answer nobody knows) is a refusal that says so: a broken guard never lets a call through.

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { accountEnv } from "./account.ts";
import type { ClaudeCall } from "./translate.ts";

export type Guard = {
	readonly name: string;
	/** The program and the script, from the home folder. */
	readonly run: readonly [program: string, script: string];
	/** The Claude tools it looks at, as its matcher in settings.json. */
	readonly tools: RegExp;
	readonly event?: "PermissionRequest";
	readonly timeoutMs: number;
	/** It asks GitHub: it needs the account of the folder the command acts in. */
	readonly asksGitHub?: true;
	/** What it prints, besides JSON, when it lets a command through. */
	readonly passText?: string;
};

const NODE = ".local/bin/node";
const BASH = "/bin/bash";
const LOCAL_MS = 15_000;
/** Those that ask GitHub: settings.json gives merge-gate-guard the same 120 s. */
const NETWORK_MS = 120_000;

export const GUARDS: readonly Guard[] = [
	{
		name: "official-db-guard",
		run: [NODE, ".claude/hooks/official-db-guard.cjs"],
		tools: /^(Bash|mcp__claude_ai_Lovable__(query_database|enable_database))$/,
		timeoutMs: LOCAL_MS,
	},
	{
		name: "secret-guard",
		run: [NODE, ".claude/hooks/secret-guard.cjs"],
		tools: /^(Bash|Read)$/,
		timeoutMs: LOCAL_MS,
	},
	{
		name: "git-guardrail",
		run: [BASH, ".claude/hooks/git-guardrail.sh"],
		tools: /^Bash$/,
		timeoutMs: NETWORK_MS,
		asksGitHub: true,
	},
	{
		name: "merge-gate-guard",
		run: [NODE, ".claude/hooks/merge-gate-guard.cjs"],
		tools: /^Bash$/,
		timeoutMs: NETWORK_MS,
		asksGitHub: true,
	},
	{
		name: "db-remote-guard",
		run: [BASH, ".claude/hooks/db-remote-guard.sh"],
		tools: /^Bash$/,
		timeoutMs: LOCAL_MS,
	},
	{
		name: "lovable-prod-guard",
		run: [NODE, ".claude/hooks/lovable-prod-guard.cjs"],
		tools: /^(Bash|mcp__claude_ai_Lovable__(deploy_project|send_message))$/,
		timeoutMs: LOCAL_MS,
	},
	{
		name: "headless-chrome-keychain-guard",
		run: [NODE, ".claude/hooks/headless-chrome-keychain-guard.cjs"],
		tools: /^(Bash|Write|Edit|MultiEdit)$/,
		timeoutMs: LOCAL_MS,
	},
	{
		// Claude Code runs it only once its own "dangerous rm" dialog opens. Pi has no such dialog: it runs each time.
		name: "rm-var-deny",
		run: [NODE, ".claude/hooks/rm-var-deny.cjs"],
		tools: /^Bash$/,
		event: "PermissionRequest",
		timeoutMs: LOCAL_MS,
	},
	{
		// Refuses every spelling of `rm -rf` (`-fr`, `-r -f`), which the deny list alone lets through.
		name: "command-validator",
		run: [".bun/bin/bun", ".claude/scripts/command-validator/src/cli.ts"],
		tools: /^Bash$/,
		timeoutMs: LOCAL_MS,
		passText: "Command validation passed",
	},
];

export type Answer =
	| { readonly kind: "pass"; readonly note?: string }
	| { readonly kind: "ask" | "deny"; readonly why: string };

export type Place = {
	readonly home: string;
	/** Where the call runs. */
	readonly cwd: string;
	readonly session: string;
	readonly env: Readonly<Record<string, string | undefined>>;
	readonly signal?: AbortSignal;
};

/** Asks `guard` about `call`. Rejects only when `place.signal` aborts. */
export async function askGuard(guard: Guard, call: ClaudeCall, place: Place): Promise<Answer> {
	const [program, script] = guard.run.map((path) => (path.startsWith("/") ? path : join(place.home, path)));
	if (!existsSync(script!)) return broken(guard, `script absent (${script})`);
	const input = JSON.stringify({
		session_id: place.session,
		cwd: place.cwd,
		permission_mode: "bypassPermissions",
		hook_event_name: guard.event ?? "PreToolUse",
		...call,
	});
	const path = [place.env.PATH, join(place.home, ".local/bin"), ...TOOL_FOLDERS].filter(Boolean).join(":");
	let env: Place["env"] = { ...place.env, HOME: place.home, PATH: path };
	const { command } = call.tool_input;
	if (guard.asksGitHub && typeof command === "string")
		try {
			env = { ...env, ...(await accountEnv(command, place, env, place.signal)) };
		} catch (error) {
			place.signal?.throwIfAborted();
			return broken(guard, error instanceof Error ? error.message : String(error));
		}
	const ended = await start(program!, script!, input, guard.timeoutMs, { ...place, env });
	if ("failure" in ended) return broken(guard, ended.failure);
	const answer = readAnswer(guard, ended);
	return guard.name === "merge-gate-guard" && typeof command === "string" ? askAboutScreens(answer, command) : answer;
}

/** The draft lock's refusal when no yes is on file, and nothing else: it comes last, once every other gate passed. */
const NO_YES = /^Fusion refusée : (la PR \d+ de \S+ change un écran \([^)]*\)) et aucun oui de Mirko n'est enregistré\./;

/**
 * The draft lock looks for Mirko's yes in Claude Code's transcripts, where a yes given in Pi never is. Here the question
 * goes to him on a card instead (Mirko, 28/12 12 h 57: « adapte le verrou »). One merge alone, held to one commit: a
 * yes covers what he was shown, nothing pushed or merged beside it.
 */
export function askAboutScreens(answer: Answer, command: string): Answer {
	if (answer.kind !== "deny") return answer;
	const said = NO_YES.exec(answer.why)?.[1];
	if (said === undefined) return answer;
	const merges = command.match(/\bpr\s+merge\b|\/merge\b/g)?.length ?? 0;
	if (merges !== 1 || !/\s--match-head-commit[ =][0-9a-f]{40}(?![0-9a-f])/.test(command))
		return {
			kind: "deny",
			why: `${answer.why}\n\nDans Pi : montre l'écran, puis relance cette fusion seule, avec --match-head-commit <commit entier>. Mirko reçoit la question sur une carte.`,
		};
	return {
		kind: "ask",
		why: `L${said.slice(1)}. Ces écrans te vont ? Oui : ce commit est fusionné, lui seul. Non : rien ne bouge.`,
	};
}

type Ended = { readonly code: number | null; readonly out: string; readonly err: string };

/** What a finished script said. */
export function readAnswer(guard: Guard, { code, out, err }: Ended): Answer {
	const said = out.trim();
	if (code === 2) return { kind: "deny", why: err.trim() || said || `Refusé par ${guard.name}, sans raison donnée.` };
	if (code !== 0) return broken(guard, `sortie ${code ?? "forcée"} : ${lastLine(err)}`);
	// A shell script goes on after a missing program (jq) and would answer "pass" without having read the command.
	if (guard.run[0] === BASH && /command not found|No such file or directory/.test(err)) return broken(guard, lastLine(err));
	if (said === "" || said === guard.passText) return { kind: "pass" };
	let answer: Record<string, unknown>;
	try {
		answer = record(JSON.parse(said));
	} catch {
		return broken(guard, "réponse illisible");
	}
	const { hookSpecificOutput, ...top } = answer;
	const { hookEventName: _event, ...own } = hookSpecificOutput === undefined ? {} : record(hookSpecificOutput);
	const decision = own.decision === undefined ? {} : record(own.decision);
	const known = ["permissionDecision", "permissionDecisionReason", "decision", "additionalContext"];
	const unknown = [...Object.keys(top), ...Object.keys(own).filter((key) => !known.includes(key))];
	if (unknown.length > 0) return broken(guard, `réponse inconnue (${unknown.join(", ")})`);
	const verdict = own.permissionDecision ?? decision.behavior ?? "allow";
	const why = String(own.permissionDecisionReason ?? decision.message ?? `${guard.name}, sans raison donnée.`);
	if (verdict === "deny" || verdict === "ask") return { kind: verdict, why };
	if (verdict !== "allow") return broken(guard, `décision inconnue (${String(verdict)})`);
	return typeof own.additionalContext === "string" ? { kind: "pass", note: own.additionalContext } : { kind: "pass" };
}

function record(value: unknown): Record<string, unknown> {
	if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("pas un objet");
	return value as Record<string, unknown>;
}

function broken(guard: Guard, what: string): Answer {
	return {
		kind: "deny",
		why: `Refusé par prudence : le garde-fou ${guard.name} est en panne (${what}). Rien ne passe tant qu'il ne répond pas.`,
	};
}

const lastLine = (text: string) => (text.trim().split("\n").at(-1) || "aucun message").slice(0, 300);

/** Where the scripts find git, gh, jq and node when Pi was started from the Dock with a short PATH. */
const TOOL_FOLDERS = ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin", "/usr/sbin", "/sbin"];

function start(
	program: string,
	script: string,
	input: string,
	timeoutMs: number,
	place: Place,
): Promise<Ended | { readonly failure: string }> {
	return new Promise((resolve, reject) => {
		const child = spawn(program, [script], {
			// A folder of another machine isn't here: the script still gets its name in `cwd`.
			cwd: existsSync(place.cwd) ? place.cwd : place.home,
			env: place.env,
			stdio: ["pipe", "pipe", "pipe"],
			// A group of its own, so what the script started (gh, git) ends with it.
			detached: true,
		});
		const kill = () => {
			try {
				if (child.pid !== undefined) process.kill(-child.pid, "SIGKILL");
			} catch {
				// Already gone.
			}
		};
		let done = false;
		const finish = (settle: () => void) => {
			if (done) return;
			done = true;
			clearTimeout(timer);
			place.signal?.removeEventListener("abort", abort);
			settle();
		};
		const abort = () => {
			kill();
			finish(() => reject(place.signal?.reason));
		};
		const timer = setTimeout(() => {
			kill();
			finish(() => resolve({ failure: `pas de réponse en ${timeoutMs / 1000} s` }));
		}, timeoutMs);
		let out = "";
		let err = "";
		child.stdout.setEncoding("utf8").on("data", (part: string) => {
			out += part;
		});
		child.stderr.setEncoding("utf8").on("data", (part: string) => {
			err += part;
		});
		// A script may answer without reading its input.
		child.stdin.on("error", () => {});
		child.on("error", (error) => finish(() => resolve({ failure: error.message })));
		child.on("close", (code) => finish(() => resolve({ code, out, err })));
		if (place.signal?.aborted) return abort();
		place.signal?.addEventListener("abort", abort);
		child.stdin.end(input);
	});
}
