// The letters waiting on disk: <mailbox>/<session id>/<who>.<anything>.md. A program writes a letter under another
// name, then renames it to `.md`, so half a letter is never read. The folder is the owner's alone: anything that can
// write in it could already type into a session.

import { mkdirSync, readdirSync, readFileSync, renameSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { SessionId } from "@earendil-works/pi-roam/v1";

/** Pi takes no longer text from server code: a longer letter is cut and says so. */
const LETTER_MAX = 20_000;

export type Letter = { readonly session: SessionId; readonly name: string; readonly who: string; readonly text: string };

export const mailboxFolder = () => process.env.PI_MAILBOX ?? join(homedir(), ".local/state/pi-mailbox");

/** The letters waiting now, by session, the oldest name first. */
export function waiting(folder: string): Letter[] {
	const letters: Letter[] = [];
	for (const session of namesIn(folder))
		for (const name of namesIn(join(folder, session))) {
			if (!name.endsWith(".md")) continue;
			const text = readFileSync(join(folder, session, name), "utf8").trim();
			const cut = text.length > LETTER_MAX ? `${text.slice(0, LETTER_MAX)}\n[cut: ${name}]` : text;
			letters.push({ session: session as SessionId, name, who: name.split(".")[0] || "Mailbox", text: cut || "(empty)" });
		}
	return letters;
}

/** Puts a delivered letter aside, in <mailbox>/<session id>/sent. */
export function putAside(folder: string, { session, name }: Letter): void {
	mkdirSync(join(folder, session, "sent"), { recursive: true });
	renameSync(join(folder, session, name), join(folder, session, "sent", name));
}

function namesIn(folder: string): string[] {
	try {
		return readdirSync(folder).sort();
	} catch {
		return []; // not made yet, or a file beside the sessions' folders
	}
}
