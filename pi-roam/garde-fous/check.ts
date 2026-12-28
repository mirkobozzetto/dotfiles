// Tries the rules of one's own on their own examples, and says which hold for a folder. Runs nothing it is given.
//   node check.ts [folder]                 every rule that holds there, each tried on its `blocks` and `passes`
//   node check.ts [folder] --try "<cmd>"   what the lists say of a command (the safety scripts are not asked: some
//                                          use up a one-time pass)

import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { askOwn, foldersOf, type OwnRule, ownFiles, readOwn, stops } from "./own-rules.ts";
import { matching, readRules } from "./rules.ts";
import type { ClaudeCall } from "./translate.ts";

const home = homedir();
const args = process.argv.slice(2);
const tryAt = args.indexOf("--try");
const tried = tryAt === -1 ? undefined : args[tryAt + 1];
const folder = resolve((tryAt === -1 ? args : args.slice(0, tryAt))[0] ?? ".");

if (tryAt !== -1) {
	if (!tried) throw new Error('--try "<commande>"');
	const call = { tool_name: "Bash", tool_input: { command: tried } };
	const place = { cwd: folder, home };
	const claude = readRules(join(home, ".claude/settings.json"));
	const own = askOwn(call, place);
	const lines = [
		...(["deny", "ask"] as const).flatMap((kind) => {
			const rule = matching(claude[kind], call, place);
			return rule === undefined ? [] : [`${label(kind)} : ${rule} (~/.claude/settings.json)`];
		}),
		...own.map(({ kind, why }) => `${label(kind)} : ${why}`),
	];
	console.log(lines.length === 0 ? "passe : aucune règle des listes ne l'arrête" : lines.join("\n"));
} else {
	let wrong = 0;
	for (const path of ownFiles([folder], home)) {
		const file = readOwn(path, home);
		console.log(`\n${path.replace(home, "~")}`);
		for (const kind of ["deny", "ask"] as const)
			for (const rule of file[kind]) {
				const faults = [
					...rule.blocks.filter((one) => !held(rule, file.root, one)).map((one) => `devrait être arrêté : ${one}`),
					...rule.passes.filter((one) => held(rule, file.root, one)).map((one) => `devrait passer : ${one}`),
				];
				wrong += faults.length;
				const scope = [rule.in && `dans ${rule.in}`, rule.until && `jusqu'à : ${rule.until}`].filter(Boolean).join(", ");
				console.log(`  ${faults.length === 0 ? "ok" : "FAUX"}  ${label(kind)} : ${rule.why}${scope && ` [${scope}]`}`);
				for (const fault of faults) console.log(`        ${fault}`);
			}
	}
	if (wrong > 0) process.exitCode = 1;
}

function label(kind: "deny" | "ask"): string {
	return kind === "deny" ? "refuse" : "demande";
}

/** An example is a command, a path or a tool's name, after what the rule speaks of. It runs in the rule's folder. */
function held(rule: OwnRule, root: string, example: string): boolean {
	const cwd = resolve(root, rule.in ?? ".");
	const tool = /^[\w*-]+/.exec(rule.rule[0]!)![0];
	const call: ClaudeCall = example.startsWith("mcp__")
		? { tool_name: example, tool_input: {} }
		: tool === "Read" || tool === "Edit"
			? { tool_name: tool === "Edit" ? "Write" : tool, tool_input: { file_path: resolve(cwd, example.replace(/^~/, home)) } }
			: { tool_name: "Bash", tool_input: { command: example } };
	const place = { cwd, home };
	return stops(rule, { root }, call, foldersOf(call, place), place);
}
