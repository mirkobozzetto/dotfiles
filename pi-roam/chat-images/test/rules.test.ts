// The plugin's own rules, without a page: which mentions are attached pictures, what the wrap refuses to touch, and
// what is kept of the pictures loaded.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type Picture, Pictures } from "../pictures.ts";
import { uploaded } from "../uploads.ts";
import { wrapFileChip } from "../wrap.ts";

describe("an attached file", () => {
	const machine = "m1";
	const at = (path: unknown, label = "image.png") => uploaded({ machine, path }, label)?.path;
	it("is a file right in a place's uploads folder, on every system", () => {
		for (const path of [
			"/Users/ann/Library/Application Support/Pi/uploads/s1/1a2b3c4d-image.png",
			"/home/ann/.local/share/pi/uploads/s1/1a2b3c4d-image.png",
			"C:\\Users\\ann\\AppData\\Local\\Pi\\uploads\\s1\\1a2b3c4d-image.png",
		])
			assert.equal(at(path), path);
	});
	it("is no other file, folder or subject", () => {
		assert.equal(at("/home/ann/code/garden/docs/light.png"), undefined);
		assert.equal(at("/home/ann/pi/uploads/s1/deep/image.png"), undefined);
		assert.equal(at("/home/ann/pi/uploads/s1/folder", "folder/"), undefined);
		assert.equal(at("image.png"), undefined);
		for (const subject of [null, "x", 3, [], {}, { machine: 1, path: "/a" }, { machine, path: 7 }])
			assert.equal(uploaded(subject, "image.png"), undefined);
	});
});

describe("the wrap of the file chip", () => {
	const BuiltIn = () => null;
	const Mine = () => null;
	const look = { shows: () => true, component: () => null };
	it("puts the chip in place, then the built-in one back", () => {
		const page = { chip: BuiltIn, look };
		const undo = wrapFileChip({ page }, () => Mine);
		assert.equal(page.chip, Mine);
		undo?.();
		assert.equal(page.chip, BuiltIn);
	});
	it("leaves another plugin's later chip alone", () => {
		const page = { chip: BuiltIn, look };
		const undo = wrapFileChip({ page }, () => Mine);
		const Other = () => null;
		page.chip = Other;
		undo?.();
		assert.equal(page.chip, Other);
	});
	it("touches nothing of any other shape, and throws nothing", () => {
		const shapes: unknown[] = [
			undefined,
			null,
			"chip",
			{},
			{ page: null },
			{ page: { look } },
			{ page: { chip: "FileChip", look } },
			{ page: { chip: { render: BuiltIn }, look } },
			{ page: { chip: BuiltIn } },
			{ page: { chip: BuiltIn, look: { component: () => null } } },
			{ page: Object.freeze({ chip: BuiltIn, look }) },
			{
				page: {
					get chip() {
						return BuiltIn;
					},
					look,
				},
			},
		];
		for (const shape of shapes) {
			const before = (shape as { page?: { chip?: unknown } } | null | undefined)?.page?.chip;
			assert.equal(
				wrapFileChip(shape, () => Mine),
				undefined,
			);
			assert.equal((shape as { page?: { chip?: unknown } } | null | undefined)?.page?.chip, before);
		}
	});
});

describe("the pictures loaded", () => {
	const picture = (src: string, bytes = 1): Picture => ({ src, width: 1, height: 1, bytes });
	it("are loaded once per file, however many chips show it", async () => {
		const pictures = new Pictures(() => {});
		let loads = 0;
		const load = async () => {
			loads += 1;
			return picture("a");
		};
		pictures.use("a");
		pictures.use("a");
		await Promise.all([pictures.load("a", load), pictures.load("a", load)]);
		assert.equal(loads, 1);
		assert.equal(pictures.state("a").kind, "loaded");
	});
	it("are kept a while once no chip shows them, the first left going first, and all go with the page", async () => {
		const released: string[] = [];
		const pictures = new Pictures((src) => released.push(src));
		const close = pictures.open();
		for (let at = 0; at < 62; at++) {
			const leave = pictures.use(`${at}`);
			await pictures.load(`${at}`, async () => picture(`${at}`));
			leave();
		}
		assert.deepEqual(released, ["0", "1"]);
		const leave = pictures.use("61");
		close();
		assert.equal(released.length, 61);
		assert.equal(pictures.state("61").kind, "loaded", "still shown");
		leave();
		assert.equal(released.length, 62);
	});
	it("that failed are asked again by the next chip", async () => {
		const pictures = new Pictures(() => {});
		pictures.open();
		const leave = pictures.use("a");
		await pictures.load("a", () => Promise.reject(new Error("gone")));
		assert.equal(pictures.state("a").kind, "failed");
		leave();
		assert.equal(pictures.state("a").kind, "idle");
	});
});
