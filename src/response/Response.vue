<script setup lang="ts">
import type { Token } from "marked";
import { computed, defineComponent, onBeforeUnmount, reactive, ref, useId, watch } from "vue";
import { CodeBlock, CodeBlockActions, CodeBlockContent, CodeBlockCopyButton, CodeBlockHeader, CodeBlockTitle } from "../code-block";
import CitationCard from "../inline-citation/CitationCard.vue";
import type { CitationIndex } from "../inline-citation/collect";
import type { CitationSource } from "../inline-citation/InlineCitation.vue";
import { lexMarkdown } from "./markdown";
import MermaidBlock from "./MermaidBlock.vue";
import { renderBlockVNode } from "./vnode";

/**
 * Markdown for an assistant reply. Safe to re-render on every streamed chunk:
 * incomplete syntax is closed first, finished blocks are memoized, and active
 * blocks patch Vue VNodes in place instead of replacing innerHTML.
 *
 * With `streaming`, newly arriving words fade in gently on the compositor and
 * unwrap back to plain text once each block settles.
 * With `citations` (collect.ts), a link to one of those pages gets a small raised number,
 * and hovering, focusing or tapping it opens a card with the page or pages it cites.
 * `citedUrls` are the pages the text cites as [1], [2] and so on, in that order.
 */
const props = withDefaults(
	defineProps<{
		content: string;
		parseIncomplete?: boolean;
		streaming?: boolean;
		size?: "sm" | "base";
		citations?: CitationIndex;
		citedUrls?: string[];
	}>(),
	{
		parseIncomplete: true,
		streaming: false,
		size: "base",
	},
);

/** Slightly longer than the 180ms word fade so trailing words never snap when a block or stream finishes. */
const SETTLE_MS = 220;

const parsed = computed(() => lexMarkdown(props.content, props.parseIncomplete, props.citedUrls));
const blocks = computed(() => parsed.value.blocks);
const linksKey = computed(() => parsed.value.linksKey);
const citationsKey = computed(() => (props.citations?.size ? [...props.citations.entries()].map(([key, src]) => `${key}:${src.number ?? ""}`).join("|") : ""));

const animating = reactive<Record<string, boolean>>({});
const lastRaw = new Map<string, string>();
const settleTimers = new Map<string, ReturnType<typeof setTimeout>>();

