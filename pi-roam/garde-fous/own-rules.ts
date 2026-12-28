// The rules of one's own, beside Claude Code's: a global file (~/.config/pi/garde-fous.json) and one per project
// (<folder>/.pi/garde-fous.json), read again at each call. A project's file adds to the global one, never takes away:
// there is no "allow". A file that can't be read whole refuses the call, as a broken guard does.

import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { matching, parseRule } from "./rules.ts";
import { commandForms } from "./shell.ts";
import type { ClaudeCall } from "./translate.ts";

export const FILE_NAME = "garde-fous.json";

export type OwnRule = {
	readonly rule: readonly string[];
	readonly why: string;
	/** A folder of the project: the rule holds only for a call that touches it. */
	readonly in?: string;
	/** What ends the rule, in words. Shown, never applied. */
	readonly until?: string;
	/** Commands, paths or tool names the rule must stop, and near misses it must let through: `check.ts` tries them. */
	readonly blocks: readonly string[];
	readonly passes: readonly string[];
};
export type OwnRules = {
	readonly path: string;
	/** The folder the file speaks for. */
	readonly root: string;
	readonly deny: readonly OwnRule[];
	readonly ask: readonly OwnRule[];
};
export type Found = { readonly kind: "deny" | "ask"; readonly why: string };

export const globalFile = (home: string) => join(home, ".config/pi", FILE_NAME);

/** The files that hold for a call touching `folders`: the global one, then each project's, the widest first. */
export function ownFiles(folders: readonly string[], home: string): readonly string[] {
	const found = new Set<string>();
	for (const folder of folders)
		for (let at = resolve(folder); ; at = dirname(at)) {
			const file = join(at, ".pi", FILE_NAME);
			if (existsSync(file)) found.add(file);
			if (at === dirname(at)) break;
		}
	const global = globalFile(home);
	return [...(existsSync(global) ? [global] : []), ...[...found].sort((a, b) => a.length - b.length)];
}

/** Throws, naming the file, when it can't be read whole. */
export function readOwn(path: string, home: string): OwnRules {
	try {
		const root = path === globalFile(home) ? home : dirname(dirname(path));
		return { path, root, ...parseOwn(readFileSync(path, "utf8")) };
	} catch (error) {
		throw new Error(`${path} : ${error instanceof Error ? error.message : String(error)}`);
	}
}

export function parseOwn(text: string): { readonly deny: readonly OwnRule[]; readonly ask: readonly OwnRule[] } {
	const file = record(JSON.parse(text), "le fichier", ["deny", "ask"]);
	const list = (kind: "deny" | "ask") => {
		const rules = file[kind] ?? [];
		if (!Array.isArray(rules)) throw new Error(`« ${kind} » n'est pas une liste`);
		return rules.map((rule, at) => ownRule(rule, `${kind}, règle ${at + 1}`));
	};
	return { deny: list("deny"), ask: list("ask") };
}

function ownRule(value: unknown, where: string): OwnRule {
	const it = record(value, where, ["rule", "why", "in", "until", "blocks", "passes"]);
	const texts = (name: string, given: unknown): readonly string[] => {
		if (!Array.isArray(given) || given.length === 0 || !given.every((one) => typeof one === "string" && one !== ""))
			throw new Error(`${where} : « ${name} » manque ou est vide`);
		return given;
	};
	const optional = (name: "in" | "until") => {
		const given = it[name];
		if (given === undefined) return {};
		if (typeof given !== "string" || given === "") throw new Error(`${where} : « ${name} » n'est pas un texte`);
		return { [name]: given };
	};
	if (typeof it.why !== "string" || it.why === "") throw new Error(`${where} : « why » manque`);
	const rule = texts("rule", typeof it.rule === "string" ? [it.rule] : it.rule);
	for (const one of rule) parseRule(one);
	return { rule, why: it.why, ...optional("in"), ...optional("until"), blocks: texts("blocks", it.blocks), passes: texts("passes", it.passes) };
}

function record(value: unknown, where: string, known: readonly string[]): Record<string, unknown> {
	if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error(`${where} : pas un objet`);
	const strange = Object.keys(value).filter((key) => !known.includes(key));
	// A mistyped key would be a rule that silently never applies.
	if (strange.length > 0) throw new Error(`${where} : clé inconnue (${strange.join(", ")})`);
	return value as Record<string, unknown>;
}

/** Whether `rule` of `file` stops `call`, which touches `folders`. */
export function stops(
	rule: OwnRule,
	file: { readonly root: string },
	call: ClaudeCall,
	folders: readonly string[],
	place: { readonly cwd: string; readonly home: string },
): boolean {
	if (rule.in !== undefined) {
		const inside = resolve(file.root, rule.in);
		if (!folders.some((folder) => folder === inside || folder.startsWith(`${inside}/`))) return false;
	}
	return matching(rule.rule, call, place) !== undefined;
}

