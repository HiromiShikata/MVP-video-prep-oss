import { expect, test } from "@playwright/test";
import {
	createTenantWithOwner,
	makeVideo,
	newBrowserContext,
	shot,
	uniqueSuffix,
} from "./support/realFlowSupport";

test.describe.configure({ mode: "serial" });

test("Owner registers a reference video, the draft rules appear as 案, and the owner confirms them", async ({
	browser,
}) => {
	test.setTimeout(600_000);
	const fixture = await createTenantWithOwner(browser, "Style guide");
	const owner = fixture.ownerPage;
	const guideName = "Example style guide";

	await owner.goto(`${fixture.tenantBase}/style-guides`);
	await owner.getByRole("button", { name: "制作基準を作成" }).first().click();
	await owner.getByLabel("名前").fill(guideName);
	await owner.getByRole("button", { name: "作成", exact: true }).click();
	await expect(owner.getByRole("heading", { level: 1 })).toHaveText(guideName);

	// A guide without rules says so, and names the next steps.
	await expect(owner.getByText("項目がありません")).toBeVisible();
	await expect(owner.getByText("—", { exact: true })).toHaveCount(0);
	await shot(owner, "e2e-style-guide-empty");

	// The reference video is registered through the screen; its length is read from the file.
	await owner.getByRole("tab", { name: "参考動画" }).click();
	await owner.getByRole("button", { name: "参考動画を登録" }).first().click();
	await owner.locator('input[name="file"]').setInputFiles(makeVideo());
	await expect(owner.getByText("00:00:20").first()).toBeVisible({
		timeout: 60_000,
	});
	await owner.getByRole("button", { name: "登録", exact: true }).click();

	// After the video is registered, the draft starts; the screen opens the style guide when it ends.
	await owner.waitForURL(/\/style-guides\/[^/]+(\?tab=reference-videos)?$/, {
		timeout: 300_000,
	});
	await owner.goto(`${fixture.tenantBase}/style-guides`);
	await owner.getByRole("button", { name: "開く" }).first().click();
	await expect(owner.getByText("案", { exact: true }).first()).toBeVisible({
		timeout: 120_000,
	});
	await shot(owner, "e2e-style-guide-draft-rules");

	// A person corrects the draft and confirms it.
	await owner.getByRole("button", { name: "項目を編集" }).first().click();
	await owner.getByLabel("状態").selectOption({ label: "確定" });
	await owner.getByRole("button", { name: "保存", exact: true }).click();
	await owner.waitForURL(/\/style-guides\/[^/]+$/);
	await expect(owner.getByText("確定", { exact: true }).first()).toBeVisible();
	await expect(owner.getByText("案", { exact: true })).toHaveCount(0);

	await owner.getByRole("tab", { name: "参考動画" }).click();
	await expect(owner.getByText("00:00:20").first()).toBeVisible();
	await shot(owner, "e2e-style-guide-reference-video");
	await fixture.ownerContext.close();
});

test("a member whose role only views style guides sees no edit or create action", async ({
	browser,
}) => {
	test.setTimeout(300_000);
	const fixture = await createTenantWithOwner(browser, "Viewer");
	const owner = fixture.ownerPage;
	const suffix = uniqueSuffix();
	const viewerEmail = `viewer-${suffix}@example.com`;
	const viewerPassword = `e2e-viewer-${suffix}-pass`;
	const roleName = "Example style guide viewer";

	await owner.goto(`${fixture.tenantBase}/style-guides`);
	await owner.getByRole("button", { name: "制作基準を作成" }).first().click();
	await owner.getByLabel("名前").fill("Viewed style guide");
	await owner.getByRole("button", { name: "作成", exact: true }).click();
	await expect(
		owner.getByRole("heading", { level: 1, name: "Viewed style guide" }),
	).toBeVisible();

	// A role that may only view style guides.
	await owner.goto(`${fixture.tenantBase}/roles`);
	await owner.getByRole("button", { name: "+ ロールを作成" }).click();
	await owner.locator("#role-name").fill(roleName);
	await owner
		.getByRole("dialog")
		.getByRole("button", { name: "作成", exact: true })
		.click();
	await expect(
		owner.getByRole("heading", { level: 1, name: roleName }),
	).toBeVisible();
	await owner
		.getByRole("row", { name: /制作基準/ })
		.getByRole("checkbox", { name: "閲覧" })
		.check();
	await owner
		.getByRole("combobox", { name: "制作基準の見られる範囲" })
		.selectOption({ label: "全体" });
	await owner.getByRole("button", { name: "保存", exact: true }).click();
	await expect(owner.getByRole("button", { name: "保存中" })).toHaveCount(0);

	await owner.goto(`${fixture.tenantBase}/invitations`);
	await owner.getByRole("button", { name: "招待を作成" }).first().click();
	await owner.getByLabel("メールアドレス").fill(viewerEmail);
	await owner.getByLabel("ロール").selectOption({ label: roleName });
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
	const invite = new URL(inviteUrl ?? "", "http://127.0.0.1:8787");
	await viewer.goto(invite.pathname + invite.search);
	await viewer.getByLabel("名前").fill("Example Viewer");
	await viewer.locator("#invitation-password").fill(viewerPassword);
	await viewer.getByLabel("パスワード（確認）").fill(viewerPassword);
	await viewer.getByRole("button", { name: "登録" }).click();
	await viewer.waitForURL((url) => url.pathname === fixture.tenantBase);

	await viewer.goto(`${fixture.tenantBase}/style-guides`);
	await viewer.getByRole("button", { name: "開く" }).first().click();
	await expect(
		viewer.getByRole("heading", { level: 1, name: "Viewed style guide" }),
	).toBeVisible();
	await expect(
		viewer.getByRole("button", { name: "編集", exact: true }),
	).toHaveCount(0);
	await expect(viewer.getByRole("button", { name: "項目を編集" })).toHaveCount(
		0,
	);
	await expect(
		viewer.getByRole("button", { name: "参考動画を登録" }),
	).toHaveCount(0);
	await shot(viewer, "e2e-style-guide-viewer");
	await viewerContext.close();
	await fixture.ownerContext.close();
});
