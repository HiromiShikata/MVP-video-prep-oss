import { defineConfig, devices } from "@playwright/test";

const port = process.env.E2E_PORT ?? "4173";

export default defineConfig({
	testDir: "./e2e",
	testIgnore: ["**/real/**", "**/capture/**"],
	timeout: 30_000,
	expect: { timeout: 15_000 },
	use: { trace: "retain-on-failure", baseURL: `http://127.0.0.1:${port}` },
	webServer: {
		command: `pnpm build:web && pnpm exec vite preview --config vite.web.config.ts --host 127.0.0.1 --port ${port} --strictPort`,
		url: `http://127.0.0.1:${port}/`,
		reuseExistingServer: false,
		stdout: "pipe",
		stderr: "pipe",
		timeout: 300_000,
	},
	projects: [
		{
			name: "desktop",
			use: {
				...devices["Desktop Chrome"],
				viewport: { width: 1280, height: 800 },
			},
		},
		{
			name: "mobile",
			use: {
				...devices["Desktop Chrome"],
				viewport: { width: 390, height: 844 },
			},
		},
	],
});
