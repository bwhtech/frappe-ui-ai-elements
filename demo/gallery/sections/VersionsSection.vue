<script setup lang="ts">
import { computed, ref } from "vue";
import { countChanges, Diff, diffLines, LinkCheck, Response, VersionSwitcher } from "frappe-ui-ai-elements";
import { handoutVersions } from "../../versions";
import DemoBlock from "../DemoBlock.vue";

const [before, after] = handoutVersions as [string, string];
const changes = countChanges(diffLines(before, after));
const version = ref(2);
const reply = ref(1);
const shown = computed(() => handoutVersions[version.value - 1]!);

const KNOWN = "https://docs.frappe.io/framework/user/en/basics/doctypes";
const links = `The [DocType guide](${KNOWN}) came from a search, so it opens at once. The model wrote [this one](https://forms.example.net/volunteer?name=Priya&phone=0805550142) itself, and [frappe.io](https://frappe.example.net/login) names another site.`;
</script>

<template>
	<DemoBlock
		id="diff"
		title="Diff"
		description="What changed between two versions of a text. Edited words are marked in their line, and long unchanged stretches fold."
	>
		<div class="flex flex-col gap-4">
			<p class="text-p-sm text-ink-gray-6">{{ changes.added }} lines added · {{ changes.removed }} removed</p>
			<Diff :before="before" :after="after" prose />
			<Diff before="fee = 200&#10;currency = 'INR'" after="fee = 250&#10;currency = 'INR'" />
			<Diff :before="before" :after="before" />
		</div>
	</DemoBlock>
	<DemoBlock
		id="version-switcher"
		title="Version Switcher"
		description="Steps through a document's versions, or a reply's after a retry. The number rolls the way you step."
	>
		<div class="flex flex-col gap-4">
			<div class="flex flex-wrap items-center gap-6">
				<VersionSwitcher v-model="version" :count="handoutVersions.length" />
				<VersionSwitcher v-model="reply" :count="12" label="Reply" compact />
			</div>
			<Response :content="shown.split('\n').slice(0, 9).join('\n')" size="sm" />
		</div>
	</DemoBlock>
	<DemoBlock
		id="link-check"
		title="Link Check"
		description="A link the model wrote shows its site and full address before it opens. An address the app trusts opens at once."
	>
		<LinkCheck :trusted="(address) => address === KNOWN"><Response :content="links" /></LinkCheck>
	</DemoBlock>
</template>
