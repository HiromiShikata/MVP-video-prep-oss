import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import {
	memberSession,
	mockApi,
	respondJson,
	superAdminSession,
} from "./support/apiMock";

const screenshotDirectory = process.env.SCREENSHOT_DIR ?? "";

test.use({ timezoneId: "Asia/Tokyo" });

const capture = async (
	page: import("@playwright/test").Page,
	name: string,
	projectName: string,
) => {
	if (screenshotDirectory === "") {
		return;
	}
	mkdirSync(screenshotDirectory, { recursive: true });
	await page.screenshot({
		path: join(screenshotDirectory, `${name}-${projectName}.png`),
		fullPage: true,
	});
};

test("login: labels, keyboard submit and a wrong password message", async ({
	page,
}, testInfo) => {
	await mockApi(page, {
		"GET /api/session": (route) =>
			respondJson(route, 401, { error: { code: "unauthenticated" } }),
		"POST /api/session": (route) =>
			respondJson(route, 401, { error: { code: "invalid_credentials" } }),
	});
	await page.goto("/login");
	await expect(page.getByLabel("メールアドレス")).toBeVisible();
	await page.getByLabel("メールアドレス").fill("member@example.com");
	await page.getByLabel("パスワード").fill("wrong-value");
	await page.getByLabel("パスワード").press("Enter");
	await expect(page.getByRole("alert")).toHaveText(
		"メールアドレスかパスワードが正しくありません。",
	);
	await expect(page.getByLabel("パスワード")).toHaveValue("wrong-value");
	await capture(page, "01-login-error", testInfo.project.name);
});

test("login: a successful sign-in lands on the tenant dashboard", async ({
	page,
}) => {
	await mockApi(page, {
		"GET /api/session": (route) =>
			respondJson(route, 401, { error: { code: "unauthenticated" } }),
		"POST /api/session": (route) => respondJson(route, 200, memberSession),
	});
	await page.goto("/login");
	await page.getByLabel("メールアドレス").fill("member@example.com");
	await page.getByLabel("パスワード").fill("correct-value");
	await page.getByRole("button", { name: "ログイン" }).click();
	await expect(page).toHaveURL(/\/tenants\/tenant-1$/);
});

test("tenants: the SuperAdmin sees the tenant list and the create action", async ({
	page,
}, testInfo) => {
	await mockApi(page, {
		"GET /api/session": (route) => respondJson(route, 200, superAdminSession),
		"GET /api/tenants": (route) =>
			respondJson(route, 200, {
				items: [
					{ id: "tenant-1", name: "Example Tenant", status: "active" },
					{ id: "tenant-2", name: "Example Tenant B", status: "suspended" },
				],
				total: 2,
			}),
	});
	await page.goto("/tenants");
	const list =
		testInfo.project.name === "mobile"
			? page.getByRole("list", { name: "テナント一覧" })
			: page.getByRole("table", { name: "テナント一覧" });
	await expect(list).toBeVisible();
	await expect(list.getByText("Example Tenant B")).toBeVisible();
	await expect(
		page.getByRole("link", {
			name: "テナント",
			exact: true,
			includeHidden: true,
		}),
	).toHaveAttribute("aria-current", "page");
	await expect(
		page.getByRole("button", { name: "テナントを作成" }),
	).toBeVisible();
	await capture(page, "02-tenants", testInfo.project.name);
});

test("tenants: an empty list shows the empty state", async ({ page }) => {
	await mockApi(page, {
		"GET /api/session": (route) => respondJson(route, 200, superAdminSession),
		"GET /api/tenants": (route) =>
			respondJson(route, 200, { items: [], total: 0 }),
	});
	await page.goto("/tenants");
	await expect(page.getByText("テナントはまだありません")).toBeVisible();
});

test("tenants: an expired session returns to the login screen", async ({
	page,
}) => {
	await mockApi(page, {
		"GET /api/session": (route) => respondJson(route, 200, superAdminSession),
		"GET /api/tenants": (route) =>
			respondJson(route, 401, { error: { code: "unauthenticated" } }),
	});
	await page.goto("/tenants");
	await expect(page).toHaveURL(/\/login$/);
});

test("tenant creation: review, create and show the one-time invitation link", async ({
	page,
}, testInfo) => {
	await mockApi(page, {
		"GET /api/session": (route) => respondJson(route, 200, superAdminSession),
		"POST /api/tenants": (route) =>
			respondJson(route, 201, {
				tenant: { id: "tenant-3", name: "Example Tenant C" },
				ownerInvitation: {
					acceptUrl:
						"https://stylecut.example/invitations/accept?token=example-token",
					expiresAt: "2027-01-10T00:00:00Z",
					email: "owner@example.com",
				},
			}),
	});
	await page.goto("/tenants/new");
	await page.getByLabel("名前").fill("Example Tenant C");
	await page.getByLabel("Owner のメールアドレス").fill("owner@example");
	await page.getByRole("button", { name: "確認へ進む" }).click();
	await capture(page, "03-tenants-new-input", testInfo.project.name);
	await expect(
		page.getByText("メールアドレスの形式が正しくありません。"),
	).toBeVisible();
	await page.getByLabel("Owner のメールアドレス").fill("owner@example.com");
	await page.getByRole("button", { name: "確認へ進む" }).click();
	await expect(page.getByText("作成の確認")).toBeVisible();
	await capture(page, "03-tenants-new-confirm", testInfo.project.name);
	await page.getByRole("button", { name: "テナントを作成" }).click();
	await expect(page.getByText("example-token")).toBeVisible();
	await expect(page.getByText("2027-01-10 09:00")).toBeVisible();
	await capture(page, "03-tenants-new-link", testInfo.project.name);
});

