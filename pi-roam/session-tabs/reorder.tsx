// Dragging a session among its project's, in the tabs or in the sidebar: the browser's own drag of their links, so a drag
// opens nothing, and Pi's drop of a sidebar row into a message works as before. A line shows where it lands.

import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { createPortal } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { Places } from "./places.ts";
import styles from "./web.module.css";

type Moves = Pick<Places, "movableWith" | "move">;
/** A session's element under the pointer: its id, and the box it is drawn in. */
type Item = { readonly session: WorkspaceId; readonly box: Element };
type Drop = { readonly side: "before" | "after"; readonly other: WorkspaceId; readonly line: DOMRect };

/**
 * Lets the sessions inside `area` be reordered along `axis`; `itemAt` finds the one an element belongs to. Answers the
 * line to draw. Listens on the element itself: React's events would come from the menus drawn elsewhere too.
 */
export function useReorder(
	area: HTMLElement | null,
	axis: "x" | "y",
	itemAt: (target: Element) => Item | undefined,
	moves: Moves,
): ReactNode {
	const [line, setLine] = useState<DOMRect>();
	const latest = useRef({ itemAt, moves });
	useEffect(() => {
		latest.current = { itemAt, moves };
	});
	useEffect(() => {
		if (area === null) return;
		let dragged: WorkspaceId | undefined;
		let drop: Drop | undefined;
		const aim = (next: Drop | undefined) => {
			drop = next;
			setLine(next?.line);
		};
		const found = (event: DragEvent) =>
			event.target instanceof Element ? latest.current.itemAt(event.target) : undefined;
		const start = (event: DragEvent) => {
			const session = found(event)?.session;
			dragged = session && latest.current.moves.movableWith(session) ? session : undefined;
		};
		const over = (event: DragEvent) => {
			if (dragged === undefined || event.dataTransfer === null) return;
			const item = found(event);
			// Between two items the last aim holds; over one it can't stand beside there is none.
			if (item !== undefined) {
				const among = latest.current.moves.movableWith(dragged)?.includes(item.session);
				aim(among ? dropBeside(item, axis, event) : undefined);
			}
			if (drop === undefined) return;
			event.preventDefault();
			event.dataTransfer.dropEffect = event.dataTransfer.effectAllowed === "copy" ? "copy" : "move";
		};
		const leave = (event: DragEvent) => {
			if (!(event.relatedTarget instanceof Node && area.contains(event.relatedTarget))) aim(undefined);
		};
		const end = () => {
			dragged = undefined;
			aim(undefined);
		};
		const dropped = (event: DragEvent) => {
			if (dragged === undefined || drop === undefined) return;
			event.preventDefault();
			latest.current.moves.move(dragged, drop.side, drop.other);
			end();
		};
		area.addEventListener("dragstart", start);
		area.addEventListener("dragover", over);
		area.addEventListener("dragleave", leave);
		area.addEventListener("drop", dropped);
		area.addEventListener("dragend", end);
		return () => {
			area.removeEventListener("dragstart", start);
			area.removeEventListener("dragover", over);
			area.removeEventListener("dragleave", leave);
			area.removeEventListener("drop", dropped);
			area.removeEventListener("dragend", end);
		};
	}, [area, axis]);
	if (line === undefined) return null;
	const { left, top, width, height } = line;
	return createPortal(
		<div className={styles.dropLine} data-session-drop="" style={{ left, top, width, height }} />,
		document.body,
	);
}

const LINE_PX = 2;

function dropBeside({ session, box }: Item, axis: "x" | "y", { clientX, clientY }: DragEvent): Drop {
	const { left, top, right, bottom, width, height } = box.getBoundingClientRect();
	const after = axis === "x" ? clientX > left + width / 2 : clientY > top + height / 2;
	const line =
		axis === "x"
			? new DOMRect((after ? right : left) - LINE_PX / 2, top, LINE_PX, height)
			: new DOMRect(left, (after ? bottom : top) - LINE_PX / 2, width, LINE_PX);
	return { side: after ? "after" : "before", other: session, line };
}
