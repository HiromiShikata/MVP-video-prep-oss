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

test.describe("the sidebar on a phone", () => {
	test.use({ viewport: { width: 390, height: 844 } });

	test("a tapped menu link closes the sidebar and returns focus to the menu button", async ({
		page,
	}) => {
		await page.goto("/");
		await page.getByRole("button", { name: "メニューを開く" }).click();
		const sidebar = page.getByRole("navigation", { name: "主要メニュー" });
		const exportLink = sidebar.getByRole("link", { name: "書き出し" });
		await exportLink.click();
		await expect(page).toHaveURL(/\/exports$/);
		await expect(sidebar).toBeHidden();
		await expect(page.getByRole("main")).toBeVisible();
		await expect(
			page.getByRole("button", { name: "メニューを開く" }),
		).toHaveAttribute("aria-expanded", "false");
		await expect(
			page.getByRole("button", { name: "メニューを開く" }),
		).toBeFocused();
	});
});
