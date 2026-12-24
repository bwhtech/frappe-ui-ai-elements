<script setup lang="ts">
import { Button } from "frappe-ui";
import { ref, watch } from "vue";

/**
 * Steps through the versions of one thing: a document's, or a reply's after a retry. The
 * number rolls the way the person steps. `v-model` counts from 1. `compact` shows "2/3" alone.
 */
const props = withDefaults(defineProps<{ modelValue: number; count: number; label?: string; compact?: boolean }>(), { label: "Version" });
const emit = defineEmits<{ "update:modelValue": [version: number] }>();

const direction = ref<"up" | "down">("up");
watch(
	() => props.modelValue,
	(now, before) => (direction.value = now > before ? "up" : "down"),
	{ flush: "sync" },
);
</script>

<template>
	<div
		v-if="count > 1"
		data-slot="version-switcher"
		role="group"
		:aria-label="`${label}s`"
		class="inline-flex shrink-0 items-center gap-0.5 [@media(pointer:coarse)]:gap-3"
	>
		<Button
			variant="ghost"
			size="sm"
			icon="lucide-chevron-left"
			class="touch-target"
			:label="`Previous ${label.toLowerCase()}`"
			:disabled="modelValue <= 1"
			@click="emit('update:modelValue', modelValue - 1)"
		/>
		<span class="whitespace-nowrap text-sm tabular-nums text-ink-gray-6" aria-live="polite">
			<template v-if="!compact">{{ label }}&nbsp;</template
			><span :data-roll="direction" class="relative inline-block overflow-hidden align-bottom"
				><Transition name="version-roll"><span :key="modelValue" class="inline-block text-ink-gray-8">{{ modelValue }}</span></Transition></span
			>{{ compact ? `/${count}` : ` of ${count}` }}
		</span>
		<Button
			variant="ghost"
			size="sm"
			icon="lucide-chevron-right"
			class="touch-target"
			:label="`Next ${label.toLowerCase()}`"
			:disabled="modelValue >= count"
			@click="emit('update:modelValue', modelValue + 1)"
		/>
	</div>
</template>
