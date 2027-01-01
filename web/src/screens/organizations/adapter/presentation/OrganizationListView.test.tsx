import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
	OrganizationListView,
	type OrganizationListViewProps,
} from "./OrganizationListView";

const baseProps: OrganizationListViewProps = {
	state: {
		status: "loaded",
		data: [
			{ id: "o1", name: "Example Team", status: "active", memberCount: 2 },
		],
	},
	canImport: true,
	onRetry: () => {},
	onImport: () => {},
};

describe("OrganizationListView", () => {
	it.each<{
		name: string;
		props: Partial<OrganizationListViewProps>;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "loaded: lists the organization with its member count and status",
			props: {},
			contains: [
				"Example Team",
				"2 人",
				"有効",
				"CSV をインポート",
				"組織の一覧",
			],
			absent: ["組織はまだありません", 'role="alert"', 'aria-label="パンくず"'],
		},
		{
			name: "a suspended organization shows the suspended status",
			props: {
				state: {
					status: "loaded",
					data: [
						{
							id: "o1",
							name: "Example Team",
							status: "suspended",
							memberCount: 0,
						},
					],
				},
			},
			contains: ["停止中", "0 人"],
			absent: [],
		},
		{
			name: "empty: shows the empty state and no import is required to see it",
			props: { state: { status: "loaded", data: [] } },
			contains: ["組織はまだありません", "CSV を取り込むと"],
			absent: ["<table"],
		},
		{
			name: "without permission the import action is absent",
			props: { canImport: false },
			contains: ["Example Team"],
			absent: ["CSV をインポート"],
		},
		{
			name: "loading: shows the loading status",
			props: { state: { status: "loading" } },
			contains: ['role="status"', "読み込み中です"],
			absent: ["Example Team"],
		},
		{
			name: "failed: shows the error and the retry button",
			props: { state: { status: "failed", message: "読み込めません" } },
			contains: ['role="alert"', "読み込めません", "再読み込み"],
			absent: ["Example Team"],
		},
	])("$name", ({ props, contains, absent }) => {
		const markup = renderToStaticMarkup(
			<OrganizationListView {...baseProps} {...props} />,
		);
		for (const expected of contains) {
			expect(markup).toContain(expected);
		}
		for (const unexpected of absent) {
			expect(markup).not.toContain(unexpected);
		}
	});

	it("puts the rename action at the right edge of its cell", () => {
		const markup = renderToStaticMarkup(
			<OrganizationListView {...baseProps} canEdit />,
		);
		const cell =
			markup.split("<td").find((segment) => segment.includes("名前を変える")) ??
			"";
		expect(cell).toContain("justify-end");
	});
});
