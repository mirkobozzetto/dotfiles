// The approval's form on the page: a yes or no, the default form for an answer of one boolean.

import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { requestForm } from "@earendil-works/pi-roam/v1/web";
import { GuardApproval } from "./contract.ts";
import { messages } from "./messages.ts";

export default defineFacet((_host, self) => {
	requestForm(self, GuardApproval);
	self.contribute(Translations, messages.translations);
});
