// Full view: a session's conversation alone, under the title bar, until the same key brings everything back.
//
// Nothing of Pi's changes: a class on the page puts the sidebar and the panes beside the chat out of sight
// (web.module.css), all of it still mounted. The class is never stored, so a reload shows everything. It holds while a
// session shows its chat, whichever session; another view asked for there (a file's link) ends it, as that view would
// open out of sight.

import type { FacetSelf, WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	type Command,
	command,
	OpenInFullIcon,
	pageHold,
	plugin,
	redirect,
	useCommand,
	useLinks,
	useNarrowViewport,
	usePageSlot,
} from "@earendil-works/pi-roam/v1/web";
import { useRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { useEffect, useLayoutEffect } from "react";
import { messages } from "./messages.ts";
import { usePlaces } from "./places.ts";
import { sessionTabsPlugin } from "./plugin.ts";
import { keepPlace } from "./reading.ts";
import styles from "./web.module.css";

const FullView: Command = {
	id: sessionTabsPlugin.id("full-view"),
	title: messages.message("fullView"),
	icon: OpenInFullIcon,
	keys: ["mod+shift+enter"],
};

type Full = {
	/** Whether the chat shows yet: asked for from the pane beside it, it comes a render later. */
	readonly reached: boolean;
	/** The view that stood in the chat's place, where one did: shown again at the end. */
	readonly back: { readonly session: WorkspaceId; readonly address: string } | undefined;
};

const Shown = plugin("mirko.session-tabs").pageSlot<Full | undefined>("full-view", { initial: undefined });

export function fullView(self: FacetSelf): void {
	command(self, FullView);
	pageHold(self, FullViewKey);
}

/** Whether the conversation stands alone now: not while it is on but another page shows. */
export function useFullView(): boolean {
	const { shownSession } = usePlaces();
	const [full] = usePageSlot(Shown);
	const view = useSessionView();
	return !useNarrowViewport() && full !== undefined && shownSession !== undefined && view === "chat";
}

/** Handles the key and marks the page; draws nothing. */
function FullViewKey() {
	const { shownSession: session } = usePlaces();
	const view = useSessionView();
	const narrow = useNarrowViewport();
	const [full, setFull] = usePageSlot(Shown);
	const links = useLinks();
	const chat = view === "chat";
	const on = useFullView();

	useEffect(() => {
		if (full === undefined || session === undefined || full.reached === chat) return;
		setFull(chat ? { ...full, reached: true } : undefined);
	}, [full, setFull, session, chat]);

	useLayoutEffect(() => {
		if (!on) return;
		const { classList } = document.documentElement;
		const place = keepPlace(chatShown(), () => classList.add(styles.full));
		return () => {
			keepPlace(chatShown(), () => classList.remove(styles.full), place);
		};
	}, [on]);

	const toggle = (session: WorkspaceId) => {
		if (full !== undefined) {
			setFull(undefined);
			if (full.back?.session === session) redirect(full.back.address);
			return;
		}
		const address = location.pathname + location.search;
		setFull({ reached: chat, back: chatShown()?.checkVisibility() ? undefined : { session, address } });
		if (!chat) links.replace({ kind: "workspace", workspace: session });
	};
	useCommand(FullView, session === undefined || view === undefined || narrow ? undefined : () => toggle(session));
	return null;
}

/** The chat's pane, by Pi's own mark: none while another view stands in its place. */
function chatShown(): Element | null {
	return document.querySelector(`[data-coding-area] [data-pane="transcript"]`);
}

/** What the address names in a session's area: its chat (or a message of it), or a view beside it; else none. */
function useSessionView(): "chat" | "beside" | undefined {
	const route = useRoute();
	if ((route.kind !== "target" && route.kind !== "at") || route.face.kind === "settings") return undefined;
	const [first] = route.piece;
	if (first === undefined || first === "~c") return "chat";
	return first === "~side" || first === "~thing" ? "beside" : undefined;
}
