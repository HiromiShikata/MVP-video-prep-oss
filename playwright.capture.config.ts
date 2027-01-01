import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.CAPTURE_PORT ?? 8787);
const baseURL = `http://127.0.0.1:${port}`;

/** Captures every screen from the real worker; see e2e/capture. */
export default defineConfig({
	testDir: "./e2e/capture",
	testMatch: "captureScreens.spec.ts",
	timeout: 30 * 60_000,
	workers: 1,
	reporter: [["list"]],
	use: {
		baseURL,
		trace: "off",
		actionTimeout: 20_000,
	},
	projects: [
		{
			name: "capture",
			use: {
				...devices["Desktop Chrome"],
				viewport: { width: 1280, height: 800 },
				timezoneId: "Asia/Tokyo",
			},
		},
	],
	webServer: {
		command: "bash e2e/capture/serveCapture.sh",
		url: `${baseURL}/api/health`,
		reuseExistingServer: process.env.REAL_SERVER_REUSE === "1",
		env: { REAL_SERVER_PORT: String(port) },
		stdout: "pipe",
		stderr: "pipe",
		timeout: 600_000,
	},
});
