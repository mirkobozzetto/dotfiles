// The pictures the page has loaded, one per file however many chips show it: a message's chip is mounted anew as it is
// written, sent, queued and committed, and must not blink. A picture no chip shows any more is kept for a while.

/** A picture as the page shows it: a blob URL and the size it decodes to. */
export type Picture = { readonly src: string; readonly width: number; readonly height: number; readonly bytes: number };

export type PictureState =
	| { readonly kind: "idle" }
	| { readonly kind: "loading" }
	| { readonly kind: "loaded"; readonly picture: Picture }
	| { readonly kind: "failed" };

const IDLE: PictureState = { kind: "idle" };
const LOADING: PictureState = { kind: "loading" };
export const FAILED: PictureState = { kind: "failed" };

/** What is kept of the pictures no chip shows: so many of them, so many bytes. */
const KEPT = { pictures: 60, bytes: 64 * 1024 * 1024 } as const;

type Entry = { state: PictureState; users: number };

export class Pictures {
	/** By file; those no chip shows in the order they were left. */
	readonly #entries = new Map<string, Entry>();
	readonly #listeners = new Map<string, Set<() => void>>();
	readonly #release: (src: string) => void;
	/** Whether a page draws: else nothing unused is kept. */
	#open = false;

	constructor(release: (src: string) => void = (src) => URL.revokeObjectURL(src)) {
		this.#release = release;
	}

	state(key: string): PictureState {
		return this.#entries.get(key)?.state ?? IDLE;
	}

	subscribe(key: string, changed: () => void): () => void {
		const listeners = this.#listeners.get(key) ?? new Set();
		this.#listeners.set(key, listeners.add(changed));
		return () => {
			listeners.delete(changed);
			if (listeners.size === 0 && this.#listeners.get(key) === listeners) this.#listeners.delete(key);
		};
	}

	/** Keeps `key`'s picture while a chip shows it, until the answered function is called. */
	use(key: string): () => void {
		const entry = this.#entry(key);
		entry.users += 1;
		return () => {
			entry.users -= 1;
			if (entry.users > 0) return;
			// The latest left goes last.
			this.#entries.delete(key);
			this.#entries.set(key, entry);
			this.#trim();
		};
	}

	/** Loads `key`'s picture with `load`, once: `undefined` for a file that is no picture to show. */
	async load(key: string, load: () => Promise<Picture | undefined>): Promise<void> {
		const entry = this.#entry(key);
		if (entry.state.kind !== "idle") return;
		this.#set(key, entry, LOADING);
		const picture = await load().catch(() => undefined);
		this.#set(key, entry, picture === undefined ? FAILED : { kind: "loaded", picture });
		this.#trim();
	}

	/** A page draws from here on, until the answered function is called: then what nothing shows goes. */
	open(): () => void {
		this.#open = true;
		return () => {
			this.#open = false;
			this.#trim();
		};
	}

	#entry(key: string): Entry {
		let entry = this.#entries.get(key);
		if (entry === undefined) {
			entry = { state: IDLE, users: 0 };
			this.#entries.set(key, entry);
		}
		return entry;
	}

	#set(key: string, entry: Entry, state: PictureState): void {
		entry.state = state;
		for (const changed of [...(this.#listeners.get(key) ?? [])]) changed();
	}

	/** Drops what is unused past `KEPT`, the first left first; a failure at once, so the next chip tries again. */
	#trim(): void {
		let pictures = 0;
		let bytes = 0;
		for (const [key, { state, users }] of [...this.#entries].reverse()) {
			if (users > 0 || state.kind === "loading") continue;
			if (state.kind === "loaded") {
				pictures += 1;
				bytes += state.picture.bytes;
				if (this.#open && pictures <= KEPT.pictures && bytes <= KEPT.bytes) continue;
				this.#release(state.picture.src);
			}
			this.#entries.delete(key);
		}
	}
}

/** The largest file drawn as a thumbnail: Pi takes attachments up to 25 MB. */
const FILE_MAX = 25 * 1024 * 1024;

/** The most pixels drawn: a small file can say it is huge, and the browser decodes all of it. */
const PIXELS_MAX = 80_000_000;

/** The picture download address `url` answers; `undefined` when it answers none, too large a one, or no picture. */
export async function pictureAt(url: string, signal: AbortSignal | undefined): Promise<Picture | undefined> {
	const response = await fetch(url, signal === undefined ? {} : { signal });
	if (!response.ok || Number(response.headers.get("content-length") ?? 0) > FILE_MAX) {
		await response.body?.cancel();
		return undefined;
	}
	const blob = await response.blob();
	if (blob.size > FILE_MAX) return undefined;
	const src = URL.createObjectURL(blob);
	const size = await sizeOf(src);
	if (size !== undefined && size.width * size.height <= PIXELS_MAX) return { src, ...size, bytes: blob.size };
	URL.revokeObjectURL(src);
	return undefined;
}

/** The size of the picture at `src`, read without decoding it whole; `undefined` for no picture. */
function sizeOf(src: string): Promise<{ readonly width: number; readonly height: number } | undefined> {
	return new Promise((resolve) => {
		const image = new Image();
		image.onload = () =>
			resolve(image.naturalWidth === 0 ? undefined : { width: image.naturalWidth, height: image.naturalHeight });
		image.onerror = () => resolve(undefined);
		image.src = src;
	});
}
