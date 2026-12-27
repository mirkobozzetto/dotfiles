// The one touch on Pi's own page: the model picker's component wrapped in place. Pi lets a plugin replace it, but gives
// the replacement no way to draw the built-in one. Pi updates itself, so what is not shaped as in 1.12 is left as it is.

type Fn = (...args: never[]) => unknown;

/**
 * Puts what `wrapped` makes in the place of `owner[name]`. Answers what ends it, or `undefined` when `owner` has no
 * such function or keeps it from being set: then nothing changed. `wrapped` gets the built-in function and whether the
 * wrap still holds: another wrap may have come over it, which goes on calling it after its end.
 */
export function wrapIn<F extends Fn>(
	owner: unknown,
	name: string,
	wrapped: (builtIn: F, holds: () => boolean) => F,
): (() => void) | undefined {
	if (typeof owner !== "object" || owner === null) return undefined;
	const at = owner as Record<string, unknown>;
	const builtIn = at[name];
	if (typeof builtIn !== "function") return undefined;
	let holds = true;
	const mine = wrapped(builtIn as F, () => holds);
	try {
		at[name] = mine;
	} catch {
		// Frozen, or a getter: looked at below, as Pi may run this file where such a set fails without a word.
	}
	if (at[name] !== mine) return undefined;
	return () => {
		holds = false;
		if (at[name] === mine) at[name] = builtIn;
	};
}
