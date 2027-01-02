import type { Meta, StoryObj } from "@storybook/react-vite";
import { RoleOrganizationScopePicker } from "./RoleOrganizationScopePicker";

const noop = () => {};

const organizations = [
	{ id: "o1", name: "Example Team" },
	{ id: "o2", name: "Other Team" },
	{ id: "o3", name: "Third Team" },
];

const meta = {
	title: "Screens/RoleDetail/RoleOrganizationScopePicker",
	component: RoleOrganizationScopePicker,
	args: {
		organizations,
		selectedOrganizationIds: ["o1", "o3"],
		errorMessage: null,
		onToggleOrganization: noop,
	},
} satisfies Meta<typeof RoleOrganizationScopePicker>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SavedOrganizations: Story = {};
export const NoSavedOrganization: Story = {
	args: { selectedOrganizationIds: [] },
};
export const NoOrganizationInTenant: Story = {
	args: { organizations: [], selectedOrganizationIds: [] },
};
export const EmptyScopeError: Story = {
	args: {
		selectedOrganizationIds: [],
		errorMessage: "見られる組織を一つ以上選んでください。",
	},
};
