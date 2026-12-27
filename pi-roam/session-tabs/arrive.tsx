// A page load that starts at "/" (the Mac app's new window) shows the session last shown on this device, not Home.
//
// Only the load's own address counts, read once: every later way to "/" (a click, Back, a command, the app's Home) is a
// move within the page and shows Home. Any other address is left alone, Home's own (`/?app=...`, a reload there) too.

import { checkValue, nul, obj, type Static, str, union, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { homePath, plugin, redirect, useLinks, usePageSlot } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useLayoutEffect } from "react";
import { isMain, usePlaces } from "./places.ts";

const LastShown = obj({ session: WorkspaceId, project: union([WorkspaceId, nul()]), address: str() });
type LastShown = Static<typeof LastShown>;

/**
 * Browser storage of our own, not a page slot: a slot is read once the server said who the person is, and Home would
 * draw before that. It holds ids only; a session the person can't open falls back below.
 */
const STORAGE_KEY = "mirko.session-tabs.last-shown";

/** This load's arrival: `undefined` until looked at, then the session it was sent to until known live, then `null`. */
const Arrival = plugin("mirko.session-tabs").pageSlot<LastShown | null | undefined>("arrival", { initial: undefined });

/** Remembers the shown session, and sends the page load there; draws nothing. */
export function ArriveOnLastSession() {
	const { live, shown, shownSession, project, projects, sessionsOf } = usePlaces();
	const [arrival, setArrival] = usePageSlot(Arrival);
	const links = useLinks();

	// Before the first paint, and before the server can say which app draws Home.
	useLayoutEffect(() => {
		if (arrival !== undefined) return;
		const last = location.pathname + location.search === homePath([]) ? read() : undefined;
		setArrival(last ?? null);
		if (last !== undefined) redirect(last.address);
	}, [arrival, setArrival]);

	// Archived or gone meanwhile: its project's main session, else the newest one, else Home.
	useEffect(() => {
		if (arrival === undefined || arrival === null || live === undefined) return;
		setArrival(null);
		if (live.has(arrival.session) || shown !== arrival.session) return;
		const home = projects.find((each) => each.workspace === arrival.project);
		const sessions = home === undefined ? [] : sessionsOf(home);
		const next = sessions.find(isMain) ?? sessions.at(-1);
		if (next === undefined) redirect(homePath([]));
		else links.replace({ kind: "workspace", workspace: next.workspace });
	}, [arrival, setArrival, live, shown, projects, sessionsOf, links]);

	const projectId = project?.workspace ?? null;
	useEffect(() => {
		if (shownSession === undefined) return;
		const address = links.href({ kind: "workspace", workspace: shownSession });
		write({ session: shownSession, project: projectId, address });
	}, [links, shownSession, projectId]);
	return null;
}

function read(): LastShown | undefined {
	try {
		const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
		if (checkValue(LastShown, value) !== undefined) return undefined;
		const last = value as LastShown;
		// A path of this Pi's only: `//host` would name another place.
		return /^\/(?!\/)/.test(last.address) ? last : undefined;
	} catch {
		return undefined;
	}
}

function write(last: LastShown): void {
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(last));
	} catch {
		// Storage refused or full: the next window opens on Home.
	}
}
