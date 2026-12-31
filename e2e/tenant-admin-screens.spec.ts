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
					organizationNames: ["Team A"],
					roleNames: ["Owner"],
				},
				{
					id: "u2",
					email: "user-2@example.com",
					name: "Example User 2",
					status: "suspended",
					organizationNames: ["Team A", "Team B"],
					roleNames: ["Editor"],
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
