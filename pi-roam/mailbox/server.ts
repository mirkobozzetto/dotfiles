// Looks in the mailbox every ten seconds and places each letter as an input of its session's main conversation, once.
// An agent at work reads it after its run. A letter that can't be placed (an archived session) stays, tried again later.

import {
	BACKGROUND_CONTEXT,
	contribute,
	defineFacet,
	type Host,
	type PiRoamPrincipal,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import { type Letter, mailboxFolder, putAside, waiting } from "./letters.ts";
import { mailboxPlugin } from "./plugin.ts";

const LOOK_MS = 10_000;
const RETRY_MS = 5 * 60_000;

export default defineFacet((host) => {
	contribute(host, mailboxPlugin.id("rounds"), (self) => {
		const runtime = self.registry(ServerRuntime);
		const folder = mailboxFolder();
		const retryAt = new Map<string, number>();
		let busy = false;
		const round = async () => {
			if (busy) return;
			busy = true;
			try {
				for (const letter of waiting(folder)) {
					const key = `${letter.session}/${letter.name}`;
					if (Date.now() < (retryAt.get(key) ?? 0)) continue;
					try {
						await deliver(runtime.value.host, letter);
						putAside(folder, letter);
						retryAt.delete(key);
					} catch (error) {
						retryAt.set(key, Date.now() + RETRY_MS);
						console.warn(`mailbox: ${key} not delivered: ${error instanceof Error ? error.message : error}`);
					}
				}
			} finally {
				busy = false;
			}
		};
		self.open(
			async () => setInterval(() => void round(), LOOK_MS),
			(timer) => clearInterval(timer),
		);
		return {};
	});
});

async function deliver(host: Host<PiRoamPrincipal>, { session, name, who, text }: Letter): Promise<void> {
	await host.root(async (root) => {
		const control = await root.get(SessionControl, { session });
		// The id makes a letter placed once, also when the server stopped before putting it aside.
		await control.send(
			{ text, author: { kind: "plugin", plugin: mailboxPlugin.name, name: who }, requestId: name.slice(0, 200) },
			root,
		);
	}, BACKGROUND_CONTEXT);
}
