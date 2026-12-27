// The server side: Pi refuses an answer that is none of a question's choices, so its question type is wrapped (`wrap.ts`)
// while the plugin is on. The answer is then an ordinary one: stored, shown and told to the agent by Pi itself.

import {
	allow,
	constant,
	contribute,
	defineFacet,
	plugin,
	Question,
	type Registry,
	untilAborted,
} from "@earendil-works/pi-roam/v1";
import { FreeAnswers } from "./own.ts";
import { freeAnswerPlugin } from "./plugin.ts";
import { takeWritten } from "./wrap.ts";

/** Pi's request types by name, which it exports no token for: registries are one by name. */
const RequestTypes: Registry<never, ReadonlyMap<string, { readonly value: unknown }>> = plugin("pi.things").registry(
	"request-types",
	{ version: 1 },
);

export default defineFacet((host) => {
	let ended = false;
	let taking: { readonly type: unknown; readonly end: (() => void) | undefined } | undefined;
	/** Wraps `type` once; whether it takes a written answer now. */
	const take = (type: unknown): boolean => {
		if (ended) return false;
		if (taking?.type !== type) {
			taking?.end?.();
			taking = { type, end: takeWritten(type) };
		}
		return taking?.end !== undefined;
	};
	contribute(host, freeAnswerPlugin.id("end"), (self) => {
		self.onLive((ctx) =>
			untilAborted(ctx).finally(() => {
				ended = true;
				taking?.end?.();
			}),
		);
	});
	host.serve(
		FreeAnswers,
		(_params, _principal, _admitted, self) => ({
			taken: self.derive([self.registry(RequestTypes)], ([types]) =>
				types instanceof Map ? take(types.get(Question.name)?.value) : false,
			),
		}),
		{ admit: () => constant(allow({})) },
	);
});
