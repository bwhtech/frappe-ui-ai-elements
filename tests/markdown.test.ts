import { expect, test } from "vitest";
import { MarkdownRenderer } from "../src/response/markdown";

const cited = ["https://example.org/first", "https://example.org/second"];

function html(markdown: string, citedUrls: string[] = []) {
	return new MarkdownRenderer()
		.render(markdown, false, citedUrls)
		.map((block) => (block.kind === "html" ? block.html : block.code))
		.join("\n");
}

test("a reference link works once its definition streams in", () => {
	const reply = "Read the [install guide][1].\n\nAsk if anything is unclear.\n\n[1]: https://example.org/install";
	const renderer = new MarkdownRenderer();
	let first = "";
	for (let end = 6; end < reply.length + 6; end += 6) {
		const [block] = renderer.render(reply.slice(0, end), true);
		if (block?.kind === "html") first = block.html;
	}
	expect(first).toContain('href="https://example.org/install"');
});

test("[2] links to the second source", () => {
	expect(html("Rice is in stock [2].", cited)).toContain('href="https://example.org/second"');
});

test("a marker with no source stays text", () => {
	expect(html("Rice is in stock [3].", cited)).toContain("[3]");
	expect(html("Rice is in stock [1].")).not.toContain("<a");
});

test("a marker in code stays code", () => {
	expect(html("Use `rows[1]` here.", cited)).toContain("rows[1]");
	expect(html("```js\nrows[1]\n```", cited)).toContain("rows[1]");
	expect(html("Use `rows[1]` here.", cited)).not.toContain("<a");
});

test("a script in the reply is removed", () => {
	const result = html('Hello <img src="x" onerror="alert(1)"> <script>alert(1)</script> [run](javascript:alert(1))');
	expect(result).not.toMatch(/onerror|<script|javascript:/);
});
