// One verdict per call, as Claude Code reaches it: the deny lists (Claude Code's, then one's own), then every guard at
// once; a refusal wins over a question, a question over a pass.

import { join } from "node:path";
import { askGuard, GUARDS, type Guard, type Place } from "./guards.ts";
import { askOwn, type Found } from "./own-rules.ts";
import { matching, readRules, type Rules } from "./rules.ts";
import type { ClaudeCall } from "./translate.ts";

/** As people read it. */
const SETTINGS = "~/.claude/settings.json";

export type Verdict =
	| { readonly kind: "pass"; readonly notes: readonly string[] }
	| { readonly kind: "ask" | "deny"; readonly why: string };

/** Whether `call` may run. Rejects only when `place.signal` aborts. */
export async function judge(call: ClaudeCall, place: Place, guards: readonly Guard[] = GUARDS): Promise<Verdict> {
	let denied: string | undefined;
	let asked: string | undefined;
	try {
		const rules: Rules = readRules(join(place.home, ".claude", "settings.json"));
		denied = matching(rules.deny, call, place);
		asked = matching(rules.ask, call, place);
	} catch (error) {
		const why = error instanceof Error ? error.message : String(error);
		return { kind: "deny", why: `Refusé par prudence : règles de ${SETTINGS} non appliquées (${why}).` };
	}
	let own: readonly Found[];
	try {
		own = askOwn(call, place);
	} catch (error) {
		const why = error instanceof Error ? error.message : String(error);
		return { kind: "deny", why: `Refusé par prudence : règles illisibles. ${why}. Corriger ce fichier demande un accord.` };
	}
	// Before the guards: some use up a one-time pass, which a call refused anyway must not cost.
	if (denied !== undefined) return { kind: "deny", why: `Refusé par la liste deny de ${SETTINGS} : ${denied}` };
	const stopped = own.filter(({ kind }) => kind === "deny");
	if (stopped.length > 0) return { kind: "deny", why: `Refusé : ${stopped.map(({ why }) => why).join("\n")}` };
	const answers = await Promise.all(
		guards.filter(({ tools }) => tools.test(call.tool_name)).map((guard) => askGuard(guard, call, place)),
	);
	const whys = (kind: "ask" | "deny") => answers.flatMap((answer) => (answer.kind === kind ? [answer.why] : []));
	const refusals = whys("deny");
	if (refusals.length > 0) return { kind: "deny", why: refusals.join("\n\n") };
	const questions = [...(asked === undefined ? [] : [`Liste ask de ${SETTINGS} : ${asked}`]), ...own.map(({ why }) => why), ...whys("ask")];
	if (questions.length > 0) return { kind: "ask", why: questions.join("\n\n") };
	return { kind: "pass", notes: answers.flatMap((answer) => (answer.kind === "pass" && answer.note ? [answer.note] : [])) };
}
