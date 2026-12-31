import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
	InvitationListView,
	type InvitationListViewProps,
} from "./InvitationListView";

const noop = () => {};

const baseProps: InvitationListViewProps = {
	state: {
		status: "loaded",
		data: [
			{
				id: "i1",
				email: "member@example.com",
				organizationNames: "Example Team A",
				roleName: "Member",
				badgeTone: "pending",
				badgeLabel: "未使用",
				expiresLabel: "2027/01/07 まで",
			},
		],
	},
	usersHref: "/tenants/t1/users",
	canInvite: true,
	actionErrorMessage: null,
	create: {
		isOpen: false,
		draft: { email: "", roleId: "", organizationIds: [] },
		errors: { email: null, roleId: null },
		roleOptions: [{ value: "r1", label: "Member" }],
		organizations: [{ id: "o1", name: "Example Team A" }],
		isSaving: false,
		saveErrorMessage: null,
		onChangeEmail: noop,
		onChangeRole: noop,
		onToggleOrganization: noop,
		onSave: noop,
		onClose: noop,
	},
	link: null,
	onRetry: noop,
	onOpenCreate: noop,
	onCopyLink: noop,
	onCloseLink: noop,
};

describe("InvitationListView", () => {
	it.each<{
		name: string;
		props: Partial<InvitationListViewProps>;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "loaded: lists the organizations, role, status and expiry without any cancel action",
			props: {},
			contains: [
				"Example Team A",
				"Member",
				"未使用",
				"2027/01/07 まで",
				"招待を作成",
			],
			absent: ["取り消し", "招待はまだありません"],
		},
		{
			name: "without permission the create action is absent",
			props: { canInvite: false },
			contains: ["Example Team A"],
			absent: ["招待を作成"],
		},
		{
			name: "empty: shows the empty state",
			props: { state: { status: "loaded", data: [] } },
			contains: ["招待はまだありません"],
			absent: ["<table"],
		},
		{
			name: "the create dialog shows the field errors and organizations as checkboxes",
			props: {
				create: {
					...baseProps.create,
					isOpen: true,
					errors: {
						email: "メールアドレスの形式が正しくありません。",
						roleId: "ロールを選んでください。",
					},
				},
			},
			contains: [
				"メールアドレスの形式が正しくありません。",
				"ロールを選んでください。",
				'type="checkbox"',
				"Example Team A",
				'aria-invalid="true"',
			],
			absent: [],
		},
		{
			name: "the create dialog says so when there is no organization",
			props: {
				create: { ...baseProps.create, isOpen: true, organizations: [] },
			},
			contains: ["組織はまだありません。"],
			absent: ['type="checkbox"'],
		},
		{
			name: "the link dialog shows the link and its expiry",
			props: {
				link: {
					url: "https://example.com/invitations/accept?token=x",
					expiresLabel: "2027/01/07 まで",
				},
			},
			contains: [
				"招待リンク",
				"https://example.com/invitations/accept?token=x",
				"コピー",
			],
			absent: [],
		},
		{
			name: "a failed copy shows its message",
			props: { actionErrorMessage: "リンクをコピーできませんでした。" },
			contains: ['role="alert"', "リンクをコピーできませんでした。"],
			absent: [],
		},
		{
			name: "loading: shows the loading status",
			props: { state: { status: "loading" } },
			contains: ['role="status"', "読み込み中です"],
			absent: ["Example Team A"],
		},
		{
			name: "failed: shows the error and the retry button",
			props: { state: { status: "failed", message: "読み込めません" } },
			contains: ['role="alert"', "読み込めません", "再読み込み"],
			absent: ["Example Team A"],
		},
	])("$name", ({ props, contains, absent }) => {
		const markup = renderToStaticMarkup(
			<InvitationListView {...baseProps} {...props} />,
		);
		for (const expected of contains) {
			expect(markup).toContain(expected);
		}
		for (const unexpected of absent) {
			expect(markup).not.toContain(unexpected);
		}
	});
});
