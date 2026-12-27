// The thumbnails in the whole app, in a throwaway Pi: a real paste, a real upload, the page of a headless Chromium. Full
// pages, as the rules are about what the app draws around a chip, across messages, and as plugins change.
import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, realpath, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { PHONE } from "@earendil-works/pi-roam/v1/testing";
import { png } from "./png.ts";
import { ROOT, type World, world } from "./world.ts";

let w: World;

afterEach(async () => {
	await w?.close();
});

const SHOTS = process.env.CHAT_IMAGES_SHOTS ?? join(ROOT, "docs");
const shot = (name: string) => w.browser.screenshot(join(SHOTS, `${name}.png`));

const LOADED = '[data-transcript-user] [data-chat-image="loaded"]';
const count = (selector: string) => w.browser.evaluate<number>(`document.querySelectorAll('${selector}').length`);
const shows = (selector: string, many: number) =>
	w.browser.wait(`document.querySelectorAll('${selector}').length === ${many}`);
const boxes = (selector: string) =>
	w.browser.evaluate<{ x: number; y: number; width: number; height: number; right: number }[]>(
		`[...document.querySelectorAll('${selector}')].map((e) => { const r = e.getBoundingClientRect();
			return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height), right: r.right }; })`,
	);
/** Nothing went wrong that a person, the browser's console or the server's log would show. */
const clean = () => {
	assert.deepEqual(w.browser.errors, []);
	assert.deepEqual(w.server.errors, []);
	assert.deepEqual(w.server.pageErrors, []);
};

const SEA = [60, 120, 200] as const;
const CLAY = [200, 90, 60] as const;
const LEAF = [60, 160, 90] as const;

it("shows pasted pictures while writing and once sent, side by side, and opens one full screen", async () => {
	w = await world();
	const { browser } = w;
	await w.open();
	await w.paste({ name: "image.png", bytes: png(1440, 900, CLAY) }, { name: "image.png", bytes: png(1200, 900, LEAF) });
	await shows("[data-message] [data-chat-image=written]", 2);
	await browser.call("Input.insertText", { text: "Which of these two do you prefer?" });
	await shot("writing-light");
	const written = await browser.evaluate<string[]>(
		"[...document.querySelectorAll('[data-chat-image=written] img')].map((e) => e.src)",
	);
	await browser.enter();
	await shows(LOADED, 2);
	const [first, second] = await boxes(LOADED);
	assert.equal(first!.y, second!.y, "on one line");
	assert.ok(second!.x >= first!.right, "one after the other");
	assert.ok(Math.abs(first!.width / first!.height - 1.6) < 0.02, "its proportions");
	assert.ok(first!.height <= 240);
	assert.deepEqual(
		await browser.evaluate(`[...document.querySelectorAll('${LOADED} img')].map((e) => e.src)`),
		written,
		"the pictures already loaded, not asked again",
	);
	await browser.wait(`document.body.textContent.includes("Seen.")`);
	await shot("sent-light");
	// Pi's own full screen, from the thumbnail, and back.
	await browser.click(`${LOADED}`);
	await browser.settled("[data-files-viewer]");
	await shot("full-screen");
	await browser.escape();
	await browser.wait("document.querySelector('[data-files-viewer]') === null");
	clean();
});

it("puts a picture among words on lines of its own, and copies it as before", async () => {
	w = await world();
	const { browser } = w;
	const file = await w.attached("plan.png", png(1600, 1000, SEA));
	await w.say("Here is the plan: ", file, " tell me what you think of it.");
	await w.open();
	await shows(LOADED, 1);
	assert.equal(await count("[data-transcript-user] [data-truncated]"), 0, "not folded");
	const copied = await browser.evaluate<string>(`(() => {
		const said = document.querySelector("[data-transcript-user] p");
		// From the first word to the last, as a person drags.
		getSelection().setBaseAndExtent(said.firstChild, 0, said.lastChild, said.lastChild.length);
		const data = new DataTransfer();
		said.dispatchEvent(new ClipboardEvent("copy", { clipboardData: data, bubbles: true, cancelable: true }));
		getSelection().removeAllRanges();
		return data.getData("text/plain");
	})()`);
	assert.match(copied, /^Here is the plan:\s+\S.*plan\.png\s+tell me what you think of it\.$/s);
	assert.ok(copied.includes(file.path));
	clean();
});

it("leaves every other mention as it is", async () => {
	w = await world();
	const { browser } = w;
	const other = join(w.server.home, "light.png");
	await writeFile(other, png(200, 100));
	const code = join(w.server.home, "build.ts");
	await writeFile(code, "export {};\n");
	const notes = await w.attached("notes.txt", Buffer.from("notes"));
	await w.say({ path: other, label: "light.png" }, " ", { path: code, label: "build.ts" }, " ", notes, " ");
	await w.say("And this one ", await w.attached("seen.png", png(300, 200)));
	await w.open();
	await shows(LOADED, 1);
	assert.equal(await count("[data-transcript-user] [data-mention-open] [data-chip-kind=mention]"), 3);
	assert.equal(await count("[data-chat-image]"), 1);
	assert.equal(await count("[data-chat-image-break]"), 1);
	clean();
});

