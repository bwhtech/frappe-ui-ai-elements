import { inject, provide, type InjectionKey } from "vue";

export type LinkCheckContext = {
	/** Opens a web address in a new tab, after the person sees where it goes when the app does not trust it. */
	open: (address: string, anchor?: Element | null) => void;
};

const KEY: InjectionKey<LinkCheckContext> = Symbol("link-check");

export function provideLinkCheck(context: LinkCheckContext) {
	provide(KEY, context);
}

/** For a button that opens an address, such as one on a card the model drew. Outside a LinkCheck it opens at once. */
export function useLinkCheck(): LinkCheckContext {
	return inject(KEY, { open: openAddress });
}

export function openAddress(address: string) {
	window.open(address, "_blank", "noopener,noreferrer");
}

const DOMAIN = /^(?:https?:\/\/)?((?:[\p{L}\p{N}-]+\.)+(?:com|org|net|io|dev|app|ai|co|in|uk|eu|gov|edu|info|me))(?:[/:?#]\S*)?$/iu;

/** The site a link's text names, when it is not the one the link goes to: "paypal.com" on a link to evil.example. */
export function otherSiteNamed(text: string, host: string): string | undefined {
	const named = DOMAIN.exec(text.trim())?.[1]
		?.toLowerCase()
		.replace(/^www\./, "");
	const real = host.replace(/^www\./, "");
	return named && named !== real && !real.endsWith(`.${named}`) ? named : undefined;
}
