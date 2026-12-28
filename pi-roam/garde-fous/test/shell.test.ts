// What counts as a command in a shell line, and what is only text.
import assert from "node:assert/strict";
import { it } from "node:test";
import { commandForms } from "../shell.ts";

const runs = (line: string, command: string) => commandForms(line).has(command);

for (const line of [
	"sudo ls",
	"cd /x && sudo ls",
	"true; sudo ls",
	"true | sudo ls",
	"true\nsudo ls",
	"sleep 1 & sudo ls",
	"(sudo ls)",
	"{ sudo ls; }",
	"if true; then sudo ls; fi",
	"A=1 B='2 3' sudo ls",
	"/usr/bin/sudo ls",
	"\\sudo ls",
	"'sudo' ls",
	"sudo   ls",
	"echo $(sudo ls)",
	'echo "$(sudo ls)"',
	'echo "`sudo ls`"',
	"cat <(sudo ls)",
	"timeout 5 sudo ls",
	"env -i A=1 nice -n 3 sudo ls",
	"echo x | xargs sudo ls",
	"bash -c 'sudo ls'",
	"bash -lc \"cd /x && sudo ls\"",
	"eval 'sudo ls'",
	"bash <<EOF\nsudo ls\nEOF",
	"cat <<'EOF'\ntext\nEOF\nsudo ls",
	"sudo ls 2>&1",
	"echo it\\'s; sudo ls",
])
	it(`finds the command in ${JSON.stringify(line)}`, () => {
		assert.ok(runs(line, "sudo ls") || runs(line, "sudo ls 2>&1"), [...commandForms(line)].join(" | "));
	});

for (const line of [
	"git commit -m 'sudo ls'",
	'git commit -m "x; sudo ls"',
	"cat > notes.md <<'EOF'\nsudo ls\nEOF",
	"echo ok # sudo ls",
	"echo a\\;sudo ls",
])
	it(`takes ${JSON.stringify(line)} as text`, () => {
		assert.ok(!runs(line, "sudo ls"), [...commandForms(line)].join(" | "));
	});
