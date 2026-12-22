<script setup lang="ts">
import { Skeleton } from "frappe-ui";
import { computed } from "vue";
import { useViewOnClick } from "../attachment/viewer";

/**
 * A picture in a reply, such as one the agent made. It opens in the app's file viewer, or in
 * a new tab, and has a download button. While it is being made, a box of its size holds the
 * place; pass `width` and `height` so nothing moves when it arrives.
 */
const props = withDefaults(
	defineProps<{
		src?: string;
		/** What the picture shows. */
		alt: string;
		/** The file name for the download and the viewer. */
		name?: string;
		mediaType?: string;
		state?: "loading" | "done" | "error";
		/** Why it could not be made, for `state="error"`. */
		errorText?: string;
		width?: number;
		height?: number;
	}>(),
	{ name: "image", mediaType: "image/png", state: "done" },
);

const viewOnClick = useViewOnClick();
// At most 24rem high, and never wider than the reply. The same box while it loads and after.
const box = computed(() => {
	if (!props.width || !props.height) return undefined;
	const ratio = props.width / props.height;
	return { width: `min(${props.width}px, ${24 * ratio}rem)`, aspectRatio: String(ratio) };
});
</script>

<template>
	<div v-if="state === 'loading'" data-slot="image" data-state="loading" role="status" class="max-w-full" :class="!box && 'w-96'">
		<Skeleton class="max-w-full rounded-6" :class="!box && 'aspect-square w-full'" :style="box" />
		<span class="sr-only">Making the image</span>
	</div>
	<p v-else-if="state === 'error' || !src" data-slot="image" data-state="error" class="flex min-w-0 items-start gap-2 text-p-sm text-ink-gray-6">
		<span class="lucide-image-off mt-0.5 size-4 shrink-0" aria-hidden="true" />
		<span class="min-w-0 [overflow-wrap:anywhere]">{{ errorText || "The image could not be made." }}</span>
	</p>
	<div v-else data-slot="image" data-state="done" class="group/image relative w-fit max-w-full">
		<a
			:href="src"
			target="_blank"
			rel="noreferrer noopener"
			class="block overflow-hidden rounded-6 border border-outline-gray-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-outline-gray-3"
			@click="viewOnClick($event, { name, url: src, mediaType })"
		>
			<img
				:src="src"
				:alt="alt"
				:width="width"
				:height="height"
				class="block h-auto max-w-full"
				:class="!box && 'max-h-96 w-auto min-w-32 object-contain'"
				:style="box"
				loading="lazy"
			/>
		</a>
		<a
			:href="src"
			:download="name"
			:aria-label="`Download ${name}`"
			class="absolute right-2 top-2 flex size-7 items-center justify-center rounded-4 border border-outline-gray-2 bg-surface-elevation-2 text-ink-gray-7 opacity-0 shadow-sm transition-opacity duration-150 ease-out-strong after:absolute after:-inset-2 after:content-[''] hover:text-ink-gray-9 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-outline-gray-3 group-hover/image:opacity-100 motion-reduce:transition-none [@media(pointer:coarse)]:opacity-100"
		>
			<span class="lucide-download size-4" aria-hidden="true" />
		</a>
	</div>
</template>
