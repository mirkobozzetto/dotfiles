// The sizes of the pictures seen on this device, so a conversation opened again keeps their exact place before their
// bytes come. One bounded record per person.

import { arr, int, obj, str } from "@earendil-works/pi-roam/v1";
import { plugin, slotOf } from "@earendil-works/pi-roam/v1/web";

type PageHost = Parameters<typeof slotOf>[0];

export type Size = { readonly width: number; readonly height: number };

/** How many sizes are remembered, the last learned first. */
const REMEMBERED = 300;

type Sizes = readonly { readonly key: string; readonly width: number; readonly height: number }[];

const SizesSlot = plugin("mirko.chat-images").pageSlot<Sizes>("sizes", {
	initial: [],
	stored: { version: 1, schema: arr(obj({ key: str(), width: int({ min: 1 }), height: int({ min: 1 }) })) },
});

/** The size `key`'s picture had when it was last seen. */
export function rememberedSize(host: PageHost, key: string): Size | undefined {
	return slotOf(host, SizesSlot)
		.read()
		.find((each) => each.key === key);
}

export function rememberSize(host: PageHost, key: string, { width, height }: Size): void {
	const slot = slotOf(host, SizesSlot);
	// Not read yet (the page doesn't know its person): a set would win over the record.
	if (!slot.ready()) return;
	const known = slot.read().find((each) => each.key === key);
	if (known?.width === width && known.height === height) return;
	slot.set((before) => [{ key, width, height }, ...before.filter((each) => each.key !== key)].slice(0, REMEMBERED));
}

/** A thumbnail's bounds in a message. */
const BOUNDS: Size = { width: 440, height: 240 };
/** The place kept for a picture never seen here: a Mac screen's proportions, the likeliest. */
const UNKNOWN: Size = { width: 320, height: 200 };
/** A picture much longer than wide still leaves something to see and to press. */
const LEAST = 32;

/** The box of a picture of `size`: its proportions within the bounds, never enlarged. */
export function boxOf(size: Size | undefined): Size {
	if (size === undefined) return UNKNOWN;
	const scale = Math.min(1, BOUNDS.width / size.width, BOUNDS.height / size.height);
	return {
		width: Math.max(LEAST, Math.round(size.width * scale)),
		height: Math.max(LEAST, Math.round(size.height * scale)),
	};
}
