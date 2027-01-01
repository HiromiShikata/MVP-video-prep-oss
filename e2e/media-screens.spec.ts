import { expect, test } from "@playwright/test";
import { memberSession, mockApi, respondJson } from "./support/apiMock";

const tenantPath = "/api/tenants/tenant-1";

const sourceMedia = {
	id: "media-1",
	tenantId: "tenant-1",
	name: "Example recording",
	fileKey: "source/media-1",
	durationSeconds: 3725,
	processingState: { kind: "completed" },
	rightsConfirmedAt: "2026-12-30T09:00:00Z",
	registeredByTenantUserId: "user-member",
	registeredAt: "2026-12-30T09:00:00Z",
	retentionExpiresAt: "2027-01-29T09:00:00Z",
};

const candidate = (
	id: string,
	status: "proposed" | "adopted" | "excluded",
	title: string,
) => ({
	id,
	sourceMediaId: "media-1",
	startSeconds: 120,
	endSeconds: 180,
	title,
	reason: "Example reason that is long enough to wrap in a narrow column",
	status,
});

test("dashboard: shows the empty state when nothing needs action", async ({
	page,
}) => {
	await mockApi(page, {
		"GET /api/session": (route) => respondJson(route, 200, memberSession),
		[`GET ${tenantPath}/dashboard`]: (route) =>
			respondJson(route, 200, {
				proposedClipCandidateCount: 0,
				fixCheckCount: 0,
				failedSourceMediaCount: 0,
				failedExportCount: 0,
			}),
	});
	await page.goto("/tenants/tenant-1");
	await expect(page.getByRole("heading", { name: "今すぐ対応" })).toBeVisible();
	await expect(
		page.getByRole("heading", { name: "対応する項目はありません。" }),
	).toBeVisible();
	await expect(page.getByRole("link", { name: /確認待ちの候補/ })).toHaveCount(
		0,
	);
});

test("dashboard: each of the four cards shows its count", async ({ page }) => {
	await mockApi(page, {
		"GET /api/session": (route) => respondJson(route, 200, memberSession),
		[`GET ${tenantPath}/dashboard`]: (route) =>
			respondJson(route, 200, {
				proposedClipCandidateCount: 3,
				fixCheckCount: 2,
				failedSourceMediaCount: 1,
				failedExportCount: 4,
			}),
	});
	await page.goto("/tenants/tenant-1");
	const cards = page.getByRole("list").filter({ hasText: "確認待ちの候補" });
	await expect(cards.getByRole("link")).toHaveCount(4);
	await expect(
		cards.getByRole("link").filter({ hasText: "確認待ちの候補" }),
	).toContainText("3");
	await expect(
		cards.getByRole("link").filter({ hasText: "直す項目" }),
	).toContainText("2");
	await expect(
		cards.getByRole("link").filter({ hasText: "失敗した素材" }),
	).toContainText("1");
	await expect(
		cards.getByRole("link").filter({ hasText: "失敗した書き出し" }),
	).toContainText("4");
});

test("source media: the list shows the candidates waiting for a check and the fixes", async ({
	page,
}, testInfo) => {
	test.skip(testInfo.project.name !== "desktop", "the table shows from md up");
	await mockApi(page, {
		"GET /api/session": (route) => respondJson(route, 200, memberSession),
		[`GET ${tenantPath}/source-media`]: (route) =>
			respondJson(route, 200, {
				items: [
					{
						...sourceMedia,
						proposedClipCandidateCount: 2,
						fixCheckCount: 5,
					},
				],
				total: 1,
			}),
	});
	await page.goto("/tenants/tenant-1/source-media");
	const row = page
		.getByRole("table", { name: "素材の一覧" })
		.getByRole("row")
		.nth(1);
	await expect(row.getByRole("cell").nth(3)).toHaveText("2");
	await expect(row.getByRole("cell").nth(4)).toHaveText("5");
});

