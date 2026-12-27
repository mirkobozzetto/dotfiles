// The page side: while the page draws, the chip of the `file` mention type is wrapped (`wrap.ts`) so that a picture
// attached to a message shows as a thumbnail (`thumbnail.tsx`).

import { contribute, defineFacet, type Writable } from "@earendil-works/pi-roam/v1";
import { pageHold, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { type MentionTypeEntry, MentionTypes } from "@earendil-works/pi-roam/v1/web/mentions";
import { useEffect, useLayoutEffect } from "react";
import { Pictures } from "./pictures.ts";
import { chatImagesPlugin } from "./plugin.ts";
import { pictureChip } from "./thumbnail.tsx";
import { FILE_TYPE, wrapFileChip } from "./wrap.ts";

export default defineFacet((host, self) => {
	const pictures = new Pictures();
	// This plugin's own entries of the mention types: always none. A new empty list makes the registry's value anew, so
	// the chips drawn before the wrap draw again.
	let entries: Writable<readonly MentionTypeEntry[]> | undefined;
	contribute(host, chatImagesPlugin.id("redraw"), (object) => {
		entries = object.writable<readonly MentionTypeEntry[]>([]);
		object.contribute(MentionTypes, entries);
	});
	const redraw = () => {
		try {
			entries?.set([]);
		} catch {
			// Its object ended: its entries left the registry, whose readers drew again for that.
		}
	};
	pageHold(self, function ChatImages() {
		const entry = useRegistry(MentionTypes)?.get(FILE_TYPE)?.value;
		useLayoutEffect(() => {
			const undo = wrapFileChip(entry, (parts) => pictureChip(parts, pictures));
			if (undo === undefined) return;
			redraw();
			return () => {
				undo();
				redraw();
			};
		}, [entry]);
		useEffect(() => pictures.open(), []);
		return null;
	});
});
