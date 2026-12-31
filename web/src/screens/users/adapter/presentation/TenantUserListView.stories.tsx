import type { Meta, StoryObj } from "@storybook/react-vite";
import type { TenantUserListItem } from "../../domain/tenantUserListItem";
import { TenantUserListView } from "./TenantUserListView";

const noop = () => {};

const users: ReadonlyArray<TenantUserListItem> = [
	{
		id: "u1",
		email: "user-1@example.com",
		name: "Example User 1",
		status: "active",
		organizationIds: ["o1"],
		roleIds: ["r1"],
		organizationNames: ["Team A"],
		roleNames: ["Owner"],
	},
	{
		id: "u2",
		email: "user-2@example.com",
		name: "Example User 2",
		status: "suspended",
		organizationIds: ["o1", "o2"],
		roleIds: ["r2"],
		organizationNames: ["Team A", "Team B"],
		roleNames: ["Editor"],
	},
];

const meta = {
	title: "Screens/Users/TenantUserListView",
	component: TenantUserListView,
	args: {
		state: { status: "loaded", data: users },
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
	},
} satisfies Meta<typeof TenantUserListView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Loaded: Story = {};
export const Empty: Story = { args: { state: { status: "loaded", data: [] } } };
export const Loading: Story = { args: { state: { status: "loading" } } };
export const Failed: Story = {
	args: {
		state: { status: "failed", message: "ユーザーを読み込めませんでした。" },
	},
};
export const ReadOnly: Story = {
	args: {
		canImport: false,
		canInvite: false,
		canEdit: false,
		canSuspend: false,
	},
};
export const SuspendConfirm: Story = {
	args: { suspendTarget: users[0] },
};
export const EditOrganizationsAndRoles: Story = {
	args: {
		edit: {
			target: users[0] as TenantUserListItem,
			draft: { organizationIds: ["o1"], roleIds: ["r1"] },
			organizationOptions: [
				{ id: "o1", name: "Team A" },
				{ id: "o2", name: "Team B" },
			],
			roleOptions: [
				{ id: "r1", name: "Owner" },
				{ id: "r2", name: "Editor" },
			],
			isSaving: false,
			errorMessage: null,
		},
	},
};
export const EditFailed: Story = {
	args: {
		edit: {
			target: users[0] as TenantUserListItem,
			draft: { organizationIds: [], roleIds: [] },
			organizationOptions: [{ id: "o1", name: "Team A" }],
			roleOptions: [{ id: "r1", name: "Owner" }],
			isSaving: false,
			errorMessage: "最後の Owner は変更できません。",
		},
	},
};
