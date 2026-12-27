// The field in the whole app, in a throwaway Pi: a real agent asks, the page answers, the agent is told.
import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readFile, realpath, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { PHONE } from "@earendil-works/pi-roam/v1/testing";
import { CHOICES, ROOT, type World, world } from "./world.ts";

let w: World;

afterEach(async () => {
	await w?.close();
});

const shot = (name: string) => w.browser.screenshot(join(ROOT, "docs", `${name}.png`));
const FIELD = "[data-free-answer] textarea";
const SUBMIT = "[data-free-answer] button[type=submit]";
const there = (selector: string, is = true) =>
	w.browser.wait(`(document.querySelector(${JSON.stringify(selector)}) !== null) === ${is}`);
const marked = () =>
	w.browser.evaluate<string | null>(`(() => { const e = document.querySelector("[data-free-answer] [role=radio][aria-checked=true]");
		return e === null ? null : (e.dataset.codingAnswer ?? "own"); })()`);
const press = async (key: string, code: number, modifiers = 0) => {
	for (const type of ["rawKeyDown", "keyUp"])
		await w.browser.call("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode: code, modifiers });
};
/** Nothing went wrong that a person, the browser's console or the server's log would show. */
const clean = () => {
	assert.deepEqual(w.browser.errors, []);
	assert.deepEqual(w.server.errors, []);
	assert.deepEqual(w.server.pageErrors, []);
};

it("answers with what was written, as it was written", async () => {
	w = await world();
	const { browser } = w;
	await w.asked();
	await there(FIELD);
	await shot("card-light");
	assert.equal(await browser.evaluate(`document.querySelector("${SUBMIT}").disabled`), true, "nothing to send yet");
	await browser.type(FIELD, "Neither: raw wood,");
	await browser.call("Input.insertText", { text: "\nwith \"two\" coats of oil. " });
	assert.equal(await marked(), "own");
	// A choice and back: the words stay.
	await browser.click(`[data-free-answer] [data-coding-answer="${CHOICES[1]}"]`);
	assert.equal(await marked(), CHOICES[1]);
	await browser.click("[data-free-answer-own]");
	assert.equal(await marked(), "own");
	await shot("written-light");
	await browser.click(SUBMIT);
	assert.deepEqual(await w.told(), { status: "resolved", text: "Neither: raw wood,\nwith \"two\" coats of oil. " });
	await browser.wait(`document.body.textContent.includes("Understood.")`);
	await there("[data-request-settled]");
	await shot("answered-light");
	clean();
});

it("answers with a choice as before", async () => {
	w = await world();
	await w.asked();
	await there(FIELD);
	await w.browser.click(`[data-free-answer] [data-coding-answer="${CHOICES[0]}"]`);
	await w.browser.click(SUBMIT);
	assert.deepEqual(await w.told(), { status: "resolved", text: CHOICES[0] });
	clean();
});

it("answers with the keyboard alone", async () => {
	w = await world();
	const { browser } = w;
	await w.asked();
	await there(FIELD);
	await browser.evaluate(`document.querySelector('[data-free-answer] [role=radio]').focus()`);
	await press("ArrowDown", 40);
	await press("ArrowDown", 40);
	await browser.wait(`document.activeElement.matches("[data-free-answer-own]")`);
	await press("Tab", 9);
	await browser.wait(`document.activeElement.matches("${FIELD}")`);
	await browser.call("Input.insertText", { text: "Red" });
	// The caret's keys stay in the field.
	await press("ArrowUp", 38);
	await press("ArrowLeft", 37);
	assert.equal(await browser.evaluate(`document.activeElement.matches("${FIELD}")`), true);
	assert.equal(await marked(), "own");
	await press("Enter", 13, 2);
	assert.deepEqual(await w.told(), { status: "resolved", text: "Red" });
	clean();
});

it("has the field in the Inbox, dark, with what the card had", async () => {
	w = await world({ colorScheme: "dark" });
	const { browser } = w;
	await w.asked();
	await browser.type(FIELD, "Raw wood");
	await shot("card-dark");
	await browser.click("[data-coding-inbox-entry]");
	await browser.click("[data-coding-inbox-row]");
	await there(`[data-coding-inbox-detail] ${FIELD}`);
	assert.equal(await browser.evaluate(`document.querySelector("[data-coding-inbox-detail] ${FIELD}").value`), "Raw wood");
	await browser.settled("[data-coding-inbox-detail]");
	await shot("inbox-dark");
	await browser.click(`[data-coding-inbox-detail] ${SUBMIT}`);
	assert.deepEqual(await w.told(), { status: "resolved", text: "Raw wood" });
	clean();
});

it("fits a phone, dark", async () => {
	w = await world({ viewport: PHONE, colorScheme: "dark" });
	const { browser } = w;
	await w.asked();
	await browser.type(FIELD, "Neither: raw wood, with two coats of oil, and the hinges stay black as they are today.");
	assert.equal(await browser.evaluate("document.documentElement.scrollWidth"), PHONE.width);
	await shot("phone-dark");
	await browser.click(SUBMIT);
	assert.equal((await w.told()).status, "resolved");
	clean();
});

it("goes with the plugin and comes back with it, on a page that stays open", async () => {
	// In the Pi's own plugins folder, as one a person may switch (a plugin under test may not be).
	w = await world({ plugins: [] });
	await cp(ROOT, join(w.server.userRoot, "free-answer"), {
		recursive: true,
		filter: (path) => !/\/(test|docs)$/.test(path),
	});
	await w.server.apply(context);
	await w.asked();
	await there(FIELD);
	const turn = async (on: boolean) => {
		const { value: runtime } = await w.server.host.registry(ServerRuntime, context);
		const request = { plugins: ["mirko.free-answer"], on };
		const answer = await runtime.plugins.change({ kind: "switch", request }, context);
		assert.notEqual(answer.kind, "refused", JSON.stringify(answer));
	};
	await turn(false);
	await there(FIELD, false);
	await there("[data-coding-answer]");
	await turn(true);
	await there(FIELD);
	await w.browser.type(FIELD, "Red");
	await w.browser.click(SUBMIT);
	assert.deepEqual(await w.told(), { status: "resolved", text: "Red" });
	clean();
});

/** A folder outside this plugin's, as Pi loads no plugin inside another. */
const folder = async (name: string) => join(await realpath(await mkdtemp(join(tmpdir(), "free-answer-"))), name);

/** Pi's things plugin as a later Pi could ship it: its question form no longer a plain function. */
async function laterForm(): Promise<string> {
	const api = await realpath(fileURLToPath(import.meta.resolve("@earendil-works/pi-roam/v1")));
	const copy = await folder("things");
	await cp(join(api.slice(0, api.indexOf("/pi-roam/dist/")), "pi-roam/plugins/things"), copy, { recursive: true });
	const file = join(copy, "web.tsx");
	const source = await readFile(file, "utf8");
	const edited = `import { memo } from "react";\n${source.replace("Question, QuestionForm,", "Question, memo(QuestionForm) as never,")}`;
	assert.ok(edited.includes("memo(QuestionForm)"), "the edit applies");
	await writeFile(file, edited);
	return copy;
}

/** A plugin that leaves Pi's question type as a later Pi could have it: not to be changed. */
async function laterServer(): Promise<string> {
	const made = await folder("later");
	await mkdir(made);
	await writeFile(
		join(made, "plugin.json"),
		JSON.stringify({ name: "later.pi", version: "0.1.0", title: "Later", description: "A later Pi's question type." }),
	);
	await writeFile(
		join(made, "server.ts"),
		`import { contribute, defineFacet, plugin, Question } from "@earendil-works/pi-roam/v1";
const Types = plugin("pi.things").registry("request-types", { version: 1 });
export default defineFacet((host) => {
	contribute(host, "later.pi.freeze", (self) => {
		self.on(self.registry(Types), async ({ value }) => void Object.freeze(value?.get(Question.name)?.value));
	});
});
`,
	);
	return made;
}

it("leaves Pi's card on a later Pi whose form has another shape", async () => {
	w = await world({ shipped: [await laterForm()], leaveOut: ["things"] });
	await stays();
});

it("leaves Pi's card on a later Pi whose server keeps its question type", async () => {
	w = await world({ plugins: [await laterServer(), ROOT] });
	await stays();
	// The type is this process's own: every test after this one would find it so. Keep it last.
});

async function stays() {
	await w.asked();
	assert.equal(await w.browser.evaluate("document.querySelector('[data-free-answer]') === null"), true);
	await w.browser.click(`[data-coding-answer="${CHOICES[0]}"]`);
	await w.browser.wait("document.querySelector('form button[type=submit]:not(:disabled)') !== null");
	await w.browser.click("form:has([data-coding-answer]) button[type=submit]");
	assert.deepEqual(await w.told(), { status: "resolved", text: CHOICES[0] });
	clean();
}
