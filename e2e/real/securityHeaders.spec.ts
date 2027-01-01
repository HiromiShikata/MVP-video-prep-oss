import { expect, test } from "@playwright/test";
import {
	SUPER_ADMIN,
	newBrowserContext,
	signIn,
} from "./support/realFlowSupport";

// Not run on this machine: this spec runs in the real-browser suite on CI, against the real worker.
test("pages and API send the security headers, and sign-in loads the font without a CSP violation", async ({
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
});
