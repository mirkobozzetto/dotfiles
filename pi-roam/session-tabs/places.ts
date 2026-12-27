// Where the person is and where a key leads, read from two things alone: the address and the live list of every place
// (`RolePlaces`). Both are there at once, so keys pressed one after another never wait for a page to load.

import { compareNames, PI_WORKSPACE, type RolePlaceRow, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { plugin, usePageSlot, useRolePlaces } from "@earendil-works/pi-roam/v1/web";
import { useRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { useMemo } from "react";

const web = plugin("mirko.session-tabs");

/** The tabs being closed: gone from the row at the press, before the server archived them. */
export const ClosingTabs = web.pageSlot<readonly WorkspaceId[]>("closing", { initial: [] });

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
	/** The project's tabs, and the shown one's index among them: -1 where no tab shows. */
	readonly tabs: readonly RolePlaceRow[];
	readonly at: number;
};

const EVERY_PLACE = {};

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
	const isSession = rows?.some((row) => row.workspace === shown && row.kind === SessionWorkspace.name);
	return {
		...all,
		shown,
		shownSession: isSession ? shown : undefined,
		project,
		tabs,
		at: tabs.findIndex((tab) => tab.workspace === shown),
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
