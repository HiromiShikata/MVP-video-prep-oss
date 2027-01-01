import { expect, test } from "@playwright/test";
import {
	SUPER_ADMIN,
	createTenantWithOwner,
	makeVideo,
	newBrowserContext,
	shot,
	signIn,
} from "./support/realFlowSupport";

// Not run on this machine: this spec runs in the real-browser suite on CI, against the real worker.
type MediaElement = {
	muted: boolean;
	play: () => Promise<void>;
	readyState: number;
};

test("pages and API send the security headers, sign-in loads the font, and a clip page plays its video without a CSP violation", async ({
	browser,
	request,
}) => {
	const pageResponse = await request.get("/");
	expect(pageResponse.headers()["content-security-policy"]).toContain(
		"frame-ancestors 'none'",
	);
	expect(pageResponse.headers()["x-content-type-options"]).toBe("nosniff");
	expect(pageResponse.headers()["referrer-policy"]).toBe(
		"strict-origin-when-cross-origin",
	);
	expect(pageResponse.headers()["strict-transport-security"]).toBe(
		"max-age=31536000",
	);
	const apiResponse = await request.get("/api/health");
	expect(apiResponse.headers()["content-security-policy"]).toBe(
		"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
	);

	const context = await newBrowserContext(browser);
	const page = await context.newPage();
	const violations: string[] = [];
	page.on("console", (message) => {
		if (/Content Security Policy/i.test(message.text()))
			violations.push(message.text());
	});
	await signIn(page, SUPER_ADMIN.email, SUPER_ADMIN.password);
	await expect(page).toHaveURL(/\/tenants/);
	const fontLoaded = await page.evaluate(
		`(async () => {
			await document.fonts.ready;
			return [...document.fonts].some(
				(face) => face.family.includes("Noto Sans JP") && face.status === "loaded",
			);
		})()`,
	);
	expect(fontLoaded).toBe(true);
	expect(violations).toEqual([]);
	await context.close();

	// A clip page with a seeded video: the CSP must let the video load its data.
	test.setTimeout(900_000);
	const fixture = await createTenantWithOwner(browser, "Headers");
	const owner = fixture.ownerPage;
	const clipViolations: string[] = [];
	owner.on("console", (message) => {
		if (/Content Security Policy/i.test(message.text()))
			clipViolations.push(message.text());
	});
	await owner.goto(`${fixture.tenantBase}/source-media`);
	await owner.getByRole("button", { name: "素材を登録" }).first().click();
	await owner.locator("#source-media-name").fill("Headers recording");
	await owner.locator('input[name="file"]').setInputFiles(makeVideo());
	await owner.locator('input[name="rightsConfirmed"]').check();
	await owner.getByRole("button", { name: "登録", exact: true }).click();
	await owner.waitForURL(
		(url) => url.pathname === `${fixture.tenantBase}/source-media`,
		{ timeout: 600_000 },
	);
	// The queue transcribes the video; candidates are made only after 完了 shows.
	await expect(owner.getByText("完了", { exact: true }).first()).toBeVisible({
		timeout: 600_000,
	});
	await owner.getByRole("button", { name: "開く" }).first().click();
	await owner.getByRole("button", { name: "候補を作成" }).first().click();
	const video = owner.getByLabel("元の動画");
	await expect(video).toBeVisible({ timeout: 600_000 });
	// Playing (muted) is what brings a paused video to current data.
	await video.evaluate(async (element) => {
		const media = element as unknown as MediaElement;
		media.muted = true;
		await media.play().catch(() => undefined);
	});
	await expect
		.poll(
			() =>
				video.evaluate<number, unknown>(
					(element) => (element as unknown as MediaElement).readyState,
				),
			{
				timeout: 120_000,
			},
		)
		.toBeGreaterThanOrEqual(2);
	await shot(owner, "e2e-headers-clip-page");
	expect(clipViolations).toEqual([]);
});
