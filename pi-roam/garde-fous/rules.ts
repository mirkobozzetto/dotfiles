// The deny and ask lists of ~/.claude/settings.json, read at each call: one list for both harnesses.
// Claude Code's rule syntax: `Tool`, `Tool(spec)`. A `Bash` spec is a pattern where `*` matches anything and a trailing
// ` *` (or `:*`) also matches the bare command; a `Read` or `Edit` spec is a path pattern (`//` starts at the root).
// A rule naming a tool Pi has not (`Artifact`) can match nothing here.

import { readFileSync, realpathSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { commandForms } from "./shell.ts";
import type { ClaudeCall } from "./translate.ts";

export type Rules = { readonly deny: readonly string[]; readonly ask: readonly string[] };

/** The two lists of settings file `path`. Throws, saying why, when they can't be read whole. */
export function readRules(path: string): Rules {
	const settings: unknown = JSON.parse(readFileSync(path, "utf8"));
	const permissions = field(settings, "permissions");
	return { deny: list(permissions, "deny"), ask: list(permissions, "ask") };
}

function field(value: unknown, name: string): unknown {
	return typeof value === "object" && value !== null ? (value as Record<string, unknown>)[name] : undefined;
}

function list(permissions: unknown, name: "deny" | "ask"): readonly string[] {
	const rules = field(permissions, name);
	if (!Array.isArray(rules) || !rules.every((rule) => typeof rule === "string"))
		throw new Error(`permissions.${name} manque ou n'est pas une liste de règles`);
	for (const rule of rules) parseRule(rule);
	return rules;
}

/** The first of `rules` that matches `call`, made in folder `cwd` by a person whose home is `home`. */
export function matching(
	rules: readonly string[],
	call: ClaudeCall,
	{ cwd, home }: { readonly cwd: string; readonly home: string },
): string | undefined {
	const { tool_name: tool, tool_input: input } = call;
	const command = tool === "Bash" ? commandForms(String(input.command)) : undefined;
	const paths = typeof input.file_path === "string" ? spellings(input.file_path) : [];
	return rules.find((rule) => {
		const { name, spec } = parseRule(rule);
		if (command !== undefined) {
			if (name !== "Bash") return false;
			if (spec === undefined) return true;
			const pattern = commandPattern(spec);
			return [...command].some((form) => pattern.test(form));
		}
		if (tool.startsWith("mcp__")) return name === server(tool) || (name.startsWith("mcp__") && commandPattern(name).test(tool));
		// An `Edit` rule covers every tool that writes a file.
		if (name !== tool && !(name === "Edit" && (tool === "Write" || tool === "MultiEdit"))) return false;
		if (spec === undefined) return true;
		const pattern = pathPattern(spec, cwd, home);
		return paths.some((path) => pattern.test(path));
	});
}

export function parseRule(rule: string): { readonly name: string; readonly spec: string | undefined } {
	const found = /^([\w*-]+)(?:\(([\s\S]*)\))?$/.exec(rule);
	if (found === null) throw new Error(`règle illisible : ${rule}`);
	return { name: found[1]!, spec: found[2] };
}

const server = (tool: string) => tool.split("__").slice(0, 2).join("__");

const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function commandPattern(spec: string): RegExp {
	const wild = spec.replace(/:\*$/, " *");
	const prefix = /^(.*\S) \*$/s.exec(wild)?.[1];
	const body = (text: string) => text.split("*").map(literal).join("[\\s\\S]*");
	return new RegExp(prefix === undefined ? `^${body(wild)}$` : `^${body(prefix)}(\\s[\\s\\S]*)?$`);
}

function pathPattern(spec: string, cwd: string, home: string): RegExp {
	const full = spec.startsWith("//")
		? spec.slice(1)
		: spec.startsWith("~/")
			? join(home, spec.slice(2))
			: spec.startsWith("/")
				? join(home, ".claude", spec)
				: join(cwd, spec.includes("/") ? spec : `**/${spec}`);
	const body = full
		.normalize("NFC")
		.split(/(\*\*\/|\*\*|\*|\?)/)
		.map((part) =>
			part === "**/" ? "(?:.*/)?" : part === "**" ? ".*" : part === "*" ? "[^/]*" : part === "?" ? "[^/]" : literal(part),
		)
		.join("");
	// macOS names files without regard to case; a rule on a folder covers what is in it.
	return new RegExp(`^${body}(?:/.*)?$`, "is");
}

/** `path` as written and as it really is, links followed (its folder's, for a file not made yet). */
function spellings(path: string): readonly string[] {
	const real = (at: string): string => {
		try {
			return realpathSync(at);
		} catch {
			const parent = dirname(at);
			return parent === at ? at : join(real(parent), basename(at));
		}
	};
	const full = resolve(path);
	return [...new Set([full.normalize("NFC"), real(full).normalize("NFC")])];
}
