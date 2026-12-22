import { mount } from "@vue/test-utils";
import type { UIMessage } from "ai";
import { defineComponent, h } from "vue";
import { expect, test } from "vitest";
import { MessageParts, provideToolRenderers } from "../src";

const EventCard = defineComponent({
	props: { part: Object, streaming: Boolean },
	emits: ["approve", "deny"],
	setup:
		(_, { emit }) =>
		() =>
			h("button", { class: "event-card", onClick: () => emit("approve") }, "Add to calendar"),
});

function waiting(...tools: string[]) {
	const parts = tools.map((tool) => ({
		type: `tool-${tool}`,
		toolCallId: tool,
		state: "approval-requested",
		input: { title: "Team lunch" },
		approval: { id: `approve-${tool}` },
	}));
	return { id: "reply", role: "assistant", parts } as UIMessage;
}

function render(message: UIMessage, props: { readonly?: boolean } = {}, approvals: string[] = []) {
	const approved: string[] = [];
	const App = defineComponent(() => {
		provideToolRenderers({ create_event: EventCard }, { approvals });
		return () => h(MessageParts, { message, ...props, onApprove: (id: string) => approved.push(id) });
	});
	return { page: mount(App), approved };
}

test("the standard card asks, even for a tool the app draws", () => {
	const { page } = render(waiting("create_event"));
	expect(page.findAll("[data-slot=confirmation]")).toHaveLength(1);
	expect(page.find(".event-card").exists()).toBe(false);
});

test("a tool named in approvals asks with the app's card", async () => {
	const { page, approved } = render(waiting("create_event"), {}, ["create_event"]);
	expect(page.find("[data-slot=confirmation]").exists()).toBe(false);
	await page.get(".event-card").trigger("click");
	expect(approved).toEqual(["approve-create_event"]);
});

test("approve all leaves out the app's card", async () => {
	const { page, approved } = render(waiting("create_event", "send_mail", "update_task"), {}, ["create_event"]);
	await page
		.findAll("button")
		.find((button) => button.text().startsWith("Approve all"))!
		.trigger("click");
	expect(approved).toEqual(["approve-send_mail", "approve-update_task"]);
});

test("a read-only message has nothing to answer", () => {
	const { page } = render(waiting("create_event", "send_mail", "update_task"), { readonly: true }, ["create_event"]);
	expect(page.find("[data-slot=confirmation]").exists()).toBe(false);
	expect(page.find(".event-card").exists()).toBe(false);
	expect(page.text()).not.toMatch(/approve|deny/i);
});