test("invitation: an expired link explains why and offers no form", async ({
	page,
}, testInfo) => {
	await mockApi(page, {
		"GET /api/session": (route) =>
			respondJson(route, 401, { error: { code: "unauthenticated" } }),
		"POST /api/invitation-lookups": (route) =>
			respondJson(route, 410, { error: { code: "invitation_expired" } }),
	});
	await page.goto("/invitations/accept?token=example-token");
	await expect(page.getByRole("alert")).toContainText("期限が切れています");
	await expect(page.getByLabel("名前")).toHaveCount(0);
	await capture(page, "19-invitation-expired", testInfo.project.name);
});

test("invitation: a valid link sets the password and opens the tenant", async ({
	page,
}, testInfo) => {
	await mockApi(page, {
		"GET /api/session": (route) =>
			respondJson(route, 401, { error: { code: "unauthenticated" } }),
		"POST /api/invitation-lookups": (route) =>
			respondJson(route, 200, {
				tenantName: "Example Tenant",
				email: "owner@example.com",
			}),
		"POST /api/invitation-acceptances": (route) =>
			respondJson(route, 201, memberSession),
	});
	await page.goto("/invitations/accept?token=example-token");
	await expect(page.getByText("Example Tenant")).toBeVisible();
	await page.getByLabel("名前").fill("Example Member");
	await page.locator("#invitation-password").fill("short");
	await page.getByLabel("パスワード（確認）").fill("short");
	await page.getByRole("button", { name: "登録" }).click();
	await expect(
		page.getByText("パスワードは 8 文字以上にしてください。"),
	).toBeVisible();
	await page.locator("#invitation-password").fill("long-enough-1");
	await page.getByLabel("パスワード（確認）").fill("long-enough-1");
	await capture(page, "19-invitation-form", testInfo.project.name);
	await page.getByRole("button", { name: "登録" }).click();
	await expect(page).toHaveURL(/\/tenants\/tenant-1$/);
});

test("profile: saving shows a status message", async ({ page }, testInfo) => {
	await mockApi(page, {
		"GET /api/session": (route) => respondJson(route, 200, memberSession),
		"PATCH /api/profile": (route) =>
			respondJson(route, 200, memberSession.user),
	});
	await page.goto("/profile");
	await expect(page.getByLabel("名前")).toHaveValue("Example Member");
	await page.getByRole("button", { name: "保存", exact: true }).click();
	await expect(
		page.getByRole("status").filter({ hasText: "保存しました。" }),
	).toBeVisible();
	await capture(page, "23-profile", testInfo.project.name);
});

test("navigation: a member sees only the sections the permissions allow", async ({
	page,
}, testInfo) => {
	const sessionWithoutMedia = {
		...memberSession,
		grantedPermissions: memberSession.grantedPermissions.filter(
			(granted) => granted.permissionCode !== "media",
		),
	};
	await mockApi(page, {
		"GET /api/session": (route) => respondJson(route, 200, sessionWithoutMedia),
	});
	await page.goto("/tenants/tenant-1");
	await expect(
		page
			.getByRole("button", { name: "メニューを開く" })
			.or(page.getByRole("navigation", { name: "主要メニュー" }))
			.first(),
	).toBeVisible();
	if (testInfo.project.name === "mobile") {
		await page.getByRole("button", { name: "メニューを開く" }).click();
	}
	const navigation = page.getByRole("navigation", { name: "主要メニュー" });
	await expect(
		navigation.getByRole("link", { name: "制作基準" }),
	).toBeVisible();
	await expect(
		navigation.getByRole("link", { name: "書き出し" }),
	).toBeVisible();
	await expect(navigation.getByRole("link", { name: "素材" })).toHaveCount(0);
	await expect(navigation.getByRole("link", { name: "テナント" })).toHaveCount(
		0,
	);
	await capture(page, "00-shell-member", testInfo.project.name);
});

test("keyboard: Tab moves focus from the email field to the password field", async ({
	page,
}) => {
	await mockApi(page, {
		"GET /api/session": (route) =>
			respondJson(route, 401, { error: { code: "unauthenticated" } }),
	});
	await page.goto("/login");
	await expect(page.getByLabel("メールアドレス")).toBeVisible();
	await page.getByLabel("メールアドレス").focus();
	await page.keyboard.press("Tab");
	await expect(page.getByLabel("パスワード")).toBeFocused();
});
