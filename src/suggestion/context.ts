import { computed, inject, provide, type ComputedRef, type InjectionKey } from "vue";

const key: InjectionKey<ComputedRef<boolean>> = Symbol("Suggestions");

/** Suggestions says whether it stacks, so each Suggestion takes the shape of the person's message. */
export function provideStacked(stacked: () => boolean) {
	provide(key, computed(stacked));
}

export function useStacked() {
	return inject(
		key,
		computed(() => false),
	);
}
