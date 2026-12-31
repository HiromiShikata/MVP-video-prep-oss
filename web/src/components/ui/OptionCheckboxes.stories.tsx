import type { Meta, StoryObj } from "@storybook/react-vite";
import { OptionCheckboxes } from "./OptionCheckboxes";

const meta = {
	title: "Components/OptionCheckboxes",
	component: OptionCheckboxes,
	args: {
		legend: "組織",
		options: [
			{ id: "o1", name: "Team A" },
			{ id: "o2", name: "Team B" },
		],
		selectedIds: ["o1"],
		onToggle: () => {},
		emptyMessage: "組織はまだありません。",
	},
} satisfies Meta<typeof OptionCheckboxes>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Selected: Story = {};
export const Empty: Story = { args: { options: [], selectedIds: [] } };
export const Disabled: Story = { args: { disabled: true } };
