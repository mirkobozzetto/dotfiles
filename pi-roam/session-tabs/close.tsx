// Closing the shown tab (its session is archived, as Pi's own Archive session does) and reopening the last one closed.
//
// A page hold handles both keys, so they are taken on every page: the Mac app closes its window on Cmd+W only when the
// page leaves the key alone. Reopening is ours: Pi's Restore session is a list to pick from, with no "last closed".

import { arr, type FacetSelf, type MessageData, obj, WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ArchiveIcon,
	CloseIcon,
	type Command,
	type CommandResult,
	command,
	plugin,
	UnarchiveIcon,
	useAction,
	useCommand,
	useLinks,
	useMessages,
	usePageSlot,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { CommandGroup, CommandItem } from "@earendil-works/pi-roam/v1/web/commands";
import { commandsAt } from "@earendil-works/pi-roam/v1/web/kit";
import { useEffect } from "react";
import { messages } from "./messages.ts";
import { ClosingTabs, isMain, usePlaces } from "./places.ts";
import { sessionTabsPlugin } from "./plugin.ts";

const CloseTab: Command = {
	id: sessionTabsPlugin.id("close"),
	title: messages.message("close"),
	icon: CloseIcon,
	keys: ["mod+w"],
};

const ReopenTab: Command = {
	id: sessionTabsPlugin.id("reopen"),
	title: messages.message("reopen"),
	icon: UnarchiveIcon,
	keys: ["mod+shift+t"],
};

export function closeCommands(self: FacetSelf): void {
	command(self, CloseTab);
	command(self, ReopenTab);
}

/** Pi's Archive session: on offer only where a session is what shows, nothing over it, and the person may archive it. */
const PI_ARCHIVE = "pi.sessions.archive";

/** Pi's Copy link: on offer only where a board, or any other view, is what shows and nothing is over it. */
const PI_COPY_LINK = "pi.things.copy-link";

const offered = (id: string) => commandsAt(null).some(({ command }) => command === id);

/** How many closed tabs a device remembers. */
const REMEMBERED = 20;

/** The tabs closed on this device, the last one last. */
const ClosedTabs = plugin("mirko.session-tabs").pageSlot<
	readonly { readonly session: WorkspaceId; readonly project: WorkspaceId }[]
>("closed", {
	initial: [],
	stored: { version: 1, schema: arr(obj({ session: WorkspaceId, project: WorkspaceId })) },
});

const CHILDREN = ["children"] as const;
const NO_READ = [] as const;

/** Handles both keys for the page's life; draws nothing. */
export function CloseKeys() {
	const { live, project, tabs, at, board, returnTo } = usePlaces();
	const [closing, setClosing] = usePageSlot(ClosingTabs);
	const [closed, setClosed] = usePageSlot(ClosedTabs);
	const links = useLinks();

	const home = useWorkspace(project?.workspace, CHILDREN);
	const held = home.kind === "ready" ? home.held : undefined;
	const archiving = useAction(held);

	const last = closed.findLast(({ session }) => !live?.has(session) || closing.includes(session));
	const lastHome = useWorkspace(last?.project, NO_READ);
	const restoring = useAction(lastHome.kind === "ready" ? lastHome.held : undefined);

	// Archived, a tab has left the live list: it is no longer being closed, and shows again once restored.
	useEffect(() => {
		if (live !== undefined && closing.some((session) => !live.has(session)))
			setClosing((now) => now.filter((session) => live.has(session)));
	}, [live, closing, setClosing]);

	const without = (session: WorkspaceId) => {
		setClosing((now) => now.filter((each) => each !== session));
		setClosed((now) => now.filter((each) => each.session !== session));
	};

	useCommand(CloseTab, (): CommandResult => {
		// A board is only left: nothing of it is archived or removed.
		if (board !== undefined && project !== undefined) {
			if (offered(PI_COPY_LINK)) links.open({ kind: "workspace", workspace: returnTo(project) });
			return;
		}
		const tab = tabs[at];
		const move = held?.can.move;
		const presence = held?.data.children.rows.find((row) => row.workspace === tab?.workspace)?.presence;
		if (tab === undefined || project === undefined || move === undefined || presence?.kind !== "present") return;
		if (!offered(PI_ARCHIVE)) return;
		// Silent: Pi has only its red failure notice to say so, and nothing failed.
		if (isMain(tab)) return;

		const session = tab.workspace;
		const close = async () => {
			const next = tabs[at + 1] ?? tabs[at - 1] ?? project;
			setClosing((now) => [...now, session]);
			setClosed((now) => [...now, { session, project: project.workspace }].slice(-REMEMBERED));
			// In place of the closed session's entry: Back never lands on it.
			links.replace({ kind: "workspace", workspace: next.workspace });
			const result = await archiving.overlap((ctx) =>
				move.archiveWorkspace({ workspace: session, archived: true }, ctx),
			);
			if (result.kind === "failed") without(session);
			return result;
		};
		if (presence.attention !== "working") return close();
		return { page: <StillWorking onClose={close} title={messages.message("stillWorks", tab.name)} /> };
	});

	useCommand(ReopenTab, (): CommandResult => {
		if (last === undefined || lastHome.kind === "loading") return;
		without(last.session);
		const move = lastHome.kind === "ready" ? lastHome.held.can.move : undefined;
		if (move === undefined) return;
		return restoring.overlap(async (ctx) => {
			await move.archiveWorkspace({ workspace: last.session, archived: false }, ctx);
			links.open({ kind: "workspace", workspace: last.session });
		});
	});
	return null;
}

/** Asked in the command menu, as Pi's own Archive session does: Enter closes the tab, Escape leaves it. */
function StillWorking({ title, onClose }: { readonly title: MessageData; readonly onClose: () => CommandResult }) {
	const { t } = useMessages(messages);
	return (
		<CommandGroup title={title}>
			<CommandItem icon={ArchiveIcon} onPick={onClose} title={t("closeAnyway")} />
		</CommandGroup>
	);
}
