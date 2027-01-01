import { expect, test } from "@playwright/test";
import {
	createTenantWithOwner,
	newBrowserContext,
	uniqueSuffix,
} from "./support/realFlowSupport";

test.describe.configure({ mode: "serial" });

test("a new tenant shows its empty states, and a member without the permission is denied", async ({
	browser,
}) => {
	test.setTimeout(300_000);
	const fixture = await createTenantWithOwner(browser, "Empty");
	const owner = fixture.ownerPage;
	const suffix = uniqueSuffix();
	const viewerEmail = `viewer-${suffix}@example.com`;
	const viewerPassword = `e2e-viewer-${suffix}-pass`;

	// Empty states of a tenant with nothing in it yet.
	await owner.goto(`${fixture.tenantBase}/style-guides`);
	await expect(owner.getByText("制作基準はまだありません")).toBeVisible();
	await owner.goto(`${fixture.tenantBase}/source-media`);
	await expect(owner.getByText("素材はまだありません")).toBeVisible();
	await owner.goto(`${fixture.tenantBase}/organizations`);
	await expect(owner.getByText("組織はまだありません")).toBeVisible();
	await owner.goto(`${fixture.tenantBase}/invitations`);
	await expect(
		owner.getByRole("cell", { name: "Owner", exact: true }),
	).toBeVisible();

	// A role with no permission, given to a member through an invitation.
	await owner.goto(`${fixture.tenantBase}/roles`);
	await owner.getByRole("button", { name: "+ ロールを作成" }).click();
	await owner.locator("#role-name").fill("Example no access");
	await owner
		.getByRole("dialog")
		.getByRole("button", { name: "作成", exact: true })
		.click();
	await expect(
		owner.getByRole("heading", { level: 1, name: "Example no access" }),
	).toBeVisible();
	await owner.goto(`${fixture.tenantBase}/invitations`);
	await owner.getByRole("button", { name: "招待を作成" }).first().click();
	await owner.getByLabel("メールアドレス").fill(viewerEmail);
	await owner.getByLabel("ロール").selectOption({ label: "Example no access" });
	await owner.getByRole("button", { name: "招待リンクを作成" }).click();
	const inviteUrl = await owner
		.getByRole("dialog")
		.locator("p")
		.filter({ hasText: "/invitations/accept?token=" })
		.first()
		.textContent();
	expect(inviteUrl).toContain("/invitations/accept?token=");
	await owner.getByRole("button", { name: "閉じる" }).click();

	const viewerContext = await newBrowserContext(browser);
	const viewer = await viewerContext.newPage();
	const invite = new URL(
		inviteUrl ?? "",
		`http://127.0.0.1:${process.env.REAL_SERVER_PORT ?? 8787}`,
	);
	await viewer.goto(invite.pathname + invite.search);
	await viewer.getByLabel("名前").fill("Example Viewer");
	await viewer.locator("#invitation-password").fill(viewerPassword);
	await viewer.getByLabel("パスワード（確認）").fill(viewerPassword);
	await viewer.getByRole("button", { name: "登録" }).click();
	await viewer.waitForURL((url) => url.pathname === fixture.tenantBase);

	// The member has no user permission, so the users screen is denied.
	await viewer.goto(`${fixture.tenantBase}/users`);
	await expect(
		viewer.getByText("この画面を見る権限がありません"),
	).toBeVisible();
	await expect(
		viewer.getByRole("navigation", { name: "主要メニュー" }).getByRole("link", {
			name: "ユーザーと組織",
		}),
	).toHaveCount(0);
	await viewerContext.close();
	await fixture.ownerContext.close();
});
