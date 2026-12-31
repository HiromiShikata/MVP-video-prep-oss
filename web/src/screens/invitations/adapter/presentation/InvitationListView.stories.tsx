import type { Meta, StoryObj } from "@storybook/react-vite";
import {
	InvitationListView,
	type InvitationCreateDialogProps,
	type InvitationRowView,
} from "./InvitationListView";

const rows: ReadonlyArray<InvitationRowView> = [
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
	{
		id: "i2",
		email: "old@example.com",
		organizationNames: "—",
		roleName: "Viewer",
		badgeTone: "danger",
		badgeLabel: "期限切れ",
		expiresLabel: "2026-12-01 09:00",
		canCancel: false,
	},
];

const closedCreate: InvitationCreateDialogProps = {
	isOpen: false,
	draft: { email: "", roleId: "", organizationIds: [] },
	errors: { email: null, roleId: null },
	roleOptions: [
		{ value: "r1", label: "Editor" },
		{ value: "r2", label: "Viewer" },
	],
	organizations: [{ value: "o1", label: "Example Team" }],
	isSaving: false,
	saveErrorMessage: null,
	onChangeEmail: () => {},
	onChangeRole: () => {},
	onToggleOrganization: () => {},
	onSave: () => {},
	onClose: () => {},
};

const meta = {
	title: "Screens/Invitations/InvitationListView",
	component: InvitationListView,
	args: {
		state: { status: "loaded", data: rows },
		usersHref: "/tenants/example/users",
		canInvite: true,
		actionErrorMessage: null,
		create: closedCreate,
		link: null,
		onRetry: () => {},
		onOpenCreate: () => {},
		onCancelInvitation: () => {},
		onCopyLink: () => {},
		onCloseLink: () => {},
	},
} satisfies Meta<typeof InvitationListView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithInvitations: Story = {};
export const Empty: Story = {
	args: { state: { status: "loaded", data: [] } },
};
export const CreateDialog: Story = {
	args: {
		create: {
			...closedCreate,
			isOpen: true,
			draft: {
				email: "invitee@example.com",
				roleId: "r1",
				organizationIds: ["o1"],
			},
		},
	},
};
export const CreateDialogWithErrors: Story = {
	args: {
		create: {
			...closedCreate,
			isOpen: true,
			draft: { email: "invitee@example", roleId: "", organizationIds: [] },
			errors: {
				email: "メールアドレスの形式が正しくありません。",
				roleId: "ロールを選んでください。",
			},
		},
	},
};
export const LinkOnce: Story = {
	args: {
		link: {
			url: "https://example.com/invitations/accept?token=example",
			expiresLabel: "2027-01-10 09:00",
		},
	},
};
export const Loading: Story = {
	args: { state: { status: "loading" } },
};
export const ReadOnly: Story = {
	args: { canInvite: false },
};
