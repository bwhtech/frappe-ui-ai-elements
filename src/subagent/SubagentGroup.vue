<script setup lang="ts">
import { computed } from "vue";
import { Trace, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceDescription, TraceIcon, TraceLine, TraceTitle } from "../trace";

/**
 * Subagents that ran side by side, under one line that counts them. Put a Subagent for each
 * in the slot, and its status in `statuses`. Open while any of them runs, unless the person closed it.
 */
const props = defineProps<{ statuses: ("running" | "done" | "error")[] }>();
const open = defineModel<boolean | undefined>("open", { default: undefined });

const count = (status: string) => props.statuses.filter((other) => other === status).length;
const running = computed(() => count("running") > 0);
const agents = computed(() => `${props.statuses.length} ${props.statuses.length === 1 ? "agent" : "agents"}`);
const notes = computed(() => {
	const failed = count("error");
	return [running.value && `${props.statuses.length - count("running")} of ${props.statuses.length} finished`, failed && `${failed} failed`]
		.filter(Boolean)
		.map((note) => `· ${note}`)
		.join(" ");
});
</script>

<template>
	<TraceCollapsible :open="open ?? running" data-slot="subagent-group" @update:open="open = $event">
		<TraceCollapsibleTrigger>
			<TraceLine :status="running ? 'running' : undefined">
				<TraceIcon icon="lucide-users" />
				<TraceTitle>{{ running ? "Running" : "Ran" }} {{ agents }}</TraceTitle>
				<TraceDescription v-if="notes" class="tabular-nums text-ink-gray-5">{{ notes }}</TraceDescription>
			</TraceLine>
		</TraceCollapsibleTrigger>
		<TraceCollapsibleContent keep-mounted>
			<Trace><slot /></Trace>
		</TraceCollapsibleContent>
	</TraceCollapsible>
</template>
