import type { Meta, StoryObj } from "@storybook/react-vite";
import { OrganizationListView } from "./OrganizationListView";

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
		canEdit: true,
		nameDialog: null,
		nameDraft: "",
		nameErrorMessage: null,
		isSaving: false,
		onRetry: () => {},
		onImport: () => {},
		onRequestCreate: () => {},
		onRequestRename: () => {},
		onChangeName: () => {},
		onCancelName: () => {},
		onSaveName: () => {},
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
export const ReadOnly: Story = {
	args: { canImport: false, canEdit: false },
};
export const CreateDialog: Story = {
	args: { nameDialog: { mode: "create" }, nameDraft: "" },
};
export const RenameDialog: Story = {
	args: {
		nameDialog: {
			mode: "rename",
			organization: {
				id: "o1",
				name: "Example Team A",
				status: "active",
				memberCount: 4,
			},
		},
		nameDraft: "Example Team A",
	},
};
export const NameRequiredError: Story = {
	args: {
		nameDialog: { mode: "create" },
		nameDraft: "",
		nameErrorMessage: "組織の名前を入力してください。",
	},
};
export const Saving: Story = {
	args: {
		nameDialog: { mode: "create" },
		nameDraft: "Example Team C",
		isSaving: true,
	},
};
