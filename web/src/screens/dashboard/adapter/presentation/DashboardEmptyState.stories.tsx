import type { Meta, StoryObj } from "@storybook/react-vite";
import { DashboardEmptyState } from "./DashboardEmptyState";

const meta = {
	title: "Screens/Dashboard/DashboardEmptyState",
	component: DashboardEmptyState,
} satisfies Meta<typeof DashboardEmptyState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
