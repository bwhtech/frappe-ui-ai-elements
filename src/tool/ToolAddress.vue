<script setup lang="ts">
import { computed } from "vue";
import { addressParts, revealHidden } from "./facts";

/** A web address in full, with its site darker than the rest: the site is what a person can judge. */
const props = defineProps<{ address: string }>();
const parts = computed(() => addressParts(props.address));
</script>

<template>
	<span data-slot="tool-address" class="[overflow-wrap:anywhere]"
		><template v-if="parts"
			><span class="text-ink-gray-6">{{ parts.start }}</span><span data-slot="tool-address-host" class="font-medium text-ink-gray-9">{{ parts.host }}</span
			><span class="text-ink-gray-6">{{ revealHidden(parts.rest) }}</span></template
		><template v-else>{{ revealHidden(address) }}</template></span
	>
</template>
