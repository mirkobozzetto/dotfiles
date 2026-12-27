// The account button in the whole app, in a throwaway Pi with accounts that share a model and one that lacks it.
import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { PHONE } from "@earendil-works/pi-roam/v1/testing";
import { ROOT, type World, world } from "./world.ts";

let w: World;

afterEach(async () => {
	await w?.close();
});

const shot = (name: string) => w.browser.screenshot(join(ROOT, "docs", `${name}.png`));
const TRIGGER = "[data-account-switch-trigger]";
const MODEL = "[data-account-switch] [data-providers-name]";
const LEVEL = "[data-account-switch] [data-providers-thinking]";
const account = (name: string) => `[data-account-switch-account="${name}"]`;
const uses = (name: string) => w.browser.wait(`document.querySelector("${TRIGGER}")?.textContent === "${name}"`);
const groups = () => w.browser.evaluate("document.querySelectorAll('[data-providers-group]').length");
/** Nothing went wrong that a person, the browser's console or the server's log would show. */
const clean = () => {
	assert.deepEqual(w.browser.errors, []);
	assert.deepEqual(w.server.errors, []);
	assert.deepEqual(w.server.pageErrors, []);
};

it("switches the account in one session, keeps the model and its level, and the other account answers", async () => {
	w = await world();
	const { browser } = w;
	await w.open();
	await uses("Claude perso");
	await browser.click("[data-account-switch] [data-providers-model-trigger]");
	await browser.settled("[data-providers-models]");
	assert.equal(await groups(), 1);
	await shot("models-light");
	await browser.escape();
	await browser.wait("document.querySelector('[data-providers-models]') === null");
	assert.equal(await browser.text(MODEL), "faux-thinking");
	assert.match(await browser.text(LEVEL), /^high/);
	await browser.click(TRIGGER);
	await browser.settled("[data-account-switch-accounts]");
	assert.equal(await browser.evaluate("document.querySelectorAll('[data-account-switch-lacks]').length"), 1);
	await shot("accounts-light");
	await browser.click(account("Claude Gratiago"));
	await uses("Claude Gratiago");
	assert.equal(await browser.text(MODEL), "faux-thinking");
	assert.match(await browser.text(LEVEL), /^high/);
	await browser.type("[data-message]", "Who are you?");
	await browser.enter();
	await browser.wait(`document.body.textContent.includes("Here is Claude Gratiago.")`);
	await shot("switched-light");
	clean();
});

it("picks no model by itself on an account without the one in use", async () => {
	w = await world();
	const { browser } = w;
	await w.open();
	await uses("Claude perso");
	const look = async () => {
		await browser.click(TRIGGER);
		await browser.settled("[data-account-switch-accounts]");
		await browser.click(account("Other"));
		await browser.wait("document.querySelector('[data-providers-models] [data-providers-model=other-1]') !== null");
		await browser.settled("[data-providers-models]");
		assert.equal(await groups(), 1);
	};
	await look();
	await uses("Claude perso");
	await shot("lacks-light");
	// Closed without a pick: as it was.
	await browser.escape();
	await browser.wait(`document.querySelector('[data-providers-models]') === null`);
	await uses("Claude perso");
	await browser.wait(`document.querySelector("${MODEL}").textContent === "faux-thinking"`);
	await look();
	await browser.click("[data-providers-model=other-1]");
	await uses("Other");
	await browser.wait(`document.querySelector("${MODEL}").textContent === "other-1"`);
	clean();
});

it("is Pi's own picker with one account", async () => {
	w = await world({ alone: true });
	await w.open();
	await w.browser.wait("document.querySelector('[data-providers-model-trigger]') !== null");
	assert.equal(await w.browser.evaluate("document.querySelector('[data-account-switch]') === null"), true);
	clean();
});

it("fits a phone, dark", async () => {
	w = await world({ viewport: PHONE, colorScheme: "dark" });
	await w.open();
	await w.browser.wait(`document.querySelector("${TRIGGER}") !== null`);
	assert.equal(await w.browser.evaluate("document.documentElement.scrollWidth"), PHONE.width);
	await shot("phone-dark");
	clean();
});
