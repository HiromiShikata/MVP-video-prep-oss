import { expect, test } from "@playwright/test";
import { memberSession, mockApi, respondJson } from "./support/apiMock";

test.beforeEach(async ({ page }) => {
	await mockApi(page, {
		"GET /api/session": (route) => respondJson(route, 200, memberSession),
	});
});

test("the app shell shows the product name and the dashboard heading", async ({
	page,
}) => {
	await page.goto("/");
	await expect(page.getByText("StyleCut", { exact: true })).toBeVisible();
	await expect(
		page.getByRole("heading", { name: "ダッシュボード" }),
	).toBeVisible();
});

test("the menu button opens the sidebar on a narrow screen", async ({
	page,
	viewport,
}) => {
	test.skip(viewport?.width !== 390, "only checked at the 390px mobile width");
	await page.goto("/");
	const menuButton = page.getByRole("button", { name: "メニューを開く" });
	await expect(menuButton).toBeVisible();
	await menuButton.click();
	await expect(
		page.getByRole("button", { name: "メニューを閉じる" }),
	).toBeVisible();
	await expect(
		page.getByRole("navigation", { name: "主要メニュー" }),
	).toBeVisible();
	const mainBox = await page.getByRole("main").boundingBox();
	expect(mainBox?.width ?? 0).toBeGreaterThan(300);
});