function prefersReducedMotion() {
	return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function scheduleSettle(key: string) {
	const existing = settleTimers.get(key);
	if (existing !== undefined) clearTimeout(existing);
	settleTimers.set(
		key,
		setTimeout(() => {
			settleTimers.delete(key);
			delete animating[key];
		}, SETTLE_MS),
	);
}

watch(
	[blocks, () => props.streaming],
	([nextBlocks, isStreaming]) => {
		if (!isStreaming) {
			for (const key of Object.keys(animating)) scheduleSettle(key);
			return;
		}
		if (prefersReducedMotion()) return;
		const present = new Set<string>();
		for (const block of nextBlocks) {
			if (block.kind !== "token") continue;
			present.add(block.key);
			const prev = lastRaw.get(block.key);
			if (prev !== block.raw) {
				lastRaw.set(block.key, block.raw);
				animating[block.key] = true;
				const existing = settleTimers.get(block.key);
				if (existing !== undefined) {
					clearTimeout(existing);
					settleTimers.delete(block.key);
				}
			} else if (animating[block.key] && !settleTimers.has(block.key)) {
				// Block stopped changing (e.g. next paragraph started): let trailing words finish fading.
				scheduleSettle(block.key);
			}
		}
		for (const key of Object.keys(animating)) {
			if (!present.has(key) && !settleTimers.has(key)) scheduleSettle(key);
		}
	},
	{ immediate: true },
);

const TokenBlock = defineComponent({
	name: "TokenBlock",
	props: {
		token: { type: Object as () => Token, required: true },
		blockKey: { type: String, required: true },
		animate: { type: Boolean, required: true },
		citations: { type: Object as () => CitationIndex | undefined, default: undefined },
	},
	setup(blockProps) {
		return () => renderBlockVNode(blockProps.token, { animate: blockProps.animate, citations: blockProps.citations }, blockProps.blockKey);
	},
});

const card = ref<{ sources: CitationSource[]; anchor: DOMRect; link: HTMLElement } | null>(null);
const cardId = useId();
let hideTimer: ReturnType<typeof setTimeout> | undefined;

const citationLink = (event: Event) => (event.target as Element | null)?.closest?.("a[data-citation]") as HTMLElement | null | undefined;
const inCard = (node: EventTarget | null) => Boolean((node as Element | null)?.closest?.("[data-slot='citation-card']"));
const insideCard = (event: Event) => inCard(event.target);
const isTouch = (event: Event) => (event as PointerEvent).pointerType === "touch";

function showCard(event: Event) {
	const link = citationLink(event);
	const sources = (link?.dataset.citation ?? "").split(" ").flatMap((key) => props.citations?.get(key) ?? []);
	if (!link || sources.length === 0) return;
	clearTimeout(hideTimer);
	card.value = { sources, anchor: link.getBoundingClientRect(), link };
}

function hideCard(event?: Event) {
	if (event && !citationLink(event)) return;
	clearTimeout(hideTimer);
	hideTimer = setTimeout(() => {
		if (!inCard(document.activeElement)) card.value = null;
	}, 120);
}

/**
 * Keyboard use, as for a popover opened from its button: the card comes next in tab order after
 * its citation, and Escape closes it, back on the citation.
 */
function onKeydown(event: KeyboardEvent) {
	const link = card.value?.link;
	const fromCard = inCard(event.target);
	if (!link || (event.target !== link && !fromCard)) return;
	if (event.key === "Escape") {
		link.focus();
		card.value = null;
		return;
	}
	if (event.key !== "Tab") return;
	const cardLinks = Array.from(document.getElementById(cardId)?.querySelectorAll("a") ?? []);
	if (!fromCard && !event.shiftKey && cardLinks[0]) {
		event.preventDefault();
		cardLinks[0].focus();
	} else if (fromCard && event.shiftKey && event.target === cardLinks[0]) {
		event.preventDefault();
		link.focus();
	} else if (fromCard && !event.shiftKey && event.target === cardLinks.at(-1)) {
		// From the citation, the Tab goes on to whatever follows it in the reply.
		link.focus();
	}
}

watch(
	() => card.value?.link,
	(link, previous) => {
		previous?.removeAttribute("aria-expanded");
		previous?.removeAttribute("aria-details");
		link?.setAttribute("aria-expanded", "true");
		link?.setAttribute("aria-details", cardId);
	},
);

// A touch ends with pointerout, which would close the card as soon as it opened.
function showOnHover(event: Event) {
	if (!isTouch(event)) showCard(event);
}

function hideOnLeave(event: Event) {
	if (!isTouch(event)) hideCard(event);
}

function showOnTap(event: MouseEvent) {
	if (!citationLink(event) || !matchMedia("(pointer: coarse)").matches) return;
	event.preventDefault();
	showCard(event);
}

// The card is fixed to the screen, so it closes when the page scrolls instead of floating away from its link.
// A focused citation keeps its card, moved along: Tab scrolls the citation into view.
const closeOnScroll = (event: Event) => {
	if (insideCard(event) || !card.value) return;
	if (card.value.link === document.activeElement) card.value.anchor = card.value.link.getBoundingClientRect();
	else card.value = null;
};
const closeOnTapAway = (event: Event) => {
	if (!insideCard(event) && !citationLink(event)) card.value = null;
};
function stopWatchingCard() {
	window.removeEventListener("scroll", closeOnScroll, { capture: true });
	window.removeEventListener("pointerdown", closeOnTapAway, { capture: true });
}
watch(
	() => Boolean(card.value),
	(open) => {
		if (!open) return stopWatchingCard();
		window.addEventListener("scroll", closeOnScroll, { capture: true, passive: true });
		window.addEventListener("pointerdown", closeOnTapAway, { capture: true, passive: true });
	},
);

function keepCard() {
	clearTimeout(hideTimer);
}

onBeforeUnmount(() => {
	clearTimeout(hideTimer);
	for (const timer of settleTimers.values()) clearTimeout(timer);
	settleTimers.clear();
	stopWatchingCard();
});
</script>

<template>
	<div
		data-slot="response"
		:data-size="size"
		@pointerover="showOnHover"
		@pointerout="hideOnLeave"
		@click="showOnTap"
		@focusin="showCard"
		@focusout="hideCard"
		@keydown="onKeydown"
		class="prose prose-sm prose-p:tracking-normal prose-li:tracking-normal prose-blockquote:tracking-normal [--tw-prose-bullets:var(--ink-gray-6)] [--tw-prose-counters:var(--ink-gray-6)] min-w-0 max-w-none text-p-md text-ink-gray-8 data-[size=sm]:text-p-sm prose-headings:mb-2 prose-headings:mt-6 prose-headings:text-ink-gray-9 first:prose-headings:mt-0 prose-p:my-3 prose-blockquote:font-normal prose-blockquote:not-italic [&_blockquote_p]:before:content-none [&_blockquote_p]:after:content-none prose-blockquote:text-ink-gray-7 prose-strong:font-semibold prose-code:rounded-2 prose-code:bg-surface-gray-2 prose-code:px-1 prose-code:py-px prose-code:text-[0.85em] prose-code:font-normal prose-code:before:content-none prose-code:after:content-none prose-ol:my-3 prose-ul:my-3 prose-li:my-1 prose-table:my-3 prose-table:text-p-md prose-table:tracking-normal prose-table:w-auto prose-table:min-w-[50%] prose-th:py-1.5 prose-th:pr-6 prose-th:font-medium prose-td:py-1.5 prose-td:pr-6 [&_:is(td,th):last-child]:pr-0 prose-td:tabular-nums prose-th:text-p-md-medium prose-th:text-ink-gray-7 prose-thead:border-outline-gray-3 prose-hr:my-4 prose-hr:border-outline-gray-2 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0 [&>.contents:first-child>*:first-child]:mt-0 [&>.contents:last-child>*:last-child]:mb-0"
	>
		<template v-for="block in blocks" :key="block.key">
			<MermaidBlock v-if="block.kind === 'code' && block.language === 'mermaid'" class="not-prose my-3" :code="block.code" :complete="block.complete" />
			<CodeBlock v-else-if="block.kind === 'code'" class="not-prose my-3" size="sm">
				<CodeBlockHeader>
					<CodeBlockTitle icon="lucide-file-code">{{ block.language || "text" }}</CodeBlockTitle>
					<CodeBlockActions><CodeBlockCopyButton :value="block.code" /></CodeBlockActions>
				</CodeBlockHeader>
				<CodeBlockContent :code="block.code" :language="block.language" class="max-h-96" />
			</CodeBlock>
			<div v-else v-memo="[block.raw, linksKey, citationsKey, Boolean(animating[block.key])]" class="contents">
				<TokenBlock :token="block.token" :block-key="block.key" :animate="Boolean(animating[block.key])" :citations="citations" />
			</div>
		</template>
		<CitationCard
			v-if="card"
			:id="cardId"
			:source="card.sources[0]!"
			:more="card.sources.slice(1)"
			:anchor="card.anchor"
			@enter="keepCard"
			@leave="hideCard()"
			@keydown="onKeydown"
		/>
	</div>
</template>
