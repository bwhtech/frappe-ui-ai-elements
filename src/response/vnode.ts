import type { Token, Tokens } from "marked";
import { createVNode, h, Text, type VNode, type VNodeArrayChildren } from "vue";
import { citationKey, type CitationIndex } from "../inline-citation/collect";
import { renderTex, sanitizeRawHtml } from "./markdown";

type MathToken = { type: "blockMath" | "inlineMath"; raw: string; text: string; display?: boolean };
type CitationMarkerToken = { type: "citationMarker"; raw: string; text: string; url: string; number: string };

export type VNodeRenderOptions = {
	animate: boolean;
	citations?: CitationIndex;
};

const SCHEME = /^([a-z][a-z0-9+.-]*):/i;
const SAFE_SCHEMES = new Set(["http", "https", "mailto"]);

/** Rejects executable schemes such as javascript:, vbscript: and data:; allows http(s), mailto and relative URLs. */
function safeHref(href: string | null | undefined): string | undefined {
	if (!href) return undefined;
	const trimmed = href.trim();
	if (!trimmed) return undefined;
	// Strip ASCII control characters and whitespace before checking the scheme, as browsers do.
	let normalized = "";
	for (let i = 0; i < trimmed.length; i++) {
		if (trimmed.charCodeAt(i) > 0x20) normalized += trimmed[i];
	}
	const match = SCHEME.exec(normalized);
	if (match && !SAFE_SCHEMES.has(match[1]!.toLowerCase())) return undefined;
	return trimmed;
}

const HTML_ENTITIES: Record<string, string> = {
	"&amp;": "&",
	"&lt;": "<",
	"&gt;": ">",
	"&quot;": '"',
	"&#39;": "'",
	"&#x27;": "'",
	"&apos;": "'",
};

function decodeEntities(text: string): string {
	return text.replaceAll(/&(?:amp|lt|gt|quot|apos|#39|#x27);/g, (entity) => HTML_ENTITIES[entity] ?? entity);
}

const wordSegmenter = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "word" }) : null;

/**
 * Splits prose into keyed word spans while streaming so Vue patches only newly arriving words.
 * Whitespace and plain text use keyed Text VNodes so Vue's keyed diff never drops or shifts
 * spaces sitting next to inline elements such as `<code>` or `<strong>`.
 */
function renderText(text: string, animate: boolean, keyPrefix: string): VNodeArrayChildren {
	const clean = decodeEntities(text);
	if (!clean) return [];
	if (!animate) return [createVNode(Text, { key: `${keyPrefix}-plain` }, clean)];
	if (!wordSegmenter) {
		const parts = clean.split(/(\s+)/);
		const out: VNodeArrayChildren = [];
		for (const [i, part] of parts.entries()) {
			if (!part) continue;
			if (/^\s+$/.test(part)) out.push(createVNode(Text, { key: `${keyPrefix}-s-${i}` }, part));
			else out.push(h("span", { key: `${keyPrefix}-w-${i}`, "data-stream-word": "" }, part));
		}
		return out;
	}
	const out: VNodeArrayChildren = [];
	let i = 0;
	for (const { segment } of wordSegmenter.segment(clean)) {
		if (/^\s+$/.test(segment)) out.push(createVNode(Text, { key: `${keyPrefix}-s-${i}` }, segment));
		else out.push(h("span", { key: `${keyPrefix}-w-${i}`, "data-stream-word": "" }, segment));
		i++;
	}
	return out;
}

function citationTile(label: string | number, key: string) {
	return h("span", { key, "data-citation-tile": "" }, String(label));
}

function isNumberLink(token: Token): token is Tokens.Link {
	return token.type === "link" && /^\[\d{1,3}\]$/.test((token as Tokens.Link).text);
}

type CitationRunItem = { url: string; number: string; text: string };

const SAFE_INLINE_HTML_OPEN = /^<(sub|sup|kbd|mark|u|small)>$/i;

function isMatchingCloseHtml(token: Token, tag: string) {
	return token.type === "html" && new RegExp(`^</${tag}>$`, "i").test((token as Tokens.HTML).raw.trim());
}
function asCitationItem(token: Token): CitationRunItem | undefined {
	if (token.type === "citationMarker") {
		const marker = token as unknown as CitationMarkerToken;
		return { url: marker.url, number: marker.number, text: marker.text };
	}
	if (isNumberLink(token)) {
		const match = /^\[(\d{1,3})\]$/.exec(token.text);
		if (match) return { url: token.href, number: match[1]!, text: token.text };
	}
	return undefined;
}

