// Which sessions wait for an answer of the person: the open questions their agents asked, from Pi's Inbox. Pi's own
// marks don't say it: an agent that asked shows as any that answered. One hold for the page, the Inbox's count's, read
// again only when it says something changed; no question is asked per tab.

import { RequestInbox, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";

const EVERYONE = {};
const REVISION = ["revision"] as const;
/** The most a page of the Inbox gives: the newest questions, far more than anyone leaves open. */
const NEWEST = { limit: 100 };
const NONE: ReadonlySet<WorkspaceId> = new Set();

export function useAsking(): ReadonlySet<WorkspaceId> {
	const inbox = useHeld(RequestInbox, EVERYONE, REVISION);
	const held = inbox.kind === "ready" ? inbox.held : undefined;
	const revision = held?.data.revision;
	const { overlap } = useAction(held);
	const [asking, setAsking] = useState(NONE);
	// biome-ignore lint/correctness/useExhaustiveDependencies: a new revision is what makes the list worth reading again.
	useEffect(() => {
		if (held === undefined) return;
		let latest = true;
		void overlap((ctx) => held.plain.actionablePage(NEWEST, ctx)).then((reply) => {
			if (!latest || reply.kind !== "done") return;
			setAsking(new Set(reply.value.rows.flatMap(({ conversation }) => conversation?.session ?? [])));
		});
		return () => {
			latest = false;
		};
	}, [held, revision, overlap]);
	return asking;
}
