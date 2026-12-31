import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { TenantUserListItem } from "../../domain/tenantUserListItem";
import {
	TenantUserListView,
	type TenantUserListViewProps,
} from "./TenantUserListView";

const noop = () => {};

const user: TenantUserListItem = {
	id: "u1",
	email: "user-1@example.com",
	name: "Example User 1",
	status: "active",
	organizationIds: ["o1"],
	roleIds: ["r1"],
	organizationNames: ["Team A"],
	roleNames: ["Owner"],
};

const base: TenantUserListViewProps = {
	state: { status: "loaded", data: [user] },
	canImport: true,
	canInvite: true,
	canEdit: true,
	canSuspend: true,
	suspendTarget: null,
	isSuspending: false,
	actionErrorMessage: null,
	edit: null,
	onRetry: noop,
	onImport: noop,
	onInvite: noop,
	onRequestEdit: noop,
	onCancelEdit: noop,
	onToggleEditOrganization: noop,
	onToggleEditRole: noop,
	onConfirmEdit: noop,
	onRequestSuspend: noop,
	onCancelSuspend: noop,
	onConfirmSuspend: noop,
};

describe("TenantUserListView", () => {
	it.each<{
		name: string;
		props: TenantUserListViewProps;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "loaded: lists the member with names and the edit and stop actions",
			props: base,
			contains: [
				"Example User 1",
				"user-1@example.com",
				"Team A",
				"Owner",
				"有効",
				"組織とロール",
				">停止<",
				"招待を作成",
			],
			absent: ["ユーザーはまだいません"],
		},
		{
			name: "without the edit permission there is no edit action",
			props: { ...base, canEdit: false },
			contains: [">停止<"],
			absent: ["組織とロール"],
		},
		{
			name: "a suspended member has no stop action",
			props: {
				...base,
				state: { status: "loaded", data: [{ ...user, status: "suspended" }] },
			},
			contains: ["停止中", "組織とロール"],
			absent: [">停止<"],
		},
		{
			name: "empty: shows the empty state",
			props: { ...base, state: { status: "loaded", data: [] } },
			contains: ["ユーザーはまだいません"],
			absent: ["<table"],
		},
		{
			name: "loading: shows the loading status",
			props: { ...base, state: { status: "loading" } },
			contains: ['role="status"'],
			absent: ["Example User 1"],
		},
		{
			name: "failed: shows the error and the retry button",
			props: {
				...base,
				state: { status: "failed", message: "読み込めません" },
			},
			contains: ['role="alert"', "読み込めません", "再読み込み"],
			absent: ["Example User 1"],
		},
		{
			name: "edit dialog: organization and role checkboxes with the save action",
			props: {
				...base,
				edit: {
					target: user,
					draft: { organizationIds: ["o1"], roleIds: [] },
					organizationOptions: [{ id: "o1", name: "Team A" }],
					roleOptions: [{ id: "r1", name: "Owner" }],
					isSaving: false,
					errorMessage: null,
				},
			},
			contains: [
				"組織とロールを変更",
				'type="checkbox"',
				">Team A<",
				">Owner<",
				"checked",
				">保存<",
			],
			absent: [],
		},
		{
			name: "edit dialog: a failure is shown as an alert",
			props: {
				...base,
				edit: {
					target: user,
					draft: { organizationIds: [], roleIds: [] },
					organizationOptions: [],
					roleOptions: [],
					isSaving: false,
					errorMessage: "最後の Owner は変更できません。",
				},
			},
			contains: ['role="alert"', "最後の Owner は変更できません。"],
			absent: [],
		},
		{
			name: "suspend dialog uses the failure colour for the confirm action",
			props: { ...base, suspendTarget: user },
			contains: ["ユーザーを停止しますか", "bg-danger", "停止する"],
			absent: [],
		},
	])("$name", ({ props, contains, absent }) => {
		const markup = renderToStaticMarkup(<TenantUserListView {...props} />);
		for (const expected of contains) {
			expect(markup).toContain(expected);
		}
		for (const unexpected of absent) {
			expect(markup).not.toContain(unexpected);
		}
	});
});