it("shows today's chip for a file that is gone, broken or too large, and says nothing", async () => {
	w = await world();
	const { browser } = w;
	const gone = await w.attached("gone.png", png(10, 10));
	await unlink(gone.path);
	const broken = await w.attached("broken.png", Buffer.from("not a picture"));
	const large = await w.attached("large.png", Buffer.concat([png(10, 10), Buffer.alloc(26 * 1024 * 1024)]));
	await w.say("Three files: ", gone, " ", broken, " ", large, " and words.");
	await w.open();
	await shows("[data-transcript-user] [data-file-chip=place]", 3);
	await browser.wait("document.querySelector('[data-chat-image]') === null");
	assert.equal(await count("[data-chat-image-break]"), 0);
	assert.equal(await count("[data-error-line], [role=alert]"), 0);
	assert.deepEqual(
		browser.errors.filter((line) => !/Failed to load resource/.test(line)),
		[],
	);
	assert.deepEqual(w.server.errors, []);
	assert.deepEqual(w.server.pageErrors, []);
});

/** From the next document on: the downloads counted and held back, and each move of a message in sight noted. */
const WATCH = `
	window.downloads = 0;
	const asked = window.fetch;
	const gate = new Promise((open) => { window.letPicturesCome = open; });
	window.fetch = async (...args) => {
		if (String(args[0]).includes("/download/")) {
			window.downloads += 1;
			await gate;
		}
		return asked(...args);
	};
	window.jumps = [];
	let before;
	const look = () => {
		const now = new Map([...document.querySelectorAll("[data-transcript-user]")].map((e) => [e, Math.round(e.getBoundingClientRect().top)]));
		for (const [each, top] of now) {
			if (!before?.has(each) || before.get(each) === top || top < 0 || top > innerHeight) continue;
			window.moved = performance.now();
			if (window.still) window.jumps.push(top - before.get(each));
		}
		before = now;
		requestAnimationFrame(look);
	};
	requestAnimationFrame(look);
`;

const STILL = "performance.now() - (window.moved ?? 0) > 1000";

it("loads only what is near in a long conversation, and moves nothing as pictures come", async () => {
	w = await world();
	const { browser } = w;
	const MANY = 40;
	for (let at = 0; at < MANY; at++)
		await w.say(`Picture ${at}: `, await w.attached(`p${at}.png`, png(at % 2 ? 1200 : 500, at % 3 ? 500 : 900, SEA)));
	await browser.call("Page.addScriptToEvaluateOnNewDocument", { source: `if (window === top) { ${WATCH} }` });
	await w.open();
	await browser.wait("document.querySelector('[data-transcript-user] [data-chat-image]') !== null");
	await browser.wait("document.querySelectorAll('[data-chat-image=loading]').length >= 3");
	// What else the page draws as it opens moves the messages too: let it end before the pictures come.
	await browser.wait(STILL);
	await browser.evaluate("(window.still = true, window.letPicturesCome())");
	await browser.wait(`document.querySelectorAll('${LOADED}').length >= 3`);
	await browser.wait("document.querySelector('[data-chat-image=loading]') === null");
	const downloads = await browser.evaluate<number>("window.downloads");
	assert.ok(downloads >= 3 && downloads <= 12, `${downloads} of ${MANY}`);
	assert.deepEqual(await browser.evaluate("window.jumps"), [], "nothing moved");
	// Back up: the ones there load as they come near.
	await browser.evaluate("window.still = false");
	for (let step = 0; step < 6; step++) {
		await browser.call("Input.dispatchMouseEvent", { type: "mouseWheel", x: 700, y: 400, deltaX: 0, deltaY: -600 });
		await browser.evaluate("new Promise((done) => setTimeout(done, 250))");
	}
	await browser.wait(`window.downloads > ${downloads}`);
	await browser.wait("document.querySelector('[data-chat-image=loading]') === null");
	assert.ok((await browser.evaluate<number>("window.downloads")) < MANY);
	// Opened again: their exact place from the first frame.
	await browser.reload();
	await browser.evaluate("window.letPicturesCome()");
	await browser.wait("document.querySelector('[data-transcript-user] [data-chat-image]') !== null");
	const kept = await boxes("[data-transcript-user] [data-chat-image]");
	await browser.wait(`document.querySelectorAll('${LOADED}').length >= 3`);
	await browser.wait("document.querySelector('[data-chat-image=loading]') === null");
	const now = await boxes("[data-transcript-user] [data-chat-image]");
	assert.deepEqual(
		now.slice(-3).map(({ width, height }) => [width, height]),
		kept.slice(-3).map(({ width, height }) => [width, height]),
	);
	clean();
});

