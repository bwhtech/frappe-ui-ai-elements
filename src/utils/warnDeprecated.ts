const warned = new Set<string>();

/** Dev-only, one-time deprecation warning per `(component, oldName)` per page load (P13). */
export function warnDeprecated(component: string, oldName: string, newName: string) {
	if (import.meta.env?.PROD) return;
	const key = `${component}:${oldName}`;
	if (warned.has(key)) return;
	warned.add(key);
	console.warn(`[frappe-ui-ai-elements] <${component}> prop "${oldName}" is deprecated. Use ${newName} instead.`);
}
