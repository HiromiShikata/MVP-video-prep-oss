import { expect, test } from "@playwright/test";
import {
	createTenantWithOwner,
	shot,
	signIn,
	newBrowserContext,
} from "./support/realFlowSupport";

test.describe.configure({ mode: "serial" });

test("SuperAdmin creates a tenant and the Owner accepts the invitation", async ({
	browser,
}) => {
	test.setTimeout(300_000);
	const fixture = await createTenantWithOwner(browser, "Invitation");
	await expect(
		fixture.ownerPage.getByRole("heading", { level: 1 }).first(),
	).toBeVisible();
	await shot(fixture.ownerPage, "e2e-owner-dashboard");
	await fixture.ownerContext.close();

	const context = await newBrowserContext(browser);
	const page = await context.newPage();
	await signIn(page, fixture.ownerEmail, fixture.ownerPassword);
	await expect(page).toHaveURL(/\/tenants/);
	await context.close();
});