it("fits a phone, dark", async () => {
	w = await world({ viewport: PHONE, colorScheme: "dark" });
	const { browser } = w;
	await w.say(
		"Three from the garden ",
		await w.attached("a.png", png(1440, 900, LEAF)),
		" ",
		await w.attached("b.png", png(600, 1300, CLAY)),
		" ",
		await w.attached("c.png", png(1440, 900, SEA)),
	);
	await w.say(await w.attached("d.png", png(2400, 700, CLAY)), " and a wide one");
	await w.open();
	await shows(LOADED, 4);
	for (const { right } of await boxes(LOADED)) assert.ok(right <= PHONE.width);
	assert.equal(await browser.evaluate("document.documentElement.scrollWidth"), PHONE.width);
	const [a, b] = await boxes(LOADED);
	assert.equal(a!.y, b!.y);
	await w.paste({ name: "image.png", bytes: png(1440, 900, SEA) });
	await shows("[data-message] [data-chat-image=written]", 1);
	await shot("phone-writing-dark");
	clean();
});

it("fits a desktop, dark", async () => {
	w = await world({ colorScheme: "dark" });
	await w.say("Three from the garden ", await w.attached("a.png", png(1440, 900, LEAF)), " ", await w.attached("b.png", png(600, 1300, CLAY)));
	await w.open();
	await shows(LOADED, 2);
	await w.paste({ name: "image.png", bytes: png(1440, 900, SEA) });
	await shows("[data-message] [data-chat-image=written]", 1);
	await shot("sent-dark");
	clean();
});

it("goes with the plugin and comes back with it, on a page that stays open", async () => {
	// In the Pi's own plugins folder, as one a person may switch (a plugin under test may not be).
	w = await world({ plugins: [] });
	await cp(ROOT, join(w.server.userRoot, "chat-images"), {
		recursive: true,
		filter: (path) => !/\/(test|docs)$/.test(path),
	});
	await w.say("Look: ", await w.attached("a.png", png(1440, 900, LEAF)));
	await w.server.apply(context);
	await w.open();
	await shows(LOADED, 1);
	const turn = async (on: boolean) => {
		const { value: runtime } = await w.server.host.registry(ServerRuntime, context);
		const request = { plugins: ["mirko.chat-images"], on };
		const answer = await runtime.plugins.change({ kind: "switch", request }, context);
		assert.notEqual(answer.kind, "refused", JSON.stringify(answer));
	};
	await turn(false);
	await shows("[data-chat-image]", 0);
	await shows("[data-transcript-user] [data-file-chip=place]", 1);
	assert.equal(await count("[data-chat-image-break]"), 0);
	await turn(true);
	await shows(LOADED, 1);
	clean();
});

/** A copy of Pi's files plugin as a later Pi could ship it: `edit` on its page side's source. */
async function laterFiles(name: string, edit: (source: string) => string): Promise<string> {
	const api = await realpath(fileURLToPath(import.meta.resolve("@earendil-works/pi-roam/v1")));
	// Outside this plugin's folder: Pi loads no plugin inside another.
	const copy = join(await realpath(await mkdtemp(join(tmpdir(), "chat-images-"))), name, "files");
	await cp(join(api.slice(0, api.indexOf("/pi-roam/dist/")), "pi-roam/plugins/files"), copy, { recursive: true });
	const file = join(copy, "file-mention-web.tsx");
	const source = await readFile(file, "utf8");
	const edited = edit(source);
	assert.notEqual(edited, source, "the edit applies");
	await writeFile(file, edited);
	return copy;
}

for (const [name, edit, chip] of [
	["renamed", (s: string) => s.replace("chip: FileChip,", "...({ drawing: FileChip } as object),"), "[data-chip-kind=mention]"],
	["frozen", (s: string) => s.replace("mentionType(self, FileMention, {", "mentionType(self, FileMention, Object.freeze({").replace("pathReader: FilePathReader,\n\t});", "pathReader: FilePathReader,\n\t}));"), "[data-file-chip=place]"],
	["without-look", (s: string) => s.replace("look: PICTURE_LOOK,", ""), "[data-file-chip=place]"],
] as const)
	it(`does nothing on a later Pi whose file chip has another shape (${name})`, async () => {
		w = await world({ shipped: [await laterFiles(name, edit)], leaveOut: ["files"] });
		await w.say("Look: ", await w.attached("a.png", png(1440, 900, LEAF)), " there");
		await w.open();
		await shows(`[data-transcript-user] ${chip}`, 1);
		await w.browser.wait(`document.body.textContent.includes("Seen.")`);
		assert.equal(await count("[data-chat-image], [data-chat-image-break]"), 0);
		clean();
	});
