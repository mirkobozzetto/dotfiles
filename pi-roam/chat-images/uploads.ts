// Which mentions are pictures attached to a message. Pasted, dropped or picked, a file lands right in a place's uploads
// folder, `…/Pi/uploads/<place>/<file>` (`pi` on Linux): the rule pi.files' own chip has for its word "Upload".

import { pathParts } from "@earendil-works/pi-roam/v1";

/** What a file mention names. */
export type FileSubject = { readonly machine: string; readonly path: string };

/** `subject` when it is a file attached to a message; `undefined` for any other file, and for anything else. */
export function uploaded(subject: unknown, label: string): FileSubject | undefined {
	if (typeof subject !== "object" || subject === null || label.endsWith("/")) return undefined;
	const { machine, path } = subject as Partial<Record<keyof FileSubject, unknown>>;
	if (typeof machine !== "string" || typeof path !== "string") return undefined;
	const names = pathParts(path)?.names;
	if (names === undefined) return undefined;
	const [pi, uploads] = names.slice(-4);
	return names.length >= 4 && (pi === "Pi" || pi === "pi") && uploads === "uploads" ? { machine, path } : undefined;
}
