// The two touches on Pi's own question (`pi.things.question`), each a wrapped function put in place of the built-in one.
// Pi has no setting or token for either. Pi updates itself, so what is not shaped as in 1.12 is left as it is.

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

type Validate = (input: unknown, answer: unknown) => void;

/**
 * Has a question's `type` take a written answer beside its choices. Pi refuses one in `validateAnswer` alone: its schema
 * (1 to 4,000 characters), who may answer, the deadline and the first answer winning are checked elsewhere and stay. A
 * written answer is checked as one to a question without choices, so any other rule of Pi's still applies.
 */
export function takeWritten(type: unknown): (() => void) | undefined {
	return wrapIn<Validate>(type, "validateAnswer", (builtIn, holds) => (input, answer) => {
		builtIn.call(type, holds() && isWritten(answer) ? withoutChoices(input) : input, answer);
	});
}

function isWritten(answer: unknown): boolean {
	const text = typeof answer === "object" && answer !== null && "text" in answer ? answer.text : undefined;
	return typeof text === "string" && text.trim() !== "";
}

function withoutChoices(input: unknown): unknown {
	if (typeof input !== "object" || input === null || !("choices" in input)) return input;
	const { choices: _choices, ...rest } = input;
	return rest;
}
