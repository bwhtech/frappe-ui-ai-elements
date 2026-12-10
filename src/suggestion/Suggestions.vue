<script setup lang="ts">
import { provideStacked } from "./context";

/**
 * A row of suggestions. It scrolls sideways when they do not fit; `wrap` stacks them instead.
 * `stack` lists them at the end edge, each shaped like the person's message, for what to ask after a reply.
 */
const props = defineProps<{ wrap?: boolean; stack?: boolean }>();
provideStacked(() => props.stack);
</script>

<template>
	<div
		data-slot="suggestions"
		:data-wrap="wrap || undefined"
		:data-stack="stack || undefined"
		class="scroll-fade-x scrollbar-none flex w-full min-w-0 gap-2 overflow-x-auto overscroll-x-contain data-[wrap]:flex-wrap data-[stack]:flex-col data-[stack]:items-end data-[stack]:gap-1.5 data-[stack]:overflow-visible data-[wrap]:overflow-visible data-[stack]:[mask-image:none] data-[wrap]:[mask-image:none]"
	>
		<slot />
	</div>
</template>
