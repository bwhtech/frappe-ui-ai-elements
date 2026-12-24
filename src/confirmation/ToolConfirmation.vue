<script setup lang="ts">
import { toast } from "frappe-ui";
import { computed, ref } from "vue";
import { CodeBlock, CodeBlockContent } from "../code-block";
import { revealHidden, toolInputFacts } from "../tool/facts";
import { formatToolInput, humanizeToolName, summarizeToolInput } from "../tool/state";
import ToolFacts from "../tool/ToolFacts.vue";
import CollapseTransition from "../utils/CollapseTransition.vue";
import Confirmation from "./Confirmation.vue";
import ConfirmationAction from "./ConfirmationAction.vue";
import ConfirmationActions from "./ConfirmationActions.vue";
import ConfirmationTitle from "./ConfirmationTitle.vue";

/**
 * A ready-made Confirmation for a tool call waiting on `approval-requested`. It shows who the
 * call reaches and what it spends (ToolFacts) above the buttons, so no address, link or
 * amount waits behind "Show details". With
 * `alwaysAllow` (tool/labels.ts) it also offers "Always allow", which runs it and then approves.
 * `approvalId` names the call; "Always allow" approves only if the card still shows that call.
 */
const props = defineProps<{
	toolName: string;
	input?: unknown;
	reason?: string;
	question?: string;
	approvalId?: string;
	alwaysAllow?: () => Promise<void>;
}>();
const emit = defineEmits<{ approve: []; deny: [] }>();
const saving = ref(false);

async function always() {
	if (saving.value) return;
	const approvalId = props.approvalId;
	saving.value = true;
	try {
		await props.alwaysAllow?.();
	} catch {
		toast.error("The rule could not be saved. Try again, or allow this call once.");
		return;
	} finally {
		saving.value = false;
	}
	if (props.approvalId === approvalId) emit("approve");
}

const showDetails = ref(false);
const details = computed(() => revealHidden(formatToolInput(props.input) ?? ""));
const title = computed(() => props.question ?? `Allow the agent to ${humanizeToolName(props.toolName)}?`);
const facts = computed(() => toolInputFacts(props.input, title.value));
/** What the call acts on, unless the facts below say all of it. */
const summary = computed(() => {
	const text = summarizeToolInput(props.input);
	return text.split(" · ").every((piece) => facts.value.some((fact) => fact.value.includes(piece))) ? "" : revealHidden(text);
});
</script>

<template>
	<div class="flex min-w-0 flex-col gap-1.5">
		<Confirmation :approval="{ id: 'pending' }" state="approval-requested">
			<ConfirmationTitle :title="revealHidden(title)">
				<template #description>
					<span v-if="summary" data-slot="confirmation-summary" class="block truncate text-ink-gray-7">{{ summary }}</span>
					{{ reason || "Nothing runs until you approve." }}
					<button
						v-if="details"
						type="button"
						class="ml-1 text-ink-gray-7 underline underline-offset-2 hover:text-ink-gray-9"
						:aria-expanded="showDetails"
						@click="showDetails = !showDetails"
					>
						{{ showDetails ? "Hide details" : "Show details" }}
					</button>
				</template>
			</ConfirmationTitle>
			<!-- Between the question and its buttons, in line with the question's text. -->
			<div v-if="facts.length" class="min-w-0 basis-full sm:pl-11"><ToolFacts :facts="facts" /></div>
			<ConfirmationActions>
				<ConfirmationAction label="Deny" :disabled="saving" @click="emit('deny')" />
				<ConfirmationAction v-if="alwaysAllow" label="Always allow" :loading="saving" @click="always" />
				<ConfirmationAction :label="alwaysAllow ? 'Allow once' : 'Approve'" variant="solid" :disabled="saving" @click="emit('approve')" />
			</ConfirmationActions>
		</Confirmation>
		<CollapseTransition>
			<CodeBlock v-if="showDetails" size="sm">
				<CodeBlockContent :code="details" language="json" wrap class="max-h-64" />
			</CodeBlock>
		</CollapseTransition>
	</div>
</template>
