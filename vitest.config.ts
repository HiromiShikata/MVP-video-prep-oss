import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		include: ["src/**/*.test.ts", "web/src/**/*.test.{ts,tsx}", "scripts/**/*.test.ts", "e2e/capture/**/*.test.ts"],
		environment: "node",
		passWithNoTests: false,
		// Repository and route tests start a local D1 and run PBKDF2 hashes, which are slow under parallel load.
		testTimeout: 60000,
		hookTimeout: 60000,
	},
});