test("clip candidates at 1280 px: badges and buttons stay on one line", async ({
	page,
}, testInfo) => {
	test.skip(testInfo.project.name !== "desktop", "checks the 1280 px layout");
	await mockApi(page, {
		"GET /api/session": (route) => respondJson(route, 200, memberSession),
		[`GET ${tenantPath}/source-media/media-1/clip-candidates`]: (route) =>
			respondJson(route, 200, {
				items: [
					candidate("c1", "proposed", "Example title one"),
					candidate("c2", "proposed", "Example title two"),
				],
				sourceMedia: {
					id: "media-1",
					name: "Example recording",
					durationSeconds: 3725,
				},
			}),
		[`GET ${tenantPath}/source-media/media-1/transcript`]: (route) =>
			respondJson(route, 200, {
				processingState: { kind: "completed" },
				segments: { items: [], total: 0 },
			}),
	});
	await page.goto("/tenants/tenant-1/source-media/media-1/clip-candidates");
	const table = page.getByRole("table", { name: "切り抜き候補の一覧" });
	await expect(table.getByRole("row")).toHaveCount(3);
	const buttons = table.getByRole("button");
	await expect(buttons.first()).toBeVisible();
	const count = await buttons.count();
	for (let index = 0; index < count; index += 1) {
		const box = await buttons.nth(index).boundingBox();
		expect(box?.height ?? 0).toBeLessThanOrEqual(40);
	}
	const titleBox = await table
		.getByRole("row")
		.nth(1)
		.getByRole("cell")
		.first()
		.boundingBox();
	const actionBox = await table
		.getByRole("row")
		.nth(1)
		.getByRole("cell")
		.nth(2)
		.boundingBox();
	expect(titleBox?.width ?? 0).toBeGreaterThan(100);
	expect(actionBox?.width ?? 0).toBeGreaterThan(100);
});

test("subtitles at 390 px: start and end on one row, play and delete below", async ({
	page,
}, testInfo) => {
	test.skip(testInfo.project.name !== "mobile", "checks the 390 px layout");
	await mockApi(page, {
		"GET /api/session": (route) => respondJson(route, 200, memberSession),
		[`GET ${tenantPath}/clip-candidates/c1/subtitles`]: (route) =>
			respondJson(route, 200, {
				clipCandidate: candidate("c1", "adopted", "Example title one"),
				draft: { id: "d1", clipCandidateId: "c1", status: "draft" },
				lines: [
					{
						id: "l1",
						subtitleDraftId: "d1",
						startMs: 0,
						endMs: 2000,
						text: "Example line",
					},
				],
			}),
	});
	await page.goto("/tenants/tenant-1/clip-candidates/c1/subtitles");
	const start = page.getByLabel("1行目の開始");
	const end = page.getByLabel("1行目の終了");
	const play = page
		.getByRole("listitem")
		.filter({ has: page.getByLabel("1行目の開始") })
		.getByRole("button", { name: "再生" });
	const remove = page.getByLabel("1行目を削除");
	await expect(start).toBeVisible();
	const startBox = await start.boundingBox();
	const endBox = await end.boundingBox();
	const playBox = await play.boundingBox();
	const removeBox = await remove.boundingBox();
	expect(Math.abs((startBox?.y ?? 0) - (endBox?.y ?? 0))).toBeLessThan(1);
	expect(playBox?.y ?? 0).toBeGreaterThan((startBox?.y ?? 0) + 1);
	expect(Math.abs((playBox?.y ?? 0) - (removeBox?.y ?? 0))).toBeLessThan(1);
	const pageWidth = await page.evaluate("document.documentElement.scrollWidth");
	expect(pageWidth).toBeLessThanOrEqual(390);
});

test.describe("exports in the viewer's time zone", () => {
	test.use({ timezoneId: "Asia/Tokyo" });

	test("history shows the file name and the local time without a zone name", async ({
		page,
	}, testInfo) => {
		test.skip(
			testInfo.project.name !== "desktop",
			"the table shows from md up",
		);
		await mockApi(page, {
			"GET /api/session": (route) => respondJson(route, 200, memberSession),
			[`GET ${tenantPath}/exports`]: (route) =>
				respondJson(route, 200, {
					adoptedCandidates: [
						{
							id: "c1",
							title: "Example title",
							startSeconds: 120,
							endSeconds: 180,
						},
					],
					history: [
						{
							id: "e1",
							tenantId: "tenant-1",
							sourceMediaId: "media-1",
							clipCandidateId: null,
							format: "srt",
							status: { kind: "completed" },
							fileKey: "exports/tenant-1/e1.srt",
							fileName: "Example title.srt",
							createdAt: "2027-01-07T14:28:00Z",
							clipCandidateIds: ["c1"],
						},
					],
				}),
		});
		await page.goto("/tenants/tenant-1/exports");
		const history = page.getByRole("table", { name: "書き出しの履歴" });
		await expect(history.getByRole("columnheader").nth(3)).toHaveText(
			"作成日時",
		);
		const row = history.getByRole("row").nth(1);
		await expect(row.getByRole("cell").first()).toHaveText("Example title.srt");
		await expect(row.getByRole("cell").nth(3)).toHaveText("2027-01-07 23:28");
	});
});
