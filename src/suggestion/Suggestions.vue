<script setup lang="ts">
import { computed, watchEffect } from "vue";
import { warnDeprecated } from "../utils/warnDeprecated";
import { provideSuggestionsLayout, type SuggestionsLayout } from "./context";

/**
 * A row of suggestions. `scroll` (default) scrolls sideways when they do not fit;
 * `wrap` flows them onto multiple rows; `responsive` scrolls on phones and wraps, centred, on
 * wider screens; `stack` lists them at the end edge, each shaped like the person's message,
 * for what to ask after a reply.
 */
const props = defineProps<{
	layout?: SuggestionsLayout;
	/** @deprecated Use `layout="wrap"` instead. */
	wrap?: boolean;
}>();

const resolvedLayout = computed<SuggestionsLayout>(() => {
	if (props.layout !== undefined) return props.layout;
	return props.wrap ? "wrap" : "scroll";
});

watchEffect(() => {
	if (props.wrap) {
		warnDeprecated("Suggestions", "wrap", 'layout="wrap"');
	}
});

provideSuggestionsLayout(() => resolvedLayout.value);
</script>

<template>
	<div
		data-slot="suggestions"
		:data-layout="resolvedLayout"
		:data-wrap="resolvedLayout === 'wrap' || undefined"
		class="scroll-fade-x scrollbar-none flex w-full min-w-0 gap-2 overflow-x-auto overscroll-x-contain data-[layout=wrap]:flex-wrap data-[layout=stack]:flex-col data-[layout=stack]:items-end data-[layout=stack]:gap-1.5 data-[layout=wrap]:overflow-visible data-[layout=stack]:overflow-visible data-[layout=wrap]:[mask-image:none] data-[layout=stack]:[mask-image:none] sm:data-[layout=responsive]:flex-wrap sm:data-[layout=responsive]:justify-center sm:data-[layout=responsive]:overflow-visible sm:data-[layout=responsive]:[mask-image:none]"
	>
		<slot />
	</div>
</template>
