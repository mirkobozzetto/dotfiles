// The gate in a real Pi Roam server of the test's own, with real session workers and a scripted model. Every command is a
// harmless `echo` whose text matches a rule, so one that got through would do nothing but make a file.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type JsonObject,
	type PiRoamPrincipal,
	Request,
	RequestInbox,
	type SessionId,
	sessionOf,
	ThingsList,
	until,
	uuidv7,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, AgentKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	callAnswer,
	ids,
	owner as machineOwner,
	type PagePerson,
	TEST_MODEL_PROVIDER,
	type TestServer,
	testModelProvider,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import type { ConversationView, EntryRecord } from "@earendil-works/pi-roam/v1/web";
import { type TestHome, testHome } from "./home.ts";

/** The plugin as it is installed: its own folder (`run.sh`), not the copy this test runs from. */
const ROOT = process.env.GARDE_FOUS_DIR ?? fileURLToPath(new URL("../", import.meta.url));
const { HOME, PATH } = process.env;

let h: TestHome;
let t: TestServer;
let owner: PagePerson;
let home: WorkspaceId;

beforeEach(async () => {
	h = testHome();
	// The session workers inherit it: the gate reads this home, never the person's.
	process.env.HOME = h.home;
	process.env.PATH = h.place.env.PATH;
	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER] }, context);
	owner = await machineOwner(t, context);
	home = await asServer(async (ctx) => {
		const things = await ctx.get(Things, {});
		const by = { kind: "person", person: owner.person } as const;
		const pi = await things.pi({}, ctx);
		const input = { folder: ids.folder(h.repo) };
		return (await makeWorkspace(things, Project, { workspace: pi, name: "Home", input, by }, ctx)).workspace;
	});
});

afterEach(async () => {
	Object.assign(process.env, { HOME, PATH });
	await t?.close(context);
	h.close();
});

const made = (name: string) => existsSync(join(h.repo, name));
const script = (command: string): JsonObject => ({
	code: `try { return await tools.bash({ command: ${JSON.stringify(command)} }); } catch (error) { return "REFUSED " + error.message; }`,
});

it("runs a command no rule stops, called by the model or by a script", async () => {
	await send(await sessionCalling("bash", { command: "echo hello > model.txt" }));
	assert.ok(made("model.txt"));
	await send(await sessionCalling("codemode", script("echo hello > script.txt")));
	assert.ok(made("script.txt"));
	assert.equal(await inboxCount(), 0);
});

it("refuses a denied command the model calls, and says the rule", async () => {
	const view = await send(await sessionCalling("bash", { command: "echo prisma reset > model.txt" }));
	assert.match(lastToolResult(view), /Refusé par la liste deny .*prisma reset/);
	assert.ok(!made("model.txt"));
});

it("applies a project's own rule as soon as its file is there, with no reload", async () => {
	const own = { rule: "Bash(echo zeta*)", why: "jamais zeta", blocks: ["echo zeta"], passes: ["echo eta"] };
	mkdirSync(join(h.repo, ".pi"));
	writeFileSync(join(h.repo, ".pi/garde-fous.json"), JSON.stringify({ deny: [own] }));
	const view = await send(await sessionCalling("codemode", script("echo zeta > own.txt")));
	assert.match(lastToolResult(view), /REFUSED .*jamais zeta/);
	assert.ok(!made("own.txt"));
});

it("refuses a denied command a script calls", async () => {
	const view = await send(await sessionCalling("codemode", script("echo prisma reset > script.txt")));
	assert.match(lastToolResult(view), /REFUSED .*Refusé par la liste deny .*prisma reset/);
	assert.ok(!made("script.txt"));
});

it("refuses a denied command a script types into a terminal", async () => {
	const code =
		'try { return await tools.pi__terminals__tools__open({ command: "echo prisma reset > term.txt" }); } ' +
		'catch (error) { return "REFUSED " + error.message; }';
	const view = await send(await sessionCalling("codemode", { code }));
	assert.match(lastToolResult(view), /REFUSED .*Refusé par la liste deny/);
	assert.ok(!made("term.txt"));
});

it("refuses what a script of ~/.claude/hooks refuses, with its own reason", async () => {
	const view = await send(await sessionCalling("bash", { command: "echo x.secrets > hook.txt" }));
	assert.match(lastToolResult(view), /secret hop .*secret-guard\.cjs/);
	assert.ok(!made("hook.txt"));
});

it("hands the agent what a guard adds to a command it lets through", async () => {
	const view = await send(await sessionCalling("bash", { command: "echo gh pr create --base staging > pr.txt" }));
	assert.ok(made("pr.txt"));
	assert.match(lastToolResult(view), /PR preflight \(tell Mirko about any overlap\):[\s\S]*Up to date: main -> staging/);
});

it("refuses everything while a guard is broken, and says which", async () => {
	unlinkSync(join(h.home, ".local/bin/node"));
	const view = await send(await sessionCalling("bash", { command: "echo hello > broken.txt" }));
	assert.match(lastToolResult(view), /official-db-guard est en panne/);
	assert.ok(!made("broken.txt"));
});

for (const [who, tool, args] of [
	["the model", "bash", (command: string) => ({ command })],
	["a script", "codemode", script],
] as const) {
	it(`waits for a yes before a command ${who} calls that a rule asks about`, async () => {
		const session = await sessionCalling(tool, args("echo drizzle-kit push > asked.txt"));
		const answered = send(session);
		const request = await asked();
		assert.ok(!made("asked.txt"), "parked until answered");
		assert.equal(await cardIn(session), request);
		await answer(request, true);
		await answered;
		assert.ok(made("asked.txt"));
	});

	it(`refuses a command ${who} calls once the answer is no`, async () => {
		const answered = send(await sessionCalling(tool, args("echo drizzle-kit push > asked.txt")));
		await answer(await asked(), false);
		assert.match(lastToolResult(await answered), /Mirko a dit non/);
		assert.ok(!made("asked.txt"));
	});
}

