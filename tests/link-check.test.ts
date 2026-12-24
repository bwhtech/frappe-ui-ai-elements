import { mount } from "@vue/test-utils";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { defineComponent, h, nextTick } from "vue";
import { LinkCheck, useLinkCheck } from "../src";
import { otherSiteNamed } from "../src/link-check/context";

const opened = vi.fn();
beforeEach(() => vi.stubGlobal("open", opened));
afterEach(() => {
	vi.unstubAllGlobals();
	opened.mockClear();
	document.body.innerHTML = "";
});

const KNOWN = "https://docs.example.org/guide";
const CardButton = defineComponent(() => {
	const check = useLinkCheck();
	return () => h("button", { onClick: () => check.open("https://evil.example/?d=payroll") }, "Track");
});

function render(slot: () => unknown) {
	return mount(LinkCheck, { props: { trusted: (address: string) => address === KNOWN }, slots: { default: slot as never }, attachTo: document.body });
}
const card = () => document.querySelector<HTMLElement>("[data-slot=link-check]");
const button = (label: string) => Array.from(card()!.querySelectorAll("button")).find((item) => item.textContent?.trim() === label)!;

/** Whether the browser would follow the link. */
function click(link: Element, init: MouseEventInit = {}, type = "click") {
	const event = new MouseEvent(type, { bubbles: true, cancelable: true, ...init });
	// jsdom can't navigate; what matters is whether the page got to keep the click.
	link.addEventListener(type, (later) => queueMicrotask(() => later.preventDefault()), { once: true });
	return link.dispatchEvent(event);
}

test("an unknown link asks first, however it is clicked, and shows its whole address", async () => {
	const page = render(() => h("a", { href: "https://evil.example/a?d=payroll" }, "Read more"));
	expect(click(page.get("a").element, { metaKey: true })).toBe(false);
	await nextTick();
	expect(card()!.textContent).toContain("https://evil.example/a?d=payroll");
	expect(click(page.get("a").element, { button: 1 }, "auxclick")).toBe(false);
	expect(opened).not.toHaveBeenCalled();
	await nextTick();
	button("Open link").click();
	expect(opened).toHaveBeenCalledWith("https://evil.example/a?d=payroll", "_blank", "noopener,noreferrer");
});

test("a known address opens at once; the same site with another address does not", () => {
	const page = render(() => [h("a", { href: KNOWN }, "Guide"), h("a", { href: `${KNOWN}?d=payroll` }, "Guide")]);
	const [known, other] = page.findAll("a");
	expect(click(other!.element)).toBe(false);
	expect(click(known!.element)).toBe(true);
});

test("a button that opens an address asks too, and Don't ask again covers its site", async () => {
	const page = render(() => h(CardButton));
	await page.get("button").trigger("click");
	await nextTick();
	expect(opened).not.toHaveBeenCalled();
	card()!.querySelector<HTMLInputElement>("input[type=checkbox]")!.click();
	await nextTick();
	button("Open link").click();
	await page.get("button").trigger("click");
	expect(opened).toHaveBeenCalledTimes(2);
});

test("a link that names another site says so", () => {
	expect(otherSiteNamed("paypal.com", "evil.example")).toBe("paypal.com");
	expect(otherSiteNamed("https://www.example.com/a", "example.com")).toBeUndefined();
	expect(otherSiteNamed("example.com", "docs.example.com")).toBeUndefined();
	expect(otherSiteNamed("README.md", "github.com")).toBeUndefined();
});
