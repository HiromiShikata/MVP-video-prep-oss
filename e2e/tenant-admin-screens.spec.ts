import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { mockApi, respondJson } from "./support/apiMock";

const screenshotDirectory = process.env.SCREENSHOT_DIR ?? "";
const tenantId = "tenant-1";

const session = {
	user: {
		id: "user-admin",
		name: "Example Admin",
		email: "admin@example.com",
		displayLanguage: "ja",
		accountKind: "member",
	},
	tenant: { id: tenantId, name: "Example Tenant" },
	grantedPermissions: [
		{
			permissionCode: "user_invitation",
			operations: ["view", "import", "invite", "suspend"],
			visibleScope: "tenant",
		},
		{
			permissionCode: "role_permission",
			operations: ["view", "create", "edit", "delete"],
			visibleScope: "tenant",
		},
		{
			permissionCode: "tenant_setting",
			operations: ["view", "edit"],
			visibleScope: "tenant",
		},
	],
};

const list = <T>(items: ReadonlyArray<T>) => ({ items, total: items.length });

const tenantApi = {
	"GET /api/session": (route: import("@playwright/test").Route) =>
		respondJson(route, 200, session),
	[`GET /api/tenants/${tenantId}/users`]: (
		route: import("@playwright/test").Route,
	) =>
		respondJson(
			route,
			200,
			list([
				{
					id: "u1",
					email: "user-1@example.com",
					name: "Example User 1",
					status: "active",
					organizationIds: ["o1"],
					roleIds: ["r1"],
				},
				{
					id: "u2",
					email: "user-2@example.com",
					name: "Example User 2",
					status: "suspended",
					organizationIds: ["o1", "o2"],
					roleIds: ["r2"],
				},
			]),
		),
	[`GET /api/tenants/${tenantId}/organizations`]: (
		route: import("@playwright/test").Route,
	) =>
		respondJson(
			route,
			200,
			list([
				{ id: "o1", name: "Team A", status: "active", memberCount: 4 },
				{ id: "o2", name: "Team B", status: "suspended", memberCount: 0 },
			]),
		),
	[`GET /api/tenants/${tenantId}/invitations`]: (
		route: import("@playwright/test").Route,
	) =>
		respondJson(
			route,
			200,
			list([
				{
					id: "i1",
					email: "invitee-1@example.com",
					expiresAt: "2027-01-07T00:00:00.000Z",
					cancelledAt: null,
					usedAt: null,
					roleId: "r2",
					organizationIds: ["o1"],
					state: "valid",
				},
				{
					id: "i2",
					email: "invitee-2@example.com",
					expiresAt: "2026-12-01T00:00:00.000Z",
					cancelledAt: null,
					usedAt: null,
					roleId: "r2",
					organizationIds: [],
					state: "expired",
				},
			]),
		),
	[`GET /api/tenants/${tenantId}/roles`]: (
		route: import("@playwright/test").Route,
	) =>
		respondJson(
			route,
			200,
			list([
				{ id: "r1", name: "Owner", kind: "owner", memberCount: 1 },
				{ id: "r2", name: "Editor", kind: "custom", memberCount: 3 },
			]),
		),
	[`GET /api/tenants/${tenantId}/roles/r2`]: (
		route: import("@playwright/test").Route,
	) =>
		respondJson(route, 200, {
			role: { id: "r2", name: "Editor", kind: "custom", memberCount: 3 },
			permissions: [
				{
					permissionCode: "style_guide",
					operations: ["view", "create", "edit"],
					visibleScope: "organization",
				},
				{
					permissionCode: "export",
					operations: ["view", "execute"],
					visibleScope: "tenant",
				},
			],
			organizationIds: ["o1"],
		}),
	[`GET /api/tenants/${tenantId}`]: (route: import("@playwright/test").Route) =>
		respondJson(route, 200, {
			tenant: {
				id: tenantId,
				name: "Example Tenant",
				status: "active",
				sourceMediaRetentionDays: 30,
				createdAt: "2026-01-01T00:00:00.000Z",
			},
		}),
} satisfies Record<
	string,
	(route: import("@playwright/test").Route) => unknown
>;

const capture = async (page: Page, name: string, projectName: string) => {
	if (screenshotDirectory === "") {
		return;
	}
	mkdirSync(screenshotDirectory, { recursive: true });
	await page.screenshot({
		path: join(screenshotDirectory, `${name}-${projectName}.png`),
		fullPage: true,
	});
};

