import { mount } from "@vue/test-utils";
import { expect, test } from "vitest";
import { countChanges, Diff, diffLines, VersionSwitcher } from "../src";

const marks = { same: " ", added: "+", removed: "-" };
const shown = (before: string, after: string) => diffLines(before, after).map((row) => `${marks[row.kind]}${row.text}`);
const letters = (seed: number) => Array.from({ length: 60 }, (_, at) => "abcd"[(at * seed + ((at * at) % 7)) % 4]!);
const text = (word: string) => Array.from({ length: 6000 }, (_, at) => `${word} ${at}`).join("\n");

test("lines that moved apart stay matched, and a replaced line comes before its new one", () => {
	expect(shown("a\nb\nc\nd\n", "a\nx\nc\nd\ne")).toEqual([" a", "-b", "+x", " c", " d", "+e"]);
	expect(shown("", "a\nb")).toEqual(["+a", "+b"]);
	expect(shown("a", "")).toEqual(["-a"]);
	expect(shown("a\r\nb", "a\nb")).toEqual([" a", " b"]);
});

test("either side can be read back from the diff", () => {
	for (let seed = 1; seed < 30; seed++) {
		const [before, after] = [letters(seed), letters(seed + 3)];
		const rows = diffLines(before.join("\n"), after.join("\n"));
		expect(rows.filter((row) => row.kind !== "added").map((row) => row.text)).toEqual(before);
		expect(rows.filter((row) => row.kind !== "removed").map((row) => row.text)).toEqual(after);
	}
});

test("an edited line marks its changed words; a new line marks none", () => {
	const [removed, added] = diffLines("The fee is 200 rupees.", "The fee is 250 rupees.");
	expect(removed!.pieces?.filter((piece) => piece.changed)).toEqual([{ text: "200", changed: true }]);
	expect(added!.pieces?.filter((piece) => piece.changed)).toEqual([{ text: "250", changed: true }]);
	expect(diffLines("Opening hours", "Bring a photo ID")[1]!.pieces).toBeUndefined();
});

test("two long texts with nothing in common still end", () => {
	const start = performance.now();
	expect(countChanges(diffLines(text("old"), text("new")))).toEqual({ added: 6000, removed: 6000 });
	expect(performance.now() - start).toBeLessThan(2000);
});

test("a long unchanged stretch folds, and opens in place", async () => {
	const lines = Array.from({ length: 20 }, (_, at) => `Line ${at}`);
	const diff = mount(Diff, { props: { before: lines.join("\n"), after: [...lines, "Line 20"].join("\n") } });
	expect(diff.text()).not.toContain("Line 3");
	expect(diff.get("[data-slot=diff-fold]").text()).toBe("18 unchanged lines");
	await diff.get("[data-slot=diff-fold]").trigger("click");
	expect(diff.text()).toContain("Line 3");
});

test("the switcher steps between its ends, and one version needs none", async () => {
	const switcher = mount(VersionSwitcher, { props: { modelValue: 2, count: 2 } });
	const [previous, next] = switcher.findAll("button");
	expect(next!.attributes("disabled")).toBeDefined();
	await previous!.trigger("click");
	expect(switcher.emitted("update:modelValue")).toEqual([[1]]);
	expect(
		mount(VersionSwitcher, { props: { modelValue: 1, count: 1 } })
			.find("[data-slot=version-switcher]")
			.exists(),
	).toBe(false);
});
