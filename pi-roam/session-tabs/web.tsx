// The sessions of the shown session's project as tabs in the window's title bar, and the commands walking through them
// and through the projects.
//
// The row stands in the title's place of the built-in bar (`TitleBarView` replaced, everything else of it kept): the
// one place there that takes the room left over and never folds into ⋯, and the marked tab already names what shows.
// Where an app shares the window's top row (a browser), the row is the chrome's region, so the app draws below it.
// Outside a project's session, and on a phone, the bar is the built-in one.
// `tab.tsx` draws one tab, `asks.ts` says who waits for an answer, `close.tsx` closes and reopens tabs, `arrive.tsx` opens a new window on the last session, `places.ts` says where the
// person is.

import {
	defineFacet,
	int,
	nul,
	type RolePlaceRow,
	type ThingListRow,
	Translations,
	union,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ModelProvider } from "@earendil-works/pi-roam/v1/providers";
import {
	type Command,
	Components,
	command,
	componentOf,
	pageHold,
	plugin,
	slotOf,
	useCommand,
	useHost,
	useLinks,
	useMessages,
	useThings,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { TitleBarView, type TitleBarViewProps, useTitleRowRegion } from "@earendil-works/pi-roam/v1/web/chrome";
import { useEffect, useState } from "react";
import { ArriveOnLastSession } from "./arrive.tsx";
import { useAsking } from "./asks.ts";
import { CloseKeys, closeCommands } from "./close.tsx";
import { messages } from "./messages.ts";
import { usePlaces } from "./places.ts";
import { sessionTabsPlugin } from "./plugin.ts";
import { SessionTab } from "./tab.tsx";
import styles from "./web.module.css";

const NextSession: Command = {
	id: sessionTabsPlugin.id("next"),
	title: messages.message("next"),
	keys: ["ctrl+space n", "mod+shift+right"],
};

const PreviousSession: Command = {
	id: sessionTabsPlugin.id("previous"),
	title: messages.message("previous"),
	keys: ["ctrl+space p", "mod+shift+left"],
};

const NextProject: Command = {
	id: sessionTabsPlugin.id("next-project"),
	title: messages.message("nextProject"),
	keys: ["mod+shift+down"],
};

const PreviousProject: Command = {
	id: sessionTabsPlugin.id("previous-project"),
	title: messages.message("previousProject"),
	keys: ["mod+shift+up"],
};

/** The nth tab, its number the key's args. */
const GoToSession: Command<number> = {
	id: sessionTabsPlugin.id("go-to"),
	title: messages.message("goTo"),
	args: int({ min: 1, max: 9 }),
	keys: Array.from({ length: 9 }, (_, at) => ({ key: `ctrl+space ${at + 1}`, args: at + 1 })),
};

/** The session last shown in a project, by the project, on this device: the one a return to the project opens. */
const LastSession = plugin("mirko.session-tabs").pageSlot<WorkspaceId | null>("last-session", {
	initial: null,
	stored: { version: 1, schema: union([WorkspaceId, nul()]) },
});

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	for (const each of [NextSession, PreviousSession, NextProject, PreviousProject]) command(self, each);
	command(self, GoToSession);
	closeCommands(self);
	pageHold(self, CloseKeys);
	pageHold(self, ArriveOnLastSession);
	self.contribute(Components, [componentOf(TitleBarView, BarWithTabs, { replaces: true })]);
});

/** The built-in bar, the tabs in its title's place while there are any (see the file's head). */
function BarWithTabs(bar: TitleBarViewProps) {
	const { projects, sessionsOf, shown, project, tabs, at } = usePlaces();
	const host = useHost();
	const links = useLinks();
	const atProject = project === undefined ? -1 : projects.indexOf(project);

	const session = at === -1 ? undefined : shown;
	const projectId = project?.workspace;
	useEffect(() => {
		if (projectId !== undefined && session !== undefined) slotOf(host, LastSession, projectId).set(session);
	}, [host, projectId, session]);

	const open = (workspace: WorkspaceId | undefined) => {
		if (workspace !== undefined && workspace !== shown) links.open({ kind: "workspace", workspace });
	};
	const openProject = (next: RolePlaceRow | undefined) => {
		if (next === undefined || next === project) return;
		const sessions = sessionsOf(next);
		const last = slotOf(host, LastSession, next.workspace).read();
		open((sessions.find((each) => each.workspace === last) ?? sessions[0] ?? next).workspace);
	};
	// Handled everywhere, also with nowhere to go: unhandled, the arrows would select the message being written.
	useCommand(NextSession, () => open(at === -1 ? undefined : around(tabs, at + 1)?.workspace));
	useCommand(PreviousSession, () => open(at === -1 ? undefined : around(tabs, at - 1)?.workspace));
	// From outside every project (-1) down leads to the first, up to the last.
	useCommand(NextProject, () => openProject(around(projects, atProject + 1)));
	useCommand(PreviousProject, () => openProject(around(projects, Math.max(atProject, 0) - 1)));
	useCommand(GoToSession, at === -1 ? undefined : (nth) => open(tabs[nth - 1]?.workspace));

	const row =
		project === undefined || session === undefined || bar.form === "phone" ? undefined : (
			<Tabs project={project.workspace} shown={session} tabs={tabs} />
		);
	return <bar.BuiltIn {...bar} title={row ?? bar.title} />;
}

/** The row of `rows` at `index`, going round at both ends. */
function around<Row>(rows: readonly Row[], index: number): Row | undefined {
	return rows[(index + rows.length) % rows.length];
}

const CHILDREN = ["children"] as const;
const MODEL_PROVIDERS = { kind: ModelProvider };
const NO_PROVIDERS: readonly ThingListRow[] = [];

/** The row: one link per session, scrolling sideways, the shown one marked and kept in sight. */
function Tabs({
	project,
	tabs,
	shown,
}: {
	readonly project: WorkspaceId;
	readonly tabs: readonly RolePlaceRow[];
	readonly shown: WorkspaceId;
}) {
	const { t } = useMessages(messages);
	// The marks' facts: the project's children, the list the sidebar holds too.
	const hold = useWorkspace(project, CHILDREN);
	const children = hold.kind === "ready" ? hold.held.data.children.rows : [];
	const listed = useThings(project, MODEL_PROVIDERS);
	const providers = listed.kind === "loading" ? undefined : listed.kind === "ready" ? listed.rows : NO_PROVIDERS;
	const asking = useAsking();
	const [row, setRow] = useState<HTMLElement | null>(null);
	useTitleRowRegion(row);
	// biome-ignore lint/correctness/useExhaustiveDependencies: another tab shown is what scrolls the row.
	useEffect(() => {
		row?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
	}, [row, shown]);
	return (
		<nav aria-label={t("tabs")} className={styles.row} data-session-tabs="" ref={setRow}>
			{tabs.map(({ workspace, name }) => {
				const presence = children.find((child) => child.workspace === workspace)?.presence;
				return (
					<SessionTab
						asks={asking.has(workspace)}
						key={workspace}
						name={name}
						providers={providers}
						session={workspace}
						shown={workspace === shown}
						status={presence?.kind === "present" ? presence : undefined}
					/>
				);
			})}
		</nav>
	);
}
