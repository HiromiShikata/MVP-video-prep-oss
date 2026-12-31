import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
	OrganizationListView,
	type OrganizationListViewProps,
} from "./OrganizationListView";

const noop = () => {};

const baseProps: OrganizationListViewProps = {
	state: {
		status: "loaded",
		data: [
			{ id: "o1", name: "Example Team", status: "active", memberCount: 2 },
		],
	},
	canImport: true,
	canManage: true,
	canSuspend: true,
	nameDialog: null,
	suspendTarget: null,
	isSuspending: false,
	actionErrorMessage: null,
	onRetry: noop,
	onImport: noop,
	onRequestCreate: noop,
	onRequestRename: noop,
	onRequestSuspend: noop,
	onActivate: noop,
	onChangeNameDialog: noop,
	onCancelNameDialog: noop,
	onConfirmNameDialog: noop,
	onCancelSuspend: noop,
	onConfirmSuspend: noop,
};

describe("OrganizationListView", () => {
	it.each<{
		name: string;
		props: Partial<OrganizationListViewProps>;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "loaded: lists the organization with its member count, status and actions",
			props: {},
			contains: [
				"Example Team",
				"2 人",
				"有効",
				"CSV をインポート",
				"組織を作成",
				"名前を変更",
				"停止",
				"組織の一覧",
			],
			absent: ["組織はまだありません", 'role="alert"', "有効にする"],
		},
		{
			name: "a suspended organization can be activated again",
			props: {
				state: {
					status: "loaded",
					data: [
						{
							id: "o1",
							name: "Example Team",
							status: "suspended",
							memberCount: null,
						},
					],
				},
			},
			contains: ["停止中", "有効にする", "—"],
			absent: [">停止<"],
		},
		{
			name: "empty: shows the empty state",
			props: { state: { status: "loaded", data: [] } },
			contains: ["組織はまだありません", "組織を作成するか"],
			absent: ["<table"],
		},
		{
			name: "without permission to manage, the create and rename actions are absent",
			props: { canManage: false, canImport: false },
			contains: ["Example Team"],
			absent: ["組織を作成", "名前を変更", "CSV をインポート"],
		},
		{
			name: "without permission to suspend, the suspend action is absent",
			props: { canSuspend: false },
			contains: ["名前を変更"],
			absent: [">停止<"],
		},
		{
			name: "the create dialog shows the name field",
			props: {
				nameDialog: {
					mode: "create",
					target: null,
					name: "",
					isSaving: false,
					errorMessage: null,
				},
			},
			contains: ["組織の名前", "保存"],
			absent: [],
		},
		{
			name: "the rename dialog shows the validation error",
			props: {
				nameDialog: {
					mode: "rename",
					target: {
						id: "o1",
						name: "Example Team",
						status: "active",
						memberCount: 2,
					},
					name: "",
					isSaving: false,
					errorMessage: "組織の名前を入力してください。",
				},
			},
			contains: [
				"組織の名前を変更",
				"組織の名前を入力してください。",
				'aria-invalid="true"',
			],
			absent: [],
		},
		{
			name: "the suspend confirmation names the organization",
			props: {
				suspendTarget: {
					id: "o1",
					name: "Example Team",
					status: "active",
					memberCount: 2,
				},
			},
			contains: ["組織を停止しますか", "Example Team を停止します"],
			absent: [],
		},
		{
			name: "a failed action shows its message",
			props: { actionErrorMessage: "停止できませんでした。" },
			contains: ['role="alert"', "停止できませんでした。"],
			absent: [],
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
});
