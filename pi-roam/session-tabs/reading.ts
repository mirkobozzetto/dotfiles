// The reader's place in the chat over a change of its width. Pi's list keeps its end, and the browser a row, but one
// answer can be many screens high: wrapped anew, its text would move under the reader.

/** A character near the top of the chat, how far below the top it stood, and the scroll position that left it there. */
export type ReadingPlace = {
	readonly scroller: HTMLElement;
	readonly text: Range;
	readonly y: number;
	top: number;
};

/** Within this many pixels of its end, Pi's list follows the end by itself. */
const AT_END = 4;

/**
 * Makes `change` and puts the text at the top of `chat` back where it was; `earlier`, a place read before, instead while
 * the reader has not scrolled since: there and back lands on the very same line. Answers the place it kept.
 */
export function keepPlace(chat: Element | null, change: () => void, earlier?: ReadingPlace): ReadingPlace | undefined {
	const now = chat === null ? undefined : placeIn(chat);
	const place = now && earlier?.scroller === now.scroller && earlier.top === now.scroller.scrollTop ? earlier : now;
	change();
	if (place === undefined) return undefined;
	const put = () => {
		if (!place.text.startContainer.isConnected) return;
		const { scroller, text, y } = place;
		scroller.scrollBy({ top: heightOf(text, scroller) - y, behavior: "instant" });
		place.top = scroller.scrollTop;
	};
	put();
	// Pi's list answers its new size before the next paint: once more after that.
	requestAnimationFrame(() => requestAnimationFrame(() => place.top !== place.scroller.scrollTop && put()));
	return place;
}

function placeIn(chat: Element): ReadingPlace | undefined {
	const box = chat.getBoundingClientRect();
	const text = document.caretRangeFromPoint(box.left + box.width / 2, box.top + box.height / 8);
	const node = text?.startContainer;
	if (!text || !(node instanceof Text) || !chat.contains(node)) return undefined;
	// A character, not a caret: WebKit gives an empty range no box.
	text.setStart(node, Math.max(0, Math.min(text.startOffset, node.length - 1)));
	text.setEnd(node, Math.min(text.startOffset + 1, node.length));
	const scroller = scrollerOf(node.parentElement);
	if (scroller === undefined) return undefined;
	const { scrollTop, scrollHeight, clientHeight } = scroller;
	// Turned over (as Pi's list is in some browsers), a scroller has its end at 0.
	const end = getComputedStyle(scroller).flexDirection === "column-reverse" ? 0 : scrollHeight - clientHeight;
	if (end - scrollTop <= AT_END) return undefined;
	return { scroller, text, y: heightOf(text, scroller), top: scrollTop };
}

function heightOf(text: Range, scroller: HTMLElement): number {
	return text.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
}

function scrollerOf(from: HTMLElement | null): HTMLElement | undefined {
	for (let at = from; at !== null; at = at.parentElement)
		if (at.scrollHeight > at.clientHeight && /auto|scroll/.test(getComputedStyle(at).overflowY)) return at;
	return undefined;
}
