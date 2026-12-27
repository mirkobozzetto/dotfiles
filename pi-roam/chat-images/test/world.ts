// A throwaway Pi with one session and its page: files land in the test server's own home, never in the person's.

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
	ThingsList,
	until,
	uuidv7,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { makeWorkspace, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, AgentKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	DESKTOP,
	ids,
	type OpenedPage,
	openPage,
	owner,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	type Viewport,
	within,
} from "@earendil-works/pi-roam/v1/testing";

/** The plugin as it is installed: its own folder (`run.sh`), not the copy the tests run from. */
export const ROOT = process.env.CHAT_IMAGES_DIR ?? fileURLToPath(new URL("../", import.meta.url));

/** What a message says: words, or a file by its path (`label`: its name). */
export type Said = string | { readonly path: string; readonly label: string };

/** Where attached files land on a machine with home `home`, by place. */
const uploadsIn = (home: string) =>
	join(home, process.platform === "darwin" ? "Library/Application Support/Pi/uploads" : ".local/share/pi/uploads");

export type World = Awaited<ReturnType<typeof world>>;

export async function world(
	options: {
		readonly viewport?: Viewport;
		readonly colorScheme?: "light" | "dark";
		readonly plugins?: readonly string[];
		readonly shipped?: readonly string[];
		readonly leaveOut?: readonly string[];
	} = {},
) {
	const page = await openPage(
		{
			plugins: [...(options.plugins ?? [ROOT]), TEST_MODEL_PROVIDER],
			...(options.shipped === undefined ? {} : { shipped: options.shipped }),
			leaveOut: ["onboarding", ...(options.leaveOut ?? [])],
			viewport: options.viewport ?? DESKTOP,
			colorScheme: options.colorScheme ?? "light",
			as: (server, ctx) => owner(server, ctx),
			ownServer: "it applies, and its files are its own",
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
	const provider = await testModelProvider(
		server,
		{ workspace: project, by: page.as, script: ["Seen."] },
		context,
	);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
	const session = await asServer(async (ctx) =>
		sessionOf(
			(
				await makeWorkspace(
					await ctx.get(Things, {}),
					SessionWorkspace,
					{ workspace: project, name: "Pictures", input: { model }, by },
					ctx,
				)
			).workspace,
		),
	);
	const machine = await asServer(async (ctx) =>
		until((await ctx.get(OneThing, { kind: ThisDevice.name })).thing, (thing) => thing !== "", within("device", ctx)),
	);
	const uploads = join(uploadsIn(server.home), session);
	await mkdir(uploads, { recursive: true });
	let files = 0;
	return {
		page,
		browser,
		server,
		session,
		uploads,
		/** Puts `bytes` where an attached file lands; what a message says of it. */
		async attached(label: string, bytes: Uint8Array): Promise<Exclude<Said, string>> {
			files += 1;
			const path = join(uploads, `${files.toString(16).padStart(8, "0")}-${label}`);
			await writeFile(path, bytes);
			return { path, label };
		},
		/** Sends a message as the page's person, not through the page. */
		async say(...said: readonly Said[]): Promise<void> {
			const parts = said.map((each) =>
				typeof each === "string"
					? each
					: { kind: "mention" as const, type: "pi.files.file", subject: { machine, path: each.path }, label: each.label },
			);
			await (await server.client(page.as, context)).root(async (ctx) => {
				const feed = await mainOf(session, ctx);
				await withTicks(feed, "send")!.submit(
					{ parts: parts as never, whenBusy: "steer", requestId: uuidv7() },
					ctx,
				);
			}, context);
		},
		open: () => page.open(`/at/w/${session}`),
		/** Pastes files into the message being written, as the browser hands them. */
		async paste(...pasted: readonly { readonly name: string; readonly bytes: Uint8Array }[]): Promise<void> {
			await browser.click("[data-message]");
			const data = pasted.map(({ name, bytes }) => [name, Buffer.from(bytes).toString("base64")]);
			await browser.evaluate(`(() => {
				const data = new DataTransfer();
				for (const [name, text] of ${JSON.stringify(data)})
					data.items.add(new File([Uint8Array.from(atob(text), (c) => c.charCodeAt(0))], name, { type: "image/png" }));
				document.querySelector("[data-message]").dispatchEvent(
					new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
			})()`);
		},
		close: () => page.close(context),
	};
}

/** `session`'s main conversation, as the caller of `ctx` holds it. */
async function mainOf(session: SessionId, ctx: Ctx<PiRoamPrincipal>) {
	const things = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
	const [row] = (await until(things.list, (list) => list.rows.length > 0, within("the agent's row", ctx))).rows;
	const agent = await ctx.get(AgentKind.contract, { workspace: session, thing: idOf(AgentKind, row!)! });
	const main = (await until(agent.main, (key) => key !== null, within("the main conversation", ctx)))!;
	return ctx.get(AgentConversation, { session, conversation: main });
}
