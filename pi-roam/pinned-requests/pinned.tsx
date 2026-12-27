// The request above the message box: one line, or Pi's own card under it. The card stays mounted while the request is
// open, out of sight when folded or when the conversation shows its own: its height is known before it shows, and a
// sheet opened from it stays open.

import { Button, IconButton, Link } from "@earendil-works/elanor-react";
import type { RequestId } from "@earendil-works/pi-roam/v1";
import {
	ChevronRightIcon,
	ExpandLessIcon,
	ExpandMoreIcon,
	RequestCard,
	useComponent,
	useMessages,
	useRequest,
} from "@earendil-works/pi-roam/v1/web";
import { AskElevation, ThingRequestForm } from "@earendil-works/pi-roam/v1/web/kit";
import { type SessionComposerProps, TranscriptEntryLink } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { messages } from "./messages.ts";
import { type OpenRequest, useOpenRequests } from "./open-requests.ts";
import { SideContext } from "./sides.tsx";
import type { Shared } from "./shared.ts";
import styles from "./web.module.css";

/** How long a card is out of sight before it is pinned: a scroll past it, or a page still loading, pins nothing. */
const AWAY = 250;

export function Pinned({ session, conversation, shared }: SessionComposerProps & { readonly shared: Shared }) {
	const open = useOpenRequests(session, conversation);
	useSyncExternalStore(shared.subscribe, shared.version);
	const away = open.filter(({ request }) => !shared.seen(request));
	const awayIds = away.map(({ request }) => request).join(" ");
	const [settled, setSettled] = useState("");
	useEffect(() => {
		const timer = setTimeout(() => setSettled(awayIds), AWAY);
		return () => clearTimeout(timer);
	}, [awayIds]);
	const pinned = away.filter(({ request }) => settled.split(" ").includes(request));
	const [chosen, setChosen] = useState<RequestId>();
	// By hand, or by their height at first.
	const [folds, setFolds] = useState<Readonly<Record<string, boolean>>>({});
	const last = useRef<RequestId>(undefined);
	const shown = pinned.find(({ request }) => request === chosen) ?? pinned[0];
	// Out of sight, the last one shown stays mounted, else the next to come.
	const mounted = shown ?? open.find(({ request }) => request === last.current) ?? away[0];
	useEffect(() => {
		last.current = mounted?.request;
	});
	if (mounted === undefined) return null;
	const at = pinned.indexOf(mounted);
	return (
		<One
			fold={(folded) => setFolds((before) => ({ ...before, [mounted.request]: folded }))}
			folded={folds[mounted.request]}
			key={mounted.request}
			next={() => setChosen(pinned[(at + 1) % pinned.length]?.request)}
			of={pinned.length}
			open={mounted}
			position={at + 1}
			shared={shared}
			shown={shown !== undefined}
		/>
	);
}

function One({
	open: { request, type, at },
	shown,
	folded,
	fold,
	position,
	of,
	next,
	shared,
}: {
	readonly open: OpenRequest;
	readonly shown: boolean;
	/** `undefined`: its height is not known yet. */
	readonly folded: boolean | undefined;
	readonly fold: (folded: boolean) => void;
	readonly position: number;
	readonly of: number;
	readonly next: () => void;
	readonly shared: Shared;
}) {
	const { t } = useMessages(messages);
	const card = useRef<HTMLDivElement>(null);
	const [focus, setFocus] = useState(false);
	const onDecide = useEffectEvent(fold);
	useLayoutEffect(() => {
		if (shown) shared.shows(request, "pinned");
	}, [shown, request, shared]);
	const undecided = folded === undefined;
	useEffect(() => {
		const box = card.current;
		if (!undecided || box === null) return;
		// Once, as soon as the card has its buttons: a field that grows as one types folds nothing.
		const decide = () => {
			if (box.querySelector("button") !== null) onDecide(box.scrollHeight > innerHeight / 5);
		};
		const observer = new MutationObserver(decide);
		observer.observe(box, { childList: true, subtree: true });
		decide();
		return () => observer.disconnect();
	}, [undecided]);
	const unfolded = shown && folded === false;
	useEffect(() => {
		if (!focus || !unfolded) return;
		setFocus(false);
		// Not on a touch screen, where a field would raise the keyboard.
		if (!matchMedia("(pointer: coarse)").matches)
			card.current?.querySelector<HTMLElement>("[role=radio], textarea, input, button[type=submit]")?.focus();
	}, [focus, unfolded]);
	// These two answer in a sheet, which the last button of Pi's card opens.
	const inSheet = type === AskElevation.name || type === ThingRequestForm.name;
	const answer = () => {
		const review = inSheet ? [...(card.current?.querySelectorAll("button") ?? [])].at(-1) : undefined;
		if (review !== undefined) {
			review.click();
			return;
		}
		fold(false);
		setFocus(true);
	};
	return (
		<section
			aria-label={t("region")}
			className={styles.pinned}
			data-pinned-request={shown ? request : undefined}
			data-unfolded={unfolded ? "" : undefined}
			ref={shown ? shared.place : undefined}
		>
			{shown ? (
				<div className={styles.line}>
					<IconButton
						aria-expanded={unfolded}
						aria-label={t(unfolded ? "collapse" : "expand")}
						data-pinned-fold=""
						onClick={() => fold(unfolded)}
					>
						{unfolded ? <ExpandMoreIcon /> : <ExpandLessIcon />}
					</IconButton>
					<ToCard at={at}>
						{unfolded ? t("toCard") : <Title at={at} request={request} />}
					</ToCard>
					{of > 1 ? (
						<span className={styles.position}>
							<span data-pinned-position="">{t("position", position, of)}</span>
							<IconButton aria-label={t("next")} data-pinned-next="" onClick={next}>
								<ChevronRightIcon />
							</IconButton>
						</span>
					) : null}
					{unfolded ? null : (
						<Button data-pinned-answer="" density="compact" onClick={answer}>
							{t(inSheet ? "review" : "answer")}
						</Button>
					)}
				</div>
			) : null}
			<div className={unfolded ? styles.card : styles.away} inert={!unfolded} ref={card}>
				<SideContext value="pinned">
					<RequestCard at={at} request={request} />
				</SideContext>
			</div>
		</section>
	);
}

/** The request's words, as Pi's card heads them. */
function Title({ request, at }: Pick<OpenRequest, "request" | "at">) {
	const { shown, renderDescription } = useRequest(request, { at });
	return shown === undefined ? null : renderDescription(shown);
}

/** Its words as the way to the card in the conversation. */
function ToCard({ at, children }: Pick<OpenRequest, "at"> & { readonly children: ReactNode }) {
	const linked = useComponent(TranscriptEntryLink) !== undefined;
	const entry = Number(at.entry);
	if (!linked || !Number.isSafeInteger(entry)) return <span className={styles.title}>{children}</span>;
	return (
		<TranscriptEntryLink conversation={at.conversation} entry={entry as never} session={at.session}>
			{(href) => (
				<Link
					className={styles.title}
					// Leads there again from the same address.
					data-pi-roam-reactivate=""
					data-pinned-title=""
					href={href}
					variant="inherit"
				>
					{children}
				</Link>
			)}
		</TranscriptEntryLink>
	);
}
