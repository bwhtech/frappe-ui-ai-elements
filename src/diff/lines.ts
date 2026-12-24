export type DiffPiece = { text: string; changed: boolean };
export type DiffRow = {
	kind: "same" | "added" | "removed";
	text: string;
	/** For a line that replaces a similar one: what differs in it. */
	pieces?: DiffPiece[];
};

/** Past this many edits the texts share too little to compare: the old part goes, the new one comes. */
const MAX_EDITS = 1000;
/** Below this share of common text, marking words in a line would mark nearly all of it. */
const SIMILAR = 0.4;

/** The lines of both texts in order: kept, removed and added. Removed lines come before the added ones that replace them. */
export function diffLines(before: string, after: string): DiffRow[] {
	const rows = compare(linesOf(before), linesOf(after)).map(({ kind, item }): DiffRow => ({ kind, text: item }));
	for (let at = 0; at < rows.length; at++) {
		if (rows[at]!.kind !== "removed") continue;
		const removed = run(rows, at, "removed");
		const added = run(rows, at + removed.length, "added");
		for (let pair = 0; pair < Math.min(removed.length, added.length); pair++) markWords(removed[pair]!, added[pair]!);
		at += removed.length + added.length - 1;
	}
	return rows;
}

/** How many lines a diff adds and removes. */
export function countChanges(rows: DiffRow[]) {
	return { added: rows.filter((row) => row.kind === "added").length, removed: rows.filter((row) => row.kind === "removed").length };
}

function linesOf(text: string) {
	return text === "" ? [] : text.replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n");
}

function wordsOf(text: string): string[] {
	return text.match(/[\p{L}\p{N}]+|\s+|[^\p{L}\p{N}\s]/gu) ?? [];
}

function run(rows: DiffRow[], from: number, kind: DiffRow["kind"]) {
	let end = from;
	while (rows[end]?.kind === kind) end++;
	return rows.slice(from, end);
}

function markWords(removed: DiffRow, added: DiffRow) {
	const edits = compare(wordsOf(removed.text), wordsOf(added.text));
	const kept = edits.reduce((length, { kind, item }) => (kind === "same" ? length + item.trim().length : length), 0);
	if (kept < SIMILAR * Math.max(removed.text.trim().length, added.text.trim().length)) return;
	const pieces = (kind: DiffRow["kind"]) => {
		const joined: DiffPiece[] = [];
		for (const edit of edits) {
			if (edit.kind !== "same" && edit.kind !== kind) continue;
			const changed = edit.kind !== "same";
			const last = joined.at(-1);
			if (last?.changed === changed) last.text += edit.item;
			else joined.push({ text: edit.item, changed });
		}
		return joined;
	};
	removed.pieces = pieces("removed");
	added.pieces = pieces("added");
}

type Edit = { kind: DiffRow["kind"]; item: string };

/** The shortest way from one list to the other (Myers), after the parts that both start and end with. */
function compare(before: string[], after: string[]): Edit[] {
	let start = 0;
	while (start < before.length && start < after.length && before[start] === after[start]) start++;
	let end = 0;
	while (end < before.length - start && end < after.length - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
	const same = (items: string[]) => items.map((item): Edit => ({ kind: "same", item }));
	return [
		...same(before.slice(0, start)),
		...removedFirst(shortest(before.slice(start, before.length - end), after.slice(start, after.length - end))),
		...same(before.slice(before.length - end)),
	];
}

function shortest(before: string[], after: string[]): Edit[] {
	const replaced = (): Edit[] => [...before.map((item): Edit => ({ kind: "removed", item })), ...after.map((item): Edit => ({ kind: "added", item }))];
	if (!before.length || !after.length) return replaced();
	const most = Math.min(before.length + after.length, MAX_EDITS);
	const offset = most + 1;
	const furthest = new Int32Array(2 * most + 3);
	const trace: Int32Array[] = [];
	for (let edits = 0; edits <= most; edits++) {
		trace.push(furthest.slice(offset - edits - 1, offset + edits + 2));
		for (let diagonal = -edits; diagonal <= edits; diagonal += 2) {
			const down = diagonal === -edits || (diagonal !== edits && furthest[offset + diagonal - 1]! < furthest[offset + diagonal + 1]!);
			let x = down ? furthest[offset + diagonal + 1]! : furthest[offset + diagonal - 1]! + 1;
			while (x < before.length && x - diagonal < after.length && before[x] === after[x - diagonal]) x++;
			furthest[offset + diagonal] = x;
			if (x >= before.length && x - diagonal >= after.length) return walkBack(before, after, trace);
		}
	}
	return replaced();
}

/** From the end to the start, along the furthest points each number of edits reached. */
function walkBack(before: string[], after: string[], trace: Int32Array[]): Edit[] {
	const edits: Edit[] = [];
	let x = before.length;
	let y = after.length;
	for (let step = trace.length - 1; step > 0; step--) {
		const at = (diagonal: number) => trace[step]![diagonal + step + 1]!;
		const diagonal = x - y;
		const down = diagonal === -step || (diagonal !== step && at(diagonal - 1) < at(diagonal + 1));
		const fromX = down ? at(diagonal + 1) : at(diagonal - 1);
		const fromY = fromX - (down ? diagonal + 1 : diagonal - 1);
		while (x > fromX && y > fromY && x > 0 && y > 0 && before[x - 1] === after[y - 1]) {
			edits.push({ kind: "same", item: before[--x]! });
			y--;
		}
		if (down) edits.push({ kind: "added", item: after[--y]! });
		else edits.push({ kind: "removed", item: before[--x]! });
	}
	while (x > 0) edits.push({ kind: "same", item: before[--x]! });
	return edits.reverse();
}

function removedFirst(edits: Edit[]): Edit[] {
	const sorted: Edit[] = [];
	let added: Edit[] = [];
	for (const edit of edits) {
		if (edit.kind === "added") added.push(edit);
		else {
			if (edit.kind === "same") {
				sorted.push(...added);
				added = [];
			}
			sorted.push(edit);
		}
	}
	return [...sorted, ...added];
}
