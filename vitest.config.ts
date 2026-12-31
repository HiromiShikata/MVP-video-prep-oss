import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		include: ["src/**/*.test.ts", "web/src/**/*.test.ts", "scripts/**/*.test.ts"],
		environment: "node",
		passWithNoTests: false,
		testTimeout: 20000,
	},
});
