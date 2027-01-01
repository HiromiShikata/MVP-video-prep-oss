import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ExportsResponse } from "../../domain/api";
import { ExportsView, type ExportsViewProps } from "./ExportsView";

const originalTimeZone = process.env.TZ;

/** The history shows the viewer's time zone, so the test fixes it to Tokyo. */
beforeAll(() => {
	process.env.TZ = "Asia/Tokyo";
});

afterAll(() => {
	process.env.TZ = originalTimeZone;
});

const response: ExportsResponse = {
	adoptedCandidates: [
		{ id: "c1", title: "Example title", startSeconds: 120, endSeconds: 180 },
	],
	history: [
		{
			id: "e1",
			tenantId: "t1",
			sourceMediaId: "media-1",
			clipCandidateId: null,
			format: "srt",
			status: { kind: "completed" },
			fileKey: "e1.srt",
			fileName: "Example title.srt",
			createdAt: "2026-12-31T04:05:00Z",
			clipCandidateIds: ["c1"],
		},
		{
			id: "e2",
			tenantId: "t1",
			sourceMediaId: "media-1",
			clipCandidateId: null,
			format: "csv",
			status: { kind: "failed", reason: "Example failure reason" },
			fileKey: null,
			fileName: "Example title ほか 1 件.csv",
			createdAt: "2026-12-31T05:00:00Z",
			clipCandidateIds: ["c1"],
		},
	],
};

const baseProps: ExportsViewProps = {
	canExecute: true,
	state: { status: "loaded", data: response },
	format: "srt",
	selectedIds: ["c1"],
	notice: null,
	isBusy: false,
	downloadPath: (exportId) => `/api/tenants/t1/exports/${exportId}`,
	onRetry: () => {},
	onFormatChange: () => {},
	onToggleCandidate: () => {},
	onStartExport: () => {},
	onRerun: () => {},
};

describe("ExportsView", () => {
	it.each<{
		name: string;
		props: Partial<ExportsViewProps>;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "history: shows the completed download link and the failed job with its reason and re-run",
			props: {},
			contains: [
				"書き出しを開始",
				"Example title",
				'checked=""',
				'value="srt"',
				'value="csv"',
				"Example title.srt",
				'href="/api/tenants/t1/exports/e1"',
				"ダウンロード",
				"Example failure reason",
				">再実行<",
				"2026-12-31 13:05",
			],
			absent: ["書き出しはまだありません"],
		},
		{
			name: "nothing selected: the start button is disabled",
			props: { selectedIds: [] },
			contains: ["書き出しを開始", "disabled"],
			absent: [],
		},
		{
			name: "empty: shows the empty states of the candidates and the history",
			props: {
				state: {
					status: "loaded",
					data: { adoptedCandidates: [], history: [] },
				},
			},
			contains: ["採用した候補はありません", "書き出しはまだありません"],
			absent: ["ダウンロード"],
		},
		{
			name: "loading: shows the loading status",
			props: { state: { status: "loading" } },
			contains: ['role="status"', "読み込み中です"],
			absent: ["ダウンロード"],
		},
		{
			name: "failed: shows the error and the retry button",
			props: { state: { status: "failed", message: "読み込めません" } },
			contains: ['role="alert"', "読み込めません", "再読み込み"],
			absent: ["ダウンロード"],
		},
	])("$name", ({ props, contains, absent }) => {
		const markup = renderToStaticMarkup(
			<ExportsView {...baseProps} {...props} />,
		);
		for (const expected of contains) {
			expect(markup).toContain(expected);
		}
		for (const unexpected of absent) {
			expect(markup).not.toContain(unexpected);
		}
	});

	it("maps a failed export code to a Japanese rerunnable reason", () => {
		const markup = renderToStaticMarkup(
			<ExportsView
				{...baseProps}
				state={{
					status: "loaded",
					data: {
						...response,
						history: [
							{
								id: "e2",
								tenantId: "t1",
								sourceMediaId: "media-1",
								clipCandidateId: null,
								format: "csv",
								fileKey: null,
								fileName: "Example title ほか 1 件.csv",
								createdAt: "2026-12-31T05:00:00Z",
								clipCandidateIds: ["c1"],
								status: {
									kind: "failed",
									reason:
										"Export file could not be stored. Run the export again.",
									reasonCode: "export_storage_failed",
								},
							},
						],
					},
				}}
			/>,
		);
		expect(markup).toContain(
			"書き出しファイルの保存に失敗しました。再実行できます。",
		);
		expect(markup).not.toContain("Export file could not be stored");
	});

	it('hides "書き出しを開始" without its permission and shows it with it', () => {
		const withPermission = renderToStaticMarkup(<ExportsView {...baseProps} />);
		const withoutPermission = renderToStaticMarkup(
			<ExportsView {...baseProps} canExecute={false} />,
		);
		expect(withPermission).toContain("書き出しを開始");
		expect(withoutPermission).not.toContain("書き出しを開始");
	});

	it("keeps the status badge as wide as its text, not the cell", () => {
		const markup = renderToStaticMarkup(<ExportsView {...baseProps} />);
		expect(markup).toContain("flex flex-col items-start gap-1");
	});
});
