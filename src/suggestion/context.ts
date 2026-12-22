import { computed, inject, provide, type ComputedRef, type InjectionKey } from "vue";

export type SuggestionsLayout = "scroll" | "wrap" | "responsive" | "stack";

const key: InjectionKey<ComputedRef<SuggestionsLayout>> = Symbol("Suggestions");

/** Suggestions shares its layout so each Suggestion takes the matching shape. */
export function provideSuggestionsLayout(layout: () => SuggestionsLayout) {
	provide(key, computed(layout));
}

export function useSuggestionsLayout() {
	return inject(
		key,
		computed<SuggestionsLayout>(() => "scroll"),
	);
}
