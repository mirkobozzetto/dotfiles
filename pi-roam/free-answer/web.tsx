// The page side: while the server takes written answers, the form Pi registered for its questions is wrapped (`wrap.ts`)
// with the one that has a field (`form.tsx`), for the conversation's card, its sheet and the Inbox at once.

import {
	contribute,
	defineFacet,
	plugin,
	Question,
	type Registry,
	Translations,
	type Writable,
} from "@earendil-works/pi-roam/v1";
import { pageHold, useHeld, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { type ComponentType, useLayoutEffect } from "react";
import { FreeAnswers } from "./own.ts";
import { freeAnswerForm, type QuestionProps } from "./form.tsx";
import { messages } from "./messages.ts";
import { freeAnswerPlugin } from "./plugin.ts";
import { wrapIn } from "./wrap.ts";

/** The page's request forms by type name, which Pi exports no token for: registries are one by name. */
const RequestViews: Registry<readonly never[], ReadonlyMap<string, { readonly value: unknown }>> = plugin(
	"pi.things",
).registry("request-views", { version: 1 });

export default defineFacet((host, self) => {
	self.contribute(Translations, messages.translations);
	// This plugin's own entries of the request forms: always none. A new empty list makes the registry's value anew, so
	// the cards drawn before the wrap draw again.
	let entries: Writable<readonly never[]> | undefined;
	contribute(host, freeAnswerPlugin.id("redraw"), (object) => {
		entries = object.writable<readonly never[]>([]);
		object.contribute(RequestViews, entries);
	});
	const redraw = () => {
		try {
			entries?.set([]);
		} catch {
			// Its object ended: its entries left the registry, whose readers drew again for that.
		}
	};
	pageHold(self, function FreeAnswer() {
		const views = useRegistry(RequestViews);
		const entry = views instanceof Map ? views.get(Question.name)?.value : undefined;
		const hold = useHeld(FreeAnswers, {}, ["taken"]);
		const taken = hold.kind === "ready" && hold.held.data.taken;
		useLayoutEffect(() => {
			if (!taken) return;
			const undo = wrapIn<(props: QuestionProps) => unknown>(
				entry,
				"Form",
				(builtIn, holds) => freeAnswerForm(builtIn as ComponentType<QuestionProps>, holds) as typeof builtIn,
			);
			if (undo === undefined) return;
			redraw();
			return () => {
				undo();
				redraw();
			};
		}, [entry, taken]);
		return null;
	});
});
