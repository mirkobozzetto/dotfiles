// The keys of Pi's sidebar where Pi's own don't reach: from the message field, and in full view.

import { type FacetSelf, plugin } from "@earendil-works/pi-roam/v1";
import { pageHold, useCommand, useCommandTakes } from "@earendil-works/pi-roam/v1/web";
import { useEffect } from "react";
import { useFullView } from "./full.tsx";
import { messages } from "./messages.ts";

export function sidebarKeys(self: FacetSelf): void {
	pageHold(self, KeyFromField);
}

/**
 * Cmd+B in the message field, for whatever command has it. The field cancels that key, only to keep the browser from
 * making the text bold, and Pi's dispatcher leaves a cancelled key alone. So where a command would take it, the key is
 * cancelled here, which the field leaves alone too, and a copy goes to the window, where only the dispatcher hears it.
 */
function KeyFromField() {
	const taken = useCommandTakes();
	useEffect(() => {
		const pressed = (event: KeyboardEvent) => {
			if (event.key.toLowerCase() !== "b" || !(event.metaKey || event.ctrlKey)) return;
			// The copy's target is the window: never taken twice.
			if (!(event.target instanceof Element) || !event.target.closest(`[data-composer] [role="textbox"]`)) return;
			if (!taken(event)) return;
			event.preventDefault();
			window.dispatchEvent(new KeyboardEvent("keydown", event));
		};
		window.addEventListener("keydown", pressed, true);
		return () => window.removeEventListener("keydown", pressed, true);
	}, [taken]);
	return null;
}

const pi = plugin("pi.coding");
const title = messages.message("fullView");
const nothing = () => {};

/**
 * Drawn in the sidebar: in full view Pi's Show and Hide sidebar do nothing, by any key, as the change would be out of
 * sight and only show at the end. The newest handler of a command wins, and these come with the full view.
 */
export function SidebarStays() {
	const full = useFullView();
	useCommand({ id: pi.id("show-sidebar"), title }, full ? nothing : undefined);
	useCommand({ id: pi.id("hide-sidebar"), title }, full ? nothing : undefined);
	return null;
}
