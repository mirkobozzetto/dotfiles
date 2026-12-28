// A letter left on disk reaches the agent of its session, once, in a real Pi Roam server of the test's own, with a real
// session worker and a scripted model.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type Ctx, type PiRoamPrincipal, sessionOf } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { ids, owner as machineOwner, TEST_MODEL_PROVIDER, testModelProvider, testServer } from "@earendil-works/pi-roam/v1/testing";

const ROOT = process.env.MAILBOX_DIR ?? fileURLToPath(new URL("../", import.meta.url));

it("wakes the session's agent with the letter, once, and puts the letter aside", async () => {
	const folder = mkdtempSync(join(tmpdir(), "mailbox-"));
	process.env.PI_MAILBOX = join(folder, "box");
	const t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER] }, context);
	const asServer = <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) => t.host.root(fn, context);
	try {
		const owner = await machineOwner(t, context);
		const by = { kind: "person", person: owner.person } as const;
		const home = await asServer(async (ctx) => {
			const things = await ctx.get(Things, {});
			const workspace = await things.pi({}, ctx);
			const input = { folder: ids.folder(folder) };
			return (await makeWorkspace(things, Project, { workspace, name: "Home", input, by }, ctx)).workspace;
		});
		const provider = await testModelProvider(t, { workspace: home, by: owner, script: ["Read.", "Again."] }, context);
		const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
		const session = await asServer(async (ctx) => {
			const things = await ctx.get(Things, {});
			const input = { model };
			return sessionOf((await makeWorkspace(things, SessionWorkspace, { workspace: home, name: "Watch", input, by }, ctx)).workspace);
		});

		const box = join(folder, "box", session);
		mkdirSync(box, { recursive: true });
		writeFileSync(join(box, "Veille.1.tmp"), "NEUF : un message de Raoul");
		renameSync(join(box, "Veille.1.tmp"), join(box, "Veille.1.md"));

		const answers = () =>
			asServer(async (ctx) => (await ctx.get(SessionControl, { session })).answer({ entries: 20 }, ctx));
		const until = Date.now() + 60_000;
		while (!JSON.stringify(await answers()).includes("Read.") && Date.now() < until) await new Promise((r) => setTimeout(r, 500));
		assert.match(JSON.stringify(await answers()), /Read\./);
		assert.ok(existsSync(join(box, "sent", "Veille.1.md")));
		assert.ok(!existsSync(join(box, "Veille.1.md")));

		await new Promise((r) => setTimeout(r, 12_000));
		assert.doesNotMatch(JSON.stringify(await answers()), /Again\./, "a second round places nothing more");
	} finally {
		await t.close(context);
		rmSync(folder, { recursive: true });
	}
});
