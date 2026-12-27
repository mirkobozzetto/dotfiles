// Where the person is and where a key leads, read from two things alone: the address and the live list of every place
// (`RolePlaces`). Both are there at once, so keys pressed one after another never wait for a page to load. The kanban
// boards and the widgets living in the shown project itself are its boards: tabs before the sessions', each on a page of
// its own.

import {
	arr,
	compareNames,
	type KindName,
	map,
	nul,
	PI_WORKSPACE,
	type RolePlaceRow,
	type ThingListRow,
	ThingsList,
	union,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { WidgetKind } from "@earendil-works/pi-roam/v1/html-widgets";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { plugin, slotOf, useHeld, useHost, usePageSlot, useRolePlaces } from "@earendil-works/pi-roam/v1/web";
import { useRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { useMemo } from "react";

const web = plugin("mirko.session-tabs");

/** The tabs being closed: gone from the row at the press, before the server archived them. */
export const ClosingTabs = web.pageSlot<readonly WorkspaceId[]>("closing", { initial: [] });

/** The session last shown in a project, by the project, on this device: the one a return to the project opens. */
export const LastSession = web.pageSlot<WorkspaceId | null>("last-session", {
	initial: null,
	stored: { version: 1, schema: union([WorkspaceId, nul()]) },
});

/** The order a person gave each project's sessions on this device; one it doesn't name, a new one, comes after. */
const Order = web.pageSlot<Readonly<Record<string, readonly WorkspaceId[]>>>("order", {
	initial: {},
	stored: { version: 1, schema: map(arr(WorkspaceId)) },
});

/** The projects in the sidebar's order, their tabs, and which project and tab the address names. */
export type Places = {
	readonly projects: readonly RolePlaceRow[];
	readonly sessionsOf: (project: RolePlaceRow) => readonly RolePlaceRow[];
	/** Every live place, the ones being closed too; `undefined` while the list loads. */
	readonly live: ReadonlySet<WorkspaceId> | undefined;
	readonly shown: WorkspaceId | undefined;
	/** The shown place where it is a live session, in a project or not. */
	readonly shownSession: WorkspaceId | undefined;
	readonly project: RolePlaceRow | undefined;
	/** The project's sessions, and the shown one's index among them: -1 where none shows. */
	readonly tabs: readonly RolePlaceRow[];
	readonly at: number;
	/** The project's boards, and the shown one, if any. */
	readonly boards: readonly ThingListRow[];
	readonly board: ThingListRow | undefined;
	/** Where a return to a project leads: the session it was left on, else its main or first one, else its page. */
	readonly returnTo: (project: RolePlaceRow) => WorkspaceId;
	/** The sessions `session` can be moved among, itself one of them: its project's but the main one. */
	readonly movableWith: (session: WorkspaceId) => readonly WorkspaceId[] | undefined;
	/** Puts `session` right before or after `other`, one of those. */
	readonly move: (session: WorkspaceId, side: "before" | "after", other: WorkspaceId) => void;
};

const EVERY_PLACE = {};
const LIST = ["list"] as const;
/** `ThingsList`'s word for no filter. */
const EVERY_KIND = "" as KindName;
/** What counts as a board, the first kind first. Kanbanestrator's by its name alone: that plugin may not be installed. */
const BOARD_KINDS: readonly string[] = ["mitsuhiko.kanbanestrator.board", WidgetKind.name];
const NO_BOARDS: readonly ThingListRow[] = [];

export function usePlaces(): Places {
	const list = useRolePlaces(PI_WORKSPACE, EVERY_PLACE);
	const rows = list.kind === "ready" ? list.rows : undefined;
	const [closing] = usePageSlot(ClosingTabs);
	const [order, setOrder] = usePageSlot(Order);
	const route = useRoute();
	const all = useMemo(() => {
		const projects = (rows ?? []).filter((row) => row.kind === Project.name).sort(byPath);
		const sessions = new Map<WorkspaceId, RolePlaceRow[]>(projects.map((row) => [row.workspace, []]));
		for (const row of rows ?? []) {
			const parent = row.path.at(-2)?.workspace;
			if (row.kind !== SessionWorkspace.name || parent === undefined || closing.includes(row.workspace)) continue;
			sessions.get(parent)?.push(row);
		}
		for (const [project, each] of sessions) each.sort(byOrder(order[project] ?? []));
		return {
			projects,
			sessionsOf: (project: RolePlaceRow) => sessions.get(project.workspace) ?? [],
			live: rows && new Set(rows.map((row) => row.workspace)),
		};
	}, [rows, closing, order]);
	const shown = route.kind === "target" || route.kind === "at" ? route.target.workspace : undefined;
	const project = all.projects.find(
		(each) => each.workspace === shown || all.sessionsOf(each).some((session) => session.workspace === shown),
	);
	const tabs = project === undefined ? [] : all.sessionsOf(project);
	const host = useHost();
	const returnTo = (to: RolePlaceRow) => {
		const sessions = all.sessionsOf(to);
		const last = slotOf(host, LastSession, to.workspace).read();
		return (sessions.find((each) => each.workspace === last) ?? sessions[0] ?? to).workspace;
	};
	const projectOf = (session: WorkspaceId) =>
		all.projects.find((each) => all.sessionsOf(each).some((row) => row.workspace === session));
	const movableWith = (session: WorkspaceId) => {
		const home = projectOf(session);
		const ids = home && all.sessionsOf(home).flatMap((row) => (isMain(row) ? [] : row.workspace));
		return ids?.includes(session) ? ids : undefined;
	};
	const move = (session: WorkspaceId, side: "before" | "after", other: WorkspaceId) => {
		const home = projectOf(session);
		const others = movableWith(session)?.filter((each) => each !== session);
		const beside = others?.indexOf(other) ?? -1;
		if (home === undefined || others === undefined || beside === -1) return;
		const next = others.toSpliced(beside + (side === "after" ? 1 : 0), 0, session);
		setOrder((now) => ({ ...now, [home.workspace]: next }));
	};
	const things = useHeld(
		ThingsList,
		project && { workspace: project.workspace, kind: EVERY_KIND, from: "here" },
		LIST,
	);
	const listed = things.kind === "ready" ? things.held.data.list.rows : NO_BOARDS;
	const boards = useMemo(() => {
		const kindOf = ({ kind }: ThingListRow) => BOARD_KINDS.indexOf(kind);
		return listed
			.filter((each) => kindOf(each) !== -1)
			.sort((a, b) => kindOf(a) - kindOf(b) || (a.thing < b.thing ? -1 : 1));
	}, [listed]);
	const thing =
		(route.kind === "target" || route.kind === "at") && route.target.kind === "thing"
			? route.target.thing
			: undefined;
	const isSession = rows?.some((row) => row.workspace === shown && row.kind === SessionWorkspace.name);
	return {
		...all,
		shown,
		shownSession: isSession ? shown : undefined,
		project,
		tabs,
		at: tabs.findIndex((tab) => tab.workspace === shown),
		boards,
		board: boards.find((each) => each.thing === thing),
		returnTo,
		movableWith,
		move,
	};
}

/** The sidebar's order: by name at each level, a project before those inside it. */
function byPath(a: RolePlaceRow, b: RolePlaceRow): number {
	for (const [level, step] of a.path.entries()) {
		const other = b.path[level];
		if (other === undefined) return 1;
		if (step.workspace !== other.workspace) return compareNames(step, other);
	}
	return a.path.length - b.path.length;
}

/**
 * The main session first, then those of `order` in it, then the oldest first: a row has no date, but the server mints
 * ids in time order (UUIDv7).
 */
function byOrder(order: readonly WorkspaceId[]) {
	const rank = ({ workspace }: RolePlaceRow) => (order.includes(workspace) ? order.indexOf(workspace) : order.length);
	return (a: RolePlaceRow, b: RolePlaceRow) =>
		Number(isMain(b)) - Number(isMain(a)) || rank(a) - rank(b) || (a.workspace < b.workspace ? -1 : 1);
}

/** Whether a session is its project's main one, by its name's last word ("PI principal"). */
export function isMain({ name }: RolePlaceRow): boolean {
	return /\bprincipal\s*$/i.test(name);
}
