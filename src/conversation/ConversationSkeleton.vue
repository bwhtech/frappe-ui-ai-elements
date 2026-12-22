<script setup lang="ts">
import { Skeleton } from "frappe-ui";

/** Holds the place of a chat that is still loading: turns shaped like the real ones. */
withDefaults(defineProps<{ label?: string }>(), { label: "Loading the chat" });
const turns = [
	{ ask: "w-56", lines: ["w-full", "w-11/12", "w-3/5"] },
	{ ask: "w-40", lines: ["w-full", "w-4/5"] },
];
</script>

<template>
	<div data-slot="conversation-skeleton" role="status" class="flex flex-col gap-8">
		<span class="sr-only">{{ label }}</span>
		<div v-for="(turn, index) in turns" :key="index" class="flex flex-col gap-6" aria-hidden="true">
			<Skeleton :class="['h-9 max-w-[70%] self-end rounded-7', turn.ask]" />
			<div class="flex flex-col gap-2.5">
				<div class="flex items-center gap-2">
					<Skeleton class="size-4 rounded-full" />
					<Skeleton class="h-3.5 w-32 rounded-4" />
				</div>
				<Skeleton v-for="width in turn.lines" :key="width" :class="['h-3.5 rounded-4', width]" />
			</div>
		</div>
	</div>
</template>
