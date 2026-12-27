// Where the person is and where a key leads, read from two things alone: the address and the live list of every place
// (`RolePlaces`). Both are there at once, so keys pressed one after another never wait for a page to load. The widgets
// living in the shown project itself are its boards: tabs before the sessions', each on a page of its own.

import {
	compareNames,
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
};

const EVERY_PLACE = {};
const LIST = ["list"] as const;
const NO_BOARDS: readonly ThingListRow[] = [];

export function usePlaces(): Places {
	const list = useRolePlaces(PI_WORKSPACE, EVERY_PLACE);
	const rows = list.kind === "ready" ? list.rows : undefined;
	const [closing] = usePageSlot(ClosingTabs);
	const route = useRoute();
	const all = useMemo(() => {
		const projects = (rows ?? []).filter((row) => row.kind === Project.name).sort(byPath);
		const sessions = new Map<WorkspaceId, RolePlaceRow[]>(projects.map((row) => [row.workspace, []]));
		for (const row of rows ?? []) {
			const parent = row.path.at(-2)?.workspace;
			if (row.kind !== SessionWorkspace.name || parent === undefined || closing.includes(row.workspace)) continue;
			sessions.get(parent)?.push(row);
		}
		for (const each of sessions.values()) each.sort(byAge);
		return {
			projects,
			sessionsOf: (project: RolePlaceRow) => sessions.get(project.workspace) ?? [],
			live: rows && new Set(rows.map((row) => row.workspace)),
		};
	}, [rows, closing]);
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
	const widgets = useHeld(
		ThingsList,
		project && { workspace: project.workspace, kind: WidgetKind.name, from: "here" },
		LIST,
	);
	const listed = widgets.kind === "ready" ? widgets.held.data.list.rows : NO_BOARDS;
	const boards = useMemo(() => [...listed].sort((a, b) => (a.thing < b.thing ? -1 : 1)), [listed]);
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

/** The main session first, then the oldest first: a row has no date, but the server mints ids in time order (UUIDv7). */
function byAge(a: RolePlaceRow, b: RolePlaceRow): number {
	return Number(isMain(b)) - Number(isMain(a)) || (a.workspace < b.workspace ? -1 : 1);
}

/** Whether a session is its project's main one, by its name's last word ("PI principal"). */
export function isMain({ name }: RolePlaceRow): boolean {
	return /\bprincipal\s*$/i.test(name);
}