function renderInlineTokens(tokens: Token[] | undefined, opts: VNodeRenderOptions, path: string): VNodeArrayChildren {
	if (!tokens?.length) return [];
	const out: VNodeArrayChildren = [];

	for (let i = 0; i < tokens.length; i++) {
		const token = tokens[i]!;
		const key = `${path}-${i}-${token.type}`;

		// Numbers side by side, like [1][2], become one link: each alone is too small a target to tap.
		const firstCite = asCitationItem(token);
		if (firstCite) {
			const group: CitationRunItem[] = [firstCite];
			let j = i + 1;
			while (j < tokens.length) {
				const next = tokens[j]!;
				const nextCite = asCitationItem(next);
				if (nextCite) {
					group.push(nextCite);
					j++;
				} else if (next.type === "text" && /^\s+$/.test((next as Tokens.Text).text) && tokens[j + 1] && asCitationItem(tokens[j + 1]!)) {
					j++;
				} else {
					break;
				}
			}
			const numberByPage = new Map<string, string>();
			for (const item of group) {
				const page = citationKey(item.url);
				if (page && !numberByPage.has(page)) numberByPage.set(page, item.number);
			}
			const allKnown = Boolean(opts.citations?.size) && numberByPage.size > 0 && [...numberByPage.keys()].every((page) => opts.citations?.has(page));
			if (allKnown) {
				const numbers = [...numberByPage.values()];
				const shown = numbers.length > 3 ? [...numbers.slice(0, 2), `+${numbers.length - 2}`] : numbers;
				const label = numbers.length === 1 ? `Source ${numbers[0]}` : `${numbers.length} sources`;
				const href = safeHref(group[0]!.url);
				const external = href ? /^https?:/i.test(href) : false;
				out.push(
					h(
						"a",
						{
							key,
							href,
							target: external ? "_blank" : undefined,
							rel: external ? "noreferrer" : undefined,
							"data-citation": [...numberByPage.keys()].join(" "),
							"aria-label": label,
							"data-stream-word": opts.animate ? "" : undefined,
						},
						shown.map((num, idx) => citationTile(num, `${key}-t-${idx}`)),
					),
				);
			} else {
				for (const [idx, item] of group.entries()) {
					const href = safeHref(item.url);
					const external = href ? /^https?:/i.test(href) : false;
					out.push(
						h(
							"a",
							{
								key: `${key}-${idx}`,
								href,
								target: external ? "_blank" : undefined,
								rel: external ? "noreferrer" : undefined,
								"data-stream-word": opts.animate ? "" : undefined,
							},
							item.text,
						),
					);
				}
			}
			i = j - 1;
			continue;
		}

		switch (token.type) {
			case "text": {
				const t = token as Tokens.Text;
				if (t.tokens?.length) out.push(...renderInlineTokens(t.tokens, opts, key));
				else out.push(...renderText(t.text, opts.animate, key));
				break;
			}
			case "escape": {
				const t = token as Tokens.Escape;
				out.push(...renderText(t.text, opts.animate, key));
				break;
			}
			case "strong": {
				const t = token as Tokens.Strong;
				out.push(h("strong", { key }, renderInlineTokens(t.tokens, opts, key)));
				break;
			}
			case "em": {
				const t = token as Tokens.Em;
				out.push(h("em", { key }, renderInlineTokens(t.tokens, opts, key)));
				break;
			}
			case "del": {
				const t = token as Tokens.Del;
				out.push(h("del", { key }, renderInlineTokens(t.tokens, opts, key)));
				break;
			}
			case "codespan": {
				const t = token as Tokens.Codespan;
				out.push(h("code", { key, "data-stream-word": opts.animate ? "" : undefined }, decodeEntities(t.text)));
				break;
			}
			case "br": {
				out.push(h("br", { key }));
				break;
			}
			case "link": {
				const t = token as Tokens.Link;
				const href = safeHref(t.href);
				const external = href ? /^https?:/i.test(href) : false;
				const page = href ? citationKey(href) : "";
				const citeNum = page ? opts.citations?.get(page)?.number : undefined;
				const children = renderInlineTokens(t.tokens, opts, key);
				if (citeNum && !/^\[\d{1,3}\]$/.test(t.text)) children.push(citationTile(citeNum, `${key}-cite`));
				out.push(
					h(
						"a",
						{
							key,
							href,
							title: t.title || undefined,
							target: external ? "_blank" : undefined,
							rel: external ? "noreferrer" : undefined,
							"data-citation": citeNum ? page : undefined,
						},
						children,
					),
				);
				break;
			}
			case "image": {
				const t = token as Tokens.Image;
				const src = safeHref(t.href);
				if (src) out.push(h("img", { key, src, alt: t.text, title: t.title || undefined }));
				break;
			}
			case "inlineMath": {
				const t = token as unknown as MathToken;
				out.push(
					h("span", {
						key,
						"data-stream-word": opts.animate ? "" : undefined,
						innerHTML: renderTex(t.text, Boolean(t.display)),
					}),
				);
				break;
			}
			case "html": {
				const t = token as Tokens.HTML;
				const trimmed = t.raw.trim();
				if (/^<br\s*\/?>$/i.test(trimmed)) {
					out.push(h("br", { key }));
					break;
				}
				const openMatch = SAFE_INLINE_HTML_OPEN.exec(trimmed);
				if (openMatch) {
					const tag = openMatch[1]!.toLowerCase();
					let depth = 1;
					let closeIndex = -1;
					for (let j = i + 1; j < tokens.length; j++) {
						const candidate = tokens[j]!;
						if (candidate.type === "html") {
							const raw = (candidate as Tokens.HTML).raw.trim();
							if (new RegExp(`^<${tag}>$`, "i").test(raw)) depth++;
							else if (isMatchingCloseHtml(candidate, tag)) {
								depth--;
								if (depth === 0) {
									closeIndex = j;
									break;
								}
							}
						}
					}
					if (closeIndex !== -1) {
						out.push(h(tag, { key }, renderInlineTokens(tokens.slice(i + 1, closeIndex), opts, key)));
						i = closeIndex;
						break;
					}
				}
				const clean = sanitizeRawHtml(t.raw);
				if (clean) out.push(h("span", { key, class: "contents", innerHTML: clean }));
				break;
			}
			default: {
				if ("text" in token && typeof token.text === "string") out.push(...renderText(token.text, opts.animate, key));
			}
		}
	}

	return out;
}

