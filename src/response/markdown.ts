import DOMPurify from "dompurify";
import { renderToString } from "katex";
import "katex/dist/katex.min.css";
import { Marked, type TokenizerAndRendererExtension, type Token, type Tokens, type TokensList } from "marked";

export type MarkdownBlock = { key: string; kind: "html"; html: string } | { key: string; kind: "code"; code: string; language: string; complete: boolean };

export type MarkdownTokenBlock =
	| { key: string; kind: "token"; raw: string; token: Token }
	| { key: string; kind: "code"; raw: string; code: string; language: string; complete: boolean };

/** Turns markdown into blocks; fenced code becomes its own block so it can render as a CodeBlock. */
export class MarkdownRenderer {
	// Finished blocks never change while a reply streams, so cache their HTML by source.
	private cache = new Map<string, string>();
	private links = "";

	/** With `citedUrls`, a marker like [3] becomes a link to the third page. */
	render(markdown: string, repairIncomplete: boolean, citedUrls: string[] = []): MarkdownBlock[] {
		const source = repairIncomplete ? repairMarkdown(markdown) : markdown;
		// Options given here replace the instance's defaults, which hold the maths extensions.
		citedPages = citedUrls;
		const tokens = marked.lexer(source, { ...marked.defaults, gfm: true, breaks: true });
		// A `[1]: https://…` definition usually streams in after the text that uses it.
		const links = JSON.stringify([tokens.links, citedUrls]);
		if (links !== this.links) this.cache.clear();
		this.links = links;
		const blocks = tokens.filter((token) => token.type !== "space" && token.type !== "def").map((token, index) => this.toBlock(token, index, tokens.links));
		// A fence still streaming was closed by repairMarkdown: its code is not whole yet.
		const last = blocks.at(-1);
		if (last?.kind === "code" && repairIncomplete && hasOpenFence(markdown)) last.complete = false;
		return blocks;
	}

	private toBlock(token: Token, index: number, links: TokensList["links"]): MarkdownBlock {
		if (token.type === "code") {
			const code = token as Tokens.Code;
			return { key: `${index}-code`, kind: "code", code: code.text, language: (code.lang ?? "").split(/\s/)[0] ?? "", complete: true };
		}
		return { key: `${index}-${token.type}`, kind: "html", html: this.html(token, links) };
	}

	private html(token: Token, links: TokensList["links"]) {
		const cached = this.cache.get(token.raw);
		if (cached !== undefined) return cached;
		if (token.type === "table") alignNumbers(token as Tokens.Table);
		const list = Object.assign([token], { links }) as unknown as Parameters<typeof marked.parser>[0];
		const clean = purify.sanitize(marked.parser(list, { ...marked.defaults, gfm: true, breaks: true }), { ADD_ATTR: ["target"] });
		// A wide table scrolls on its own instead of widening the reply. Focusable so keyboards can scroll it.
		const html = token.type === "table" ? `<div data-slot="response-table" tabindex="0" role="region" aria-label="Table">${clean}</div>` : clean;
		if (this.cache.size > 500) this.cache.clear();
		this.cache.set(token.raw, html);
		return html;
	}
}

/** Lexes markdown into AST blocks for VNode rendering, preserving the exact math/citation/table rules. */
export function lexMarkdown(markdown: string, repairIncomplete: boolean, citedUrls: string[] = []): { blocks: MarkdownTokenBlock[]; linksKey: string } {
	const source = repairIncomplete ? repairMarkdown(markdown) : markdown;
	citedPages = citedUrls;
	const tokens = marked.lexer(source, { ...marked.defaults, gfm: true, breaks: true });
	const linksKey = JSON.stringify([tokens.links, citedUrls]);
	const blocks: MarkdownTokenBlock[] = [];
	let index = 0;
	for (const token of tokens) {
		if (token.type === "space" || token.type === "def") continue;
		if (token.type === "code") {
			const code = token as Tokens.Code;
			blocks.push({
				key: `${index}-code`,
				kind: "code",
				raw: code.raw,
				code: code.text,
				language: (code.lang ?? "").split(/\s/)[0] ?? "",
				complete: true,
			});
		} else {
			if (token.type === "table") alignNumbers(token as Tokens.Table);
			blocks.push({ key: `${index}-${token.type}`, kind: "token", raw: token.raw, token });
		}
		index++;
	}
	const last = blocks.at(-1);
	if (last?.kind === "code" && repairIncomplete && hasOpenFence(markdown)) last.complete = false;
	return { blocks, linksKey };
}

/** An amount, a count or a percentage, such as 857.14, -3, 1,200, $5, ₹10,000 or 12%. */
const NUMBER = /^[-+−]?[$€£₹]?\s?\d[\d,]*(?:\.\d+)?\s?%?$/;

/**
 * A column with no alignment in the markdown, whose cells are all numbers, is right-aligned,
 * so the digits line up. Alignment the model wrote is kept.
 */
function alignNumbers(table: Tokens.Table) {
	table.align = table.align.map((align, column) => {
		if (align) return align;
		const cells = table.rows.map((row) => row[column]?.text.trim() ?? "").filter(Boolean);
		return cells.length && cells.every((text) => NUMBER.test(text)) ? "right" : align;
	});
	for (const [column, align] of table.align.entries()) {
		if (table.header[column]) table.header[column].align = align;
		for (const row of table.rows) if (row[column]) row[column].align = align;
	}
}

