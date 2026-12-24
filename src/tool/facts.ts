/**
 * What a tool call reaches or spends, read from its input: who gets it, every address and
 * link, and every amount. An approval card shows these before the person answers
 * (ToolFacts), because the model writes the call's title and can leave them out of it.
 * None is dropped or cut. `shown` is text the card shows already, such as its question: a
 * link it gives in full is not said twice.
 */
export type ToolFactKind = "recipient" | "link" | "email" | "amount";
export type ToolFact = { kind: ToolFactKind; label: string; value: string };

const RECIPIENT = new Set(
	"to cc bcc recipient recipients channel channels assignee assignees attendee attendees invitee invitees participant participants phone mobile account iban upi".split(
		" ",
	),
);
const LINK = new Set("url urls uri link links href website webhook endpoint host domain".split(" "));
const AMOUNT = new Set("amount total subtotal price cost fee budget quantity qty rate discount salary refund payment".split(" "));
/** What a name can end with and still name its last word but one: `channel_id`, `recipient_email`. */
const SUFFIX = new Set("id ids email emails name names address addresses number numbers".split(" "));
const ORDER: ToolFactKind[] = ["recipient", "link", "email", "amount"];

const MONEY = /(?:[$€£₹¥]|\b(?:USD|EUR|GBP|INR|Rs\.?)\s?)\s?\d[\d,.]{0,20}|(?<![\d,.])\d[\d,.]{0,20}\s?(?:USD|EUR|GBP|INR|€)(?!\w)/g;
const SEPARATORS = /[\s"'`<>]+/;

export function toolInputFacts(input: unknown, shown = ""): ToolFact[] {
	const facts: ToolFact[] = [];
	const add = (kind: ToolFactKind, label: string, value: string) => {
		const text = value.trim();
		if (text && !facts.some((fact) => fact.value === text)) facts.push({ kind, label, value: text });
	};

	const visit = (value: unknown, key: string, currency: string) => {
		if (Array.isArray(value)) return value.forEach((item) => visit(item, key, currency));
		if (value && typeof value === "object") {
			const record = value as Record<string, unknown>;
			const own = typeof record.currency === "string" ? record.currency : currency;
			for (const [name, item] of Object.entries(record)) {
				visitText(name, "", add);
				visit(item, name, own);
			}
			return;
		}
		if (typeof value !== "string" && typeof value !== "number") return;
		const nested = typeof value === "string" ? parseNested(value) : undefined;
		if (nested) return visit(nested, key, currency);
		const text = String(value);
		const kind = kindOf(key);
		if (kind === "amount" && /\d/.test(text)) add(kind, labelOf(key), currency && !text.includes(currency) ? `${text} ${currency}` : text);
		else if (kind && kind !== "amount") add(kind, labelOf(key), text);
		else visitText(text, key, add);
	};
	visit(input, "", "");
	const said = new Set(shown.split(SEPARATORS).flatMap((word) => [word, withoutEnd(word)]));
	// An address inside a recipient, such as "Priya <priya@example.com>", shows with it.
	const inRecipient = (fact: ToolFact) => facts.some((other) => other !== fact && other.kind === "recipient" && other.value.includes(fact.value));
	return facts
		.filter((fact) => (fact.kind === "link" ? !said.has(fact.value) : fact.kind !== "email" || !inRecipient(fact)))
		.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}

function visitText(text: string, key: string, add: (kind: ToolFactKind, label: string, value: string) => void) {
	for (const token of text.split(SEPARATORS)) {
		const links = linksIn(token);
		for (const link of links) add("link", "Link", link);
		if (!links.length && token.includes("@")) for (const email of emailsIn(token)) add("email", "Email", email);
		if (!links.length && /^www\./i.test(token)) add("link", "Link", withoutEnd(token));
	}
	for (const [money] of text.matchAll(MONEY)) add("amount", kindOf(key) === "amount" ? labelOf(key) : "Amount", money.replace(/[.,]+$/, ""));
}

/** Each address with a scheme in a run of text without spaces, such as two joined by a comma. */
function linksIn(token: string): string[] {
	const starts: number[] = [];
	for (let at = token.indexOf("://"); at !== -1; at = token.indexOf("://", at + 3)) {
		let start = at;
		while (start > 0 && /[a-z0-9+.-]/i.test(token[start - 1]!)) start--;
		if (start < at) starts.push(start);
	}
	return starts.map((start, index) => withoutEnd(token.slice(start, starts[index + 1])));
}

function emailsIn(token: string) {
	return token
		.replace(/^mailto:/i, "")
		.split(/[,;:()[\]{}|]+/)
		.map(withoutEnd)
		.filter((part) => {
			const at = part.lastIndexOf("@");
			return at > 0 && part.indexOf(".", at) > at + 1;
		});
}

/** Without the punctuation of the sentence around it. A closing bracket stays when the address opened it. */
function withoutEnd(text: string) {
	let end = text.length;
	while (end > 0) {
		const last = text[end - 1]!;
		const open = { ")": "(", "]": "[", "}": "{" }[last];
		if (open ? text.slice(0, end).includes(open) : !/[.,;:!?]/.test(last)) break;
		end--;
	}
	return text.slice(0, end);
}

/** Arguments that a tool takes as JSON in a string. */
function parseNested(text: string): object | undefined {
	if (!/^\s*[[{]/.test(text)) return undefined;
	try {
		const value: unknown = JSON.parse(text);
		return value && typeof value === "object" ? value : undefined;
	} catch {
		return undefined;
	}
}

function wordsOf(key: string) {
	return key
		.replace(/([a-z])([A-Z])/g, "$1 $2")
		.toLowerCase()
		.split(/[\s_.-]+/)
		.filter(Boolean);
}

function kindOf(key: string): ToolFactKind | undefined {
	const words = wordsOf(key);
	while (words.length > 1 && SUFFIX.has(words.at(-1)!)) words.pop();
	const last = words.at(-1) ?? "";
	if (RECIPIENT.has(last)) return "recipient";
	if (LINK.has(last)) return "link";
	return AMOUNT.has(last) ? "amount" : undefined;
}

function labelOf(key: string) {
	const label = wordsOf(key)
		.join(" ")
		.replace(/\burl\b/, "address");
	return label.charAt(0).toUpperCase() + label.slice(1);
}

/**
 * An address in three pieces, so its site can stand out: `https://`, the host, and the rest.
 * The host is as the browser reads it: a name in look-alike letters shows as `xn--…`, and
 * what comes before an `@` is not the site. Undefined for text that is no web address.
 */
export function addressParts(address: string): { start: string; host: string; rest: string } | undefined {
	try {
		const url = new URL(/^www\./i.test(address) ? `https://${address}` : address);
		if (!url.host) return undefined;
		const login = url.username || url.password ? `${url.username}${url.password ? `:${url.password}` : ""}@` : "";
		const rest = `${url.pathname}${url.search}${url.hash}`;
		return { start: `${url.protocol}//${login}`, host: url.host, rest: rest === "/" ? "" : rest };
	} catch {
		return undefined;
	}
}

/** Characters that take no space on screen, or turn the text around: they can hide text, or an address, from the person. */
const HIDDEN = /(?![\n\r\t])[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\u115F\u1160\u2800\u3164\uFFA0]|[\u{E0100}-\u{E01EF}]/gu;

/** The text with each hidden character written as its code, like `⟨U+200B⟩`. The joiner inside an emoji stays. */
export function revealHidden(text: string) {
	return text.replace(HIDDEN, (char, at: number) => {
		if (char === "\u200D" && /(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\uFE0F)$/u.test(text.slice(Math.max(0, at - 2), at))) return char;
		return `⟨U+${char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}⟩`;
	});
}
