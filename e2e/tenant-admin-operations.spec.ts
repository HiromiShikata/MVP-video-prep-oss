import { expect, test, type Page, type Route } from "@playwright/test";
import { mockApi, respondJson } from "./support/apiMock";

const tenantId = "tenant-1";

const fullSession = {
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
	],
};

const viewOnlySession = {
	...fullSession,
	grantedPermissions: [
		{
			permissionCode: "user_invitation",
			operations: ["view"],
			visibleScope: "tenant",
		},
	],
};

const list = <T>(items: ReadonlyArray<T>) => ({ items, total: items.length });

/** The requests the operations send, captured so each test can assert what left the browser. */
type Sent = { method: string; path: string; body: unknown };

const recordingApi = (
	sent: Sent[],
	session: typeof fullSession = fullSession,
) => {
	const record =
		(method: string, path: string, respond: (route: Route) => unknown) =>
		async (route: Route) => {
			sent.push({
				method,
				path,
				body: route.request().postDataJSON() as unknown,
			});
			await respond(route);
		};
	return {
		"GET /api/session": (route: Route) => respondJson(route, 200, session),
		[`GET /api/tenants/${tenantId}/users`]: (route: Route) =>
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
						roleIds: ["r2"],
					},
				]),
			),
		[`GET /api/tenants/${tenantId}/organizations`]: (route: Route) =>
			respondJson(
				route,
				200,
				list([
					{ id: "o1", name: "Team A", status: "active", memberCount: 4 },
					{ id: "o2", name: "Team B", status: "active", memberCount: 1 },
				]),
			),
		[`GET /api/tenants/${tenantId}/roles`]: (route: Route) =>
			respondJson(
				route,
				200,
				list([
					{ id: "r1", name: "Owner", kind: "owner", memberCount: 1 },
					{ id: "r2", name: "Editor", kind: "custom", memberCount: 3 },
				]),
			),
		[`GET /api/tenants/${tenantId}/roles/r2`]: (route: Route) =>
			respondJson(route, 200, {
				role: { id: "r2", name: "Editor", kind: "custom", memberCount: 3 },
				permissions: [
					{
						permissionCode: "style_guide",
						operations: ["view", "create", "edit"],
						visibleScope: "organization",
					},
				],
				organizationIds: ["o1"],
			}),
		[`PATCH /api/tenants/${tenantId}/roles/r2`]: record(
			"PATCH",
			`/api/tenants/${tenantId}/roles/r2`,
			(route) => respondJson(route, 200, {}),
		),
		[`POST /api/tenants/${tenantId}/organizations`]: record(
			"POST",
			`/api/tenants/${tenantId}/organizations`,
			(route) => respondJson(route, 201, { id: "o3" }),
		),
		[`PATCH /api/tenants/${tenantId}/organizations/o1`]: record(
			"PATCH",
			`/api/tenants/${tenantId}/organizations/o1`,
			(route) => respondJson(route, 200, {}),
		),
		[`PATCH /api/tenants/${tenantId}/users/u1`]: record(
			"PATCH",
			`/api/tenants/${tenantId}/users/u1`,
			(route) => respondJson(route, 200, {}),
		),
		[`POST /api/tenants/${tenantId}/user-imports`]: record(
			"POST",
			`/api/tenants/${tenantId}/user-imports`,
			(route) => {
				const body = route.request().postDataJSON() as { dryRun: boolean };
				if (body.dryRun) {
					return respondJson(route, 200, { rowCount: 1 });
				}
				return respondJson(route, 201, {
					rowCount: 1,
					import: { registeredCount: 1 },
					invitations: [
						{
							id: "i9",
							email: "new@example.com",
							acceptUrl: "https://example.test/invitations/accept?token=t9",
						},
					],
				});
			},
		),
	};
};

/** Opens a main menu item, on the desktop sidebar or the phone menu. */
const openSection = async (page: Page, name: string) => {
	const openMenu = page.getByRole("button", { name: "メニューを開く" });
	const mainMenu = page.getByRole("navigation", { name: "主要メニュー" });
	// The shell is drawn only after the session loads and the first page redirects.
	// Wait for it, so that the check below does not read a loading screen as "no menu".
	await expect(openMenu.or(mainMenu).first()).toBeVisible();
	if (await openMenu.isVisible()) {
		await openMenu.click();
	}
	await mainMenu.getByRole("link", { name }).click();
	const closeMenu = page.getByRole("button", { name: "メニューを閉じる" });
	if (await closeMenu.isVisible()) {
		await closeMenu.click();
	}
};

const expectNoHorizontalOverflow = async (page: Page) => {
	const overflow = await page.evaluate(
		"document.documentElement.scrollWidth - document.documentElement.clientWidth",
	);
	expect(overflow, "the page must not scroll horizontally").toBeLessThanOrEqual(
		0,
	);
};

