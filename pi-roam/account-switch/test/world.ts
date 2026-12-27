// A throwaway Pi with one session and two accounts, each answering with its own name.

import { cp, mkdtemp, readdir, readFile, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type KindName,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	DESKTOP,
	ids,
	openPage,
	owner,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";

/** The plugin as it is installed: its own folder (`run.sh`), not the copy the tests run from. */
export const ROOT = process.env.ACCOUNT_SWITCH_DIR ?? fileURLToPath(new URL("../", import.meta.url));

export type World = Awaited<ReturnType<typeof world>>;

export async function world(
	options: {
		/** One account only. */
		readonly alone?: boolean;
		readonly viewport?: Viewport;
		readonly colorScheme?: "light" | "dark";
		readonly plugins?: readonly string[];
		readonly shipped?: readonly string[];
		readonly leaveOut?: readonly string[];
	} = {},
) {
	const other = await otherProvider();
	const page = await openPage(
		{
			plugins: [...(options.plugins ?? [ROOT]), TEST_MODEL_PROVIDER, other],
			...(options.shipped === undefined ? {} : { shipped: options.shipped }),
			leaveOut: ["onboarding", ...(options.leaveOut ?? [])],
			viewport: options.viewport ?? DESKTOP,
			colorScheme: options.colorScheme ?? "light",
			as: (server, ctx) => owner(server, ctx),
			ownServer: "it applies, and its page is wrapped",
		},
		context,
	);
	const { server, browser } = page;
	const by = { kind: "person", person: page.as.person } as const;
	const asServer = <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) => server.host.root(fn, context);
	const project = await asServer(async (ctx) => {
		const things = await ctx.get(Things, {});
		const input = { folder: ids.folder(server.home) };
		return (
			await makeWorkspace(things, Project, { workspace: await things.pi({}, ctx), name: "Garden", input, by }, ctx)
		).workspace;
	});
	const account = (name: string) =>
		testModelProvider(server, { workspace: project, by: page.as, name, script: [`Here is ${name}.`] }, context);
	const provider = await account("Claude perso");
	if (!options.alone) {
		await account("Claude Gratiago");
		await asServer(async (ctx) =>
			(await ctx.get(Things, {})).make(
				{
					kind: "try.other.faux" as KindName,
					workspace: project,
					name: "Other",
					input: { script: ["Here is Other."] },
					by,
				},
				ctx,
			),
		);
	}
	const model = { provider, model: ids.model("faux-thinking"), thinking: "high" } as const;
	const session = await asServer(async (ctx) =>
		sessionOf(
			(
				await makeWorkspace(
					await ctx.get(Things, {}),
					SessionWorkspace,
					{ workspace: project, name: "Gate", input: { model }, by },
					ctx,
				)
			).workspace,
		),
	);
	return {
		page,
		browser,
		server,
		session,
		open: () => page.open(`/at/w/${session}`),
		close: () => page.close(context),
	};
}

/** The test model provider again, as another plugin whose models have other names. */
async function otherProvider(): Promise<string> {
	const copy = join(await realpath(await mkdtemp(join(tmpdir(), "account-switch-"))), "other");
	await cp(TEST_MODEL_PROVIDER, copy, { recursive: true });
	for (const name of await readdir(copy)) {
		const source = await readFile(join(copy, name), "utf8");
		const edited = source
			.replaceAll("pi.test-model-provider", "try.other")
			.replaceAll("faux-1", "other-1")
			.replaceAll("faux-thinking", "other-thinking")
			.replace('"title"', '"version": "0.1.0",\n\t"title"');
		await writeFile(join(copy, name), edited);
	}
	return copy;
}
