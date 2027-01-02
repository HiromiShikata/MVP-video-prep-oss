import type { Page } from "playwright";

const DESKTOP_SIDEBAR_MIN_WIDTH = 1024;

export const sectionOpener = (page: Page) => async (label: string) => {
	const showMenu =
		(page.viewportSize()?.width ?? 0) < DESKTOP_SIDEBAR_MIN_WIDTH
			? () => page.getByRole("button", { name: "メニューを開く" }).click()
			: async () => {};
	await showMenu();
	await page
		.getByRole("navigation", { name: "主要メニュー" })
		.getByRole("link", { name: label, exact: true })
		.click();
};

export const openProfile = async (page: Page) => {
	const userMenu = page.locator("header summary");
	await userMenu.click();
	await page.getByRole("link", { name: "プロフィール" }).click();
	await userMenu.click();
};

export const rowWith = (page: Page, text: string) =>
	page
		.getByRole("row")
		.or(page.getByRole("listitem"))
		.filter({ has: page.getByText(text, { exact: true }) });

export const press = (page: Page, name: string) =>
	page.getByRole("button", { name, exact: true }).first().click();

export const pressInRow = (page: Page, text: string, name: string) =>
	rowWith(page, text).getByRole("button", { name, exact: true }).click();

export const openTab = (page: Page, name: string) =>
	page.getByRole("tab", { name, exact: true }).click();

export const openBreadcrumb = (page: Page, name: string) =>
	page
		.getByRole("navigation", { name: "パンくず" })
		.getByRole("link", { name, exact: true })
		.click();

export const afterSave = async (page: Page, action: () => Promise<unknown>) => {
	const saved = page.waitForResponse(
		(r) => r.request().method() !== "GET" && r.url().includes("/api/"),
	);
	await action();
	await saved;
};

export const awaitScreen = async (page: Page, heading: string) => {
	await page
		.getByRole("heading", { level: 1, name: heading, exact: true })
		.waitFor();
	await page.getByText("読み込み中です").first().waitFor({ state: "hidden" });
};
