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
		suspendTarget: null,
		isSuspending: false,
		actionErrorMessage: null,
		onRetry: () => {},
		onImport: () => {},
		onInvite: () => {},
		onRequestSuspend: () => {},
		onCancelSuspend: () => {},
		onConfirmSuspend: () => {},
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
	args: { canImport: false, canInvite: false, canSuspend: false },
};
