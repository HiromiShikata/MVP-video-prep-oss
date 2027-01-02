import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { dashboardCards } from "../../domain/dashboardCard";
import { DashboardView, type DashboardViewProps } from "./DashboardView";

const cards = dashboardCards({
	proposedClipCandidateCount: 3,
	fixCheckCount: 0,
	failedSourceMediaCount: 1,
	failedExportCount: 0,
}).map((card) => ({ ...card, href: `/tenants/t1/${card.section}` }));

const emptyCards = dashboardCards({
	proposedClipCandidateCount: 0,
	fixCheckCount: 0,
	failedSourceMediaCount: 0,
	failedExportCount: 0,
}).map((card) => ({ ...card, href: `/tenants/t1/${card.section}` }));

const baseProps: DashboardViewProps = {
	state: { status: "loaded", data: cards },
	onRetry: () => {},
};

describe("DashboardView", () => {
	it.each<{
		name: string;
		props: Partial<DashboardViewProps>;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "loaded: shows the four counts, each linking to its list",
			props: {},
			contains: [
				"ダッシュボード",
				"今すぐ対応",
				"確認待ちの候補",
				"直す項目",
				"失敗した素材",
				"失敗した書き出し",
				'href="/tenants/t1/source-media"',
				'href="/tenants/t1/exports"',
			],
			absent: ['role="alert"', "読み込み中です"],
		},
		{
			name: "loading: shows the loading status and no cards",
			props: { state: { status: "loading" } },
			contains: ['role="status"', "読み込み中です"],
			absent: ["確認待ちの候補"],
		},
		{
			name: "failed: shows the error and the retry button",
			props: {
				state: {
					status: "failed",
					message: "ダッシュボードを読み込めませんでした。",
				},
			},
			contains: [
				'role="alert"',
				"ダッシュボードを読み込めませんでした。",
				"再読み込み",
			],
			absent: ["確認待ちの候補"],
		},
	])("$name", ({ props, contains, absent }) => {
		const markup = renderToStaticMarkup(
			<DashboardView {...baseProps} {...props} />,
		);
		for (const expected of contains) {
			expect(markup).toContain(expected);
		}
		for (const unexpected of absent) {
			expect(markup).not.toContain(unexpected);
		}
	});

	it("shows the empty state when every count is 0", () => {
		const markup = renderToStaticMarkup(
			<DashboardView
				state={{ status: "loaded", data: emptyCards }}
				onRetry={() => {}}
			/>,
		);
		expect(markup).toContain("ダッシュボード");
		expect(markup).toContain("対応する項目はありません。");
	});

	it("does not show the empty state when at least one count is above 0", () => {
		const markup = renderToStaticMarkup(<DashboardView {...baseProps} />);
		expect(markup).not.toContain("対応する項目はありません。");
	});
});