/** Renders one non-code marked block token into persistent Vue VNodes. */
export function renderBlockVNode(token: Token, opts: VNodeRenderOptions, path: string): VNode | null {
	switch (token.type) {
		case "paragraph": {
			const t = token as Tokens.Paragraph;
			return h("p", { key: path }, renderInlineTokens(t.tokens, opts, path));
		}
		case "heading": {
			const t = token as Tokens.Heading;
			const tag = `h${Math.min(6, Math.max(1, t.depth))}`;
			return h(tag, { key: path }, renderInlineTokens(t.tokens, opts, path));
		}
		case "blockquote": {
			const t = token as Tokens.Blockquote;
			const children = t.tokens.map((child, i) => renderBlockVNode(child, opts, `${path}-bq-${i}`)).filter((node): node is VNode => node !== null);
			return h("blockquote", { key: path }, children);
		}
		case "list": {
			const t = token as Tokens.List;
			const tag = t.ordered ? "ol" : "ul";
			const items = t.items.map((item, i) => {
				const itemPath = `${path}-li-${i}`;
				const children: VNodeArrayChildren = [];
				if (item.task) {
					children.push(h("input", { key: `${itemPath}-chk`, type: "checkbox", checked: Boolean(item.checked), disabled: true }));
				}
				for (const [ci, child] of item.tokens.entries()) {
					if (child.type === "text") {
						const ct = child as Tokens.Text;
						children.push(
							...(ct.tokens?.length ? renderInlineTokens(ct.tokens, opts, `${itemPath}-t-${ci}`) : renderText(ct.text, opts.animate, `${itemPath}-t-${ci}`)),
						);
					} else {
						const node = renderBlockVNode(child, opts, `${itemPath}-b-${ci}`);
						if (node) children.push(node);
					}
				}
				return h("li", { key: itemPath }, children);
			});
			return h(tag, { key: path, start: t.ordered && t.start !== 1 ? t.start : undefined }, items);
		}
		case "table": {
			const t = token as Tokens.Table;
			const headCells = t.header.map((cell, ci) =>
				h("th", { key: `${path}-th-${ci}`, align: cell.align ?? undefined }, renderInlineTokens(cell.tokens, opts, `${path}-th-${ci}`)),
			);
			const bodyRows = t.rows.map((row, ri) =>
				h(
					"tr",
					{ key: `${path}-tr-${ri}` },
					row.map((cell, ci) =>
						h("td", { key: `${path}-td-${ri}-${ci}`, align: cell.align ?? undefined }, renderInlineTokens(cell.tokens, opts, `${path}-td-${ri}-${ci}`)),
					),
				),
			);
			// A wide table scrolls on its own instead of widening the reply. Focusable so keyboards can scroll it.
			return h("div", { key: path, "data-slot": "response-table", tabindex: 0, role: "region", "aria-label": "Table" }, [
				h("table", [h("thead", [h("tr", headCells)]), h("tbody", bodyRows)]),
			]);
		}
		case "hr": {
			return h("hr", { key: path });
		}
		case "blockMath": {
			const t = token as unknown as MathToken;
			return h("div", {
				key: path,
				"data-slot": "math-block",
				"data-stream-word": opts.animate ? "" : undefined,
				innerHTML: renderTex(t.text, true),
			});
		}
		case "text": {
			const t = token as Tokens.Text;
			return h("p", { key: path }, t.tokens?.length ? renderInlineTokens(t.tokens, opts, path) : renderText(t.text, opts.animate, path));
		}
		case "html": {
			const t = token as Tokens.HTML;
			const clean = sanitizeRawHtml(t.raw);
			return clean ? h("div", { key: path, class: "contents", innerHTML: clean }) : null;
		}
		default:
			return null;
	}
}
