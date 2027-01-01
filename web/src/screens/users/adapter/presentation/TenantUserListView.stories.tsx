import type { Meta, StoryObj } from "@storybook/react-vite";
import type { TenantUserListItem } from "../../domain/tenantUserListItem";
import { TenantUserListView } from "./TenantUserListView";

const users: ReadonlyArray<TenantUserListItem> = [
	{
		id: "tu1",
		email: "owner@example.com",
		name: "Example Owner",
		status: "active",
		organizationNames: ["Example Team A", "Example Team B"],
		roleNames: ["Owner"],
	},
	{
		id: "tu2",
		email: "editor@example.com",
		name: "Example Editor",
		status: "suspended",
		organizationNames: [],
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
		canSuspend: true,
		currentUserEmail: "owner@example.com",
		suspendTarget: null,
		isSuspending: false,
		actionErrorMessage: null,
		canChange: true,
		changeDialog: null,
		onRetry: () => {},
		onImport: () => {},
		onInvite: () => {},
		onRequestSuspend: () => {},
		onCancelSuspend: () => {},
		onConfirmSuspend: () => {},
		onRequestChange: () => {},
		onCancelChange: () => {},
		onToggleChangeOrganization: () => {},
		onToggleChangeRole: () => {},
		onSaveChange: () => {},
	},
} satisfies Meta<typeof TenantUserListView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithUsers: Story = {};
export const Empty: Story = {
	args: { state: { status: "loaded", data: [] } },
};
export const Loading: Story = {
	args: { state: { status: "loading" } },
};
export const Failed: Story = {
	args: {
		state: { status: "failed", message: "ユーザーを読み込めませんでした。" },
	},
};
export const ConfirmSuspend: Story = {
	args: { suspendTarget: users[0] },
};
export const ReadOnly: Story = {
	args: {
		canImport: false,
		canInvite: false,
		canSuspend: false,
		canChange: false,
	},
};
export const ChangeDialog: Story = {
	args: {
		changeDialog: {
			userName: "Example Member",
			userEmail: "member@example.com",
			organizationOptions: [
				{ id: "o1", name: "Example Team" },
				{ id: "o2", name: "Other Team" },
			],
			roleOptions: [
				{ id: "r1", name: "Editor" },
				{ id: "r2", name: "Viewer" },
			],
			selectedOrganizationIds: ["o1"],
			selectedRoleIds: ["r2"],
			errorMessage: null,
			isSaving: false,
		},
	},
};
export const ChangeDialogFailed: Story = {
	args: {
		changeDialog: {
			userName: "Example Member",
			userEmail: "member@example.com",
			organizationOptions: [{ id: "o1", name: "Example Team" }],
			roleOptions: [{ id: "r1", name: "Editor" }],
			selectedOrganizationIds: ["o1"],
			selectedRoleIds: ["r1"],
			errorMessage: "最後のオーナーの組織とロールは変えられません。",
			isSaving: false,
		},
	},
};
