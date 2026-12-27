// A picture attached to a message, in place of its chip: in a sent message at its proportions, 240 px high at most; in
// the message being written a small one. Only the chip's inside is drawn here: the button around it, with its press (the
// full screen), its drag and its copy, is Pi's. Any other mention, a picture named in an answer, one the agent could not
// read and one that can't be loaded are drawn by the built-in chip.
//
// A sent picture loads once it is about a screen away. Its place is kept meanwhile: its own when its size is known on
// this device (it was seen here, or written here), else a fixed one that it leaves only out of sight.

import { Chip } from "@earendil-works/elanor-react";
import type { JsonValue, WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { Files } from "@earendil-works/pi-roam/v1/files";
import { useAction, useHeld, useHost } from "@earendil-works/pi-roam/v1/web";
import type { ChipProps } from "@earendil-works/pi-roam/v1/web/mentions";
import {
	Component,
	type ReactNode,
	useCallback,
	useEffect,
	useEffectEvent,
	useLayoutEffect,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import { FAILED, type Picture, type Pictures, type PictureState, pictureAt } from "./pictures.ts";
import { boxOf, rememberedSize, rememberSize } from "./sizes.ts";
import { type FileSubject, uploaded } from "./uploads.ts";
import styles from "./web.module.css";
import type { Chip as ChipComponent, FileChipParts } from "./wrap.ts";

type Drawn = {
	readonly chip: ChipProps<JsonValue>;
	readonly file: FileSubject;
	readonly pictures: Pictures;
	/** The built-in chip. */
	readonly plain: ReactNode;
};

/** The `file` type's chip with attached pictures as thumbnails. */
export function pictureChip({ BuiltIn, isPicture }: FileChipParts, pictures: Pictures): ChipComponent {
	return function PictureChip(chip) {
		const plain = <BuiltIn {...chip} />;
		const { subject, label, outcome, place } = chip;
		const file = uploaded(subject, label);
		// The built-in chip says why the agent can't read a file.
		const warned = outcome === "unavailable" || outcome === "failed";
		if (file === undefined || warned || !isPicture(subject, label)) return plain;
		const Drawing = place === "composer" ? Written : Sent;
		return (
			<OrPlain plain={plain}>
				<Drawing chip={chip} file={file} pictures={pictures} plain={plain} />
			</OrPlain>
		);
	};
}

/** Its children, or the built-in chip once they threw. */
class OrPlain extends Component<{ readonly plain: ReactNode; readonly children: ReactNode }, { failed: boolean }> {
	override state = { failed: false };

	static getDerivedStateFromError() {
		return { failed: true };
	}

	override render(): ReactNode {
		return this.state.failed ? this.props.plain : this.props.children;
	}
}

/** In the message being written: the built-in chip until the picture is there, then a small thumbnail. */
function Written({ chip, file, pictures, plain }: Drawn) {
	const state = usePicture(pictures, file, chip.where.workspace, true);
	if (state.kind !== "loaded") return plain;
	const { WithTooltip, label } = chip;
	return (
		<WithTooltip
			render={
				<Chip.Root
					className={styles.written}
					data-chat-image="written"
					data-chip-kind="mention"
					density="compact"
					variant="outline"
				/>
			}
			tooltip={label}
		>
			<img alt={label} draggable={false} src={state.picture.src} />
		</WithTooltip>
	);
}

/** Where a chip in the transcript is: not known until it is in the page, then a sent message, or elsewhere. */
type Place = "unknown" | "message" | "elsewhere";

/** In the transcript: a thumbnail in a sent message, the built-in chip elsewhere (an answer naming an attached file). */
function Sent(drawn: Drawn) {
	const [place, setPlace] = useState<Place>("unknown");
	const probe = useRef<HTMLSpanElement>(null);
	// Before the first paint: a chip's props don't say what it is in.
	useLayoutEffect(() => {
		const inMessage =
			probe.current !== null &&
			probe.current.closest("[data-transcript-user]") !== null &&
			probe.current.closest("[data-transcript-agent-output]") === null;
		setPlace(inMessage ? "message" : "elsewhere");
	}, []);
	if (place === "message") return <Thumbnail {...drawn} />;
	if (place === "elsewhere") return drawn.plain;
	return (
		<>
			{drawn.plain}
			<span hidden ref={probe} />
		</>
	);
}

/** A sent picture: its place kept, its picture loaded once near, the built-in chip when it can't be. */
function Thumbnail({ chip, file, pictures, plain }: Drawn) {
	const host = useHost();
	const frame = useRef<HTMLSpanElement>(null);
	const [near, setNear] = useState(false);
	const state = usePicture(pictures, file, chip.where.workspace, near);
	const picture = state.kind === "loaded" ? state.picture : undefined;
	const [size, setSize] = useState(() => picture ?? rememberedSize(host, keyOf(file)));
	const failed = state.kind === "failed";
	useEffect(() => {
		if (near || frame.current === null) return;
		return whenSeen(frame.current, "100%", (seen) => seen && setNear(true));
	}, [near]);
	// A picture of another size than the place kept: it takes its own place out of sight, so nothing moves under the
	// reader's eyes.
	const settled = picture === undefined || (size?.width === picture.width && size.height === picture.height);
	useEffect(() => {
		if (settled || picture === undefined || frame.current === null) return;
		return whenSeen(frame.current, "0px", (seen) => !seen && setSize(picture));
	}, [settled, picture]);
	useLayoutEffect(() => {
		if (!failed && frame.current !== null) return onLinesOfItsOwn(frame.current);
	}, [failed]);
	if (failed) return plain;
	const { WithTooltip, label } = chip;
	const box = boxOf(size);
	return (
		<WithTooltip
			render={
				<span
					className={styles.sent}
					data-chat-image={state.kind}
					data-mention-type="pi.files.file"
					ref={frame}
					style={{ inlineSize: `${box.width}px`, aspectRatio: `${box.width} / ${box.height}` }}
				/>
			}
			tooltip={label}
		>
			{/* What a screen reader hears, and the words the browser's own copy gives. */}
			<span className={styles.unseen}>{`@${label}`}</span>
			{picture === undefined ? null : <img alt="" draggable={false} src={picture.src} />}
		</WithTooltip>
	);
}

/** Nothing of the machine's files is followed: only their downloads are asked. */
const NO_READ = [] as const;

const keyOf = ({ machine, path }: FileSubject) => `${machine}:${path}`;

/** `file`'s picture, loaded once `wanted` through the machine's `Files` as the reader reaches them from `workspace`. */
function usePicture(pictures: Pictures, file: FileSubject, workspace: WorkspaceId, wanted: boolean): PictureState {
	const host = useHost();
	const key = keyOf(file);
	const subscribe = useCallback((changed: () => void) => pictures.subscribe(key, changed), [pictures, key]);
	const state = useSyncExternalStore(subscribe, () => pictures.state(key));
	useEffect(() => (wanted ? pictures.use(key) : undefined), [pictures, key, wanted]);
	const missing = wanted && (state.kind === "idle" || state.kind === "loading");
	const hold = useHeld(Files, missing ? { workspace, machine: file.machine as MachineId } : undefined, NO_READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const { overlap } = useAction(held);
	const load = useEffectEvent((files: NonNullable<typeof held>["plain"]) =>
		pictures.load(key, async (): Promise<Picture | undefined> => {
			const answer = await overlap(async (ctx) => {
				const { url } = await files.download({ path: file.path, lasts: "once" }, ctx);
				return pictureAt(url, ctx.abortSignal);
			});
			return answer.kind === "done" ? answer.value : undefined;
		}),
	);
	const files = held?.plain;
	const idle = state.kind === "idle";
	useEffect(() => {
		if (missing && idle && files !== undefined) void load(files);
	}, [missing, idle, files]);
	const picture = state.kind === "loaded" ? state.picture : undefined;
	useEffect(() => {
		if (picture !== undefined) rememberSize(host, key, picture);
	}, [host, key, picture]);
	return missing && (hold.kind === "failed" || hold.kind === "unavailable") ? FAILED : state;
}

/** Tells `changed` whether `element` is within `margin` of what its scroller shows, now and as it changes. */
function whenSeen(element: Element, margin: string, changed: (seen: boolean) => void): () => void {
	let root = element.parentElement;
	while (root !== null && !/auto|scroll/.test(getComputedStyle(root).overflowY)) root = root.parentElement;
	const observer = new IntersectionObserver(
		(entries) => {
			const last = entries.at(-1);
			if (last !== undefined) changed(last.isIntersecting);
		},
		{ root, rootMargin: `${margin} 0px` },
	);
	observer.observe(element);
	return () => observer.disconnect();
}

/**
 * Puts the thumbnail `frame` on lines of its own in its message: a line break where words or another mention come right
 * before or after it, none between two thumbnails, which stand side by side. The breaks are elements beside React's
 * own, which never change in a sent message; the answered function takes them away.
 */
function onLinesOfItsOwn(frame: Element): (() => void) | undefined {
	const button = frame.parentElement;
	if (button === null) return undefined;
	const breaks: Element[] = [];
	const before = neighbour(button, "previousSibling");
	if (before !== undefined && !before.endsWith("\n")) {
		breaks.push(lineBreak("before"));
		button.before(breaks.at(-1)!);
	}
	const after = neighbour(button, "nextSibling");
	if (after !== undefined && !after.startsWith("\n")) {
		breaks.push(lineBreak(after.startsWith(" ") ? "after-space" : "after"));
		button.after(breaks.at(-1)!);
	}
	return () => {
		for (const each of breaks) each.remove();
	};
}

function lineBreak(kind: "before" | "after" | "after-space"): Element {
	const element = document.createElement("span");
	element.className = styles.break!;
	element.dataset.chatImageBreak = kind;
	return element;
}

/** The text of what comes next to `button`, blanks and breaks passed over; `undefined` for a thumbnail or nothing. */
function neighbour(button: Element, side: "previousSibling" | "nextSibling"): string | undefined {
	for (let node = button[side]; node !== null; node = node[side]) {
		if (node instanceof HTMLElement) {
			if (node.dataset.chatImageBreak !== undefined) continue;
			return node.querySelector(":scope > [data-chat-image]") === null ? (node.textContent ?? "") : undefined;
		}
		const text = node.textContent ?? "";
		if (text.trim() !== "") return text;
	}
	return undefined;
}
