import type { Meta, StoryObj } from "@storybook/react-vite";
import { OrganizationListView } from "./OrganizationListView";

const noop = () => {};

const meta = {
	title: "Screens/Organizations/OrganizationListView",
	component: OrganizationListView,
	args: {
		state: {
			status: "loaded",
			data: [
				{ id: "o1", name: "Example Team A", status: "active", memberCount: 4 },
				{
					id: "o2",
					name: "Example Team B",
					status: "suspended",
					memberCount: 0,
				},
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
	},
} satisfies Meta<typeof OrganizationListView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithOrganizations: Story = {};
export const Empty: Story = {
	args: { state: { status: "loaded", data: [] } },
};
export const Loading: Story = {
	args: { state: { status: "loading" } },
};
export const Failed: Story = {
	args: {
		state: { status: "failed", message: "組織を読み込めませんでした。" },
	},
};
export const CreateDialog: Story = {
	args: {
		nameDialog: {
			mode: "create",
			target: null,
			name: "",
			isSaving: false,
			errorMessage: null,
		},
	},
};
export const RenameDialogWithError: Story = {
	args: {
		nameDialog: {
			mode: "rename",
			target: {
				id: "o1",
				name: "Example Team A",
				status: "active",
				memberCount: 4,
			},
			name: "",
			isSaving: false,
			errorMessage: "組織の名前を入力してください。",
		},
	},
};
export const SuspendConfirm: Story = {
	args: {
		suspendTarget: {
			id: "o1",
			name: "Example Team A",
			status: "active",
			memberCount: 4,
		},
	},
};
export const ReadOnly: Story = {
	args: { canImport: false, canManage: false, canSuspend: false },
};
