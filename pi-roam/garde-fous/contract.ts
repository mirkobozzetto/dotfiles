// The approval request a guard's "ask" becomes: one card under the parked call, answered yes or no.
// Data only: every facet imports it.

import { bool, obj, participant, str } from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { gardeFousPlugin } from "./plugin.ts";

/** The longest call a person is asked about: a longer one can't be shown whole, so it is refused. */
export const SUBJECT_MAX = 20_000;

/** The longest reason a card shows: Pi's own bound on a request's `why`. */
export const BECAUSE_MAX = 4_000;

/** Let `subject` run? The first answer settles it, for this one call. */
export const GuardApproval = gardeFousPlugin.request("approval", {
	version: 1,
	input: obj({ subject: str({ max: SUBJECT_MAX }) }),
	answer: obj({ allow: bool() }),
	answeredBy: { atLeast: participant },
	raisedBy: "agents",
	workerRaise: true,
	// The parked call learns the answer itself (`RequestSettled`): no status entry, so no turn of its own.
	notice: false,
	title: messages.message("requestTitle"),
	describe: ({ subject }) => subject,
	waiting: "En attente de l'accord de Mirko",
});
