<script setup lang="ts">
import { Button, Checkbox } from "frappe-ui";
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from "vue";
import { addressParts } from "../tool/facts";
import ToolAddress from "../tool/ToolAddress.vue";
import { openAddress, otherSiteNamed, provideLinkCheck } from "./context";

/**
 * Shows where a link goes before it opens, for links the model wrote. Wrap the messages in
 * it: a click on a link to another site opens a card at the link, unless `trusted` says the
 * address is known, such as a page a search returned. A link can carry private data out in
 * its address, or name one site and go to another, so trust the full address, not its site.
 * "Don't ask again" trusts a site until this component goes. Buttons that open an address
 * use `useLinkCheck().open`.
 */
const props = defineProps<{ trusted?: (address: string) => boolean }>();

const CARD_WIDTH = 336;
const SCREEN_MARGIN = 8;
const GAP = 6;

type Pending = { address: string; host: string; carriesData: boolean; named?: string; anchor: Element | null; style: Record<string, string> };
const pending = ref<Pending | null>(null);
const remember = ref(false);
const card = ref<HTMLElement | null>(null);
const titleId = useId();
const allowed = new Set<string>();

function isTrusted(address: string) {
	const url = new URL(address);
	return url.origin === location.origin || allowed.has(url.host) || Boolean(props.trusted?.(address));
}

function open(address: string, anchor: Element | null = document.activeElement) {
	if (!/^https?:\/\//i.test(address)) return;
	if (isTrusted(address)) openAddress(address);
	else ask(address, anchor);
}

function ask(address: string, anchor: Element | null) {
	const { host, rest } = addressParts(address)!;
	remember.value = false;
	pending.value = {
		address,
		host,
		carriesData: /[?#]./.test(rest),
		named: anchor instanceof HTMLAnchorElement ? otherSiteNamed(anchor.textContent ?? "", host) : undefined,
		anchor,
		style: placeAt(anchor),
	};
	void nextTick(() => card.value?.focus({ preventScroll: true }));
}

/** Under the link, or above it when there is more room there, and growing from it. */
function placeAt(anchor: Element | null): Record<string, string> {
	// The first line of a link that wraps.
	const at = anchor?.getClientRects()[0] ?? new DOMRect(innerWidth / 2, innerHeight / 3, 0, 0);
	const width = Math.min(CARD_WIDTH, innerWidth - 2 * SCREEN_MARGIN);
	const middle = at.left + at.width / 2;
	const left = Math.max(SCREEN_MARGIN, Math.min(middle - width / 2, innerWidth - width - SCREEN_MARGIN));
	const roomBelow = innerHeight - at.bottom;
	const below = roomBelow >= 260 || roomBelow >= at.top;
	return {
		width: `${width}px`,
		left: `${left}px`,
		[below ? "top" : "bottom"]: `${(below ? at.bottom : innerHeight - at.top) + GAP}px`,
		transformOrigin: `${middle - left}px ${below ? "0%" : "100%"}`,
	};
}

/** Before the link's own click: also with a modifier key or the middle button, which open a tab too. */
function onClick(event: MouseEvent) {
	if (event.type === "auxclick" && event.button !== 1) return;
	const link = (event.target as Element | null)?.closest?.("a[href]");
	if (!(link instanceof HTMLAnchorElement) || !/^https?:$/.test(link.protocol) || isTrusted(link.href)) return;
	event.preventDefault();
	event.stopPropagation();
	ask(link.href, link);
}

function close({ refocus = true } = {}) {
	const anchor = pending.value?.anchor;
	pending.value = null;
	if (refocus && anchor instanceof HTMLElement) anchor.focus({ preventScroll: true });
}

function confirm() {
	if (!pending.value) return;
	const { address, host } = pending.value;
	if (remember.value) allowed.add(host);
	close();
	openAddress(address);
}

function onFocusOut(event: FocusEvent) {
	const to = event.relatedTarget as Node | null;
	if (to && !card.value?.contains(to)) close({ refocus: false });
}

// The card is fixed to the screen, so it closes when the page moves under it.
const closeOutside = (event: Event) => {
	if (!card.value?.contains(event.target as Node | null)) close({ refocus: false });
};
const EVENTS = ["pointerdown", "scroll"] as const;
function stopWatching() {
	for (const name of EVENTS) window.removeEventListener(name, closeOutside, { capture: true });
	window.removeEventListener("resize", closeOutside);
}
watch(
	() => Boolean(pending.value),
	(shown) => {
		stopWatching();
		if (!shown) return;
		for (const name of EVENTS) window.addEventListener(name, closeOutside, { capture: true, passive: true });
		window.addEventListener("resize", closeOutside);
	},
);
onBeforeUnmount(stopWatching);

const warning = computed(() => (pending.value?.named ? `The link says “${pending.value.named}”, but it goes to another site.` : ""));
provideLinkCheck({ open });
defineExpose({ open });
</script>

<template>
	<div class="contents" @click.capture="onClick" @auxclick.capture="onClick">
		<slot />
	</div>
	<Teleport to="body">
		<Transition
			enter-active-class="transition-[opacity,transform] duration-200 ease-out-strong motion-reduce:transition-none"
			enter-from-class="scale-95 opacity-0"
			leave-active-class="pointer-events-none transition-[opacity,transform] duration-[140ms] ease-out-strong motion-reduce:transition-none"
			leave-to-class="scale-[0.98] opacity-0"
		>
			<div
				v-if="pending"
				ref="card"
				data-slot="link-check"
				role="dialog"
				:aria-labelledby="titleId"
				tabindex="-1"
				class="fixed z-50 flex flex-col gap-3 rounded-8 border border-outline-gray-2 bg-surface-elevation-2 p-3 shadow-lg outline-none"
				:style="pending.style"
				@keydown.esc.stop="close()"
				@focusout="onFocusOut"
			>
				<div class="flex min-w-0 flex-col gap-1">
					<p :id="titleId" class="text-p-base-medium text-ink-gray-9 [overflow-wrap:anywhere]">Open {{ pending.host }}?</p>
					<p v-if="warning" data-slot="link-check-warning" class="text-p-sm text-ink-amber-7">{{ warning }}</p>
					<p v-else class="text-p-sm text-ink-gray-6">
						{{ pending.carriesData ? "The site gets the whole address, with what comes after its name." : "Check the site before you open it." }}
					</p>
				</div>
				<div
					tabindex="0"
					class="scrollbar-thin max-h-28 overflow-y-auto overscroll-contain rounded-4 bg-surface-gray-2 px-2 py-1.5 text-p-sm outline-none focus-visible:ring-2 focus-visible:ring-outline-gray-3"
				>
					<ToolAddress :address="pending.address" />
				</div>
				<Checkbox v-model="remember" size="sm" :label="`Don't ask again for ${pending.host}`" class="[overflow-wrap:anywhere]" />
				<div class="flex justify-end gap-2">
					<Button size="sm" label="Cancel" class="touch-target" @click="close()" />
					<Button size="sm" variant="solid" icon-right="lucide-arrow-up-right" label="Open link" class="touch-target" @click="confirm" />
				</div>
			</div>
		</Transition>
	</Teleport>
</template>
