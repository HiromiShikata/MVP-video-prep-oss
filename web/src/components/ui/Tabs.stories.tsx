import type { Meta, StoryObj } from "@storybook/react-vite";
import { Tabs } from "./Tabs";

const meta = {
	title: "Components/Ui/Tabs",
	component: Tabs,
	args: {
		label: "表示の切り替え",
		items: [
			{ key: "basic", label: "基本" },
			{ key: "rules", label: "項目" },
			{ key: "references", label: "参考動画" },
		],
		selectedKey: "basic",
		onSelect: () => {},
	},
} satisfies Meta<typeof Tabs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const FirstSelected: Story = {};
export const LastSelected: Story = { args: { selectedKey: "references" } };
