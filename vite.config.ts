import { defineConfig } from "vite";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "node:path";

export default defineConfig({
	resolve: {
		alias: {
			"@": resolve(import.meta.dirname, "src/client"),
		},
	},
	plugins: [tailwindcss(), cloudflare({ viteEnvironment: { name: "worker" } })],
	environments: {
		client: {
			build: {
				assetsDir: "",
				rolldownOptions: {
					input: { main: "src/client/main.tsx" },
					output: {
						entryFileNames: "[name].js",
						assetFileNames: "[name][extname]",
					},
				},
			},
		},
	},
});
