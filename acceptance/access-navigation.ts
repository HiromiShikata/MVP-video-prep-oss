import type { Browser, Page } from "playwright";
import { BASE, PWD, sleep, uiLogin } from "./scene-support";

const invitationToken = (text: string) => {
	const token = /token=([^\s&"<]+)/.exec(text)?.[1];
	return decodeURIComponent(token ?? "");
};

const tenantIdOfDashboard = /\/tenants\/([^/]+)$/;

export const openScreen = async (browser: Browser) => {
	const context = await browser.newContext({
		viewport: { width: 1280, height: 900 },
	});
	return { context, page: await context.newPage() };
};

export const openMainMenu = async (page: Page, name: string) => {
	await page
		.getByRole("navigation", { name: "主要メニュー" })
		.getByRole("link", { name, exact: true })
		.click();
	await page.waitForLoadState("networkidle");
};

export const logout = async (page: Page) => {
	await page.locator("header details summary").click();
	await page.getByRole("link", { name: "ログアウト" }).click();
	await page.waitForURL((url) => url.pathname === "/login");
};

export const signInOnLoginScreen = async (page: Page, email: string) => {
	await page.getByLabel("メールアドレス").fill(email);
	await page.getByLabel("パスワード").fill(PWD);
	await page.getByRole("button", { name: "ログイン" }).click();
	await page.waitForURL((url) => url.pathname !== "/login");
	await page.waitForLoadState("networkidle");
};

export const goBackTo = async (page: Page, path: string) => {
	await page.goBack();
	await page.waitForURL((url) => url.pathname === path);
	await page.waitForLoadState("networkidle");
	await sleep(1500);
};

export const openInvitationLink = async (page: Page, token: string) => {
	await page.goto(`${BASE}/invitations/accept?token=${token}`, {
		waitUntil: "networkidle",
	});
};

export const fillInvitationAcceptForm = async (page: Page, name: string) => {
	await page.getByLabel("名前").fill(name);
	const passwords = page.locator(
		"#invitation-accept-form input[type=password]",
	);
	await passwords.nth(0).fill(PWD);
	await passwords.nth(1).fill(PWD);
	await page
		.locator(
			'button[form="invitation-accept-form"], form#invitation-accept-form button[type=submit]',
		)
		.first()
		.click();
};

export const acceptInvitation = async (
	browser: Browser,
	token: string,
	name: string,
) => {
	const { context, page } = await openScreen(browser);
	await openInvitationLink(page, token);
	await fillInvitationAcceptForm(page, name);
	await page.waitForURL(tenantIdOfDashboard);
	const tenantId = tenantIdOfDashboard.exec(page.url())?.[1] ?? "";
	await context.close();
	return tenantId;
};

export const createTenant = async (
	page: Page,
	name: string,
	ownerEmail: string,
) => {
	await openMainMenu(page, "テナント");
	await page.getByRole("button", { name: /テナントを作成/ }).click();
	await page.getByLabel("名前").fill(name);
	await page.getByLabel("Owner のメールアドレス").fill(ownerEmail);
	await page.getByRole("button", { name: "確認へ進む" }).click();
	await page.getByRole("button", { name: "テナントを作成" }).click();
	const inviteLink = page.locator("dd").filter({ hasText: "token=" });
	return invitationToken(await inviteLink.innerText());
};

export const createRole = async (
	page: Page,
	name: string,
	permissions: ReadonlyArray<{
		label: string;
		operations: ReadonlyArray<string>;
	}>,
) => {
	await openMainMenu(page, "ロールと権限");
	await page.getByRole("button", { name: "+ ロールを作成" }).click();
	const dialog = page.getByRole("dialog");
	await dialog.getByLabel("名前").fill(name);
	await dialog.getByRole("button", { name: "作成", exact: true }).click();
	await page.waitForURL(/\/roles\/[^/]+$/);
	for (const permission of permissions) {
		const row = page
			.getByRole("row")
			.filter({ has: page.getByText(permission.label, { exact: true }) });
		for (const operation of permission.operations) {
			await row.getByRole("checkbox", { name: operation, exact: true }).check();
		}
		await page
			.getByRole("combobox", { name: `${permission.label}の見られる範囲` })
			.selectOption("tenant");
	}
	await Promise.all([
		page.waitForResponse(
			(response) =>
				response.url().includes("/roles/") &&
				response.request().method() !== "GET" &&
				response.ok(),
		),
		page.getByRole("button", { name: "保存", exact: true }).click(),
	]);
};

export const createInvitation = async (
	page: Page,
	email: string,
	roleName: string,
) => {
	await openMainMenu(page, "ユーザーと組織");
	await page.getByRole("button", { name: "招待を作成" }).click();
	await page.waitForURL(/\/invitations$/);
	await page.waitForLoadState("networkidle");
	await page.getByRole("button", { name: "招待を作成" }).click();
	const createDialog = page.getByRole("dialog", { name: "招待を作成" });
	await createDialog.getByLabel("メールアドレス").fill(email);
	await createDialog.getByLabel("ロール").selectOption({ label: roleName });
	await createDialog.getByRole("button", { name: "招待リンクを作成" }).click();
	const linkDialog = page.getByRole("dialog", { name: "招待リンク" });
	const token = invitationToken(
		await linkDialog.getByText("token=").innerText(),
	);
	await linkDialog.getByRole("button", { name: "閉じる" }).click();
	return token;
};

export const signInAs = async (browser: Browser, email: string) => {
	const screen = await openScreen(browser);
	await uiLogin(screen.page, email, PWD);
	return screen;
};
