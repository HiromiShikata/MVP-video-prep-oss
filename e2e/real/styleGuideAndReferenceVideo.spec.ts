import { expect, test } from "@playwright/test";
import {
	createTenantWithOwner,
	makeVideo,
	shot,
} from "./support/realFlowSupport";

test.describe.configure({ mode: "serial" });

test("Owner creates a style guide, sets its rules and registers a reference video", async ({
	browser,
}) => {
	test.setTimeout(240_000);
	const fixture = await createTenantWithOwner(browser, "Style guide");
	const owner = fixture.ownerPage;
	const guideName = "Example style guide";

	await owner.goto(`${fixture.tenantBase}/style-guides`);
	await owner.getByRole("button", { name: "制作基準を作成" }).first().click();
	await owner.getByLabel("名前").fill(guideName);
	await owner.getByRole("button", { name: "作成", exact: true }).click();
	await expect(owner.getByRole("heading", { level: 1 })).toHaveText(guideName);
	await owner.getByRole("button", { name: "編集", exact: true }).click();
	await owner.locator("#style-rule-duration").fill("00:00:30");
	await owner.locator("#style-rule-chars").fill("20");
	await owner.getByLabel("テロップの位置").selectOption({ label: "下" });
	await owner.getByLabel("状態").selectOption({ label: "確定" });
	await shot(owner, "e2e-style-guide-edit");
	await owner.getByRole("button", { name: "保存", exact: true }).click();
	await owner.waitForURL(/\/style-guides\/[^/]+$/);
	await expect(owner.getByText("00:00:30").first()).toBeVisible();

	await owner.goto(`${fixture.tenantBase}/style-guides`);
	await owner.getByRole("button", { name: "開く" }).first().click();
	await owner.getByRole("tab", { name: "参考動画" }).click();
	await owner.getByRole("button", { name: "参考動画を登録" }).first().click();
	await owner.locator('input[name="file"]').setInputFiles(makeVideo());
	await owner.getByLabel("尺（00:00:00 の形）").fill("00:00:20");
	await owner.getByRole("button", { name: "登録", exact: true }).click();
	await owner.waitForURL(/\/style-guides\/[^/]+(\?tab=reference-videos)?$/, {
		timeout: 300_000,
	});
	await owner.getByRole("tab", { name: "参考動画" }).click();
	await expect(owner.getByText("00:00:20").first()).toBeVisible({
		timeout: 60_000,
	});
	await shot(owner, "e2e-style-guide-reference-video");
	await fixture.ownerContext.close();
});
