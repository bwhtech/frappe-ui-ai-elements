<script setup lang="ts">
/** The message footer: a row of ghost icon buttons that follows the turn's alignment. */
defineProps<{
	/** Show the row on hover or focus of the message. On touch screens it always shows. */
	showOnHover?: boolean;
}>();
</script>

<template>
	<div
		data-slot="message-footer"
		class="-ml-1.5 flex min-w-0 max-w-full items-center gap-0.5 text-ink-gray-5 group-data-[align=end]/message:-mr-1.5 group-data-[align=end]/message:ml-0 group-data-[align=end]/message:justify-end"
		:class="
			showOnHover &&
			'opacity-0 transition-opacity duration-150 ease-out-strong focus-within:opacity-100 group-hover/message:opacity-100 motion-reduce:transition-none [@media(pointer:coarse)]:opacity-100'
		"
	>
		<slot />
	</div>
</template>
