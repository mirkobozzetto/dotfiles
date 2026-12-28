// The gate on every tool call of a session's agents, subagents and scripts included: a script's `tools.bash` is a tool
// call of its own, which runs the same `beforeTool`. It is always installed (`HarnessPlugins`), held by no thing, so no
// place can lack it. A throw in `beforeTool` blocks the call: whatever goes wrong here refuses.

import { homedir } from "node:os";
import { type Context, contribute, defineFacet, type JsonValue, type RequestId } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	defineExtension,
	type HookApi,
	hook,
	RequestSettled,
	type RequestSettledValue,
	raiseAsAgents,
	ToolTask,
	WorkerRuntime,
	withRequestInvocation,
} from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins, SessionHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { BECAUSE_MAX, GuardApproval, SUBJECT_MAX } from "./contract.ts";
import { judge } from "./judge.ts";
import { gardeFousPlugin } from "./plugin.ts";
import { subjectOf, translate } from "./translate.ts";

/** A question asked about a call: what was shown, and the request once raised. */
type Asked = { readonly subject: string; readonly because: string };
const ASKED = gardeFousPlugin.id("asked");
const REQUEST = gardeFousPlugin.id("request");
const NOTES = gardeFousPlugin.id("notes");

export default defineFacet((host, self) => {
	contribute(host, gardeFousPlugin.id("gate"), (self) => {
		const harness = self.registry(SessionHarness);
		const { session } = self.registry(WorkerRuntime).value;
		const home = homedir();

		const gate = hook(ToolTask, {
			beforeTool: async (call, api, context) => {
				// A tool no guard looks at costs nothing.
				if (translate(call.name, call.arguments, home, home) === undefined) return undefined;
				if (harness.value === undefined) return { block: "Refusé par prudence : le dossier de travail est inconnu." };
				// A conversation working nowhere has no commands or files, but may still call an MCP server.
				const cwd = (await harness.value.location(conversationKey(api.conversationId), context))?.folder ?? home;
				const { call: claude, cwd: at } = translate(call.name, call.arguments, cwd, home)!;
				const subject = subjectOf(claude);
				// Every wake runs the gate again. A call already asked about is not judged twice: a guard may have used up a
				// one-time pass the first time, and would now refuse what a person is approving.
				let asked = await api.memo<Asked>(ASKED, context);
				if (asked === undefined) {
					const { abortSignal: signal } = context;
					const verdict = await judge(claude, {
						home,
						cwd: at,
						session,
						env: process.env,
						...(signal === undefined ? {} : { signal }),
					});
					if (verdict.kind === "deny") return { block: verdict.why };
					if (verdict.kind === "pass") {
						if (verdict.notes.length > 0) await api.memo<string>(NOTES, verdict.notes.join("\n\n"), context);
						return undefined;
					}
					if (subject.length > SUBJECT_MAX)
						return { block: `Accord nécessaire, mais la commande est trop longue pour être montrée. ${verdict.why}` };
					asked = await api.memo<Asked>(ASKED, { subject, because: verdict.why.slice(0, BECAUSE_MAX) }, context);
				}
				if (asked.subject !== subject) return { block: "La commande a changé après la demande d'accord." };
				return approval(asked, call.id, api, context);
			},
			afterTool: async (_call, result, api, context) => {
				const notes = await api.memo<string>(NOTES, context);
				if (notes === undefined) return undefined;
				const note = { severity: "info", code: "garde_fous", message: notes } as const;
				return { ...result, diagnostics: [...(result.diagnostics ?? []), note] };
			},
		});
		self.contribute(HarnessPlugins, [defineExtension({ name: gardeFousPlugin.id("gate"), hooks: [gate] })]);
	});
});

/** Parks the call until a person answered, then lets it run or refuses it. */
async function approval({ subject, because }: Asked, callId: string, api: HookApi, context: Context) {
	const request = await api.memo<RequestId>(REQUEST, context);
	const settled = request === undefined ? undefined : await api.readSignal(RequestSettled, request, context);
	if (settled?.kind === "value") return isYes(settled.value) ? undefined : { block: refusal(settled.value.status, because) };
	const gated = { conversationId: api.conversationId, callId, taskId: api.taskId };
	let receipt: Awaited<ReturnType<typeof raiseAsAgents>>;
	try {
		const asking = { input: { subject }, why: because };
		receipt = await raiseAsAgents(GuardApproval, asking, withRequestInvocation(gated, context));
	} catch (error) {
		// The plugin reloading under a question already asked: wait for its answer.
		if (request === undefined) throw error;
		return { sleep: { signals: [RequestSettled.key(request)] } };
	}
	if (request === undefined) await api.memo<RequestId>(REQUEST, receipt.request, context);
	// Closed with no wake to come (its session archived meanwhile): refused, never parked for good.
	if (receipt.status !== "open" && receipt.status !== "resolved") return { block: refusal(receipt.status, because) };
	return { sleep: { signals: [RequestSettled.key(receipt.request)] } };
}

function isYes({ status, result }: RequestSettledValue): boolean {
	return status === "resolved" && allows(result);
}

function allows(result: JsonValue | undefined): boolean {
	return typeof result === "object" && result !== null && "allow" in result && result.allow === true;
}

function refusal(status: string, because: string): string {
	const why = status === "expired" ? "Personne n'a répondu à temps" : status === "closed" ? "Demande fermée" : "Mirko a dit non";
	return `${why}. ${because}`;
}
