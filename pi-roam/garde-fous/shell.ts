// Reads a shell line the way Claude Code's permission rules do: command by command, not as one string.
// `sudo x` inside a quoted commit message or a heredoc body is text; inside `$(…)`, `bash -c '…'` or after `&&` it is
// a command. When in doubt it finds one command too many, never one too few.

/** Words before a command that leave it a command. */
const KEYWORDS = new Set(["if", "then", "elif", "else", "while", "until", "do", "!", "{", "time"]);
/** Programs that run the command given as their arguments: every tail of theirs is read as a command. */
const WRAPPERS = new Set(["command", "exec", "builtin", "nohup", "nice", "stdbuf", "timeout", "env", "xargs"]);
const SHELLS = new Set(["bash", "sh", "zsh", "dash"]);
const ASSIGNMENT = /^[A-Za-z_]\w*\+?=/;
const MAX_DEPTH = 8;

/**
 * Every spelling a rule may match `line` by: the whole line, each command in it as written, and each command with its
 * quotes, assignments, wrappers and program folder taken off.
 */
export function commandForms(line: string): ReadonlySet<string> {
	const found: Found = { forms: new Set([line.trim()]), commands: [] };
	read(line, found, 0);
	return found.forms;
}

/** Every command in `line`, in order, as plain words: its program without folder first. An assignment is one of its own. */
export function commandsIn(line: string): readonly (readonly string[])[] {
	const found: Found = { forms: new Set(), commands: [] };
	read(line, found, 0);
	return found.commands;
}

type Found = { readonly forms: Set<string>; readonly commands: (readonly string[])[] };

function read(text: string, found: Found, depth: number): void {
	if (depth > MAX_DEPTH) throw new Error("commande trop imbriquée pour être contrôlée");
	const inner = (part: string) => read(part, found, depth + 1);
	for (const command of split(text, inner)) {
		const raw = command.trim();
		if (raw === "") continue;
		found.forms.add(raw);
		addWords(words(raw), found, inner);
	}
}

/** The commands of `text`, cut at the operators outside quotes; `inner` gets each substitution's text. */
function split(text: string, inner: (part: string) => void): string[] {
	const commands: string[] = [];
	const heredocs: { readonly end: string; readonly dashed: boolean; readonly shell: boolean }[] = [];
	let current = "";
	const flush = () => {
		commands.push(current);
		current = "";
	};
	for (let at = 0; at < text.length; ) {
		const char = text[at]!;
		const next = text[at + 1];
		if (char === "\\") {
			current += next === "\n" ? " " : text.slice(at, at + 2);
			at += 2;
		} else if (char === "'") {
			const end = after(text.indexOf("'", at + 1), text);
			current += text.slice(at, end);
			at = end;
		} else if (char === '"') {
			const end = quoteEnd(text, at, inner);
			current += text.slice(at, end);
			at = end;
		} else if ((char === "$" || char === "<" || char === ">") && next === "(") {
			const end = parenEnd(text, at + 1);
			inner(text.slice(at + 2, end - 1));
			current += text.slice(at, end);
			at = end;
		} else if (char === "`") {
			const end = tickEnd(text, at);
			inner(text.slice(at + 1, end - 1));
			current += text.slice(at, end);
			at = end;
		} else if (char === "#" && /(^|\s)$/.test(current)) {
			const end = text.indexOf("\n", at);
			at = end === -1 ? text.length : end;
		} else if (text.startsWith("<<<", at)) {
			current += "<<<";
			at += 3;
		} else if (text.startsWith("<<", at)) {
			const found = /^<<(-?)\s*(?:'([^'\n]+)'|"([^"\n]+)"|\\?([^\s;&|<>()]+))/.exec(text.slice(at));
			if (found === null) {
				current += "<<";
				at += 2;
				continue;
			}
			const program = programOf(words(current));
			heredocs.push({
				end: found[2] ?? found[3] ?? found[4]!,
				dashed: found[1] === "-",
				shell: program !== undefined && SHELLS.has(program),
			});
			current += found[0];
			at += found[0].length;
		} else if (char === "\n") {
			flush();
			at++;
			for (const { end, dashed, shell } of heredocs.splice(0)) {
				const lines = text.slice(at).split("\n");
				const last = lines.findIndex((row) => (dashed ? row.replace(/^\t+/, "") : row) === end);
				const body = last === -1 ? lines : lines.slice(0, last);
				if (shell) inner(body.join("\n"));
				at = last === -1 ? text.length : at + lines.slice(0, last + 1).join("\n").length;
			}
		} else if (char === "&" && (current.endsWith(">") || next === ">")) {
			current += char; // `2>&1`, `&>file`: a redirection, not an operator
			at++;
		} else if (";&|()".includes(char)) {
			flush();
			at++;
		} else {
			current += char;
			at++;
		}
	}
	flush();
	return commands;
}