/** What the files say of `call`, the refusals first. Throws when one of them can't be read. */
export function askOwn(call: ClaudeCall, place: { readonly cwd: string; readonly home: string }): readonly Found[] {
	const folders = foldersOf(call, place);
	const loosened = loosens(call, place);
	if (loosened !== undefined) return [{ kind: "ask", why: loosened }];
	const files = ownFiles(folders, place.home).map((path) => readOwn(path, place.home));
	return (["deny", "ask"] as const).flatMap((kind) =>
		files.flatMap((file) =>
			file[kind]
				.filter((rule) => stops(rule, file, call, folders, place))
				.map(({ why }) => ({ kind, why: `${why} (${file.path.replace(place.home, "~")})` })),
		),
	);
}

/** The folders `call` touches: where it runs, the file it names, and the paths written in a command. */
export function foldersOf(call: ClaudeCall, { cwd, home }: { readonly cwd: string; readonly home: string }): readonly string[] {
	const { file_path: file, command } = call.tool_input;
	if (typeof file === "string") return [cwd, resolve(cwd, file)];
	if (typeof command !== "string") return [cwd];
	const said = (path: string) => path.replace(/^(~|\$HOME|\$\{HOME\})(?=\/|$)/, home);
	const absolute = command.matchAll(/(?:^|[\s'"=:(])((?:~|\$HOME|\$\{HOME\})?\/[^\s'"`;&|()<>]*)/g);
	const moved = command.matchAll(/(?:^|[\s;&|(])(?:cd|-C|--cwd|--dir)[\s=]+['"]?([^\s'"`;&|()<>]+)/g);
	const folders = new Set([cwd, ...[...absolute].map(([, path]) => resolve(cwd, said(path!)))]);
	// `cd a && cd b`: a relative move starts from any folder seen before it.
	for (const [, path] of moved) for (const from of [...folders]) folders.add(resolve(from, said(path!)));
	return [...folders];
}

const NAME = FILE_NAME.replace(".", "\\.");
const INTO = new RegExp(`>\\s*['"]?[^\\s'"<>]*${NAME}`);
const WRITER = /^(tee|mv|cp|rm|ln|trash|truncate|sed\s(.*\s)?-i)/;
const PROGRAM = /^(python3?|node|perl|ruby|bun)\s/;

/** Whether a command of `line` writes to a rules file. Its name inside a sentence, as in a commit message, is text. */
function writesRules(line: string): boolean {
	if (!line.includes(FILE_NAME)) return false;
	const [, ...forms] = commandForms(line);
	// Alone on its line, a command is the whole line: the set holds it once.
	return (forms.length === 0 ? [line.trim()] : [line.trim(), ...forms]).some((form) => {
		// A program's own text, `-c '…'` or a heredoc, may write anything.
		if (PROGRAM.test(form) && !/^node\s\S*garde-fous\/check\.ts\s/.test(form))
			return form.includes(FILE_NAME) || line.includes("<<");
		const bare = form.replace(/"[^"]*\s[^"]*"|'[^']*\s[^']*'/g, "''");
		return INTO.test(bare) || (WRITER.test(bare) && bare.includes(FILE_NAME));
	});
}

/** Why a person must agree: `call` changes a rules file in a way that may take a rule away. Adding one asks nothing. */
function loosens(call: ClaudeCall, place: { readonly cwd: string }): string | undefined {
	const { file_path: file, command, content, edits } = call.tool_input;
	if (typeof command === "string")
		return writesRules(command) ? `Cette commande peut changer les règles des garde-fous (${FILE_NAME}).` : undefined;
	if (typeof file !== "string" || basename(file) !== FILE_NAME || call.tool_name === "Read") return undefined;
	const path = resolve(place.cwd, file);
	if (!existsSync(path)) return undefined;
	const why = `Cette modification retire ou change une règle des garde-fous (${path}).`;
	try {
		const before = readFileSync(path, "utf8");
		let after = typeof content === "string" ? content : before;
		if (Array.isArray(edits))
			for (const { old_string, new_string } of edits as { old_string: string; new_string: string }[])
				after = after.replace(old_string, () => new_string);
		const [old, next] = [parseOwn(before), parseOwn(after)];
		const kept = (kind: "deny" | "ask") => {
			const now = new Set(next[kind].map((rule) => JSON.stringify(rule)));
			return old[kind].every((rule) => now.has(JSON.stringify(rule)));
		};
		return kept("deny") && kept("ask") ? undefined : why;
	} catch {
		// Unreadable before or after: a person looks. It is also the way to repair a broken file.
		return why;
	}
}
