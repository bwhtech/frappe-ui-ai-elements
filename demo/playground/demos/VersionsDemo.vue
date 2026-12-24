<script setup lang="ts">
import { computed, ref } from "vue";
import { Diff, LinkCheck, Response, VersionSwitcher } from "frappe-ui-ai-elements";
import { handoutVersions } from "../../versions";
import { useLog } from "../log";
import type { Values } from "../types";
import { worst as w } from "../worst";

const props = defineProps<{ v: Values; worst: boolean; kind?: string }>();
const log = useLog();
const version = ref(1);
const before = computed(() => (props.worst ? `${w.hindi}\n${w.unbroken}\n${w.emoji}` : handoutVersions[0]!));
const after = computed(() => (props.worst ? `${w.marathi}\n${w.unbroken}&more=1\n${w.emoji}\n${w.name}` : handoutVersions[1]!));
const address = computed(() => (props.worst ? `https://example.net/${encodeURIComponent(w.hindi)}?${w.unbroken.repeat(6)}` : String(props.v.address)));
</script>

<template>
	<Diff v-if="kind === 'diff'" :before="before" :after="after" :context="Number(v.context)" :prose="Boolean(v.prose)" />
	<VersionSwitcher
		v-else-if="kind === 'switcher'"
		:model-value="Math.min(version, Number(v.count))"
		:count="Number(v.count)"
		:label="String(v.label)"
		:compact="Boolean(v.compact)"
		@update:model-value="((version = $event), log('update:modelValue', String($event)))"
	/>
	<LinkCheck v-else :trusted="() => Boolean(v.trusted)">
		<Response :content="`Fill in [${worst ? w.name : v.text}](${address}) before Friday.`" />
	</LinkCheck>
</template>
