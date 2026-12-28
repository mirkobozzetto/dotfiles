// The server only declares the approval request's type: the gate raises it from the worker.

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { serveRequestTypes } from "@earendil-works/pi-roam/v1/server";
import { GuardApproval } from "./contract.ts";

export default defineFacet((_host, self) => {
	serveRequestTypes(self, [GuardApproval]);
});
