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
	test("renders headings h1–h6, blockquotes, horizontal rules, and line breaks", () => {
		const content = [
			"# H1",
			"## H2",
			"### H3",
			"#### H4",
			"##### H5",
			"###### H6",
			"",
			"Line one\nLine two<br>Line three",
			"",
			"> Outer quote",
			">",
			"> > Nested **bold** quote",
			"",
			"---",
		].join("\n");

		const wrapper = mount(Response, { props: { content } });
		for (let level = 1; level <= 6; level++) {
			expect(wrapper.find(`h${level}`).text()).toBe(`H${level}`);
		}
		const p = wrapper.find("p");
		expect(p.findAll("br")).toHaveLength(2);
		expect(wrapper.find("blockquote > blockquote strong").text()).toBe("bold");
		expect(wrapper.find("hr").exists()).toBe(true);
	});

	test("renders ordered lists with custom start, nested lists, and task lists", () => {
		const content = ["3. Third item", "   - Nested bullet", "4. Fourth item", "", "- [x] Shipped", "- [ ] Pending"].join("\n");

		const wrapper = mount(Response, { props: { content } });
		const ol = wrapper.find("ol");
		expect(ol.exists()).toBe(true);
		expect(ol.attributes("start")).toBe("3");
		expect(ol.find("ul li").text()).toBe("Nested bullet");

		const checkboxes = wrapper.findAll('input[type="checkbox"]');
		expect(checkboxes).toHaveLength(2);
		expect((checkboxes[0]!.element as HTMLInputElement).checked).toBe(true);
		expect((checkboxes[1]!.element as HTMLInputElement).checked).toBe(false);
		expect((checkboxes[0]!.element as HTMLInputElement).disabled).toBe(true);
	});

	test("renders inline emphasis, strikethrough, escapes, images, and external vs relative links", () => {
		const content = [
			"Mix **bold**, *italic*, ***both***, ~~old~~, \\*literal\\*, and `inline_code`.",
			"",
			"[External](https://example.org/docs) and [Local](/settings#profile) and [Anchor](#top).",
			"",
			"![Chart](https://example.org/chart.png) ![Blocked](javascript:alert(1))",
		].join("\n");

		const wrapper = mount(Response, { props: { content } });
		expect(wrapper.find("strong").text()).toBe("bold");
		expect(wrapper.find("em").text()).toBe("italic");
		expect(wrapper.find("del").text()).toBe("old");
		expect(wrapper.find("code").text()).toBe("inline_code");
		expect(wrapper.text()).toContain("*literal*");

		const links = wrapper.findAll("a");
		expect(links).toHaveLength(3);
		expect(links[0]?.attributes("href")).toBe("https://example.org/docs");
		expect(links[0]?.attributes("target")).toBe("_blank");
		expect(links[0]?.attributes("rel")).toBe("noreferrer");
		expect(links[1]?.attributes("href")).toBe("/settings#profile");
		expect(links[1]?.attributes("target")).toBeUndefined();
		expect(links[2]?.attributes("href")).toBe("#top");
		expect(links[2]?.attributes("target")).toBeUndefined();

		const images = wrapper.findAll("img");
		expect(images).toHaveLength(1);
		expect(images[0]?.attributes("src")).toBe("https://example.org/chart.png");
		expect(images[0]?.attributes("alt")).toBe("Chart");
	});

	test("renders tables with auto right-aligned numbers, preserves explicit alignment, and keeps table DOM alive while streaming rows", async () => {
		const header = ["| Metric | Note | Value | Centered |", "| --- | :--- | --- | :---: |", "| Revenue | Q4 | $12,400 | ok |"].join("\n");

		const wrapper = mount(Response, { props: { content: header, streaming: true } });
		const tableWrap = wrapper.find('[data-slot="response-table"]');
		expect(tableWrap.attributes("role")).toBe("region");
		expect(tableWrap.attributes("tabindex")).toBe("0");

		const tableEl = tableWrap.find("table").element;
		const firstRowEl = tableWrap.find("tbody tr").element;

		const headers = tableWrap.findAll("th");
		expect(headers[0]?.attributes("align")).toBeUndefined();
		expect(headers[1]?.attributes("align")).toBe("left");
		expect(headers[2]?.attributes("align")).toBe("right");
		expect(headers[3]?.attributes("align")).toBe("center");

		await wrapper.setProps({ content: `${header}\n| Change | YoY | -18.4% | up |` });
		await nextTick();

		expect(wrapper.find("table").element).toBe(tableEl);
		expect(wrapper.findAll("tbody tr")[0]?.element).toBe(firstRowEl);
		expect(wrapper.findAll("tbody tr")).toHaveLength(2);
		expect(wrapper.findAll("tbody tr")[1]?.findAll("td")[2]?.attributes("align")).toBe("right");
	});

	test("renders Pandoc inline/block math while leaving currency amounts as plain text", () => {
		const content = [
			"Costs fell from **$5** to **$10** while utilization $\\rho = \\lambda / \\mu$ stayed safe.",
			"",
			"$$W_q = \\frac{\\rho}{\\mu(1 - \\rho)}$$",
		].join("\n");

		const wrapper = mount(Response, { props: { content } });
		expect(wrapper.text()).toContain("$5");
		expect(wrapper.text()).toContain("$10");
		expect(wrapper.findAll(".katex").length).toBeGreaterThanOrEqual(2);
		expect(wrapper.find('[data-slot="math-block"]').exists()).toBe(true);
	});

	test("renders fenced CodeBlock and MermaidBlock including open streaming fences", async () => {
		const openSql = "```sql\nselect 1;";
		const wrapper = mount(Response, { props: { content: openSql, parseIncomplete: true, streaming: true } });
		expect(wrapper.find('[data-slot="code-block"]').exists()).toBe(true);
		expect(wrapper.find('[data-slot="code-block-title"]').text()).toBe("sql");
		expect(wrapper.text()).toContain("select 1;");

		const openMermaid = "```mermaid\ngraph TD\n  A --> B";
		await wrapper.setProps({ content: openMermaid, parseIncomplete: true, streaming: true });
		expect(wrapper.find('[data-slot="mermaid-block"]').exists()).toBe(true);
		// While the fence is still open, MermaidBlock shows source code instead of mounting the diagram.
		expect(wrapper.find('[data-slot="mermaid-diagram"]').exists()).toBe(false);
		expect(wrapper.text()).toContain("A --> B");
	});

	test("repairs incomplete bold, inline code, strikethrough, link, and display math mid-stream", () => {
		const bold = mount(Response, { props: { content: "Working on **important", parseIncomplete: true, streaming: true } });
		expect(bold.find("strong").text()).toBe("important");

		const code = mount(Response, { props: { content: "Running `npm run", parseIncomplete: true, streaming: true } });
		expect(code.find("code").text()).toBe("npm run");

		const del = mount(Response, { props: { content: "Old ~~draft", parseIncomplete: true, streaming: true } });
		expect(del.find("del").text()).toBe("draft");

		const link = mount(Response, { props: { content: "See [docs](https://example.org/par", parseIncomplete: true, streaming: true } });
		expect(link.text()).toContain("docs");
		expect(link.text()).not.toContain("https://example.org/par");

		const openMath = "Before formula.\n\n$$\\sum_{i=1}^n";
		const mathWrapper = mount(Response, { props: { content: openMath, parseIncomplete: true, streaming: true } });
		expect(mathWrapper.find("p").text()).toBe("Before formula.");
		expect(mathWrapper.find('[data-slot="math-block"]').exists()).toBe(false);
	});

	test("groups consecutive citation markers into one link, caps tiles at 3, and opens CitationCard on focus", async () => {
		const citations = makeCitations(4);
		const wrapper = mount(Response, {
			attachTo: document.body,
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

		await citationLinks[0]!.trigger("focusin");
		await nextTick();
		expect(document.body.querySelector('[data-slot="citation-card"]')).not.toBeNull();
		expect(citationLinks[0]?.attributes("aria-expanded")).toBe("true");

		await citationLinks[0]!.trigger("keydown", { key: "Escape" });
		await nextTick();
		expect(document.body.querySelector('[data-slot="citation-card"]')).toBeNull();
		wrapper.unmount();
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

	test("sanitizes raw HTML tokens while keeping safe inline tags like sub and sup", () => {
		const wrapper = mount(Response, {
			props: {
				content: [
					'Hello H<sub>2</sub>O and x<sup>2</sup> <img src="x" onerror="alert(1)"> <script>alert(1)</script> [run](javascript:alert(1))',
					"",
					'<iframe src="https://evil.example"></iframe>',
				].join("\n"),
			},
		});
		const html = wrapper.html();
		expect(html).not.toMatch(/onerror|<script|<iframe|javascript:/i);
		expect(wrapper.find("sub").text()).toBe("2");
		expect(wrapper.find("sup").text()).toBe("2");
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

	test("settles earlier finished blocks while a later paragraph is still streaming", async () => {
		vi.useFakeTimers();
		const wrapper = mount(Response, {
			props: {
				content: "First paragraph finished.",
				streaming: true,
			},
		});

		expect(wrapper.findAll("p")[0]?.findAll("[data-stream-word]").length).toBeGreaterThan(0);

		// Start streaming a second paragraph while paragraph 1 stops changing.
		await wrapper.setProps({ content: "First paragraph finished.\n\nSecond paragraph starts" });
		await nextTick();
		expect(wrapper.findAll("p")).toHaveLength(2);
		expect(wrapper.findAll("p")[0]?.findAll("[data-stream-word]").length).toBeGreaterThan(0);

		// Keep updating paragraph 2 while paragraph 1's settle timer elapses.
		vi.advanceTimersByTime(120);
		await wrapper.setProps({ content: "First paragraph finished.\n\nSecond paragraph starts streaming" });
		vi.advanceTimersByTime(120);
		await nextTick();

		// Paragraph 1 has settled to plain text (0 spans), while paragraph 2 still animates.
		expect(wrapper.findAll("p")[0]?.findAll("[data-stream-word]")).toHaveLength(0);
		expect(wrapper.findAll("p")[1]?.findAll("[data-stream-word]").length).toBeGreaterThan(0);
	});

	test("streams non-Latin scripts and multi-codepoint emoji cleanly without corrupting text", async () => {
		vi.useFakeTimers();
		const sample = "नमस्ते दुनिया 👋🏽 — 日本語テスト ready";
		const wrapper = mount(Response, { props: { content: sample, streaming: true } });

		expect(wrapper.findAll("[data-stream-word]").length).toBeGreaterThan(3);
		expect(wrapper.text()).toBe(sample);

		await wrapper.setProps({ streaming: false });
		vi.advanceTimersByTime(250);
		await nextTick();
		expect(wrapper.findAll("[data-stream-word]")).toHaveLength(0);
		expect(wrapper.text()).toBe(sample);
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
