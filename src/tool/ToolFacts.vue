<script setup lang="ts">
import { computed } from "vue";
import { revealHidden, type ToolFact } from "./facts";
import ToolAddress from "./ToolAddress.vue";

/**
 * Who a tool call reaches and what it spends, for an approval card: the recipients, links,
 * addresses and amounts that toolInputFacts reads from its input, in full. A long list
 * scrolls and says how many it has.
 */
const props = defineProps<{ facts: ToolFact[] }>();

const rows = computed(() => {
	const groups = new Map<string, ToolFact[]>();
	for (const fact of props.facts) groups.set(fact.label, [...(groups.get(fact.label) ?? []), fact]);
	return [...groups].map(([label, facts]) => ({ label: facts.length > 3 ? `${label} (${facts.length})` : label, facts }));
});
</script>

<template>
	<dl
		v-if="rows.length"
		data-slot="tool-facts"
		:tabindex="facts.length > 6 ? 0 : undefined"
		class="scrollbar-thin grid max-h-52 min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 overflow-y-auto overscroll-contain rounded-4 text-p-sm outline-none scroll-fade-y [--scroll-fade-range:24px] [--scroll-fade-size:24px] focus-visible:ring-2 focus-visible:ring-outline-gray-3"
	>
		<template v-for="row in rows" :key="row.label">
			<dt class="max-w-28 text-ink-gray-6 [overflow-wrap:anywhere]">{{ row.label }}</dt>
			<dd class="flex min-w-0 flex-col gap-1 text-ink-gray-8 [overflow-wrap:anywhere]">
				<template v-for="fact in row.facts" :key="fact.value">
					<ToolAddress v-if="fact.kind === 'link'" :address="fact.value" />
					<span v-else :class="{ 'tabular-nums': fact.kind === 'amount' }">{{ revealHidden(fact.value) }}</span>
				</template>
			</dd>
		</template>
	</dl>
</template>
