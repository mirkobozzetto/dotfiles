// A throwaway Pi with one session whose agent asks what a test tells it, then writes a long answer, and its page.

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
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, AgentKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	DESKTOP,
	ids,
	openPage,
	owner,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	type Viewport,
	within,
} from "@earendil-works/pi-roam/v1/testing";

/** The plugin as it is installed: its own folder (`run.sh`), not the copy the tests run from. */
export const ROOT = process.env.PINNED_REQUESTS_DIR ?? fileURLToPath(new URL("../", import.meta.url));

/** The plugins it runs beside. */
export const BESIDE = ["free-answer", "session-tabs"].map((name) => join(ROOT, "..", name));

export const QUESTION = "Which colour for the garden gate?";
export const CHOICES = ["Green, as the fence", "Dark blue"];

/** Code asking `question`. */
export const ask = (question: string, choices?: readonly string[]) =>
	`await tools.pi__things__workspace__ask(${JSON.stringify({ question, choices, why: "The paint is ordered tonight." })});\n`;

export type World = Awaited<ReturnType<typeof world>>;

export async function world(
	options: {
		/** The script the agent runs, with `tools` and `place`, the project's id: by default it asks `QUESTION`. */
		readonly asks?: string;
		/** Words of the last card those leave: the long answer comes after it. */
		readonly last?: string;
		readonly viewport?: Viewport;
		readonly colorScheme?: "light" | "dark";
		readonly plugins?: readonly string[];
		readonly shipped?: readonly string[];
		readonly leaveOut?: readonly string[];
	} = {},
) {
	const page = await openPage(
		{
			plugins: [...(options.plugins ?? [...BESIDE, ROOT]), TEST_MODEL_PROVIDER],
			...(options.shipped === undefined ? {} : { shipped: options.shipped }),
			leaveOut: ["onboarding", ...(options.leaveOut ?? [])],
			viewport: options.viewport ?? DESKTOP,
			colorScheme: options.colorScheme ?? "light",
			as: (server, ctx) => owner(server, ctx),
			ownServer: "it applies, and its question type is wrapped",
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
	const code = `const place = ${JSON.stringify(project)};\n${options.asks ?? ask(QUESTION, CHOICES)}`;
	const long = Array.from({ length: 40 }, (_, at) => `Paragraph ${at} of a long answer about the garden.`).join("\n\n");
	const provider = await testModelProvider(
		server,
		{ workspace: project, by: page.as, script: [callAnswer("codemode", { code }), "I asked you.", `${long}\n\nThat is all.`, "Understood."] },
		context,
	);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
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
	const asPerson = async <T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) =>
		(await server.client(page.as, context)).root(fn, context);
	const say = (words: string) =>
		asPerson(async (ctx) => {
			const feed = await mainOf(session, ctx);
			await withTicks(feed, "send")!.submit({ parts: [words], whenBusy: "steer", requestId: uuidv7() }, ctx);
		});
	return {
		page,
		browser,
		server,
		session,
		asPerson,
		/** Has the agent ask, then write a long answer, and opens the session at its end. */
		async asked(): Promise<void> {
			await say("Paint the gate.");
			await page.open(`/at/w/${session}`);
			await browser.wait(`document.body.textContent.includes("I asked you.")`);
			await browser.wait(`document.querySelector("[data-transcript-scroller]").textContent.includes(${JSON.stringify(options.last ?? QUESTION)})`);
			await say("Tell me about the garden.");
			await browser.wait(`document.body.textContent.includes("That is all.")`);
			// Written in as one watches: let it end.
			await browser.wait("document.querySelector('[data-transcript-answer-foot]') !== null && document.querySelector('[data-transcript-working]') === null");
			await browser.evaluate("new Promise((done) => setTimeout(done, 1500))");
		},
		/** What the agent was told of the first question answered, once it was. */
		told: () =>
			asPerson(async (ctx) => {
				const read = withTicks(await mainOf(session, ctx), "read")!;
				type View = { readonly entries: readonly { readonly kind: string; readonly data: unknown }[] } | null;
				const reply = (view: unknown) => (view as View)?.entries.find(
						({ kind, data }) => kind === "pi.things.reply" && (data as { status: string }).status === "resolved",
					);
				const view = await until(read.view, (now) => reply(now) !== undefined, within("the reply", ctx));
				const { status, answer } = reply(view)!.data as { status: string; answer?: { text: string } };
				return { status, text: answer?.text };
			}),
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
