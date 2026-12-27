// The one touch on Pi's own page: the `chip` part of the `file` mention type (pi.files) wrapped in place. Pi has no
// token for it, and a second declaration of the type is a conflict it reports. Pi updates itself, so whatever here is
// not as in 1.12 leaves everything as it is: the built-in chip stays, and nothing is said.

import type { JsonValue } from "@earendil-works/pi-roam/v1";
import type { ChipProps } from "@earendil-works/pi-roam/v1/web/mentions";
import type { ComponentType } from "react";

/** The name of the mention type of files. */
export const FILE_TYPE = "pi.files.file";

export type Chip = ComponentType<ChipProps<JsonValue>>;

/** What the wrapped chip gets of the type: its own chip, and whether a mention is a picture (its quick look's word). */
export type FileChipParts = {
	readonly BuiltIn: Chip;
	readonly isPicture: (subject: JsonValue, label: string) => boolean;
};

/**
 * Puts what `wrapped` makes in the place of `entry`'s chip (a `MentionTypes` entry). Answers what puts the built-in one
 * back, or `undefined` when the entry does not have the expected shape: then nothing was changed.
 */
export function wrapFileChip(entry: unknown, wrapped: (parts: FileChipParts) => Chip): (() => void) | undefined {
	const page = field(entry, "page");
	const BuiltIn = field(page, "chip");
	const look = field(page, "look");
	const shows = field(look, "shows");
	if (!isObject(page) || typeof BuiltIn !== "function" || typeof shows !== "function") return undefined;
	const mine = wrapped({
		BuiltIn: BuiltIn as Chip,
		isPicture: (subject, label) => shows.call(look, subject, label) === true,
	});
	try {
		page.chip = mine;
	} catch {
		// Frozen, or a getter: looked at below, as such a set may also fail without a word.
	}
	if (page.chip !== mine) return undefined;
	return () => {
		// Another plugin may have wrapped it since: its chip still draws this one, which draws the built-in one.
		if (page.chip === mine) page.chip = BuiltIn;
	};
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function field(value: unknown, name: string): unknown {
	return isObject(value) ? value[name] : undefined;
}
