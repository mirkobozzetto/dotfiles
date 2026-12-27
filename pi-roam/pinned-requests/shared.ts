// What a request's two cards share, the one in the conversation and the pinned one: whether the first is in sight, and
// what was typed in either. Both stay mounted while the page draws them, each with a form that keeps its own words, so
// the one coming into sight starts again from what was typed in the other.

import type { JsonValue, RequestId } from "@earendil-works/pi-roam/v1";

export type Side = "thread" | "pinned";

const other = { thread: "pinned", pinned: "thread" } as const;

export class Shared {
	/** The pinned line and its card while they show. */
	readonly place: { current: HTMLElement | null } = { current: null };
	readonly #seen = new Set<RequestId>();
	readonly #drafts = new Map<RequestId, JsonValue>();
	/** The side typed in since the other last came into sight. */
	readonly #typed = new Map<RequestId, Side>();
	readonly #starts = new Map<string, number>();
	readonly #listeners = new Set<() => void>();
	#version = 0;

	readonly subscribe = (listener: () => void) => {
		this.#listeners.add(listener);
		return () => void this.#listeners.delete(listener);
	};

	/** Changes with every change of what this holds. */
	readonly version = () => this.#version;

	/** Whether the conversation's own card is in sight. */
	readonly seen = (request: RequestId) => this.#seen.has(request);

	readonly draft = (request: RequestId) => this.#drafts.get(request);

	/** How often the form of `side` started again. */
	readonly start = (request: RequestId, side: Side) => this.#starts.get(`${side}:${request}`) ?? 0;

	/** Follows the conversation's card of `request` until the answered function is called. */
	watch(request: RequestId, card: Element): () => void {
		const observer = new IntersectionObserver(
			([...entries]) => {
				const { isIntersecting, intersectionRect: seen, boundingClientRect: whole } = entries.at(-1)!;
				// What the pinned one hides of it counts as in sight: that one goes for it, also at the list's very start.
				const under = Math.min(whole.bottom - seen.bottom, this.place.current?.offsetHeight ?? 0);
				// Most of it, or of the window for a very tall one: its buttons are at its end.
				this.#see(request, isIntersecting && seen.height + under >= Math.min(whole.height * 0.6, innerHeight / 2));
			},
			{ threshold: Array.from({ length: 21 }, (_, at) => at / 20) },
		);
		observer.observe(card);
		return () => {
			observer.disconnect();
			this.#see(request, false);
		};
	}

	setDraft(request: RequestId, draft: JsonValue): void {
		this.#drafts.set(request, draft);
		this.#changed();
	}

	/** The person did something in the form of `side`. */
	typed(request: RequestId, side: Side): void {
		this.#typed.set(request, side);
	}

	/** The form of `side` comes into sight: it starts again if the other was typed in. */
	shows(request: RequestId, side: Side): void {
		if (this.#typed.get(request) !== other[side]) return;
		this.#typed.delete(request);
		this.#starts.set(`${side}:${request}`, this.start(request, side) + 1);
		this.#changed();
	}

	/** A settled request keeps nothing. */
	forget(request: RequestId): void {
		this.#drafts.delete(request);
		this.#typed.delete(request);
	}

	#see(request: RequestId, seen: boolean): void {
		if (this.#seen.has(request) === seen) return;
		if (seen) {
			this.#seen.add(request);
			this.shows(request, "thread");
		} else this.#seen.delete(request);
		this.#changed();
	}

	#changed(): void {
		this.#version += 1;
		for (const listener of this.#listeners) listener();
	}
}
