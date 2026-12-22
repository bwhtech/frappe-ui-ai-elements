<script setup lang="ts">
import type { Component } from "vue";
import { Button, Icon } from "frappe-ui";
import { useSuggestionsLayout } from "./context";

/** A one-click prompt. The label is the message, so `select` hands it back as is. */
defineProps<{ suggestion: string; icon?: string | Component }>();
defineEmits<{ select: [suggestion: string] }>();
const layout = useSuggestionsLayout();
</script>

<template>
	<button
		v-if="layout === 'stack'"
		type="button"
		data-slot="suggestion"
		class="flex w-fit min-w-0 max-w-[85%] items-center gap-2 rounded-7 rounded-br-3 bg-surface-gray-2 px-3.5 py-1.5 text-left text-p-sm text-ink-gray-7 transition-[color,background-color,transform] duration-150 ease-out-strong hover:bg-surface-gray-3 hover:text-ink-gray-8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-outline-gray-3 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 motion-reduce:transform-none [@media(pointer:coarse)]:min-h-11"
		@click="$emit('select', suggestion)"
	>
		<Icon v-if="icon" :icon="icon" class="size-3.5 shrink-0 text-ink-gray-5" />
		<span class="min-w-0 break-words"><slot>{{ suggestion }}</slot></span>
		<span class="lucide-arrow-up size-3.5 shrink-0 text-ink-gray-5" aria-hidden="true" />
	</button>
	<Button
		v-else
		data-slot="suggestion"
		variant="outline"
		size="sm"
		:icon-left="icon"
		:class="layout === 'wrap' ? 'max-w-full' : layout === 'responsive' && 'sm:max-w-full'"
		class="shrink-0 rounded-full px-2.5 font-normal !text-ink-gray-6 max-sm:h-8 hover:!text-ink-gray-8 relative after:absolute after:inset-0 after:content-[''] [@media(pointer:coarse)]:after:-inset-y-1.5 sm:[@media(pointer:coarse)]:after:-inset-y-2 transition-[color,background-color,border-color,box-shadow,transform] duration-150 ease-out-strong active:scale-[0.97] motion-reduce:transform-none"
		@click="$emit('select', suggestion)"
	>
		<slot>{{ suggestion }}</slot>
	</Button>
</template>
