// While the page draws, Pi's model picker is wrapped (`wrap.ts`) with the one that asks the account first (`picker.tsx`).

import { contribute, defineFacet, Translations, type Writable } from "@earendil-works/pi-roam/v1";
import { Components, pageHold, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { ModelPicker, type ModelPickerProps } from "@earendil-works/pi-roam/v1/web/providers";
import { type ComponentType, useLayoutEffect } from "react";
import { messages } from "./messages.ts";
import { accountPicker } from "./picker.tsx";
import { accountSwitchPlugin } from "./plugin.ts";
import { wrapIn } from "./wrap.ts";

export default defineFacet((host, self) => {
	self.contribute(Translations, messages.translations);
	// This plugin's own components: always none. A new empty list makes the registry's value anew, so the pickers drawn
	// before the wrap draw again.
	let entries: Writable<readonly never[]> | undefined;
	contribute(host, accountSwitchPlugin.id("redraw"), (object) => {
		entries = object.writable<readonly never[]>([]);
		object.contribute(Components, entries);
	});
	const redraw = () => {
		try {
			entries?.set([]);
		} catch {
			// Its object ended: its entries left the registry, whose readers drew again for that.
		}
	};
	pageHold(self, function AccountSwitch() {
		const entry = useRegistry(Components)?.get(ModelPicker.name)?.value;
		useLayoutEffect(() => {
			const undo = wrapIn<(props: ModelPickerProps) => unknown>(
				entry,
				"component",
				(builtIn, holds) => accountPicker(builtIn as ComponentType<ModelPickerProps>, holds) as typeof builtIn,
			);
			if (undo === undefined) return;
			redraw();
			return () => {
				undo();
				redraw();
			};
		}, [entry]);
		return null;
	});
});
