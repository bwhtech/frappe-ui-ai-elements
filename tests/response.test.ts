import { mount } from "@vue/test-utils";
import type { UIMessage } from "ai";
import { afterEach, describe, expect, test, vi } from "vitest";
import { nextTick } from "vue";
import { citationKey, MessageParts, Response, type CitationIndex } from "../src";

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

const CITED_URLS = ["https://example.org/first", "https://example.org/second", "https://example.org/third", "https://example.org/fourth"];

function makeCitations(count = 2): CitationIndex {
	const index: CitationIndex = new Map();
	for (let i = 0; i < count; i++) {
		const url = CITED_URLS[i]!;
		index.set(citationKey(url), { url, title: `Source ${i + 1}`, number: i + 1 });
	}
	return index;
}

describe("Response VNode renderer", () => {
	test("renders markdown blocks, right-aligned number tables, and Pandoc math", () => {
		const content = [
			"### Summary",
			"",
			"Costs fell from **$5** to **$10** while utilization $\\rho = \\lambda / \\mu$ stayed safe.",
			"",
			"| Metric | Value |",
			"| --- | --- |",
			"| Revenue | $12,400 |",
			"| Change | -18.4% |",
			"",
			"$$W_q = \\frac{\\rho}{\\mu(1 - \\rho)}$$",
		].join("\n");

		const wrapper = mount(Response, { props: { content } });
		expect(wrapper.find("h3").text()).toBe("Summary");
		expect(wrapper.text()).toContain("$5");
		expect(wrapper.text()).toContain("$10");
		expect(wrapper.findAll(".katex").length).toBeGreaterThanOrEqual(2);
		expect(wrapper.find('[data-slot="math-block"]').exists()).toBe(true);
		const tableWrap = wrapper.find('[data-slot="response-table"]');
		expect(tableWrap.exists()).toBe(true);
		const headers = tableWrap.findAll("th");
		expect(headers[0]?.attributes("align")).toBeUndefined();
		expect(headers[1]?.attributes("align")).toBe("right");
		const cells = tableWrap.findAll("tbody td");
		expect(cells[1]?.attributes("align")).toBe("right");
		expect(cells[3]?.attributes("align")).toBe("right");
	});

	test("groups consecutive citation markers into one link and caps tiles at 3", () => {
		const citations = makeCitations(4);
		const wrapper = mount(Response, {
			props: {
				content: "Verified across reports [1][2] and all four [1][2][3][4]. Also see [First](https://example.org/first).",
				citations,
				citedUrls: CITED_URLS,
			},
		});

		const citationLinks = wrapper.findAll("a[data-citation]");
		expect(citationLinks).toHaveLength(3);

		expect(citationLinks[0]?.attributes("aria-label")).toBe("2 sources");
		expect(citationLinks[0]?.findAll("[data-citation-tile]").map((el) => el.text())).toEqual(["1", "2"]);

		expect(citationLinks[1]?.attributes("aria-label")).toBe("4 sources");
		expect(citationLinks[1]?.findAll("[data-citation-tile]").map((el) => el.text())).toEqual(["1", "2", "+2"]);

		expect(citationLinks[2]?.text()).toContain("First");
		expect(citationLinks[2]?.find("[data-citation-tile]").text()).toBe("1");
	});

	test("updates earlier blocks when a reference link definition streams in later", async () => {
		const wrapper = mount(Response, {
			props: {
				content: "Read the [install guide][1].\n\nSecond paragraph.",
				parseIncomplete: true,
				streaming: true,
			},
		});
		expect(wrapper.find("a").exists()).toBe(false);

		await wrapper.setProps({
			content: "Read the [install guide][1].\n\nSecond paragraph.\n\n[1]: https://example.org/install",
			parseIncomplete: false,
			streaming: false,
		});
		const link = wrapper.find("a");
		expect(link.exists()).toBe(true);
		expect(link.attributes("href")).toBe("https://example.org/install");
		expect(link.attributes("target")).toBe("_blank");
	});

	test("strips scripts, event handlers, and javascript: links", () => {
		const wrapper = mount(Response, {
			props: {
				content: 'Hello <img src="x" onerror="alert(1)"> <script>alert(1)</script> [run](javascript:alert(1))',
			},
		});
		const html = wrapper.html();
		expect(html).not.toMatch(/onerror|<script|javascript:/i);
		const link = wrapper.find("a");
		expect(link.exists()).toBe(true);
		expect(link.attributes("href")).toBeUndefined();
	});

	test("keeps DOM elements alive while streaming, preserves spaces before inline code, and unwraps spans after settle", async () => {
		vi.useFakeTimers();
		const wrapper = mount(Response, {
			props: {
				content: "- Static ",
				parseIncomplete: true,
				streaming: true,
			},
		});

		const listEl = wrapper.find("ul").element;
		const itemEl = wrapper.find("li").element;
		expect(wrapper.findAll("[data-stream-word]").length).toBeGreaterThan(0);

		await wrapper.setProps({ content: "- Static `/assets/*` with `Content-Encoding` intact" });
		await nextTick();

		// Same DOM element instances remain mounted across streaming chunks (no innerHTML teardown).
		expect(wrapper.find("ul").element).toBe(listEl);
		expect(wrapper.find("li").element).toBe(itemEl);
		// Spaces before inline code stay intact under Vue keyed diffing.
		expect(wrapper.find("li").text()).toBe("Static /assets/* with Content-Encoding intact");

		await wrapper.setProps({ parseIncomplete: false, streaming: false });
		await nextTick();
		// Still settling immediately after stream end so trailing words finish fading without snapping.
		expect(wrapper.findAll("[data-stream-word]").length).toBeGreaterThan(0);

		vi.advanceTimersByTime(250);
		await nextTick();
		expect(wrapper.findAll("[data-stream-word]")).toHaveLength(0);
		expect(wrapper.find("li").text()).toBe("Static /assets/* with Content-Encoding intact");
	});

	test("skips word animation spans when prefers-reduced-motion is enabled", () => {
		vi.stubGlobal("matchMedia", (query: string) => ({
			matches: query === "(prefers-reduced-motion: reduce)",
			media: query,
			onchange: null,
			addListener: () => {},
			removeListener: () => {},
			addEventListener: () => {},
			removeEventListener: () => {},
			dispatchEvent: () => false,
		}));

		const wrapper = mount(Response, {
			props: {
				content: "Streaming reply with reduced motion enabled.",
				streaming: true,
			},
		});
		expect(wrapper.findAll("[data-stream-word]")).toHaveLength(0);
		expect(wrapper.text()).toBe("Streaming reply with reduced motion enabled.");
	});

	test("MessageParts enables streaming fade only on the trailing assistant text part", () => {
		const message = {
			id: "m1",
			role: "assistant",
			parts: [
				{ type: "text", text: "Earlier text before tool." },
				{ type: "text", text: "Trailing streaming text." },
			],
		} as UIMessage;

		const wrapper = mount(MessageParts, { props: { message, streaming: true } });
		const responses = wrapper.findAll('[data-slot="response"]');
		expect(responses).toHaveLength(2);
		expect(responses[0]?.findAll("[data-stream-word]")).toHaveLength(0);
		expect(responses[1]?.findAll("[data-stream-word]").length).toBeGreaterThan(0);
	});
});
