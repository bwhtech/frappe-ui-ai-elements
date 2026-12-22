import { inject, provide, type Component, type InjectionKey } from "vue";

/**
 * An app's own drawing for one of its tools. ToolPart draws a tool named here
 * with the given component, passing `part` and `streaming`, instead of a Tool line.
 * Approvals still come first: a call that waits on the person shows a Confirmation,
 * unless the tool is named in `approvals`. Its component then draws that state too, and
 * emits `approve` or `deny`. "Approve all" leaves it out: only its own card can answer it.
 *
 * A tool drawn this way stays out of folds (work-group.ts), as its drawing is something
 * the person reads. Name it in `foldable` when it draws one plain line, so it folds
 * with the steps around it.
 */
export type ToolRenderers = Record<string, Component>;

type Provided = { renderers: ToolRenderers; foldable: Set<string>; approvals: Set<string> };
const KEY: InjectionKey<Provided> = Symbol("tool-renderers");
const none = (): Provided => ({ renderers: {}, foldable: new Set(), approvals: new Set() });

export function provideToolRenderers(renderers: ToolRenderers, { foldable = [] as string[], approvals = [] as string[] } = {}) {
	provide(KEY, { renderers, foldable: new Set(foldable), approvals: new Set(approvals) });
}

export function useToolRenderers() {
	return inject(KEY, none, true).renderers;
}

/** The tools with their own drawing that must not fold. */
export function useUnfoldableTools() {
	const { renderers, foldable } = inject(KEY, none, true);
	return new Set(Object.keys(renderers).filter((name) => !foldable.has(name)));
}

/** The tools whose own drawing also asks for approval. One named without a component keeps the Confirmation. */
export function useApprovalTools() {
	const { renderers, approvals } = inject(KEY, none, true);
	return new Set(Object.keys(renderers).filter((name) => approvals.has(name)));
}