/** The index after a closing character found at `index`, or the end of `text` when it never closes. */
function after(index: number, text: string): number {
	return index === -1 ? text.length : index + 1;
}

/** The index after the double quote closing the one at `start`; its substitutions go to `inner`. */
function quoteEnd(text: string, start: number, inner: (part: string) => void): number {
	for (let at = start + 1; at < text.length; ) {
		if (text[at] === "\\") at += 2;
		else if (text[at] === '"') return at + 1;
		else if (text.startsWith("$(", at)) {
			const end = parenEnd(text, at + 1);
			inner(text.slice(at + 2, end - 1));
			at = end;
		} else if (text[at] === "`") {
			const end = tickEnd(text, at);
			inner(text.slice(at + 1, end - 1));
			at = end;
		} else at++;
	}
	return text.length;
}

/** The index after the parenthesis closing the one at `start`, quotes skipped. */
function parenEnd(text: string, start: number): number {
	let open = 0;
	for (let at = start; at < text.length; ) {
		const char = text[at];
		if (char === "\\") at += 2;
		else if (char === "'") at = after(text.indexOf("'", at + 1), text);
		else if (char === '"') at = quoteEnd(text, at, () => {});
		else {
			if (char === "(") open++;
			if (char === ")" && --open === 0) return at + 1;
			at++;
		}
	}
	return text.length + 1; // never closed: all of the rest is inside
}

/** The index after the backtick closing the one at `start`. */
function tickEnd(text: string, start: number): number {
	for (let at = start + 1; at < text.length; at++) {
		if (text[at] === "\\") at++;
		else if (text[at] === "`") return at + 1;
	}
	return text.length + 1;
}

/** `command`'s words with their quotes and backslashes taken off. */
function words(command: string): string[] {
	const found: string[] = [];
	let word: string | undefined;
	for (let at = 0; at < command.length; at++) {
		const char = command[at]!;
		if (/\s/.test(char)) {
			if (word !== undefined) found.push(word);
			word = undefined;
		} else if (char === "\\") {
			word = (word ?? "") + (command[++at] ?? "");
		} else if (char === "'") {
			const end = after(command.indexOf("'", at + 1), command);
			word = (word ?? "") + command.slice(at + 1, end).replace(/'$/, "");
			at = end - 1;
		} else if (char === '"') {
			const end = quoteEnd(command, at, () => {});
			word =
				(word ?? "") +
				command
					.slice(at + 1, end)
					.replace(/"$/, "")
					.replace(/\\(["\\$`])/g, "$1");
			at = end - 1;
		} else word = (word ?? "") + char;
	}
	if (word !== undefined) found.push(word);
	return found;
}

/** The program `command` runs, its folder taken off. */
function programOf(command: readonly string[]): string | undefined {
	return command.find((word) => !ASSIGNMENT.test(word) && !KEYWORDS.has(word))?.replace(/^.*\//, "");
}

/** Adds a command's plain forms, following what it runs in turn. */
function addWords(command: readonly string[], found: Found, inner: (part: string) => void): void {
	let rest = command;
	while (rest.length > 0 && (ASSIGNMENT.test(rest[0]!) || KEYWORDS.has(rest[0]!))) {
		if (ASSIGNMENT.test(rest[0]!)) found.commands.push([rest[0]!]);
		found.forms.add(rest.join(" "));
		rest = rest.slice(1);
	}
	const [first, ...args] = rest;
	if (first === undefined) return;
	const program = first.replace(/^.*\//, "");
	found.forms.add(rest.join(" "));
	found.forms.add([program, ...args].join(" "));
	found.commands.push([program, ...args]);
	if (WRAPPERS.has(program)) {
		for (let from = 0; from < args.length; from++) addWords(args.slice(from), found, inner);
	} else if (SHELLS.has(program)) {
		const flag = args.findIndex((arg) => /^-[a-z]*c[a-z]*$/.test(arg));
		if (flag !== -1 && args[flag + 1] !== undefined) inner(args[flag + 1]!);
	} else if (program === "eval") inner(args.join(" "));
}
