<script setup lang="ts">
import { Button } from "frappe-ui";
import { onMounted, useTemplateRef } from "vue";

/**
 * The person's own message, open for editing in place of its bubble. Enter sends, Shift+Enter
 * adds a line, Esc cancels.
 */
withDefaults(defineProps<{ submitLabel?: string }>(), { submitLabel: "Send" });
const text = defineModel<string>({ required: true });
const emit = defineEmits<{ submit: [text: string]; cancel: [] }>();
const field = useTemplateRef("field");

function submit() {
	const edited = text.value.trim();
	if (edited) emit("submit", edited);
}

function onKeydown(event: KeyboardEvent) {
	// The Enter and Esc of an IME belong to its candidate list.
	if (event.isComposing) return;
	if (event.key === "Enter" && !event.shiftKey) {
		event.preventDefault();
		submit();
	} else if (event.key === "Escape") {
		event.stopPropagation();
		emit("cancel");
	}
}

onMounted(() => {
	field.value?.focus();
	field.value?.setSelectionRange(text.value.length, text.value.length);
});
</script>

<template>
	<form
		data-slot="message-edit"
		class="flex w-full flex-col gap-2 self-end rounded-7 border border-outline-gray-2 bg-surface-base p-3 sm:w-4/5"
		@submit.prevent="submit"
	>
		<textarea
			ref="field"
			v-model="text"
			aria-label="Edit message"
			enterkeyhint="send"
			rows="3"
			class="field-sizing-content max-h-60 w-full resize-none border-0 bg-transparent p-0 text-p-base text-ink-gray-8 focus:outline-none focus:ring-0"
			@keydown="onKeydown"
		/>
		<div class="flex justify-end gap-2">
			<Button class="touch-target" @click="emit('cancel')">Cancel</Button>
			<Button type="submit" variant="solid" class="touch-target" :disabled="!text.trim()">{{ submitLabel }}</Button>
		</div>
	</form>
</template>
