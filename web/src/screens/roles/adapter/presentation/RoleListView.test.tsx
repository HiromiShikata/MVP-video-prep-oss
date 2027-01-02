import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RoleListView, type RoleListViewProps } from "./RoleListView";

const baseProps: RoleListViewProps = {
	state: {
		status: "loaded",
		data: [
			{ id: "r0", name: "Owner", kind: "owner", memberCount: 1 },
			{ id: "r1", name: "Editor", kind: "custom", memberCount: 3 },
		],
	},
	canCreate: true,
	create: {
		isOpen: false,
		name: "",
		error: null,
		isSaving: false,
		saveErrorMessage: null,
		onChangeName: () => {},
		onSave: () => {},
		onClose: () => {},
	},
	onRetry: () => {},
	onOpenCreate: () => {},
	onOpenRole: () => {},
};

describe("RoleListView", () => {
	it.each<{
		name: string;
		props: Partial<RoleListViewProps>;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "loaded: lists each role with its member count, kind and the detail action",
			props: {},
			contains: [
				"Owner",
				"1 人",
				"固定",
				"Editor",
				"3 人",
				"作成",
				">詳細<",
				"+ ロールを作成",
			],
			absent: ["ロールはまだありません", 'role="alert"'],
		},
		{
			name: "without permission the create action is absent",
			props: { canCreate: false },
			contains: ["Editor"],
			absent: ["ロールを作成"],
		},
		{
			name: "empty: shows the empty state and no table",
			props: { state: { status: "loaded", data: [] } },
			contains: ["ロールはまだありません"],
			absent: ["<table"],
		},
		{
			name: "create dialog: shows the name field with its error",
			props: {
				create: {
					...baseProps.create,
					isOpen: true,
					error: "ロールの名前を入力してください。",
				},
			},
			contains: [
				"ロールを作成</h2>",
				'for="role-name"',
				"ロールの名前を入力してください。",
				'aria-describedby="role-name-error"',
			],
			absent: [],
		},
		{
			name: "a failed create shows its message as an alert",
			props: {
				create: {
					...baseProps.create,
					isOpen: true,
					saveErrorMessage: "作成できませんでした。",
				},
			},
			contains: ['role="alert"', "作成できませんでした。"],
			absent: [],
		},
		{
			name: "loading: shows the loading status",
			props: { state: { status: "loading" } },
			contains: ['role="status"'],
			absent: ["Editor"],
		},
		{
			name: "failed: shows the error and the retry button",
			props: { state: { status: "failed", message: "読み込めません" } },
			contains: ['role="alert"', "再読み込み"],
			absent: ["Editor"],
		},
	])("$name", ({ props, contains, absent }) => {
		const markup = renderToStaticMarkup(
			<RoleListView {...baseProps} {...props} />,
		);
		for (const expected of contains) {
			expect(markup).toContain(expected);
		}
		for (const unexpected of absent) {
			expect(markup).not.toContain(unexpected);
		}
	});

	it("keeps one primary action while the create dialog is open", () => {
		const markup = renderToStaticMarkup(
			<RoleListView
				{...baseProps}
				create={{ ...baseProps.create, isOpen: true }}
			/>,
		);
		expect(markup.match(/bg-primary/g) ?? []).toHaveLength(1);
	});
});
