import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.REAL_SERVER_PORT ?? 8787);

/** The end-to-end run against the real worker with local D1, R2 and queue. */
export default defineConfig({
	testDir: "./e2e/real",
	timeout: 180_000,
	expect: { timeout: 30_000 },
	fullyParallel: false,
	workers: 1,
	use: {
		baseURL: `http://127.0.0.1:${port}`,
		trace: "retain-on-failure",
		actionTimeout: 20_000,
	},
	projects: [
		{
			name: "real-desktop",
			use: {
				...devices["Desktop Chrome"],
				viewport: { width: 1280, height: 800 },
			},
		},
	],
	webServer: {
		command: "bash e2e/real/serve.sh",
		url: `http://127.0.0.1:${port}/api/health`,
		reuseExistingServer: process.env.REAL_SERVER_REUSE === "1",
		stdout: "pipe",
		stderr: "pipe",
		timeout: 600_000,
	},
});
