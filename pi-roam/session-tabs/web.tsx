// The sessions of the shown session's project as tabs in the window's title bar, and the commands walking through them
// and through the projects.
//
// The row stands in the title's place of the built-in bar (`TitleBarView` replaced, everything else of it kept): the
// one place there that takes the room left over and never folds into ⋯, and the marked tab already names what shows.
// Where an app shares the window's top row (a browser), the row is the chrome's region, so the app draws below it.
// The boards come first and stay put: they are the project's overview.
// Outside a project's sessions and boards, and on a phone, the bar is the built-in one.
// `tab.tsx` draws a session's tab, `account.tsx` its logo, `reorder.tsx` drags it, `sidebar.tsx` does the same for the
// sidebar, `asks.ts` says who waits for an answer, `close.tsx` closes and reopens tabs,
// `full.tsx` shows the conversation alone, `arrive.tsx` opens a new window on the last session, `places.ts` says where
// the person is.

import {
	defineFacet,
	int,
	type RolePlaceRow,
	type ThingListRow,
	Translations,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import {
	type Command,
	Components,
	command,
	componentOf,
	pageHold,
	slotOf,
	type Target,
	useCommand,
	useHost,
	useLinks,
	useMessages,
	useWorkspace,
	ViewColumn2Icon,
} from "@earendil-works/pi-roam/v1/web";
import { TitleBarView, type TitleBarViewProps, useTitleRowRegion } from "@earendil-works/pi-roam/v1/web/chrome";
import { useEffect, useState } from "react";
import { useProviders } from "./account.tsx";
import { ArriveOnLastSession } from "./arrive.tsx";
import { useAsking } from "./asks.ts";
import { CloseKeys, closeCommands } from "./close.tsx";
import { fullView } from "./full.tsx";
import { messages } from "./messages.ts";
import { isMain, LastSession, type Places, usePlaces } from "./places.ts";
import { sessionTabsPlugin } from "./plugin.ts";
import { useReorder } from "./reorder.tsx";
import { sidebar } from "./sidebar.tsx";
import { sidebarKeys } from "./sidebar-keys.tsx";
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

/** The arrows with shift, as Pi moves a pane: no symbol, which another keyboard has elsewhere. */
const MoveRight: Command = {
	id: sessionTabsPlugin.id("move-right"),
	title: messages.message("moveRight"),
	keys: ["ctrl+space shift+right"],
};

const MoveLeft: Command = {
	id: sessionTabsPlugin.id("move-left"),
	title: messages.message("moveLeft"),
	keys: ["ctrl+space shift+left"],
};

/** The project's first board and back: the overview has a key of its own, apart from the sessions'. */
const ToggleBoard: Command = {
	id: sessionTabsPlugin.id("board"),
	title: messages.message("board"),
	icon: ViewColumn2Icon,
	keys: ["ctrl+space b"],
};

/** The nth session, its number the key's args. */
const GoToSession: Command<number> = {
	id: sessionTabsPlugin.id("go-to"),
	title: messages.message("goTo"),
	args: int({ min: 1, max: 9 }),
	keys: Array.from({ length: 9 }, (_, at) => ({ key: `ctrl+space ${at + 1}`, args: at + 1 })),
};

export default defineFacet((host, self) => {
	self.contribute(Translations, messages.translations);
	for (const each of [NextSession, PreviousSession, NextProject, PreviousProject, ToggleBoard, MoveLeft, MoveRight])
		command(self, each);
	command(self, GoToSession);
	closeCommands(self);
	fullView(self);
	sidebarKeys(self);
	pageHold(self, CloseKeys);
	pageHold(self, ArriveOnLastSession);
	self.contribute(Components, [componentOf(TitleBarView, BarWithTabs, { replaces: true })]);
	sidebar(host, self);
});

/** The built-in bar, the tabs in its title's place while there are any (see the file's head). */
function BarWithTabs(bar: TitleBarViewProps) {
	const { projects, project, tabs, at, boards, board, returnTo, movableWith, move } = usePlaces();
	const host = useHost();
	const links = useLinks();
	const atProject = project === undefined ? -1 : projects.indexOf(project);

	const session = tabs[at]?.workspace;
	const projectId = project?.workspace;
	useEffect(() => {
		if (projectId !== undefined && session !== undefined) slotOf(host, LastSession, projectId).set(session);
	}, [host, projectId, session]);

	const open = (tab: RolePlaceRow | undefined) => {
		if (tab !== undefined && tab.workspace !== session) links.open({ kind: "workspace", workspace: tab.workspace });
	};
	const inRow = session !== undefined || board !== undefined;
	const openProject = (next: RolePlaceRow | undefined) => {
		if (next !== undefined && next !== project) links.open({ kind: "workspace", workspace: returnTo(next) });
	};
	// Handled everywhere, also with nowhere to go: unhandled, the arrows would select the message being written.
	// From a board, left of them all, next is the first session and previous the last.
	useCommand(NextSession, () => open(inRow ? around(tabs, at + 1) : undefined));
	useCommand(PreviousSession, () => open(inRow ? around(tabs, Math.max(at, 0) - 1) : undefined));
	// From outside every project (-1) down leads to the first, up to the last.
	useCommand(NextProject, () => openProject(around(projects, atProject + 1)));
	useCommand(PreviousProject, () => openProject(around(projects, Math.max(atProject, 0) - 1)));
	useCommand(GoToSession, inRow ? (nth) => open(tabs[nth - 1]) : undefined);
	// Among the sessions that move, never round: the main one stays first. Handled at an end too, as the arrows above.
	const movable = (session && movableWith(session)) ?? [];
	const before = session && movable[movable.indexOf(session) - 1];
	const after = session && movable[movable.indexOf(session) + 1];
	useCommand(MoveLeft, session && (() => before && move(session, "before", before)));
	useCommand(MoveRight, session && (() => after && move(session, "after", after)));
	const [firstBoard] = boards;
	useCommand(
		ToggleBoard,
		project === undefined || firstBoard === undefined
			? undefined
			: () =>
					links.open(
						board === undefined
							? boardTarget(project.workspace, firstBoard)
							: { kind: "workspace", workspace: returnTo(project) },
					),
	);

	const row =
		projectId === undefined || !inRow || bar.form === "phone" ? undefined : (
			<Tabs
				board={board}
				boards={boards}
				move={move}
				movableWith={movableWith}
				project={projectId}
				shown={session}
				tabs={tabs}
			/>
		);
	return <bar.BuiltIn {...bar} title={row ?? bar.title} />;
}

/** The row of `rows` at `index`, going round at both ends. */
function around<Row>(rows: readonly Row[], index: number): Row | undefined {
	return rows[(index + rows.length) % rows.length];
}

function boardTarget(project: WorkspaceId, { thing }: ThingListRow): Target {
	return { kind: "thing", workspace: project, thing };
}

const CHILDREN = ["children"] as const;

/** The row: the project's boards, which never move, then one link per session, scrolling sideways, the shown one in sight. */
function Tabs({
	project,
	tabs,
	shown,
	boards,
	board,
	movableWith,
	move,
}: {
	readonly project: WorkspaceId;
	readonly tabs: readonly RolePlaceRow[];
	readonly shown: WorkspaceId | undefined;
} & Pick<Places, "boards" | "board" | "movableWith" | "move">) {
	const { t } = useMessages(messages);
	const links = useLinks();
	// The marks' facts: the project's children, the list the sidebar holds too.
	const hold = useWorkspace(project, CHILDREN);
	const children = hold.kind === "ready" ? hold.held.data.children.rows : [];
	const providers = useProviders(project);
	const asking = useAsking();
	const [sessions, setSessions] = useState<HTMLElement | null>(null);
	const line = useReorder(sessions, "x", tabAt, { movableWith, move });
	const [row, setRow] = useState<HTMLElement | null>(null);
	useTitleRowRegion(row);
	// biome-ignore lint/correctness/useExhaustiveDependencies: another tab shown is what scrolls the row.
	useEffect(() => {
		row?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
	}, [row, shown, board]);
	return (
		<nav aria-label={t("tabs")} className={styles.row} data-session-tabs="" ref={setRow}>
			{boards.length === 0 ? null : (
				<div className={styles.boards}>
					{boards.map((each) => (
						<a
							aria-current={each === board ? "page" : undefined}
							className={styles.tab}
							data-board-tab={each.thing}
							href={links.href(boardTarget(project, each))}
							key={each.thing}
							title={each.name}
						>
							<span className={styles.board}>
								<ViewColumn2Icon />
							</span>
							<span className={styles.name}>{each.name || t("unnamedBoard")}</span>
						</a>
					))}
				</div>
			)}
			<div className={styles.sessions} ref={setSessions}>
				{tabs.map((session) => {
					const { workspace, name } = session;
					const presence = children.find((child) => child.workspace === workspace)?.presence;
					return (
						<SessionTab
							asks={asking.has(workspace)}
							key={workspace}
							movable={!isMain(session)}
							name={name}
							providers={providers}
							session={workspace}
							shown={workspace === shown}
							status={presence?.kind === "present" ? presence : undefined}
						/>
					);
				})}
				{line}
			</div>
		</nav>
	);
}

function tabAt(target: Element) {
	const tab = target.closest<HTMLElement>("[data-session-tab]");
	const session = tab?.dataset.sessionTab as WorkspaceId | undefined;
	return tab && session ? { session, box: tab } : undefined;
}
