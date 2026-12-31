import { expect, test } from "@playwright/test";
import {
	createTenantWithOwner,
	makeVideo,
	shot,
	waitForScreenLoaded,
} from "./support/realFlowSupport";

test.describe.configure({ mode: "serial" });

test("Owner registers a source media, makes clip candidates, adopts one and writes its subtitles", async ({
	browser,
}) => {
	test.setTimeout(900_000);
	const fixture = await createTenantWithOwner(browser, "Clips");
	const owner = fixture.ownerPage;

	await owner.goto(`${fixture.tenantBase}/source-media`);
	await owner.getByRole("button", { name: "素材を登録" }).first().click();
	await owner.locator("#source-media-name").fill("Example recording");
	await owner.locator('input[name="file"]').setInputFiles(makeVideo());
	await owner.locator('input[name="rightsConfirmed"]').check();
	await owner.getByRole("button", { name: "登録", exact: true }).click();
	await owner.waitForURL(
		(url) => url.pathname === `${fixture.tenantBase}/source-media`,
		{
			timeout: 600_000,
		},
	);
	// The queue transcribes the video after the upload. The list shows 完了 once
	// the transcript is ready; candidates cannot be made before then.
	await expect
		.poll(
			async () => {
				await owner.goto(`${fixture.tenantBase}/source-media`);
				await waitForScreenLoaded(owner);
				return owner.getByText("完了", { exact: true }).count();
			},
			{ timeout: 600_000, intervals: [10_000] },
		)
		.toBeGreaterThan(0);
	await expect(owner.getByText("Example recording").first()).toBeVisible();
	await shot(owner, "e2e-media-listed");

	await owner.getByRole("button", { name: "開く" }).first().click();
	await owner.getByRole("button", { name: "候補を作成" }).first().click();
	const candidateRows = owner
		.getByRole("table", { name: "切り抜き候補の一覧" })
		.getByRole("row");
	// The candidates are made by the queue after the click, and the screen does
	// not refresh by itself, so the page is reloaded until the first row appears.
	await expect
		.poll(
			async () => {
				await owner.reload();
				await waitForScreenLoaded(owner);
				return candidateRows.count();
			},
			{ timeout: 600_000, intervals: [10_000] },
		)
		.toBeGreaterThan(1);
	await owner
		.getByRole("button", { name: "採用", exact: true })
		.first()
		.click();
	await owner.getByRole("tab", { name: "採用" }).click();
	await owner
		.getByRole("button", { name: "字幕", exact: true })
		.first()
		.click();

	await owner.getByRole("button", { name: "下書きを作成" }).click();
	await expect(
		owner.getByRole("button", { name: "保存", exact: true }),
	).toBeVisible({
		timeout: 120_000,
	});
	await owner.getByRole("button", { name: "保存", exact: true }).click();
	await shot(owner, "e2e-subtitles");

	await fixture.ownerContext.close();
});
