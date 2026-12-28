// The GitHub account a guard asks as. Claude Code's sessions start as the account of their folder (hop: the nearest
// `.hop` names it); Pi has one environment for all, so each command that makes a guard ask GitHub gets its account here.
// The token is asked of `gh` each time and handed to the script's environment: never kept, shown or written.

import { execFile } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { commandsIn } from "./shell.ts";

type Env = Readonly<Record<string, string | undefined>>;
type Where = { readonly cwd: string; readonly home: string };

const run = promisify(execFile);

/**
 * What to add to `env` so that `command`'s guards ask as the account of the folder it acts in: nothing when it makes
 * none ask GitHub, or when no `.hop` is there. Throws, without a word of `gh`'s, when the account can't be had.
 */
export async function accountEnv(command: string, where: Where, env: Env, signal?: AbortSignal): Promise<Env> {
	const files = new Set(githubFolders(command, where).map(accountFile));
	const file = [...files].find((one) => one !== undefined);
	if (file === undefined) return {};
	// Where no `.hop` is, the account at hand applies.
	const accounts = new Set(
		[...files].map((one) => (one === undefined ? env.HOP_GH_ACCOUNT : readFileSync(one, "utf8").split("\n")[0]!.trim())),
	);
	if (accounts.size > 1) throw new Error("plusieurs comptes GitHub dans une commande : une commande par compte");
	const [account] = accounts;
	const profile = join(env.HOP_PROFILES || join(where.home, ".config/hop"), `${account}.gitconfig`);
	if (!existsSync(profile)) throw new Error(`compte GitHub « ${account} » introuvable, demandé par ${file}`);
	const ask = async (program: string, ...args: string[]) => {
		try {
			return (await run(program, args, { env, timeout: 10_000, ...(signal && { signal }) })).stdout.trim();
		} catch {
			signal?.throwIfAborted();
			return "";
		}
	};
	const user = await ask("git", "config", "-f", profile, "github.user");
	const token = user && (await ask("gh", "auth", "token", "-h", env.HOP_GH_HOST || "github.com", "-u", user));
	if (!token) throw new Error(`gh n'a pas de jeton pour le compte « ${account} », demandé par ${file}`);
	// The profile holds the SSH key: a guard also asks the remote for its branches.
	return { GH_TOKEN: token, GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "include.path", GIT_CONFIG_VALUE_0: profile };
}

/** The `.hop` that names `folder`'s account: the nearest above it, else above the main repository of its worktree. */
export function accountFile(folder: string): string | undefined {
	let main: string | undefined;
	for (let at = resolve(folder); ; at = dirname(at)) {
		const file = join(at, ".hop");
		if (existsSync(file)) return file;
		const git = join(at, ".git");
		// A worktree's .git is a file: "gitdir: <main>/.git/worktrees/<name>".
		if (main === undefined && statSync(git, { throwIfNoEntry: false })?.isFile())
			main = resolve(at, readFileSync(git, "utf8").split("\n")[0]!.replace(/^gitdir: /, ""));
		if (at !== dirname(at)) continue;
		return main === undefined ? undefined : accountFile(main);
	}
}

/** The folders where `command` does what makes a guard ask GitHub: a merge, a new PR, a push, a build. */
export function githubFolders(command: string, { cwd, home }: Where): readonly string[] {
	const vars = new Map([["HOME", home]]);
	const fill = (word: string) =>
		word.replace(/^~(?=\/|$)/, home).replace(/\$(?:(\w+)|\{(\w+)\})/g, (all, a, b) => vars.get(a ?? b) ?? all);
	const folders = new Set<string>();
	let at = cwd;
	// A folder only the shell can work out leaves `at` where it was, as the guards read it.
	const move = (from: string, to: string) => (/[$`]/.test(fill(to)) ? from : resolve(from, fill(to)));
	for (const [program, ...args] of commandsIn(command)) {
		const set = /^(\w+)=(.*)$/s.exec(program!);
		if (set !== null) vars.set(set[1]!, fill(set[2]!));
		else if (program === "cd") at = move(at, args.find((arg) => arg !== "--") ?? "~");
		else if (program === "git" && args.includes("push")) folders.add(args[0] === "-C" ? move(at, args[1] ?? ".") : at);
		else if (program === "gh" && args.some((arg) => /^(merge|create)$|\/merge$/.test(arg))) folders.add(at);
		else if (program === "eas" || args.some((arg) => /^eas(-cli)?(@|$)/.test(arg))) folders.add(at);
	}
	return [...folders];
}
