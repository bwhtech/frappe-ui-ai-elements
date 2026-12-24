<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { CodeBlockLine } from "../code-block";
import CollapseTransition from "../utils/CollapseTransition.vue";
import { diffLines, type DiffRow } from "./lines";

/**
 * What changed between two versions of a text, line by line, with the changed words marked
 * in a line that was edited. Unchanged stretches fold to one row that opens in place.
 * `prose` is for a document: the page's own type, not the code's.
 */
const props = withDefaults(defineProps<{ before: string; after: string; context?: number; prose?: boolean }>(), { context: 2 });

type Block = { key: number; rows: DiffRow[]; folded: boolean };

const rows = computed(() => diffLines(props.before, props.after));
const changed = computed(() => rows.value.some((row) => row.kind !== "same"));
/** The rows in stretches. An unchanged one keeps `context` lines beside a change, and folds the rest when that hides more than one line. */
const blocks = computed(() => {
	const list: Block[] = [];
	const push = (from: number, to: number, folded: boolean) => {
		if (to > from) list.push({ key: from, rows: rows.value.slice(from, to), folded });
	};
	for (let at = 0; at < rows.value.length;) {
		const same = rows.value[at]!.kind === "same";
		let end = at;
		while (end < rows.value.length && (rows.value[end]!.kind === "same") === same) end++;
		const from = same && at > 0 ? at + props.context : at;
		const to = same && end < rows.value.length ? end - props.context : end;
		if (same && to - from > 1) {
			push(at, from, false);
			push(from, to, true);
			push(to, end, false);
		} else push(at, end, false);
		at = end;
	}
	return list;
});
const opened = ref(new Set<number>());
watch([() => props.before, () => props.after], () => opened.value.clear());

function toggle(key: number) {
	if (!opened.value.delete(key)) opened.value.add(key);
}
const variantOf = (row: DiffRow) => (row.kind === "same" ? "default" : row.kind);
</script>

<template>
	<div
		data-slot="diff"
		class="min-w-0 overflow-hidden rounded-6 border border-outline-gray-1 bg-surface-gray-1 px-5 py-2 text-ink-gray-8 [overflow-wrap:anywhere]"
		:class="prose ? 'text-p-sm' : 'font-mono text-xs leading-relaxed'"
	>
		<p v-if="!changed" class="py-1 font-sans text-p-sm text-ink-gray-6">Nothing changed.</p>
		<template v-for="block in blocks" v-else :key="block.key">
			<button
				v-if="block.folded"
				type="button"
				data-slot="diff-fold"
				class="touch-target -mx-5 my-1 flex w-[calc(100%+2.5rem)] items-center gap-1.5 px-5 py-1 text-left font-sans text-p-xs text-ink-gray-6 outline-none transition-colors duration-150 ease-out-strong hover:bg-surface-gray-2 hover:text-ink-gray-8 focus-visible:bg-surface-gray-2"
				:aria-expanded="opened.has(block.key)"
				@click="toggle(block.key)"
			>
				<span
					class="lucide-chevron-right size-3.5 shrink-0 transition-transform duration-200 ease-out-strong motion-reduce:transition-none"
					:class="{ 'rotate-90': opened.has(block.key) }"
					aria-hidden="true"
				/>
				{{ block.rows.length }} unchanged lines
			</button>
			<CollapseTransition>
				<div v-if="!block.folded || opened.has(block.key)" class="-mx-2 whitespace-pre-wrap">
					<CodeBlockLine v-for="(row, index) in block.rows" :key="index" :variant="variantOf(row)" class="!px-5"
						><span v-if="row.kind !== 'same'" class="sr-only">{{ row.kind === "added" ? "Added: " : "Removed: " }}</span
						><template v-if="row.pieces"
							><component
								:is="piece.changed ? (row.kind === 'added' ? 'ins' : 'del') : 'span'"
								v-for="(piece, at) in row.pieces"
								:key="at"
								class="no-underline"
								:class="{
									'rounded-1 bg-surface-green-3 font-medium': piece.changed && row.kind === 'added',
									'rounded-1 bg-surface-red-3 font-medium': piece.changed && row.kind === 'removed',
								}"
								>{{ piece.text }}</component
							></template
						><template v-else>{{ row.text || "\n" }}</template></CodeBlockLine
					>
				</div>
			</CollapseTransition>
		</template>
	</div>
</template>