const screens: ReadonlyArray<{ name: string; path: string; text: string }> = [
	{
		name: "15-users",
		path: `/tenants/${tenantId}/users`,
		text: "Example User 1",
	},
	{
		name: "16-user-imports",
		path: `/tenants/${tenantId}/users/imports/new`,
		text: "ひな形をダウンロード",
	},
	{
		name: "17-organizations",
		path: `/tenants/${tenantId}/organizations`,
		text: "Team A",
	},
	{
		name: "18-invitations",
		path: `/tenants/${tenantId}/invitations`,
		text: "期限切れ",
	},
	{ name: "20-roles", path: `/tenants/${tenantId}/roles`, text: "Editor" },
	{
		name: "21-role-detail",
		path: `/tenants/${tenantId}/roles/r2`,
		text: "Editor",
	},
	{
		name: "22-settings",
		path: `/tenants/${tenantId}/settings`,
		text: "テナント名",
	},
];

for (const screen of screens) {
	test(`${screen.name} renders its content without horizontal overflow`, async ({
		page,
	}, testInfo) => {
		await mockApi(page, tenantApi);
		await page.goto(screen.path);
		await expect(page.locator("h1").first()).toBeVisible();
		await expect(page.locator("body")).toContainText(screen.text);
		const overflow = await page.evaluate(
			"document.documentElement.scrollWidth - document.documentElement.clientWidth",
		);
		expect(
			overflow,
			"the page must not scroll horizontally",
		).toBeLessThanOrEqual(0);
		await capture(page, screen.name, testInfo.project.name);
	});
}

test("tenant administration navigation keeps parent selection and invited email", async ({
	page,
	viewport,
}) => {
	test.skip(
		viewport?.width === 390,
		"the navigation assertions use the desktop sidebar",
	);
	await mockApi(page, tenantApi);
	await page.goto("/");
	await expect(
		page
			.getByRole("button", { name: "メニューを開く" })
			.or(page.getByRole("navigation", { name: "主要メニュー" }))
			.first(),
	).toBeVisible();
	const openMenu = page.getByRole("button", { name: "メニューを開く" });
	if (await openMenu.isVisible()) {
		await openMenu.click();
	}
	const sidebar = page.getByRole("navigation", { name: "主要メニュー" });
	await sidebar.getByRole("link", { name: "ユーザーと組織" }).click();
	await expect(
		sidebar.getByRole("link", { name: "ユーザーと組織" }),
	).toHaveAttribute("aria-current", "page");
	if (
		await page.getByRole("button", { name: "メニューを閉じる" }).isVisible()
	) {
		await page.getByRole("button", { name: "メニューを閉じる" }).click();
	}
	await page.getByRole("button", { name: "CSV をインポート" }).click();
	await expect(
		page.getByRole("heading", { name: "ユーザーと組織の取り込み" }),
	).toBeVisible();
	if (await page.getByRole("button", { name: "メニューを開く" }).isVisible()) {
		await page.getByRole("button", { name: "メニューを開く" }).click();
	}
	await expect(
		sidebar.getByRole("link", { name: "ユーザーと組織" }),
	).toHaveAttribute("aria-current", "page");
	await sidebar.getByRole("link", { name: "ユーザーと組織" }).click();
	await page.getByRole("button", { name: "招待を作成" }).click();
	await expect(page.getByRole("heading", { name: "招待" })).toBeVisible();
	await expect(
		page
			.locator("td:visible, li:visible")
			.filter({ hasText: "invitee-1@example.com" }),
	).toBeVisible();
});

test("role detail displays saved operations and visible scope", async ({
	page,
	viewport,
}) => {
	test.skip(
		viewport?.width === 390,
		"the navigation assertions use the desktop sidebar",
	);
	await mockApi(page, tenantApi);
	await page.goto("/");
	await expect(
		page
			.getByRole("button", { name: "メニューを開く" })
			.or(page.getByRole("navigation", { name: "主要メニュー" }))
			.first(),
	).toBeVisible();
	const openMenu = page.getByRole("button", { name: "メニューを開く" });
	if (await openMenu.isVisible()) {
		await openMenu.click();
	}
	const sidebar = page.getByRole("navigation", { name: "主要メニュー" });
	await sidebar.getByRole("link", { name: "ロールと権限" }).click();
	if (
		await page.getByRole("button", { name: "メニューを閉じる" }).isVisible()
	) {
		await page.getByRole("button", { name: "メニューを閉じる" }).click();
	}
	await expect(
		page.locator("td:visible, dd:visible").filter({ hasText: "3 人" }),
	).toBeVisible();
	await page.getByRole("button", { name: "詳細" }).last().click();
	await expect(page.getByRole("heading", { name: "Editor" })).toBeVisible();
	await expect(
		page.locator('[aria-label="制作基準の見られる範囲"]:visible'),
	).toHaveValue("organization");
	await expect(page.getByLabel("閲覧", { exact: true }).first()).toBeChecked();
	await expect(page.getByLabel("作成", { exact: true }).first()).toBeChecked();
});