test("an administrator creates and renames an organization in a dialog", async ({
	page,
}) => {
	const sent: Sent[] = [];
	await mockApi(page, recordingApi(sent));
	await page.goto("/");
	await openSection(page, "ユーザーと組織");
	await page.getByRole("button", { name: "組織を見る" }).click();
	await expect(page.getByRole("heading", { name: "組織" })).toBeVisible();

	await page.getByRole("button", { name: "組織を作る" }).click();
	const createDialog = page.getByRole("dialog");
	await expect(
		createDialog.getByRole("heading", { name: "組織を作成" }),
	).toBeVisible();
	await createDialog.getByLabel("組織の名前").fill("Team C");
	await createDialog.getByRole("button", { name: "作成する" }).click();
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await expectNoHorizontalOverflow(page);

	await page.getByRole("button", { name: "名前を変える" }).first().click();
	const renameDialog = page.getByRole("dialog");
	await expect(
		renameDialog.getByRole("heading", { name: "組織の名前を変更" }),
	).toBeVisible();
	await renameDialog.getByLabel("組織の名前").fill("Team A2");
	await renameDialog.getByRole("button", { name: "変更する" }).click();
	await expect(page.getByRole("dialog")).toHaveCount(0);

	expect(sent).toEqual([
		{
			method: "POST",
			path: `/api/tenants/${tenantId}/organizations`,
			body: { name: "Team C" },
		},
		{
			method: "PATCH",
			path: `/api/tenants/${tenantId}/organizations/o1`,
			body: { name: "Team A2" },
		},
	]);
});

test("an administrator changes a user's organizations and roles in a dialog", async ({
	page,
}) => {
	const sent: Sent[] = [];
	await mockApi(page, recordingApi(sent));
	await page.goto("/");
	await openSection(page, "ユーザーと組織");

	await page.getByRole("button", { name: "変更", exact: true }).first().click();
	const dialog = page.getByRole("dialog");
	await expect(
		dialog.getByRole("heading", { name: "ユーザーの組織とロールを変更" }),
	).toBeVisible();
	await dialog.getByRole("checkbox", { name: "Team B" }).check();
	await dialog.getByRole("button", { name: "保存", exact: true }).click();
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await expectNoHorizontalOverflow(page);

	expect(sent).toEqual([
		{
			method: "PATCH",
			path: `/api/tenants/${tenantId}/users/u1`,
			body: { organizationIds: ["o1", "o2"], roleIds: ["r2"] },
		},
	]);
});

test("an administrator sees each invitation link once after a user import", async ({
	page,
}) => {
	const sent: Sent[] = [];
	await mockApi(page, recordingApi(sent));
	await page.goto("/");
	await openSection(page, "ユーザーと組織");
	await page.getByRole("button", { name: "CSV をインポート" }).click();

	await page.getByLabel("ロール", { exact: true }).selectOption("r2");
	await page.locator('input[type="file"]').setInputFiles({
		name: "members.csv",
		mimeType: "text/csv",
		buffer: Buffer.from(
			"email,name,organizationName\nnew@example.com,New User,Team A\n",
		),
	});
	await page.getByRole("button", { name: "検証", exact: true }).click();
	await expect(page.getByText("1 行を検証しました。")).toBeVisible();
	await page.getByRole("button", { name: "取り込む", exact: true }).click();

	await expect(page.getByText("1 行を登録しました。")).toBeVisible();
	await expect(
		page.getByText("招待リンクは今だけ表示されます。"),
	).toBeVisible();
	await expect(
		page.getByRole("button", { name: "new@example.com の招待リンクをコピー" }),
	).toBeVisible();
	await expect(
		page.getByText("https://example.test/invitations/accept?token=t9"),
	).toBeVisible();
	await expectNoHorizontalOverflow(page);
	expect(sent.map((request) => request.body)).toEqual([
		{ kind: "users", csv: expect.any(String), roleId: "r2", dryRun: true },
		{ kind: "users", csv: expect.any(String), roleId: "r2", dryRun: false },
	]);
});

test("a member who may only view the users does not see the operations", async ({
	page,
}) => {
	await mockApi(page, recordingApi([], viewOnlySession));
	await page.goto("/");
	await openSection(page, "ユーザーと組織");
	await expect(
		page.getByRole("button", { name: "変更", exact: true }),
	).toHaveCount(0);
	await expect(page.getByRole("button", { name: "組織を見る" })).toHaveCount(1);
	await page.getByRole("button", { name: "組織を見る" }).click();
	await expect(page.getByRole("heading", { name: "組織" })).toBeVisible();
	await expect(page.getByRole("button", { name: "組織を作る" })).toHaveCount(0);
	await expect(page.getByRole("button", { name: "名前を変える" })).toHaveCount(
		0,
	);
});

test("an administrator chooses the organizations of a designated-organization role", async ({
	page,
}) => {
	const sent: Sent[] = [];
	await mockApi(page, recordingApi(sent));
	await page.goto("/");
	await openSection(page, "ロールと権限");
	await page.getByRole("button", { name: "詳細" }).last().click();
	await expect(page.getByRole("heading", { name: "Editor" })).toBeVisible();

	const picker = page.getByRole("group", { name: "見られる組織" });
	await expect(picker.getByRole("checkbox", { name: "Team A" })).toBeChecked();
	await picker.getByRole("checkbox", { name: "Team B" }).check();
	await page.getByRole("button", { name: "保存", exact: true }).click();
	await expect.poll(() => sent.length).toBeGreaterThan(0);
	await expectNoHorizontalOverflow(page);

	expect(sent).toEqual([
		{
			method: "PATCH",
			path: `/api/tenants/${tenantId}/roles/r2`,
			body: expect.objectContaining({ organizationIds: ["o1", "o2"] }),
		},
	]);
});
