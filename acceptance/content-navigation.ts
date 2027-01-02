import type { Browser, Page } from "playwright";
import { BASE, FIXTURE, PWD, SA, uiLogin } from "./scene-support";

export const pathOf = (page: Page) => new URL(page.url()).pathname;

export const headingText = async (page: Page) =>
	(await page.getByRole("heading", { level: 1 }).textContent()) ?? "";

export const newPage = async (browser: Browser) => {
	const context = await browser.newContext({
		viewport: { width: 1280, height: 900 },
	});
	return context.newPage();
};

export const openSection = async (page: Page, name: string) => {
	await page.getByRole("link", { name, exact: true }).first().click();
	await page.waitForLoadState("networkidle");
};

export const reloadScreen = async (page: Page) => {
	await page.reload({ waitUntil: "networkidle" });
	await page.getByRole("heading", { level: 1 }).waitFor();
};

export const createTenantWithOwner = async (
	browser: Browser,
	tenant: { name: string; ownerName: string; ownerEmail: string },
) => {
	const admin = await newPage(browser);
	await uiLogin(admin, SA.email, SA.password);
	await admin.getByRole("button", { name: /テナントを作成/ }).click();
	await admin.getByLabel("名前").fill(tenant.name);
	await admin.getByLabel("Owner のメールアドレス").fill(tenant.ownerEmail);
	await admin.getByLabel("素材の保存期間（日）").fill("90");
	await admin.getByRole("button", { name: "確認へ進む" }).click();
	await admin.getByRole("button", { name: "テナントを作成" }).click();
	const invitation = await admin
		.locator("dd")
		.filter({ hasText: "/invitations/accept?token=" })
		.first()
		.innerText();
	await admin.context().close();

	const owner = await newPage(browser);
	await owner.goto(new URL(invitation.trim(), BASE).toString(), {
		waitUntil: "networkidle",
	});
	await owner.getByLabel("名前").fill(tenant.ownerName);
	await owner.locator("#invitation-password").fill(PWD);
	await owner.getByLabel("パスワード（確認）").fill(PWD);
	await owner.getByRole("button", { name: "登録" }).click();
	await owner.waitForURL((url) => /^\/tenants\/[^/]+$/.test(url.pathname));
	return { owner, tenantPath: pathOf(owner) };
};

export const openStyleGuide = async (page: Page, name: string) => {
	await openSection(page, "制作基準");
	await page
		.getByRole("row")
		.filter({ has: page.getByRole("cell", { name, exact: true }) })
		.getByRole("button", { name: "開く" })
		.click();
	await page.getByRole("heading", { level: 1, name }).waitFor();
	await page.waitForLoadState("networkidle");
};

export const createStyleGuideWithRules = async (page: Page, name: string) => {
	await openSection(page, "制作基準");
	await page.getByRole("button", { name: "制作基準を作成" }).first().click();
	await page.getByLabel("名前").fill(name);
	await page.getByRole("button", { name: "作成", exact: true }).click();
	await page.getByRole("heading", { level: 1, name }).waitFor();
	const guidePath = pathOf(page);
	await page.getByRole("button", { name: "編集", exact: true }).click();
	await page.locator("#style-rule-duration").fill("00:00:30");
	await page.locator("#style-rule-chars").fill("20");
	await page.getByLabel("テロップの位置").selectOption({ label: "下" });
	await page.getByLabel("状態").selectOption({ label: "確定" });
	await page.getByRole("button", { name: "保存", exact: true }).click();
	await page.waitForURL((url) => url.pathname === guidePath);
	await page.waitForLoadState("networkidle");
	return guidePath;
};

export const openSourceMediaRegistration = async (page: Page) => {
	await openSection(page, "素材");
	await page.getByRole("button", { name: "素材を登録" }).first().click();
	await page.locator('input[name="rightsConfirmed"]').waitFor();
};

export const registerSourceMedia = async (page: Page, name: string) => {
	await openSourceMediaRegistration(page);
	await page.locator("#source-media-name").fill(name);
	await page.locator('input[name="file"]').setInputFiles(FIXTURE);
	await page.locator('input[name="rightsConfirmed"]').check();
	await page.getByRole("button", { name: "登録", exact: true }).click();
	await page.waitForURL((url) => url.pathname.endsWith("/source-media"));
	await page.getByRole("cell", { name, exact: true }).waitFor();
};

export const openClipCandidates = async (page: Page, mediaName: string) => {
	await openSection(page, "素材");
	await page
		.getByRole("row")
		.filter({
			has: page.getByRole("cell", { name: mediaName, exact: true }),
		})
		.getByRole("button", { name: "開く" })
		.click();
	await page.getByRole("table", { name: "切り抜き候補の一覧" }).waitFor();
	await page.waitForLoadState("networkidle");
};

export const clipCandidateRow = (page: Page, title: string) =>
	page
		.getByRole("table", { name: "切り抜き候補の一覧" })
		.getByRole("row")
		.filter({ hasText: title });

export const createClipCandidates = async (
	page: Page,
	mediaName: string,
	expectedTitle: string,
) => {
	await openClipCandidates(page, mediaName);
	await page.getByRole("button", { name: "候補を作成" }).first().click();
	await clipCandidateRow(page, expectedTitle).waitFor();
	await page.waitForLoadState("networkidle");
};

export const openClipChecks = async (
	page: Page,
	mediaName: string,
	title: string,
) => {
	await openClipCandidates(page, mediaName);
	await page.getByRole("tab", { name: "採用" }).click();
	await clipCandidateRow(page, title)
		.getByRole("button", { name: "照合", exact: true })
		.click();
	await page.getByRole("button", { name: "照合を開始" }).waitFor();
	await page.waitForLoadState("networkidle");
};

export const clipCheckRows = (page: Page) =>
	page.getByRole("table", { name: "基準との照合の結果" }).getByRole("row");

export const adoptSubtitleAndCheckClip = async (
	page: Page,
	mediaName: string,
	title: string,
) => {
	await openClipCandidates(page, mediaName);
	await clipCandidateRow(page, title)
		.getByRole("button", { name: "採用", exact: true })
		.click();
	await page.getByRole("tab", { name: "採用" }).click();
	await clipCandidateRow(page, title)
		.getByRole("button", { name: "字幕", exact: true })
		.click();
	await page.getByRole("button", { name: "下書きを作成" }).click();
	await page.getByRole("button", { name: "保存", exact: true }).click();
	await page.waitForLoadState("networkidle");
	await openClipChecks(page, mediaName, title);
	await page.getByRole("button", { name: "照合を開始" }).click();
	await clipCheckRows(page).nth(1).waitFor();
};
