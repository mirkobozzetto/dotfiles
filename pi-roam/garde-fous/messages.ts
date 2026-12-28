// The texts people read. Mirko reads French: the default catalog is French on purpose.

import { gardeFousPlugin } from "./plugin.ts";

export const messages = gardeFousPlugin.messages({
	en: {
		requestTitle: "Accord demandé par un garde-fou",
	},
});
