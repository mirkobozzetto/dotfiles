// The sidebar's sessions as the tabs show them: their account's logo before the name, a project's in the tabs' order, and
// a drag to reorder them. All of it is here: without `sidebar(host, self)` in web.tsx, the sidebar is Pi's own.
//
// Pi's list is wrapped in place (`wrap.ts`) and drawn by Pi, over a model whose two answers change: how a session's row
// starts, and the order of a level's sessions. Whatever is not shaped as in 1.12 leaves Pi's list as it is.

import {
	contribute,
	type FacetHost,
	type FacetSelf,
	type PiRoamPrincipal,
	type WorkspaceId,
	type Writable,
} from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { Components, pageHold, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { type RailModel, type RailRow, RailView } from "@earendil-works/pi-roam/v1/web/coding";
import { type ComponentType, useLayoutEffect, useMemo, useState } from "react";
import { AccountLogo, useAccount, useProviders } from "./account.tsx";
import { usePlaces } from "./places.ts";
import { sessionTabsPlugin } from "./plugin.ts";
import { useReorder } from "./reorder.tsx";
import { SidebarStays } from "./sidebar-keys.tsx";
import styles from "./web.module.css";
import { wrapIn } from "./wrap.ts";

type RailProps = { readonly model: RailModel };

export function sidebar(host: FacetHost<PiRoamPrincipal>, self: FacetSelf): void {
	// This plugin's own components: always none. A new empty list makes the registry's value anew, so a sidebar drawn
	// before the wrap draws again.
	let entries: Writable<readonly never[]> | undefined;
	contribute(host, sessionTabsPlugin.id("redraw"), (object) => {
		entries = object.writable<readonly never[]>([]);
		object.contribute(Components, entries);
	});
	const redraw = () => {
		try {
			entries?.set([]);
		} catch {
			// Its object ended: its entries left the registry, whose readers drew again for that.
		}
	};
	pageHold(self, function SidebarHold() {
		const entry = useRegistry(Components)?.get(RailView.name)?.value;
		useLayoutEffect(() => {
			const undo = wrapIn<(props: RailProps) => unknown>(entry, "component", (builtIn, holds) => {
				const BuiltIn = builtIn as ComponentType<RailProps>;
				return (props) =>
					holds() && isKnown(props.model) ? <Arranged {...props} BuiltIn={BuiltIn} /> : <BuiltIn {...props} />;
			});
			if (undo === undefined) return;
			redraw();
			return () => {
				undo();
				redraw();
			};
		}, [entry]);
		return null;
	});
}

function isKnown(model: Partial<RailModel> | undefined): model is RailModel {
	return (
		typeof model?.level === "function" &&
		typeof model.look === "function" &&
		Object.getPrototypeOf(model) === Object.prototype
	);
}

/** Pi's own list over the changed model, in an element of no box that hears its drags. */
function Arranged({ model, BuiltIn }: RailProps & { readonly BuiltIn: ComponentType<RailProps> }) {
	const { projects, sessionsOf, movableWith, move } = usePlaces();
	const [area, setArea] = useState<HTMLElement | null>(null);
	const arranged = useMemo((): RailModel => {
		const rankOf = new Map<WorkspaceId, number>();
		for (const project of projects)
			for (const [rank, { workspace }] of sessionsOf(project).entries()) rankOf.set(workspace, rank);
		return {
			...model,
			level: (held) => {
				const level = model.level(held);
				if (!Array.isArray(level?.sessions) || !projects.some((each) => each.workspace === level.workspace))
					return level;
				const rank = (row: RailRow) => rankOf.get(row.workspace) ?? Number.MAX_SAFE_INTEGER;
				return { ...level, sessions: level.sessions.toSorted((a, b) => rank(a) - rank(b)) };
			},
			look: (row) => {
				const look = model.look(row);
				if (!isSession(row)) return look;
				// Its fold, where it has one, keeps its place: the logo at rest, the chevron on hover, as a project's icon.
				return {
					...look,
					lead: look.lead === "disclosure" ? "fold" : "icon",
					icon: { kind: "row", component: SessionLogo },
				};
			},
		};
	}, [model, projects, sessionsOf]);
	const line = useReorder(area, "y", rowAt, { movableWith, move });
	return (
		<div className={styles.sidebar} ref={setArea}>
			<SidebarStays />
			<BuiltIn model={arranged} />
			{line}
		</div>
	);
}

function isSession(row: RailRow): boolean {
	return row.kind === "workspace" && row.workspaceKind === SessionWorkspace.name && row.presence.kind === "present";
}

function rowAt(target: Element) {
	const link = target.closest("li")?.querySelector<HTMLElement>("[data-coding-row]");
	const session = link?.dataset.codingRow as WorkspaceId | undefined;
	return link && session ? { session, box: link.parentElement ?? link } : undefined;
}

function SessionLogo({ row }: { readonly row: RailRow }) {
	const place = row.path.at(-2) ?? row.workspace;
	const { account } = useAccount(row.workspace, useProviders(place));
	return <AccountLogo account={account} />;
}
