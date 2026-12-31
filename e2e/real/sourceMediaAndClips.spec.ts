import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import {
	createTenantWithOwner,
	makeVideo,
	shot,
} from "./support/realFlowSupport";

test.describe.configure({ mode: "serial" });

test("Owner makes a clip candidate, writes its subtitles, checks it against a style guide and downloads the export", async ({
	browser,
}) => {
	test.setTimeout(900_000);
	const fixture = await createTenantWithOwner(browser, "Clips");
	const owner = fixture.ownerPage;

	// The check compares the candidate with a confirmed style guide.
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
	await owner.getByRole("button", { name: "保存", exact: true }).click();
	await owner.waitForURL(/\/style-guides\/[^/]+$/);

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
	// The queue transcribes the video after the upload. The list reads the state
	// again while it is processing and shows 完了 once the transcript is ready;
	// candidates cannot be made before then.
	await expect(owner.getByText("完了", { exact: true }).first()).toBeVisible({
		timeout: 600_000,
	});
	await expect(owner.getByText("Example recording").first()).toBeVisible();
	await shot(owner, "e2e-media-listed");

	await owner.getByRole("button", { name: "開く" }).first().click();
	await owner.getByRole("button", { name: "候補を作成" }).first().click();
	const candidateRows = owner
		.getByRole("table", { name: "切り抜き候補の一覧" })
		.getByRole("row");
	// The candidates are made by the queue after the click. The screen reads the
	// state again while it runs and shows the rows when it ends, so no reload.
	await expect
		.poll(() => candidateRows.count(), {
			timeout: 600_000,
			intervals: [10_000],
		})
		.toBeGreaterThan(1);
	// A time beyond the media is refused at its field; a valid time is saved.
	const startField = owner.getByLabel("開始").first();
	const endField = owner.getByLabel("終了").first();
	await endField.fill("00:01:00");
	await endField.press("Enter");
	await expect(
		owner
			.getByRole("alert")
			.filter({ hasText: "終了は素材の長さ以内にします。" }),
	).toBeVisible();
	await startField.fill("00:00:00");
	await endField.fill("00:00:10");
	await endField.press("Enter");
	await expect(endField).toHaveValue("00:00:10");
	await expect(
		owner
			.getByRole("alert")
			.filter({ hasText: "終了は素材の長さ以内にします。" }),
	).toHaveCount(0);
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

	// Back to the candidates of the media, then the check of the adopted candidate.
	await owner
		.getByRole("link", { name: "切り抜き候補", exact: true })
		.first()
		.click();
	await owner.getByRole("tab", { name: "採用" }).click();
	await owner
		.getByRole("button", { name: "照合", exact: true })
		.first()
		.click();
	await owner.getByRole("button", { name: "照合を開始" }).click();
	await expect(owner.getByText(`制作基準: ${guideName}`)).toBeVisible({
		timeout: 120_000,
	});
	const checkRows = owner
		.getByRole("table", { name: "基準との照合の結果" })
		.getByRole("row");
	await expect
		.poll(() => checkRows.count(), { timeout: 120_000 })
		.toBeGreaterThan(1);
	await shot(owner, "e2e-clip-check");

	// The export of the adopted candidate as SRT, then its download.
	await owner
		.getByRole("link", { name: "書き出し", exact: true })
		.first()
		.click();
	await owner.getByRole("checkbox").first().check();
	await owner.getByRole("button", { name: "書き出しを開始" }).click();
	const download = owner.getByRole("link", { name: "ダウンロード" }).first();
	await expect(download).toBeVisible({ timeout: 120_000 });
	await shot(owner, "e2e-export-history");
	const [file] = await Promise.all([
		owner.waitForEvent("download"),
		download.click(),
	]);
	expect(file.suggestedFilename()).toMatch(/\.srt$/);
	const savedPath = await file.path();
	if (savedPath === null) {
		throw new Error("The download has no file");
	}
	expect(readFileSync(savedPath, "utf8")).toContain("-->");

	await fixture.ownerContext.close();
});