it("judges a call once: a one-time pass used before the question still counts after the yes", async () => {
	const pass = join(h.home, ".claude/.db-once");
	writeFileSync(pass, "");
	// `bq version x` is refused without the pass; the words `drizzle-kit push` ask.
	const command = "echo drizzle-kit push > once.txt || bq version x";
	const answered = send(await sessionCalling("bash", { command }));
	const request = await asked();
	assert.ok(!existsSync(pass));
	await answer(request, true);
	await answered;
	assert.ok(made("once.txt"));
});

it("keeps a question across a server restart", async () => {
	const session = await sessionCalling("bash", { command: "echo drizzle-kit push > later.txt" });
	send(session).catch(() => {});
	const request = await asked();
	t = await t.restart(context);
	await answer(request, true);
	await answerIn(session);
	assert.ok(made("later.txt"));
});

function answer(request: Awaited<ReturnType<typeof asked>>, allow: boolean) {
	return as(owner, async (ctx) => (await ctx.get(Request, { request })).answer!({ answer: { allow } }, ctx));
}

/** A session in Home whose model calls `tool` with `args`, then answers "Done.". */
async function sessionCalling(tool: string, args: JsonObject): Promise<SessionId> {
	const provider = await testModelProvider(
		t,
		{ workspace: home, by: owner, script: [callAnswer(tool, args), "Done."] },
		context,
	);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
	return asServer(async (ctx) => {
		const things = await ctx.get(Things, {});
		const by = { kind: "person", person: owner.person } as const;
		const made = await makeWorkspace(
			things,
			SessionWorkspace,
			{ workspace: home, name: "Errands", input: { model }, by },
			ctx,
		);
		return sessionOf(made.workspace);
	});
}

/** Sends the owner's input to `session` and waits for the agent's answer; the conversation's window then. */
async function send(session: SessionId): Promise<ConversationView> {
	await as(owner, async (ctx) => {
		const feed = await mainOf(session, ctx);
		await withTicks(feed, "send")!.submit({ parts: ["Go."], whenBusy: "steer", requestId: uuidv7() }, ctx);
	});
	return answerIn(session);
}

/** Waits for the agent's answer in `session`'s main conversation; the conversation's window then. */
function answerIn(session: SessionId): Promise<ConversationView> {
	return as(owner, async (ctx) => {
		const read = withTicks(await mainOf(session, ctx), "read")!;
		return (await until(read.view, (view) => answered(view as ConversationView | null), within("the answer", ctx)))!;
	}) as Promise<ConversationView>;
}

/** `session`'s main conversation, as the caller of `ctx` holds it. */
async function mainOf(session: SessionId, ctx: Ctx<PiRoamPrincipal>) {
	const things = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
	const [row] = (await until(things.list, (list) => list.rows.length > 0, within("the agent's row", ctx))).rows;
	const agent = await ctx.get(AgentKind.contract, { workspace: session, thing: idOf(AgentKind, row!)! });
	const main = (await until(agent.main, (key) => key !== null, within("the main conversation", ctx)))!;
	return ctx.get(AgentConversation, { session, conversation: main });
}

/** The request of the card placed in `session`'s main conversation: waits for it. */
function cardIn(session: SessionId) {
	return as(owner, async (ctx) => {
		const read = withTicks(await mainOf(session, ctx), "read")!;
		const card = (view: unknown) =>
			(view as ConversationView | null)?.entries.find((entry) => entry.kind === "pi.things.request");
		const view = await until(read.view, (now) => card(now) !== undefined, within("the request's card", ctx));
		return (card(view)?.data as { request: string }).request;
	});
}

/** The approval request the owner is asked to answer: waits for it in their Inbox. */
function asked() {
	return as(owner, async (ctx) => {
		const inbox = await ctx.get(RequestInbox, {});
		const watching = await inbox.revision.watch(ctx);
		try {
			for (;;) {
				const revision = inbox.revision.value;
				const [row] = (await inbox.actionablePage({ limit: 10 }, ctx)).rows;
				if (row !== undefined) return row.request;
				await until(inbox.revision, (now) => now !== revision, within("the approval request", ctx));
			}
		} finally {
			await watching.stop();
		}
	});
}

/** How many requests the owner may answer now. */
function inboxCount() {
	return as(owner, async (ctx) => (await ctx.get(RequestInbox, {})).count({}, ctx));
}

/** Whether a conversation's window holds the agent's final answer. */
function answered(view: ConversationView | null): boolean {
	return view?.entries.some((entry) => entry.kind === "pi.assistant" && textOf(entry) === "Done.") ?? false;
}

/** The text of the window's last tool result. */
function lastToolResult(view: ConversationView): string {
	const results = view.entries.filter((entry) => entry.kind === "pi.tool-result");
	const message = (results.at(-1) as EntryRecord | undefined)?.model?.[0];
	if (message?.role !== "toolResult") return "";
	return message.content.map((part) => (part.type === "text" ? part.text : "")).join("");
}

/** An answer's text: its message's text parts, joined. */
function textOf(entry: EntryRecord): string | undefined {
	const message = entry.model?.[0];
	if (message?.role !== "assistant") return undefined;
	return message.content.map((part) => (part.type === "text" ? part.text : "")).join("");
}

function asServer<T>(fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
	return t.host.root(fn, context);
}

async function as<T>(who: PagePerson, fn: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
	return (await t.client(who, context)).root(fn, context);
}
