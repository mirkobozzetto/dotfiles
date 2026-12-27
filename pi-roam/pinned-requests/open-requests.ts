// The open requests of one conversation that the person may answer, the oldest first: from Pi's Inbox, read again only
// when it says something changed (an answer, a refusal, a withdrawal, an expiry, a new one).

import { type RequestId, RequestInbox, type RequestView, type SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useMemo, useState } from "react";

export type OpenRequest = {
	readonly request: RequestId;
	readonly type: string;
	readonly at: { readonly session: SessionId; readonly conversation: ConversationKey; readonly entry: string };
};

const MINE = {};
const REVISION = ["revision"] as const;
/** The most a page of the Inbox gives, newest first. */
const NEWEST = { limit: 100 };
const NONE: readonly RequestView[] = [];

export function useOpenRequests(session: SessionId, conversation: ConversationKey): readonly OpenRequest[] {
	const inbox = useHeld(RequestInbox, MINE, REVISION);
	const held = inbox.kind === "ready" ? inbox.held : undefined;
	const revision = held?.data.revision;
	const { overlap } = useAction(held);
	const [rows, setRows] = useState(NONE);
	// biome-ignore lint/correctness/useExhaustiveDependencies: a new revision is what makes the list worth reading again.
	useEffect(() => {
		if (held === undefined) return;
		let latest = true;
		void overlap((ctx) => held.plain.actionablePage(NEWEST, ctx)).then((reply) => {
			if (latest && reply.kind === "done") setRows(reply.value.rows);
		});
		return () => {
			latest = false;
		};
	}, [held, revision, overlap]);
	return useMemo(
		() =>
			rows
				.flatMap(({ request, type, available, conversation: from }) =>
					available && from?.session === session && from.key === conversation && from.entry !== undefined
						? [{ request, type, at: { session, conversation, entry: from.entry } }]
						: [],
				)
				.reverse(),
		[rows, session, conversation],
	);
}
