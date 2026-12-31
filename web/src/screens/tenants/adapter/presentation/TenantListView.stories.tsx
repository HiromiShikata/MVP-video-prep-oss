import type { Meta, StoryObj } from "@storybook/react-vite";
import { TenantListView } from "./TenantListView";

const tenants = [
	{ id: "t1", name: "Example Tenant A", status: "active" as const },
	{ id: "t2", name: "Example Tenant B", status: "suspended" as const },
];

const meta = {
	title: "Screens/Tenants/TenantListView",
	component: TenantListView,
	args: {
		state: { status: "loaded", data: tenants },
		onRetry: () => {},
		onCreate: () => {},
		onOpenTenant: () => {},
	},
} satisfies Meta<typeof TenantListView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Loaded: Story = {};
export const Empty: Story = { args: { state: { status: "loaded", data: [] } } };
export const Loading: Story = { args: { state: { status: "loading" } } };
export const Failed: Story = {
	args: {
		state: { status: "failed", message: "テナントを読み込めませんでした。" },
	},
};
