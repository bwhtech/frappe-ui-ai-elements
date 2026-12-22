<script setup lang="ts">
import { Button, toast } from "frappe-ui";
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef } from "vue";
import { usePromptInput } from "./context";
import PromptInputButton from "./PromptInputButton.vue";

/**
 * Dictation: records the microphone, then adds the words to the field for the person to edit.
 * `transcribe` turns the recording into text, so the app decides where the audio goes. The
 * recording is kept only until it answers. Not drawn where the browser cannot record.
 */
const props = defineProps<{ transcribe: (audio: Blob) => Promise<string> }>();

const { text, disabled } = usePromptInput("PromptInputSpeechButton");
const supported = typeof MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
const state = ref<"idle" | "starting" | "recording" | "writing">("idle");
const recording = computed(() => state.value === "recording");
const root = useTemplateRef<HTMLElement>("root");
const seconds = ref(0);
const elapsed = computed(() => `${Math.floor(seconds.value / 60)}:${String(seconds.value % 60).padStart(2, "0")}`);

let recorder: MediaRecorder | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
let unmounted = false;

async function start() {
	state.value = "starting";
	let stream: MediaStream | undefined;
	let current: MediaRecorder;
	try {
		stream = await navigator.mediaDevices.getUserMedia({ audio: true });
		current = new MediaRecorder(stream);
	} catch {
		release(stream);
		state.value = "idle";
		toast.error("The microphone could not start. Allow it for this site in your browser, then try again.");
		return;
	}
	if (unmounted) return release(stream);
	const chunks: Blob[] = [];
	recorder = current;
	current.ondataavailable = (event) => chunks.push(event.data);
	current.onstop = () => {
		clearInterval(timer);
		release(stream);
		void write(new Blob(chunks, { type: current.mimeType }));
	};
	current.start();
	seconds.value = 0;
	timer = setInterval(() => seconds.value++, 1000);
	state.value = "recording";
}

/** Turns the microphone off, and with it the browser's recording sign. */
function release(stream: MediaStream | undefined) {
	stream?.getTracks().forEach((track) => track.stop());
}

async function write(audio: Blob) {
	state.value = "writing";
	try {
		const words = (await props.transcribe(audio)).trim();
		if (!unmounted && words) text.value = [text.value.trimEnd(), words].filter(Boolean).join(" ");
	} catch {
		if (!unmounted) toast.error("The recording could not be turned into text. Try again.");
	} finally {
		state.value = "idle";
	}
}

/** Drops the recording. `onstop` is taken off first, so nothing is sent to `transcribe`. */
function cancel() {
	if (!recording.value || !recorder) return;
	recorder.onstop = null;
	recorder.stop();
	release(recorder.stream);
	clearInterval(timer);
	state.value = "idle";
}

/** The button that was pressed goes away with the recording, so focus moves to the one that stays. */
function cancelFromButton() {
	cancel();
	void nextTick(() => root.value?.querySelector("button")?.focus());
}

/** Not `disabled` while it starts and writes: a disabled button drops the focus, and Esc with it. */
function onClick() {
	if (recording.value) recorder?.stop();
	else if (state.value === "idle") void start();
}

function onEscape(event: KeyboardEvent) {
	if (!recording.value) return;
	// Esc may also stop the reply or close a dialog.
	event.stopPropagation();
	cancel();
}

onBeforeUnmount(() => {
	unmounted = true;
	cancel();
});
</script>

<template>
	<div
		v-if="supported"
		ref="root"
		data-slot="prompt-input-speech"
		:data-state="state"
		class="flex items-center gap-1 [@media(pointer:coarse)]:gap-3"
		@keydown.esc="onEscape"
	>
		<template v-if="recording">
			<Button variant="ghost" size="sm" icon="lucide-x" aria-label="Cancel recording" class="touch-target" @click="cancelFromButton" />
			<span class="flex items-center gap-1.5 text-sm tabular-nums text-ink-gray-7">
				<span class="size-2 rounded-full bg-surface-red-6 motion-safe:animate-pulse" aria-hidden="true" />
				{{ elapsed }}
			</span>
		</template>
		<PromptInputButton
			:label="recording ? 'Finish recording' : state === 'writing' ? 'Writing what you said' : 'Dictate'"
			:icon="recording ? 'lucide-check' : state === 'writing' ? 'lucide-loader-circle' : 'lucide-mic'"
			:disabled="disabled && state === 'idle'"
			:aria-disabled="state === 'starting' || state === 'writing' || undefined"
			:class="state === 'writing' && 'motion-safe:[&_[class*=lucide]]:animate-spin'"
			@click="onClick"
		/>
		<span class="sr-only" role="status">{{ recording ? "Recording" : state === "writing" ? "Writing what you said" : "" }}</span>
	</div>
</template>