/**
 * Maths in LaTeX, in the four forms models write: $$…$$ and \[…\] for display, $…$ and \(…\)
 * inline. A single $ is maths only as Pandoc reads it: no space after the opening $, no space
 * before the closing $, and no digit after it. So "$5 and $10" stays money. Code is never maths:
 * code spans and blocks are read before these rules can see them.
 */
const blockMath: TokenizerAndRendererExtension = {
	name: "blockMath",
	level: "block",
	start: (src) => src.match(/^ {0,3}(?:\$\$|\\\[)/m)?.index,
	tokenizer(src) {
		const match = /^ {0,3}(?:\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\])[ \t]*(?:\n+|$)/.exec(src);
		if (match) return { type: "blockMath", raw: match[0], text: (match[1] ?? match[2] ?? "").trim() };
	},
	renderer: (token) => `<div data-slot="math-block">${renderTex(token.text, true)}</div>`,
};

const INLINE_MATH: [RegExp, boolean][] = [
	[/^\$\$((?:\\.|[^\\$])+?)\$\$/, true],
	[/^\\\[([\s\S]+?)\\\]/, true],
	[/^\\\(([\s\S]+?)\\\)/, false],
	[/^\$(?![\s$])((?:\\.|[^\\$\n])+?)(?<![\s\\])\$(?!\d)/, false],
];

const inlineMath: TokenizerAndRendererExtension = {
	name: "inlineMath",
	level: "inline",
	// An escaped \$ is a dollar sign, not maths.
	start: (src) => src.match(/(?<!\\)\$|\\[([]/)?.index,
	tokenizer(src) {
		for (const [pattern, display] of INLINE_MATH) {
			const match = pattern.exec(src);
			if (match) return { type: "inlineMath", raw: match[0], text: (match[1] ?? "").trim(), display };
		}
	},
	renderer: (token) => renderTex(token.text, Boolean(token.display)),
};

/** The pages the text being lexed cites by number: `marked` gives an extension no way to pass them in. */
let citedPages: string[] = [];

/** [3] as the third cited page. A marker that is a link already, or has no page, stays text; so does one in code. */
const citationMarker: TokenizerAndRendererExtension = {
	name: "citationMarker",
	level: "inline",
	start: (src) => src.match(/\[\d{1,3}\]/)?.index,
	tokenizer(src) {
		const match = /^\[(\d{1,3})\](?!\()/.exec(src);
		const url = match && !this.lexer.state.inLink && citedPages[Number(match[1]) - 1];
		if (url && match) return { type: "citationMarker", raw: match[0], text: match[0], url, number: match[1] };
	},
	renderer: (token) => `<a href="${token.url.replaceAll("&", "&amp;").replaceAll('"', "&quot;")}">${token.text}</a>`,
};

/** Private instances, so the maths rules and the link hook do not change the app's own marked and DOMPurify. */
const marked = new Marked({ extensions: [blockMath, inlineMath, citationMarker] });
const purify = DOMPurify();

const texCache = new Map<string, string>();

/** KaTeX's HTML for the eye and MathML for screen readers. Maths that does not parse shows its source as plain text. */
export function renderTex(source: string, displayMode: boolean) {
	const key = `${displayMode ? "D" : "I"}:${source}`;
	const cached = texCache.get(key);
	if (cached !== undefined) return cached;
	const html = renderToString(source, { displayMode, throwOnError: false, errorColor: "inherit", strict: "ignore", output: "htmlAndMathml" });
	if (texCache.size > 300) texCache.clear();
	texCache.set(key, html);
	return html;
}

/** Sanitizes the rare raw HTML token in assistant markdown so scripts and event handlers are stripped. */
export function sanitizeRawHtml(raw: string) {
	return purify.sanitize(raw, { ADD_ATTR: ["target"] });
}

/**
 * Closes markdown that is still streaming, so half a reply renders like the
 * finished one: an open code fence, bold or inline code, and a link whose URL
 * has not arrived yet.
 */
export function repairMarkdown(text: string): string {
	if (hasOpenFence(text)) return `${text}\n\`\`\``;

	// Display maths still being written waits until it is whole, rather than show its source.
	const lastBlock = text.slice(text.lastIndexOf("\n\n") + 1);
	const openDisplay = (lastBlock.match(/\$\$/g)?.length ?? 0) % 2 === 1 ? text.lastIndexOf("$$") : -1;
	const openBracket = text.lastIndexOf("\\[") > text.lastIndexOf("\\]") ? text.lastIndexOf("\\[") : -1;
	const cut = Math.max(openDisplay, openBracket);
	if (cut > text.length - lastBlock.length - 1) return repairMarkdown(text.slice(0, cut));

	let tail = "";
	const withoutCode = lastBlock.replace(/`[^`\n]*`/g, "");
	if ((withoutCode.match(/`/g)?.length ?? 0) % 2 === 1) tail += "`";
	if ((withoutCode.match(/\*\*/g)?.length ?? 0) % 2 === 1) tail += "**";
	if ((withoutCode.match(/~~/g)?.length ?? 0) % 2 === 1) tail += "~~";
	return (text + tail).replace(/\[([^\]\n]*)\]\([^)\s]*$/, "$1");
}

function hasOpenFence(text: string) {
	return (text.match(/^\s*(```|~~~)/gm)?.length ?? 0) % 2 === 1;
}

purify.addHook("afterSanitizeAttributes", (node) => {
	if (node.tagName === "A" && node.getAttribute("href")?.match(/^https?:/)) {
		node.setAttribute("target", "_blank");
		node.setAttribute("rel", "noreferrer");
	}
});
