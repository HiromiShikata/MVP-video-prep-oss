import { expect, test } from "@playwright/test";
import { memberSession, mockApi, respondJson } from "./support/apiMock";

const tenantPath = "/api/tenants/tenant-1";
const failedMedia = {
	id: "media-failed",
	tenantId: "tenant-1",
	name: "失敗した録画",
	fileKey: "source/media-failed",
	durationSeconds: 60,
	processingState: {
		kind: "failed",
		reason: "AI service failed. Run it again.",
		reasonCode: "service_failed",
	},
	rightsConfirmedAt: "2026-12-30T09:00:00Z",
	registeredByTenantUserId: "user-member",
	registeredAt: "2026-12-30T09:00:00Z",
	retentionExpiresAt: "2027-01-29T09:00:00Z",
};

const dashboard = {
	proposedClipCandidateCount: 0,
	fixCheckCount: 0,
	failedSourceMediaCount: 1,
	failedExportCount: 0,
};

test("source media failure can be rerun by a permitted member", async ({
	page,
}) => {
	let transcriptPost = false;
	await mockApi(page, {
		"GET /api/session": (route) =>
			respondJson(route, 200, {
				...memberSession,
				grantedPermissions: [
					{ permissionCode: "media", operations: ["view", "register"] },
				],
			}),
		"GET /api/tenants/tenant-1/dashboard": (route) =>
			respondJson(route, 200, dashboard),
		[`GET ${tenantPath}/source-media`]: (route) =>
			respondJson(route, 200, { items: [failedMedia], total: 1 }),
		[`POST ${tenantPath}/source-media/media-failed/transcript`]: (route) => {
			transcriptPost = true;
			return respondJson(route, 202, { processingState: { kind: "waiting" } });
		},
	});
	await page.goto("/tenants/tenant-1");
	await page.getByRole("link", { name: /素材/ }).first().click();
	const row = page
		.locator("tr:visible, li:visible")
		.filter({ hasText: failedMedia.name })
		.first();
	await expect(row).toContainText(
		"AI サービスで処理に失敗しました。再実行できます。",
	);
	await row.getByRole("button", { name: "再実行" }).click();
	await expect.poll(() => transcriptPost).toBe(true);
});

test("source media failure hides rerun from a member without register permission", async ({
	page,
}) => {
	await mockApi(page, {
		"GET /api/session": (route) => respondJson(route, 200, memberSession),
		"GET /api/tenants/tenant-1/dashboard": (route) =>
			respondJson(route, 200, dashboard),
		[`GET ${tenantPath}/source-media`]: (route) =>
			respondJson(route, 200, { items: [failedMedia], total: 1 }),
	});
	await page.goto("/tenants/tenant-1");
	await page.getByRole("link", { name: /素材/ }).first().click();
	await expect(page.getByRole("button", { name: "再実行" })).toHaveCount(0);
});
