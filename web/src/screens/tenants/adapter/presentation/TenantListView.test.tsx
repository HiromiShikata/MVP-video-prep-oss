import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TenantListView, type TenantListViewProps } from "./TenantListView";

const baseProps: TenantListViewProps = {
	state: {
		status: "loaded",
		data: [{ id: "t1", name: "Example Tenant", status: "active" }],
	},
	onRetry: () => {},
	onCreate: () => {},
	onOpenTenant: () => {},
};

describe("TenantListView", () => {
	it.each<{
		name: string;
		props: Partial<TenantListViewProps>;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "loaded: lists the tenant with its status and the switch button",
			props: {},
			contains: [
				"Example Tenant",
				"有効",
				">切り替え<",
				"テナント一覧",
				"テナントを作成",
			],
			absent: ["テナントはまだありません", 'role="alert"'],
		},
		{
			name: "empty: shows the empty state and no table",
			props: { state: { status: "loaded", data: [] } },
			contains: ["テナントはまだありません"],
			absent: ["<table"],
		},
		{
			name: "loading: shows the loading status",
			props: { state: { status: "loading" } },
			contains: ['role="status"', "読み込み中です"],
			absent: ["<table"],
		},
		{
			name: "failed: shows the error and the retry button",
			props: { state: { status: "failed", message: "読み込めません" } },
			contains: ['role="alert"', "読み込めません", "再読み込み"],
			absent: ["<table"],
		},
	])("$name", ({ props, contains, absent }) => {
		const markup = renderToStaticMarkup(
			<TenantListView {...baseProps} {...props} />,
		);
		for (const expected of contains) {
			expect(markup).toContain(expected);
		}
		for (const unexpected of absent) {
			expect(markup).not.toContain(unexpected);
		}
	});
});
