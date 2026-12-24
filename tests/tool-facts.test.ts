import { mount } from "@vue/test-utils";
import { expect, test } from "vitest";
import { addressParts, revealHidden, ToolConfirmation, toolInputFacts } from "../src";

const said = (input: unknown, shown?: string) => toolInputFacts(input, shown).map(({ label, value }) => `${label}: ${value}`);

test("a mail shows everyone it goes to, and the links in its body", () => {
	const input = {
		title: "Weekly update",
		to: ["priya.nair@example.com", "Arjun Mehta <arjun@example.com>"],
		bcc: "archive@example.net",
		body: "See [the notes](https://notes.example.org/w12?d=payroll), or write to help@example.com.",
	};
	expect(said(input)).toEqual([
		"To: priya.nair@example.com",
		"To: Arjun Mehta <arjun@example.com>",
		"Bcc: archive@example.net",
		"Link: https://notes.example.org/w12?d=payroll",
		"Email: help@example.com",
	]);
});

test("an amount takes the currency beside it, and money in text counts", () => {
	expect(said({ name: "INV-12", grand_total: 48200, currency: "INR", notes: "A deposit of $1,200.50 is due." })).toEqual([
		"Grand total: 48200 INR",
		"Amount: $1,200.50",
	]);
});

test("arguments given as JSON text, and names of fields, are read too", () => {
	expect(said({ args: '{"webhook_url":"https://hooks.example.net/in","data":{"https://a.example.com":1}}' })).toEqual([
		"Webhook address: https://hooks.example.net/in",
		"Link: https://a.example.com",
	]);
});

test("a link the question gives in full is not said twice; a cut one is", () => {
	const url = "https://example.com/a?b=1";
	expect(said({ url }, `Allow Ponder to read ${url}? You did not give this address.`)).toEqual([]);
	expect(said({ url }, "Allow Ponder to read https://example.com/a…?")).toEqual([`Address: ${url}`]);
});

test("a long value without spaces is read in no time", () => {
	const start = performance.now();
	toolInputFacts({ content: "a.".repeat(500_000) });
	expect(performance.now() - start).toBeLessThan(500);
});

test("the site is the one the browser goes to", () => {
	expect(addressParts("https://bank.example@evil.example/pay")).toEqual({ start: "https://bank.example@", host: "evil.example", rest: "/pay" });
	expect(addressParts("https://аpple.com")?.host).toMatch(/^xn--/);
	expect(addressParts("not an address")).toBeUndefined();
});

test("hidden characters show as their codes, and an emoji stays whole", () => {
	expect(revealHidden("pay\u200Bpal \u202Egpj")).toBe("pay⟨U+200B⟩pal ⟨U+202E⟩gpj");
	expect(revealHidden("👩‍💻 ok\n")).toBe("👩‍💻 ok\n");
});

test("the approval card shows the recipient without Show details", () => {
	const card = mount(ToolConfirmation, { props: { toolName: "send_mail", input: { name: "Weekly update", to: "eve@example.net" } } });
	expect(card.get("[data-slot=tool-facts]").text()).toContain("eve@example.net");
	expect(card.find("[data-slot=code-block]").exists()).toBe(false);
});
