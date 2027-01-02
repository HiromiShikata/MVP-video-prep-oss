import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { TenantUserListItem } from "../../domain/tenantUserListItem";
import {
	TenantUserListView,
	type TenantUserListViewProps,
} from "./TenantUserListView";

const active: TenantUserListItem = {
	id: "tu1",
	email: "member@example.com",
	name: "Example Member",
	status: "active",
	organizationNames: ["Example Team"],
	roleNames: ["Editor"],
};

const baseProps: TenantUserListViewProps = {
	state: { status: "loaded", data: [active] },
	canImport: true,
	canInvite: true,
	canSuspend: true,
	currentUserEmail: "someone-else@example.com",
	suspendTarget: null,
	isSuspending: false,
	actionErrorMessage: null,
	onRetry: () => {},
	onImport: () => {},
	onInvite: () => {},
	onRequestSuspend: () => {},
	onCancelSuspend: () => {},
	onConfirmSuspend: () => {},
};

describe("TenantUserListView", () => {
	it.each<{
		name: string;
		props: Partial<TenantUserListViewProps>;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "loaded: lists the member with organization, role, status and the stop action",
			props: {},
			contains: [
				"Example Member",
				"member@example.com",
				"Example Team",
				"Editor",
				"有効",
				">停止<",
				"CSV をインポート",
				"招待を作成",
			],
			absent: ["ユーザーはまだいません", 'role="alert"', "停止しますか"],
		},
		{
			name: "a member with no organization or role shows the empty cell label",
			props: {
				state: {
					status: "loaded",
					data: [{ ...active, organizationNames: [], roleNames: [] }],
				},
			},
			contains: ["—"],
			absent: [],
		},
		{
			name: "a suspended member has no stop action",
			props: {
				state: {
					status: "loaded",
					data: [{ ...active, status: "suspended" }],
				},
			},
			contains: ["停止中"],
			absent: [">停止<"],
		},
		{
			name: "without permission the header actions and the stop action are absent",
			props: { canImport: false, canInvite: false, canSuspend: false },
			contains: ["Example Member"],
			absent: ["CSV をインポート", "招待を作成", ">停止<"],
		},
		{
			name: "empty: shows the empty state and no table rows",
			props: { state: { status: "loaded", data: [] } },
			contains: ["ユーザーはまだいません"],
			absent: ["Example Member"],
		},
		{
			name: "loading: shows the loading status",
			props: { state: { status: "loading" } },
			contains: ['role="status"', "読み込み中です"],
			absent: ["Example Member"],
		},
		{
			name: "failed: shows the error and the retry button",
			props: { state: { status: "failed", message: "読み込めません" } },
			contains: ['role="alert"', "読み込めません", "再読み込み"],
			absent: ["Example Member"],
		},
		{
			name: "a stop confirmation names the member and offers back and stop",
			props: { suspendTarget: active },
			contains: [
				"ユーザーを停止しますか",
				"Example Member（member@example.com）",
				">戻る<",
				">停止する<",
			],
			absent: [],
		},
		{
			name: "a stop in progress disables the confirmation",
			props: { suspendTarget: active, isSuspending: true },
			contains: ["停止中", "disabled"],
			absent: [],
		},
		{
			name: "a failed stop shows its message as an alert",
			props: { actionErrorMessage: "停止できませんでした。" },
			contains: ['role="alert"', "停止できませんでした。"],
			absent: [],
		},
	])("$name", ({ props, contains, absent }) => {
		const markup = renderToStaticMarkup(
			<TenantUserListView {...baseProps} {...props} />,
		);
		for (const expected of contains) {
			expect(markup).toContain(expected);
		}
		for (const unexpected of absent) {
			expect(markup).not.toContain(unexpected);
		}
	});

	it("uses an outlined red action for suspending a user", () => {
		const markup = renderToStaticMarkup(
			<TenantUserListView {...baseProps} suspendTarget={active} />,
		);
		expect(markup).toContain("border-danger");
		expect(markup).toContain("text-danger");
		expect(markup).not.toContain("bg-danger text-background");
	});

	it("shows no stop action on the signed-in member's own row", () => {
		const state = { status: "loaded" as const, data: [active] };
		const ownRow = renderToStaticMarkup(
			<TenantUserListView
				{...baseProps}
				currentUserEmail={active.email}
				state={state}
			/>,
		);
		const otherRow = renderToStaticMarkup(
			<TenantUserListView
				{...baseProps}
				currentUserEmail="someone-else@example.com"
				state={state}
			/>,
		);
		expect(ownRow).not.toContain(">停止<");
		expect(otherRow).toContain(">停止<");
	});
});
