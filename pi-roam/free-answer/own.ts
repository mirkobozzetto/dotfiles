// What the two sides share: whether this Pi takes an answer outside a question's choices. The page shows its field only
// while it does.

import { bool, obj, Server } from "@earendil-works/pi-roam/v1";
import { freeAnswerPlugin } from "./plugin.ts";

export const FreeAnswers = freeAnswerPlugin.remote("free-answers", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { taken: bool() },
});
