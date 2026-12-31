import type { Meta, StoryObj } from "@storybook/react-vite";
import { InvitationListView } from "./InvitationListView";

const noop = () => {};

const emptyDraft = { email: "", roleId: "", organizationIds: [] };

const meta = {
	title: "Screens/Invitations/InvitationListView",
	component: InvitationListView,
	args: {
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
				{
					id: "i2",
					email: "old@example.com",
					organizationNames: "—",
					roleName: "Admin",
					badgeTone: "danger",
					badgeLabel: "期限切れ",
					expiresLabel: "2026/12/01 まで",
				},
			],
		},
		usersHref: "/tenants/example/users",
		canInvite: true,
		actionErrorMessage: null,
		create: {
			isOpen: false,
			draft: emptyDraft,
			errors: { email: null, roleId: null },
			roleOptions: [
				{ value: "r1", label: "Member" },
				{ value: "r2", label: "Admin" },
			],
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
	},
} satisfies Meta<typeof InvitationListView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithInvitations: Story = {};
export const Empty: Story = {
	args: { state: { status: "loaded", data: [] } },
};
export const Loading: Story = {
	args: { state: { status: "loading" } },
};
export const Failed: Story = {
	args: {
		state: { status: "failed", message: "招待を読み込めませんでした。" },
	},
};
export const CreateDialogWithErrors: Story = {
	args: {
		create: {
			...meta.args.create,
			isOpen: true,
			errors: {
				email: "メールアドレスの形式が正しくありません。",
				roleId: "ロールを選んでください。",
			},
		},
	},
};
export const LinkCreated: Story = {
	args: {
		link: {
			url: "https://example.com/invitations/accept?token=example",
			expiresLabel: "2027/01/07 まで",
		},
	},
};
export const ReadOnly: Story = {
	args: { canInvite: false },
};
