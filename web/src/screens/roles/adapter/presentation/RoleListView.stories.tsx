import type { Meta, StoryObj } from "@storybook/react-vite";
import { RoleListView, type RoleCreateDialogProps } from "./RoleListView";

const closedCreate: RoleCreateDialogProps = {
	isOpen: false,
	name: "",
	error: null,
	isSaving: false,
	saveErrorMessage: null,
	onChangeName: () => {},
	onSave: () => {},
	onClose: () => {},
};

const meta = {
	title: "Screens/Roles/RoleListView",
	component: RoleListView,
	args: {
		state: {
			status: "loaded",
			data: [
				{ id: "r0", name: "Owner", kind: "owner", memberCount: 1 },
				{ id: "r1", name: "Editor", kind: "custom", memberCount: 3 },
			],
		},
		canCreate: true,
		create: closedCreate,
		onRetry: () => {},
		onOpenCreate: () => {},
		onOpenRole: () => {},
	},
} satisfies Meta<typeof RoleListView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithRoles: Story = {};
export const Empty: Story = {
	args: { state: { status: "loaded", data: [] } },
};
export const CreateDialog: Story = {
	args: {
		create: { ...closedCreate, isOpen: true, name: "Reviewer" },
	},
};
export const CreateDialogWithError: Story = {
	args: {
		create: {
			...closedCreate,
			isOpen: true,
			error: "ロールの名前を入力してください。",
		},
	},
};
export const Loading: Story = {
	args: { state: { status: "loading" } },
};
export const ReadOnly: Story = {
	args: { canCreate: false },
};
