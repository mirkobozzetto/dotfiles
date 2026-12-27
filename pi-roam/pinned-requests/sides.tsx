// The two wrapped parts of Pi's cards: the conversation's own card tells whether it is in sight, and a question's form
// shares what is typed in it with the other card's.

import type { JsonValue } from "@earendil-works/pi-roam/v1";
import type { RequestCard, RequestFormProps } from "@earendil-works/pi-roam/v1/web";
import {
	type ComponentProps,
	type ComponentType,
	createContext,
	useContext,
	useEffect,
	useRef,
	useSyncExternalStore,
} from "react";
import type { Shared, Side } from "./shared.ts";
import styles from "./web.module.css";

/** Where a card is drawn. */
export const SideContext = createContext<Side>("thread");

type CardProps = ComponentProps<typeof RequestCard>;

export function followedCard(BuiltIn: ComponentType<CardProps>, holds: () => boolean, shared: Shared) {
	return function CardOnASide(props: CardProps) {
		const side = useContext(SideContext);
		// The same elements whether the wrap holds or not: a card is not drawn anew as the plugin goes.
		return <Followed BuiltIn={BuiltIn} on={side === "thread" && holds()} props={props} shared={shared} />;
	};
}

function Followed({
	BuiltIn,
	on,
	props,
	shared,
}: {
	readonly BuiltIn: ComponentType<CardProps>;
	readonly on: boolean;
	readonly props: CardProps;
	readonly shared: Shared;
}) {
	const place = useRef<HTMLDivElement>(null);
	const { request } = props;
	useEffect(() => {
		const card = place.current?.firstElementChild;
		if (on && request !== undefined && card) return shared.watch(request, card);
	}, [on, request, shared]);
	return (
		<div className={styles.contents} ref={place}>
			<BuiltIn {...props} />
		</div>
	);
}

export type FormProps = RequestFormProps<JsonValue, JsonValue>;

export function sharedForm(BuiltIn: ComponentType<FormProps>, holds: () => boolean, shared: Shared) {
	return function FormOnASide(props: FormProps) {
		return holds() ? <SharedForm BuiltIn={BuiltIn} props={props} shared={shared} /> : <BuiltIn {...props} />;
	};
}

function SharedForm({
	BuiltIn,
	props,
	shared,
}: {
	readonly BuiltIn: ComponentType<FormProps>;
	readonly props: FormProps;
	readonly shared: Shared;
}) {
	const side = useContext(SideContext);
	const { request, status } = props;
	const start = useSyncExternalStore(shared.subscribe, () => shared.start(request, side));
	const draft = useSyncExternalStore(shared.subscribe, () => shared.draft(request));
	useEffect(() => {
		if (status !== "open") shared.forget(request);
	}, [shared, request, status]);
	const typed = () => shared.typed(request, side);
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: it only hears what its form's own controls get.
		<div className={styles.contents} onClickCapture={typed} onInputCapture={typed} onKeyDownCapture={typed}>
			<BuiltIn
				{...props}
				draft={draft ?? props.draft}
				key={start}
				setDraft={(value) => {
					shared.setDraft(request, value);
					props.setDraft(value);
				}}
			/>
		</div>
	);
}
