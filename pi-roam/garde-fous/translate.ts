// A Pi tool call as Claude Code would name it, so its scripts read it unchanged.

import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export type JsonRecord = { readonly [key: string]: unknown };

/** A call as Claude Code hands it to a hook. */
export type ClaudeCall = { readonly tool_name: string; readonly tool_input: JsonRecord };

/** A call to check, and the folder it runs in. */
export type Translated = { readonly call: ClaudeCall; readonly cwd: string };

export const TERMINAL_OPEN = "pi__terminals__tools__open";
export const TERMINAL_SEND = "pi__terminals__tools__send";

/** Pi tool `name` called with `args` in folder `cwd`; `undefined`: a tool no guard looks at. */
export function translate(name: string, args: JsonRecord, cwd: string, home: string): Translated | undefined {
	/** `undefined` for a line that runs nothing: Enter or C-c alone. */
	const bash = (line: unknown, at = cwd): Translated | undefined => {
		const command = text(line, name);
		return command.trim() === "" ? undefined : { call: { tool_name: "Bash", tool_input: { command } }, cwd: at };
	};
	const file = (tool_name: string, input: JsonRecord): Translated => ({
		call: { tool_name, tool_input: { file_path: fullPath(text(args.path, name), cwd, home), ...input } },
		cwd,
	});
	switch (name) {
		case "bash":
		case "powershell":
			return bash(args.command);
		case TERMINAL_OPEN: {
			if (args.command === undefined) return undefined;
			return bash(args.command, typeof args.cwd === "string" ? resolve(cwd, args.cwd) : cwd);
		}
		case TERMINAL_SEND:
			return bash(typed(args.keys));
		case "read":
			return file("Read", {});
		case "write":
			return file("Write", { content: text(args.content, name) });
		case "edit":
			return file("MultiEdit", { edits: edits(args.edits) });
	}
	if (name.startsWith("mcp__")) return { call: { tool_name: mcpName(name), tool_input: args }, cwd };
	return undefined;
}

/** What a person is asked about, whole. */
export function subjectOf({ tool_name, tool_input }: ClaudeCall): string {
	if (tool_name === "Bash") return String(tool_input.command);
	return `${tool_name} ${JSON.stringify(tool_input)}`;
}

function text(value: unknown, tool: string): string {
	if (typeof value !== "string") throw new Error(`appel de ${tool} illisible`);
	return value;
}

function edits(value: unknown): readonly JsonRecord[] {
	if (!Array.isArray(value)) throw new Error("appel de edit illisible");
	return value.map((edit: JsonRecord) => ({
		old_string: text(edit.oldText, "edit"),
		new_string: text(edit.newText, "edit"),
	}));
}

/** The line a terminal gets: its texts joined, Enter as a new line, the other keys left out. */
function typed(keys: unknown): string {
	if (!Array.isArray(keys)) throw new Error(`appel de ${TERMINAL_SEND} illisible`);
	return keys
		.map((key) => {
			const it = text(key, TERMINAL_SEND);
			if (it === "Enter" || it === "C-m" || it === "C-j") return "\n";
			if (it === "Space") return " ";
			return /^(([CMS]-)+.+|Escape|Tab|BTab|BSpace|Up|Down|Left|Right|Home|End|[NP]Page|Page(Up|Down)|DC|IC|F\d+)$/.test(it)
				? ""
				: it;
		})
		.join("");
}

function fullPath(path: string, cwd: string, home: string): string {
	if (path.startsWith("file://")) return fileURLToPath(path);
	return resolve(cwd, path.replace(/^~(?=\/|$)/, home));
}

/** Claude's scripts know Lovable by the name its connector has there; here it has the name its server was given. */
function mcpName(name: string): string {
	const [, server = "", ...tool] = name.split("__");
	return /lovable/i.test(server) ? `mcp__claude_ai_Lovable__${tool.join("__")}` : name;
}
