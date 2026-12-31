import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
	InvitationListView,
	type InvitationListViewProps,
} from "./InvitationListView";

const baseProps: InvitationListViewProps = {
	state: {
		status: "loaded",
		data: [
			{
				id: "i1",
				email: "invitee@example.com",
				organizationNames: "Example Team",
				roleName: "Editor",
				badgeTone: "pending",
				badgeLabel: "未使用",
				expiresLabel: "2027-01-10 09:00",
				canCancel: true,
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
		roleOptions: [{ value: "r1", label: "Editor" }],
		organizations: [{ value: "o1", label: "Example Team" }],
		isSaving: false,
		saveErrorMessage: null,
		onChangeEmail: () => {},
		onChangeRole: () => {},
		onToggleOrganization: () => {},
		onSave: () => {},
		onClose: () => {},
	},
	link: null,
	onRetry: () => {},
	onOpenCreate: () => {},
	onCancelInvitation: () => {},
	onCopyLink: () => {},
	onCloseLink: () => {},
};

describe("InvitationListView", () => {
	it.each<{
		name: string;
		props: Partial<InvitationListViewProps>;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "loaded: lists the invitation with its organization, role, status, expiry and cancel action",
			props: {},
			contains: [
				"invitee@example.com",
				"Example Team",
				"Editor",
				"未使用",
				"2027-01-10 09:00",
				">取り消し<",
				"招待を作成",
			],
			absent: ["招待はまだありません", "招待リンク"],
		},
		{
			name: "a used, expired or cancelled invitation has no cancel action",
			props: {
				state: {
					status: "loaded",
					data: [
						{
							id: "i2",
							email: "used@example.com",
							organizationNames: "—",
							roleName: "Editor",
							badgeTone: "success",
							badgeLabel: "使用済み",
							expiresLabel: "2027-01-10 09:00",
							canCancel: false,
						},
					],
				},
			},
			contains: ["使用済み", "Editor"],
			absent: [">取り消し<"],
		},
		{
			name: "without permission the create and cancel actions are absent",
			props: { canInvite: false },
			contains: ["Example Team"],
			absent: ["招待を作成", ">取り消し<"],
		},
		{
			name: "empty: shows the empty state and no table",
			props: { state: { status: "loaded", data: [] } },
			contains: ["招待はまだありません"],
			absent: ["<table"],
		},
		{
			name: "create dialog: the email and role fields show their errors and organizations are checkboxes",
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
				"招待リンクを作成",
				'aria-describedby="invitation-email-error"',
			],
			absent: ["https://example.com/invitations/accept"],
		},
		{
			name: "create dialog while saving disables the action",
			props: { create: { ...baseProps.create, isOpen: true, isSaving: true } },
			contains: ["作成中", "disabled"],
			absent: [],
		},
		{
			name: "a failed create shows its message as an alert in the dialog",
			props: {
				create: {
					...baseProps.create,
					isOpen: true,
					saveErrorMessage: "招待を作成できませんでした。",
				},
			},
			contains: ['role="alert"', "招待を作成できませんでした。"],
			absent: [],
		},
		{
			name: "the one-time link dialog shows the URL with copy, the expiry and the single-use note",
			props: {
				link: {
					url: "https://example.com/invitations/accept?token=example",
					expiresLabel: "2027-01-10 09:00",
				},
			},
			contains: [
				"招待リンク",
				"https://example.com/invitations/accept?token=example",
				">コピー<",
				"2027-01-10 09:00",
				"1 回だけ使える",
			],
			absent: [],
		},
		{
			name: "a failed cancel shows its message as an alert",
			props: { actionErrorMessage: "招待を取り消せませんでした。" },
			contains: ['role="alert"', "招待を取り消せませんでした。"],
			absent: [],
		},
		{
			name: "loading: shows the loading status",
			props: { state: { status: "loading" } },
			contains: ['role="status"'],
			absent: ["<table"],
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

	it("keeps one primary action while the create dialog is open", () => {
		const markup = renderToStaticMarkup(
			<InvitationListView
				{...baseProps}
				create={{ ...baseProps.create, isOpen: true }}
			/>,
		);
		expect(markup.match(/bg-primary/g) ?? []).toHaveLength(1);
	});
});
