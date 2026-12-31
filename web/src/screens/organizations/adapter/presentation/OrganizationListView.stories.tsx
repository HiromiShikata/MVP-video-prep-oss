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
		onRetry: () => {},
		onImport: () => {},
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
	args: { canImport: false },
};
