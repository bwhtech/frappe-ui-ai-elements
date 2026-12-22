import frappeui from "frappe-ui/vite";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { vuePlugin } from "./vite.shared.ts";

/** The unit tests (npm test). They run in jsdom, which has no layout: check scrolling and looks in the demo. */
export default defineConfig({
	plugins: [frappeui({ frappeProxy: false, jinjaBootData: false, buildConfig: false }), vuePlugin()],
	resolve: { alias: [{ find: /^frappe-ui-ai-elements/, replacement: fileURLToPath(new URL("src", import.meta.url)) }] },
	test: {
		include: ["tests/**/*.test.ts"],
		environment: "jsdom",
		// frappe-ui ships .vue sources, which Node cannot load by itself.
		server: { deps: { inline: [/frappe-ui/] } },
	},
});
